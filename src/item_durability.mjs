const TOOL_DURABILITY = Object.freeze({
  wooden: 150,
  stone: 225,
  copper: 250,
  iron: 450,
  ruby: 750,
  diamond: 950,
});

const TOOL_TYPES = ['sword', 'axe', 'pickaxe', 'shovel'];
const durabilityLimits = {};

for (const [tier, uses] of Object.entries(TOOL_DURABILITY)) {
  for (const tool of TOOL_TYPES) {
    durabilityLimits[`${tier}_${tool}`] = uses;
  }
}

Object.assign(durabilityLimits, {
  wooden_bow: 234,
  wooden_crossbow: 158,
  shield: 85,
  rock: 65,
  ruby_katana: 1250,
  ruby_shield: 750,
});

export const MAX_DURABILITY = Object.freeze(durabilityLimits);

function getLimit(itemId) {
  if (
    typeof itemId !== 'string' ||
    !Object.prototype.hasOwnProperty.call(MAX_DURABILITY, itemId)
  ) {
    throw new RangeError(`Unsupported durable item: ${itemId}`);
  }
  return MAX_DURABILITY[itemId];
}

export function createDurableItem(itemId, durability = getLimit(itemId)) {
  const maxDurability = getLimit(itemId);
  if (!Number.isInteger(durability) || durability < 0 || durability > maxDurability) {
    throw new RangeError(
      `durability must be an integer between 0 and ${maxDurability}.`,
    );
  }
  return { id: itemId, durability, maxDurability };
}

export function useDurableItem(item) {
  if (!item || typeof item !== 'object') {
    throw new TypeError('item must be created with createDurableItem().');
  }

  const maxDurability = getLimit(item.id);
  if (
    item.maxDurability !== maxDurability ||
    !Number.isInteger(item.durability) ||
    item.durability < 0 ||
    item.durability > maxDurability
  ) {
    throw new RangeError('item has invalid durability state.');
  }

  if (item.durability === 0) {
    return {
      used: false,
      broken: true,
      durability: 0,
      maxDurability,
    };
  }

  item.durability -= 1;
  return {
    used: true,
    broken: item.durability === 0,
    durability: item.durability,
    maxDurability,
  };
}
