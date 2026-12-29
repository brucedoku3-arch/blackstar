export type FightingStyleId = 'street' | 'boxing' | 'kungfu';

export interface MeleeMoveDef {
  id: 'light1' | 'light2' | 'light3' | 'heavy';
  name: string;
  anim: 'melee1' | 'melee2' | 'melee3' | 'heavy';
  duration: number; // total seconds
  hitStart: number; // normalized 0..1 when hitbox opens
  hitEnd: number; // normalized 0..1 when hitbox closes
  damage: number;
  range: number; // meters in front of hero
  arcCos: number; // dot product threshold for horizontal cone
  staminaCost: number;
  knockback: number;
  lungeSpeed: number;
  hitStop: number; // impact freeze seconds
  ragdollKillForce: number;
  triggersHeavyKnockdown: boolean;
  sparkColor: number;
}

export interface FightingStyleDef {
  id: FightingStyleId;
  name: string;
  shortLabel: string;
  accentHex: string;
  speedMult: number;
  damageMult: number;
  moves: Record<'light1' | 'light2' | 'light3' | 'heavy', MeleeMoveDef>;
}

export const FIGHTING_STYLES: Record<FightingStyleId, FightingStyleDef> = {
  street: {
    id: 'street',
    name: 'Street Fighting',
    shortLabel: 'Street',
    accentHex: '#f59e0b',
    speedMult: 1.0,
    damageMult: 1.0,
    moves: {
      light1: {
        id: 'light1',
        name: 'Street Jab',
        anim: 'melee1',
        duration: 0.34,
        hitStart: 0.25,
        hitEnd: 0.58,
        damage: 1.0,
        range: 2.35,
        arcCos: 0.2,
        staminaCost: 7,
        knockback: 3.4,
        lungeSpeed: 3.8,
        hitStop: 0.032,
        ragdollKillForce: 8.5,
        triggersHeavyKnockdown: false,
        sparkColor: 0xfde68a,
      },
      light2: {
        id: 'light2',
        name: 'Cross Hook',
        anim: 'melee2',
        duration: 0.38,
        hitStart: 0.26,
        hitEnd: 0.6,
        damage: 1.35,
        range: 2.45,
        arcCos: 0.15,
        staminaCost: 9,
        knockback: 4.8,
        lungeSpeed: 4.5,
        hitStop: 0.042,
        ragdollKillForce: 10.5,
        triggersHeavyKnockdown: false,
        sparkColor: 0xfbbf24,
      },
      light3: {
        id: 'light3',
        name: 'Haymaker',
        anim: 'melee3',
        duration: 0.48,
        hitStart: 0.32,
        hitEnd: 0.66,
        damage: 2.1,
        range: 2.65,
        arcCos: 0.1,
        staminaCost: 14,
        knockback: 8.2,
        lungeSpeed: 5.4,
        hitStop: 0.068,
        ragdollKillForce: 14.5,
        triggersHeavyKnockdown: true,
        sparkColor: 0xf97316,
      },
      heavy: {
        id: 'heavy',
        name: 'Curb Stomp Kick',
        anim: 'heavy',
        duration: 0.56,
        hitStart: 0.34,
        hitEnd: 0.68,
        damage: 2.5,
        range: 2.75,
        arcCos: 0.15,
        staminaCost: 18,
        knockback: 10.5,
        lungeSpeed: 5.8,
        hitStop: 0.075,
        ragdollKillForce: 16.5,
        triggersHeavyKnockdown: true,
        sparkColor: 0xef4444,
      },
    },
  },
  boxing: {
    id: 'boxing',
    name: 'Boxing',
    shortLabel: 'Boxing',
    accentHex: '#38bdf8',
    speedMult: 1.24,
    damageMult: 1.08,
    moves: {
      light1: {
        id: 'light1',
        name: 'Snap Jab',
        anim: 'melee1',
        duration: 0.28,
        hitStart: 0.22,
        hitEnd: 0.55,
        damage: 1.05,
        range: 2.3,
        arcCos: 0.25,
        staminaCost: 5,
        knockback: 3.1,
        lungeSpeed: 4.2,
        hitStop: 0.028,
        ragdollKillForce: 8.0,
        triggersHeavyKnockdown: false,
        sparkColor: 0x7dd3fc,
      },
      light2: {
        id: 'light2',
        name: 'Left Hook',
        anim: 'melee2',
        duration: 0.31,
        hitStart: 0.24,
        hitEnd: 0.58,
        damage: 1.45,
        range: 2.35,
        arcCos: 0.2,
        staminaCost: 7,
        knockback: 4.5,
        lungeSpeed: 4.8,
        hitStop: 0.038,
        ragdollKillForce: 10.0,
        triggersHeavyKnockdown: false,
        sparkColor: 0x38bdf8,
      },
      light3: {
        id: 'light3',
        name: 'Rising Uppercut',
        anim: 'melee3',
        duration: 0.39,
        hitStart: 0.28,
        hitEnd: 0.64,
        damage: 2.3,
        range: 2.45,
        arcCos: 0.15,
        staminaCost: 11,
        knockback: 7.4,
        lungeSpeed: 5.1,
        hitStop: 0.065,
        ragdollKillForce: 15.0,
        triggersHeavyKnockdown: true,
        sparkColor: 0xe0f2fe,
      },
      heavy: {
        id: 'heavy',
        name: 'Body Blow Straight',
        anim: 'heavy',
        duration: 0.44,
        hitStart: 0.3,
        hitEnd: 0.65,
        damage: 2.6,
        range: 2.55,
        arcCos: 0.22,
        staminaCost: 15,
        knockback: 9.8,
        lungeSpeed: 6.0,
        hitStop: 0.072,
        ragdollKillForce: 16.0,
        triggersHeavyKnockdown: true,
        sparkColor: 0x0ea5e9,
      },
    },
  },
  kungfu: {
    id: 'kungfu',
    name: 'Kung Fu',
    shortLabel: 'Kung Fu',
    accentHex: '#ef4444',
    speedMult: 1.12,
    damageMult: 1.24,
    moves: {
      light1: {
        id: 'light1',
        name: 'Palm Strike',
        anim: 'melee1',
        duration: 0.31,
        hitStart: 0.24,
        hitEnd: 0.56,
        damage: 1.15,
        range: 2.5,
        arcCos: 0.15,
        staminaCost: 6,
        knockback: 4.0,
        lungeSpeed: 4.6,
        hitStop: 0.032,
        ragdollKillForce: 9.5,
        triggersHeavyKnockdown: false,
        sparkColor: 0xfca5a5,
      },
      light2: {
        id: 'light2',
        name: 'Roundhouse Kick',
        anim: 'melee2',
        duration: 0.36,
        hitStart: 0.26,
        hitEnd: 0.62,
        damage: 1.65,
        range: 2.8,
        arcCos: 0.05,
        staminaCost: 9,
        knockback: 6.5,
        lungeSpeed: 5.4,
        hitStop: 0.048,
        ragdollKillForce: 12.5,
        triggersHeavyKnockdown: false,
        sparkColor: 0xf87171,
      },
      light3: {
        id: 'light3',
        name: 'Spinning Back Kick',
        anim: 'melee3',
        duration: 0.44,
        hitStart: 0.3,
        hitEnd: 0.66,
        damage: 2.65,
        range: 2.95,
        arcCos: -0.1,
        staminaCost: 13,
        knockback: 10.2,
        lungeSpeed: 6.2,
        hitStop: 0.072,
        ragdollKillForce: 17.5,
        triggersHeavyKnockdown: true,
        sparkColor: 0xef4444,
      },
      heavy: {
        id: 'heavy',
        name: 'Cyclone Dragon Kick',
        anim: 'heavy',
        duration: 0.52,
        hitStart: 0.32,
        hitEnd: 0.68,
        damage: 3.1,
        range: 3.15,
        arcCos: -0.15,
        staminaCost: 17,
        knockback: 12.8,
        lungeSpeed: 6.8,
        hitStop: 0.082,
        ragdollKillForce: 19.5,
        triggersHeavyKnockdown: true,
        sparkColor: 0xfbbf24,
      },
    },
  },
};

export const FIGHTING_STYLE_ORDER: FightingStyleId[] = ['street', 'boxing', 'kungfu'];

export interface CombatRuntimeState {
  style: FightingStyleId;
  activeMove: MeleeMoveDef | null;
  moveTimer: number;
  comboStep: 0 | 1 | 2 | 3;
  comboResetTimer: number;
  bufferedAttack: 'light' | 'heavy' | null;
  hitIdsThisSwing: Set<number>;
  isBlocking: boolean;
  blockJustPressedAt: number;
  dodgeTimer: number;
  dodgeCooldown: number;
  dodgeDirX: number;
  dodgeDirZ: number;
  hitStopTimer: number;
  meleeHitCount: number;
  isSwimming: boolean;
  isDiving: boolean;
  oxygen: number; // 0..100
}

export function createCombatState(): CombatRuntimeState {
  return {
    style: 'street',
    activeMove: null,
    moveTimer: 0,
    comboStep: 0,
    comboResetTimer: 0,
    bufferedAttack: null,
    hitIdsThisSwing: new Set<number>(),
    isBlocking: false,
    blockJustPressedAt: -10,
    dodgeTimer: 0,
    dodgeCooldown: 0,
    dodgeDirX: 0,
    dodgeDirZ: 1,
    hitStopTimer: 0,
    meleeHitCount: 0,
    isSwimming: false,
    isDiving: false,
    oxygen: 100,
  };
}

export function cycleFightingStyle(cur: FightingStyleId): FightingStyleId {
  const idx = FIGHTING_STYLE_ORDER.indexOf(cur);
  return FIGHTING_STYLE_ORDER[(idx + 1) % FIGHTING_STYLE_ORDER.length];
}
