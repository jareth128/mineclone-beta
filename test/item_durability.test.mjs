import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDurableItem,
  MAX_DURABILITY,
  useDurableItem,
} from '../src/item_durability.mjs';

test('all tool tiers have their configured maximum uses', () => {
  for (const [tier, uses] of [
    ['wooden', 150],
    ['stone', 225],
    ['copper', 250],
    ['iron', 450],
    ['ruby', 750],
    ['diamond', 950],
  ]) {
    for (const tool of ['sword', 'axe', 'pickaxe', 'shovel']) {
      const itemId = `${tier}_${tool}`;
      assert.equal(MAX_DURABILITY[itemId], uses);
      assert.equal(createDurableItem(itemId).durability, uses);
    }
  }
});

test('bow, crossbow, and shield have their configured maximum uses', () => {
  for (const [itemId, uses] of [
    ['wooden_bow', 234],
    ['wooden_crossbow', 158],
    ['shield', 85],
    ['rock', 65],
    ['ruby_katana', 1250],
    ['ruby_shield', 750],
  ]) {
    assert.equal(MAX_DURABILITY[itemId], uses);
    assert.equal(createDurableItem(itemId).durability, uses);
  }
});

test('each use consumes exactly one durability and the item breaks at zero', () => {
  const item = createDurableItem('wooden_sword', 2);

  assert.deepEqual(useDurableItem(item), {
    used: true,
    broken: false,
    durability: 1,
    maxDurability: 150,
  });
  assert.deepEqual(useDurableItem(item), {
    used: true,
    broken: true,
    durability: 0,
    maxDurability: 150,
  });
  assert.deepEqual(useDurableItem(item), {
    used: false,
    broken: true,
    durability: 0,
    maxDurability: 150,
  });
  assert.equal(item.durability, 0);
});

test('saved durability can be restored and invalid items are rejected', () => {
  assert.equal(createDurableItem('diamond_pickaxe', 42).durability, 42);
  assert.throws(() => createDurableItem('wooden_arrow'), RangeError);
  assert.throws(() => createDurableItem('shield', 86), RangeError);
  assert.throws(
    () => useDurableItem({ id: 'wooden_bow', durability: -1, maxDurability: 234 }),
    RangeError,
  );
});
