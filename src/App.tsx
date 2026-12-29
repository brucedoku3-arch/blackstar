import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Play, RotateCcw } from 'lucide-react';
import { GameEngine } from './game/engine';
import {
  DEFAULT_MOVEMENT_CONFIG,
  type GlbSlotKey,
  type GlbSlotStatus,
  type HudSnapshot,
  type MovementConfig,
  type SkinTonePreset,
} from './game/types';
import { GameHud } from './components/GameHud';
import { AssetTuningDock } from './components/AssetTuningDock';

const INITIAL_HUD: HudSnapshot = {
  phase: 'loading',
  health: 100,
  maxHealth: 100,
  stamina: 100,
  heroId: 'slimboy',
  heroName: 'Slimboy',
  heroSpecialName: 'Ghost Reflex',
  heroAccent: '#f59e0b',
  specialReady: true,
  specialActive: false,
  specialCooldownRatio: 0,
  missionStage: 'intro_hangout',
  missionObjective: 'Talk with Agovi & Kweku at Makola Market',
  blackoutActive: false,
  driveNearby: false,
  weaponsDrawn: false,
  storyPrompt: null,
  storySkipVisible: false,
  bossName: null,
  bossHpRatio: 0,
  dialogue: null,
  weaponId: 'carbine',
  weaponName: 'AK-47 Carbine',
  weaponIndex: 4,
  isSprinting: false,
  isWalking: false,
  isCrouching: false,
  isAiming: false,
  isRolling: false,
  isVaulting: false,
  cameraMode: 'standard',
  ammo: 28,
  maxAmmo: 28,
  reserveAmmo: 210,
  weaponCategory: 'Assault Rifles',
  weaponSkillTier: 'Hitman',
  weaponWheelOpen: false,
  weaponSlotAmmo: [1, 15, 32, 6, 28, 5, 1, 1],
  weaponSlotReserve: [0, 120, 256, 48, 210, 30, 8, 6],
  sniperScoped: false,
  lockTargetScreen: null,
  vehiclePoppedTires: 0,
  reloading: false,
  reloadProgress: 0,
  score: 0,
  bestScore: 0,
  wave: 1,
  enemiesAlive: 5,
  enemiesTotal: 5,
  kills: 0,
  rollKills: 0,
  combo: 0,
  grounded: true,
  jumpsRemaining: 2,
  speed: 0,
  pointerLocked: false,
  muted: false,
  hitMarker: 0,
  hitMarkerKill: false,
  damageFlash: 0,
  waveBanner: null,
  statusNote: null,
  activeAnim: 'idle',
  coyoteActive: false,
  bufferActive: false,
  crosshairSpread: 0,
  enemyIndicators: [],
  playerX: 0,
  playerZ: 0,
  playerYaw: Math.PI,
  inVehicle: false,
  vehicleName: null,
  vehicleKind: null,
  vehicleSpeedKmh: 0,
  vehicleHp: 0,
  vehicleMaxHp: 0,
  vehicleNitro: 100,
  vehicleAltitude: 0,
  vehicleGearDown: true,
  vehiclePrompt: null,
  radioStation: 'Radio Off',
  wantedLevel: 0,
  wantedCooling: false,
  wantedLabel: null,
  npcTalkPrompt: null,
  activeNpcDialogue: null,
  timeOfDay: 'sunset',
  clockTime: '17:30',
  surfaceLabel: 'Concrete',
  surfaceGrip: 96,
  fightingStyle: 'street',
  fightingStyleName: 'Street',
  isBlocking: false,
  isSwimming: false,
  isDiving: false,
  oxygen: 100,
  activeMoveName: null,
  districtName: 'Makola Market',
  radarBlips: [],
  webglError: null,
  rapierReady: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [config, setConfig] = useState<MovementConfig>(DEFAULT_MOVEMENT_CONFIG);
  const [dockOpen, setDockOpen] = useState(false);
  const [slots, setSlots] = useState<GlbSlotStatus[]>([]);
  const [distributeStatus, setDistributeStatus] = useState<string | null>(null);
  const [skinTone, setSkinTone] = useState<SkinTonePreset>('rich_dark');

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const engine = new GameEngine(mount, (snap) => {
      setHud(snap);
    });
    engineRef.current = engine;
    setSlots(engine.glbRegistry.getStatuses());
    setSkinTone(engine.glbRegistry.getSkinTone());

    const unsub = engine.glbRegistry.subscribe(() => {
      setSlots(engine.glbRegistry.getStatuses());
    });

    return () => {
      unsub();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleConfigChange = (next: MovementConfig) => {
    setConfig(next);
    engineRef.current?.setConfig(next);
  };

  const handleResetConfig = () => {
    if (!engineRef.current) return;
    setConfig(engineRef.current.resetConfig());
  };

  const handleUploadGlb = (slot: GlbSlotKey, files: File[]) => {
    setDistributeStatus(null);
    engineRef.current?.glbRegistry.loadFromFiles(slot, files)
      .then(() => {
        if ((slot === 'hero' || slot === 'enemy') && files.filter((f) => /\.(glb|gltf|fbx|obj)$/i.test(f.name)).length > 1) {
          setDistributeStatus(
            slot === 'enemy'
              ? `Loaded ${engineRef.current?.glbRegistry.getEnemyCount() ?? 1} enemy models across waves`
              : 'Distributed uploaded character models across the cast'
          );
        }
      })
      .catch(() => {});
  };

  const handleUploadMultiple = (files: File[]) => {
    if (!engineRef.current) return;
    setDistributeStatus('Distributing models...');
    engineRef.current.glbRegistry
      .loadMultipleAndDistribute(files)
      .then((res) => setDistributeStatus(res.summary))
      .catch((err) => setDistributeStatus(err instanceof Error ? err.message : 'Failed to distribute models'));
  };

  const handleClearGlb = (slot: GlbSlotKey) => {
    engineRef.current?.glbRegistry.clearSlot(slot);
  };

  const handleSkinToneChange = (preset: SkinTonePreset) => {
    setSkinTone(preset);
    engineRef.current?.glbRegistry.setSkinTone(preset);
  };

  const toggleDock = () => {
    setDockOpen((prev) => {
      const next = !prev;
      if (next) engineRef.current?.unlockPointer();
      return next;
    });
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0e141b]">
      {/* Isolated full-viewport WebGL canvas mount */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full" />

      {/* Error fallback if WebGL is unavailable */}
      {hud.webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e141b] p-6">
          <div className="max-w-md border border-[rgba(255,255,255,0.16)] bg-[#141c25] p-6 text-center">
            <h1 className="font-display text-3xl font-bold text-[#f3f0e8] mb-2">3D Renderer Unavailable</h1>
            <p className="text-sm text-[rgba(243,240,232,0.72)]">{hud.webglError}</p>
          </div>
        </div>
      )}

      {/* Loading screen while Rapier WASM initializes */}
      {hud.phase === 'loading' && !hud.webglError && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#0e141b]">
          <div className="flex flex-col items-center gap-3">
            <span className="font-display text-4xl font-extrabold tracking-widest text-[#f3f0e8]">BLACK STAR</span>
            <span className="text-xs text-[rgba(243,240,232,0.6)]">Loading Accra · Makola Market...</span>
          </div>
        </div>
      )}

      {/* Title Screen floating over live animated Mesa Proving Ground */}
      {hud.phase === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-12">
          {/* Subtle top-left world scrim behind lockup for crisp contrast */}
          <div
            className="fixed inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(105deg, rgba(14,20,27,0.74) 0%, rgba(14,20,27,0.28) 38%, rgba(14,20,27,0.0) 64%)',
            }}
          />

          <div className="relative flex justify-end">
            <button
              type="button"
              onClick={() => engineRef.current?.toggleMute()}
              className="pointer-events-auto p-2.5 bg-[rgba(14,20,27,0.72)] text-[#f3f0e8] border border-[rgba(255,255,255,0.16)] hover:bg-[rgba(24,33,44,0.9)] transition-colors cursor-pointer"
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            >
              {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>

          <div className="relative flex flex-col items-start gap-5 max-w-xl mb-8">
            {/* Bespoke SVG Title Lockup — Ghanaian Black Star Crest */}
            <div className="flex flex-col gap-1">
              <svg
                viewBox="0 0 490 96"
                className="w-[320px] sm:w-[440px] h-auto"
                role="img"
                aria-label="BLACK STAR"
              >
                {/* Ghana tri-color stripe bars + iconic five-pointed Black Star */}
                <rect x="0" y="14" width="66" height="22" fill="#dc2626" />
                <rect x="0" y="36" width="66" height="22" fill="#f59e0b" />
                <rect x="0" y="58" width="66" height="22" fill="#15803d" />
                <polygon
                  points="33,28 38.5,43 54,43 41.5,52 46,67 33,57.5 20,67 24.5,52 12,43 27.5,43"
                  fill="#0e141b"
                />
                <text
                  x="82"
                  y="73"
                  fill="#f3f0e8"
                  fontFamily="Barlow Condensed, sans-serif"
                  fontWeight="800"
                  fontSize="78"
                  letterSpacing="5"
                >
                  BLACK STAR
                </text>
              </svg>
              <div className="font-display text-xl sm:text-2xl font-bold tracking-[0.28em] uppercase text-[#f59e0b] pl-1">
                Rise of the Fallen
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs text-[rgba(243,240,232,0.88)] font-mono-num">
              <span>Mission 1: The Night of Darkness</span>
              <span aria-hidden="true">·</span>
              <span>Makola Market, Accra</span>
              {hud.bestScore > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#f59e0b]">Best {hud.bestScore.toLocaleString()}</span>
                </>
              )}
            </div>

            <div className="pointer-events-auto flex items-center gap-3">
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="flex items-center gap-2 px-8 py-3.5 bg-[#f59e0b] text-[#0e141b] font-display text-xl font-bold tracking-wider uppercase hover:bg-[#fbbf24] transition-colors cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Play Mission 1</span>
              </button>
              <button
                type="button"
                onClick={() => setDockOpen((p) => !p)}
                className="px-5 py-3.5 bg-[rgba(14,20,27,0.78)] text-[#f3f0e8] text-sm font-medium border border-[rgba(255,255,255,0.2)] hover:border-[#f59e0b] transition-colors cursor-pointer"
              >
                3D Assets
              </button>
            </div>

            <div className="text-xs text-[rgba(243,240,232,0.78)] tracking-wide">
              Slimboy · Agovi · Kweku Storm (F1–F3 Switch · B Special) · WASD Move · Space Sprint · Shift Jump · C Crouch · RMB Aim · LMB Fire
            </div>
          </div>
        </div>
      )}

      {/* Active Gameplay HUD */}
      {hud.phase === 'playing' && hud.missionStage !== 'mission_complete' && (
        <GameHud
          hud={hud}
          dockOpen={dockOpen}
          onToggleDock={toggleDock}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onPause={() => engineRef.current?.pauseGame()}
          onSelectHero={(id) => engineRef.current?.selectHero(id)}
          onActivateSpecial={() => engineRef.current?.activateSpecial()}
          onSkipStory={() => engineRef.current?.skipStoryIntro()}
          onCycleFightingStyle={() => engineRef.current?.cycleStyle()}
          onSelectWeapon={(idx) => {
            engineRef.current?.selectWeapon(idx);
            engineRef.current?.setWeaponWheelOpen(false);
          }}
          onToggleWeaponWheel={(open) => engineRef.current?.setWeaponWheelOpen(open)}
        />
      )}

      {/* Mission 1 Complete Overlay */}
      {hud.phase === 'playing' && hud.missionStage === 'mission_complete' && (
        <div className="fixed inset-0 z-25 flex items-center justify-center bg-[rgba(14,20,27,0.74)] p-6">
          <div className="w-full max-w-md bg-[#121a22] border border-[#f59e0b] p-6 flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <div className="text-xs font-bold tracking-widest uppercase text-[#f59e0b]">
                Mission 1 Complete
              </div>
              <h2 className="font-display text-4xl font-bold text-[#f3f0e8] leading-none">
                The Night of Darkness
              </h2>
              <p className="text-xs text-[rgba(243,240,232,0.76)] pt-1 leading-relaxed">
                Commander Raxen is down and Agovi has cracked the Project Eclipse files linking the blackouts to Chancellor Vortan Kade. Next up: <span className="text-[#f3f0e8] font-medium">Mission 2 — Ghosts of Jamestown</span>.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3 py-3 border-y border-[rgba(255,255,255,0.1)] font-mono-num">
              <div>
                <div className="text-[11px] text-[rgba(243,240,232,0.55)]">Score</div>
                <div className="font-display text-2xl font-bold text-[#f59e0b]">{hud.score.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[11px] text-[rgba(243,240,232,0.55)]">Kills</div>
                <div className="font-display text-2xl font-bold text-[#f3f0e8]">{hud.kills}</div>
              </div>
              <div>
                <div className="text-[11px] text-[rgba(243,240,232,0.55)]">Roll Kills</div>
                <div className="font-display text-2xl font-bold text-[#f3f0e8]">{hud.rollKills}</div>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.startEndless()}
                className="flex-1 py-2.5 bg-[#f59e0b] text-[#0e141b] font-display text-lg font-bold tracking-wider uppercase hover:bg-[#fbbf24] transition-colors cursor-pointer"
              >
                Endless Waves
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartGame()}
                className="flex-1 py-2.5 bg-[rgba(255,255,255,0.08)] text-[#f3f0e8] text-sm font-medium border border-[rgba(255,255,255,0.16)] hover:bg-[rgba(255,255,255,0.14)] transition-colors cursor-pointer"
              >
                Replay Mission 1
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {hud.phase === 'paused' && (
        <div className="fixed inset-0 z-25 flex items-center justify-center bg-[rgba(14,20,27,0.62)] p-6">
          <div className="w-full max-w-sm bg-[#121a22] border border-[rgba(255,255,255,0.16)] p-6 flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-4xl font-bold text-[#f3f0e8] leading-none">Paused</h2>
              <div className="text-xs text-[rgba(243,240,232,0.65)] font-mono-num">
                Wave {hud.wave} · {hud.kills} Kills · {hud.rollKills} Roll Kills
              </div>
            </div>
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.resumeGame()}
                className="w-full py-2.5 bg-[#f59e0b] text-[#0e141b] font-display text-lg font-bold tracking-wider uppercase hover:bg-[#fbbf24] transition-colors cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.restartGame()}
                className="w-full py-2.5 bg-[rgba(255,255,255,0.08)] text-[#f3f0e8] text-sm font-medium border border-[rgba(255,255,255,0.14)] hover:bg-[rgba(255,255,255,0.14)] transition-colors cursor-pointer"
              >
                Restart
              </button>
              <button
                type="button"
                onClick={() => setDockOpen((p) => !p)}
                className="w-full py-2.5 bg-[rgba(255,255,255,0.05)] text-[rgba(243,240,232,0.88)] text-sm font-medium border border-[rgba(255,255,255,0.14)] hover:border-[#f59e0b] transition-colors cursor-pointer"
              >
                {dockOpen ? 'Hide Tuning & GLB Assets' : 'Open Tuning & GLB Assets'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {hud.phase === 'gameover' && (
        <div className="fixed inset-0 z-25 flex items-center justify-center bg-[rgba(14,20,27,0.68)] p-6">
          <div className="w-full max-w-sm bg-[#121a22] border border-[rgba(255,255,255,0.16)] p-6 flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h2 className="font-display text-4xl font-bold text-[#ef4444] leading-none">Down</h2>
              <div className="flex items-center gap-2 text-xs text-[rgba(243,240,232,0.72)] font-mono-num">
                <span>Score {hud.score.toLocaleString()}</span>
                <span aria-hidden="true">·</span>
                <span>Wave {hud.wave}</span>
                <span aria-hidden="true">·</span>
                <span>Best {hud.bestScore.toLocaleString()}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 py-3 border-y border-[rgba(255,255,255,0.1)] font-mono-num">
              <div>
                <div className="text-[11px] text-[rgba(243,240,232,0.55)]">Total Kills</div>
                <div className="font-display text-2xl font-bold text-[#f3f0e8]">{hud.kills}</div>
              </div>
              <div>
                <div className="text-[11px] text-[rgba(243,240,232,0.55)]">Combat Roll Kills</div>
                <div className="font-display text-2xl font-bold text-[#f59e0b]">{hud.rollKills}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => engineRef.current?.restartGame()}
              className="flex items-center justify-center gap-2 w-full py-3 bg-[#f59e0b] text-[#0e141b] font-display text-lg font-bold tracking-wider uppercase hover:bg-[#fbbf24] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Retry</span>
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Bottom Movement Tuning & GLB Asset Upload Dock */}
      {hud.phase !== 'loading' && (dockOpen || hud.phase === 'paused') && (
        <AssetTuningDock
          open={dockOpen}
          onToggleOpen={toggleDock}
          config={config}
          onConfigChange={handleConfigChange}
          onResetConfig={handleResetConfig}
          onRespawnWave={() => engineRef.current?.respawnWave()}
          slots={slots}
          onUploadGlb={handleUploadGlb}
          onUploadMultiple={handleUploadMultiple}
          onClearGlb={handleClearGlb}
          distributeStatus={distributeStatus}
          skinTone={skinTone}
          onSkinToneChange={handleSkinToneChange}
        />
      )}
    </div>
  );
}
