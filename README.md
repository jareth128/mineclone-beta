# mineclone-beta
a blocky survival game

## Textures

Starter pixel-art textures are in `assets/textures/`:

- `player/player_skin.png` is a 64x64 player skin atlas.
- `mobs/` contains 64x64 UV atlases for zombies, skeletons, spiders, cows,
  pigs, and ducks. Match each model's UV layout to its atlas.
- `blocks/` contains 16x16 block-face textures. Door atlases are 16x32, with
  the upper and lower panels stacked vertically. `wooden_planks.png` is the
  shared planks texture. `ruby_ore.png` textures the ruby ore block.
- `items/` contains 16x16 transparent tool sprites for wooden, stone, iron,
  copper, ruby, and diamond tiers, plus bow, shield, crossbow, arrow, and food
  sprites (`raw_porkchop`, `cooked_porkchop`, `apple`, `sliced_apple`,
  `raw_beef`, `cooked_beef`, `raw_duck`, and `cooked_duck`), wooden, stone, and
  copper flintlocks and muskets. `stone_rock.png` is used for rock ammunition
  and the rock tool. Ruby tools and shields have 750 uses; the ruby katana has
  1250 uses.
- `ui/` contains 16x16 full and empty health and hunger icons, plus a
  132x80 inventory panel with 15 item slots and four armor slots.

All textures are PNGs. Block textures are opaque; item and UI sprites have
transparent backgrounds.

## Mob behavior

`src/mob_ai.mjs` provides engine-independent behavior for cows, ducks, pigs,
zombies, skeletons, and spiders. Create one state object per mob with
`createMobAI(type)`. Call `onMobHit(ai, attackerPosition)` when a passive mob is
hit, then call `updateMobAI(ai, mobPosition, playerPosition, deltaSeconds,
{ canSeePlayer })` each update. Positions use `x` and `z`.

The update returns a horizontal velocity and an `attackDamage` event
(`null` when no attack occurs). Apply movement through the game’s collision
system and apply non-null damage to the player. The caller supplies
`canSeePlayer` using the game's line-of-sight check. Attack damage is 3.5 for
zombies, 2.5 for skeletons, and 1.5 for spiders.

## Item durability

`src/item_durability.mjs` stores remaining uses on durable item instances.
Create an item with `createDurableItem(itemId)` and call `useDurableItem(item)`
once per successful use. Each call consumes one use; at zero the result marks
the item broken and later uses do not consume additional durability. The
`MAX_DURABILITY` table contains limits for all tool tiers, the bow, crossbow,
shield, and the rock (65 uses). `src/rock_tool.mjs` exposes ore mining, melee
damage (4), and a damaging thrown-rock projectile. Use `canRockMine(blockId)`,
`mineOreWithRock(item, blockId)`, `hitWithRock(item)`, or
`throwRock(item, origin, direction)`; the game loop applies mining results and
handles projectile movement and collisions.

## Crafting

`src/crafting.mjs` provides an engine-independent recipe catalog organized into
the `combat`, `tools`, `blocks`, `smelting`, and `miscellaneous` tabs. Use
`CRAFTING_TABS` to render the tab labels and `getRecipes(category)` to display
the recipes for a selected tab. `craftItem(inventory, recipeId, quantity)`
returns a new inventory and crafted output without mutating the supplied
inventory. Recipes use existing world materials and drops (wood, stone, ores,
leaves, sand, apples, and raw meat); smelting turns ores into materials used by
the equipment recipes. Smelting recipes use `smeltItem` and consume coal or
wooden planks as fuel. Failed attempts return `crafted: false` and leave
inventory counts unchanged.

Open `index.html` directly in a browser for a standalone survival sandbox. Its
seeded overworld is finite and 256x256 tiles. Move with WASD, click nearby
creatures to attack, double-click blocks to mine them, and double-click cleared
ground to place the selected block. Press E to open crafting, I to open
inventory, and Escape to close a panel. Gather food and eat to manage hunger;
hostile mobs chase and attack, while defeated creatures drop resources. Game
progress resets when the page reloads.

## World generation

`src/world_gen.mjs` generates a seeded 256x256 world, 64 blocks high, in a
16x16 grid of 16x16 chunks. Use `generateWorld(seed)` to build it and
`getBlock(world, x, y, z)` to read blocks. Caves are carved below the surface;
copper appears in near-surface rock, coal in upper cave walls, iron and ruby in
middle cave walls, and diamond in deep cave walls. Cow, pig, and duck spawn
points are on the surface; zombie, skeleton, and spider spawn points are
restricted to caves. Spawns are returned in `world.spawns` and in each chunk's
`spawns` list. Oak trees grow on flat grass, and multiple rock pickups are
placed on nearby flat grass around each tree. They are available in
`world.groundItems` and each chunk's `groundItems` list.
