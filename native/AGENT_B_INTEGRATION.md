# Agent B native simulation integration

This slice adds independent C++17 modules for pedestrian navigation, ambient
traffic control, and distance-based world simulation budgets. It does not edit
the shared C ABI, native/CMakeLists.txt, native/src/c_api.cpp,
src/game/nativeCore.ts, or src/game/engine.ts; Agent A owns those integration
points.

## Modules and contracts

### Pedestrian navigation — native/ai/pedestrian_navigation.hpp
- steer_pedestrian(input, obstacles) computes desired velocity, bounded
  acceleration, heading, arrival and obstacle-avoidance results.
- Seek moves toward the target; Flee moves away from the supplied threat point;
  Hold brakes to rest; ReturnToRoute seeks the target.
- Building footprints are passed by the caller. The function selects a nearby
  corner waypoint for the first footprint intersecting the direct segment.
- Rapier remains authoritative for collision resolution. This module supplies
  steering intent only and does not move rigid bodies or animate characters.

### Traffic controller — native/traffic/traffic_agent.hpp
- update_traffic_agent(input) returns target speed, bounded longitudinal
  acceleration, lane-centering steering, and Cruise / Follow / Brake / Stopped.
- The host supplies lane offset and nearest same-lane leader gap/speed.
- Existing vehicle physics applies acceleration and steering. The controller
  does not perform collision detection or route choice.

### World simulation LOD — native/world/simulation_lod.hpp
- choose_simulation_lod(input) returns Full, Reduced, or Dormant plus a
  recommended tick interval and AI / physics / animation / audio update flags.
- Mission-relevant and player-focused actors always remain Full.
- Hysteresis: Full downshifts beyond 95 m; Reduced upgrades below 70 m and
  downshifts beyond 240 m; Dormant wakes below 200 m.

## Tests
- native/tests/agent_b_navigation_test.cpp: seek/flee, arrival, bounded
  acceleration, obstacle waypoint selection, invalid-input safety.
- native/tests/agent_b_traffic_test.cpp: cruise, following, braking, lane
  correction, invalid tuning.
- native/tests/agent_b_world_test.cpp: full/reduced/dormant tiers, hysteresis,
  mission relevance override.

## Build wiring for Agent A
Add ai/pedestrian_navigation.cpp, traffic/traffic_agent.cpp and
world/simulation_lod.cpp to the shared native library. Add the native directory
as an include path for the three tests, link each test against blackstar_core,
and register them with CTest. Suggested acceptance: all three tests pass under
the same C++17 warning flags as blackstar_core and existing native tests remain
green.
