# BLACKSTAR Native Core

This is the first independently buildable C++17 module in the gradual native-engine migration.

## Current scope

- A stable gameplay action catalogue and input-binding implementation (defaults, rebind, clear, reset).
- Context-aware conflict detection: global actions conflict across gameplay contexts, while intentional on-foot/vehicle overlaps are allowed.
- A deterministic pedestrian threat-response decision layer and forward aiming-cone query.
- Native player movement and ground-vehicle handling, including steering, braking, surface grip, nitro and drift response.
- Pedestrian seek/flee/hold steering with obstacle-corner avoidance, traffic following/lane-centering control, and distance-based world simulation LOD.
- World simulation queries for ambient time bands, police foot pursuit velocity and traffic following speed.
- A versioned C ABI and optional Emscripten WebAssembly adapter used by live player and vehicle gameplay paths.
- Separate CMake/CTest executables for input, pedestrian, player/vehicle, world simulation, C ABI, NPC navigation, traffic and world LOD tests.

## Build and test

```sh
cmake -S native -B native/build -DCMAKE_BUILD_TYPE=Release
cmake --build native/build --config Release
ctest --test-dir native/build --output-on-failure
```

On Windows, use Visual Studio 2022 Build Tools or another C++17-capable compiler with CMake.

## WebAssembly bridge

The C++ core can be compiled to a browser-compatible WebAssembly module with the
Emscripten SDK. After installing and activating Emscripten, run:

```sh
bun run native:wasm
```

This writes `public/native/blackstar.js` and `public/native/blackstar.wasm`.
The game loads that module during engine startup. Player movement and ground-vehicle
handling use native C++ steps when the module is present; the existing TypeScript
implementations remain as safe fallbacks. Pedestrian threat decisions, ambient
time-band selection and traffic following also use native scalar queries.

The WebAssembly build exports only the small scalar C ABI surface needed by the
live runtime bridge. The full native C++ library and its CTest suite remain
available for desktop compiler builds.

## C ABI notes

The bridge contract is versioned with `BLACKSTAR_NATIVE_API_VERSION`. Input action IDs are stable snake_case strings. `bs_input_get` returns the required output-buffer size including the null terminator (zero means unknown or unbound). `bs_input_set` returns 1 when the assignment is accepted and 0 when the action is unknown or a binding conflict is detected. Passing a null or empty physical key clears a binding.

The C ABI is deliberately independent of Electron and browser APIs. The browser and Electron renderer use the same generated WebAssembly module, so gameplay decisions stay consistent across preview and desktop builds.

## Migration boundary

The React/Three.js application remains the renderer and presentation layer. Live C++ call paths cover on-foot horizontal player motion and ground-vehicle motion, plus pedestrian threat-response decisions, ambient time-band selection and traffic-following speed. Rapier collision resolution, vertical movement, animation, damage, police dispatch orchestration and Three.js scene objects remain host-owned. The native pedestrian-navigation, traffic-agent and simulation-LOD modules are built and tested as independent simulation components; their runtime call sites remain a follow-up integration step.

This project does not copy GTA source code or proprietary assets. The native module is an independent implementation of BLACKSTAR's own gameplay requirements.
