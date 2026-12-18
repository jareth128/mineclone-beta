import assert from 'node:assert/strict';
import test from 'node:test';
import { createDurableItem } from '../src/item_durability.mjs';
import {
  canRockMine,
  hitWithRock,
  mineOreWithRock,
  ROCK_DAMAGE,
  ROCK_THROW_SPEED,
  throwRock,
} from '../src/rock_tool.mjs';
import { Block } from '../src/world_gen.mjs';

test('rock mines every ore and does not mine non-ore blocks', () => {
  const ores = [
    Block.COAL_ORE,
    Block.IRON_ORE,
    Block.DIAMOND_ORE,
    Block.COPPER_ORE,
    Block.RUBY_ORE,
  ];
  for (const ore of ores) {
    assert.equal(canRockMine(ore), true);
  }
  assert.equal(canRockMine(Block.STONE), false);
  assert.deepEqual(mineOreWithRock(createDurableItem('rock'), Block.STONE), {
    mined: false,
    blockType: Block.STONE,
  });

  const rock = createDurableItem('rock', 1);
  assert.deepEqual(mineOreWithRock(rock, Block.COAL_ORE), {
    mined: true,
    blockType: Block.COAL_ORE,
    used: true,
    broken: true,
    durability: 0,
    maxDurability: 65,
  });
  assert.equal(mineOreWithRock(rock, Block.IRON_ORE).mined, false);
});

test('rock hits deal damage and consume one use', () => {
  const rock = createDurableItem('rock', 1);
  assert.deepEqual(hitWithRock(rock), {
    used: true,
    broken: true,
    durability: 0,
    maxDurability: 65,
    damage: ROCK_DAMAGE,
  });
  assert.equal(hitWithRock(rock).damage, 0);
});

test('throwing rock returns a normalized, damaging projectile and consumes one use', () => {
  const rock = createDurableItem('rock', 2);
  const result = throwRock(
    rock,
    { x: 1, y: 2, z: 3 },
    { x: 3, y: 0, z: 4 },
  );
  assert.equal(result.used, true);
  assert.equal(result.broken, false);
  assert.equal(result.durability, 1);
  assert.equal(result.maxDurability, 65);
  assert.deepEqual(result.projectile.position, { x: 1, y: 2, z: 3 });
  assert.ok(Math.abs(result.projectile.velocity.x - 7.2) < 1e-12);
  assert.equal(result.projectile.velocity.y, 0);
  assert.ok(Math.abs(result.projectile.velocity.z - 9.6) < 1e-12);
  assert.equal(result.projectile.damage, ROCK_DAMAGE);
  assert.equal(ROCK_THROW_SPEED, 12);
  assert.equal(
    throwRock(rock, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }).broken,
    true,
  );
  assert.equal(
    throwRock(rock, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }).projectile,
    null,
  );
});

test('throwing rejects invalid coordinates, directions, and speeds', () => {
  const rock = createDurableItem('rock');
  assert.throws(
    () => throwRock(rock, { x: 0, y: 0 }, { x: 1, y: 0, z: 0 }),
    TypeError,
  );
  assert.throws(
    () => throwRock(rock, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }),
    RangeError,
  );
  assert.throws(
    () => throwRock(rock, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 0),
    RangeError,
  );
});
