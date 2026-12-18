import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { CRAFTING_RECIPES, CRAFTING_TABS } from '../src/crafting.mjs';

class FakeElement {
  constructor() {
    this.children = [];
    this.events = {};
    this.dataset = {};
    this.classes = new Set();
    this.hidden = false;
    this.classList = {
      add: (...values) => values.forEach((value) => this.classes.add(value)),
      remove: (...values) => values.forEach((value) => this.classes.delete(value)),
      contains: (value) => this.classes.has(value),
    };
  }

  append(...children) {
    this.children.push(...children);
  }

  replaceChildren(...children) {
    this.children = [...children];
  }

  addEventListener(type, callback) {
    this.events[type] = callback;
  }

  setAttribute(name, value) {
    this[name] = value;
  }
}

function loadGamePage() {
  const html = readFileSync(
    fileURLToPath(new URL('../index.html', import.meta.url)),
    'utf8',
  );
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  assert.ok(script, 'index.html should contain a standalone game script');
  assert.doesNotMatch(html, /<script[^>]+type="module"/);

  const selectors = [
    '#crafting-tabs',
    '#recipe-grid',
    '#inventory-list',
    '#item-total',
    '#crafting-status',
    '#world-grid',
    '#hotbar',
    '#game-overlay',
    '#game-panels',
    '#overlay-title',
    '#player-position',
    '#world-clock',
    '#health-icons',
    '#hunger-icons',
    '#health-value',
    '#hunger-value',
    '#equipped-item',
    '#close-panel',
  ];
  const elements = new Map(
    selectors.map((selector) => [selector, new FakeElement()]),
  );
  elements.get('#game-overlay').hidden = true;
  const document = {
    events: {},
    querySelector: (selector) => elements.get(selector),
    createElement: () => new FakeElement(),
    addEventListener(type, callback) {
      this.events[type] = callback;
    },
  };
  const context = vm.createContext({
    document,
    setTimeout,
    clearTimeout,
    performance: { now: () => 0 },
    requestAnimationFrame: () => 1,
  });
  vm.runInContext(script, context);

  return { context, document, elements };
}

function pressKey(document, key) {
  document.events.keydown({ key, preventDefault() {} });
}

function cellAt(elements, x, y) {
  return elements
    .get('#world-grid')
    .children.find(
      (cell) => cell.dataset.x === String(x) && cell.dataset.z === String(y),
    );
}

test('WASD moves in the finite 256x256 world and E/I open the matching panels', () => {
  const { context, document, elements } = loadGamePage();

  for (const key of ['w', 'a', 's', 'd']) {
    pressKey(document, key);
  }
  assert.equal(elements.get('#player-position').textContent, '128, 128 / 256');
  pressKey(document, 'd');
  assert.equal(elements.get('#player-position').textContent, '129, 128 / 256');
  assert.equal(vm.runInContext('terrain.length', context), 256 * 256);
  vm.runInContext('player.x = 0', context);
  pressKey(document, 'a');
  assert.equal(vm.runInContext('player.x', context), 0);

  pressKey(document, 'e');
  assert.equal(elements.get('#game-overlay').hidden, false);
  assert.equal(
    elements.get('#game-panels').classList.contains('mode-crafting'),
    true,
  );
  pressKey(document, 'i');
  assert.equal(
    elements.get('#game-panels').classList.contains('mode-inventory'),
    true,
  );
  pressKey(document, 'Escape');
  assert.equal(elements.get('#game-overlay').hidden, true);
  assert.equal(elements.get('#world-clock').textContent, 'Day 1 · Daytime');
});

test('single-click attacks creatures; double-click breaks and places blocks', async () => {
  const { context, document, elements } = loadGamePage();
  vm.runInContext(
    "mobs[0].id = 'zombie'; mobs[0].name = 'Zombie'; mobs[0].health = 10; mobs[0].x = player.x + 1; mobs[0].z = player.z; renderWorld()",
    context,
  );
  const zombie = cellAt(elements, 129, 128);
  zombie.events.click();
  await new Promise((resolve) => setTimeout(resolve, 290));
  assert.match(elements.get('#crafting-status').textContent, /Zombie hit/);

  cellAt(elements, 132, 128).events.dblclick({ preventDefault() {} });
  assert.equal(vm.runInContext("worldBlocks.has('132,128')", context), false);
  assert.equal(vm.runInContext('inventory.oak_log', context), 1);

  cellAt(elements, 128, 129).events.dblclick({ preventDefault() {} });
  assert.equal(vm.runInContext("terrain[worldIndex(128, 129)]", context), 'air');
  cellAt(elements, 128, 129).events.dblclick({ preventDefault() {} });
  assert.equal(vm.runInContext("worldBlocks.get('128,129')", context), 'oak_log');
  assert.equal(vm.runInContext('inventory.oak_log', context), 0);
});

test('standalone page recipe data matches the tested crafting catalog', () => {
  const { context } = loadGamePage();
  assert.deepEqual(
    JSON.parse(vm.runInContext('JSON.stringify(CRAFTING_RECIPES)', context)),
    CRAFTING_RECIPES,
  );
  assert.deepEqual(
    JSON.parse(vm.runInContext('JSON.stringify(CRAFTING_TABS)', context)),
    CRAFTING_TABS,
  );
});

test('hunger decreases over time and eating food restores it', () => {
  const { context } = loadGamePage();
  vm.runInContext('player.hunger = 10; updateSurvival(40); eatFood("apple")', context);
  assert.equal(vm.runInContext('player.hunger', context), 13);
  assert.equal(vm.runInContext('inventory.apple', context), 2);
});

test('ranged weapons consume ammunition and shields reduce hostile damage', () => {
  const { context, elements } = loadGamePage();
  vm.runInContext(
    "mobs[0].id = 'zombie'; mobs[0].name = 'Zombie'; mobs[0].health = 20; mobs[0].x = player.x + 1; mobs[0].z = player.z; inventory.wooden_arrow = 2; equippedItem = 'wooden_bow'; render(); attackAt(mobs[0].x, mobs[0].z)",
    context,
  );
  assert.equal(vm.runInContext('inventory.wooden_arrow', context), 1);
  assert.equal(vm.runInContext('mobs[0].health', context), 16);
  assert.equal(elements.get('#equipped-item').textContent, 'Wooden Bow');

  vm.runInContext(
    "equippedItem = 'shield'; player.health = 20; mobs[0].x = player.x + 1; mobs[0].z = player.z; mobs[0].attackCooldown = 0; updateMobs(0.01)",
    context,
  );
  assert.equal(vm.runInContext('player.health', context), 18.25);
  assert.equal(vm.runInContext('durability.shield', context), 84);
});
