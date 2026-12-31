# GTA San Andreas PS2 Recompiled → BLACKSTAR research and port plan

Research date: 31 December 2026  
Upstream: https://github.com/batinium/gta-sa-ps2-recompiled  
Release reviewed: v0.1.3 (27 December 2026)  
Upstream language/runtime: C++ native application, PS2Recomp-generated guest code, SDL3 host, custom PS2 graphics renderer, native launcher, Android Java host and Python build tooling.  
BLACKSTAR target: React + TypeScript + Three.js + Rapier, browser and Electron Windows PC.

## Executive assessment

This is not a conventional open-source GTA clone or a reusable game engine. It translates the code from a user's own USA v1.03 PS2 disc into generated C++ and runs it natively. The source and runtime are GPL-3.0; the upstream README explicitly says to bring your own disc and keep disc images, game files and personal builds private. Its README also announces that PS2 recompilations are moving into a shared application called DiscTailor.

It is an excellent reference for product engineering around a large open-world game: control remapping, input-device-aware tutorials, mission timing at high frame rates, save recovery, mod loading, settings search, graphics/performance options, launcher updates, multiplayer session UX and platform-specific builds. It is not a source of drop-in gameplay modules for BLACKSTAR.

## What was inspected

- Upstream README, release v0.1.3 notes, design notes, feature catalogue, multiplayer guide, getting-started guide, San Andreas patch notes and shared-runtime patch notes.
- Upstream structure: `third_party/PS2Recomp`, `game/sa`, generated guest C++, `src/` SDL3 host and renderer, `launcher/`, `android/`, `tools/`, `tests/`, `examples/mods/`, `server/meeting/`.
- BLACKSTAR `README.md`, `package.json`, `src/App.tsx`, `src/game/engine.ts`, `src/game/types.ts`, `src/game/worldSimulation.ts`, `src/game/phase5NpcSystem.ts`, `src/game/campaignRuntime.ts`, and `src/game/models.ts`.

## Upstream feature → BLACKSTAR mapping

| Upstream capability | What it demonstrates | BLACKSTAR status | Port decision |
|---|---|---|---|
| Remappable gamepad and modern keyboard controls | Central bindings, device-aware input, preserving old bindings, tutorial glyphs derived from actual bindings | BLACKSTAR has hard-coded keyboard actions in `engine.ts`; no central binding profile | **High priority.** Build a typed action-to-code map and settings UI; preserve defaults and detect conflicts. |
| Mission timing above 30 FPS | Fixes mission timers, driving, bike school, dances and lowrider contests when simulation/render rates differ | BLACKSTAR already uses a fixed physics step and separate `rawDt` / `simDt` timing | **Audit, don't blindly port.** Add deterministic tests for every mission timer and vehicle objective under variable render cadence. |
| Quick saves, autosaves, eight save slots, PS2 memory-card import | Separate quick-save/autosave slots and robust migration/backup | BLACKSTAR persists a campaign profile to browser/Electron storage and autosaves at mission/hideout/pause/normal close | **High priority.** Improve backup/restore/export and explicit multiple campaign slots; do not copy PS2 save formats. |
| Mod Loader, profiles, conflict priorities, catalogue, Lua 5.4 scripting | User-controlled extensions, per-mod configuration and safe mod isolation | BLACKSTAR has GLB asset slots and a procedural asset registry, but no general mod API | **Later.** Define a typed, sandboxed content-pack format before allowing executable scripts. Do not expose arbitrary JavaScript or filesystem access. |
| F2 settings search, 227-entry feature catalogue | Searchable discoverability for large settings menus | BLACKSTAR currently has game HUD and a limited asset tuning UI, no comprehensive settings centre | **High priority UX.** Add settings for input, graphics, audio and accessibility, with search only once there are enough settings to justify it. |
| Performance profiles, render scale, frame cap, GPU-specific upscaling, second-core rendering | Platform-specific performance choices and transparent capability gating | BLACKSTAR auto-detects software GL/low-memory hardware, reduces antialiasing/pixel ratio/shadows, and uses a simpler rendering path | **Medium priority.** Expose tested Low/Balanced/High profiles and render scale; do not claim DLSS/MetalFX/FSR/frame generation exists in Three.js unless implemented and verified. |
| Better draw distance, model memory, distant lights, world rendering | Explicit tradeoffs between visibility, memory and GPU cost | BLACKSTAR has a large generated Ghanaian world, fog, asset registry and distance-aware character animation | **High technical priority.** Profile first; add distance bands for non-authoritative visual work. Never skip collisions, mission triggers, police/wanted logic, saves or damage. |
| Local co-op and experimental online multiplayer (up to eight) | Host/join UX, version compatibility, invite codes, player visibility and game modes | BLACKSTAR has no multiplayer runtime or authoritative server | **Future architecture decision only.** Requires authority, replication, anti-cheat, persistence, NAT traversal and latency strategy. Do not bolt multiplayer into the single-player tick loop. |
| Native launcher, install/update, rollback and offline setup | Release management, clear diagnostics, preserving user data during updates | BLACKSTAR already packages Windows installer and portable builds through Electron; browser build is also supported | **Medium priority.** Improve version display, save backup before update, diagnostics and release smoke tests. |
| Input-device-aware help and touch controls | Context-sensitive prompts and controls | BLACKSTAR documents keyboard controls in README/HUD; no touch control layer | **Low for current Windows-first target.** Revisit if mobile support becomes a real release target. |
| Second-screen HUD/map | External display for compatible handhelds | No dual-screen target | **Do not port now.** |
| RetroAchievements integration | Optional external achievement provider | BLACKSTAR has local campaign progression and rank rewards | **Optional later.** Requires provider integration and integrity model. |
| Audio/graphics platform backends | Separate RHI/renderer backends and GPU-specific features | Three.js WebGL renderer | **Conceptual only.** Preserve Three.js/Rapier; don't transplant PS2 GS, SDL or C++ runtime. |

## Findings already present in BLACKSTAR (avoid duplicate work)

1. **Low-end detection:** `detectLowEndGraphics()` checks software WebGL, exposed device memory and CPU cores. The renderer reduces antialiasing, pixel ratio and shadow cost on low-end systems.
2. **Focus-loss safety:** `onWindowBlur` clears held inputs and pauses active gameplay. This already follows the same product principle as a game that stops costly work when unfocused.
3. **Fixed-step simulation:** the engine defines `FIXED_DT = 1 / 60` and accumulates time separately from render `rawDt`; mission timing still deserves a regression audit.
4. **Campaign persistence:** README documents autosave checkpoints and Electron-local storage. The next save improvement should be backup/export and multiple campaign profiles, not another duplicate autosave.
5. **NPC presentation distance checks:** character posing already has distance thresholds. Further world LOD must preserve simulation authority.

## Implementation sequence recommended

### Phase 1 — Input settings (best next product feature)
- Create a typed action catalogue (move, sprint, jump, crouch, interact, vehicle, aim, fire, reload, map, pause, weapon wheel, etc.).
- Keep current keys as defaults.
- Store bindings in a versioned profile; validate known `KeyboardEvent.code` values and prevent accidental duplicate bindings for exclusive actions.
- Add a capture-key UI, reset-to-default, conflict message and visible control reference.
- Translate physical keys into canonical actions at the input boundary; do not scatter user remap checks throughout the physics loop.
- Preserve non-remappable system shortcuts where necessary and provide a safe reset if the player binds Pause incorrectly.
- Add pure tests for migration, invalid values, conflicts and key-up release behaviour.

### Phase 2 — Campaign save safety
- Export/import a versioned campaign profile JSON.
- Keep automatic backups before profile migration or overwrite.
- Offer multiple named slots only after the current save schema has a stable version/migration path.
- Test corrupt, partial, old and oversized saves.

### Phase 3 — Performance controls and profiling
- Add a small performance panel with Low / Balanced / High presets mapped to existing tested Three.js controls.
- Make the selected preset visible and allow reset to Auto.
- Record frame-time percentiles and renderer info in an opt-in diagnostic capture, not every frame to disk.
- Only then consider adaptive render scale and further distance LOD.

### Phase 4 — Mod/content-pack design
- Begin with signed/manifest-based data-only packs: GLB assets, textures, audio, metadata and optional declarative mission data.
- Resolve duplicate asset keys deterministically and expose clear conflict diagnostics.
- Do not execute downloaded JS or Lua in the renderer process. If scripting becomes necessary, use a constrained worker/sandbox API and explicit capability permissions.

### Phase 5 — Multiplayer feasibility
- Write a separate technical design and prototype only after single-player campaign and save semantics are stable.
- Decide host authority, simulation tick, entity IDs, reconciliation, migration, voice/chat policy, transport, relay and anti-cheat.
- Do not infer that upstream's direct host architecture is automatically suitable for BLACKSTAR.

## Legal and technical boundary

The upstream repository is GPL-3.0 and includes PS2Recomp/runtime and other third-party dependencies. BLACKSTAR should not copy or paste upstream C++ source, generated guest code, PS2 assets, Rockstar data, textures, audio or maps. This document records architectural observations and independently describes how to implement similar product behaviour in BLACKSTAR's own TypeScript/Three.js/Rapier architecture. Re-evaluate licence obligations before incorporating any upstream code or dependency.

## Recommendation

The best immediate translation is **a proper remappable input system**, followed by save export/backup and user-facing graphics profiles. NPC AI and vehicle physics are not the primary value of this repository; those are better studied from SanAndreasUnity and BLACKSTAR's existing runtime. This repository's strongest contribution is how to turn a complex game into a configurable, moddable, recoverable, cross-platform product.
