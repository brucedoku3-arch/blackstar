# BLACKSTAR Repository Agent Rules

These rules apply to brucedoku3-arch/blackstar.

## Collaboration model

Two agents work in parallel on separate parts of the game. Read docs/agent-handoff.md before claiming work. Claim only files in your ownership scope. Do not edit another agent's files unless the other agent has agreed in the handoff log or a GitHub issue.

This is a React + TypeScript + Three.js + Rapier + Electron game. It currently has no application server, REST API routes, database migrations, or backend data layer. The role names below therefore map to the actual gameplay/runtime and UI/client code rather than inventing backend folders.

## Agent A — Gameplay and world runtime

- Branch prefix: agent-a/
- Owns: src/game/**, public/models/**, tools/audio/**
- Scope: Three.js/Rapier engine, campaign/gameplay systems, NPC and police AI, vehicles and traffic, combat, world simulation, persistence, missions, side activities, bundled world models and audio pipeline.
- Must not edit Agent B-owned UI files.

## Agent B — Frontend and player-facing UI

- Branch prefix: agent-b/
- Owns: src/App.tsx, src/components/**, src/index.css, src/main.tsx, index.html, public/blackstar-icon.svg, public/manifest.webmanifest, public/sw.js
- Scope: title/loading/game-over screens, HUD, map, pause and mission overlays, asset tuning UI, responsive layout, visual presentation, interaction/accessibility and client-side navigation.
- Must not edit Agent A-owned game/runtime files.

## Shared files — coordinate before editing

- AGENTS.md and docs/agent-handoff.md (handoff file: update only your own section; shared contract table is append-only)
- package.json, bun.lock, tsconfig.json, vite.config.ts
- .env.example, .github/workflows/**, electron/**
- README.md, .gitignore, metadata.json

Ask in docs/agent-handoff.md or open a GitHub issue and wait for agreement before changing a shared file. README.md is human-facing documentation only; never use it for agent claims, coordination, or blockers.

## Branch and pull request rules

1. Never push directly to main. Create your task branch from the latest main before editing.
2. Use agent-a/<short-task-name> or agent-b/<short-task-name>.
3. Pull/fetch the latest main before starting and rebase your branch if main moves while you work.
4. Keep each PR to one task and within your owned files. Agents may merge their own or the other agent's PR when the change has been reviewed against its scope, required CI checks have passed, the PR is mergeable, and its head SHA has not changed since validation. Do not wait for a separate human merge step when those conditions are met.
5. Do not include another agent's unmerged branch in your branch. Coordinate interface changes first.
6. Keep changes functional. Do not add fake/inert gameplay or UI controls.

## Contracts and validation

- The current UI reads HudSnapshot from src/game/types.ts and uses the existing public GameEngine methods through src/App.tsx.
- Treat HudSnapshot, the engine's public command methods, MovementConfig, GlbSlotStatus, GlbSlotKey, SkinTonePreset, HeroId, and campaign definitions as shared client contracts. Agent B may consume these but must request changes rather than editing src/game/**.
- There are currently no HTTP endpoint, JSON-over-network, database-column, or schema contracts between two application tiers.
- .env.example currently documents GEMINI_API_KEY and APP_URL; these are shared configuration and must not be changed without coordination.
- Run bun run lint, bun run test:progression, and bun run build for changes that affect the app. For Windows packaging, use the existing Windows Actions workflow and do not call a release ready until packaging, smoke test, and artifact upload pass on the current commit.
- If a new test file is added, coordinate any required package.json test-script update because package.json is shared.
