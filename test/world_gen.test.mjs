import assert from 'node:assert/strict';
import test from 'node:test';
import {
  Block,
  CHUNK_SIZE,
  CHUNKS_PER_AXIS,
  WORLD_DEPTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  generateWorld,
  getBlock,
  getSurfaceHeight,
} from '../src/world_gen.mjs';

const seed = 20261217;
const world = generateWorld(seed);

test('generates the requested world dimensions and 16x16 chunk grid', () => {
  assert.equal(world.width, 256);
  assert.equal(world.depth, 256);
  assert.equal(world.height, 64);
  assert.equal(world.chunkSize, 16);
  assert.equal(world.chunks.length, CHUNKS_PER_AXIS);
  assert.ok(world.chunks.every((row) => row.length === CHUNKS_PER_AXIS));
  assert.ok(
    world.chunks.flat().every(
      (chunk) =>
        chunk.blocks.length === CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT,
    ),
  );
  assert.equal(world.width, WORLD_WIDTH);
  assert.equal(world.depth, WORLD_DEPTH);
});

test('generates caves and ore in the requested depth bands', () => {
  assert.ok(world.caveBlocks > 0);
  assert.ok(world.oreCounts.coal > 0);
  assert.ok(world.oreCounts.iron > 0);
  assert.ok(world.oreCounts.ruby > 0);
  assert.ok(world.oreCounts.diamond > 0);
  assert.ok(world.oreCounts.copper > 0);

  let exposedCopper = 0;
  for (let z = 0; z < world.depth; z += 1) {
    for (let x = 0; x < world.width; x += 1) {
      const surfaceY = getSurfaceHeight(world, x, z);
      const topBlock = getBlock(world, x, surfaceY, z);
      assert.ok(
        topBlock === Block.GRASS ||
          topBlock === Block.STONE ||
          topBlock === Block.COPPER_ORE,
      );
      if (topBlock === Block.COPPER_ORE) {
        exposedCopper += 1;
      }

      for (let y = 1; y < world.height; y += 1) {
        const block = getBlock(world, x, y, z);
        if (block === Block.COPPER_ORE) {
          assert.ok(y >= surfaceY - 7 && y <= surfaceY);
        } else if (block === Block.COAL_ORE) {
          assert.ok(y >= 22);
        } else if (block === Block.IRON_ORE) {
          assert.ok(y >= 12 && y < 22);
        } else if (block === Block.RUBY_ORE) {
          assert.ok(y >= 12 && y < 22);
        } else if (block === Block.DIAMOND_ORE) {
          assert.ok(y >= 2 && y < 12);
        }
      }
    }
  }
  assert.ok(exposedCopper > 0);
});

test('spawns passive mobs on the surface and hostiles only in caves', () => {
  const passiveTypes = new Set(['cow', 'pig', 'duck']);
  const hostileTypes = new Set(['zombie', 'skeleton', 'spider']);
  for (const type of [...passiveTypes, ...hostileTypes]) {
    assert.ok(world.spawnCounts[type] > 0, `expected at least one ${type}`);
  }

  for (const spawn of world.spawns) {
    const x = Math.floor(spawn.x);
    const y = Math.floor(spawn.y);
    const z = Math.floor(spawn.z);
    if (passiveTypes.has(spawn.type)) {
      assert.equal(spawn.habitat, 'surface');
      assert.equal(y, getSurfaceHeight(world, x, z) + 1);
      assert.notEqual(getBlock(world, x, y - 1, z), Block.AIR);
    } else {
      assert.ok(hostileTypes.has(spawn.type));
      assert.equal(spawn.habitat, 'cave');
      assert.equal(getBlock(world, x, y, z), Block.AIR);
      assert.equal(getBlock(world, x, y + 1, z), Block.AIR);
      assert.notEqual(getBlock(world, x, y - 1, z), Block.AIR);
      assert.ok(y < getSurfaceHeight(world, x, z) - 3);
    }
  }
});

test('places trees on flat grass and abundant rock pickups beside them', () => {
  assert.ok(world.trees.length > 0);
  assert.ok(world.groundItems.length > world.trees.length * 3);
  assert.equal(world.groundItemCounts.rock, world.groundItems.length);

  for (const tree of world.trees) {
    const x = Math.floor(tree.x);
    const z = Math.floor(tree.z);
    assert.equal(getBlock(world, x, tree.groundY, z), Block.GRASS);
    assert.equal(getBlock(world, x, tree.groundY + 1, z), Block.OAK_LOG);
    assert.equal(getBlock(world, x, tree.groundY + 4, z), Block.OAK_LOG);
    assert.equal(getBlock(world, x, tree.groundY + 2, z), Block.OAK_LOG);
  }

  for (const item of world.groundItems) {
    const x = Math.floor(item.x);
    const z = Math.floor(item.z);
    const surfaceY = getSurfaceHeight(world, x, z);
    assert.equal(item.id, 'rock');
    assert.equal(item.y, surfaceY + 1);
    assert.equal(getBlock(world, x, surfaceY, z), Block.GRASS);
    assert.ok(
      world.trees.some(
        (tree) => Math.hypot(tree.x - item.x, tree.z - item.z) <= 4,
      ),
    );

    const heights = [];
    for (let offsetZ = -1; offsetZ <= 1; offsetZ += 1) {
      for (let offsetX = -1; offsetX <= 1; offsetX += 1) {
        heights.push(getSurfaceHeight(world, x + offsetX, z + offsetZ));
      }
    }
    assert.ok(Math.max(...heights) - Math.min(...heights) <= 1);
    assert.ok(
      world.chunks
        .flat()
        .some((chunk) => chunk.groundItems.includes(item)),
    );
  }
});

test('generation is deterministic for the same seed', () => {
  const repeat = generateWorld(seed);
  assert.deepEqual(repeat.oreCounts, world.oreCounts);
  assert.deepEqual(repeat.spawnCounts, world.spawnCounts);
  assert.deepEqual(repeat.trees, world.trees);
  assert.deepEqual(repeat.groundItems, world.groundItems);
  for (const [x, y, z] of [[0, 0, 0], [15, 30, 15], [128, 12, 128], [255, 40, 255]]) {
    assert.equal(getBlock(repeat, x, y, z), getBlock(world, x, y, z));
  }
});
