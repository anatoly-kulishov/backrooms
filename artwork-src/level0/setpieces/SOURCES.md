# Level 0 set-piece sources

Archived originals live in `source/`. Runtime intermediates live beside this file
and are rebuilt by `python3 scripts/build-setpieces.py` and
`python3 scripts/optimize-models.py --setpieces`.

Only CC0 1.0 and CC BY 4.0 sources are used. CC BY assets keep author credit in
`public/artwork/level0/setpieces/ATTRIBUTION.txt` and `ASSETS.md`.

## Shipped models

| Runtime intermediate | Output | Source | Author | License | Changes |
|---|---|---|---|---|---|
| `hatch.glb` | `public/artwork/level0/setpieces/hatch.glb` | [Rooftop Access Hatch](https://tevy.dev/models/rooftop-access-hatch) (`source/cc0/tevy-rooftop-access-hatch.glb`) | [tevy.dev](https://tevy.dev) | CC0 1.0 | KTX2 textures decoded to 512 px PNG, meshopt/Basis extensions replaced by WebP and meshopt for desktop/mobile |
| `ladder.glb` | `public/artwork/level0/setpieces/ladder.glb` | [Ladder Sectioned 01](https://polyhaven.com/a/ladder_sectioned_01) (`source/polyhaven/ladder_sectioned_01/`) | MP | CC0 1.0 | Welded, simplified from 29,140 to 3,490 triangles, textures resized to 512 px desktop / 256 px mobile WebP |
| `furniture_pile.glb` | `public/artwork/level0/setpieces/furniture_pile.glb` | Poly Haven props listed below (`source/polyhaven/`) | Kirill Sannikov, Benny Weimer, James Ray Cock, Fran Calvente | CC0 1.0 | Eight props decimated to 10,592 triangles total, packed into one 1024 px PBR atlas, joined into one mesh/material, WebP + meshopt |
| `hazmat.glb` | `public/artwork/level0/setpieces/hazmat.glb` | [Backrooms Movie : Hazmat](https://sketchfab.com/3d-models/backrooms-movie-hazmat-997c1fa3c2a54a62bc27b8a8b21985fe) (`source/sketchfab/backrooms-movie-hazmat.glb`) | Set Planer | CC BY 4.0 | Welded and simplified from 54,251 to 4,037 triangles, extra UV sets/tangents/vertex colours removed, transmission visor replaced by opaque dark visor, textures resized/WebP, meshopt |
| `hazmat_case.glb` | `public/artwork/level0/setpieces/hazmat_case.glb` | [Async Flight Case](https://sketchfab.com/3d-models/async-flight-case-0019eb94f708434b856890c70cc625fa) (`source/sketchfab/async-flight-case.glb`) | OmarVFX | CC BY 4.0 | Textures resized to 512 px desktop / 256 px mobile WebP, meshopt |

### Furniture pile Poly Haven sources (all CC0 1.0)

| Prop | Author | Source page |
|---|---|---|
| Television 02 | Benny Weimer | https://polyhaven.com/a/television_02 |
| Sofa 01 | Kirill Sannikov | https://polyhaven.com/a/Sofa_01 |
| Sofa 02 | Kirill Sannikov | https://polyhaven.com/a/sofa_02 |
| Green Chair 01 | Kirill Sannikov | https://polyhaven.com/a/GreenChair_01 |
| Painted Wooden Cabinet | Kirill Sannikov | https://polyhaven.com/a/painted_wooden_cabinet |
| Painted Wooden Chair 02 | Kirill Sannikov | https://polyhaven.com/a/painted_wooden_chair_02 |
| Vintage Wooden Drawer 01 | James Ray Cock | https://polyhaven.com/a/vintage_wooden_drawer_01 |
| Wooden Table 02 | Fran Calvente | https://polyhaven.com/a/WoodenTable_02 |

Original `polyhaven-info.json` and `LICENSE-PolyHaven-CC0.txt` files remain next
to every Poly Haven source folder.
