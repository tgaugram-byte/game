# Credits

All third-party assets used in THE LAST RESIDENT. Every file in `public/assets` must appear here or be marked as original.

## Textures (PBR material sets)

All from [ambientCG](https://ambientcg.com/), licensed **CC0 1.0** (public domain). Processed for the game: 1K JPG, normal map (OpenGL), packed ORM texture (R = ambient occlusion, G = roughness). Colour is tinted in code to fit the palette.

| Game folder | ambientCG asset | Source |
|---|---|---|
| textures/materials/parquet | WoodFloor051 | https://ambientcg.com/view?id=WoodFloor051 |
| textures/materials/planks | Planks037A | https://ambientcg.com/view?id=Planks037A |
| textures/materials/plaster | Plaster001 | https://ambientcg.com/view?id=Plaster001 |
| textures/materials/painted_plaster | PaintedPlaster017 | https://ambientcg.com/view?id=PaintedPlaster017 |
| textures/materials/wallpaper_a | Wallpaper001A | https://ambientcg.com/view?id=Wallpaper001A |
| textures/materials/wallpaper_b | Wallpaper002A | https://ambientcg.com/view?id=Wallpaper002A |
| textures/materials/tiles_a | Tiles141 | https://ambientcg.com/view?id=Tiles141 |
| textures/materials/tiles_b | Tiles139 | https://ambientcg.com/view?id=Tiles139 |
| textures/materials/concrete | Concrete034 | https://ambientcg.com/view?id=Concrete034 |
| textures/materials/painted_wood | PaintedWood008C | https://ambientcg.com/view?id=PaintedWood008C |
| textures/materials/carpet | Carpet016 | https://ambientcg.com/view?id=Carpet016 |
| textures/materials/bricks | Bricks105 | https://ambientcg.com/view?id=Bricks105 |
| textures/materials/fabric | Fabric087 | https://ambientcg.com/view?id=Fabric087 |

## Furniture models

All from [Poly Haven](https://polyhaven.com/models), licensed **CC0 1.0**. Converted to GLB with glTF-Transform (textures resized to 512 px WebP).

| Game file | Poly Haven asset |
|---|---|
| models/props/ArmChair_01.glb | https://polyhaven.com/a/ArmChair_01 |
| models/props/ClassicNightstand_01.glb | https://polyhaven.com/a/ClassicNightstand_01 |
| models/props/CoffeeTable_01.glb | https://polyhaven.com/a/CoffeeTable_01 |
| models/props/GothicBed_01.glb | https://polyhaven.com/a/GothicBed_01 |
| models/props/GothicCabinet_01.glb | https://polyhaven.com/a/GothicCabinet_01 |
| models/props/Rockingchair_01.glb | https://polyhaven.com/a/Rockingchair_01 |
| models/props/Sofa_01.glb | https://polyhaven.com/a/Sofa_01 |
| models/props/Television_01.glb | https://polyhaven.com/a/Television_01 |
| models/props/WoodenChair_01.glb | https://polyhaven.com/a/WoodenChair_01 |
| models/props/WoodenTable_01.glb | https://polyhaven.com/a/WoodenTable_01 |
| models/props/barrel_stove.glb | https://polyhaven.com/a/barrel_stove |
| models/props/caged_hanging_light.glb | https://polyhaven.com/a/caged_hanging_light |
| models/props/cardboard_box_01.glb | https://polyhaven.com/a/cardboard_box_01 |
| models/props/cassette_player.glb | https://polyhaven.com/a/cassette_player |
| models/props/desk_lamp_arm_01.glb | https://polyhaven.com/a/desk_lamp_arm_01 |
| models/props/dining_chair_02.glb | https://polyhaven.com/a/dining_chair_02 |
| models/props/dining_table.glb | https://polyhaven.com/a/dining_table |
| models/props/drawer_cabinet.glb | https://polyhaven.com/a/drawer_cabinet |
| models/props/electric_stove.glb | https://polyhaven.com/a/electric_stove |
| models/props/fancy_picture_frame_01.glb | https://polyhaven.com/a/fancy_picture_frame_01 |
| models/props/mantel_clock_01.glb | https://polyhaven.com/a/mantel_clock_01 |
| models/props/metal_tool_chest.glb | https://polyhaven.com/a/metal_tool_chest |
| models/props/old_bed_frame.glb | https://polyhaven.com/a/old_bed_frame |
| models/props/ornate_mirror_01.glb | https://polyhaven.com/a/ornate_mirror_01 |
| models/props/painted_wooden_cabinet.glb | https://polyhaven.com/a/painted_wooden_cabinet |
| models/props/power_box_01.glb | https://polyhaven.com/a/power_box_01 |
| models/props/rubber_duck_toy.glb | https://polyhaven.com/a/rubber_duck_toy |
| models/props/side_table_01.glb | https://polyhaven.com/a/side_table_01 |
| models/props/steel_frame_shelves_01.glb | https://polyhaven.com/a/steel_frame_shelves_01 |
| models/props/vintage_cabinet_01.glb | https://polyhaven.com/a/vintage_cabinet_01 |
| models/props/vintage_grandfather_clock_01.glb | https://polyhaven.com/a/vintage_grandfather_clock_01 |
| models/props/vintage_oil_lamp.glb | https://polyhaven.com/a/vintage_oil_lamp |
| models/props/vintage_radio_transceiver.glb | https://polyhaven.com/a/vintage_radio_transceiver |
| models/props/vintage_suitcase.glb | https://polyhaven.com/a/vintage_suitcase |
| models/props/wine_bottles_01.glb | https://polyhaven.com/a/wine_bottles_01 |
| models/props/wooden_bookshelf_worn.glb | https://polyhaven.com/a/wooden_bookshelf_worn |
| models/props/wooden_crate_01.glb | https://polyhaven.com/a/wooden_crate_01 |

## Audio

All sounds are synthesised at runtime with the Web Audio API (`src/audio/AudioManager.ts`). No third-party audio files.

## Libraries

| Library | License |
|---|---|
| PlayCanvas Engine | MIT |
| Rapier (`@dimforge/rapier3d-compat`) | Apache-2.0 |
| Vite, TypeScript, Vitest, Playwright | MIT / Apache-2.0 |

## Original

All architecture geometry is generated procedurally from `src/level/LevelData.ts` (original work).
