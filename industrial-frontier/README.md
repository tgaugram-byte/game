# INDUSTRIAL FRONTIER

Factory-automation game for the browser: TypeScript + Phaser 3 (WebGL) + Vite, Web Worker world generation, IndexedDB saves, procedural Web Audio. All graphics are painted procedurally at startup.

## Run (development)
    npm install
    npm run dev          # open the printed http://localhost:5173

## Build
    npm run build        # typecheck + production build into dist/
    npm run preview      # serve dist/ locally

dist/ is a static site: serve it with any static server (npx serve dist). Opening index.html from disk does not work (ES modules + worker).

## Structure
    src/main.ts                 entry: Phaser game + DOM UI
    src/data/defs.ts            items, buildings, recipes, technology tree, terrain constants
    src/core/noise.ts           seeded RNG + simplex noise
    src/core/audio.ts           procedural sound effects, ambience, generative music, volumes
    src/core/save.ts            IndexedDB save slots (auto + 3), settings in localStorage
    src/world/gen.ts            biomes, ore deposits, decorations, alien nests (by seed)
    src/workers/worldgen.worker.ts  chunk generation off the main thread
    src/art/sprites.ts          procedural sprites: terrain, ores, trees, buildings, items, units, effects
    src/sim/inv.ts              slot-limited inventories
    src/sim/world.ts            simulation: grid, belts with real items, undergrounds, splitters, inserters,
                                miners, furnaces, assemblers, chemistry, oil, labs, power networks,
                                accumulators, reactor, turrets, repair, radar, enemies and attack waves, save/load
    src/game/player.ts          engineer: movement, mining, crafting queue, health/armour, gun, drones
    src/scenes/BootScene.ts     texture generation
    src/scenes/MenuScene.ts     animated factory backdrop for the main menu
    src/scenes/GameScene.ts     chunk streaming, culling, rendering, lighting, particles, input, building
    src/ui/ui.ts                main menu, HUD, hotbar, inventory/crafting, research, building panel,
                                statistics, energy, settings, saves, help, minimap, notifications
