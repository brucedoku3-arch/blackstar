# BLACKSTAR model asset licence and provenance record

This file travels with `public/models/` so the licence record is included in source distributions and packaged builds. It records only sources that can be identified from the repository import workflows and their published licence pages. A model being present in the repository is not, by itself, proof of a licence.

## Verified workflow-imported assets

### Mint free model library — CC0 1.0 Universal

The import workflow `.github/workflows/import-realistic-world-assets.yml` downloads the following files from Mint's free model library. Mint states that its free library is dedicated to the public domain under CC0 1.0 Universal, including commercial use, modification and redistribution without attribution.

Source and licence:
- [Mint free 3D model library and CC0 1.0 terms](https://mint.gg/free-3d-models)
- [Mint CC0 1.0 licence explanation](https://mint.gg/3d-model-licenses)
- [CC0 1.0 Universal legal deed](https://creativecommons.org/publicdomain/zero/1.0/)

Imported source slugs and repository paths:

| Mint source slug | Repository path |
| --- | --- |
| `white-taxi-sedan` | `realistic/vehicles/taxi.glb` |
| `lagos-danfo-bus` | `realistic/vehicles/trotro.glb` |
| `black-suv` | `realistic/vehicles/suv.glb` |
| `red-sports-car` | `realistic/vehicles/coupe.glb` |
| `police-suv` | `realistic/vehicles/police.glb` |
| `delivery-van` | `realistic/vehicles/delivery.glb` |
| `police-helicopter` | `realistic/vehicles/heli.glb` |
| `realistic-city-building` | `realistic/city/building-modern.glb` |
| `small-apartment-building` | `realistic/city/building-residential.glb` |
| `apartment-building` | `realistic/city/building-apartment.glb` |
| `palm-tree` | `realistic/city/palm-tree.glb` |
| `coconut-palm-tree` | `realistic/city/palm-coconut.glb` |
| `modern-led-street-light` | `realistic/city/streetlight.glb` |
| `three-lamp-traffic-light` | `realistic/city/trafficlight.glb` |
| `red-octagonal-stop-sign` | `realistic/city/stop-sign.glb` |
| `metal-garbage-can` | `realistic/city/trashcan.glb` |
| `orange-traffic-cone` | `realistic/city/cone.glb` |
| `red-propane-tank` | `realistic/city/propane.glb` |
| `round-green-bush` | `realistic/city/bush.glb` |
| `red-fuel-jerry-can` | `realistic/city/gascan.glb` |
| `special-forces-soldier-animated` (optional import) | `realistic/characters/special-forces-soldier-animated.glb` |

The Mint import workflow validates GLB structure and commits the downloaded files. The model licence is published in the library catalogue/model page rather than reliably embedded in each GLB, so retain this record with the assets.

### Grab3D — CC0 1.0 Universal

The import workflow `.github/workflows/import-realistic-assets.yml` downloads rigged base characters:

- [Man Base Mesh — CC0 1.0](https://grab3d.com/models/characters/man-base-character/) → `realistic/man_base_rigged.glb`
- [Woman Base Mesh — CC0 1.0](https://grab3d.com/models/characters/woman-base-character/) → `realistic/woman_base_rigged.glb`
- [Grab3D Character Mixer](https://grab3d.com/tools/character-mixer/) — published CC0 statement for its free character exports.
- [CC0 1.0 Universal legal deed](https://creativecommons.org/publicdomain/zero/1.0/)

The model pages identify the rigged base characters as CC0 1.0 for personal and commercial use, with no attribution requirement.

## Legacy assets — provenance still needs confirmation

The following files were already present in the repository's initial project commit. That commit contains no source URL, author, licence text, or import manifest for them. Their licence is therefore **not verified by this repository record**; do not label these files CC0 or assume they are cleared for commercial distribution until their origin is confirmed or they are replaced with documented assets.

- Character and enemy files at the root of this folder: `agovi.glb`, `kweku.glb`, `slimboy.glb`, `raxen.glb`, `enemy_punk.glb`, `enemy_suit.glb`, `enemy_worker.glb`.
- Earlier stylised environment files under `city/`.
- Earlier vehicle files under `vehicles/`.
- Earlier pedestrian files under `npcs/`.
- Earlier weapon files under `weapons/`.
- Earlier prop files under `props/`.

This is a provenance gap, not a finding that these assets are infringing. The original asset supplier/creator or the source project needs to be identified before release clearance can be claimed.

## Release checklist

- [x] Record source and licence for the workflow-imported Mint assets.
- [x] Record source and licence for the workflow-imported Grab3D characters.
- [ ] Identify the creator/source and applicable licence for each legacy asset listed above, or replace it with a documented CC0/appropriately licensed asset.
- [ ] Keep any required notices and licence texts with the shipped build; do not rely on GLB metadata alone.
- [ ] Re-run the Windows packaging workflow after any asset replacement and inspect the final artifact.
