# BLACKSTAR Native Core

This is the first independently buildable C++17 module in the gradual native-engine migration.

## Current scope

- A stable gameplay action catalogue shared conceptually by the settings UI and runtime.
- Default physical-key bindings, rebinding, clearing and reset.
- Context-aware conflict detection, allowing intentional on-foot/vehicle key reuse.
- A deterministic pedestrian threat-response decision layer ported from BLACKSTAR's existing TypeScript rules.
- A forward aiming-cone query with finite-input and distance validation.
- World simulation queries for ambient time bands, police foot pursuit velocity and traffic following speed.
- Separate CMake/CTest executables for input, pedestrian and world simulation tests.

## Build and test

```sh
cmake -S native -B native/build -DCMAKE_BUILD_TYPE=Release
cmake --build native/build --config Release
ctest --test-dir native/build --output-on-failure
```

On Windows, use Visual Studio 2022 Build Tools or another C++17-capable compiler with CMake.

## Migration boundary

The current React/Three.js application remains the renderer and presentation layer. This module is deliberately dependency-free so it can later be hosted by an Electron Node-API addon or compiled to WebAssembly. Neither bridge is enabled yet; the game continues to use its existing TypeScript runtime until native integration is implemented and verified.

The pedestrian and world-simulation modules currently mirror pure decision/query logic only. Navigation, animation, damage, physics, police dispatch orchestration and scene objects remain owned by the existing runtime. The next step is to add a narrow native bridge and replace one live call path, then port combat/world-simulation systems behind tested interfaces.

This project does not copy GTA source code or proprietary assets. The native module is an independent implementation of BLACKSTAR's own gameplay requirements.
