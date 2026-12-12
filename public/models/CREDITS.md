# 3D model credits

Furniture and decoration in this folder are from **Polyfork** (https://polyfork.dev), free models licensed under
**CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/). Terms: https://polyfork.dev/licensing

| File | Polyfork model |
|---|---|
| `bench.glb` | Back-to-Back Promenade Bench: https://polyfork.dev/asset/back-to-back-promenade-8c153b |
| `plant.glb` | Floor Houseplant: https://polyfork.dev/asset/floor-houseplant-8fad17 |
| `plinth.glb` | Display Plinth: https://polyfork.dev/asset/display-plinth-7360f7 |
| `hand-sculpture.glb` | Open-Hand Sculpture: https://polyfork.dev/asset/open-hand-sculpture-6cea11 |

Files are GLB downloads from `https://polyfork.dev/cdn/<id>.glb`. Changes made: meshes compressed with meshopt
(`gltf-transform optimize --compress meshopt --simplify false`); geometry and vertex counts are unchanged.

## Characters (`visitors/`)

Visitor characters are from **KayKit** by Kay Lousberg (https://kaylousberg.com), licensed **CC0**
(public domain; credit appreciated, not required). License text: `visitors/LICENSE-KayKit.txt`.
Obtained from a CC0 mirror of The Complete KayKit Collection v6
(https://github.com/GeorgeQLe/assets-kaykit-3d-characters).

| File | KayKit character (pack) |
|---|---|
| `protagonist-a.glb`, `protagonist-b.glb` | Protagonist A, B (Mystery Monthly Series 5) |
| `magical-girl.glb` | Magical Girl (Mystery Monthly Series 6) |
| `farmer.glb` | Farmer B (Mystery Monthly Series 6) |
| `lorekeeper.glb` | Lorekeeper (Mystery Monthly Series 6) |
| `hiker.glb` | Hiker (Mystery Monthly Series 5) |
| `driver.glb` | Driver (Mystery Monthly Series 4) |
| `space-ranger.glb` | Space Ranger (Mystery Monthly Series 4) |
| `robot.glb` | Robot One (Mystery Monthly Series 4) |
| `mage.glb` | Mage (Adventurers 2.0) |
| `anim-idle.glb`, `anim-walk.glb` | Idle_A, Walking_A from Rig_Medium General and MovementBasic (Adventurers 2.0) |

All share the KayKit Rig_Medium skeleton, so the two animation files drive every character. Changes made:
meshes compressed with meshopt, textures converted to 512 px WebP (`gltf-transform optimize`); animation files
keep one clip each, without meshes. `thumbs/*.webp` are renders of each character for the character picker.
