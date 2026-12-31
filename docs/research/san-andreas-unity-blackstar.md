# SanAndreasUnity → BLACKSTAR implementation research

Research target: [in0finite/SanAndreasUnity](https://github.com/in0finite/SanAndreasUnity), branch `dev`, with its v4.0 release notes and source tree inspected on 31 December 2026.

## What the project actually is

SanAndreasUnity is a Unity/C# reimplementation of the GTA San Andreas engine, not a ready-made game framework for a Three.js project. Its README describes a gameplay/multiplayer/modding framework, expects a legitimate GTA installation for game data, and documents Unity 2020.3.26+ setup. Its MIT licence applies to its own source code; it does not grant rights to Rockstar's proprietary game data or assets.

## High-value systems found in the source and release notes

| SanAndreasUnity system | Evidence in upstream source | BLACKSTAR translation |
|---|---|---|
| Ped locomotion state machine | `Assets/Scripts/Behaviours/Ped/States/*`, `Ped.cs`, `BaseScriptState.cs` | Keep animation/movement states separate from higher-level NPC decisions. |
| Ped AI decision machine | `Assets/Scripts/Behaviours/PedAI/PedAI.cs`, `BaseState.cs`, `IdleState.cs`, `WalkAroundState.cs`, `ChaseState.cs`, `EscapeState.cs` | Use explicit, role-aware behaviour decisions with timed transitions rather than ad-hoc state writes. |
| Threat perception | v4.0 release notes: peds hear nearby gunshots, react to being aimed at, surrender or retaliate, panic and scream | Added role-aware aimed-at responses: civilians/vendors cower, gang pedestrians retaliate, police hold and warn. Gunfire/assault reactions now use the same decision layer. |
| Pathfinding | `PathfindingManager.cs`, path-node importer and `PedAI/PathMovementData.cs` | Retain BLACKSTAR's city-footprint avoidance and waypoint routes; later improve path selection with a route graph rather than importing Unity NavMesh APIs. |
| Navmesh generation | `Assets/Scripts/Editor/NavMeshGenerator.cs`, `NavMeshGeneratorCommandLine.cs` | Useful for offline route preprocessing only if BLACKSTAR later adopts a compatible navigation mesh format. Do not run Unity's editor tooling in the browser runtime. |
| Vehicle physics | `Vehicles/Vehicle_Physics.cs`, `VehicleController.cs`, `VehiclePhysicsConstants.cs` | Study handling separation, wheel friction/suspension, anti-roll and input validation. Translate concepts into Rapier vehicle constraints; do not port Unity WheelCollider code. |
| World streaming / distance levels | `Behaviours/World/WorldSystem.cs`, focus points and distance levels | Use player/camera focus and distance bands to reduce distant actor animation/decision work while keeping collision and mission-critical state correct. |
| Dedicated-server optimisation | v4.0 changelog: avoid loading render meshes on headless servers | BLACKSTAR is currently a client-side Electron/browser game with no game server. The principle still supports separating simulation data from expensive render assets. |
| Networking | Mirror-based synchronisation for peds, vehicles and objects | Future multiplayer only. BLACKSTAR has no network simulation tier today; do not add networking as a side effect of this port. |
| Extensibility | plugin/game-mode DLLs and server commands | Preserve BLACKSTAR's existing typed runtime interfaces; avoid inventing a plugin host without a real game-mode requirement. |

## Implemented in this branch

### Role-aware threat response

Added `src/game/pedestrianBehavior.ts` as a pure TypeScript decision layer. It returns a reaction state and duration from the pedestrian role, threat kind and stable pedestrian seed. This gives repeatable, testable decisions without coupling the AI logic to Three.js or Rapier.

- Civilians flee from gunfire/assault and cower when directly aimed at.
- Vendors may cower when gunfire/assault is nearby and flee during a carjack.
- Gang pedestrians retaliate against gunfire, assault and direct aiming.
- Police hold position and issue their existing warning response.
- The engine still owns animation, movement, collision, damage and world interaction.

### Aimed-at response

The runtime now checks the camera's forward aiming cone against living pedestrians, selects the nearest valid target, and rejects targets occluded by the existing city-building footprints. Civilians/vendors cower; gang pedestrians switch to retaliation.

### Gang retaliation

Gang pedestrians in the new `fightBack` state move toward the player (or the player's active vehicle), respect existing building avoidance and apply cooldown-gated close-range damage when the player is on foot. The existing wanted, police, vehicle and ragdoll systems remain in place.

### Tests

Added deterministic role-response, seed stability, aiming-cone and invalid-vector tests to the existing `phase5NpcSystem.test.ts` suite so they run under the repository's current `test:progression` script without changing shared package configuration.

## Important non-ports / risks

- No Unity C# files, Unity packages, Mirror networking, GTA assets, animations, sounds, map data or proprietary game files are copied into BLACKSTAR.
- SanAndreasUnity's navmesh generator is CPU-heavy and requires Unity/editor data; its output is not directly usable by the current Three.js/Rapier world.
- BLACKSTAR already has building-footprint avoidance and waypoint paths. Any route-graph upgrade must preserve that collision-safe fallback and be validated against Accra and regional roads.
- Distance-based LOD must never skip mission triggers, player collision, damage, wanted-level logic, save state or other authoritative gameplay events.
- Vehicle physics should be researched separately before changing Rapier handling; a superficial port of Unity WheelCollider values would be incorrect.

## Next research/implementation phases

1. Validate this NPC threat-response pass with type-check, progression tests, production build and an in-game playthrough.
2. Improve path selection for pedestrians and police with a deterministic route graph / waypoint graph; keep building clearance and blocked-route handling.
3. Profile NPC and world update costs, then introduce distance-based animation/decision LOD only where profiling proves it is beneficial.
4. Compare vehicle handling architecture and tune Rapier suspension, traction, braking and anti-roll with regression tests.
5. Treat multiplayer and dedicated-server separation as a separate architecture decision, not an assumed feature.
