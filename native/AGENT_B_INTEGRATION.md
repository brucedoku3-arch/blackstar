# Agent B native NPC, traffic and world integration

Agent B owns the pedestrian navigation, traffic-controller and world-simulation
modules under native/ai, native/traffic and native/world. Agent A owns the
shared C ABI, CMake/CI, WASM loader and engine integration.

## Native modules

### Pedestrian navigation
Header: native/ai/pedestrian_navigation.hpp

steer_pedestrian(input, obstacles) returns desired horizontal velocity,
bounded acceleration, heading, arrival and obstacle-avoidance flags.

- Seek and ReturnToRoute steer toward a supplied world point.
- Flee steers away from a threat point. If actor and threat positions are
  coincident, it selects a deterministic positive-X escape direction.
- Hold applies bounded braking.
- Obstacle avoidance finds the first blocking building footprint, checks corner
  candidates against other footprints, and handles an actor already inside the
  blocking footprint. If every safe corner is blocked, it returns no movement
  intent and brakes rather than sending the pedestrian through a building.
- Rapier remains authoritative for collision resolution and body movement.

### Traffic controller
Header: native/traffic/traffic_agent.hpp

update_traffic_agent(input) returns target speed, bounded longitudinal
acceleration, lane-centering steering and one of Cruise, Follow, Brake
or Stopped.

- The host supplies lane offset and nearest same-lane leader gap/speed.
- A normal reduction caused by a leader is classified as Follow.
- Deceleration below -3.5 is classified as a hard Brake; ordinary leader
  following remains Follow.
- Existing vehicle physics remains responsible for applying the output.

### World simulation LOD
Header: native/world/simulation_lod.hpp

choose_simulation_lod(input) returns Full, Reduced or Dormant, a
recommended tick interval, and update flags for AI, physics, animation and
audio.

- Mission-relevant and player-focused actors always remain Full.
- Hysteresis: Full downshifts beyond 95 m; Reduced upgrades below 70 m and
  downshifts beyond 240 m; Dormant wakes below 200 m.
- The host owns entity scheduling and physics execution.

## Shared integration status

Implemented on the Agent A integration branch:
- All three Agent B .cpp files are included in blackstar_core and the three
  focused tests are registered with CTest.
- C ABI entry points and Emscripten exports exist for pedestrian navigation,
  traffic control and simulation LOD.
- nativeCore.ts wrappers exist for all three modules.
- Engine call sites exist for traffic control, pedestrian navigation and NPC
  simulation LOD. Rapier remains authoritative.

Remaining integration caveats:
- The engine currently passes laneCenterOffset as zero to the traffic
  controller. Longitudinal following/braking is live; lane-centering logic is
  implemented and tested but will not influence steering until the host
  calculates a real lateral offset from the active road lane.
- The engine currently builds the native obstacle list from all city boxes
  each frame, while the WASM wrapper caps each NPC call at 128 obstacles.
  Cache the transformed footprint list and filter nearby obstacles per NPC
  before passing it to WASM to avoid repeated allocations and missing nearby
  obstacles that fall beyond the first 128 entries.
- If the optional WASM artifact is unavailable, the NPC LOD wrapper returns
  null and the engine currently falls back to full-rate NPC updates. Preserve
  or add the previous TypeScript LOD scheduling for non-WASM builds.

## Tests and validation

- agent_b_navigation_test.cpp: seek/flee, return-to-route, hold braking,
  arrival, bounded acceleration, obstacle routing, coincident flee
  determinism, unsafe-corner stop and invalid-input safety.
- agent_b_traffic_test.cpp: cruise, following, hard braking, lane correction,
  bounded steering/acceleration and invalid tuning.
- agent_b_world_test.cpp: full/reduced/dormant tiers, hysteresis, mission and
  player-focus overrides, and invalid-distance safety.

The modules have been compiled in isolated C++17 smoke checks with
-Wall -Wextra -Wpedantic -Werror. The full shared CMake/CTest suite and
Emscripten artifact build remain the final integrated acceptance checks; do
not treat isolated module checks as a substitute for those results.
