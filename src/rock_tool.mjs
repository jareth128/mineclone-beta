import { useDurableItem } from './item_durability.mjs';
import { Block } from './world_gen.mjs';

export const ROCK_DAMAGE = 4;
export const ROCK_THROW_SPEED = 12;

const MINEABLE_ORES = new Set([
  Block.COAL_ORE,
  Block.IRON_ORE,
  Block.DIAMOND_ORE,
  Block.COPPER_ORE,
  Block.RUBY_ORE,
]);

const VALID_BLOCKS = new Set(Object.values(Block));

function readVector(vector, name) {
  if (
    !vector ||
    !Number.isFinite(vector.x) ||
    !Number.isFinite(vector.y) ||
    !Number.isFinite(vector.z)
  ) {
    throw new TypeError(`${name} must have finite x, y, and z coordinates.`);
  }
  return { x: vector.x, y: vector.y, z: vector.z };
}

export function canRockMine(blockType) {
  if (!VALID_BLOCKS.has(blockType)) {
    throw new RangeError(`Unsupported block type: ${blockType}`);
  }
  return MINEABLE_ORES.has(blockType);
}

export function mineOreWithRock(item, blockType) {
  if (!canRockMine(blockType)) {
    return { mined: false, blockType };
  }
  const use = useDurableItem(item);
  return { mined: use.used, blockType, ...use };
}

export function hitWithRock(item) {
  const use = useDurableItem(item);
  return { ...use, damage: use.used ? ROCK_DAMAGE : 0 };
}

export function throwRock(
  item,
  origin,
  direction,
  speed = ROCK_THROW_SPEED,
) {
  const position = readVector(origin, 'origin');
  const aim = readVector(direction, 'direction');
  if (!Number.isFinite(speed) || speed <= 0) {
    throw new RangeError('speed must be a finite positive number.');
  }

  const length = Math.hypot(aim.x, aim.y, aim.z);
  if (length === 0) {
    throw new RangeError('direction must not be zero.');
  }

  const use = useDurableItem(item);
  const projectile = use.used
    ? {
        id: 'rock',
        position,
        velocity: {
          x: (aim.x / length) * speed,
          y: (aim.y / length) * speed,
          z: (aim.z / length) * speed,
        },
        damage: ROCK_DAMAGE,
      }
    : null;
  return { ...use, projectile };
}
