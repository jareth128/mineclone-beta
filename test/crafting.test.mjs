import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CRAFTING_RECIPES,
  CRAFTING_TABS,
  craftItem,
  getRecipes,
  smeltItem,
} from '../src/crafting.mjs';

test('exposes all five crafting tabs with recipes in each category', () => {
  assert.deepEqual(
    CRAFTING_TABS.map(({ id }) => id),
    ['combat', 'tools', 'blocks', 'smelting', 'miscellaneous'],
  );
  for (const { id } of CRAFTING_TABS) {
    assert.ok(getRecipes(id).length > 0, `${id} should have recipes`);
    assert.ok(getRecipes(id).every((recipe) => recipe.category === id));
  }
});

test('combat and tool tabs include every weapon and tool tier', () => {
  for (const tier of ['wooden', 'stone', 'copper', 'iron', 'ruby', 'diamond']) {
    for (const itemType of ['sword', 'axe']) {
      assert.ok(
        getRecipes('combat').some((recipe) => recipe.output.id === `${tier}_${itemType}`),
      );
    }
    for (const itemType of ['pickaxe', 'shovel']) {
      assert.ok(
        getRecipes('tools').some((recipe) => recipe.output.id === `${tier}_${itemType}`),
      );
    }
  }

  for (const id of [
    'wooden_flintlock',
    'stone_flintlock',
    'copper_flintlock',
    'wooden_musket',
    'stone_musket',
    'copper_musket',
    'wooden_bow',
    'wooden_crossbow',
  ]) {
    assert.ok(getRecipes('combat').some((recipe) => recipe.output.id === id));
  }
});

test('crafts items without mutating the supplied inventory', () => {
  const inventory = { wooden_planks: 2, stone_rock: 1 };
  const result = craftItem(inventory, 'wooden_flintlock');

  assert.equal(result.crafted, true);
  assert.deepEqual(result.output, { id: 'wooden_flintlock', count: 1 });
  assert.deepEqual(result.inventory, {
    wooden_planks: 0,
    stone_rock: 0,
    wooden_flintlock: 1,
  });
  assert.deepEqual(inventory, { wooden_planks: 2, stone_rock: 1 });
});

test('crafting checks all ingredients and quantities before consuming anything', () => {
  const inventory = { wooden_planks: 2, stone_rock: 1 };
  const result = craftItem(inventory, 'wooden_flintlock', 2);

  assert.equal(result.crafted, false);
  assert.equal(result.reason, 'insufficient_ingredients');
  assert.deepEqual(result.inventory, inventory);
});

test('recipe ingredients are existing materials or items produced by recipes', () => {
  const existingMaterials = new Set([
    'apple',
    'coal_ore',
    'copper_ore',
    'diamond_ore',
    'iron_ore',
    'oak_leaves',
    'oak_log',
    'raw_beef',
    'raw_duck',
    'raw_porkchop',
    'ruby_ore',
    'sand',
    'stone',
    'stone_rock',
    'wooden_planks',
  ]);
  const recipeOutputs = new Set(
    CRAFTING_RECIPES.map((recipe) => recipe.output.id),
  );

  for (const recipe of CRAFTING_RECIPES) {
    for (const itemId of Object.keys(recipe.ingredients)) {
      assert.ok(
        existingMaterials.has(itemId) || recipeOutputs.has(itemId),
        `${recipe.id} uses unavailable ingredient ${itemId}`,
      );
    }
    for (const fuelOption of recipe.fuel ?? []) {
      for (const itemId of Object.keys(fuelOption)) {
        assert.ok(
          existingMaterials.has(itemId) || recipeOutputs.has(itemId),
          `${recipe.id} uses unavailable fuel ${itemId}`,
        );
      }
    }
  }
});

test('smelts ore and food using coal or planks as fuel', () => {
  const coalFueled = smeltItem(
    { iron_ore: 1, coal: 1 },
    'smelt_iron_ore',
  );
  assert.equal(coalFueled.crafted, true);
  assert.deepEqual(coalFueled.output, { id: 'iron_ingot', count: 1 });
  assert.deepEqual(coalFueled.inventory, {
    iron_ore: 0,
    coal: 0,
    iron_ingot: 1,
  });

  const woodFueled = smeltItem(
    { raw_beef: 2, wooden_planks: 4 },
    'smelt_raw_beef',
    2,
  );
  assert.equal(woodFueled.crafted, true);
  assert.deepEqual(woodFueled.output, { id: 'cooked_beef', count: 2 });
  assert.deepEqual(woodFueled.inventory, {
    raw_beef: 0,
    wooden_planks: 0,
    cooked_beef: 2,
  });
});

test('smelting fails without enough fuel or ingredients and does not partially consume', () => {
  const inventory = { iron_ore: 2, wooden_planks: 2 };
  const result = smeltItem(inventory, 'smelt_iron_ore', 2);

  assert.equal(result.crafted, false);
  assert.equal(result.reason, 'insufficient_ingredients');
  assert.deepEqual(result.inventory, inventory);
});

test('rejects invalid categories, recipe modes, inventory, and quantities', () => {
  assert.throws(() => getRecipes('unknown'), RangeError);
  assert.throws(() => craftItem({}, 'smelt_iron_ore'), RangeError);
  assert.throws(() => smeltItem({}, 'wooden_sword'), RangeError);
  assert.throws(() => craftItem({}, 'missing_recipe'), RangeError);
  assert.throws(() => craftItem([], 'wooden_sword'), TypeError);
  assert.throws(() => craftItem({ stone: -1 }, 'stone_sword'), RangeError);
  assert.throws(() => craftItem({}, 'wooden_sword', 0), RangeError);
  assert.throws(
    () =>
      craftItem(
        { oak_log: 1, wooden_planks: Number.MAX_SAFE_INTEGER },
        'wooden_planks',
      ),
    RangeError,
  );
  assert.ok(Object.isFrozen(CRAFTING_RECIPES));
});
