import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX, Play, RotateCcw } from 'lucide-react';
import type { GameEngine } from './game/engine';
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
import { CAMPAIGN_ACTS, CAMPAIGN_CAST, CAMPAIGN_MISSIONS, CAMPAIGN_SAVE_KEY, CAMPAIGN_TAGLINE, CAMPAIGN_TITLE } from './game/storyCampaign';

const INITIAL_HUD: HudSnapshot = {
  phase: 'loading',
  health: 100,
  maxHealth: 100,
  stamina: 100,
  heroId: 'bruce',
  heroName: 'Bruce',
  heroSpecialName: 'Black Star Focus',
  heroAccent: '#f6bd45',
  specialReady: true,
  specialActive: false,
  specialCooldownRatio: 0,
  missionStage: 'intro_hangout',
  missionObjective: 'Meet Slimboy, Agovi and Kweku at Makola Market',
  campaignMissionNumber: 1,
  campaignTotalMissions: CAMPAIGN_MISSIONS.length,
  campaignMissionTitle: CAMPAIGN_MISSIONS[0].title,
  campaignActTitle: CAMPAIGN_MISSIONS[0].actTitle,
  campaignLocation: CAMPAIGN_MISSIONS[0].location,
  campaignTimerSeconds: null,
  taxiJobActive: false,
  courierJobActive: false,
  streetRaceActive: false,
  streetRacePrompt: null,
  garagePrompt: null,
  territoryWarPrompt: null,
  campaignTargetX: null,
  campaignTargetZ: null,
  mapOpen: false,
  reclaimedTerritories: [],
  territoryTotal: 7,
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
  weaponSkillTier: 'Poor',
  weaponSkillProgress: 0,
  weaponWheelOpen: false,
  weaponSlotAmmo: [1, 15, 32, 6, 28, 5, 1, 1],
  weaponSlotReserve: [0, 120, 256, 48, 210, 30, 8, 6],
  sniperScoped: false,
  lockTargetScreen: null,
  vehiclePoppedTires: 0,
  reloading: false,
  reloadProgress: 0,
  score: 0,
  cash: 2500,
  respect: 0,
  streetRank: 'New Face',
  rankProgress: 0,
  rankNextRespect: 25,
  rankHealthBonus: 0,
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
  safehousePrompt: null,
  propertyPrompt: null,
  ownedBusinessCount: 0,
  dailyBusinessIncome: 0,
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

function CampaignWorldMap({ hud, onClose }: { hud: HudSnapshot; onClose: () => void }) {
  const mapDialogRef = useRef<HTMLDivElement | null>(null);
  const closeMapRef = useRef(onClose);

  useEffect(() => {
    closeMapRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = mapDialogRef.current;
    if (!dialog) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const getFocusable = () => Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((element) => !element.hasAttribute('hidden') && element.getAttribute('aria-hidden') !== 'true');

    (getFocusable()[0] ?? dialog).focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMapRef.current();
        return;
      }

      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (
        document.activeElement === first ||
        document.activeElement === dialog ||
        !dialog.contains(document.activeElement)
      )) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (
        document.activeElement === last ||
        document.activeElement === dialog ||
        !dialog.contains(document.activeElement)
      )) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, []);
  const mapX = (x: number) => 360 + x * 0.4;
  const mapY = (z: number) => 360 + z * 0.4;
  const pointList = (points: Array<[number, number]>) =>
    points.map(([x, z]) => `${mapX(x)},${mapY(z)}`).join(' ');
  const routes: Array<Array<[number, number]>> = [
    [[0, -132], [-104, -154], [-228, -188], [-356, -218], [-486, -246]],
    [[132, 76], [170, 76], [220, 76], [255, 76]],
    [[132, -76], [232, -112], [334, -164], [432, -208], [486, -246]],
    [[-46, 132], [-148, 205], [-252, 286], [-366, 370], [-486, 456], [-610, 432], [-722, 372], [-760, 292]],
    [[12, -132], [38, 16], [72, 180], [106, 346], [144, 510], [160, 666]],
  ];
  const hubs: Array<{ name: string; x: number; z: number; kind: string; territory: string }> = [
    { name: 'ACCRA', x: 0, z: 0, kind: 'capital', territory: 'Accra' },
    { name: 'TEMA', x: 255, z: 76, kind: 'coast', territory: 'Tema Corridor' },
    { name: 'KUMASI', x: -520, z: -250, kind: 'city', territory: 'Ashanti Region' },
    { name: 'KOFORIDUA', x: 520, z: -250, kind: 'city', territory: 'Eastern Region' },
    { name: 'CAPE COAST', x: -520, z: 460, kind: 'coast', territory: 'Central Coast' },
    { name: 'TAMALE', x: 160, z: 690, kind: 'city', territory: 'Northern Region' },
    { name: 'TAKORADI', x: -760, z: 292, kind: 'coast', territory: 'Western Coast' },
  ];
  const hasTarget = hud.campaignTargetX !== null && hud.campaignTargetZ !== null;
  const waypointLabel = hud.taxiJobActive
    ? 'TAXI DESTINATION'
    : hud.courierJobActive
      ? 'CARGO DESTINATION'
      : hud.streetRaceActive
        ? 'RACE CHECKPOINT'
        : hud.missionStage === 'campaign_checkpoint'
          ? 'NEXT CHECKPOINT'
          : hud.missionStage === 'campaign_recover'
            ? 'EVIDENCE CASE'
            : 'NEXT STORY';
  const isSideActivity = hud.taxiJobActive || hud.courierJobActive || hud.streetRaceActive;
  const playerX = mapX(hud.playerX);
  const playerY = mapY(hud.playerZ);
  const targetX = hasTarget ? mapX(hud.campaignTargetX!) : 0;
  const targetY = hasTarget ? mapY(hud.campaignTargetZ!) : 0;

  return (
    <div
      ref={mapDialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="blackstar-world-map-title"
      aria-describedby="blackstar-world-map-description"
      tabIndex={-1}
      className="blackstar-world-map fixed inset-0 z-50 flex items-center justify-center bg-[rgba(3,7,11,0.94)] p-3 sm:p-6"
    >
      <div className="w-full max-w-7xl max-h-[96vh] h-full flex flex-col bg-[#101820] border border-[rgba(245,158,11,0.48)] shadow-2xl">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[rgba(255,255,255,0.12)]">
          <div>
            <div className="text-[9px] uppercase tracking-[0.34em] text-[#e8ad45]">Blackstar navigation</div>
            <h2 id="blackstar-world-map-title" className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-[#f3f0e8]">GHANA · WORLD MAP</h2>
            <p id="blackstar-world-map-description" className="text-[10px] text-[rgba(243,240,232,0.55)] mt-0.5">Regional roads · Story destinations · Crew territory</p>
          </div>
          <button type="button" onClick={onClose} aria-keyshortcuts="Escape" className="px-4 py-2 border border-[rgba(255,255,255,0.2)] text-xs font-semibold uppercase tracking-wider text-[#f3f0e8] hover:border-[#f6bd45] hover:text-[#f6bd45]">
            Return to game
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_290px] min-h-0 flex-1">
          <div className="min-h-[300px] p-3 sm:p-5 flex items-center justify-center bg-[#0d141b]">
            <svg viewBox="0 0 720 720" className="w-full h-full max-h-[calc(96vh-130px)]" role="img" aria-label="Blackstar Ghana world map with roads, regional cities, player position and mission destination">
              <defs>
                <pattern id="blackstar-map-grid" width="36" height="36" patternUnits="userSpaceOnUse">
                  <path d="M 36 0 L 0 0 0 36" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="1" />
                </pattern>
                <radialGradient id="blackstar-map-glow">
                  <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                </radialGradient>
              </defs>
              <rect x="0" y="0" width="720" height="720" rx="8" fill="#121d26" />
              <rect x="0" y="0" width="720" height="720" rx="8" fill="url(#blackstar-map-grid)" />
              <path d="M0 590 C120 555 160 610 280 590 S500 635 720 580" fill="none" stroke="#164a62" strokeWidth="28" opacity="0.22" />
              <text x="28" y="42" fill="#64748b" fontSize="12" letterSpacing="4">NORTH ↑</text>
              <text x="30" y="690" fill="#64748b" fontSize="11" letterSpacing="2">BLACKSTAR REGIONAL NETWORK</text>

              {routes.map((route, index) => (
                <g key={index}>
                  <polyline points={pointList(route)} fill="none" stroke="#273640" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
                  <polyline points={pointList(route)} fill="none" stroke="#d1b56c" strokeWidth="1.8" strokeDasharray="9 9" strokeLinecap="round" opacity="0.9" />
                </g>
              ))}

              <g opacity="0.55">
                <rect x={mapX(-96)} y={mapY(-96)} width="76.8" height="76.8" fill="none" stroke="#84909a" strokeWidth="3" />
                <rect x={mapX(-38)} y={mapY(-38)} width="30.4" height="30.4" fill="none" stroke="#84909a" strokeWidth="2" />
                <text x={mapX(-96) + 3} y={mapY(-96) - 10} fill="#8b9aa7" fontSize="9">ACCRA RING ROAD</text>
              </g>

              {hubs.map((hub) => {
                const x = mapX(hub.x);
                const y = mapY(hub.z);
                const isCapital = hub.kind === 'capital';
                return (
                  <g key={hub.name}>
                    <circle cx={x} cy={y} r={isCapital ? 17 : 12} fill={isCapital ? "url(#blackstar-map-glow)" : "#f59e0b"} opacity="0.24" />
                    <circle cx={x} cy={y} r={isCapital ? 7 : 5} fill={isCapital ? "#f6bd45" : "#b6c0c8"} stroke="#101820" strokeWidth="2" />
                    <text x={x + 12} y={y - 10} fill={isCapital ? "#f6bd45" : "#cbd5e1"} fontSize="11" fontWeight="700" letterSpacing="1">{hub.name}</text>
                  </g>
                );
              })}

              {hasTarget && (
                <g>
                  <line x1={playerX} y1={playerY} x2={targetX} y2={targetY} stroke="#f6bd45" strokeWidth="2.3" strokeDasharray="8 8" opacity="0.85" />
                  <circle cx={targetX} cy={targetY} r="17" fill="none" stroke="#f6bd45" strokeWidth="2" />
                  <path d={`M ${targetX} ${targetY - 9} L ${targetX + 8} ${targetY} L ${targetX} ${targetY + 9} L ${targetX - 8} ${targetY} Z`} fill="#f6bd45" />
                  <text x={targetX + 14} y={targetY + 24} fill="#f6bd45" fontSize="10" fontWeight="700">
                    {waypointLabel}
                  </text>
                </g>
              )}
              <g>
                <circle cx={playerX} cy={playerY} r="16" fill="#38bdf8" opacity="0.18" />
                <circle cx={playerX} cy={playerY} r="7" fill="#38bdf8" stroke="#e0f2fe" strokeWidth="2" />
                <text x={playerX + 13} y={playerY - 12} fill="#7dd3fc" fontSize="10" fontWeight="700">BRUCE</text>
              </g>
            </svg>
          </div>

          <aside
            role="region"
            aria-label="Map position and objective details"
            tabIndex={0}
            className="blackstar-scroll-region border-t lg:border-t-0 lg:border-l border-[rgba(255,255,255,0.12)] p-5 flex flex-col gap-5 overflow-y-auto"
          >
            <section>
              <div className="text-[9px] uppercase tracking-[0.28em] text-[#e8ad45]">Current position</div>
              <div className="font-display text-xl font-bold text-[#f3f0e8] mt-1">{hud.districtName}</div>
              <div className="text-[11px] text-[rgba(243,240,232,0.54)] mt-1">Player marker · Blue</div>
            </section>
            <section className="border-t border-[rgba(255,255,255,0.1)] pt-4">
              <div className="text-[9px] uppercase tracking-[0.28em] text-[#e8ad45]">{isSideActivity ? 'Active destination' : 'Story destination'}</div>
              <div className="font-display text-xl font-bold text-[#f3f0e8] mt-1">{hud.campaignLocation}</div>
              <div className="text-xs leading-relaxed text-[rgba(243,240,232,0.64)] mt-2">{isSideActivity ? hud.missionObjective : hud.campaignMissionTitle}</div>
              {hasTarget ? (
                <div className="mt-3 text-sm font-mono-num font-bold text-[#f6bd45]">
                  {Math.round(Math.hypot(hud.campaignTargetX! - hud.playerX, hud.campaignTargetZ! - hud.playerZ)).toLocaleString()} m straight-line
                </div>
              ) : (
                <div className="mt-3 text-xs text-[rgba(243,240,232,0.5)]">No active travel marker.</div>
              )}
            </section>
            <section className="border-t border-[rgba(255,255,255,0.1)] pt-4">
              <div className="text-[9px] uppercase tracking-[0.28em] text-[#e8ad45] mb-3">Crew control · {hud.reclaimedTerritories.length}/{hud.territoryTotal}</div>
              <div className="flex flex-col gap-2">
                {hubs.map((hub) => (
                  <div key={hub.name} className="flex items-center justify-between text-xs">
                    <span className="text-[rgba(243,240,232,0.72)]">{hub.name}</span>
                    <span className={`text-[9px] uppercase tracking-wider ${hud.reclaimedTerritories.includes(hub.territory) ? 'text-[#86efac]' : 'text-[rgba(243,240,232,0.38)]'}`}>{hud.reclaimedTerritories.includes(hub.territory) ? 'Crew held' : hub.kind === 'capital' ? 'Capital' : hub.kind === 'coast' ? 'Coastal' : 'Regional'}</span>
                  </div>
                ))}
              </div>
            </section>
            <section className="mt-auto border-t border-[rgba(255,255,255,0.1)] pt-4">
              <div className="flex items-center gap-2 text-[10px] text-[rgba(243,240,232,0.55)]"><span className="w-2 h-2 rounded-full bg-sky-400" /> Bruce · Player</div>
              {hasTarget && <div className="flex items-center gap-2 text-[10px] text-[rgba(243,240,232,0.55)] mt-2"><span className="w-2 h-2 rotate-45 bg-[#f6bd45]" /> {waypointLabel}</div>}
              <div className="text-[10px] leading-relaxed text-[rgba(243,240,232,0.42)] mt-4">Press M or Esc to return to the game. The gold road lines connect the story regions.</div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [config, setConfig] = useState<MovementConfig>(DEFAULT_MOVEMENT_CONFIG);
  const [dockOpen, setDockOpen] = useState(false);
  const [slots, setSlots] = useState<GlbSlotStatus[]>([]);
  const [distributeStatus, setDistributeStatus] = useState<string | null>(null);
  const [skinTone, setSkinTone] = useState<SkinTonePreset>('rich_dark');
  const [campaignOpen, setCampaignOpen] = useState(false);
  const [pauseView, setPauseView] = useState<'main' | 'settings'>('main');
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [pausedByFocusLoss, setPausedByFocusLoss] = useState(false);
  const campaignDialogRef = useRef<HTMLDivElement | null>(null);
  const endOfRunDialogRef = useRef<HTMLDivElement | null>(null);
  const rendererErrorDialogRef = useRef<HTMLDivElement | null>(null);
  const pauseDialogRef = useRef<HTMLElement | null>(null);
  const startStoryButtonRef = useRef<HTMLButtonElement | null>(null);
  const continueSavedButtonRef = useRef<HTMLButtonElement | null>(null);
  const [hasCompletedCampaign, setHasCompletedCampaign] = useState(() => {
    try {
      const raw = localStorage.getItem(CAMPAIGN_SAVE_KEY);
      return raw ? Boolean((JSON.parse(raw) as { completed?: boolean }).completed) : false;
    } catch {
      return false;
    }
  });
  const [hasSavedCampaign, setHasSavedCampaign] = useState(() => {
    try {
      const raw = localStorage.getItem(CAMPAIGN_SAVE_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw) as { unlockedMission?: number; completed?: boolean; heroId?: string; cash?: number; respect?: number };
      return Boolean(saved.completed) ||
        Number(saved.unlockedMission ?? 1) > 1 ||
        Boolean(saved.heroId) ||
        Number(saved.cash ?? 2500) !== 2500 ||
        Number(saved.respect ?? 0) > 0;
    } catch {
      return false;
    }
  });
  const [titleSaveStateReady, setTitleSaveStateReady] = useState(false);
  const [titleSaveStateError, setTitleSaveStateError] = useState(false);

  useEffect(() => {
    const handleWindowBlur = () => {
      if (hud.phase === 'playing') setPausedByFocusLoss(true);
    };

    window.addEventListener('blur', handleWindowBlur);
    return () => window.removeEventListener('blur', handleWindowBlur);
  }, [hud.phase]);

  useEffect(() => {
    if (hud.phase !== 'paused') setPausedByFocusLoss(false);
  }, [hud.phase]);

  useEffect(() => {
    if (hud.phase !== 'title') {
      setTitleSaveStateReady(false);
      return;
    }

    try {
      const raw = localStorage.getItem(CAMPAIGN_SAVE_KEY);
      if (!raw) {
        setHasSavedCampaign(false);
        setHasCompletedCampaign(false);
        setTitleSaveStateError(false);
      } else {
        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
          throw new Error('Invalid campaign save data');
        }
        const saved = parsed as {
          unlockedMission?: number;
          completed?: boolean;
          heroId?: string;
          cash?: number;
          respect?: number;
        };
        const completed = Boolean(saved.completed);
        setHasCompletedCampaign(completed);
        setHasSavedCampaign(completed ||
          Number(saved.unlockedMission ?? 1) > 1 ||
          Boolean(saved.heroId) ||
          Number(saved.cash ?? 2500) !== 2500 ||
          Number(saved.respect ?? 0) > 0);
        setTitleSaveStateError(false);
      }
    } catch {
      setHasSavedCampaign(false);
      setHasCompletedCampaign(false);
      setTitleSaveStateError(true);
    }

    setTitleSaveStateReady(true);
  }, [hud.phase]);

  useEffect(() => {
    if (hud.phase !== 'title' || !titleSaveStateReady) return;
    (hasSavedCampaign ? continueSavedButtonRef.current : startStoryButtonRef.current)?.focus();
  }, [hud.phase, titleSaveStateReady, hasSavedCampaign]);

  useEffect(() => {
    if (hud.phase !== 'paused' || hud.mapOpen) return;

    const dialog = pauseDialogRef.current;
    if (!dialog) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    (dialog.querySelector<HTMLElement>('button:not([disabled])') ?? dialog).focus();

    return () => {
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [hud.phase, hud.mapOpen]);

  useEffect(() => {
    if (hud.phase !== 'paused' || hud.mapOpen) return;

    const dialog = pauseDialogRef.current;
    if (!dialog) return;

    const getFocusable = () => Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((element) => !element.hasAttribute('hidden') && element.getAttribute('aria-hidden') !== 'true');

    // Each pause subview replaces its controls. Move focus to the first action
    // in the newly rendered view instead of leaving focus on a removed trigger.
    (getFocusable()[0] ?? dialog).focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && (pauseView === 'settings' || confirmRestart)) {
        event.preventDefault();
        if (confirmRestart) setConfirmRestart(false);
        else setPauseView('main');
        return;
      }

      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [hud.phase, hud.mapOpen, pauseView, confirmRestart]);

  useEffect(() => {
    if (hud.phase !== 'paused') {
      setPauseView('main');
      setConfirmRestart(false);
    }
  }, [hud.phase]);

  useEffect(() => {
    if (!hud.webglError) return;

    const dialog = rendererErrorDialogRef.current;
    if (!dialog) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const getFocusable = () => Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((element) => !element.hasAttribute('hidden') && element.getAttribute('aria-hidden') !== 'true');

    (getFocusable()[0] ?? dialog).focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (
        document.activeElement === first ||
        document.activeElement === dialog ||
        !dialog.contains(document.activeElement)
      )) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (
        document.activeElement === last ||
        document.activeElement === dialog ||
        !dialog.contains(document.activeElement)
      )) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [hud.webglError]);

  useEffect(() => {
    const isMissionComplete = hud.phase === 'playing' && hud.missionStage === 'mission_complete';
    const isGameOver = hud.phase === 'gameover';
    if (!isMissionComplete && !isGameOver) return;

    const dialog = endOfRunDialogRef.current;
    if (!dialog) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const getFocusable = () => Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((element) => !element.hasAttribute('hidden') && element.getAttribute('aria-hidden') !== 'true');

    (getFocusable()[0] ?? dialog).focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (
        document.activeElement === first ||
        document.activeElement === dialog ||
        !dialog.contains(document.activeElement)
      )) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (
        document.activeElement === last ||
        document.activeElement === dialog ||
        !dialog.contains(document.activeElement)
      )) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [hud.phase, hud.missionStage]);

  useEffect(() => {
    if (!campaignOpen || hud.phase !== 'title') return;

    const dialog = campaignDialogRef.current;
    if (!dialog) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const getFocusable = () => Array.from(
      dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((element) => !element.hasAttribute('hidden') && element.getAttribute('aria-hidden') !== 'true');

    (getFocusable()[0] ?? dialog).focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setCampaignOpen(false);
        return;
      }

      if (event.key !== 'Tab') return;
      const focusable = getFocusable();
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (
        document.activeElement === first ||
        document.activeElement === dialog ||
        !dialog.contains(document.activeElement)
      )) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (
        document.activeElement === last ||
        document.activeElement === dialog ||
        !dialog.contains(document.activeElement)
      )) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (previouslyFocused?.isConnected) previouslyFocused.focus();
    };
  }, [campaignOpen, hud.phase]);




  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    let cancelled = false;
    let engine: GameEngine | null = null;
    let unsubscribeAssets: (() => void) | null = null;

    // Keep the React shell responsive while the large 3D runtime is fetched as
    // its own chunk. The engine still owns the renderer and simulation lifecycle.
    void import('./game/engine')
      .then(({ GameEngine: Engine }) => {
        if (cancelled) return;
        engine = new Engine(mount, (snap) => {
          setHud(snap);
        });
        engineRef.current = engine;
        setSlots(engine.glbRegistry.getStatuses());
        setSkinTone(engine.glbRegistry.getSkinTone());
        unsubscribeAssets = engine.glbRegistry.subscribe(() => {
          setSlots(engine?.glbRegistry.getStatuses() ?? []);
        });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setHud((previous) => ({
          ...previous,
          phase: 'title',
          webglError: error instanceof Error ? error.message : 'The 3D game runtime could not be loaded.',
        }));
      });

    return () => {
      cancelled = true;
      unsubscribeAssets?.();
      engine?.dispose();
      if (engineRef.current === engine) engineRef.current = null;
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
    <main className="relative w-screen h-screen overflow-hidden bg-[#0e141b]">
      {/* Isolated full-viewport WebGL canvas mount */}
      <p id="blackstar-keyboard-controls" className="sr-only">
        Keyboard and mouse controls: WASD move or steer; Space sprints; Shift jumps; C crouches; left mouse or Ctrl fires; right mouse or Delete aims; F enters or exits vehicles; Tab interacts; M opens the map; Escape pauses; F1 through F4 switch crew members; B activates the special ability; and Y or N responds to dialogue choices. Full combat, weapon, camera and activity mappings are available under Pause, Settings and Controls.
      </p>
      <div
        ref={mountRef}
        role="region"
        aria-label="BLACKSTAR game view"
        aria-describedby="blackstar-keyboard-controls"
        aria-busy={hud.phase === 'loading' && !hud.webglError}
        className="absolute inset-0 w-full h-full"
      />

      {/* Error fallback if WebGL is unavailable */}
      {hud.webglError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0e141b] p-6">
          <div
            ref={rendererErrorDialogRef}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="blackstar-renderer-error-title"
            aria-describedby="blackstar-renderer-error-description"
            tabIndex={-1}
            className="max-w-md border border-[rgba(255,255,255,0.16)] bg-[#141c25] p-6 text-center"
          >
            <h1 id="blackstar-renderer-error-title" className="font-display text-3xl font-bold text-[#f3f0e8] mb-2">3D Renderer Unavailable</h1>
            <p id="blackstar-renderer-error-description" className="text-sm text-[rgba(243,240,232,0.72)]">{hud.webglError}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 min-h-11 px-5 py-2.5 bg-[#f59e0b] text-[#0e141b] text-sm font-bold uppercase tracking-wide hover:bg-[#fbbf24] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6bd45]"
            >
              Reload Game
            </button>
          </div>
        </div>
      )}

      {/* Loading screen while Rapier WASM initializes */}
      {hud.phase === 'loading' && !hud.webglError && (
        <div role="status" aria-live="polite" aria-atomic="true" aria-label="Loading Blackstar game" className="blackstar-loading-screen fixed inset-0 z-40 flex items-center justify-center bg-[#0e141b]">
          <div className="flex flex-col items-center gap-3">
            <span className="font-display text-4xl font-extrabold tracking-widest text-[#f3f0e8]">BLACK STAR</span>
            <span className="text-xs text-[rgba(243,240,232,0.6)]">Loading Accra · Makola Market...</span>
          </div>
        </div>
      )}

      {/* Title Screen floating over live animated Mesa Proving Ground */}
      {hud.phase === 'title' && (
        <div className="blackstar-title-screen pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-8 md:p-12">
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
                aria-hidden="true"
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
              <h1 className="sr-only">BLACKSTAR: THE LONG WAY HOME</h1>
              <div aria-hidden="true" className="font-display text-xl sm:text-2xl font-bold tracking-[0.28em] uppercase text-[#f59e0b] pl-1">
                THE LONG WAY HOME
              </div>
              <div className="text-[10px] tracking-[0.32em] uppercase text-[rgba(243,240,232,0.64)] pl-1">
                A Ghana open-world crime saga
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-xs text-[rgba(243,240,232,0.88)] font-mono-num">
              <span>Mission 01: {CAMPAIGN_MISSIONS[0].title}</span>
              <span aria-hidden="true">·</span>
              <span>Makola Market, Accra</span>
              {hud.bestScore > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#f59e0b]">Best {hud.bestScore.toLocaleString()}</span>
                </>
              )}
            </div>

            <div className="pointer-events-auto flex flex-wrap items-center gap-3">
              <button
                ref={startStoryButtonRef}
                type="button"
                onClick={() => engineRef.current?.startGame()}
                aria-describedby={titleSaveStateReady ? "blackstar-title-save-status" : undefined}
                className="flex items-center gap-2 px-8 py-3.5 bg-[#f59e0b] text-[#0e141b] font-display text-xl font-bold tracking-wider uppercase hover:bg-[#fbbf24] transition-colors cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Start Story</span>
              </button>
              <button
                type="button"
                onClick={() => setCampaignOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={campaignOpen}
                aria-controls={campaignOpen ? "blackstar-campaign-dialog" : undefined}
                className="px-5 py-3.5 bg-[rgba(14,20,27,0.78)] text-[#f3f0e8] text-sm font-medium border border-[rgba(255,255,255,0.2)] hover:border-[#f59e0b] transition-colors cursor-pointer"
              >
                Story & Chapters
              </button>
              {hasSavedCampaign && (
                <button
                  ref={continueSavedButtonRef}
                  type="button"
                  onClick={() => hasCompletedCampaign ? engineRef.current?.startGame() : engineRef.current?.continueSavedCampaign()}
                  aria-describedby="blackstar-title-save-status"
                  className="px-5 py-3.5 bg-[rgba(14,20,27,0.78)] text-[#f6bd45] text-sm font-semibold border border-[rgba(245,158,11,0.48)] hover:border-[#fbbf24] transition-colors cursor-pointer"
                >
                  {hasCompletedCampaign ? 'Replay Full Campaign' : 'Continue Saved Story'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setDockOpen((p) => !p)}
                aria-expanded={dockOpen}
                aria-controls={dockOpen ? "blackstar-asset-dock-panel" : undefined}
                className="px-5 py-3.5 bg-[rgba(14,20,27,0.78)] text-[#f3f0e8] text-sm font-medium border border-[rgba(255,255,255,0.2)] hover:border-[#f59e0b] transition-colors cursor-pointer"
              >
                3D Assets
              </button>
            </div>

            {titleSaveStateReady && (
              <p
                id="blackstar-title-save-status"
                className={`max-w-lg text-xs tracking-wide ${titleSaveStateError ? 'text-[#fbbf24]' : 'text-[rgba(243,240,232,0.76)]'}`}
              >
                {titleSaveStateError
                  ? 'Saved progress could not be read. Your previous story may be unavailable.'
                  : hasCompletedCampaign
                    ? 'Campaign completed. Replay Full Campaign is available.'
                    : hasSavedCampaign
                      ? 'Saved story available. Continue Saved Story resumes your progress.'
                      : 'No saved story to continue yet. Start Story to begin.'}
              </p>
            )}

            <div className="text-xs text-[rgba(243,240,232,0.78)] tracking-wide">
              Bruce · Slimboy · Agovi · Kweku Storm (F1–F4 Switch · B Special) · F Vehicle · T Taxi Fare · O Cargo Delivery · M Map · U Fighting Style · WASD Move · Space Sprint · Shift Jump · C Crouch · RMB Aim · LMB Fire
            </div>
          </div>
        </div>
      )}

      {campaignOpen && hud.phase === 'title' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[rgba(4,8,12,0.88)] p-3 sm:p-6">
          <div
            ref={campaignDialogRef}
            id="blackstar-campaign-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="blackstar-campaign-title"
            aria-describedby="blackstar-campaign-description"
            tabIndex={-1}
            className="w-full max-w-6xl max-h-[94vh] overflow-hidden bg-[#111922] border border-[rgba(245,158,11,0.48)] flex flex-col"
          >
            <div className="flex items-start justify-between gap-4 p-5 sm:p-7 border-b border-[rgba(255,255,255,0.1)]">
              <div>
                <div className="text-[10px] uppercase tracking-[0.32em] text-[#f6bd45]">Original Blackstar campaign</div>
                <h2 id="blackstar-campaign-title" className="font-display text-3xl sm:text-4xl font-extrabold text-[#f3f0e8] mt-1">{CAMPAIGN_TITLE}</h2>
                <p id="blackstar-campaign-description" className="text-sm text-[rgba(243,240,232,0.68)] mt-2 max-w-2xl">{CAMPAIGN_TAGLINE}</p>
              </div>
              <button type="button" onClick={() => setCampaignOpen(false)} className="px-3 py-2 text-xs border border-[rgba(255,255,255,0.18)] text-[#f3f0e8] hover:border-[#f6bd45]">Close</button>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-[1.25fr_0.75fr] min-h-0 overflow-hidden">
              <div
                role="region"
                aria-label="Campaign acts and missions"
                tabIndex={0}
                className="blackstar-scroll-region p-5 sm:p-7 overflow-y-auto max-h-[65vh]"
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-[#f6bd45]">{CAMPAIGN_ACTS.length} acts · {CAMPAIGN_MISSIONS.length} missions</h3>
                  <span className="text-[10px] text-[rgba(243,240,232,0.5)]">Campaign route</span>
                </div>
                <div className="flex flex-col gap-5">
                  {CAMPAIGN_ACTS.map((act) => (
                    <section key={act.number} className="border-l-2 border-[#b8792b] pl-4">
                      <div className="flex items-baseline gap-2">
                        <span className="text-[10px] text-[#f6bd45] tracking-widest">ACT {act.number}</span>
                        <h4 className="font-display text-xl font-bold text-[#f3f0e8]">{act.title}</h4>
                      </div>
                      <p className="text-xs text-[rgba(243,240,232,0.58)] mt-1 mb-3">{act.subtitle}</p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {act.missionNumbers.map((number) => {
                          const mission = CAMPAIGN_MISSIONS[number - 1];
                          return (
                            <div key={mission.number} className="p-3 bg-[rgba(255,255,255,0.035)] border border-[rgba(255,255,255,0.09)]">
                              <div className="text-[9px] tracking-widest text-[#d89a38]">MISSION {String(mission.number).padStart(2, '0')}</div>
                              <div className="text-sm font-semibold text-[#f3f0e8] mt-1">{mission.title}</div>
                              <div className="text-[10px] text-[rgba(243,240,232,0.55)] mt-1">{mission.location}</div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              </div>
              <aside
                role="region"
                aria-label="Story characters"
                tabIndex={0}
                className="blackstar-scroll-region p-5 sm:p-7 border-t lg:border-t-0 lg:border-l border-[rgba(255,255,255,0.1)] overflow-y-auto max-h-[35vh] lg:max-h-[65vh]"
              >
                <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-[#f6bd45] mb-4">The people in this story</h3>
                <div className="flex flex-col gap-3">
                  {CAMPAIGN_CAST.map((person) => (
                    <div key={person.name} className="border-b border-[rgba(255,255,255,0.08)] pb-3">
                      <div className="text-sm font-bold text-[#f3f0e8]">{person.name}</div>
                      <div className="text-[10px] uppercase tracking-wider text-[#d89a38] mt-0.5">{person.role}</div>
                      <p className="text-xs leading-relaxed text-[rgba(243,240,232,0.64)] mt-1">{person.description}</p>
                    </div>
                  ))}
                </div>
                <div className="mt-5 p-3 border border-[rgba(245,158,11,0.28)] bg-[rgba(245,158,11,0.05)]">
                  <div className="text-[10px] uppercase tracking-widest text-[#f6bd45]">The core promise</div>
                  <p className="text-xs leading-relaxed text-[rgba(243,240,232,0.74)] mt-1">Bruce leads the story. Slimboy stays a major companion and selectable character. Agovi and Kweku remain part of the crew. This is a new Ghanaian plot — not a scene-for-scene remake of another game.</p>
                </div>
              </aside>
            </div>
            <div className="p-4 sm:px-7 border-t border-[rgba(255,255,255,0.1)] flex justify-between items-center gap-3">
              <span className="text-[10px] text-[rgba(243,240,232,0.5)]">Mission 01 is the opening playable chapter.</span>
              <button type="button" onClick={() => { setCampaignOpen(false); engineRef.current?.startGame(); }} className="px-5 py-3 bg-[#f6bd45] text-[#101820] text-xs font-bold uppercase tracking-wider hover:bg-[#ffd16e]">Begin The Long Way Home</button>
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

      {hud.phase === 'playing' && hud.activeNpcDialogue?.awaitingChoice && (
        <div className="blackstar-dialogue-actions fixed left-1/2 -translate-x-1/2 z-40 flex items-center justify-center gap-2 pointer-events-auto">
          <button
            type="button"
            onClick={() => engineRef.current?.respondToNpcDialogue(true)}
            aria-keyshortcuts="Y"
            className="min-h-11 px-4 py-2 bg-[#14532d] text-[#f0fdf4] border border-[#4ade80] text-xs font-bold uppercase tracking-wide hover:bg-[#166534] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#86efac]"
            aria-label="Accept NPC dialogue choice"
          >
            Agree <span className="opacity-75">[Y]</span>
          </button>
          <button
            type="button"
            onClick={() => engineRef.current?.respondToNpcDialogue(false)}
            aria-keyshortcuts="N"
            className="min-h-11 px-4 py-2 bg-[#7f1d1d] text-[#fef2f2] border border-[#f87171] text-xs font-bold uppercase tracking-wide hover:bg-[#991b1b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fca5a5]"
            aria-label="Decline NPC dialogue choice"
          >
            Decline <span className="opacity-75">[N]</span>
          </button>
        </div>
      )}

      {/* Mission 1 Complete Overlay */}
      {hud.phase === 'playing' && hud.missionStage === 'mission_complete' && (
        <div className="blackstar-overlay fixed inset-0 z-25 flex items-center justify-center bg-[rgba(14,20,27,0.74)] p-6">
          <div
            ref={endOfRunDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="blackstar-mission-complete-title"
            aria-describedby="blackstar-mission-complete-description"
            tabIndex={-1}
            className="w-full max-w-md max-h-[calc(100dvh-3rem)] overflow-y-auto overscroll-contain bg-[#121a22] border border-[#f59e0b] p-6 flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1">
              <div className="text-xs font-bold tracking-widest uppercase text-[#f59e0b]">
                {hud.campaignMissionNumber < hud.campaignTotalMissions ? `Mission ${String(hud.campaignMissionNumber).padStart(2, '0')} Complete` : 'Campaign Complete'}
              </div>
              <h2 id="blackstar-mission-complete-title" className="font-display text-4xl font-bold text-[#f3f0e8] leading-none">
                {hud.campaignMissionTitle}
              </h2>
              <p id="blackstar-mission-complete-description" className="text-xs text-[rgba(243,240,232,0.76)] pt-1 leading-relaxed">
                {hud.campaignMissionNumber === 1
                  ? 'Raxen was only the street muscle. Naa Dede’s files expose Project Eclipse, a planned network of blackouts and forced land transfers. The crew now has to follow the money beyond Accra.'
                  : hud.campaignMissionNumber === hud.campaignTotalMissions
                    ? 'The Black Crown network has fallen. Bruce, Slimboy, Agovi and Kweku have taken the fight all the way back to where it began.'
                    : `The crew has secured ${hud.campaignLocation}. The next chapter takes the crew further across Ghana in Act ${hud.campaignActTitle}.`}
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
                onClick={() => hud.campaignMissionNumber < hud.campaignTotalMissions ? engineRef.current?.advanceCampaign() : engineRef.current?.restartGame()}
                className="flex-1 py-2.5 bg-[#f59e0b] text-[#0e141b] font-display text-lg font-bold tracking-wider uppercase hover:bg-[#fbbf24] transition-colors cursor-pointer"
              >
                {hud.campaignMissionNumber < hud.campaignTotalMissions ? 'Continue Story' : 'Play Again'}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startEndless()}
                className="flex-1 py-2.5 bg-[rgba(255,255,255,0.08)] text-[#f3f0e8] text-sm font-medium border border-[rgba(255,255,255,0.16)] hover:bg-[rgba(255,255,255,0.14)] transition-colors cursor-pointer"
              >
                Endless Mode
              </button>
            </div>
          </div>
        </div>
      )}

      {hud.phase === 'paused' && hud.mapOpen && (
        <CampaignWorldMap hud={hud} onClose={() => engineRef.current?.toggleWorldMap()} />
      )}

      {/* Pause and settings flow */}
      {hud.phase === 'paused' && !hud.mapOpen && (
        <div className="blackstar-overlay fixed inset-0 z-25 flex items-center justify-center bg-[rgba(14,20,27,0.72)] p-4 sm:p-6">
          <section
            ref={pauseDialogRef}
            id="blackstar-pause-dialog"
            role={confirmRestart ? 'alertdialog' : 'dialog'}
            aria-modal="true"
            aria-labelledby="blackstar-pause-title"
            aria-describedby={confirmRestart ? 'blackstar-restart-description' : pausedByFocusLoss ? 'blackstar-focus-loss-description' : undefined}
            tabIndex={-1}
            className="blackstar-pause-panel w-full max-w-lg max-h-full overflow-y-auto bg-[#121a22] border border-[rgba(255,255,255,0.16)] p-5 sm:p-6 flex flex-col gap-5"
          >
            {pausedByFocusLoss && (
              <p
                id="blackstar-focus-loss-description"
                className="border-l-2 border-[#f6bd45] bg-[rgba(245,158,11,0.08)] px-3 py-2 text-xs leading-relaxed text-[#f3f0e8]"
              >
                The game paused because its window lost focus. Select Resume when you're ready.
              </p>
            )}
            {confirmRestart ? (
              <>
                <div className="flex flex-col gap-2">
                  <div className="text-[10px] uppercase tracking-[0.28em] text-[#f59e0b]">Session reset</div>
                  <h2 id="blackstar-pause-title" className="font-display text-3xl sm:text-4xl font-bold text-[#f3f0e8] leading-none">Restart this session?</h2>
                  <p id="blackstar-restart-description" className="text-sm leading-relaxed text-[rgba(243,240,232,0.7)]">
                    The current run will be restarted. If you only wanted to change a setting, go back without resetting the session.
                  </p>
                </div>
                <div className="flex flex-col-reverse sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={() => setConfirmRestart(false)}
                    aria-keyshortcuts="Escape"
                    className="flex-1 min-h-11 py-2.5 bg-[rgba(255,255,255,0.07)] text-[#f3f0e8] text-sm font-semibold border border-[rgba(255,255,255,0.16)] hover:border-[#f6bd45] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6bd45]"
                  >
                    Keep Playing
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmRestart(false);
                      engineRef.current?.restartGame();
                    }}
                    className="flex-1 min-h-11 py-2.5 bg-[#991b1b] text-white text-sm font-bold border border-[#ef4444] hover:bg-[#b91c1c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fca5a5]"
                  >
                    Restart Session
                  </button>
                </div>
              </>
            ) : pauseView === 'settings' ? (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.28em] text-[#f59e0b]">Player options</div>
                    <h2 id="blackstar-pause-title" className="font-display text-3xl sm:text-4xl font-bold text-[#f3f0e8] leading-none">Settings &amp; Controls</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPauseView('main')}
                    aria-keyshortcuts="Escape"
                    className="min-h-10 px-3 border border-[rgba(255,255,255,0.18)] text-xs font-semibold text-[#f3f0e8] hover:border-[#f6bd45] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6bd45]"
                  >
                    Back
                  </button>
                </div>
                <section className="border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.035)] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#f3f0e8]">Master audio</h3>
                      <p className="text-xs text-[rgba(243,240,232,0.58)] mt-1">Toggle all game audio.</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => engineRef.current?.toggleMute()}
                      aria-pressed={!hud.muted}
                      className="min-h-11 min-w-28 px-3 border border-[rgba(245,158,11,0.5)] bg-[rgba(245,158,11,0.12)] text-xs font-bold uppercase tracking-wide text-[#f6bd45] hover:bg-[rgba(245,158,11,0.2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6bd45]"
                    >
                      {hud.muted ? 'Unmute' : 'Mute'}
                    </button>
                  </div>
                  <p className="text-[10px] text-[rgba(243,240,232,0.45)] mt-3">Separate music, effects and voice volume sliders are not currently supported.</p>
                </section>
                <section className="border border-[rgba(255,255,255,0.1)] p-4">
                  <h3 className="text-sm font-bold text-[#f3f0e8] mb-3">Keyboard &amp; mouse</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2 text-xs">
                    {[
                      ['W / A / S / D', 'Move / steer'],
                      ['Space', 'Sprint'],
                      ['Shift', 'Jump'],
                      ['C', 'Crouch'],
                      ['Left mouse / Ctrl', 'Fire / attack'],
                      ['Right mouse / Delete', 'Aim'],
                      ['J', 'Light melee'],
                      ['K', 'Heavy melee / territory-war interaction'],
                      ['L', 'Block / parry'],
                      ['Z', 'Dodge'],
                      ['1–8', 'Select weapon'],
                      ['Q', 'Weapon wheel'],
                      ['F', 'Enter / exit vehicle'],
                      ['Tab', 'Interact / talk / use'],
                      ['R', 'Reload / vehicle radio'],
                      ['E', 'Cycle weapon on foot'],
                      ['V', 'Change camera preset'],
                      ['H', 'Horn / police siren'],
                      ['G', 'Garage / aircraft landing gear'],
                      ['T', 'Taxi job'],
                      ['O', 'Courier job'],
                      ['P', 'Purchase business'],
                      ['I', 'Street race'],
                      ['M', 'World map'],
                      ['Esc', 'Pause'],
                      ['F1–F4', 'Switch crew member'],
                      ['B', 'Special ability'],
                      ['U', 'Change fighting style'],
                      ['Y', 'Accept dialogue / taunt (contextual)'],
                      ['N', 'Decline dialogue / change time of day (contextual)'],
                    ].map(([key, action]) => (
                      <div key={key} className="flex items-center justify-between gap-3 border-b border-[rgba(255,255,255,0.06)] pb-1.5">
                        <kbd className="shrink-0 font-mono-num text-[#f6bd45]">{key}</kbd>
                        <span className="text-right text-[rgba(243,240,232,0.7)]">{action}</span>
                      </div>
                    ))}
                  </div>
                </section>
                <p className="text-[10px] text-[rgba(243,240,232,0.45)]">Controls are shown for the Windows PC release. Several actions are contextual (including vehicle, job and dialogue actions). Remapping and touch-only gameplay are not currently supported.</p>
              </>
            ) : (
              <>
                <div className="flex flex-col gap-1">
                  <div className="text-[10px] uppercase tracking-[0.28em] text-[#f59e0b]">BLACKSTAR · THE LONG WAY HOME</div>
                  <h2 id="blackstar-pause-title" className="font-display text-4xl font-bold text-[#f3f0e8] leading-none">Paused</h2>
                  <div className="text-xs text-[rgba(243,240,232,0.65)] font-mono-num">
                    Wave {hud.wave} · {hud.kills} Kills · {hud.rollKills} Roll Kills
                  </div>
                </div>
                <div className="flex flex-col gap-2.5">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.resumeGame()}
                    aria-keyshortcuts="Escape"
                    className="w-full min-h-11 py-2.5 bg-[#f59e0b] text-[#0e141b] font-display text-lg font-bold tracking-wider uppercase hover:bg-[#fbbf24] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6bd45]"
                  >
                    Resume
                  </button>
                  <button
                    type="button"
                    onClick={() => setPauseView('settings')}
                    className="w-full min-h-11 py-2.5 bg-[rgba(255,255,255,0.07)] text-[#f3f0e8] text-sm font-semibold border border-[rgba(255,255,255,0.14)] hover:border-[#f59e0b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6bd45]"
                  >
                    Settings &amp; Controls
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.returnToTitle()}
                    className="w-full min-h-11 py-2.5 bg-[rgba(255,255,255,0.05)] text-[#f3f0e8] text-sm font-medium border border-[rgba(255,255,255,0.14)] hover:border-[#f6bd45] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6bd45]"
                  >
                    Return to Title
                  </button>
                  <p className="text-[10px] text-[rgba(243,240,232,0.48)] text-center">Your campaign progress is saved before returning to the title screen.</p>
                  <button
                    type="button"
                    onClick={() => setConfirmRestart(true)}
                    className="w-full min-h-11 py-2.5 bg-[rgba(255,255,255,0.04)] text-[#f3f0e8] text-sm font-medium border border-[rgba(255,255,255,0.14)] hover:border-[#ef4444] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#fca5a5]"
                  >
                    Restart
                  </button>
                  <button
                    type="button"
                    onClick={() => setDockOpen((p) => !p)}
                    aria-expanded={dockOpen}
                    aria-controls={dockOpen ? "blackstar-asset-dock-panel" : undefined}
                    className="w-full min-h-11 py-2.5 bg-[rgba(255,255,255,0.05)] text-[rgba(243,240,232,0.88)] text-sm font-medium border border-[rgba(255,255,255,0.14)] hover:border-[#f59e0b] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6bd45]"
                  >
                    {dockOpen ? 'Hide Tuning & GLB Assets' : 'Open Tuning & GLB Assets'}
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* Game Over Modal */}
      {hud.phase === 'gameover' && (
        <div className="blackstar-overlay fixed inset-0 z-25 flex items-center justify-center bg-[rgba(14,20,27,0.68)] p-6">
          <div
            ref={endOfRunDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="blackstar-gameover-title"
            aria-describedby="blackstar-gameover-summary"
            tabIndex={-1}
            className="w-full max-w-sm max-h-[calc(100dvh-3rem)] overflow-y-auto overscroll-contain bg-[#121a22] border border-[rgba(255,255,255,0.16)] p-6 flex flex-col gap-5"
          >
            <div className="flex flex-col gap-1">
              <h2 id="blackstar-gameover-title" className="font-display text-4xl font-bold text-[#ef4444] leading-none">Down</h2>
              <div id="blackstar-gameover-summary" className="flex items-center gap-2 text-xs text-[rgba(243,240,232,0.72)] font-mono-num">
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
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.restartGame()}
                className="flex items-center justify-center gap-2 w-full min-h-11 py-3 bg-[#f59e0b] text-[#0e141b] font-display text-lg font-bold tracking-wider uppercase hover:bg-[#fbbf24] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6bd45]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart from Beginning</span>
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="w-full min-h-11 py-2.5 bg-[rgba(255,255,255,0.06)] text-[#f3f0e8] text-sm font-semibold border border-[rgba(255,255,255,0.16)] hover:border-[#f6bd45] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f6bd45]"
              >
                Save Progress &amp; Return to Title
              </button>
            </div>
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
    </main>
  );
}
