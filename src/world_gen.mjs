export const WORLD_WIDTH = 256;
export const WORLD_DEPTH = 256;
export const WORLD_HEIGHT = 64;
export const CHUNK_SIZE = 16;
export const CHUNKS_PER_AXIS = WORLD_WIDTH / CHUNK_SIZE;

export const Block = Object.freeze({
  AIR: 0,
  BEDROCK: 1,
  GRASS: 2,
  DIRT: 3,
  STONE: 4,
  COAL_ORE: 5,
  IRON_ORE: 6,
  DIAMOND_ORE: 7,
  COPPER_ORE: 8,
  RUBY_ORE: 9,
  OAK_LOG: 10,
  OAK_LEAVES: 11,
});

const COLUMN_COUNT = WORLD_WIDTH * WORLD_DEPTH;
const CHUNK_AREA = CHUNK_SIZE * CHUNK_SIZE;
const VOLUME = COLUMN_COUNT * WORLD_HEIGHT;
const PASSIVE_TYPES = ['cow', 'pig', 'duck'];
const HOSTILE_TYPES = ['zombie', 'skeleton', 'spider'];

function normalizeSeed(seed) {
  if (typeof seed === 'number' && Number.isFinite(seed)) {
    return seed >>> 0;
  }
  if (typeof seed === 'string') {
    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
      hash = Math.imul(hash ^ seed.charCodeAt(i), 16777619);
    }
    return hash >>> 0;
  }
  throw new TypeError('seed must be a finite number or a string.');
}

function createRandom(seed) {
  let state = seed >>> 0;
  return {
    next() {
      state = (state + 0x6d2b79f5) >>> 0;
      let value = state;
      value = Math.imul(value ^ (value >>> 15), value | 1);
      value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    },
    int(min, max) {
      return min + Math.floor(this.next() * (max - min + 1));
    },
  };
}

function hash2(seed, x, z) {
  let value = Math.imul(x, 0x1f123bb5) ^ Math.imul(z, 0x5f356495) ^ seed;
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}

function smooth(value) {
  return value * value * (3 - 2 * value);
}

function valueNoise2D(seed, x, z, scale) {
  const gridX = Math.floor(x / scale);
  const gridZ = Math.floor(z / scale);
  const offsetX = smooth((x - gridX * scale) / scale);
  const offsetZ = smooth((z - gridZ * scale) / scale);
  const topLeft = hash2(seed, gridX, gridZ);
  const topRight = hash2(seed, gridX + 1, gridZ);
  const bottomLeft = hash2(seed, gridX, gridZ + 1);
  const bottomRight = hash2(seed, gridX + 1, gridZ + 1);
  const top = topLeft + (topRight - topLeft) * offsetX;
  const bottom = bottomLeft + (bottomRight - bottomLeft) * offsetX;
  return top + (bottom - top) * offsetZ;
}

function columnIndex(x, z) {
  return z * WORLD_WIDTH + x;
}

function blockIndex(x, y, z) {
  return y * COLUMN_COUNT + columnIndex(x, z);
}

function chunkIndexFor(x, z) {
  const chunkX = Math.floor(x / CHUNK_SIZE);
  const chunkZ = Math.floor(z / CHUNK_SIZE);
  return { chunkX, chunkZ };
}

function makeSurfaceHeights(seed) {
  const heights = new Uint8Array(COLUMN_COUNT);
  const rockySurface = new Uint8Array(COLUMN_COUNT);
  const outcropSeed = seed ^ 0x6d2b79f5;
  let hasOutcrop = false;
  let highestColumn = 0;
  let highestSurface = 0;

  for (let z = 0; z < WORLD_DEPTH; z += 1) {
    for (let x = 0; x < WORLD_WIDTH; x += 1) {
      const broad = valueNoise2D(seed, x, z, 64) - 0.5;
      const detail = valueNoise2D(seed ^ 0x9e3779b9, x, z, 20) - 0.5;
      const height = 31 + Math.round(broad * 8 + detail * 4);
      const index = columnIndex(x, z);
      heights[index] = height;
      rockySurface[index] =
        height > 31 && hash2(outcropSeed, x, z) > 0.985 ? 1 : 0;
      if (rockySurface[index]) {
        hasOutcrop = true;
      }
      if (height > highestSurface) {
        highestSurface = height;
        highestColumn = index;
      }
    }
  }
  if (!hasOutcrop) {
    rockySurface[highestColumn] = 1;
  }
  return { heights, rockySurface };
}

function carveSphere(
  blocks,
  caveMask,
  caveCells,
  surfaceHeights,
  centerX,
  centerY,
  centerZ,
  radiusX,
  radiusY,
  radiusZ,
) {
  const minX = Math.max(1, Math.floor(centerX - radiusX));
  const maxX = Math.min(WORLD_WIDTH - 2, Math.ceil(centerX + radiusX));
  const minY = Math.max(2, Math.floor(centerY - radiusY));
  const maxY = Math.min(WORLD_HEIGHT - 3, Math.ceil(centerY + radiusY));
  const minZ = Math.max(1, Math.floor(centerZ - radiusZ));
  const maxZ = Math.min(WORLD_DEPTH - 2, Math.ceil(centerZ + radiusZ));

  for (let z = minZ; z <= maxZ; z += 1) {
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const dx = (x - centerX) / radiusX;
        const dy = (y - centerY) / radiusY;
        const dz = (z - centerZ) / radiusZ;
        if (dx * dx + dy * dy + dz * dz > 1) {
          continue;
        }

        const index = blockIndex(x, y, z);
        const surfaceY = surfaceHeights[columnIndex(x, z)];
        if (y >= surfaceY - 3 || blocks[index] !== Block.STONE) {
          continue;
        }
        blocks[index] = Block.AIR;
        if (caveMask[index] === 0) {
          caveMask[index] = 1;
          caveCells.push(index);
        }
      }
    }
  }
}

function carveCaves(blocks, surfaceHeights, seed) {
  const caveMask = new Uint8Array(VOLUME);
  const caveCells = [];
  const caveRandom = createRandom(seed ^ 0xa341316c);

  for (let system = 0; system < 84; system += 1) {
    let centerX = caveRandom.int(5, WORLD_WIDTH - 6);
    let centerZ = caveRandom.int(5, WORLD_DEPTH - 6);
    const rooms = caveRandom.int(2, 5);
    let previous = null;

    for (let room = 0; room < rooms; room += 1) {
      if (previous) {
        centerX = Math.max(
          4,
          Math.min(WORLD_WIDTH - 5, previous.x + caveRandom.int(-9, 9)),
        );
        centerZ = Math.max(
          4,
          Math.min(WORLD_DEPTH - 5, previous.z + caveRandom.int(-9, 9)),
        );
      }

      const surfaceY = surfaceHeights[columnIndex(centerX, centerZ)];
      const maxCenterY = Math.max(8, Math.min(26, surfaceY - 7));
      const centerY = caveRandom.int(6, maxCenterY);
      const radiusX = caveRandom.int(3, 6);
      const radiusY = caveRandom.int(2, 4);
      const radiusZ = caveRandom.int(3, 6);

      if (previous) {
        const distance = Math.hypot(
          centerX - previous.x,
          centerY - previous.y,
          centerZ - previous.z,
        );
        const steps = Math.ceil(distance);
        for (let step = 0; step <= steps; step += 1) {
          const amount = steps === 0 ? 0 : step / steps;
          carveSphere(
            blocks,
            caveMask,
            caveCells,
            surfaceHeights,
            previous.x + (centerX - previous.x) * amount,
            previous.y + (centerY - previous.y) * amount,
            previous.z + (centerZ - previous.z) * amount,
            1.6,
            1.6,
            1.6,
          );
        }
      }

      carveSphere(
        blocks,
        caveMask,
        caveCells,
        surfaceHeights,
        centerX,
        centerY,
        centerZ,
        radiusX,
        radiusY,
        radiusZ,
      );
      previous = { x: centerX, y: centerY, z: centerZ };
    }
  }

  return { caveMask, caveCells };
}

function collectCaveWallCandidates(blocks, caveCells) {
  const candidateMask = new Uint8Array(VOLUME);
  const coal = [];
  const iron = [];
  const diamond = [];
  const neighbors = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];

  for (const caveIndex of caveCells) {
    const y = Math.floor(caveIndex / COLUMN_COUNT);
    const column = caveIndex - y * COLUMN_COUNT;
    const z = Math.floor(column / WORLD_WIDTH);
    const x = column - z * WORLD_WIDTH;

    for (const [dx, dy, dz] of neighbors) {
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      if (
        nx < 1 ||
        nx >= WORLD_WIDTH - 1 ||
        nz < 1 ||
        nz >= WORLD_DEPTH - 1 ||
        ny < 2 ||
        ny >= WORLD_HEIGHT - 2
      ) {
        continue;
      }
      const index = blockIndex(nx, ny, nz);
      if (blocks[index] !== Block.STONE || candidateMask[index] !== 0) {
        continue;
      }

      candidateMask[index] = 1;
      if (ny >= 22) {
        coal.push(index);
      } else if (ny >= 12) {
        iron.push(index);
      } else {
        diamond.push(index);
      }
    }
  }
  return { candidateMask, coal, iron, diamond };
}

function placeVeins(
  blocks,
  candidates,
  candidateMask,
  oreId,
  veinCount,
  random,
  minLength,
  maxLength,
) {
  if (candidates.length === 0) {
    return 0;
  }

  const directions = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  let placed = 0;

  for (let vein = 0; vein < veinCount; vein += 1) {
    const start = candidates[random.int(0, candidates.length - 1)];
    let current = start;
    const length = random.int(minLength, maxLength);
    for (let step = 0; step < length; step += 1) {
      const y = Math.floor(current / COLUMN_COUNT);
      const inDepthBand =
        oreId === Block.COAL_ORE
          ? y >= 22
          : (oreId === Block.IRON_ORE || oreId === Block.RUBY_ORE)
            ? y >= 12 && y < 22
            : oreId === Block.DIAMOND_ORE
              ? y >= 2 && y < 12
              : true;
      if (
        candidateMask[current] &&
        blocks[current] === Block.STONE &&
        inDepthBand
      ) {
        blocks[current] = oreId;
        placed += 1;
      }

      const column = current - y * COLUMN_COUNT;
      const z = Math.floor(column / WORLD_WIDTH);
      const x = column - z * WORLD_WIDTH;
      const [dx, dy, dz] = directions[random.int(0, directions.length - 1)];
      const nx = x + dx;
      const ny = y + dy;
      const nz = z + dz;
      if (
        nx >= 1 &&
        nx < WORLD_WIDTH - 1 &&
        ny >= 2 &&
        ny < WORLD_HEIGHT - 2 &&
        nz >= 1 &&
        nz < WORLD_DEPTH - 1
      ) {
        current = blockIndex(nx, ny, nz);
      }
    }
  }
  return placed;
}

function isCopperCandidate(blocks, index, surfaceHeights) {
  if (blocks[index] !== Block.STONE) {
    return false;
  }
  const y = Math.floor(index / COLUMN_COUNT);
  const column = index - y * COLUMN_COUNT;
  const surfaceY = surfaceHeights[column];
  return y <= surfaceY && y >= surfaceY - 7;
}

function placeCopper(blocks, surfaceHeights, rockySurface, random) {
  const candidates = [];
  for (let z = 1; z < WORLD_DEPTH - 1; z += 1) {
    for (let x = 1; x < WORLD_WIDTH - 1; x += 1) {
      const surfaceY = surfaceHeights[columnIndex(x, z)];
      for (let y = Math.max(1, surfaceY - 7); y <= surfaceY; y += 1) {
        const index = blockIndex(x, y, z);
        if (isCopperCandidate(blocks, index, surfaceHeights)) {
          candidates.push(index);
        }
      }
    }
  }

  const candidateMask = new Uint8Array(VOLUME);
  for (const index of candidates) {
    candidateMask[index] = 1;
  }
  let placed = placeVeins(
    blocks,
    candidates,
    candidateMask,
    Block.COPPER_ORE,
    240,
    random,
    3,
    5,
  );

  const exposedRock = [];
  for (let z = 1; z < WORLD_DEPTH - 1; z += 1) {
    for (let x = 1; x < WORLD_WIDTH - 1; x += 1) {
      const column = columnIndex(x, z);
      if (!rockySurface[column]) {
        continue;
      }
      const index = blockIndex(x, surfaceHeights[column], z);
      if (blocks[index] === Block.STONE) {
        exposedRock.push(index);
      }
    }
  }
  let exposedPlaced = 0;
  for (const index of exposedRock) {
    if (random.next() < 0.08 && blocks[index] === Block.STONE) {
      blocks[index] = Block.COPPER_ORE;
      exposedPlaced += 1;
    }
  }
  if (exposedPlaced === 0 && exposedRock.length > 0) {
    const index = exposedRock[random.int(0, exposedRock.length - 1)];
    blocks[index] = Block.COPPER_ORE;
    exposedPlaced = 1;
  }
  placed += exposedPlaced;
  return placed;
}

function isFlatGrassArea(blocks, surfaceHeights, x, z, radius = 1) {
  const centerY = surfaceHeights[columnIndex(x, z)];
  if (blocks[blockIndex(x, centerY, z)] !== Block.GRASS) {
    return false;
  }

  let minHeight = centerY;
  let maxHeight = centerY;
  for (let offsetZ = -radius; offsetZ <= radius; offsetZ += 1) {
    for (let offsetX = -radius; offsetX <= radius; offsetX += 1) {
      const neighborX = x + offsetX;
      const neighborZ = z + offsetZ;
      if (
        neighborX < 1 ||
        neighborX >= WORLD_WIDTH - 1 ||
        neighborZ < 1 ||
        neighborZ >= WORLD_DEPTH - 1
      ) {
        return false;
      }
      const height = surfaceHeights[columnIndex(neighborX, neighborZ)];
      minHeight = Math.min(minHeight, height);
      maxHeight = Math.max(maxHeight, height);
    }
  }
  return maxHeight - minHeight <= 1;
}

function placeTrees(blocks, surfaceHeights, random) {
  const trees = [];
  for (let chunkZ = 0; chunkZ < CHUNKS_PER_AXIS; chunkZ += 1) {
    for (let chunkX = 0; chunkX < CHUNKS_PER_AXIS; chunkX += 1) {
      if (random.next() >= 0.72) {
        continue;
      }

      let site = null;
      for (let attempt = 0; attempt < 24; attempt += 1) {
        const x = chunkX * CHUNK_SIZE + random.int(3, CHUNK_SIZE - 4);
        const z = chunkZ * CHUNK_SIZE + random.int(3, CHUNK_SIZE - 4);
        if (
          !isFlatGrassArea(blocks, surfaceHeights, x, z) ||
          surfaceHeights[columnIndex(x, z)] + 5 >= WORLD_HEIGHT ||
          trees.some((tree) => Math.hypot(tree.x - x, tree.z - z) < 8)
        ) {
          continue;
        }
        site = { x, z, groundY: surfaceHeights[columnIndex(x, z)] };
        break;
      }
      if (!site) {
        continue;
      }

      for (const [height, radius, diamondRadius] of [
        [2, 1, 2],
        [3, 2, 3],
        [4, 1, null],
      ]) {
        for (let offsetZ = -radius; offsetZ <= radius; offsetZ += 1) {
          for (let offsetX = -radius; offsetX <= radius; offsetX += 1) {
            if (
              diamondRadius !== null &&
              Math.abs(offsetX) + Math.abs(offsetZ) > diamondRadius
            ) {
              continue;
            }
            const index = blockIndex(
              site.x + offsetX,
              site.groundY + height,
              site.z + offsetZ,
            );
            if (blocks[index] === Block.AIR) {
              blocks[index] = Block.OAK_LEAVES;
            }
          }
        }
      }
      for (let height = 1; height <= 4; height += 1) {
        blocks[blockIndex(site.x, site.groundY + height, site.z)] = Block.OAK_LOG;
      }

      trees.push({
        type: 'oak',
        x: site.x + 0.5,
        y: site.groundY + 1,
        z: site.z + 0.5,
        groundY: site.groundY,
      });
    }
  }
  return trees;
}

function createRockGroundItems(blocks, surfaceHeights, trees, random) {
  const byChunk = Array.from(
    { length: CHUNKS_PER_AXIS * CHUNKS_PER_AXIS },
    () => [],
  );
  const all = [];
  const occupied = new Set();

  for (const tree of trees) {
    const treeX = Math.floor(tree.x);
    const treeZ = Math.floor(tree.z);
    const candidates = [];
    for (let z = treeZ - 4; z <= treeZ + 4; z += 1) {
      for (let x = treeX - 4; x <= treeX + 4; x += 1) {
        const distanceSquared = (x - treeX) ** 2 + (z - treeZ) ** 2;
        if (
          x < 1 ||
          x >= WORLD_WIDTH - 1 ||
          z < 1 ||
          z >= WORLD_DEPTH - 1
        ) {
          continue;
        }
        const key = columnIndex(x, z);
        if (
          distanceSquared < 4 ||
          distanceSquared > 16 ||
          occupied.has(key) ||
          Math.abs(surfaceHeights[key] - tree.groundY) > 1 ||
          !isFlatGrassArea(blocks, surfaceHeights, x, z) ||
          blocks[blockIndex(x, surfaceHeights[key] + 1, z)] !== Block.AIR
        ) {
          continue;
        }
        candidates.push({ x, z, groundY: surfaceHeights[key] });
      }
    }

    for (let i = candidates.length - 1; i > 0; i -= 1) {
      const swapIndex = random.int(0, i);
      [candidates[i], candidates[swapIndex]] = [
        candidates[swapIndex],
        candidates[i],
      ];
    }
    const count = Math.min(random.int(5, 8), candidates.length);
    for (const candidate of candidates.slice(0, count)) {
      occupied.add(columnIndex(candidate.x, candidate.z));
      const item = {
        id: 'rock',
        x: candidate.x + 0.5,
        y: candidate.groundY + 1,
        z: candidate.z + 0.5,
      };
      all.push(item);
      const { chunkX: itemChunkX, chunkZ: itemChunkZ } = chunkIndexFor(
        candidate.x,
        candidate.z,
      );
      byChunk[itemChunkZ * CHUNKS_PER_AXIS + itemChunkX].push(item);
    }
  }
  return { all, byChunk };
}

function getCaveSpawnCandidates(blocks, caveMask, caveCells) {
  const byChunk = Array.from(
    { length: CHUNKS_PER_AXIS * CHUNKS_PER_AXIS },
    () => [],
  );
  const all = [];

  for (const index of caveCells) {
    const y = Math.floor(index / COLUMN_COUNT);
    const column = index - y * COLUMN_COUNT;
    const z = Math.floor(column / WORLD_WIDTH);
    const x = column - z * WORLD_WIDTH;
    if (
      y < 2 ||
      y >= WORLD_HEIGHT - 2 ||
      caveMask[index + COLUMN_COUNT] === 0 ||
      blocks[index - COLUMN_COUNT] === Block.AIR
    ) {
      continue;
    }

    const position = { x, y, z };
    const { chunkX, chunkZ } = chunkIndexFor(x, z);
    byChunk[chunkZ * CHUNKS_PER_AXIS + chunkX].push(position);
    all.push(position);
  }
  return { byChunk, all };
}

function addSpawn(worldSpawns, chunkSpawns, type, habitat, x, y, z, surfaceY) {
  const spawn = {
    type,
    habitat,
    x: x + 0.5,
    y: habitat === 'surface' ? surfaceY + 1 : y,
    z: z + 0.5,
  };
  const { chunkX, chunkZ } = chunkIndexFor(x, z);
  worldSpawns.push(spawn);
  chunkSpawns[chunkZ][chunkX].push(spawn);
  return spawn;
}

function createSpawns(
  blocks,
  caveMask,
  caveCells,
  surfaceHeights,
  chunkSpawns,
  random,
) {
  const worldSpawns = [];

  for (let chunkZ = 0; chunkZ < CHUNKS_PER_AXIS; chunkZ += 1) {
    for (let chunkX = 0; chunkX < CHUNKS_PER_AXIS; chunkX += 1) {
      if (random.next() < 0.42) {
        const count = random.int(1, 2);
        for (let mob = 0; mob < count; mob += 1) {
          const x = chunkX * CHUNK_SIZE + random.int(1, CHUNK_SIZE - 2);
          const z = chunkZ * CHUNK_SIZE + random.int(1, CHUNK_SIZE - 2);
          const surfaceY = surfaceHeights[columnIndex(x, z)];
          const type = PASSIVE_TYPES[random.int(0, PASSIVE_TYPES.length - 1)];
          addSpawn(worldSpawns, chunkSpawns, type, 'surface', x, surfaceY, z, surfaceY);
        }
      }
    }
  }

  const caveCandidates = getCaveSpawnCandidates(blocks, caveMask, caveCells);
  if (caveCandidates.all.length === 0) {
    throw new Error('Cave generation produced no valid hostile spawn locations.');
  }

  for (let chunkZ = 0; chunkZ < CHUNKS_PER_AXIS; chunkZ += 1) {
    for (let chunkX = 0; chunkX < CHUNKS_PER_AXIS; chunkX += 1) {
      const candidates =
        caveCandidates.byChunk[chunkZ * CHUNKS_PER_AXIS + chunkX];
      if (candidates.length === 0 || random.next() >= 0.3) {
        continue;
      }
      const position = candidates[random.int(0, candidates.length - 1)];
      const type = HOSTILE_TYPES[random.int(0, HOSTILE_TYPES.length - 1)];
      addSpawn(
        worldSpawns,
        chunkSpawns,
        type,
        'cave',
        position.x,
        position.y,
        position.z,
        0,
      );
    }
  }

  for (let i = 0; i < PASSIVE_TYPES.length; i += 1) {
    const type = PASSIVE_TYPES[i];
    if (worldSpawns.some((spawn) => spawn.type === type)) {
      continue;
    }
    const x = 8 + i * 16;
    const z = 8;
    const surfaceY = surfaceHeights[columnIndex(x, z)];
    addSpawn(worldSpawns, chunkSpawns, type, 'surface', x, surfaceY, z, surfaceY);
  }

  for (const type of HOSTILE_TYPES) {
    if (worldSpawns.some((spawn) => spawn.type === type)) {
      continue;
    }
    const position = caveCandidates.all[random.int(0, caveCandidates.all.length - 1)];
    addSpawn(
      worldSpawns,
      chunkSpawns,
      type,
      'cave',
      position.x,
      position.y,
      position.z,
      0,
    );
  }

  return worldSpawns;
}

function splitIntoChunks(blocks, surfaceHeights, chunkSpawns, chunkGroundItems) {
  const chunks = [];
  for (let chunkZ = 0; chunkZ < CHUNKS_PER_AXIS; chunkZ += 1) {
    const row = [];
    for (let chunkX = 0; chunkX < CHUNKS_PER_AXIS; chunkX += 1) {
      const chunkBlocks = new Uint8Array(CHUNK_AREA * WORLD_HEIGHT);
      const chunkSurfaceHeights = new Uint8Array(CHUNK_AREA);
      for (let localZ = 0; localZ < CHUNK_SIZE; localZ += 1) {
        for (let localX = 0; localX < CHUNK_SIZE; localX += 1) {
          const worldX = chunkX * CHUNK_SIZE + localX;
          const worldZ = chunkZ * CHUNK_SIZE + localZ;
          const localColumn = localZ * CHUNK_SIZE + localX;
          chunkSurfaceHeights[localColumn] =
            surfaceHeights[columnIndex(worldX, worldZ)];
          for (let y = 0; y < WORLD_HEIGHT; y += 1) {
            chunkBlocks[y * CHUNK_AREA + localColumn] =
              blocks[blockIndex(worldX, y, worldZ)];
          }
        }
      }
      row.push({
        chunkX,
        chunkZ,
        blocks: chunkBlocks,
        surfaceHeights: chunkSurfaceHeights,
        spawns: chunkSpawns[chunkZ][chunkX],
        groundItems: chunkGroundItems[chunkZ * CHUNKS_PER_AXIS + chunkX],
      });
    }
    chunks.push(row);
  }
  return chunks;
}

export function generateWorld(seed = 1) {
  const normalizedSeed = normalizeSeed(seed);
  const random = createRandom(normalizedSeed);
  const blocks = new Uint8Array(VOLUME);
  const { heights: surfaceHeights, rockySurface } =
    makeSurfaceHeights(normalizedSeed);

  for (let z = 0; z < WORLD_DEPTH; z += 1) {
    for (let x = 0; x < WORLD_WIDTH; x += 1) {
      const surfaceY = surfaceHeights[columnIndex(x, z)];
      for (let y = 0; y <= surfaceY; y += 1) {
        let block = Block.STONE;
        if (y === 0) {
          block = Block.BEDROCK;
        } else if (y === surfaceY) {
          block = rockySurface[columnIndex(x, z)] ? Block.STONE : Block.GRASS;
        } else if (y >= surfaceY - 3) {
          block = Block.DIRT;
        }
        blocks[blockIndex(x, y, z)] = block;
      }
    }
  }

  const { caveMask, caveCells } = carveCaves(
    blocks,
    surfaceHeights,
    normalizedSeed,
  );
  const placedCopper = placeCopper(
    blocks,
    surfaceHeights,
    rockySurface,
    random,
  );
  const caveOreCandidates = collectCaveWallCandidates(blocks, caveCells);
  const oreCounts = {
    copper: placedCopper,
    coal: placeVeins(
      blocks,
      caveOreCandidates.coal,
      caveOreCandidates.candidateMask,
      Block.COAL_ORE,
      220,
      random,
      3,
      5,
    ),
    iron: placeVeins(
      blocks,
      caveOreCandidates.iron,
      caveOreCandidates.candidateMask,
      Block.IRON_ORE,
      160,
      random,
      2,
      4,
    ),
    diamond: placeVeins(
      blocks,
      caveOreCandidates.diamond,
      caveOreCandidates.candidateMask,
      Block.DIAMOND_ORE,
      70,
      random,
      1,
      3,
    ),
    ruby: placeVeins(
      blocks,
      caveOreCandidates.iron,
      caveOreCandidates.candidateMask,
      Block.RUBY_ORE,
      80,
      random,
      2,
      3,
    ),
  };

  const trees = placeTrees(
    blocks,
    surfaceHeights,
    createRandom(normalizedSeed ^ 0x7f4a7c15),
  );
  const groundItems = createRockGroundItems(
    blocks,
    surfaceHeights,
    trees,
    createRandom(normalizedSeed ^ 0x94d049bb),
  );
  const chunkSpawns = Array.from({ length: CHUNKS_PER_AXIS }, () =>
    Array.from({ length: CHUNKS_PER_AXIS }, () => []),
  );
  const spawns = createSpawns(
    blocks,
    caveMask,
    caveCells,
    surfaceHeights,
    chunkSpawns,
    random,
  );
  const chunks = splitIntoChunks(
    blocks,
    surfaceHeights,
    chunkSpawns,
    groundItems.byChunk,
  );
  const spawnCounts = Object.fromEntries(
    [...PASSIVE_TYPES, ...HOSTILE_TYPES].map((type) => [
      type,
      spawns.filter((spawn) => spawn.type === type).length,
    ]),
  );

  return {
    seed: normalizedSeed,
    width: WORLD_WIDTH,
    depth: WORLD_DEPTH,
    height: WORLD_HEIGHT,
    chunkSize: CHUNK_SIZE,
    chunks,
    surfaceHeights,
    trees,
    groundItems: groundItems.all,
    groundItemCounts: { rock: groundItems.all.length },
    caveBlocks: caveCells.length,
    spawns,
    spawnCounts,
    oreCounts,
  };
}

export function getBlock(world, x, y, z) {
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(z) ||
    x < 0 ||
    x >= world.width ||
    z < 0 ||
    z >= world.depth
  ) {
    throw new RangeError('x and z must be integer coordinates inside the world.');
  }
  if (!Number.isInteger(y)) {
    throw new TypeError('y must be an integer coordinate.');
  }
  if (y < 0 || y >= world.height) {
    return Block.AIR;
  }

  const { chunkX, chunkZ } = chunkIndexFor(x, z);
  const chunk = world.chunks[chunkZ][chunkX];
  const localX = x % CHUNK_SIZE;
  const localZ = z % CHUNK_SIZE;
  const localColumn = localZ * CHUNK_SIZE + localX;
  return chunk.blocks[y * CHUNK_AREA + localColumn];
}

export function getSurfaceHeight(world, x, z) {
  if (
    !Number.isInteger(x) ||
    !Number.isInteger(z) ||
    x < 0 ||
    x >= world.width ||
    z < 0 ||
    z >= world.depth
  ) {
    throw new RangeError('x and z must be integer coordinates inside the world.');
  }
  return world.surfaceHeights[columnIndex(x, z)];
}
