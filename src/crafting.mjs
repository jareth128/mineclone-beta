export const CRAFTING_TABS = Object.freeze([
  Object.freeze({ id: 'combat', label: 'Combat' }),
  Object.freeze({ id: 'tools', label: 'Tools' }),
  Object.freeze({ id: 'blocks', label: 'Blocks' }),
  Object.freeze({ id: 'smelting', label: 'Smelting' }),
  Object.freeze({ id: 'miscellaneous', label: 'Miscellaneous' }),
]);

const RECIPE_CATEGORIES = new Set(CRAFTING_TABS.map(({ id }) => id));

function makeRecipe(id, category, ingredients, output, fuel = null) {
  return Object.freeze({
    id,
    category,
    ingredients: Object.freeze(ingredients),
    output: Object.freeze(output),
    ...(fuel
      ? {
          fuel: Object.freeze(
            fuel.map((option) => Object.freeze(option)),
          ),
        }
      : {}),
  });
}

const recipes = [];

for (const [tier, material] of [
  ['wooden', 'wooden_planks'],
  ['stone', 'stone'],
  ['copper', 'copper_ingot'],
  ['iron', 'iron_ingot'],
  ['ruby', 'ruby'],
  ['diamond', 'diamond'],
]) {
  const toolMaterial = tier === 'wooden' ? 'wooden_planks' : material;
  const toolRecipes = [
    ['sword', 2, 0],
    ['axe', 3, 1],
    ['pickaxe', 3, 1],
    ['shovel', 1, 1],
  ];
  recipes.push(
    ...toolRecipes.map(([tool, materialCount, handleCount]) =>
      makeRecipe(
        `${tier}_${tool}`,
        tool === 'sword' || tool === 'axe' ? 'combat' : 'tools',
        {
          [toolMaterial]: materialCount,
          ...(tier === 'wooden'
            ? {}
            : { wooden_planks: handleCount + 1 }),
        },
        { id: `${tier}_${tool}`, count: 1 },
      ),
    ),
  );
}

for (const [tier, material] of [
  ['wooden', 'wooden_planks'],
  ['stone', 'stone'],
  ['copper', 'copper_ingot'],
]) {
  const frame = tier === 'wooden' ? {} : { wooden_planks: 1 };
  const ignition = { stone_rock: 1 };
  recipes.push(
    makeRecipe(
      `${tier}_flintlock`,
      'combat',
      { ...frame, [material]: 2, ...ignition },
      { id: `${tier}_flintlock`, count: 1 },
    ),
    makeRecipe(
      `${tier}_musket`,
      'combat',
      { ...frame, [material]: 3, ...ignition },
      { id: `${tier}_musket`, count: 1 },
    ),
  );
}

recipes.push(
  makeRecipe(
    'wooden_bow',
    'combat',
    { wooden_planks: 3, oak_leaves: 3 },
    { id: 'wooden_bow', count: 1 },
  ),
  makeRecipe(
    'wooden_crossbow',
    'combat',
    { wooden_planks: 3, oak_leaves: 2, iron_ingot: 1 },
    { id: 'wooden_crossbow', count: 1 },
  ),
  makeRecipe(
    'wooden_arrow',
    'combat',
    { wooden_planks: 1, stone_rock: 1 },
    { id: 'wooden_arrow', count: 4 },
  ),
  makeRecipe(
    'shield',
    'combat',
    { wooden_planks: 6, iron_ingot: 1 },
    { id: 'shield', count: 1 },
  ),
  makeRecipe(
    'ruby_katana',
    'combat',
    { ruby: 3, wooden_planks: 1 },
    { id: 'ruby_katana', count: 1 },
  ),
  makeRecipe(
    'wooden_planks',
    'blocks',
    { oak_log: 1 },
    { id: 'wooden_planks', count: 4 },
  ),
  makeRecipe(
    'stone_bricks',
    'blocks',
    { stone: 4 },
    { id: 'stone_bricks', count: 4 },
  ),
  makeRecipe(
    'sandstone',
    'blocks',
    { sand: 4 },
    { id: 'sandstone', count: 4 },
  ),
  makeRecipe(
    'smooth_iron_block',
    'blocks',
    { iron_ingot: 9 },
    { id: 'smooth_iron_block', count: 1 },
  ),
  makeRecipe(
    'wooden_door',
    'blocks',
    { wooden_planks: 6 },
    { id: 'wooden_door', count: 1 },
  ),
  makeRecipe(
    'iron_door',
    'blocks',
    { iron_ingot: 6 },
    { id: 'iron_door', count: 1 },
  ),
  makeRecipe(
    'sliced_apple',
    'miscellaneous',
    { apple: 1 },
    { id: 'sliced_apple', count: 2 },
  ),
);

for (const [ore, product] of [
  ['coal_ore', 'coal'],
  ['copper_ore', 'copper_ingot'],
  ['iron_ore', 'iron_ingot'],
  ['ruby_ore', 'ruby'],
  ['diamond_ore', 'diamond'],
  ['raw_beef', 'cooked_beef'],
  ['raw_duck', 'cooked_duck'],
  ['raw_porkchop', 'cooked_porkchop'],
]) {
  recipes.push(
    makeRecipe(
      `smelt_${ore}`,
      'smelting',
      { [ore]: 1 },
      { id: product, count: 1 },
      [{ coal: 1 }, { wooden_planks: 2 }],
    ),
  );
}

export const CRAFTING_RECIPES = Object.freeze(recipes);
const recipesById = new Map(CRAFTING_RECIPES.map((recipe) => [recipe.id, recipe]));

function getRecipe(recipeId) {
  const recipe = recipesById.get(recipeId);
  if (!recipe) {
    throw new RangeError(`Unknown crafting recipe: ${recipeId}`);
  }
  return recipe;
}

function validateQuantity(quantity) {
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new RangeError('quantity must be a positive safe integer.');
  }
}

function copyInventory(inventory) {
  if (
    inventory === null ||
    typeof inventory !== 'object' ||
    Array.isArray(inventory)
  ) {
    throw new TypeError('inventory must be an object of item counts.');
  }

  const copy = {};
  for (const [itemId, count] of Object.entries(inventory)) {
    if (!Number.isSafeInteger(count) || count < 0) {
      throw new RangeError(
        `inventory count for ${itemId} must be a non-negative safe integer.`,
      );
    }
    copy[itemId] = count;
  }
  return copy;
}

function scaleCounts(counts, quantity) {
  return Object.fromEntries(
    Object.entries(counts).map(([itemId, count]) => {
      const total = count * quantity;
      if (!Number.isSafeInteger(total)) {
        throw new RangeError(`quantity is too large for ${itemId}.`);
      }
      return [itemId, total];
    }),
  );
}

function applyRecipe(inventory, recipe, quantity, fuelOption = null) {
  const required = scaleCounts(recipe.ingredients, quantity);
  if (fuelOption) {
    for (const [itemId, count] of Object.entries(
      scaleCounts(fuelOption, quantity),
    )) {
      required[itemId] = (required[itemId] ?? 0) + count;
    }
  }

  for (const [itemId, count] of Object.entries(required)) {
    if ((inventory[itemId] ?? 0) < count) {
      return {
        crafted: false,
        reason: 'insufficient_ingredients',
        recipe,
        inventory,
      };
    }
  }

  for (const [itemId, count] of Object.entries(required)) {
    inventory[itemId] -= count;
  }
  const outputCount = recipe.output.count * quantity;
  const outputTotal = (inventory[recipe.output.id] ?? 0) + outputCount;
  if (!Number.isSafeInteger(outputTotal)) {
    throw new RangeError(`output count is too large for ${recipe.output.id}.`);
  }
  inventory[recipe.output.id] = outputTotal;

  return {
    crafted: true,
    recipe,
    output: { id: recipe.output.id, count: outputCount },
    inventory,
  };
}

export function getRecipes(category) {
  if (!RECIPE_CATEGORIES.has(category)) {
    throw new RangeError(`Unknown crafting category: ${category}`);
  }
  return CRAFTING_RECIPES.filter((recipe) => recipe.category === category);
}

export function craftItem(inventory, recipeId, quantity = 1) {
  validateQuantity(quantity);
  const recipe = getRecipe(recipeId);
  if (recipe.category === 'smelting') {
    throw new RangeError('Use smeltItem() for smelting recipes.');
  }
  return applyRecipe(copyInventory(inventory), recipe, quantity);
}

export function smeltItem(inventory, recipeId, quantity = 1) {
  validateQuantity(quantity);
  const recipe = getRecipe(recipeId);
  if (recipe.category !== 'smelting') {
    throw new RangeError('smeltItem() requires a smelting recipe.');
  }

  const copy = copyInventory(inventory);
  for (const fuelOption of recipe.fuel) {
    const required = {
      ...scaleCounts(recipe.ingredients, quantity),
    };
    for (const [itemId, count] of Object.entries(
      scaleCounts(fuelOption, quantity),
    )) {
      required[itemId] = (required[itemId] ?? 0) + count;
    }
    if (
      Object.entries(required).every(
        ([itemId, count]) => (copy[itemId] ?? 0) >= count,
      )
    ) {
      return applyRecipe(copy, recipe, quantity, fuelOption);
    }
  }

  return {
    crafted: false,
    reason: 'insufficient_ingredients',
    recipe,
    inventory: copy,
  };
}
