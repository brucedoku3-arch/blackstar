# BLACKSTAR Native Core

This is the first independently buildable C++17 module in the gradual native-engine migration.

## Current scope

- A stable gameplay action catalogue shared conceptually by the settings UI and runtime.
- Default physical-key bindings, rebinding, clearing and reset.
- Conflict detection within a gameplay context, while allowing intentional on-foot/vehicle key reuse.
- A small CMake/CTest target that builds without the browser, Electron, or third-party libraries.

## Build and test

```sh
cmake -S native -B native/build -DCMAKE_BUILD_TYPE=Release
cmake --build native/build --config Release
ctest --test-dir native/build --output-on-failure
```

On Windows, use Visual Studio 2022 Build Tools or another C++17-capable compiler with CMake.

## Migration boundary

The current React/Three.js application remains the renderer and presentation layer. This module is deliberately dependency-free so it can later be hosted by an Electron Node-API addon or compiled to WebAssembly. Neither bridge is enabled yet; the game continues to use its existing TypeScript input path until the native bridge is implemented and verified.

Next native ports should be deterministic gameplay logic (pedestrian threat response, combat state and world simulation) behind tested interfaces. Rendering, UI, Three.js scene objects and Rapier integration stay in the existing frontend until an explicit replacement is ready.

This project does not copy GTA source code or proprietary assets. The native module is an independent implementation of BLACKSTAR's own gameplay requirements.
