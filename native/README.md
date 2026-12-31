# BLACKSTAR Native Core

This is the first independently buildable C++17 module in the gradual native-engine migration.

## Current scope

- A stable gameplay action catalogue and input-binding implementation (defaults, rebind, clear, reset).
- Context-aware conflict detection: global actions conflict across gameplay contexts, while intentional on-foot/vehicle overlaps are allowed.
- A deterministic pedestrian threat-response decision layer and forward aiming-cone query.
- World simulation queries for ambient time bands, police foot pursuit velocity and traffic following speed.
- A versioned C ABI and optional Emscripten WebAssembly adapter used by live gameplay decision paths.
- Separate CMake/CTest executables for input, pedestrian, world simulation and C ABI tests.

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
The game loads that module during engine startup. Pedestrian threat decisions,
ambient time-band selection and traffic following then execute in C++; the
existing TypeScript functions remain as a safe fallback when the optional
WebAssembly artifacts are not present.

The WebAssembly build exports only the small scalar C ABI surface needed by the
live runtime bridge. The full native C++ library and its CTest suite remain
available for desktop compiler builds.

## C ABI notes

The bridge contract is versioned with `BLACKSTAR_NATIVE_API_VERSION`. Input action IDs are stable snake_case strings. `bs_input_get` returns the required output-buffer size including the null terminator (zero means unknown or unbound). `bs_input_set` returns 1 when the assignment is accepted and 0 when the action is unknown or a binding conflict is detected. Passing a null or empty physical key clears a binding.

The C ABI is deliberately independent of Electron and browser APIs. The browser and Electron renderer use the same generated WebAssembly module, so gameplay decisions stay consistent across preview and desktop builds.

## Migration boundary

The React/Three.js application remains the renderer and presentation layer. The first live C++ call paths now cover pedestrian threat-response decisions, ambient time-band selection and traffic-following speed. Navigation, animation, damage, physics, police dispatch orchestration and Three.js scene objects remain in TypeScript and are candidates for later migration.

This project does not copy GTA source code or proprietary assets. The native module is an independent implementation of BLACKSTAR's own gameplay requirements.
