import { useEffect, useRef } from 'react';
import { Volume2, VolumeX, Pause, SlidersHorizontal, Star, Radio } from 'lucide-react';
import { HERO_DEFS, WEAPON_DEFS, type HeroId, type HudSnapshot } from '../game/types';

const WAYPOINT_RELATIVE_DIRECTIONS = [
  'ahead',
  'ahead-right',
  'right',
  'behind-right',
  'behind',
  'behind-left',
  'left',
  'ahead-left',
] as const;


function MinimapCanvas({ hud }: { hud: HudSnapshot }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    const cx = W / 2;
    const cy = H / 2;
    const scale = 0.62; // px per meter (~110m radius visible)

    ctx.clearRect(0, 0, W, H);
    // Deep matte slate radar backdrop
    ctx.fillStyle = 'rgba(11, 17, 24, 0.88)';
    ctx.fillRect(0, 0, W, H);

    const toPx = (wx: number, wz: number): [number, number] => [
      cx + (wx - hud.playerX) * scale,
      cy + (wz - hud.playerZ) * scale,
    ];

    // Atlantic ocean south of Jamestown seawall (z >= 118)
    const [, seaY] = toPx(0, 118);
    if (seaY < H) {
      ctx.fillStyle = 'rgba(22, 83, 112, 0.65)';
      ctx.fillRect(0, Math.max(0, seaY), W, H - Math.max(0, seaY));
    }

    // Makola Market central square
    const [mkL, mkT] = toPx(-27, -27);
    ctx.fillStyle = 'rgba(198, 174, 142, 0.22)';
    ctx.fillRect(mkL, mkT, 54 * scale, 54 * scale);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mkL, mkT, 54 * scale, 54 * scale);

    // Accra Inner (±38) & Outer (±96) ring roads
    ctx.strokeStyle = 'rgba(203, 213, 225, 0.34)';
    ctx.lineWidth = 5;
    for (const r of [38, 96]) {
      const [rl, rt] = toPx(-r, -r);
      ctx.strokeRect(rl, rt, r * 2 * scale, r * 2 * scale);
    }

    // North Ridge Helipad marker
    const [hx, hy] = toPx(0, -67);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(hx, hy, 5.5, 0, Math.PI * 2);
    ctx.stroke();

    // Radar blips
    for (const b of hud.radarBlips) {
      const [bx, by] = toPx(b.x, b.z);
      if (bx < 4 || bx > W - 4 || by < 4 || by > H - 4) continue;
      if (b.kind === 'enemy') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(bx, by, 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'boss') {
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(bx - 3.5, by - 3.5, 7, 7);
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 1;
        ctx.strokeRect(bx - 3.5, by - 3.5, 7, 7);
      } else if (b.kind === 'police') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(bx, by, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'heli') {
        ctx.fillStyle = '#f59e0b';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('H', bx, by);
      } else if (b.kind === 'vehicle') {
        ctx.fillStyle = 'rgba(243, 240, 232, 0.72)';
        ctx.fillRect(bx - 1.8, by - 1.8, 3.6, 3.6);
      } else if (b.kind === 'drive') {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(bx, by, 3.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'story') {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(bx, by, 5.2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(bx, by, 2.4, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'ally') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(bx, by, 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'war') {
        ctx.fillStyle='#ef4444';ctx.beginPath();ctx.moveTo(bx,by-4.5);ctx.lineTo(bx+4.5,by+3.5);ctx.lineTo(bx-4.5,by+3.5);ctx.closePath();ctx.fill();
      } else if (b.kind === 'garage') {
        ctx.fillStyle='#38bdf8';ctx.beginPath();ctx.arc(bx,by,4.2,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle='#e0f2fe';ctx.lineWidth=1;ctx.stroke();
      } else if (b.kind === 'race') {
        ctx.fillStyle = '#a78bfa'; ctx.beginPath(); ctx.arc(bx,by,4.2,0,Math.PI*2); ctx.fill();
        ctx.strokeStyle = '#ede9fe'; ctx.lineWidth = 1; ctx.stroke();
      } else if (b.kind === 'property') {
        ctx.fillStyle = '#4ade80';
        ctx.beginPath();
        ctx.moveTo(bx, by - 4.5); ctx.lineTo(bx + 4.5, by); ctx.lineTo(bx, by + 4.5); ctx.lineTo(bx - 4.5, by);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(8,18,26,0.9)'; ctx.lineWidth = 1; ctx.stroke();
      } else if (b.kind === 'landmark') {
        ctx.fillStyle = '#cbd5e1'; ctx.fillRect(bx - 2, by - 2, 4, 4);
      }
    }

    // Courier destinations are supplied through the waypoint contract but are
    // not included in radarBlips by the runtime. Render that live target here so
    // courier navigation remains visible without changing the shared runtime API.
    if (hud.courierJobActive && hud.campaignTargetX !== null && hud.campaignTargetZ !== null) {
      const [wx, wy] = toPx(hud.campaignTargetX, hud.campaignTargetZ);
      if (wx >= 4 && wx <= W - 4 && wy >= 4 && wy <= H - 4) {
        ctx.fillStyle = '#a78bfa';
        ctx.beginPath();
        ctx.moveTo(wx, wy - 5);
        ctx.lineTo(wx + 5, wy);
        ctx.lineTo(wx, wy + 5);
        ctx.lineTo(wx - 5, wy);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#f5f3ff';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Player heading arrow (always centered)
    ctx.save();
    ctx.translate(cx, cy);
    // In canvas, +Y is south (+Z in world), +X is east (+X in world); world fwd = (sin(yaw), cos(yaw))
    ctx.rotate(Math.atan2(Math.sin(hud.playerYaw), Math.cos(hud.playerYaw)) * -1 + Math.PI);
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.5, 5);
    ctx.lineTo(0, 2.5);
    ctx.lineTo(-4.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // Subtle North indicator
    ctx.fillStyle = 'rgba(243, 240, 232, 0.65)';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, 10);
  }, [
    hud.playerX,
    hud.playerZ,
    hud.playerYaw,
    hud.radarBlips,
    hud.courierJobActive,
    hud.campaignTargetX,
    hud.campaignTargetZ,
  ]);

  return (
    <canvas
      ref={ref}
      width={136}
      height={136}
      className="border border-[rgba(255,255,255,0.18)] block"
      role="img"
      aria-label="Radar map. Player position is centered and the arrow shows heading; nearby enemies, police, vehicles, allies and active objectives are marked around the player. North is at the top."
    />
  );
}

interface GameHudProps {
  hud: HudSnapshot;
  dockOpen: boolean;
  onToggleDock: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onSelectHero: (id: HeroId) => void;
  onActivateSpecial: () => void;
  onSkipStory: () => void;
  onCycleFightingStyle: () => void;
  onSelectWeapon: (index: number) => void;
  onToggleWeaponWheel: (open: boolean) => void;
}

export function GameHud({
  hud,
  dockOpen,
  onToggleDock,
  onToggleMute,
  onPause,
  onSelectHero,
  onActivateSpecial,
  onSkipStory,
  onCycleFightingStyle,
  onSelectWeapon,
  onToggleWeaponWheel,
}: GameHudProps) {
  const hpPct = Math.max(0, Math.min(100, (hud.health / hud.maxHealth) * 100));
  const stamPct = Math.max(0, Math.min(100, hud.stamina));
  const spread = 6 + hud.crosshairSpread;
  const weaponWheelRef = useRef<HTMLDivElement | null>(null);
  const weaponWheelTriggerRef = useRef<HTMLButtonElement | null>(null);
  const weaponWheelReturnFocusRef = useRef<HTMLElement | null>(null);
  const wasWeaponWheelOpenRef = useRef(false);
  const hasCampaignWaypoint =
    (hud.taxiJobActive || hud.courierJobActive || hud.streetRaceActive ||
      hud.missionStage === 'campaign_travel' ||
      hud.missionStage === 'campaign_checkpoint' ||
      hud.missionStage === 'campaign_recover') &&
    hud.campaignTargetX !== null &&
    hud.campaignTargetZ !== null;
  const waypointDx = hasCampaignWaypoint ? hud.campaignTargetX! - hud.playerX : 0;
  const waypointDz = hasCampaignWaypoint ? hud.campaignTargetZ! - hud.playerZ : 0;
  const waypointDistance = Math.round(Math.hypot(waypointDx, waypointDz));
  useEffect(() => {
    if (hud.weaponWheelOpen) {
      if (!wasWeaponWheelOpenRef.current) {
        const activeElement = document.activeElement;
        weaponWheelReturnFocusRef.current =
          activeElement instanceof HTMLElement && activeElement !== document.body ? activeElement : null;
        const selectedButton =
          weaponWheelRef.current?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]') ??
          weaponWheelRef.current?.querySelector<HTMLButtonElement>('button');
        selectedButton?.focus();
        wasWeaponWheelOpenRef.current = true;
      }
      return;
    }

    if (wasWeaponWheelOpenRef.current) {
      if (weaponWheelReturnFocusRef.current?.isConnected) {
        weaponWheelReturnFocusRef.current.focus();
      } else {
        weaponWheelTriggerRef.current?.focus();
      }
      weaponWheelReturnFocusRef.current = null;
      wasWeaponWheelOpenRef.current = false;
    }
  }, [hud.weaponWheelOpen]);

  const waypointBearing = Math.atan2(waypointDx, waypointDz) - hud.playerYaw;
  const normalizedWaypointBearing = (waypointBearing % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
  const waypointDirection =
    WAYPOINT_RELATIVE_DIRECTIONS[Math.round(normalizedWaypointBearing / (Math.PI / 4)) % 8] ?? 'ahead';

  return (
    <div className="blackstar-game-hud pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Subtle underwater diving tint when submerged in the Atlantic harbor */}
      {hud.isDiving && (
        <div
          className="fixed inset-0"
          style={{
            backgroundColor: 'rgba(10, 62, 92, 0.34)',
            boxShadow: 'inset 0 0 110px rgba(4, 28, 46, 0.72)',
          }}
        />
      )}
      {/* Screen-edge damage vignette */}
      {hud.damageFlash > 0.02 && (
        <div
          className="fixed inset-0"
          style={{
            opacity: hud.damageFlash,
            boxShadow: 'inset 0 0 130px rgba(220, 38, 38, 0.58)',
          }}
        />
      )}

      {/* Projected world-space enemy HP pips / windup alert ticks */}
      {hud.enemyIndicators.map((ind) => (
        <div
          key={ind.id}
          className="fixed -translate-x-1/2 -translate-y-full"
          style={{ left: `${ind.x}px`, top: `${ind.y}px` }}
        >
          {ind.alerting && (
            <div className="font-display text-xs font-bold tracking-wider text-center text-[#ff4d4d] leading-none mb-0.5">
              !
            </div>
          )}
          <div className="w-10 h-1 bg-[rgba(14,20,27,0.75)] overflow-hidden">
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${Math.round(ind.hpRatio * 100)}%`,
                backgroundColor: ind.alerting ? '#ff4646' : '#f59e0b',
              }}
            />
          </div>
        </div>
      ))}

      {hasCampaignWaypoint && (
        <div className="blackstar-hud-waypoint fixed top-5 left-1/2 -translate-x-1/2 flex items-center gap-3 px-4 py-2 bg-[rgba(14,20,27,0.82)] border border-[rgba(245,158,11,0.48)] shadow-lg">
          <span
            className="text-[#f6bd45] text-2xl leading-none transition-transform"
            style={{ transform: `rotate(${waypointBearing}rad)` }}
            role="img"
            aria-label={`Waypoint direction: ${waypointDirection} relative to your facing`}
          >
            ▲
          </span>
          <div className="flex flex-col">
            <span className="text-[9px] uppercase tracking-[0.2em] text-[rgba(243,240,232,0.56)]">
              {hud.taxiJobActive ? 'GPS · TAXI FARE' : hud.courierJobActive ? 'GPS · CARGO DELIVERY' : hud.streetRaceActive ? 'GPS · RACE CHECKPOINT' : hud.missionStage === 'campaign_checkpoint' ? 'GPS · CHECKPOINT' : hud.missionStage === 'campaign_recover' ? 'GPS · EVIDENCE' : 'GPS · NEXT STORY'}
            </span>
            <span className="text-xs font-bold text-[#f3f0e8]">{hud.campaignLocation}</span>
          </div>
          {hud.campaignTimerSeconds !== null && <span className="font-mono-num text-sm font-bold text-[#f6bd45]">{Math.floor(hud.campaignTimerSeconds / 60).toString().padStart(2, '0')}:{(hud.campaignTimerSeconds % 60).toString().padStart(2, '0')}</span>}
          <span className="font-mono-num text-sm font-bold text-[#f6bd45]">{waypointDistance.toLocaleString()} m</span>
        </div>
      )}

      {/* Top-left compact score & wave readout (unboxed typographic cluster) */}
      <div className="blackstar-hud-info fixed top-5 left-5 flex flex-col gap-1 px-3.5 py-2.5 bg-[rgba(14,20,27,0.72)] border border-[rgba(255,255,255,0.12)]">
        {hud.weaponsDrawn ? (
          <>
            <div className="flex items-baseline gap-3">
              <span className="font-display text-2xl font-bold leading-none tracking-tight text-[#f3f0e8] font-mono-num">
                {hud.score.toLocaleString()}
              </span>
              {hud.combo > 1 && (
                <span className="font-display text-sm font-bold text-[#f59e0b] font-mono-num">
                  {hud.combo}x
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs text-[rgba(243,240,232,0.72)] font-mono-num">
              <span>Wave {hud.wave}</span>
              <span aria-hidden="true">·</span>
              <span>
                {hud.enemiesAlive}/{hud.enemiesTotal} Black Crown
              </span>
              {hud.rollKills > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#f59e0b]">{hud.rollKills} Roll Kills</span>
                </>
              )}
            </div>
            <div
              role="progressbar"
              aria-label={`${hud.weaponName} weapon skill progress`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.max(0, Math.min(100, hud.weaponSkillProgress))}
              aria-valuetext={`${Math.round(hud.weaponSkillProgress)}% weapon skill progress`}
              className="h-0.5 w-28 bg-[rgba(255,255,255,0.12)] overflow-hidden"
            >
              <div className="h-full bg-[#38bdf8]" style={{ width: `${hud.weaponSkillProgress}%` }} />
            </div>
            <div className="flex items-center gap-3 text-[10px] text-[rgba(243,240,232,0.62)] font-mono-num">
              <span className="text-[#f6bd45]">GH₵ {hud.cash.toLocaleString()}</span>
              <span>RESPECT {hud.respect.toLocaleString()}</span>
              <span>CONTROL {hud.reclaimedTerritories.length}/{hud.territoryTotal}</span>
              <span>BUSINESSES {hud.ownedBusinessCount}/7</span>
              {hud.ownedBusinessCount > 0 && <span className="text-[#86efac]">INCOME GH₵ {hud.dailyBusinessIncome.toLocaleString()}/DAY</span>}
            </div>
            <div className="flex items-center gap-2 text-[9px] uppercase tracking-[0.16em] text-[rgba(243,240,232,0.7)]">
              <span className="font-bold text-[#f6bd45]">{hud.streetRank}</span>
              <span>+{hud.rankHealthBonus} HP</span>
              {hud.rankNextRespect !== null ? <span>{Math.max(0, hud.rankNextRespect - hud.respect)} respect to next rank</span> : <span>Top rank reached</span>}
            </div>
            <div
              role="progressbar"
              aria-label="Street rank respect progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.max(0, Math.min(100, hud.rankProgress))}
              aria-valuetext={`${Math.round(hud.rankProgress)}% progress to next rank`}
              className="h-1 w-40 max-w-full bg-[rgba(255,255,255,0.12)] overflow-hidden"
            >
              <div className="h-full bg-[#f6bd45] transition-[width] duration-300" style={{ width: `${hud.rankProgress}%` }} />
            </div>
          </>
        ) : (
          <div className="font-display text-2xl font-bold leading-none tracking-wide text-[#f3f0e8]">
            Mission {hud.campaignMissionNumber} · {hud.campaignMissionTitle}
          </div>
        )}
        <div role="status" aria-live="polite" aria-atomic="true" className="text-[11px] font-medium text-[#fbbf24] pt-0.5">
          {hud.missionObjective}
        </div>
        <div className="flex items-center gap-2 text-[10px] text-[rgba(243,240,232,0.62)] uppercase tracking-wider">
          <span>{hud.districtName}</span>
          <span aria-hidden="true">·</span>
          <span>{hud.clockTime} {hud.timeOfDay} [N]</span>
        </div>
      </div>

      {/* Top-right Wanted Stars & compact icon controls (pointer-events-auto) */}
      <div className="blackstar-hud-actions pointer-events-auto fixed top-5 right-5 flex items-center gap-2">
        <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {hud.wantedLevel > 0
            ? `Wanted level ${hud.wantedLevel} of 6. ${hud.wantedCooling ? 'Police search is cooling down.' : 'Police are actively pursuing you.'} ${hud.wantedLabel ? `${hud.wantedLabel}.` : ''}`
            : 'No active wanted level.'}
        </div>
        {hud.wantedLevel > 0 && (
          <div aria-hidden="true" className="pointer-events-none flex items-center gap-1.5 px-2.5 py-2 bg-[rgba(14,20,27,0.82)] border border-[rgba(239,68,68,0.45)] mr-1">
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <Star
                  key={n}
                  className="w-3.5 h-3.5"
                  fill={n <= hud.wantedLevel ? (hud.wantedCooling ? '#9ca3af' : '#f59e0b') : 'none'}
                  stroke={n <= hud.wantedLevel ? (hud.wantedCooling ? '#9ca3af' : '#ef4444') : 'rgba(243,240,232,0.28)'}
                  strokeWidth={2}
                />
              ))}
            </div>
            {hud.wantedLabel && (
              <span aria-hidden="true" className="text-[10px] font-semibold uppercase tracking-wide text-[#fca5a5] pl-1 border-l border-[rgba(255,255,255,0.14)]">
                {hud.wantedLabel}
              </span>
            )}
          </div>
        )}
        {hud.storySkipVisible && (
          <button
            type="button"
            onClick={onSkipStory}
            className="px-3 py-2 text-xs font-semibold bg-[rgba(245,158,11,0.18)] text-[#fbbf24] border border-[rgba(245,158,11,0.5)] hover:bg-[#f59e0b] hover:text-[#0e141b] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            title="Skip story intro and jump straight into the blackout ambush"
          >
            Skip Intro
          </button>
        )}
        <button
          type="button"
          onClick={onToggleDock}
          className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            dockOpen
              ? 'bg-[#f59e0b] text-[#0e141b] border-[#f59e0b]'
              : 'bg-[rgba(14,20,27,0.72)] text-[#f3f0e8] border-[rgba(255,255,255,0.14)] hover:bg-[rgba(26,35,45,0.9)]'
          }`}
          title="Open Physics Tuning & 3D Asset Slots"
          aria-expanded={dockOpen}
          aria-controls={dockOpen ? "blackstar-asset-dock-panel" : undefined}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Tune &amp; 3D</span>
        </button>
        <button
          type="button"
          onClick={onToggleMute}
          className="p-2 bg-[rgba(14,20,27,0.72)] text-[#f3f0e8] border border-[rgba(255,255,255,0.14)] hover:bg-[rgba(26,35,45,0.9)] transition-colors cursor-pointer"
          aria-label="Master audio mute"
          aria-pressed={hud.muted}
          title={hud.muted ? 'Unmute audio' : 'Mute audio'}
        >
          {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <button
          type="button"
          onClick={onPause}
          className="p-2 bg-[rgba(14,20,27,0.72)] text-[#f3f0e8] border border-[rgba(255,255,255,0.14)] hover:bg-[rgba(26,35,45,0.9)] transition-colors cursor-pointer"
          aria-label="Pause game"
          aria-keyshortcuts="Escape"
          title="Pause (Esc)"
        >
          <Pause className="w-4 h-4" />
        </button>
      </div>

      {/* Commander Raxen Boss Health Bar */}
      {hud.bossName && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 w-80 max-w-[52vw] px-3.5 py-2 bg-[rgba(14,20,27,0.82)] border border-[rgba(239,68,68,0.55)]">
          <div className="flex items-center justify-between text-[11px] font-semibold tracking-wider uppercase text-[#f3f0e8] mb-1">
            <span>{hud.bossName}</span>
            <span className="text-[#ef4444] font-mono-num">{Math.round(hud.bossHpRatio * 100)}%</span>
          </div>
          <div
            role="progressbar"
            aria-label={`${hud.bossName} health`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.max(0, Math.min(100, Math.round(hud.bossHpRatio * 100)))}
            aria-valuetext={`${Math.round(hud.bossHpRatio * 100)}% health remaining`}
            className="w-full h-2 bg-[rgba(255,255,255,0.12)] overflow-hidden"
          >
            <div
              className="h-full bg-[#ef4444] transition-[width] duration-100"
              style={{ width: `${Math.round(hud.bossHpRatio * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Wave banner flash */}
      {hud.waveBanner && (
        <div role="status" aria-live="polite" aria-atomic="true" className="fixed top-20 left-1/2 -translate-x-1/2 px-6 py-1.5 bg-[rgba(14,20,27,0.78)] border border-[rgba(245,158,11,0.5)]">
          <div className="font-display text-2xl font-bold tracking-wide text-[#f59e0b]">
            {hud.waveBanner}
          </div>
        </div>
      )}

      {/* Brief contextual status note (weapon switch, camera preset, action hint) */}
      {hud.statusNote && !hud.waveBanner && (
        <div role="status" aria-live="polite" aria-atomic="true" className="fixed top-20 left-1/2 -translate-x-1/2 px-4 py-1 bg-[rgba(14,20,27,0.76)] border border-[rgba(255,255,255,0.14)]">
          <div className="text-xs font-medium tracking-wide text-[#f3f0e8] capitalize">
            {hud.statusNote}
          </div>
        </div>
      )}

      {/* Center dynamic reticle crosshair (hidden while weapons are holstered in story intro) */}
      {hud.weaponsDrawn && (
      <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        {/* Center dot */}
        <div
          className="w-1 h-1 rounded-full"
          style={{
            backgroundColor: hud.isAiming ? '#f59e0b' : '#f3f0e8',
            boxShadow: '0 0 3px rgba(0,0,0,0.9)',
          }}
        />
        {/* 4 directional reticle ticks */}
        <div
          className="absolute left-1/2 -translate-x-1/2 w-[2px] h-2 bg-[#f3f0e8]"
          style={{ top: `${-spread - 8}px`, boxShadow: '0 0 2px rgba(0,0,0,0.85)' }}
        />
        <div
          className="absolute left-1/2 -translate-x-1/2 w-[2px] h-2 bg-[#f3f0e8]"
          style={{ top: `${spread + 4}px`, boxShadow: '0 0 2px rgba(0,0,0,0.85)' }}
        />
        <div
          className="absolute top-1/2 -translate-y-1/2 h-[2px] w-2 bg-[#f3f0e8]"
          style={{ left: `${-spread - 8}px`, boxShadow: '0 0 2px rgba(0,0,0,0.85)' }}
        />
        <div
          className="absolute top-1/2 -translate-y-1/2 h-[2px] w-2 bg-[#f3f0e8]"
          style={{ left: `${spread + 4}px`, boxShadow: '0 0 2px rgba(0,0,0,0.85)' }}
        />

        {/* Hitmarker X flash */}
        {hud.hitMarker > 0.04 && (
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
            style={{ opacity: hud.hitMarker }}
          >
            <g stroke={hud.hitMarkerKill ? '#ef4444' : '#f59e0b'} strokeWidth={hud.hitMarkerKill ? '2.6' : '2'} strokeLinecap="square">
              <line x1="4" y1="4" x2="10" y2="10" />
              <line x1="24" y1="4" x2="18" y2="10" />
              <line x1="4" y1="24" x2="10" y2="18" />
              <line x1="24" y1="24" x2="18" y2="18" />
            </g>
          </svg>
        )}

        {/* Reload progress micro-bar under reticle */}
        {hud.reloading && (
          <div
            role="progressbar"
            aria-label="Weapon reload progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.max(0, Math.min(100, Math.round(hud.reloadProgress * 100)))}
            aria-valuetext={`${Math.max(0, Math.min(100, Math.round(hud.reloadProgress * 100)))}% reloaded`}
            className="absolute left-1/2 -translate-x-1/2 top-7 w-14 h-1 bg-[rgba(14,20,27,0.75)]"
          >
            <div
              className="h-full bg-[#f59e0b]"
              style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
            />
          </div>
        )}
      </div>
      )}

      {/* Soft Lock-On Target Diamond */}
      {hud.lockTargetScreen && !hud.sniperScoped && (
        <div
          className="pointer-events-none fixed -translate-x-1/2 -translate-y-1/2 w-8 h-8 border-2 border-[#f59e0b] rotate-45"
          style={{ left: `${hud.lockTargetScreen.x}%`, top: `${hud.lockTargetScreen.y}%` }}
        />
      )}

      {/* Sniper Rifle Mil-Dot Scope Overlay */}
      {hud.sniperScoped && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div
            className="w-full h-full"
            style={{
              background:
                'radial-gradient(circle at center, transparent 26%, rgba(4, 8, 12, 0.94) 38%, rgba(2, 5, 8, 0.98) 100%)',
            }}
          />
          <div className="absolute w-[62vmin] h-[62vmin] rounded-full border-2 border-[rgba(245,158,11,0.55)]">
            <div className="absolute left-0 right-0 top-1/2 h-[1px] bg-[rgba(243,240,232,0.65)]" />
            <div className="absolute top-0 bottom-0 left-1/2 w-[1px] bg-[rgba(243,240,232,0.65)]" />
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-[#ef4444]" />
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-[10px] font-mono-num uppercase tracking-widest text-[#f59e0b]">
              SR-220 · 8X ZOOM
            </div>
          </div>
        </div>
      )}

      {/* GTA-Style 8-Slot Radial Weapon Wheel (Hold Q) */}
      {hud.weaponWheelOpen && (
        <div
          className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[rgba(6,10,15,0.58)]"
          onClick={() => onToggleWeaponWheel(false)}
        >
          <div
            id="blackstar-weapon-wheel"
            ref={weaponWheelRef}
            role="group"
            aria-label="Weapon selection wheel"
            aria-describedby="blackstar-weapon-wheel-instructions"
            className="blackstar-weapon-wheel relative rounded-full border border-[rgba(245,158,11,0.45)] bg-[rgba(11,17,24,0.88)]"
            style={{ width: 'min(360px, calc(100vw - 1.5rem))', height: 'min(360px, calc(100vw - 1.5rem))' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-28 h-28 rounded-full bg-[rgba(14,20,27,0.96)] border border-[rgba(255,255,255,0.16)] flex flex-col items-center justify-center text-center px-2">
              <div className="text-[9px] uppercase tracking-wider text-[#f59e0b] font-semibold">
                {hud.weaponCategory}
              </div>
              <div className="text-xs font-bold text-[#f3f0e8] leading-tight mt-0.5">
                {hud.weaponName}
              </div>
              <div className="text-[10px] font-mono-num text-[rgba(243,240,232,0.65)] mt-0.5">
                {hud.weaponId === 'bat' ? 'Melee' : `${hud.ammo} / ${hud.reserveAmmo}`}
              </div>
              <div className="text-[9px] text-[rgba(56,189,248,0.85)] mt-0.5">
                {hud.weaponSkillTier}
              </div>
            </div>

            {WEAPON_DEFS.map((w, i) => {
              const angle = (i / WEAPON_DEFS.length) * Math.PI * 2 - Math.PI / 2;
              const rx = 128;
              const cx = 180 + Math.cos(angle) * rx;
              const cy = 180 + Math.sin(angle) * rx;
              const active = i === hud.weaponIndex;
              const mag = hud.weaponSlotAmmo[i] ?? 0;
              const res = hud.weaponSlotReserve[i] ?? 0;
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onSelectWeapon(i)}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 w-[78px] py-1.5 px-1 border text-center cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#f59e0b] text-[#0e141b] border-[#fef3c7]'
                      : 'bg-[rgba(20,28,38,0.92)] text-[#f3f0e8] border-[rgba(255,255,255,0.18)] hover:border-[#f59e0b]'
                  }`}
                  style={{ left: `${(cx / 360) * 100}%`, top: `${(cy / 360) * 100}%` }}
                  aria-label={`Select ${w.name}, ${w.ballisticKind === 'melee' ? 'melee weapon' : `${mag} rounds loaded and ${res} in reserve`}`}
                  aria-pressed={active}
                >
                  <div className="text-[9px] font-mono-num opacity-70">[{i + 1}] {w.category.split(' ')[0]}</div>
                  <div className="text-[11px] font-bold leading-tight truncate">{w.shortName}</div>
                  <div className="text-[9px] font-mono-num opacity-85">
                    {w.ballisticKind === 'melee' ? 'INF' : `${mag}/${res}`}
                  </div>
                </button>
              );
            })}
          </div>
          <div id="blackstar-weapon-wheel-instructions" className="fixed bottom-12 left-1/2 -translate-x-1/2 px-3 py-1 bg-[rgba(11,17,24,0.88)] border border-[rgba(255,255,255,0.16)] text-[11px] text-[rgba(243,240,232,0.85)]">
            Slow-Mo Active · Select a slot or release [Q] to equip
          </div>
        </div>
      )}

      {/* Bottom-center Vehicle prompt, NPC talk prompt, Story prompt, Flash Drive prompt & Dialogues */}
      {(hud.vehiclePrompt || hud.npcTalkPrompt || hud.safehousePrompt || hud.propertyPrompt || hud.streetRacePrompt || hud.garagePrompt || hud.territoryWarPrompt || hud.activeNpcDialogue || hud.storyPrompt || hud.driveNearby || hud.dialogue) && (
        <div
          className="blackstar-hud-prompts fixed bottom-24 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 max-w-[min(560px,86vw)]"
          role="region"
          aria-label="Contextual game prompts"
          tabIndex={0}
          aria-live="polite"
          aria-atomic="false"
          aria-relevant="additions text"
        >
          {hud.vehiclePrompt && (
            <div className="px-4 py-1.5 bg-[rgba(14,20,27,0.9)] border border-[#f59e0b] text-xs font-semibold text-[#fbbf24]">
              {hud.vehiclePrompt}
            </div>
          )}
          {hud.npcTalkPrompt && (
            <div className="px-4 py-1.5 bg-[rgba(14,20,27,0.9)] border border-[#38bdf8] text-xs font-semibold text-[#7dd3fc]">
              {hud.npcTalkPrompt}
            </div>
          )}
          {hud.safehousePrompt && (
            <div className="px-4 py-1.5 bg-[rgba(14,20,27,0.92)] border border-[#f6bd45] text-xs font-semibold text-[#f6bd45]">
              {hud.safehousePrompt}
            </div>
          )}
          {hud.propertyPrompt && (
            <div className="px-4 py-1.5 bg-[rgba(14,20,27,0.94)] border border-[#4ade80] text-xs font-semibold text-[#86efac]">
              {hud.propertyPrompt}
            </div>
          )}
          {hud.streetRacePrompt && (
            <div className="px-4 py-1.5 bg-[rgba(14,20,27,0.94)] border border-[#a78bfa] text-xs font-semibold text-[#c4b5fd]">
              {hud.streetRacePrompt}
            </div>
          )}
          {hud.garagePrompt && (
            <div className="px-4 py-1.5 bg-[rgba(14,20,27,0.94)] border border-[#38bdf8] text-xs font-semibold text-[#7dd3fc]">
              {hud.garagePrompt}
            </div>
          )}
          {hud.territoryWarPrompt && (
            <div className="px-4 py-1.5 bg-[rgba(14,20,27,0.94)] border border-[#ef4444] text-xs font-semibold text-[#fca5a5]">
              {hud.territoryWarPrompt}
            </div>
          )}
          {hud.activeNpcDialogue && (
            <div className="px-5 py-2.5 bg-[rgba(10,14,20,0.9)] border border-[rgba(56,189,248,0.45)] text-center">
              <div
                className="text-[11px] font-bold uppercase tracking-wider mb-0.5"
                style={{ color: hud.activeNpcDialogue.color }}
              >
                {hud.activeNpcDialogue.speaker}
              </div>
              <div className="text-sm text-[#f3f0e8] leading-snug">
                &ldquo;{hud.activeNpcDialogue.text}&rdquo;
              </div>
              {hud.activeNpcDialogue.awaitingChoice && (
                <div className="mt-1.5 flex items-center justify-center gap-4 text-[11px] font-semibold">
                  <span className="text-[#4ade80]">[Y] Positive</span>
                  <span className="text-[#f87171]">[N] Negative</span>
                </div>
              )}
            </div>
          )}
          {hud.storyPrompt && (
            <div className="px-4 py-1.5 bg-[rgba(14,20,27,0.9)] border border-[#f59e0b] text-xs font-semibold text-[#fbbf24]">
              {hud.storyPrompt}
            </div>
          )}
          {hud.driveNearby && (
            <div className="px-4 py-1.5 bg-[rgba(14,20,27,0.88)] border border-[#f59e0b] text-xs font-semibold text-[#fbbf24]">
              Press Tab — Recover Encrypted Drive
            </div>
          )}
          {hud.dialogue && (
            <div className="px-5 py-2.5 bg-[rgba(10,14,20,0.86)] border border-[rgba(255,255,255,0.16)] text-center">
              <div
                className="text-[11px] font-bold uppercase tracking-wider mb-0.5"
                style={{ color: hud.dialogue.color }}
              >
                {hud.dialogue.speaker}
              </div>
              <div className="text-sm text-[#f3f0e8] leading-snug">
                &ldquo;{hud.dialogue.text}&rdquo;
              </div>
            </div>
          )}
        </div>
      )}

      {/* Bottom-left Hero Switcher, Health, Stamina, Special & movement readout */}
      <div className="pointer-events-auto fixed bottom-5 left-5 flex flex-col gap-2 w-60 px-3.5 py-3 bg-[rgba(14,20,27,0.76)] border border-[rgba(255,255,255,0.12)]">
        {/* Compact Squad Switcher */}
        <div className="grid grid-cols-4 gap-1 pb-1 border-b border-[rgba(255,255,255,0.1)]">
          {HERO_DEFS.map((h, i) => {
            const active = h.id === hud.heroId;
            return (
              <button
                key={h.id}
                type="button"
                onClick={() => onSelectHero(h.id)}
                className={`px-1.5 py-1 text-[10px] font-semibold border transition-colors cursor-pointer truncate ${
                  active
                    ? 'text-[#0e141b] border-transparent'
                    : 'bg-[rgba(255,255,255,0.05)] text-[rgba(243,240,232,0.72)] border-[rgba(255,255,255,0.12)] hover:text-[#f3f0e8]'
                }`}
                style={active ? { backgroundColor: h.accentHex } : undefined}
                title={`${h.name} (${h.role}) — Press F${i + 1}`}
                aria-label={`Select ${h.name}, ${h.role}`}
                aria-pressed={active}
                aria-keyshortcuts={`F${i + 1}`}
              >
                F{i + 1} {h.name.split(' ')[0]}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px] text-[rgba(243,240,232,0.78)] font-mono-num">
            <span>{hud.heroName}</span>
            <span>
              {hud.health}/{hud.maxHealth}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={`${hud.heroName} health`}
            aria-valuemin={0}
            aria-valuemax={Math.max(1, hud.maxHealth)}
            aria-valuenow={Math.max(0, Math.min(Math.max(1, hud.maxHealth), hud.health))}
            aria-valuetext={`${hud.health} of ${hud.maxHealth} health`}
            className="w-full h-2 bg-[rgba(255,255,255,0.14)] overflow-hidden"
          >
            <div
              className="h-full transition-[width] duration-100"
              style={{
                width: `${hpPct}%`,
                backgroundColor: hpPct < 30 ? '#ef4444' : '#f3f0e8',
              }}
            />
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-[11px] text-[rgba(243,240,232,0.78)] font-mono-num">
            <span className={hud.isSprinting || hud.isAiming ? 'text-[#f59e0b]' : ''}>
              {hud.isSprinting
                ? 'Sprinting'
                : hud.isCrouching
                  ? 'Crouching'
                  : hud.isWalking
                    ? 'Walking'
                    : hud.isAiming
                      ? 'Aiming'
                      : 'Stamina'}
            </span>
            <span>{hud.stamina}%</span>
          </div>
          <div
            role="progressbar"
            aria-label="Stamina"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={stamPct}
            aria-valuetext={`${Math.round(stamPct)}% stamina`}
            className="w-full h-1.5 bg-[rgba(255,255,255,0.14)] overflow-hidden"
          >
            <div
              className="h-full transition-[width] duration-75"
              style={{
                width: `${stamPct}%`,
                backgroundColor: '#f59e0b',
              }}
            />
          </div>
        </div>

        {/* Oxygen meter shown automatically when swimming/diving */}
        {(hud.isSwimming || hud.oxygen < 99) && (
          <div className="flex flex-col gap-1">
            <div className="flex justify-between text-[11px] text-[#7dd3fc] font-mono-num">
              <span>{hud.isDiving ? 'Diving O2' : 'Oxygen'}</span>
              <span>{hud.oxygen}%</span>
            </div>
            <div
              role="progressbar"
              aria-label={hud.isDiving ? 'Diving oxygen' : 'Oxygen'}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.max(0, Math.min(100, hud.oxygen))}
              aria-valuetext={`${Math.round(hud.oxygen)}% oxygen remaining`}
              className="w-full h-1.5 bg-[rgba(255,255,255,0.14)] overflow-hidden"
            >
              <div
                className="h-full transition-[width] duration-75"
                style={{
                  width: `${hud.oxygen}%`,
                  backgroundColor: hud.oxygen < 25 ? '#ef4444' : '#38bdf8',
                }}
              />
            </div>
          </div>
        )}

        {/* Phase 2 Fighting Style switcher (U) & Hero Special Ability trigger (B) */}
        <div className="grid grid-cols-2 gap-1">
          <button
            type="button"
            onClick={onCycleFightingStyle}
            className="flex items-center justify-between px-2 py-1 text-[10px] font-semibold bg-[rgba(255,255,255,0.08)] text-[#f3f0e8] border border-[rgba(255,255,255,0.18)] hover:border-[#f59e0b] transition-colors cursor-pointer truncate"
            title="Switch Fighting Style (U): Street / Boxing / Kung Fu"
            aria-label={`Switch fighting style. Current style: ${hud.fightingStyleName}`}
            aria-keyshortcuts="U"
          >
            <span>[U] {hud.fightingStyleName}</span>
          </button>
          <button
            type="button"
            onClick={onActivateSpecial}
            disabled={!hud.specialReady}
            className={`flex items-center justify-between px-2 py-1 text-[10px] font-semibold border transition-colors truncate ${
              hud.specialActive
                ? 'text-[#0e141b] border-transparent cursor-default'
                : hud.specialReady
                  ? 'bg-[rgba(255,255,255,0.08)] text-[#f3f0e8] border-[rgba(255,255,255,0.2)] hover:border-[#f59e0b] cursor-pointer'
                  : 'bg-[rgba(255,255,255,0.03)] text-[rgba(243,240,232,0.45)] border-[rgba(255,255,255,0.08)] cursor-not-allowed'
            }`}
            style={hud.specialActive ? { backgroundColor: hud.heroAccent } : undefined}
            aria-label={`Activate ${hud.heroSpecialName}. ${hud.specialActive ? 'Currently active' : hud.specialReady ? 'Ready' : `On cooldown, ${Math.ceil(hud.specialCooldownRatio * 100)}% remaining`}`}
            aria-pressed={hud.specialActive}
            aria-keyshortcuts="B"
          >
            <span>[B] Spec</span>
            <span>
              {hud.specialActive
                ? 'ON'
                : hud.specialReady
                  ? 'RDY'
                  : `${Math.ceil(hud.specialCooldownRatio * 100)}%`}
            </span>
          </button>
        </div>

        {/* Quiet unboxed movement & Phase 1 surface friction readout */}
        <div className="flex items-center gap-2 text-[10px] text-[rgba(243,240,232,0.58)] font-mono-num">
          <span>{hud.speed.toFixed(1)} m/s</span>
          <span aria-hidden="true">·</span>
          <span>
            {hud.activeMoveName
              ? hud.activeMoveName
              : hud.isDiving
                ? 'Diving'
                : hud.isSwimming
                  ? 'Swimming'
                  : hud.isBlocking
                    ? 'Blocking'
                    : hud.grounded
                      ? `${hud.surfaceLabel} ${hud.surfaceGrip}%`
                      : hud.coyoteActive
                        ? 'Coyote'
                        : 'Air'}
          </span>
        </div>
      </div>

      {/* Bottom-right Accra Minimap Radar + Vehicle Dashboard or Weapon/Ammo Counter */}
      <div className="blackstar-hud-radar fixed bottom-5 right-5 flex flex-col items-end gap-2">
        <MinimapCanvas hud={hud} />
        {hud.inVehicle ? (
          <div className="flex flex-col items-end gap-1.5 px-3.5 py-2.5 bg-[rgba(14,20,27,0.82)] border border-[rgba(245,158,11,0.45)] min-w-[240px]">
            <div className="w-full flex items-center justify-between text-[11px] text-[rgba(243,240,232,0.8)]">
              <span className="font-semibold text-[#f59e0b]">{hud.vehicleName}</span>
              <span className="flex items-center gap-1 text-[10px] text-[rgba(243,240,232,0.68)]">
                <Radio className="w-3 h-3" />
                {hud.radioStation} [R]
              </span>
            </div>
            <div className="w-full flex items-baseline justify-between font-mono-num">
              <div className="flex items-baseline gap-1">
                <span className="font-display text-3xl font-bold leading-none text-[#f3f0e8]">
                  {hud.vehicleSpeedKmh}
                </span>
                <span className="text-[11px] text-[rgba(243,240,232,0.58)]">km/h</span>
                {(hud.vehicleKind === 'heli' || hud.vehicleKind === 'plane') && (
                  <span className="text-[11px] text-[#38bdf8] ml-2">ALT {hud.vehicleAltitude}m</span>
                )}
              </div>
              <div
                role="progressbar"
                aria-label="Vehicle health"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={hud.vehicleMaxHp > 0 ? Math.max(0, Math.min(100, Math.round((hud.vehicleHp / hud.vehicleMaxHp) * 100))) : 0}
                aria-valuetext={`${hud.vehicleMaxHp > 0 ? Math.max(0, Math.min(100, Math.round((hud.vehicleHp / hud.vehicleMaxHp) * 100))) : 0}% vehicle health`}
                className="w-24 h-1.5 bg-[rgba(255,255,255,0.14)] overflow-hidden"
              >
                <div
                  className="h-full transition-[width] duration-100"
                  style={{
                    width: `${hud.vehicleMaxHp > 0 ? Math.round((hud.vehicleHp / hud.vehicleMaxHp) * 100) : 0}%`,
                    backgroundColor: hud.vehicleHp / Math.max(1, hud.vehicleMaxHp) < 0.35 ? '#ef4444' : '#f59e0b',
                  }}
                />
              </div>
            </div>
            {hud.vehicleKind !== 'heli' && hud.vehicleKind !== 'plane' && hud.vehicleKind !== 'bmx' && (
              <div className="w-full flex items-center gap-2 font-mono-num text-[10px] text-[#38bdf8]">
                <span>NOS</span>
                <div
                  role="progressbar"
                  aria-label="Vehicle nitro"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.max(0, Math.min(100, hud.vehicleNitro))}
                  aria-valuetext={`${Math.round(hud.vehicleNitro)}% nitro`}
                  className="flex-1 h-1 bg-[rgba(255,255,255,0.14)] overflow-hidden"
                >
                  <div className="h-full bg-[#38bdf8]" style={{ width: `${hud.vehicleNitro}%` }} />
                </div>
                <span>{hud.vehicleNitro}%</span>
              </div>
            )}
            {hud.vehiclePoppedTires > 0 && (
              <div className="w-full text-right text-[10px] font-semibold text-[#ef4444]">
                Popped Tires: {hud.vehiclePoppedTires}/4
              </div>
            )}
            <div className="text-[10px] text-[rgba(243,240,232,0.68)]">
              {hud.vehicleKind === 'heli'
                ? 'WASD Fly/Yaw · Q/E Strafe · Space Up · Shift Down · F Exit · R Radio'
                : hud.vehicleKind === 'plane'
                  ? `WASD Throttle/Roll · Space Climb · Shift Dive · G Gear (${hud.vehicleGearDown ? 'DN' : 'UP'}) · F Exit`
                  : hud.vehicleKind === 'bmx'
                    ? 'WASD Pedal · Shift Bunnyhop · Q/E Lean · Space Brake · F Exit'
                    : 'WASD Drive · Shift NOS · Space Drift · Q/E Wheelie · H Horn · F Exit'}
            </div>
          </div>
        ) : !hud.weaponsDrawn ? (
          <div className="flex flex-col items-end gap-1 px-3.5 py-2.5 bg-[rgba(14,20,27,0.72)] border border-[rgba(255,255,255,0.12)]">
            <div className="text-[11px] font-semibold text-[#fbbf24] uppercase tracking-wider">
              Weapons Holstered
            </div>
            <div className="text-[11px] text-[rgba(243,240,232,0.72)]">
              WASD Walk · J/K Melee · L Block · Z Dodge · U Style · Tab Story
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto flex flex-col items-end gap-1.5 px-3.5 py-2.5 bg-[rgba(14,20,27,0.72)] border border-[rgba(255,255,255,0.12)]">
            <div className="flex items-center gap-2 text-[11px] text-[rgba(243,240,232,0.78)] font-mono-num">
              <span className="font-semibold text-[#f59e0b]">{hud.weaponName}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[10px] text-[#38bdf8]">{hud.weaponSkillTier}</span>
              <span className="text-[9px] text-[rgba(243,240,232,0.45)]">{Math.round(hud.weaponSkillProgress)}% XP</span>
              <button
                ref={weaponWheelTriggerRef}
                type="button"
                onClick={() => onToggleWeaponWheel(!hud.weaponWheelOpen)}
                className="px-1.5 py-0.5 text-[9px] font-semibold bg-[rgba(255,255,255,0.08)] border border-[rgba(255,255,255,0.2)] hover:border-[#f59e0b] text-[#f3f0e8] cursor-pointer"
                title="Open 8-Slot Radial Weapon Wheel (Hold Q)"
                aria-label={hud.weaponWheelOpen ? 'Close weapon wheel' : 'Open weapon wheel'}
                aria-expanded={hud.weaponWheelOpen}
                aria-controls={hud.weaponWheelOpen ? "blackstar-weapon-wheel" : undefined}
                aria-keyshortcuts="Q"
              >
                [Q] Wheel
              </button>
            </div>
            <div className="flex items-baseline gap-1.5 font-mono-num">
              <span className={`font-display text-3xl font-bold leading-none ${hud.weaponId !== 'bat' && hud.ammo <= Math.max(1, Math.floor(hud.maxAmmo * 0.25)) ? 'text-[#f59e0b]' : 'text-[#f3f0e8]'}`}>
                {hud.weaponId === 'bat' ? '∞' : hud.ammo}
              </span>
              <span className="text-sm text-[rgba(243,240,232,0.5)]">
                {hud.weaponId === 'bat' ? 'Melee' : `/ ${hud.reserveAmmo}`}
              </span>
            </div>
            <div className="text-[11px] text-[rgba(243,240,232,0.68)]">
              {hud.reloading
                ? 'Reloading...'
                : 'Hold Q Wheel · 1–8 Swap · RMB Aim/Scope · R Reload · F Vehicle'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
