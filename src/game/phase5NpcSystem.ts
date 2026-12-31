import type * as THREE from 'three';
import type { SkeletonDriver } from './models';

export type NpcState = 'wander' | 'idleChat' | 'fleePanic' | 'fightBack' | 'cower' | 'falling' | 'defeated';
export type NpcRole = 'civilian' | 'vendor' | 'gang' | 'cop';

export interface PedestrianAgent {
  id: number;
  name: string;
  role: NpcRole;
  root: THREE.Group;
  driver: SkeletonDriver | null;
  path: Array<[number, number]>;
  wpIdx: number;
  speed: number;
  seed: number;
  state: NpcState;
  stateTimer: number;
  fleeDirX: number;
  fleeDirZ: number;
  barkCooldown: number;
  dialogueId: string;
  hp: number;
  /** Prevents repeated hits on one pedestrian from farming wanted heat. */
  crimeReported?: boolean;
  /** Cooldown for close-range retaliation by hostile street gang pedestrians. */
  attackCooldown?: number;
}

export interface DialogueChoiceTree {
  id: string;
  speaker: string;
  color: string;
  prompt: string;
  positiveReply: string;
  negativeReply: string;
  positiveReward?: 'stamina' | 'health' | 'intel';
  negativeEffect?: 'wanted' | 'scare';
}

export const DIALOGUE_TREES: Record<string, DialogueChoiceTree> = {
  makola_vendor: {
    id: 'makola_vendor',
    speaker: 'Makola Trader',
    color: '#fbbf24',
    prompt: 'Chale, Black Crown shut down the whole market grid. You got their flash drive yet?',
    positiveReply: 'Bless you! Stay sharp near the south gate—I heard choppers above North Ridge.',
    negativeReply: 'Eh, watch your tone! Go ask the guards yourself then.',
    positiveReward: 'health',
  },
  jamestown_local: {
    id: 'jamestown_local',
    speaker: 'Jamestown Fisher',
    color: '#38bdf8',
    prompt: 'Big tide coming off the Atlantic. Need a tip about the harbor?',
    positiveReply: 'Someone left a light plane fueled up on Jamestown Coastal Blvd. Keys still inside.',
    negativeReply: 'Fine by me. Just do not sink your taxi into my nets!',
    positiveReward: 'stamina',
  },
  police_officer: {
    id: 'police_officer',
    speaker: 'Patrol Officer',
    color: '#93c5fd',
    prompt: 'Evening, boss. Keep the road clear and report anything suspicious around the market.',
    positiveReply: 'Good looking out. We have a patrol near the south junction if you need assistance.',
    negativeReply: 'Alright. Stay safe and do not cause trouble out here.',
    positiveReward: 'intel',
  },
  ringroad_commuter: {
    id: 'ringroad_commuter',
    speaker: 'Accra Commuter',
    color: '#e2e8f0',
    prompt: 'Traffic is wild today. Did you hear those explosions down by Independence Ave?',
    positiveReply: 'Good looking out, boss. Keep the streets safe out there.',
    negativeReply: 'Hey! Mind yourself—I am calling the patrol if you start trouble!',
    positiveReward: 'intel',
    negativeEffect: 'wanted',
  },
  gang_scout: {
    id: 'gang_scout',
    speaker: 'Street Lookout',
    color: '#f97316',
    prompt: 'You got nerve walking this block during dumsor. Friend or foe?',
    positiveReply: 'Respect. There is extra RPG and Sniper gear stashed around the inner corners.',
    negativeReply: 'Wrong answer! Everybody run!',
    positiveReward: 'intel',
    negativeEffect: 'scare',
  },
  kumasi_market: {
    id: 'kumasi_market',
    speaker: 'Kejetia Trader',
    color: '#fbbf24',
    prompt: 'Black Crown men have been buying shop leases through a contractor. They keep asking about an old account book.',
    positiveReply: 'The ledger runner uses the ring road after sunset. Watch for a plain delivery van.',
    negativeReply: 'I have said enough. Do not bring trouble to my stall.',
    positiveReward: 'intel',
  },
  koforidua_local: {
    id: 'koforidua_local',
    speaker: 'Eastern Region Driver',
    color: '#86efac',
    prompt: 'Some strangers hired cars here to move documents out of Accra. They never use the main station.',
    positiveReply: 'They use the depot road and meet a man carrying a blue folder. That is your lead.',
    negativeReply: 'I only drive passengers. Leave me out of this business.',
    positiveReward: 'intel',
  },
  cape_coast_fisher: {
    id: 'cape_coast_fisher',
    speaker: 'Cape Coast Fisher',
    color: '#38bdf8',
    prompt: 'Lartey’s people pass the coast at night. They say it is freight, but nobody lets us see the manifests.',
    positiveReply: 'The old registry office has copies. Ask for the pages stamped before the last blackout.',
    negativeReply: 'I have a family here. I cannot be seen talking to you.',
    positiveReward: 'stamina',
  },
  tamale_trader: {
    id: 'tamale_trader',
    speaker: 'Tamale Trader',
    color: '#fbbf24',
    prompt: 'A courier came through with papers from the south. The men following him were not ordinary security.',
    positiveReply: 'He went north of the market and left a note at the transport yard. Go before they return.',
    negativeReply: 'I am not risking my shop for a stranger.',
    positiveReward: 'intel',
  },
  tema_dockworker: {
    id: 'tema_dockworker',
    speaker: 'Tema Dockworker',
    color: '#38bdf8',
    prompt: 'Private security has been checking freight papers like they own the port. Their badge does not match the port authority.',
    positiveReply: 'Look for a grey delivery truck. Its driver carries the checkpoint payment book.',
    negativeReply: 'I need this job. Please do not ask me again.',
    positiveReward: 'health',
  },
  takoradi_portworker: {
    id: 'takoradi_portworker',
    speaker: 'Takoradi Port Worker',
    color: '#67e8f9',
    prompt: 'The harbour has been busy after dark. Lartey’s people keep moving sealed containers without the usual paperwork.',
    positiveReply: 'The old fish market has a clerk who copied the container numbers. He is waiting near the western loading road.',
    negativeReply: 'I have worked this harbour all my life. I will not risk it for strangers.',
    positiveReward: 'intel',
  },
};

export interface WantedTierSpec {
  stars: number;
  label: string;
  maxChasers: number;
  spawnInterval: number;
  chaseSpeed: number;
  vehicleKind: 'police' | 'suv';
}

export const WANTED_TIERS: WantedTierSpec[] = [
  { stars: 1, label: 'Local Patrol', maxChasers: 1, spawnInterval: 6.0, chaseSpeed: 15, vehicleKind: 'police' },
  { stars: 2, label: 'Active Pursuit', maxChasers: 2, spawnInterval: 5.0, chaseSpeed: 18, vehicleKind: 'police' },
  { stars: 3, label: 'Tactical Response', maxChasers: 3, spawnInterval: 4.2, chaseSpeed: 21, vehicleKind: 'police' },
  { stars: 4, label: 'Black Crown SUVs', maxChasers: 4, spawnInterval: 3.6, chaseSpeed: 23.5, vehicleKind: 'suv' },
  { stars: 5, label: 'City Lockdown', maxChasers: 5, spawnInterval: 3.0, chaseSpeed: 26, vehicleKind: 'suv' },
  { stars: 6, label: 'Full Crackdown', maxChasers: 6, spawnInterval: 2.4, chaseSpeed: 28.5, vehicleKind: 'police' },
];

export type VoiceBarkKind =
  | 'greet'
  | 'bump'
  | 'panic'
  | 'carjack'
  | 'policeDispatch'
  | 'megaphoneWarning'
  | 'protagonistCarjack'
  | 'protagonistTaunt'
  | 'protagonistHurt'
  | 'positive'
  | 'negative';

const BARK_LINES: Record<VoiceBarkKind, string[]> = {
  greet: ['Hey chale!', 'Easy boss.', 'Safe travels!', 'Stay cool out there.'],
  bump: ['Hey! Watch where you are walking!', 'Excuse you!', 'Slow down, man!'],
  panic: ['Run! Shots fired!', 'Get down!', 'Ah! Call the police!', 'Move! Move! Move!'],
  carjack: ['Hey! That is my ride!', 'Stop! Thief!', 'Get out of my taxi!'],
  policeDispatch: [
    'All units, suspect fleeing near Makola.',
    'Dispatch to patrol, intercept the vehicle.',
    'Code three pursuit authorized.',
  ],
  megaphoneWarning: [
    'Police! Pull over the vehicle immediately!',
    'Drop your weapon and get on the ground!',
    'Step out of the vehicle with hands visible!',
  ],
  protagonistCarjack: [
    'Sorry friend, I need this ride!',
    'Out the car, keep it moving!',
    'Emergency borrow—nothing personal.',
  ],
  protagonistTaunt: [
    'Wrong block tonight!',
    'Stay down!',
    'Black Crown ends right here.',
  ],
  protagonistHurt: [
    'Ah! Watch it!',
    'Ugh, taking fire!',
    'That grazed me!',
  ],
  positive: ['Appreciate you, boss!', 'Good looks!', 'Much respect.'],
  negative: ['Watch it!', 'Forget you then!', 'Keep moving!'],
};

export type ScannerCrimeKind = 'shots' | 'assault' | 'hit_and_run' | 'carjack' | 'explosion' | 'pursuit';

const SCANNER_INTROS = [
  'Attention all units.',
  'Dispatch to patrol, code three.',
  'All available cars respond.',
];

const SCANNER_CRIMES: Record<ScannerCrimeKind, string[]> = {
  shots: ['We have a 10-31, shots fired.', 'Armed suspect firing on civilians.'],
  assault: ['Reported assault in progress. Units respond to the scene.', 'Witnesses report a violent street attack.'],
  hit_and_run: ['Pedestrian struck by a fleeing vehicle.', 'Hit-and-run reported. Check the surrounding roads.'],
  carjack: ['Reported grand theft auto in progress.', 'Vehicle hijacking reported.'],
  explosion: ['Multiple explosions reported.', 'Heavy blast detected.'],
  pursuit: ['Suspect evading arrest at high speed.', 'High-speed pursuit authorized.'],
};

export type VoiceFallbackFn = (text: string, pitch: number, isRadio: boolean) => void;
export type VoiceDuckFn = (active: boolean) => void;

// A title transition or engine shutdown must invalidate every outstanding speech
// callback before speechSynthesis.cancel() can dispatch its cancellation errors.
let voicePlaybackGeneration = 0;
const voicePlaybackTimers = new Set<number>();

export class VoiceDuckCoordinator {
  private readonly active = new Map<VoiceDuckFn, number>();

  public acquire(onDuck: VoiceDuckFn | null): () => void {
    if (!onDuck) return () => undefined;
    this.active.set(onDuck, (this.active.get(onDuck) ?? 0) + 1);
    onDuck(true);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      const count = this.active.get(onDuck);
      if (count === undefined) return;
      if (count <= 1) {
        this.active.delete(onDuck);
        onDuck(false);
      } else {
        this.active.set(onDuck, count - 1);
      }
    };
  }

  public clear(): void {
    for (const onDuck of this.active.keys()) onDuck(false);
    this.active.clear();
  }
}

const voiceDuckCoordinator = new VoiceDuckCoordinator();

function scheduleVoiceTimeout(generation: number, callback: () => void, delayMs: number): number {
  const timer = window.setTimeout(() => {
    voicePlaybackTimers.delete(timer);
    if (generation === voicePlaybackGeneration) callback();
  }, delayMs);
  voicePlaybackTimers.add(timer);
  return timer;
}

function clearVoiceTimeout(timer: number): void {
  window.clearTimeout(timer);
  voicePlaybackTimers.delete(timer);
}

function cancelVoicePlayback(): void {
  voicePlaybackGeneration++;
  for (const timer of voicePlaybackTimers) window.clearTimeout(timer);
  voicePlaybackTimers.clear();
  voiceDuckCoordinator.clear();
  try {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore browser speech shutdown errors
  }
}

function pickEnglishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices?.() ?? [];
  if (voices.length === 0) return null;
  return (
    voices.find((v) => v.lang.toLowerCase().startsWith('en-gh')) ??
    voices.find((v) => v.lang.toLowerCase().startsWith('en-gb')) ??
    voices.find((v) => v.lang.toLowerCase().startsWith('en-us')) ??
    voices.find((v) => v.lang.toLowerCase().startsWith('en')) ??
    voices[0]
  );
}

/** Estimate the synthetic voice cadence duration using the same seven-word cap as GameAudio. */
export function getVoiceFallbackDurationMs(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).slice(0, 7);
  const estimatedMs = words.reduce((total, word, index) => {
    // Keep this in sync with GameAudio.playVoiceCadence: 85ms base,
    // 24ms per character (capped at seven), and punctuation-sensitive gaps.
    const durationMs = 85 + Math.min(7, word.length) * 24;
    const gapMs = index < words.length - 1
      ? (/[.,!?]$/.test(word) ? 95 : 40)
      : 0;
    return total + durationMs + gapMs;
  }, 20);
  return Math.max(900, Math.ceil(estimatedMs));
}

function speakWithFallback(
  text: string,
  pitch: number,
  rate: number,
  isRadio: boolean,
  fallback: VoiceFallbackFn | null,
  onDuck: VoiceDuckFn | null
): void {
  const generation = voicePlaybackGeneration;
  const releaseDuck = voiceDuckCoordinator.acquire(onDuck);
  let duckCleared = false;
  const clearDuck = () => {
    if (duckCleared || generation !== voicePlaybackGeneration) return;
    duckCleared = true;
    releaseDuck();
  };

  let fallbackFired = false;
  const fireFallback = () => {
    if (fallbackFired || generation !== voicePlaybackGeneration) return;
    fallbackFired = true;
    fallback?.(text, pitch, isRadio);
    const estMs = getVoiceFallbackDurationMs(text);
    scheduleVoiceTimeout(generation, clearDuck, estMs);
  };

  try {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      fireFallback();
      return;
    }
    const synth = window.speechSynthesis;
    if (synth.paused) synth.resume();
    // Never enqueue another utterance behind active/pending speech: the start
    // event can be delayed beyond the fallback guard, causing duplicate audio.
    // The dialogue text remains visible even when overlapping voice is skipped.
    if (synth.speaking || synth.pending) {
      clearDuck();
      return;
    }
    // An empty initial voice list is not proof that the browser cannot speak.
    const utter = new SpeechSynthesisUtterance(text);
    const chosen = pickEnglishVoice();
    if (chosen) utter.voice = chosen;
    utter.lang = chosen?.lang ?? 'en-US';
    utter.volume = 1.0;
    utter.pitch = Math.max(0.5, Math.min(1.8, pitch));
    utter.rate = Math.max(0.75, Math.min(1.45, rate));

    let started = false;
    const guardTimer = scheduleVoiceTimeout(generation, () => {
      if (!started) fireFallback();
    }, 1800);

    utter.onstart = () => {
      if (generation !== voicePlaybackGeneration) return;
      started = true;
      clearVoiceTimeout(guardTimer);
    };
    utter.onend = () => {
      if (generation !== voicePlaybackGeneration) return;
      clearVoiceTimeout(guardTimer);
      clearDuck();
    };
    utter.onerror = () => {
      if (generation !== voicePlaybackGeneration) return;
      clearVoiceTimeout(guardTimer);
      fireFallback();
    };

    synth.speak(utter);
  } catch {
    fireFallback();
  }
}

export class NPCVoiceBank {
  private lastSpeakAt = 0;
  private fallback: VoiceFallbackFn | null = null;
  private onDuck: VoiceDuckFn | null = null;

  public setAudioBridge(fallback: VoiceFallbackFn, onDuck: VoiceDuckFn): void {
    this.fallback = fallback;
    this.onDuck = onDuck;
  }

  public speakText(text: string, pitch = 1.0, rate = 1.05, force = false): string {
    const now = performance.now();
    if (!force && now - this.lastSpeakAt < 1800) return text;
    this.lastSpeakAt = now;
    speakWithFallback(text, pitch, rate, false, this.fallback, this.onDuck);
    return text;
  }

  public speak(kind: VoiceBarkKind, pitch = 1.0, rate = 1.06, force = false): string {
    const lines = BARK_LINES[kind];
    const text = lines[Math.floor(Math.random() * lines.length)];
    return this.speakText(text, pitch, rate, force);
  }

  public stop(): void {
    cancelVoicePlayback();
  }
}

/**
 * Web equivalent of PoliceScannerStitcher.cs:
 * Stitches [Intro] + [Crime] + [Vehicle/Suspect] + [District] over police radio static.
 */
/** The first dispatch is always allowed; subsequent callouts observe the cooldown. */
export function canPlayPoliceCallout(lastCalloutAt: number | null, now: number, cooldownMs = 8500): boolean {
  if (!Number.isFinite(now) || !Number.isFinite(cooldownMs) || cooldownMs < 0) return false;
  if (lastCalloutAt === null) return true;
  return Number.isFinite(lastCalloutAt) && now >= lastCalloutAt && now - lastCalloutAt >= cooldownMs;
}

export class PoliceScannerStitcher {
  private lastCalloutAt: number | null = null;
  private readonly cooldownMs = 8500;
  private fallback: VoiceFallbackFn | null = null;
  private onDuck: VoiceDuckFn | null = null;

  public setAudioBridge(fallback: VoiceFallbackFn, onDuck: VoiceDuckFn): void {
    this.fallback = fallback;
    this.onDuck = onDuck;
  }

  public enqueueCrimeCallout(
    crime: ScannerCrimeKind,
    vehicleLabel: string | null,
    district: string,
    onStaticBed: (durationSec: number) => void
  ): string | null {
    const now = performance.now();
    if (!canPlayPoliceCallout(this.lastCalloutAt, now, this.cooldownMs)) return null;
    this.lastCalloutAt = now;

    const intro = SCANNER_INTROS[Math.floor(Math.random() * SCANNER_INTROS.length)];
    const crimePool = SCANNER_CRIMES[crime];
    const crimeLine = crimePool[Math.floor(Math.random() * crimePool.length)];
    const vehLine = vehicleLabel
      ? `Suspect in a ${vehicleLabel.toLowerCase()}.`
      : 'Suspect on foot, armed and dangerous.';
    const distLine = `Near ${district}.`;

    const fullCallout = `${intro} ${crimeLine} ${vehLine} ${distLine}`;
    onStaticBed(4.4);
    speakWithFallback(fullCallout, 0.84, 1.14, true, this.fallback, this.onDuck);

    return fullCallout;
  }
}


export type NpcCrimeCause = 'gunfire' | 'melee' | 'vehicle';

/** Wanted heat for a pedestrian crime, scaled by victim role and cause. */
export function getNpcCrimeWantedHeat(role: NpcRole, cause: NpcCrimeCause): number {
  const roleHeat = role === 'cop' ? 1.6 : role === 'gang' ? 0.45 : 0.85;
  const causeMultiplier = cause === 'vehicle' ? 1.2 : cause === 'melee' ? 0.7 : 1;
  return Number((roleHeat * causeMultiplier).toFixed(3));
}

export function getNpcCrimeCallout(cause: NpcCrimeCause): ScannerCrimeKind {
  if (cause === 'vehicle') return 'hit_and_run';
  if (cause === 'melee') return 'assault';
  return 'shots';
}


/** Vehicle-to-pedestrian impact damage begins above a low-speed contact threshold. */
export function getVehiclePedestrianImpactDamage(speed: number): number {
  if (!Number.isFinite(speed) || speed <= 4.5) return 0;
  return speed * 2.2;
}


/** Close-range officer pressure scales with wanted heat and stays non-lethal at low tiers. */
export function getPoliceContactDamage(wantedLevel: number): number {
  if (!Number.isFinite(wantedLevel) || wantedLevel < 2) return 0;
  return Math.min(12, 4 + Math.floor(wantedLevel) * 2);
}


/** A dialogue choice is only valid while its speaker is alive and close enough. */
export function canResolveNpcDialogue(
  state: NpcState,
  distance: number,
  maxDistance = 8.5,
): boolean {
  return (state === 'idleChat' || state === 'wander') &&
    Number.isFinite(distance) && Number.isFinite(maxDistance) &&
    maxDistance >= 0 && distance <= maxDistance;
}
