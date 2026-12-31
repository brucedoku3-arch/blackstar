import test from 'node:test';
import assert from 'node:assert/strict';
import { canResolveNpcDialogue, getNpcCrimeCallout, getNpcCrimeWantedHeat, getVehiclePedestrianImpactDamage, getVoiceFallbackDurationMs, NPCVoiceBank, VoiceDuckCoordinator } from './phase5NpcSystem';
import { GameAudio } from './audio';
import { getPedestrianThreatResponse, isPedestrianAimedAt } from './pedestrianBehavior';

test('pedestrian crime heat scales with victim role', () => {
  assert.equal(getNpcCrimeWantedHeat('civilian', 'gunfire'), 0.85);
  assert.equal(getNpcCrimeWantedHeat('vendor', 'gunfire'), 0.85);
  assert.equal(getNpcCrimeWantedHeat('gang', 'gunfire'), 0.45);
  assert.equal(getNpcCrimeWantedHeat('cop', 'gunfire'), 1.6);
});

test('vehicle and melee crimes have distinct escalation weights', () => {
  assert.equal(getNpcCrimeWantedHeat('civilian', 'melee'), 0.595);
  assert.equal(getNpcCrimeWantedHeat('civilian', 'vehicle'), 1.02);
  assert.ok(getNpcCrimeWantedHeat('cop', 'vehicle') > getNpcCrimeWantedHeat('civilian', 'vehicle'));
});

test('police scanner reports the correct pedestrian crime category', () => {
  assert.equal(getNpcCrimeCallout('gunfire'), 'shots');
  assert.equal(getNpcCrimeCallout('melee'), 'assault');
  assert.equal(getNpcCrimeCallout('vehicle'), 'hit_and_run');
});

test('vehicle pedestrian impact damage has a safe low-speed threshold', () => {
  assert.equal(getVehiclePedestrianImpactDamage(0), 0);
  assert.equal(getVehiclePedestrianImpactDamage(4.5), 0);
  assert.equal(getVehiclePedestrianImpactDamage(5), 11);
  assert.ok(Math.abs(getVehiclePedestrianImpactDamage(12) - 26.4) < 1e-9);
  assert.equal(getVehiclePedestrianImpactDamage(Number.NaN), 0);
  assert.equal(getVehiclePedestrianImpactDamage(Number.POSITIVE_INFINITY), 0);
});


import { canPlayPoliceCallout, getPoliceContactDamage } from './phase5NpcSystem';

test('police radio allows its first callout immediately, then enforces cooldown', () => {
  assert.equal(canPlayPoliceCallout(null, 0), true);
  assert.equal(canPlayPoliceCallout(null, 1200), true);
  assert.equal(canPlayPoliceCallout(1200, 1200), false);
  assert.equal(canPlayPoliceCallout(1200, 9699), false);
  assert.equal(canPlayPoliceCallout(1200, 9700), true);
});

test('police radio cooldown rejects invalid clocks and timestamps', () => {
  assert.equal(canPlayPoliceCallout(null, Number.NaN), false);
  assert.equal(canPlayPoliceCallout(100, Number.POSITIVE_INFINITY), false);
  assert.equal(canPlayPoliceCallout(Number.NaN, 200), false);
  assert.equal(canPlayPoliceCallout(200, 100), false);
  assert.equal(canPlayPoliceCallout(100, 200, -1), false);
});

test('police only strike at wanted tier two and above', () => {
  assert.equal(getPoliceContactDamage(0), 0);
  assert.equal(getPoliceContactDamage(1), 0);
  assert.equal(getPoliceContactDamage(1.9), 0);
  assert.equal(getPoliceContactDamage(2), 8);
  assert.equal(getPoliceContactDamage(3), 10);
  assert.equal(getPoliceContactDamage(4), 12);
  assert.equal(getPoliceContactDamage(6), 12);
});

test('invalid wanted levels never produce police contact damage', () => {
  assert.equal(getPoliceContactDamage(Number.NaN), 0);
  assert.equal(getPoliceContactDamage(Number.POSITIVE_INFINITY), 0);
  assert.equal(getPoliceContactDamage(-1), 0);
});


test('NPC dialogue choices require a living nearby speaker', () => {
  assert.equal(canResolveNpcDialogue('idleChat', 4), true);
  assert.equal(canResolveNpcDialogue('wander', 8.5), true);
  assert.equal(canResolveNpcDialogue('wander', 8.51), false);
  assert.equal(canResolveNpcDialogue('fleePanic', 2), false);
  assert.equal(canResolveNpcDialogue('cower', 1), false);
  assert.equal(canResolveNpcDialogue('falling', 1), false);
  assert.equal(canResolveNpcDialogue('defeated', 1), false);
  assert.equal(canResolveNpcDialogue('idleChat', Number.NaN), false);
  assert.equal(canResolveNpcDialogue('idleChat', 2, Number.POSITIVE_INFINITY), false);
});


test('voice shutdown stops synthetic cadence already in progress', () => {
  let stoppedSources = 0;
  const makeParam = () => ({
    value: 0,
    setValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
    linearRampToValueAtTime: () => undefined,
    setTargetAtTime: () => undefined,
  });
  const makeNode = () => ({
    connect: () => undefined,
    start: () => undefined,
    stop: (...args: unknown[]) => { if (args.length === 0) stoppedSources++; },
    frequency: makeParam(),
    gain: makeParam(),
    Q: { value: 0 },
    type: 'triangle',
    onended: null as (() => void) | null,
  });
  const fakeContext = {
    currentTime: 1,
    state: 'running',
    createOscillator: makeNode,
    createBiquadFilter: makeNode,
    createGain: makeNode,
  };
  const audio = new GameAudio();
  const internals = audio as unknown as {
    ctx: AudioContext | null;
    filterNode: BiquadFilterNode | null;
    sfxBus: GainNode | null;
    voiceCadenceSources: Set<OscillatorNode>;
  };
  internals.ctx = fakeContext as unknown as AudioContext;
  internals.filterNode = makeNode() as unknown as BiquadFilterNode;
  internals.sfxBus = null;
  audio.setVoiceDucking = () => undefined;

  audio.playVoiceCadence('Chale, move away from the gate.', 1, false);
  assert.equal(internals.voiceCadenceSources.size, 6);

  audio.stopVoiceAudio();

  assert.equal(stoppedSources, 6);
  assert.equal(internals.voiceCadenceSources.size, 0);
});


test('overlapping voice playback keeps audio ducked until the final utterance ends', () => {
  const coordinator = new VoiceDuckCoordinator();
  const changes: boolean[] = [];
  const onDuck = (active: boolean) => changes.push(active);
  const releaseFirst = coordinator.acquire(onDuck);
  const releaseSecond = coordinator.acquire(onDuck);

  releaseFirst();
  assert.deepEqual(changes, [true, true]);
  releaseSecond();
  assert.deepEqual(changes, [true, true, false]);
  releaseFirst();
  assert.deepEqual(changes, [true, true, false]);
});

test('voice shutdown releases each active duck callback exactly once', () => {
  const coordinator = new VoiceDuckCoordinator();
  const changes: boolean[] = [];
  const onDuck = (active: boolean) => changes.push(active);
  const releaseFirst = coordinator.acquire(onDuck);
  const releaseSecond = coordinator.acquire(onDuck);

  coordinator.clear();
  releaseFirst();
  releaseSecond();

  assert.deepEqual(changes, [true, true, false]);
});


test('overlapping browser speech is skipped without firing a duplicate fallback', () => {
  const originalWindow = globalThis.window;
  const duckChanges: boolean[] = [];
  let fallbackCalls = 0;
  const fakeSpeechSynthesis = {
    speaking: true,
    pending: false,
    paused: false,
    resume: () => undefined,
    speak: () => { throw new Error('busy speech must not enqueue'); },
    cancel: () => undefined,
  } as unknown as SpeechSynthesis;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { speechSynthesis: fakeSpeechSynthesis },
  });
  try {
    const bank = new NPCVoiceBank();
    bank.setAudioBridge(() => { fallbackCalls++; }, (active) => duckChanges.push(active));
    bank.speakText('A second line while the first is still playing.', 1, 1, true);
    assert.equal(fallbackCalls, 0);
    assert.deepEqual(duckChanges, [true, false]);
  } finally {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
  }
});

test('pending browser speech is skipped rather than queued behind a fallback guard', () => {
  const originalWindow = globalThis.window;
  let fallbackCalls = 0;
  const fakeSpeechSynthesis = {
    speaking: false,
    pending: true,
    paused: false,
    resume: () => undefined,
    speak: () => { throw new Error('pending speech must not enqueue'); },
    cancel: () => undefined,
  } as unknown as SpeechSynthesis;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { speechSynthesis: fakeSpeechSynthesis },
  });
  try {
    const bank = new NPCVoiceBank();
    bank.setAudioBridge(() => { fallbackCalls++; }, () => undefined);
    bank.speakText('A line while the browser queue is already pending.', 1, 1, true);
    assert.equal(fallbackCalls, 0);
  } finally {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
  }
});


test('paused active browser speech is resumed before a new line is skipped', () => {
  const originalWindow = globalThis.window;
  let resumeCalls = 0;
  let fallbackCalls = 0;
  const fakeSpeechSynthesis = {
    speaking: true,
    pending: false,
    paused: true,
    resume: () => { resumeCalls++; },
    speak: () => { throw new Error('busy speech must not enqueue'); },
    cancel: () => undefined,
  } as unknown as SpeechSynthesis;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { speechSynthesis: fakeSpeechSynthesis },
  });
  try {
    const bank = new NPCVoiceBank();
    bank.setAudioBridge(() => { fallbackCalls++; }, () => undefined);
    bank.speakText('The existing paused line should resume.', 1, 1, true);
    assert.equal(resumeCalls, 1);
    assert.equal(fallbackCalls, 0);
  } finally {
    Object.defineProperty(globalThis, 'window', { configurable: true, value: originalWindow });
  }
});


test('synthetic voice fallback duration matches the actual seven-word cadence timing', () => {
  assert.equal(getVoiceFallbackDurationMs('hello'), 900);
  assert.equal(getVoiceFallbackDurationMs('one two three four five six seven'), 1503);
  assert.equal(getVoiceFallbackDurationMs('supercalifragilistic supercalifragilistic supercalifragilistic supercalifragilistic supercalifragilistic supercalifragilistic supercalifragilistic'), 2031);
  assert.equal(getVoiceFallbackDurationMs('longword, longword, longword, longword, longword, longword, longword!'), 2361);
  assert.equal(getVoiceFallbackDurationMs(''), 900);
});

test('synthetic voice fallback duration follows the same seven-word cap as playback', () => {
  const seven = getVoiceFallbackDurationMs('one two three four five six seven');
  const many = getVoiceFallbackDurationMs('one two three four five six seven eight nine ten eleven twelve');
  assert.equal(many, seven);
});


test('explosion radio duck timer cannot undo the paused audio mix', () => {
  const originalWindow = globalThis.window;
  const pendingTimers = new Map<number, () => void>();
  let nextTimerId = 1;
  const cleared: number[] = [];
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      setTimeout: (callback: () => void) => {
        const id = nextTimerId++;
        pendingTimers.set(id, callback);
        return id;
      },
      clearTimeout: (id: number) => {
        cleared.push(id);
        pendingTimers.delete(id);
      },
    },
  });

  const makeParam = () => ({
    value: 0,
    setValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
    setTargetAtTime: () => undefined,
    cancelScheduledValues: () => undefined,
  });
  const makeNode = () => ({
    connect: () => undefined,
    start: () => undefined,
    stop: () => undefined,
    gain: makeParam(),
    frequency: makeParam(),
    type: 'sine',
    buffer: null as AudioBuffer | null,
  });
  const fakeContext = {
    currentTime: 1,
    state: 'running',
    createOscillator: makeNode,
    createGain: makeNode,
    createBufferSource: makeNode,
    createBiquadFilter: makeNode,
  };
  const duckChanges: boolean[] = [];
  const audio = new GameAudio();
  const internals = audio as unknown as {
    ctx: AudioContext | null;
    filterNode: BiquadFilterNode | null;
    sfxBus: GainNode | null;
    noiseBuffer: AudioBuffer | null;
    explosionDuckTimer: number | null;
    radio: { setDucked: (ctx: AudioContext | null, ducked: boolean) => void; setMuffled: (ctx: AudioContext | null, muffled: boolean) => void };
  };
  internals.ctx = fakeContext as unknown as AudioContext;
  internals.filterNode = makeNode() as unknown as BiquadFilterNode;
  internals.sfxBus = makeNode() as unknown as GainNode;
  internals.noiseBuffer = {} as AudioBuffer;
  internals.radio = {
    setDucked: (_ctx, ducked) => duckChanges.push(ducked),
    setMuffled: () => undefined,
  };

  try {
    audio.playExplosion(10);
    assert.deepEqual(duckChanges, [true]);
    assert.equal(pendingTimers.size, 1);

    const [timerAId, timerACallback] = [...pendingTimers.entries()][0];
    audio.setPaused(true);
    assert.deepEqual(cleared, [timerAId]);
    assert.deepEqual(duckChanges, [true, true]);

    // Simulate a second explosion after resume before timer A's already-queued
    // callback gets a chance to run.
    audio.setPaused(false);
    assert.deepEqual(duckChanges, [true, true, false]);
    audio.playExplosion(10);
    assert.deepEqual(duckChanges, [true, true, false, true]);
    const [timerBId] = [...pendingTimers.keys()];
    assert.notEqual(timerBId, timerAId);

    // Stale timer A must not un-duck or clear the newer timer B.
    timerACallback();
    assert.deepEqual(duckChanges, [true, true, false, true]);
    assert.equal(internals.explosionDuckTimer, timerBId);

    pendingTimers.get(timerBId)?.();
    assert.deepEqual(duckChanges, [true, true, false, true, false]);
    assert.equal(internals.explosionDuckTimer, null);
  } finally {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: originalWindow,
    });
  }
});


test('radio remains ducked until both voice and explosion duck reasons end', () => {
  const originalWindow = globalThis.window;
  const pendingTimers = new Map<number, () => void>();
  let nextTimerId = 1;
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      setTimeout: (callback: () => void) => {
        const id = nextTimerId++;
        pendingTimers.set(id, callback);
        return id;
      },
      clearTimeout: (id: number) => { pendingTimers.delete(id); },
    },
  });

  const makeParam = () => ({
    value: 0,
    setValueAtTime: () => undefined,
    exponentialRampToValueAtTime: () => undefined,
    setTargetAtTime: () => undefined,
    cancelScheduledValues: () => undefined,
  });
  const makeNode = () => ({
    connect: () => undefined,
    start: () => undefined,
    stop: () => undefined,
    gain: makeParam(),
    frequency: makeParam(),
    type: 'sine',
    buffer: null as AudioBuffer | null,
  });
  const fakeContext = {
    currentTime: 1,
    state: 'running',
    createOscillator: makeNode,
    createGain: makeNode,
    createBufferSource: makeNode,
    createBiquadFilter: makeNode,
  };
  const duckChanges: boolean[] = [];
  const audio = new GameAudio();
  const internals = audio as unknown as {
    ctx: AudioContext | null;
    filterNode: BiquadFilterNode | null;
    sfxBus: GainNode | null;
    noiseBuffer: AudioBuffer | null;
    radio: {
      setDucked: (ctx: AudioContext | null, ducked: boolean) => void;
      setMuffled: (ctx: AudioContext | null, muffled: boolean) => void;
    };
  };
  internals.ctx = fakeContext as unknown as AudioContext;
  internals.filterNode = makeNode() as unknown as BiquadFilterNode;
  internals.sfxBus = makeNode() as unknown as GainNode;
  internals.noiseBuffer = {} as AudioBuffer;
  internals.radio = {
    setDucked: (_ctx, ducked) => duckChanges.push(ducked),
    setMuffled: () => undefined,
  };

  try {
    // Voice starts first; an explosion ending must not restore normal radio gain.
    audio.setVoiceDucking(true);
    audio.playExplosion(10);
    const [firstTimerId, firstTimer] = [...pendingTimers.entries()][0];
    assert.deepEqual(duckChanges, [true, true]);
    pendingTimers.delete(firstTimerId);
    firstTimer();
    assert.deepEqual(duckChanges, [true, true, true]);
    audio.setVoiceDucking(false);
    assert.deepEqual(duckChanges, [true, true, true, false]);

    // Explosion starts first; ending voice must not clear the explosion duck.
    audio.playExplosion(10);
    audio.setVoiceDucking(true);
    audio.setVoiceDucking(false);
    assert.deepEqual(duckChanges.slice(-3), [true, true, true]);
    const lastTimer = [...pendingTimers.values()][0];
    lastTimer();
    assert.equal(duckChanges.at(-1), false);
  } finally {
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: originalWindow,
    });
  }
});


test('pedestrian threat reactions vary by role and threat', () => {
  assert.equal(getPedestrianThreatResponse('civilian', 'gunshot', 1).state, 'fleePanic');
  assert.equal(getPedestrianThreatResponse('civilian', 'aimedAt', 1).state, 'cower');
  assert.equal(getPedestrianThreatResponse('gang', 'gunshot', 1).state, 'fightBack');
  assert.equal(getPedestrianThreatResponse('gang', 'aimedAt', 1).state, 'fightBack');
  assert.equal(getPedestrianThreatResponse('cop', 'gunshot', 1).state, 'idleChat');
  assert.equal(getPedestrianThreatResponse('vendor', 'carjack', 1).state, 'fleePanic');
});

test('vendor threat response is stable for a pedestrian seed', () => {
  assert.deepEqual(
    getPedestrianThreatResponse('vendor', 'gunshot', 12.34),
    getPedestrianThreatResponse('vendor', 'gunshot', 12.34),
  );
  assert.ok(getPedestrianThreatResponse('vendor', 'gunshot', 12.34).duration >= 4.8);
});

test('aiming cone recognises only valid targets in front and within range', () => {
  const origin = { x: 0, y: 1, z: 0 };
  const forward = { x: 0, y: 0, z: 1 };
  assert.equal(isPedestrianAimedAt(origin, { x: 0, y: 1, z: 12 }, forward), true);
  assert.equal(isPedestrianAimedAt(origin, { x: 12, y: 1, z: 0 }, forward), false);
  assert.equal(isPedestrianAimedAt(origin, { x: 0, y: 1, z: 35 }, forward), false);
  assert.equal(isPedestrianAimedAt(origin, { x: 0, y: 1, z: 12 }, { x: 0, y: 0, z: 0 }), false);
  assert.equal(isPedestrianAimedAt(origin, { x: Number.NaN, y: 1, z: 12 }, forward), false);
});
