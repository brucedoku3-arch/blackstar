import * as THREE from 'three';
import type { ProceduralTextures } from './textures';
import type { GlbAssetRegistry } from './glbRegistry';
import type { MarketStallDef, MarketUmbrellaDef } from './levelData';
import type { HeroAnimState, HeroDef, HeroId, JumpPadDef, PlatformDef, PropDef } from './types';

function makeMat(
  color: number,
  roughness = 0.78,
  metalness = 0.06,
  extras?: Partial<THREE.MeshStandardMaterialParameters>
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    // Use smooth PBR normals by default; flat shading made rounded character parts look toy-like.
    flatShading: false,
    ...extras,
  });
}

function makeRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const hw = w * 0.5;
  const hh = h * 0.5;
  const cr = Math.min(r, hw * 0.45, hh * 0.45);
  s.moveTo(-hw + cr, -hh);
  s.lineTo(hw - cr, -hh);
  s.quadraticCurveTo(hw, -hh, hw, -hh + cr);
  s.lineTo(hw, hh - cr);
  s.quadraticCurveTo(hw, hh, hw - cr, hh);
  s.lineTo(-hw + cr, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - cr);
  s.lineTo(-hw, -hh + cr);
  s.quadraticCurveTo(-hw, -hh, -hw + cr, -hh);
  return s;
}

export interface EnemyAppearance {
  skinHex: number;
  jacketHex: number;
  vestHex: number;
  pantsHex: number;
  bootHex: number;
  accentHex: number;
  headgear: 'cap' | 'beanie' | 'hair';
}

export const ENEMY_APPEARANCES: EnemyAppearance[] = [
  {
    skinHex: 0x5d3824,
    jacketHex: 0x2c3036, // dark charcoal tactical hoodie
    vestHex: 0x1a1d21,   // black plate rig
    pantsHex: 0x3b4047,  // dark cargo pants
    bootHex: 0x18181a,   // black combat boots
    accentHex: 0xc83732, // crimson armband / trim
    headgear: 'cap',
  },
  {
    skinHex: 0x6f442c,
    jacketHex: 0x4b5340, // olive field jacket
    vestHex: 0x232524,   // dark tactical rig
    pantsHex: 0x2d3744,  // dark indigo jeans
    bootHex: 0x2a211b,   // worn brown boots
    accentHex: 0xc83732,
    headgear: 'beanie',
  },
  {
    skinHex: 0x4e2e1d,
    jacketHex: 0x323d4f, // slate-navy street bomber jacket
    vestHex: 0x1c1f24,   // black chest strap
    pantsHex: 0x524c41,  // khaki cargo trousers
    bootHex: 0x1a1a1c,   // tactical boots
    accentHex: 0xc83732,
    headgear: 'hair',
  },
];

export interface ArticulatedLimbs {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftUpperArm: THREE.Group;
  leftLowerArm: THREE.Group;
  rightUpperArm: THREE.Group;
  rightLowerArm: THREE.Group;
  leftUpperLeg: THREE.Group;
  leftLowerLeg: THREE.Group;
  rightUpperLeg: THREE.Group;
  rightLowerLeg: THREE.Group;
  weaponMount: THREE.Group;
  muzzleAnchor: THREE.Object3D;
  thrusterLeft?: THREE.Mesh;
  thrusterRight?: THREE.Mesh;
  hitFlashMeshes: THREE.Mesh[];
  jacketMat?: THREE.MeshStandardMaterial;
  vestMat?: THREE.MeshStandardMaterial;
  pantsMat?: THREE.MeshStandardMaterial;
  accentMat?: THREE.MeshStandardMaterial;
  sunglassesMesh?: THREE.Object3D;
}

export type GlbCharActionKey =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'jump'
  | 'fall'
  | 'roll'
  | 'dive'
  | 'vault'
  | 'shoot'
  | 'death';

export interface HeroAnimInput {
  dt: number;
  time: number;
  state: HeroAnimState;
  horizSpeed: number;
  stridePhase: number;
  localMoveX: number;
  localMoveZ: number;
  turnRate: number;
  vy: number;
  aimPitch: number;
  shootKick: number;
  actionProgress: number; // 0..1 for roll, dive, vault, flip
  rollDirLocalX: number;
  rollDirLocalZ: number;
  squashY: number;
  landRatio: number; // 0..1 decaying impact knee bend
  aiming: boolean;
  unarmed?: boolean;
}

export interface HeroRig {
  root: THREE.Group;
  visualRoot: THREE.Group;
  procedural: ArticulatedLimbs;
  glbWrapper: THREE.Group | null;
  glbMixer: THREE.AnimationMixer | null;
  glbActions: Partial<Record<GlbCharActionKey, THREE.AnimationAction>>;
  currentGlbState: GlbCharActionKey | null;
  muzzleWorld: () => THREE.Vector3;
  setGlbOverride: (glb: GlbAssetRegistry, heroId?: HeroId) => void;
  applyHeroLook: (def: HeroDef) => void;
  updateAnimation: (input: HeroAnimInput) => void;
}

/**
 * Modern tactical matte-black carbine (sleek, non-sci-fi silhouette; swappable via Weapon GLB slot).
 */
export function createRailCarbine(isEnemy = false): { group: THREE.Group; muzzle: THREE.Object3D } {
  const g = new THREE.Group();
  const bodyMat = makeMat(isEnemy ? 0x26282c : 0x1b1f24, 0.44, 0.62);
  const darkMat = makeMat(0x111417, 0.68, 0.35);
  const accentMat = makeMat(isEnemy ? 0xb43832 : 0x3b424b, 0.52, 0.28);

  // Receiver
  const recShape = makeRoundedRectShape(0.085, 0.135, 0.018);
  const recGeo = new THREE.ExtrudeGeometry(recShape, {
    depth: 0.4,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  recGeo.translate(0, 0, -0.18);
  const rec = new THREE.Mesh(recGeo, bodyMat);
  rec.castShadow = true;
  g.add(rec);

  // Handguard shroud
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.09, 0.28), darkMat);
  guard.position.set(0, 0.025, 0.31);
  guard.castShadow = true;
  g.add(guard);

  // Barrel + flash hider
  const barrelGeo = new THREE.CylinderGeometry(0.02, 0.022, 0.26, 6);
  barrelGeo.rotateX(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, darkMat);
  barrel.position.set(0, 0.035, 0.5);
  g.add(barrel);

  // Compact red-dot optic housing
  const optic = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.056, 0.11), accentMat);
  optic.position.set(0, 0.1, 0.02);
  g.add(optic);

  // Adjustable carbine stock
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.115, 0.22), darkMat);
  stock.position.set(0, -0.005, -0.27);
  stock.rotation.x = 0.06;
  g.add(stock);

  // Pistol grip
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.125, 0.062), darkMat);
  grip.position.set(0, -0.1, -0.06);
  grip.rotation.x = 0.28;
  g.add(grip);

  // Curved-style magazine
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.155, 0.075), accentMat);
  mag.position.set(0, -0.12, 0.1);
  mag.rotation.x = -0.22;
  g.add(mag);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.035, 0.65);
  g.add(muzzle);

  return { group: g, muzzle };
}

/**
 * Returns the user's uploaded weapon model (if loaded) or the built-in tactical carbine,
 * always oriented forward along +Z with a muzzle anchor at the actual barrel tip.
 */
function buildWeaponVisual(glb: GlbAssetRegistry, isEnemy: boolean): { group: THREE.Group; muzzle: THREE.Object3D } {
  const custom = glb.instantiateProp('weapon', 0.22, 0.3, isEnemy ? 0.72 : 0.78);
  if (!custom) return createRailCarbine(isEnemy);

  custom.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(custom);
  const muzzle = new THREE.Object3D();
  const muzzleY = isFinite(box.min.y) && isFinite(box.max.y) ? (box.min.y + box.max.y) * 0.58 : 0.03;
  const muzzleZ = isFinite(box.max.z) ? Math.max(0.25, box.max.z + 0.03) : 0.58;
  muzzle.position.set(0, muzzleY, muzzleZ);
  custom.add(muzzle);
  return { group: custom, muzzle };
}

/**
 * Locates the right hand bone on Mixamo, Quaternius, Blender, Unity, or Unreal rigs
 * while skipping finger/thumb child bones.
 */
function findRightHandBone(root: THREE.Object3D): THREE.Object3D | null {
  let exact: THREE.Object3D | null = null;
  let wristFallback: THREE.Object3D | null = null;

  root.traverse((obj) => {
    const n = obj.name.toLowerCase();
    if (/thumb|index|middle|ring|pinky|finger|end|tip|toe/.test(n)) return;
    const isRight =
      /(?:^|[\s._:\-])(r|right)(?:$|[\s._:\-])/.test(n) ||
      n.includes('righthand') ||
      n.includes('handr') ||
      n.includes('hand.r') ||
      n.includes('hand_r') ||
      n.includes('r_hand') ||
      n.includes('rhand') ||
      n.includes('wrist.r') ||
      n.includes('wrist_r') ||
      n.includes('r_wrist');
    if (!isRight) return;
    if (n.includes('hand')) {
      if (!exact || (obj as THREE.Bone).isBone) exact = obj;
    } else if (n.includes('wrist') || n.includes('forearm') || n.includes('lowerarm')) {
      if (!wristFallback || (obj as THREE.Bone).isBone) wristFallback = obj;
    }
  });

  return exact ?? wristFallback;
}

interface BoundBone {
  bone: THREE.Object3D;
  restWorldQuat: THREE.Quaternion; // relative to wrapper root at bind pose
}

export interface SkeletonDriver {
  poseHero: (
    state: HeroAnimState,
    time: number,
    horizSpeed: number,
    stridePhase: number,
    vy: number,
    aimPitch: number,
    shootKick: number,
    aiming: boolean,
    unarmed?: boolean
  ) => void;
  poseEnemy: (
    time: number,
    speed: number,
    windupRatio: number,
    recoil: number
  ) => void;
  poseCivilian: (time: number, speed: number) => void;
  poseStory: (time: number, mode: 'relaxed' | 'talking' | 'panicked' | 'jog') => void;
  poseRiding: (time: number) => void;
}

function normalizeBoneKey(name: string): string {
  return name.toLowerCase().replace(/[._\-\s:]/g, '');
}

/**
 * Drives rigged T-pose characters (e.g. Quaternius Modular Men/Women GLBs) directly via bone rotations
 * using wrapper-space delta quaternions so knees, elbows, ankles, and shoulders bend accurately.
 * Matches BOTH raw names ("UpperArm.L") and GLTFLoader-sanitized names ("UpperArmL").
 */
export function createSkeletonDriver(wrapper: THREE.Group): SkeletonDriver | null {
  wrapper.updateMatrixWorld(true);
  const invWrapper = new THREE.Quaternion();
  wrapper.getWorldQuaternion(invWrapper).invert();

  const find = (names: string[]): BoundBone | null => {
    let found: THREE.Object3D | null = null;
    const set = new Set(names.map(normalizeBoneKey));
    wrapper.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) return;
      const key = normalizeBoneKey(o.name);
      if (!set.has(key)) return;
      if (!found || ((o as THREE.Bone).isBone && !(found as THREE.Bone).isBone)) {
        found = o;
      }
    });
    if (!found) return null;
    const q = new THREE.Quaternion();
    (found as THREE.Object3D).getWorldQuaternion(q).premultiply(invWrapper);
    return { bone: found, restWorldQuat: q };
  };

  const hips = find(['Hips', 'Pelvis']);
  const torso = find(['Torso', 'Spine1', 'Spine', 'Chest']);
  const head = find(['Head']);
  const jaw = find(['Jaw', 'JawOpen', 'JawBone']);
  const mouthMorphs: Array<{ mesh: THREE.Mesh; index: number }> = [];
  wrapper.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.morphTargetDictionary || !mesh.morphTargetInfluences) return;
    Object.entries(mesh.morphTargetDictionary).forEach(([name, index]) => {
      if (/mouth.?open|jaw.?open|viseme.?aa|viseme.?oh/i.test(name)) {
        mouthMorphs.push({ mesh, index });
      }
    });
  });
  const setMouthOpen = (amount: number) => {
    const open = THREE.MathUtils.clamp(amount, 0, 0.7);
    mouthMorphs.forEach(({ mesh, index }) => {
      if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[index] = open;
    });
    applyDelta(jaw, open * 0.38, 0, 0);
  };
  const lUpperArm = find(['UpperArm.L', 'UpperArmL', 'UpperArm_L', 'LeftArm', 'LeftUpperArm', 'L_UpperArm']);
  const lLowerArm = find(['LowerArm.L', 'LowerArmL', 'LowerArm_L', 'LeftForeArm', 'LeftLowerArm', 'L_LowerArm']);
  const rUpperArm = find(['UpperArm.R', 'UpperArmR', 'UpperArm_R', 'RightArm', 'RightUpperArm', 'R_UpperArm']);
  const rLowerArm = find(['LowerArm.R', 'LowerArmR', 'LowerArm_R', 'RightForeArm', 'RightLowerArm', 'R_LowerArm']);
  const lUpperLeg = find(['UpperLeg.L', 'UpperLegL', 'UpperLeg_L', 'LeftUpLeg', 'LeftUpperLeg', 'L_UpperLeg']);
  const lLowerLeg = find(['LowerLeg.L', 'LowerLegL', 'LowerLeg_L', 'LeftLeg', 'LeftLowerLeg', 'L_LowerLeg']);
  const lFoot = find(['Foot.L', 'FootL', 'Foot_L', 'LeftFoot', 'L_Foot']);
  const rUpperLeg = find(['UpperLeg.R', 'UpperLegR', 'UpperLeg_R', 'RightUpLeg', 'RightUpperLeg', 'R_UpperLeg']);
  const rLowerLeg = find(['LowerLeg.R', 'LowerLegR', 'LowerLeg_R', 'RightLeg', 'RightLowerLeg', 'R_LowerLeg']);
  const rFoot = find(['Foot.R', 'FootR', 'Foot_R', 'RightFoot', 'R_Foot']);

  if (!lUpperLeg || !rUpperLeg || !lUpperArm || !rUpperArm) return null;

  const _wrapInv = new THREE.Quaternion();
  const _pWorld = new THREE.Quaternion();
  const _targetW = new THREE.Quaternion();
  const _e = new THREE.Euler(0, 0, 0, 'XYZ');
  const _d = new THREE.Quaternion();

  const beginPose = () => {
    wrapper.updateWorldMatrix(true, false);
    wrapper.getWorldQuaternion(_wrapInv).invert();
  };

  const applyDelta = (b: BoundBone | null, rx: number, ry: number, rz: number) => {
    if (!b || !b.bone.parent) return;
    b.bone.parent.updateWorldMatrix(true, false);
    b.bone.parent.getWorldQuaternion(_pWorld).premultiply(_wrapInv);
    _e.set(rx, ry, rz, 'XYZ');
    _d.setFromEuler(_e);
    _targetW.copy(_d).multiply(b.restWorldQuat);
    b.bone.quaternion.copy(_pWorld).invert().multiply(_targetW);
  };

  // Detect exact T-pose horizontal arm angle from shoulder->elbow vector so arms hang naturally at sides
  const _pUpper = new THREE.Vector3();
  const _pLower = new THREE.Vector3();
  let armDropZ = 0;
  if (lLowerArm) {
    lUpperArm.bone.getWorldPosition(_pUpper);
    lLowerArm.bone.getWorldPosition(_pLower);
    wrapper.worldToLocal(_pUpper);
    wrapper.worldToLocal(_pLower);
    const dx = Math.abs(_pLower.x - _pUpper.x);
    const dy = _pUpper.y - _pLower.y; // positive when already pointing down
    const horizAngle = Math.atan2(dx, Math.max(0.001, dy));
    if (horizAngle > 0.45) {
      // Leave ~0.12 rad natural clearance from torso/skirt so sleeves never clip
      armDropZ = Math.max(0, horizAngle - 0.12);
    }
  }

  return {
    poseHero: (state, time, horizSpeed, stridePhase, vy, aimPitch, shootKick, aiming, unarmed = false) => {
      beginPose();
      const runFactor = THREE.MathUtils.clamp(horizSpeed / 7.4, 0, 1.4);
      const isGround = state === 'walk' || state === 'run' || state === 'sprint';
      const isCrouch = state === 'crouch' || state === 'crouchWalk';
      const isAir = state === 'jump' || state === 'fall';
      const clampedPitch = THREE.MathUtils.clamp(aimPitch, -0.6, 0.6);

      let hipYaw = 0;
      let torsoPitch = 0.04;
      let torsoYaw = 0;
      let lThigh = -0.04;
      let lKnee = 0.06;
      let rThigh = 0.04;
      let rKnee = 0.05;
      let lAnkle = 0;
      let rAnkle = 0;
      let lArmX = -0.08;
      let lArmY = 0;
      let lElbowX = -0.22;
      let rArmX = unarmed ? 0.08 : -0.58;
      let rArmY = unarmed ? 0 : -0.14;
      let rElbowX = unarmed ? -0.16 : -1.2;

      if (state === 'death' || state === 'knockdown') {
        torsoPitch = -0.35;
        lThigh = 0.15;
        rThigh = -0.2;
        lArmX = -0.9;
        rArmX = -0.7;
      } else if (state === 'swim' || state === 'dive') {
        const stroke = time * (state === 'dive' ? 7.2 : 5.8);
        torsoPitch = state === 'dive' ? 1.38 : 1.12;
        torsoYaw = Math.sin(stroke) * 0.22;
        hipYaw = -torsoYaw * 0.6;
        lThigh = 0.12 + Math.sin(stroke * 2) * 0.34;
        rThigh = 0.12 - Math.sin(stroke * 2) * 0.34;
        lKnee = 0.25 + Math.max(0, Math.cos(stroke * 2)) * 0.35;
        rKnee = 0.25 + Math.max(0, -Math.cos(stroke * 2)) * 0.35;
        lArmX = -2.2 + Math.sin(stroke) * 1.15;
        lElbowX = lArmX - 0.35;
        rArmX = -2.2 - Math.sin(stroke) * 1.15;
        rElbowX = rArmX - 0.35;
        unarmed = true;
      } else if (state === 'block') {
        torsoPitch = 0.12;
        torsoYaw = -0.24;
        lThigh = -0.32;
        lKnee = 0.45;
        rThigh = 0.22;
        rKnee = 0.3;
        lArmX = -1.62;
        lArmY = 0.38;
        lElbowX = -2.25;
        rArmX = -1.62;
        rArmY = -0.38;
        rElbowX = -2.25;
        unarmed = true;
      } else if (state === 'dodge') {
        torsoPitch = 0.22;
        torsoYaw = 0.45;
        lThigh = -0.58;
        lKnee = 0.8;
        rThigh = 0.35;
        rKnee = 0.55;
        lArmX = -1.1;
        lElbowX = -1.8;
        rArmX = -0.9;
        rElbowX = -1.7;
        unarmed = true;
      } else if (state === 'melee1') {
        const snap = Math.sin(Math.min(1, (time * 3.8) % 1) * Math.PI);
        torsoPitch = 0.14;
        torsoYaw = -0.45;
        lThigh = -0.25;
        rThigh = 0.22;
        lArmX = -1.55 - snap * 0.15;
        lArmY = -0.15;
        lElbowX = -1.52;
        rArmX = -1.15;
        rArmY = 0.28;
        rElbowX = -1.95;
        unarmed = true;
      } else if (state === 'melee2') {
        torsoPitch = 0.18;
        torsoYaw = 0.52;
        lThigh = -0.35;
        rThigh = 0.28;
        lArmX = -1.18;
        lArmY = -0.25;
        lElbowX = -2.0;
        rArmX = -1.58;
        rArmY = 0.22;
        rElbowX = -1.48;
        unarmed = true;
      } else if (state === 'melee3' || state === 'heavy') {
        // High impact haymaker / spinning kick silhouette
        const kick = state === 'heavy';
        torsoPitch = kick ? -0.28 : 0.26;
        torsoYaw = kick ? -0.82 : 0.78;
        lThigh = kick ? -0.15 : -0.48;
        lKnee = kick ? 0.18 : 0.65;
        rThigh = kick ? -1.48 : 0.35;
        rKnee = kick ? 0.12 : 0.45;
        lArmX = kick ? -0.95 : -1.25;
        lElbowX = -1.6;
        rArmX = kick ? -0.6 : -1.62;
        rArmY = kick ? 0.4 : 0.32;
        rElbowX = kick ? -1.2 : -1.45;
        unarmed = true;
      } else if (isCrouch) {
        const cw = state === 'crouchWalk' ? Math.sin(stridePhase) * 0.45 : 0;
        torsoPitch = 0.24;
        lThigh = -1.0 + cw;
        lKnee = 1.35;
        rThigh = -0.85 - cw;
        rKnee = 1.25;
      } else if (isAir) {
        const rising = vy > 0;
        torsoPitch = rising ? 0.16 : -0.05;
        lThigh = rising ? -0.95 : -0.42;
        lKnee = rising ? 1.15 : 0.6;
        rThigh = rising ? 0.35 : -0.65;
        rKnee = rising ? 0.55 : 0.85;
        lArmX = rising ? -0.85 : -0.45;
        lElbowX = lArmX - 0.35;
        if (unarmed) {
          rArmX = rising ? -0.55 : -0.25;
          rElbowX = rArmX - 0.35;
        }
      } else if (isGround && horizSpeed > 0.35) {
        const amp = THREE.MathUtils.clamp(0.45 + runFactor * 0.45, 0.34, 1.02);
        const legSwing = Math.sin(stridePhase) * amp;
        hipYaw = Math.sin(stridePhase) * 0.06 * Math.min(1, runFactor);
        torsoPitch = 0.06 + runFactor * 0.13;
        torsoYaw = -hipYaw * 1.6;
        lThigh = -legSwing;
        rThigh = legSwing;
        lKnee = Math.max(0.05, Math.sin(stridePhase + 0.65)) * (0.68 + runFactor * 0.38);
        rKnee = Math.max(0.05, -Math.sin(stridePhase + 0.65)) * (0.68 + runFactor * 0.38);
        lAnkle = -Math.sin(stridePhase) * 0.18 * Math.min(1, runFactor);
        rAnkle = Math.sin(stridePhase) * 0.18 * Math.min(1, runFactor);
        // Opposite arm swing: left leg forward (legSwing>0) -> left arm back (+rx)
        lArmX = Math.sin(stridePhase) * (0.48 + runFactor * 0.32);
        lElbowX = lArmX - (0.34 + runFactor * 0.32);
        if (unarmed) {
          rArmX = -Math.sin(stridePhase) * (0.48 + runFactor * 0.32);
          rElbowX = rArmX - (0.34 + runFactor * 0.32);
        }
      } else {
        const breath = Math.sin(time * 2.1) * 0.018;
        torsoPitch = 0.02 + breath;
        torsoYaw = aiming ? 0.14 : Math.sin(time * 0.7) * 0.03;
        lArmX = 0.04 + breath * 1.2;
        lElbowX = -0.18;
        if (unarmed) {
          rArmX = -0.02 - breath * 1.2;
          rElbowX = -0.18;
        }
      }

      if (!unarmed) {
        if (aiming || shootKick > 0.04) {
          const recoilLift = shootKick * 0.24;
          rArmX = -1.42 - clampedPitch * 0.72 - recoilLift;
          rArmY = 0.12;
          rElbowX = -1.52 - clampedPitch * 0.75 - recoilLift;
          lArmX = -1.35 - clampedPitch * 0.68 - recoilLift * 0.7;
          lArmY = -0.42;
          lElbowX = -1.48 - clampedPitch * 0.72 - recoilLift * 0.7;
        } else {
          rArmX = -0.62;
          rArmY = 0.12;
          rElbowX = -1.18;
        }
      }

      applyDelta(hips, 0, hipYaw, 0);
      applyDelta(torso, torsoPitch, torsoYaw, 0);
      applyDelta(head, aiming ? -clampedPitch * 0.45 : -torsoPitch * 0.3, -torsoYaw * 0.4, 0);

      applyDelta(lUpperLeg, lThigh, 0, 0);
      applyDelta(lLowerLeg, lThigh + lKnee, 0, 0);
      applyDelta(lFoot, lAnkle, 0, 0);
      applyDelta(rUpperLeg, rThigh, 0, 0);
      applyDelta(rLowerLeg, rThigh + rKnee, 0, 0);
      applyDelta(rFoot, rAnkle, 0, 0);

      applyDelta(lUpperArm, lArmX, lArmY, -armDropZ);
      applyDelta(lLowerArm, lElbowX, lArmY, -armDropZ);
      applyDelta(rUpperArm, rArmX, rArmY, armDropZ);
      applyDelta(rLowerArm, rElbowX, rArmY, armDropZ);
    },
    poseEnemy: (time, speed, windupRatio, recoil) => {
      beginPose();
      const runFactor = THREE.MathUtils.clamp(speed / 3.8, 0, 1);
      const stride = time * 8.2;
      const legSwing = Math.sin(stride) * 0.65 * runFactor;

      const hipYaw = Math.sin(stride) * 0.06 * runFactor;
      const torsoPitch = 0.08 * runFactor + windupRatio * 0.12 - recoil * 0.14;
      const torsoYaw = windupRatio > 0 ? 0.08 : -hipYaw + Math.sin(time * 1.4) * 0.05;

      applyDelta(hips, 0, hipYaw, 0);
      applyDelta(torso, torsoPitch, torsoYaw, 0);
      applyDelta(head, -torsoPitch * 0.3, -torsoYaw * 0.35, 0);

      const lThigh = -legSwing;
      const rThigh = legSwing;
      const lKnee = Math.max(0.05, Math.sin(stride + 0.55)) * 0.72 * runFactor;
      const rKnee = Math.max(0.05, -Math.sin(stride + 0.55)) * 0.72 * runFactor;

      applyDelta(lUpperLeg, lThigh, 0, 0);
      applyDelta(lLowerLeg, lThigh + lKnee, 0, 0);
      applyDelta(lFoot, -Math.sin(stride) * 0.18 * runFactor, 0, 0);
      applyDelta(rUpperLeg, rThigh, 0, 0);
      applyDelta(rLowerLeg, rThigh + rKnee, 0, 0);
      applyDelta(rFoot, Math.sin(stride) * 0.18 * runFactor, 0, 0);

      const aimX = windupRatio > 0 ? -1.48 - recoil * 0.2 : -1.08 - recoil * 0.18;
      applyDelta(rUpperArm, aimX, 0.1, armDropZ);
      applyDelta(rLowerArm, aimX - 0.12, 0.1, armDropZ);
      applyDelta(lUpperArm, aimX + 0.08, -0.38, -armDropZ);
      applyDelta(lLowerArm, aimX - 0.06, -0.42, -armDropZ);
    },
    poseCivilian: (time, speed) => {
      beginPose();
      setMouthOpen(0);
      const runFactor = THREE.MathUtils.clamp((speed - 2.0) / 2.8, 0, 1);
      const walkFactor = THREE.MathUtils.clamp(speed / 1.6, 0, 1);
      const stride = time * (5.2 + walkFactor * 1.4 + runFactor * 3.2);
      const swing = Math.sin(stride) * (0.48 + runFactor * 0.22) * walkFactor;
      const bob = Math.abs(Math.sin(stride)) * (0.032 + runFactor * 0.035) * walkFactor;
      const breath = Math.sin(time * 2.0) * 0.014;

      // Subtle hip sway & natural counter-twist while walking down the street
      const hipYaw = Math.sin(stride) * 0.065 * walkFactor;
      const hipRoll = Math.sin(stride) * 0.03 * walkFactor;
      applyDelta(hips, 0, hipYaw, hipRoll);
      applyDelta(torso, 0.04 * walkFactor + breath, -hipYaw * 1.45, -hipRoll * 0.7);
      applyDelta(head, -0.02 * walkFactor - breath * 0.5, Math.sin(time * 0.65) * 0.09, 0);

      // Left leg forward (-swing) while right leg pushes back (+swing)
      const kneeDrive = 0.62 + runFactor * 0.55;
      const lKnee = Math.max(0.04, Math.sin(stride + 0.55)) * kneeDrive * walkFactor + 0.03;
      const rKnee = Math.max(0.04, -Math.sin(stride + 0.55)) * kneeDrive * walkFactor + 0.03;
      applyDelta(lUpperLeg, -swing, 0, 0);
      applyDelta(lLowerLeg, -swing + lKnee, 0, 0);
      applyDelta(lFoot, -Math.sin(stride) * 0.16 * walkFactor, 0, 0);
      applyDelta(rUpperLeg, swing, 0, 0);
      applyDelta(rLowerLeg, swing + rKnee, 0, 0);
      applyDelta(rFoot, Math.sin(stride) * 0.16 * walkFactor, 0, 0);

      // Relaxed arms hanging naturally at sides with opposite swing & gentle elbow bend
      const armDrive = 0.62 + runFactor * 0.65;
      const lArmSwing = swing * armDrive + breath * 1.2;
      const rArmSwing = -swing * armDrive - breath * 1.2;
      const elbow = 0.16 + 0.1 * walkFactor + runFactor * 0.22;
      applyDelta(lUpperArm, lArmSwing, 0, -armDropZ);
      applyDelta(lLowerArm, lArmSwing - elbow - Math.max(0, -lArmSwing) * 0.25, 0, -armDropZ);
      applyDelta(rUpperArm, rArmSwing, 0, armDropZ);
      applyDelta(rLowerArm, rArmSwing - elbow - Math.max(0, -rArmSwing) * 0.25, 0, armDropZ);

      // Keep subtle vertical bounce visually on wrapper without drifting far from y=0
      wrapper.position.y = bob;
    },
    poseStory: (time, mode) => {
      beginPose();
      if (mode === 'jog') {
        setMouthOpen(0);
        const stride = time * 9.5;
        const swing = Math.sin(stride) * 0.72;
        const hipYaw = Math.sin(stride) * 0.08;
        applyDelta(hips, 0, hipYaw, 0);
        applyDelta(torso, 0.18, -hipYaw * 1.5, 0);
        applyDelta(head, -0.1, Math.sin(time * 3.1) * 0.08, 0);
        const lKnee = Math.max(0.08, Math.sin(stride + 0.5)) * 0.98;
        const rKnee = Math.max(0.08, -Math.sin(stride + 0.5)) * 0.98;
        applyDelta(lUpperLeg, -swing, 0, 0);
        applyDelta(lLowerLeg, -swing + lKnee, 0, 0);
        applyDelta(lFoot, -Math.sin(stride) * 0.22, 0, 0);
        applyDelta(rUpperLeg, swing, 0, 0);
        applyDelta(rLowerLeg, swing + rKnee, 0, 0);
        applyDelta(rFoot, Math.sin(stride) * 0.22, 0, 0);
        const lArm = swing * 0.78;
        const rArm = -swing * 0.78;
        applyDelta(lUpperArm, lArm, 0, -armDropZ);
        applyDelta(lLowerArm, lArm - 0.85, 0, -armDropZ);
        applyDelta(rUpperArm, rArm, 0, armDropZ);
        applyDelta(rLowerArm, rArm - 0.85, 0, armDropZ);
        wrapper.position.y = Math.abs(Math.sin(stride)) * 0.065;
        return;
      }

      wrapper.position.y = 0;
      const fast = mode === 'panicked';
      const talk = mode === 'talking' || fast;
      // Drive available jaw bones or facial morph targets while NPC dialogue is playing.
      const mouthPulse = talk ? 0.08 + Math.max(0, Math.sin(time * (fast ? 10.5 : 7.2))) * 0.42 : 0;
      setMouthOpen(mouthPulse);
      const breath = Math.sin(time * (fast ? 5.2 : 2.1)) * (fast ? 0.045 : 0.018);
      const sway = Math.sin(time * (fast ? 2.4 : 0.95)) * (fast ? 0.06 : 0.025);

      applyDelta(hips, 0, sway * 0.5, 0);
      applyDelta(torso, (fast ? 0.1 : 0.02) + breath, sway, 0);
      applyDelta(head, -breath * 0.8, Math.sin(time * (fast ? 3.0 : 0.75)) * (fast ? 0.18 : 0.12), 0);

      applyDelta(lUpperLeg, -0.04, 0, 0);
      applyDelta(lLowerLeg, 0.05, 0, 0);
      applyDelta(lFoot, 0, 0, 0);
      applyDelta(rUpperLeg, 0.05, 0, 0);
      applyDelta(rLowerLeg, 0.04, 0, 0);
      applyDelta(rFoot, 0, 0, 0);

      if (talk) {
        const g1 = Math.sin(time * (fast ? 5.6 : 2.6));
        const g2 = Math.cos(time * (fast ? 4.4 : 2.1));
        applyDelta(lUpperArm, fast ? -0.58 + g1 * 0.24 : -0.22 + g1 * 0.16, 0, -armDropZ + (fast ? 0.08 : 0));
        applyDelta(lLowerArm, fast ? -1.15 + g1 * 0.28 : -0.68 + g1 * 0.22, -0.15, -armDropZ);
        applyDelta(rUpperArm, fast ? -0.78 + g2 * 0.26 : -0.28 + g2 * 0.14, 0, armDropZ - (fast ? 0.08 : 0));
        applyDelta(rLowerArm, fast ? -1.28 + g2 * 0.24 : -0.74 + g2 * 0.18, 0.18, armDropZ);
      } else {
        applyDelta(lUpperArm, 0.03 + breath * 1.4, 0, -armDropZ);
        applyDelta(lLowerArm, -0.2, 0, -armDropZ);
        applyDelta(rUpperArm, -0.02 - breath * 1.4, 0, armDropZ);
        applyDelta(rLowerArm, -0.22, 0, armDropZ);
      }
    },
    poseRiding: (time) => {
      beginPose();
      setMouthOpen(0);
      const bob = Math.sin(time * 4.2) * 0.014;
      applyDelta(hips, -0.12, Math.sin(time * 1.7) * 0.018, 0);
      applyDelta(torso, 0.10 + bob, 0, 0);
      applyDelta(head, -0.035, Math.sin(time * 0.9) * 0.025, 0);

      // Seated motorcycle posture: thighs forward, knees bent, feet tucked toward the pegs.
      applyDelta(lUpperLeg, -0.78, 0, -0.10);
      applyDelta(lLowerLeg, 1.22, 0, 0);
      applyDelta(lFoot, -0.32, 0, 0);
      applyDelta(rUpperLeg, -0.78, 0, 0.10);
      applyDelta(rLowerLeg, 1.22, 0, 0);
      applyDelta(rFoot, -0.32, 0, 0);

      // Both hands reach forward to the handlebars.
      applyDelta(lUpperArm, -1.08, 0.04, -armDropZ);
      applyDelta(lLowerArm, -0.62, 0, -armDropZ);
      applyDelta(rUpperArm, -1.08, -0.04, armDropZ);
      applyDelta(rLowerArm, -0.62, 0, armDropZ);
      wrapper.position.y = bob;
    },
  };
}

function buildHumanoidLimbs(variant: 'hero' | 'enemy', enemyAppearance?: EnemyAppearance): ArticulatedLimbs {
  const isHero = variant === 'hero';
  const hitFlashMeshes: THREE.Mesh[] = [];

  // Hero: original modern action look — black tactical jacket, cargo trousers, rugged boots
  const skinColor = isHero ? 0x5c3824 : (enemyAppearance?.skinHex ?? 0x5d3824);
  const jacketColor = isHero ? 0x181c21 : (enemyAppearance?.jacketHex ?? 0x2c3036);
  const vestColor = isHero ? 0x252a32 : (enemyAppearance?.vestHex ?? 0x1a1d21);
  const pantsColor = isHero ? 0x363d37 : (enemyAppearance?.pantsHex ?? 0x3b4047); // dark olive-charcoal cargo trousers
  const bootColor = isHero ? 0x141618 : (enemyAppearance?.bootHex ?? 0x18181a);
  const accentColor = isHero ? 0xd98a2b : (enemyAppearance?.accentHex ?? 0xc83732); // warm subtle zipper/buckle accent for hero, crimson armband for enemies

  const skinMat = makeMat(skinColor, 0.72, 0.02);
  const hairMat = makeMat(0x161413, 0.9, 0.02);
  const jacketMat = makeMat(jacketColor, 0.8, 0.08);
  const vestMat = makeMat(vestColor, 0.62, 0.18);
  const pantsMat = makeMat(pantsColor, 0.88, 0.02);
  const bootMat = makeMat(bootColor, 0.76, 0.12);
  const accentMat = makeMat(accentColor, 0.5, 0.22);
  const darkMetalMat = makeMat(0x3a4149, 0.4, 0.62);
  const eyeMat = makeMat(0x121212, 0.35, 0.1);

  const register = (mesh: THREE.Mesh) => {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    hitFlashMeshes.push(mesh);
    return mesh;
  };

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Pelvis / waistband at y = 0.88 above feet
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.88, 0);
  bodyPivot.add(pelvis);

  const hipMesh = register(new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.16, 0.19, 8), pantsMat));
  pelvis.add(hipMesh);

  // Tactical web belt with matte metal buckle
  const belt = register(new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.185, 0.06, 8), bootMat));
  belt.position.y = 0.065;
  pelvis.add(belt);
  const buckle = register(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.055, 0.04), darkMetalMat));
  buckle.position.set(0, 0.065, 0.185);
  pelvis.add(buckle);

  // Torso group pivoted at waist
  const torso = new THREE.Group();
  torso.position.set(0, 0.09, 0);
  pelvis.add(torso);

  // Black tactical jacket main body
  const chest = register(new THREE.Mesh(new THREE.CylinderGeometry(0.225, 0.175, 0.5, 8), jacketMat));
  chest.position.y = 0.26;
  chest.scale.set(1.12, 1, 0.78);
  torso.add(chest);

  // Jacket collar popped slightly
  const collar = register(new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.145, 0.09, 8), jacketMat));
  collar.position.set(0, 0.53, -0.01);
  torso.add(collar);

  // Subtle front jacket zipper line
  const zip = register(new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.44, 0.03), darkMetalMat));
  zip.position.set(0, 0.26, 0.175);
  torso.add(zip);

  // Structured low-profile tactical chest rig / vest over jacket
  const plateShape = makeRoundedRectShape(0.32, 0.28, 0.045);
  const plateGeo = new THREE.ExtrudeGeometry(plateShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 1,
  });
  const frontRig = register(new THREE.Mesh(plateGeo, vestMat));
  frontRig.position.set(0, 0.29, 0.135);
  torso.add(frontRig);

  const backRig = register(new THREE.Mesh(plateGeo, vestMat));
  backRig.position.set(0, 0.29, -0.185);
  torso.add(backRig);

  // Utility mag pouches across front of vest
  for (const px of [-0.09, 0, 0.09]) {
    const pouch = register(new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.1, 0.055), isHero ? jacketMat : vestMat));
    pouch.position.set(px, 0.19, 0.21);
    torso.add(pouch);
  }

  // Distinct accent strap (amber radio tab on hero, crimson ID band on enemy!)
  if (isHero) {
    const strap = register(new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.12, 0.04), accentMat));
    strap.position.set(-0.12, 0.39, 0.19);
    torso.add(strap);
    // Compact black tactical sling pack on back
    const pack = register(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.11), vestMat));
    pack.position.set(0, 0.28, -0.22);
    torso.add(pack);
  } else {
    // Crimson chest patch for instant modern street-hostile readability
    const badge = register(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.048, 0.03), accentMat));
    badge.position.set(0, 0.38, 0.2);
    torso.add(badge);
  }

  // Human Head & Neck
  const head = new THREE.Group();
  head.position.set(0, 0.56, 0);
  torso.add(head);

  const neck = register(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.1, 7), skinMat));
  neck.position.y = 0.02;
  head.add(neck);

  // Stylized low-poly human cranium
  const skull = register(new THREE.Mesh(new THREE.IcosahedronGeometry(0.145, 1), skinMat));
  skull.position.y = 0.165;
  skull.scale.set(0.92, 1.08, 0.98);
  head.add(skull);

  // Subtle nose bridge & brow for clear human face read
  const nose = register(new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.046, 0.045), skinMat));
  nose.position.set(0, 0.155, 0.142);
  head.add(nose);

  const eyeL = register(new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.018, 0.02), eyeMat));
  eyeL.position.set(-0.048, 0.185, 0.13);
  head.add(eyeL);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.048;
  head.add(eyeR);

  // Ears
  const earGeo = new THREE.BoxGeometry(0.032, 0.056, 0.04);
  const earL = register(new THREE.Mesh(earGeo, skinMat));
  earL.position.set(-0.138, 0.165, -0.01);
  head.add(earL);
  const earR = earL.clone();
  earR.position.x = 0.138;
  head.add(earR);

  let sunglassesMesh: THREE.Object3D | undefined;
  if (isHero) {
    // Modern short fade haircut
    const topHair = register(new THREE.Mesh(new THREE.CylinderGeometry(0.138, 0.145, 0.1, 8), hairMat));
    topHair.position.set(0, 0.275, -0.012);
    topHair.scale.set(0.95, 1, 1.02);
    head.add(topHair);
    const backFade = register(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.11, 0.12), hairMat));
    backFade.position.set(0, 0.21, -0.088);
    head.add(backFade);
    // Signature dark sunglasses (shown on Slimboy)
    const shades = register(new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.042, 0.04), bootMat));
    shades.position.set(0, 0.185, 0.138);
    head.add(shades);
    sunglassesMesh = shades;
  } else {
    const hg = enemyAppearance?.headgear ?? 'cap';
    if (hg === 'cap') {
      const crown = register(new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.148, 0.11, 8), jacketMat));
      crown.position.set(0, 0.26, -0.008);
      head.add(crown);
      const brim = register(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.024, 0.15), accentMat));
      brim.position.set(0, 0.215, 0.14);
      head.add(brim);
    } else if (hg === 'beanie') {
      const beanie = register(new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.15, 0.15, 8), vestMat));
      beanie.position.set(0, 0.27, -0.015);
      beanie.rotation.x = -0.14;
      head.add(beanie);
      const cuff = register(new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.154, 0.055, 8), accentMat));
      cuff.position.set(0, 0.225, -0.005);
      head.add(cuff);
    } else {
      const topHair = register(new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.142, 0.09, 8), hairMat));
      topHair.position.set(0, 0.27, -0.01);
      head.add(topHair);
    }
  }

  // Build arms (tactical jacket sleeves + bare hands/gloves)
  const buildArm = (side: -1 | 1) => {
    const upper = new THREE.Group();
    upper.position.set(side * 0.285, 0.44, 0);
    torso.add(upper);

    const shoulder = register(new THREE.Mesh(new THREE.IcosahedronGeometry(0.088, 0), jacketMat));
    upper.add(shoulder);

    const uLimb = register(new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.058, 0.29, 7), jacketMat));
    uLimb.position.y = -0.15;
    upper.add(uLimb);

    // Crimson armband on left sleeve for enemy readability
    if (!isHero && side === -1) {
      const band = register(new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.07, 0.065, 7), accentMat));
      band.position.y = -0.12;
      upper.add(band);
    }

    const lower = new THREE.Group();
    lower.position.set(0, -0.29, 0);
    upper.add(lower);

    const lLimb = register(new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.048, 0.25, 7), jacketMat));
    lLimb.position.y = -0.13;
    lower.add(lLimb);

    // Tactical gloves (hero) or human hands (enemies)
    const hand = register(new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.082, 0.086), isHero ? bootMat : skinMat));
    hand.position.y = -0.26;
    lower.add(hand);

    return { upper, lower };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  const weaponMount = new THREE.Group();
  weaponMount.position.set(0, -0.26, 0.09);
  weaponMount.rotation.x = Math.PI * 0.5;
  rightArm.lower.add(weaponMount);

  const carbine = createRailCarbine(!isHero);
  weaponMount.add(carbine.group);

  // Build legs (cargo trousers with thigh pockets + rugged boots)
  const buildLeg = (side: -1 | 1) => {
    const upper = new THREE.Group();
    upper.position.set(side * 0.12, -0.06, 0);
    pelvis.add(upper);

    const thigh = register(new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.078, 0.4, 7), pantsMat));
    thigh.position.y = -0.2;
    upper.add(thigh);

    // Signature cargo trouser side flap pocket!
    const pocket = register(new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.15, 0.115), pantsMat));
    pocket.position.set(side * 0.082, -0.21, 0.01);
    upper.add(pocket);

    const lower = new THREE.Group();
    lower.position.set(0, -0.4, 0);
    upper.add(lower);

    // Subtle knee seam pad on hero cargo pants
    if (isHero) {
      const knee = register(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.1, 0.06), vestMat));
      knee.position.set(0, 0, 0.06);
      lower.add(knee);
    }

    const shin = register(new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.064, 0.34, 7), pantsMat));
    shin.position.y = -0.17;
    lower.add(shin);

    // Rugged combat boot shaft + tread sole
    const bootShaft = register(new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.068, 0.14, 7), bootMat));
    bootShaft.position.y = -0.34;
    lower.add(bootShaft);

    const bootFoot = register(new THREE.Mesh(new THREE.BoxGeometry(0.126, 0.095, 0.235), bootMat));
    bootFoot.position.set(0, -0.39, 0.05);
    lower.add(bootFoot);

    return { upper, lower };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Grounded modern action hero — no sci-fi jetpack cones (dust puffs handle jump/roll/dive feedback).
  const thrusterLeft: THREE.Mesh | undefined = undefined;
  const thrusterRight: THREE.Mesh | undefined = undefined;

  return {
    root,
    bodyPivot,
    pelvis,
    torso,
    head,
    leftUpperArm: leftArm.upper,
    leftLowerArm: leftArm.lower,
    rightUpperArm: rightArm.upper,
    rightLowerArm: rightArm.lower,
    leftUpperLeg: leftLeg.upper,
    leftLowerLeg: leftLeg.lower,
    rightUpperLeg: rightLeg.upper,
    rightLowerLeg: rightLeg.lower,
    weaponMount,
    muzzleAnchor: carbine.muzzle,
    thrusterLeft,
    thrusterRight,
    hitFlashMeshes,
    jacketMat,
    vestMat,
    pantsMat,
    accentMat,
    sunglassesMesh,
  };
}

export function createHeroRig(textures: ProceduralTextures): HeroRig {
  const root = new THREE.Group();
  const visualRoot = new THREE.Group();
  root.add(visualRoot);

  const shadowGeo = new THREE.PlaneGeometry(1.4, 1.4);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    depthWrite: false,
    opacity: 0.56,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.025;
  root.add(shadow);

  const procedural = buildHumanoidLimbs('hero');
  visualRoot.add(procedural.root);

  let glbWrapper: THREE.Group | null = null;
  let glbMixer: THREE.AnimationMixer | null = null;
  let glbActions: HeroRig['glbActions'] = {};
  let currentGlbState: GlbCharActionKey | null = null;
  let glbWeaponMount: THREE.Group | null = null;
  let glbWeaponMuzzle: THREE.Object3D | null = null;
  let glbRightHandBone: THREE.Object3D | null = null;
  let glbSkeletonDriver: SkeletonDriver | null = null;
  const _tmpVec = new THREE.Vector3();
  const _handTmp = new THREE.Vector3();
  const _actQuat = new THREE.Quaternion();
  const _actEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const _actAxis = new THREE.Vector3();
  let smoothPitch = 0;
  let smoothBank = 0;
  let smoothPivotY = 0.95;

  const rig: HeroRig = {
    root,
    visualRoot,
    procedural,
    glbWrapper,
    glbMixer,
    glbActions,
    currentGlbState,
    muzzleWorld: () => {
      if (rig.glbWrapper && rig.glbWrapper.visible) {
        if (glbWeaponMuzzle) {
          glbWeaponMuzzle.getWorldPosition(_tmpVec);
          return _tmpVec.clone();
        }
        _tmpVec.set(0.32, 0.34, 0.72);
        return rig.visualRoot.localToWorld(_tmpVec);
      }
      procedural.muzzleAnchor.getWorldPosition(_tmpVec);
      return _tmpVec.clone();
    },
    setGlbOverride: (glb: GlbAssetRegistry, heroId: HeroId = 'slimboy') => {
      // Update weapon on the procedural hero rig too
      while (procedural.weaponMount.children.length > 0) {
        procedural.weaponMount.remove(procedural.weaponMount.children[0]);
      }
      const procWeapon = buildWeaponVisual(glb, false);
      procedural.weaponMount.add(procWeapon.group);
      procedural.muzzleAnchor = procWeapon.muzzle;

      if (glbWeaponMount) {
        visualRoot.remove(glbWeaponMount);
        glbWeaponMount = null;
        glbWeaponMuzzle = null;
      }
      glbRightHandBone = null;
      glbSkeletonDriver = null;

      if (rig.glbWrapper) {
        visualRoot.remove(rig.glbWrapper);
        rig.glbWrapper = null;
        rig.glbMixer = null;
        rig.glbActions = {};
        rig.currentGlbState = null;
      }
      const heroSlot =
        heroId === 'bruce' ? 'bruce' : heroId === 'agovi' ? 'agovi' : heroId === 'kweku' ? 'kweku' : 'hero';
      const targetH = heroId === 'kweku' ? 1.94 : heroId === 'agovi' ? 1.84 : 1.85;
      const heroGlb = glb.instantiateCharacter(heroSlot, targetH);
      if (heroGlb) {
        procedural.root.visible = false;
        rig.glbWrapper = heroGlb.group;
        rig.glbMixer = heroGlb.mixer;
        rig.glbActions = heroGlb.actions;
        visualRoot.add(heroGlb.group);

        // Attach the real 3D weapon (uploaded gun model or built-in tactical carbine) so the hero never shoots from thin air!
        glbRightHandBone = findRightHandBone(heroGlb.group);
        glbSkeletonDriver = heroGlb.mixer ? null : createSkeletonDriver(heroGlb.group);
        const wMount = new THREE.Group();
        const wBuilt = buildWeaponVisual(glb, false);
        wMount.add(wBuilt.group);
        wMount.position.set(0.28, targetH * 0.66 - 0.95, 0.24);
        visualRoot.add(wMount);
        glbWeaponMount = wMount;
        glbWeaponMuzzle = wBuilt.muzzle;

        if (rig.glbActions.idle) {
          rig.glbActions.idle.play();
          rig.currentGlbState = 'idle';
        }
      } else {
        procedural.root.visible = true;
      }
    },
    applyHeroLook: (def: HeroDef) => {
      if (procedural.jacketMat) procedural.jacketMat.color.setHex(def.jacketHex);
      if (procedural.vestMat) procedural.vestMat.color.setHex(def.vestHex);
      if (procedural.pantsMat) procedural.pantsMat.color.setHex(def.pantsHex);
      if (procedural.accentMat) procedural.accentMat.color.set(def.accentHex);
      if (procedural.sunglassesMesh) procedural.sunglassesMesh.visible = def.sunglasses;
      procedural.torso.scale.set(def.shoulderScale, 1, def.shoulderScale > 1.05 ? 1.06 : 1);
    },
    updateAnimation: (input: HeroAnimInput) => {
      const {
        dt,
        time,
        state,
        horizSpeed,
        stridePhase,
        localMoveX,
        localMoveZ,
        turnRate,
        vy,
        aimPitch,
        shootKick,
        actionProgress,
        rollDirLocalX,
        rollDirLocalZ,
        squashY,
        landRatio,
        aiming,
        unarmed = false,
      } = input;

      const safeDt = Math.max(0.0001, dt);
      const speedNorm = THREE.MathUtils.clamp(horizSpeed / 7.4, 0, 1.6);
      const sprintBlend = THREE.MathUtils.clamp((horizSpeed - 7.8) / 3.6, 0, 1);
      const isRolling = state === 'roll';
      const isVaulting = state === 'vault';
      const isCrouching = state === 'crouch' || state === 'crouchWalk';
      const isGroundLocomotion = state === 'walk' || state === 'run' || state === 'sprint';

      // Contact shadow reacts cleanly to jump height, crouch, & roll footprint
      const shadowScale =
        isRolling ? 1.1 : isCrouching ? 1.08 : Math.max(0.42, 1 - Math.max(0, Math.abs(vy) * 0.025));
      shadow.scale.setScalar(shadowScale);
      shadowMat.opacity = Math.max(0.2, 0.56 - Math.max(0, Math.abs(vy) * 0.02));

      // Compute GTA SA wrapper orientation (shared by BOTH procedural rig & uploaded GLB/FBX/OBJ models!)
      let targetPivotY = 0.95;
      let targetPitch = 0;
      let targetBank = THREE.MathUtils.clamp(-turnRate * 0.045 * Math.min(1, speedNorm), -0.26, 0.26);

      if (isRolling) {
        // Full 360° tucked combat shoulder roll along roll direction!
        targetPivotY = 0.52 + Math.sin(actionProgress * Math.PI) * 0.16;
        const axisLen = Math.hypot(rollDirLocalX, rollDirLocalZ);
        const rdx = axisLen > 0.01 ? rollDirLocalX / axisLen : 0;
        const rdz = axisLen > 0.01 ? rollDirLocalZ / axisLen : 1;
        _actAxis.set(rdz, 0, -rdx).normalize();
        _actQuat.setFromAxisAngle(_actAxis, actionProgress * Math.PI * 2);
        visualRoot.quaternion.copy(_actQuat);
        smoothPitch = 0;
        smoothBank = 0;
      } else if (isVaulting) {
        const arc = Math.sin(actionProgress * Math.PI);
        targetPivotY = 0.95 + arc * 0.34;
        targetPitch = arc * 0.65;
        targetBank = arc * 0.24;
        smoothPitch = THREE.MathUtils.damp(smoothPitch, targetPitch, 18, safeDt);
        smoothBank = THREE.MathUtils.damp(smoothBank, targetBank, 18, safeDt);
        _actEuler.set(smoothPitch, 0, smoothBank);
        visualRoot.quaternion.setFromEuler(_actEuler);
      } else {
        if (state === 'sprint') {
          targetPitch = 0.18;
        } else if (isCrouching) {
          targetPitch = 0.14;
        } else if (state === 'stop') {
          targetPitch = -0.18;
        } else if (state === 'jump') {
          targetPitch = 0.08;
        } else if (state === 'land') {
          targetPitch = 0.12 * landRatio;
        } else if (isGroundLocomotion) {
          targetPitch = 0.05 * Math.min(1, speedNorm);
        }

        // Uploaded GLB/FBX/OBJ wrapper bob/crouch so static meshes never slide!
        const usesGlb = Boolean(rig.glbWrapper && rig.glbWrapper.visible);
        if (usesGlb) {
          if (isCrouching) {
            targetPivotY = 0.72 + (state === 'crouchWalk' ? Math.abs(Math.sin(stridePhase)) * 0.035 : 0);
          } else if (isGroundLocomotion) {
            const bobAmt = rig.glbMixer ? 0.02 : 0.065;
            targetPivotY = 0.95 + Math.abs(Math.sin(stridePhase)) * bobAmt * Math.min(1.2, speedNorm);
            if (!rig.glbMixer) {
              targetBank += Math.sin(stridePhase) * 0.045 * Math.min(1, speedNorm);
            }
          } else if (state === 'land') {
            targetPivotY = 0.95 - landRatio * 0.18;
          }
        } else if (state === 'land') {
          targetPivotY = 0.95 - landRatio * 0.18;
        }

        smoothPitch = THREE.MathUtils.damp(smoothPitch, targetPitch, 14, safeDt);
        smoothBank = THREE.MathUtils.damp(smoothBank, targetBank, 12, safeDt);
        _actEuler.set(smoothPitch, 0, smoothBank);
        visualRoot.quaternion.setFromEuler(_actEuler);
      }

      smoothPivotY = THREE.MathUtils.damp(smoothPivotY, targetPivotY, isRolling ? 20 : 16, safeDt);
      visualRoot.position.y = smoothPivotY;

      const invXZ = 1 / Math.sqrt(Math.max(0.5, squashY));
      visualRoot.scale.set(invXZ, squashY, invXZ);
      procedural.root.position.y = -0.95;
      if (rig.glbWrapper) rig.glbWrapper.position.y = -0.95;

      // Uploaded GLB / FBX / OBJ character path
      if (rig.glbWrapper && rig.glbWrapper.visible) {
        if (rig.glbMixer) {
          let desired: GlbCharActionKey = 'idle';
          if (state === 'death') desired = 'death';
          else if (state === 'roll') desired = rig.glbActions.roll ? 'roll' : 'jump';
          else if (state === 'vault') desired = rig.glbActions.vault ? 'vault' : 'jump';
          else if (state === 'jump') desired = 'jump';
          else if (state === 'fall') desired = rig.glbActions.fall ? 'fall' : 'jump';
          else if (state === 'sprint') desired = rig.glbActions.sprint ? 'sprint' : 'run';
          else if (state === 'run') desired = 'run';
          else if (state === 'walk' || state === 'crouchWalk') desired = rig.glbActions.walk ? 'walk' : 'run';
          else if (state === 'shoot') desired = rig.glbActions.shoot ? 'shoot' : 'idle';

          if (desired !== rig.currentGlbState) {
            const prev = rig.currentGlbState ? rig.glbActions[rig.currentGlbState] : undefined;
            const next = rig.glbActions[desired] ?? rig.glbActions.run ?? rig.glbActions.idle;
            if (next && next !== prev) {
              next.reset().fadeIn(0.1).play();
              if (prev) prev.fadeOut(0.1);
            }
            rig.currentGlbState = desired;
          }

          const curAct = rig.currentGlbState ? rig.glbActions[rig.currentGlbState] : undefined;
          if (curAct) {
            if (desired === 'walk' || desired === 'run' || desired === 'sprint') {
              const rate = THREE.MathUtils.clamp(horizSpeed / (desired === 'sprint' ? 10.5 : 6.8), 0.45, 1.55);
              curAct.setEffectiveTimeScale(rate);
            } else {
              curAct.setEffectiveTimeScale(1.0);
            }
          }
          rig.glbMixer.update(dt);
        } else if (glbSkeletonDriver) {
          glbSkeletonDriver.poseHero(state, time, horizSpeed, stridePhase, vy, aimPitch, shootKick, aiming, unarmed);
        }

        // Keep attached weapon hidden during the calm story intro, otherwise locked to right hand!
        if (glbWeaponMount) {
          glbWeaponMount.visible = !unarmed;
          if (!unarmed && glbRightHandBone) {
            visualRoot.updateMatrixWorld(true);
            glbRightHandBone.getWorldPosition(_handTmp);
            visualRoot.worldToLocal(_handTmp);
            glbWeaponMount.position.set(
              THREE.MathUtils.clamp(_handTmp.x, -0.55, 0.65),
              THREE.MathUtils.clamp(_handTmp.y, -0.35, 0.72),
              THREE.MathUtils.clamp(_handTmp.z + 0.08, -0.2, 0.55)
            );
          } else {
            const crouchDrop = isCrouching ? -0.22 : 0;
            const aimFwd = aiming || shootKick > 0.04 ? 0.28 : 0.2;
            const sway = isGroundLocomotion ? Math.sin(stridePhase) * 0.035 : 0;
            glbWeaponMount.position.set(0.28, 0.28 + crouchDrop + sway, aimFwd - shootKick * 0.08);
          }
          const clampedAim = THREE.MathUtils.clamp(aimPitch, -0.65, 0.65);
          const lowReady = aiming || shootKick > 0.04 ? 0 : 0.14;
          glbWeaponMount.rotation.x = THREE.MathUtils.damp(
            glbWeaponMount.rotation.x,
            -clampedAim + lowReady - shootKick * 0.16,
            18,
            safeDt
          );
          glbWeaponMount.rotation.y = 0;
          glbWeaponMount.rotation.z = 0;
        }
        return;
      }

      // Procedural Modern Human Rig Animation (distance-locked, zero sliding!)
      const p = procedural;
      p.weaponMount.visible = !unarmed;
      const runFactor = THREE.MathUtils.clamp(horizSpeed / 7.4, 0, 1.45);
      const stride = stridePhase;
      const strafeDir = aiming ? THREE.MathUtils.clamp(localMoveX, -1, 1) : 0;
      const backpedal = aiming && localMoveZ < -0.25 ? -1 : 1;

      if (state === 'death') {
        p.pelvis.position.y = THREE.MathUtils.damp(p.pelvis.position.y, 0.22, 8, safeDt);
        p.pelvis.rotation.x = THREE.MathUtils.damp(p.pelvis.rotation.x, -1.42, 7, safeDt);
        p.torso.rotation.x = THREE.MathUtils.damp(p.torso.rotation.x, 0.1, 7, safeDt);
        p.leftUpperArm.rotation.x = THREE.MathUtils.damp(p.leftUpperArm.rotation.x, -2.4, 7, safeDt);
        p.rightUpperArm.rotation.x = THREE.MathUtils.damp(p.rightUpperArm.rotation.x, -2.1, 7, safeDt);
        p.leftUpperLeg.rotation.x = THREE.MathUtils.damp(p.leftUpperLeg.rotation.x, 0.2, 7, safeDt);
        p.rightUpperLeg.rotation.x = THREE.MathUtils.damp(p.rightUpperLeg.rotation.x, -0.3, 7, safeDt);
        return;
      }

      p.pelvis.rotation.x = THREE.MathUtils.damp(p.pelvis.rotation.x, 0, 14, safeDt);
      p.pelvis.rotation.z = THREE.MathUtils.damp(
        p.pelvis.rotation.z,
        isGroundLocomotion ? Math.sin(stride) * 0.045 * Math.min(1, runFactor) : 0,
        14,
        safeDt
      );

      if (isRolling) {
        // Tight tucked shoulder-roll ball posture!
        p.pelvis.position.y = THREE.MathUtils.damp(p.pelvis.position.y, 0.86, 20, safeDt);
        p.torso.rotation.x = THREE.MathUtils.damp(p.torso.rotation.x, 0.72, 20, safeDt);
        p.torso.rotation.y = THREE.MathUtils.damp(p.torso.rotation.y, 0.35, 18, safeDt);
        p.head.rotation.x = THREE.MathUtils.damp(p.head.rotation.x, 0.55, 18, safeDt);
        p.leftUpperLeg.rotation.x = THREE.MathUtils.damp(p.leftUpperLeg.rotation.x, -1.65, 22, safeDt);
        p.leftLowerLeg.rotation.x = THREE.MathUtils.damp(p.leftLowerLeg.rotation.x, 2.0, 22, safeDt);
        p.rightUpperLeg.rotation.x = THREE.MathUtils.damp(p.rightUpperLeg.rotation.x, -1.5, 22, safeDt);
        p.rightLowerLeg.rotation.x = THREE.MathUtils.damp(p.rightLowerLeg.rotation.x, 1.9, 22, safeDt);
        p.leftUpperArm.rotation.x = THREE.MathUtils.damp(p.leftUpperArm.rotation.x, -1.25, 20, safeDt);
        p.leftLowerArm.rotation.x = THREE.MathUtils.damp(p.leftLowerArm.rotation.x, -1.4, 20, safeDt);
        p.rightUpperArm.rotation.x = THREE.MathUtils.damp(p.rightUpperArm.rotation.x, -1.1, 20, safeDt);
        p.rightLowerArm.rotation.x = THREE.MathUtils.damp(p.rightLowerArm.rotation.x, -1.1, 20, safeDt);
        return;
      }

      if (isVaulting) {
        const arc = Math.sin(actionProgress * Math.PI);
        p.pelvis.position.y = THREE.MathUtils.damp(p.pelvis.position.y, 0.92, 16, safeDt);
        p.torso.rotation.x = THREE.MathUtils.damp(p.torso.rotation.x, 0.42 * arc, 16, safeDt);
        p.leftUpperLeg.rotation.x = THREE.MathUtils.damp(p.leftUpperLeg.rotation.x, -1.25 * arc, 18, safeDt);
        p.leftLowerLeg.rotation.x = THREE.MathUtils.damp(p.leftLowerLeg.rotation.x, 1.55 * arc, 18, safeDt);
        p.rightUpperLeg.rotation.x = THREE.MathUtils.damp(p.rightUpperLeg.rotation.x, -0.75 * arc, 18, safeDt);
        p.rightLowerLeg.rotation.x = THREE.MathUtils.damp(p.rightLowerLeg.rotation.x, 1.4 * arc, 18, safeDt);
        p.leftUpperArm.rotation.x = THREE.MathUtils.damp(p.leftUpperArm.rotation.x, -0.25, 18, safeDt);
        p.leftLowerArm.rotation.x = THREE.MathUtils.damp(p.leftLowerArm.rotation.x, -0.3, 18, safeDt);
      } else if (isCrouching) {
        // Low tactical GTA SA crouch & crouch-walk!
        const cw = state === 'crouchWalk' ? Math.sin(stride) : 0;
        const bob = state === 'crouchWalk' ? Math.abs(cw) * 0.04 : 0;
        p.pelvis.position.y = THREE.MathUtils.damp(p.pelvis.position.y, 0.56 + bob, 16, safeDt);
        p.torso.rotation.x = THREE.MathUtils.damp(p.torso.rotation.x, 0.28, 14, safeDt);
        p.torso.rotation.y = THREE.MathUtils.damp(p.torso.rotation.y, aiming ? 0.14 : cw * 0.08, 12, safeDt);
        p.leftUpperLeg.rotation.x = THREE.MathUtils.damp(p.leftUpperLeg.rotation.x, -1.05 + cw * 0.42, 16, safeDt);
        p.leftLowerLeg.rotation.x = THREE.MathUtils.damp(p.leftLowerLeg.rotation.x, 1.45 - Math.max(0, cw) * 0.3, 16, safeDt);
        p.rightUpperLeg.rotation.x = THREE.MathUtils.damp(p.rightUpperLeg.rotation.x, -0.78 - cw * 0.42, 16, safeDt);
        p.rightLowerLeg.rotation.x = THREE.MathUtils.damp(p.rightLowerLeg.rotation.x, 1.25 + Math.max(0, cw) * 0.3, 16, safeDt);
      } else if (state === 'jump' || state === 'fall') {
        const rising = vy > 0;
        p.pelvis.position.y = THREE.MathUtils.damp(p.pelvis.position.y, rising ? 0.93 : 0.88, 12, safeDt);
        p.torso.rotation.x = THREE.MathUtils.damp(p.torso.rotation.x, rising ? 0.2 : -0.06, 12, safeDt);
        p.torso.rotation.y = THREE.MathUtils.damp(p.torso.rotation.y, 0, 10, safeDt);
        p.leftUpperLeg.rotation.x = THREE.MathUtils.damp(p.leftUpperLeg.rotation.x, rising ? -1.05 : -0.45, 12, safeDt);
        p.leftLowerLeg.rotation.x = THREE.MathUtils.damp(p.leftLowerLeg.rotation.x, rising ? 1.25 : 0.65, 12, safeDt);
        p.rightUpperLeg.rotation.x = THREE.MathUtils.damp(p.rightUpperLeg.rotation.x, rising ? 0.35 : -0.72, 12, safeDt);
        p.rightLowerLeg.rotation.x = THREE.MathUtils.damp(p.rightLowerLeg.rotation.x, rising ? 0.55 : 0.95, 12, safeDt);
        p.leftUpperLeg.rotation.z = THREE.MathUtils.damp(p.leftUpperLeg.rotation.z, 0.05, 10, safeDt);
        p.rightUpperLeg.rotation.z = THREE.MathUtils.damp(p.rightUpperLeg.rotation.z, -0.05, 10, safeDt);
      } else if (state === 'land') {
        const crouch = 0.22 * landRatio;
        p.pelvis.position.y = THREE.MathUtils.damp(p.pelvis.position.y, 0.88 - crouch, 22, safeDt);
        p.torso.rotation.x = THREE.MathUtils.damp(p.torso.rotation.x, 0.28 * landRatio, 18, safeDt);
        p.leftUpperLeg.rotation.x = THREE.MathUtils.damp(p.leftUpperLeg.rotation.x, -0.58 * landRatio, 20, safeDt);
        p.rightUpperLeg.rotation.x = THREE.MathUtils.damp(p.rightUpperLeg.rotation.x, -0.48 * landRatio, 20, safeDt);
        p.leftLowerLeg.rotation.x = THREE.MathUtils.damp(p.leftLowerLeg.rotation.x, 1.05 * landRatio, 20, safeDt);
        p.rightLowerLeg.rotation.x = THREE.MathUtils.damp(p.rightLowerLeg.rotation.x, 0.95 * landRatio, 20, safeDt);
      } else if (state === 'stop') {
        p.pelvis.position.y = THREE.MathUtils.damp(p.pelvis.position.y, 0.78, 18, safeDt);
        p.torso.rotation.x = THREE.MathUtils.damp(p.torso.rotation.x, -0.22, 16, safeDt);
        p.torso.rotation.y = THREE.MathUtils.damp(p.torso.rotation.y, 0.22, 14, safeDt);
        p.leftUpperLeg.rotation.x = THREE.MathUtils.damp(p.leftUpperLeg.rotation.x, -0.52, 18, safeDt);
        p.leftLowerLeg.rotation.x = THREE.MathUtils.damp(p.leftLowerLeg.rotation.x, 0.18, 18, safeDt);
        p.rightUpperLeg.rotation.x = THREE.MathUtils.damp(p.rightUpperLeg.rotation.x, 0.42, 18, safeDt);
        p.rightLowerLeg.rotation.x = THREE.MathUtils.damp(p.rightLowerLeg.rotation.x, 0.65, 18, safeDt);
      } else if (isGroundLocomotion && horizSpeed > 0.35) {
        const amp = THREE.MathUtils.clamp(0.55 + runFactor * 0.42 + sprintBlend * 0.22, 0.35, 1.18);
        const bob = Math.abs(Math.sin(stride)) * (0.075 + sprintBlend * 0.045) * Math.min(1, runFactor);
        p.pelvis.position.y = 0.85 + bob;
        const leanFwd = 0.08 + runFactor * 0.16 + sprintBlend * 0.2;
        p.torso.rotation.x = THREE.MathUtils.damp(p.torso.rotation.x, leanFwd, 12, safeDt);
        p.torso.rotation.y = THREE.MathUtils.damp(
          p.torso.rotation.y,
          Math.sin(stride) * (0.1 + sprintBlend * 0.08) * Math.min(1, runFactor),
          14,
          safeDt
        );
        const sCycle = stride * backpedal;
        const legSwing = Math.sin(sCycle) * amp;
        p.leftUpperLeg.rotation.x = legSwing;
        p.rightUpperLeg.rotation.x = -legSwing;
        const kneeMax = 0.85 + sprintBlend * 0.48;
        p.leftLowerLeg.rotation.x = Math.max(0.05, -Math.sin(sCycle - 0.65)) * kneeMax;
        p.rightLowerLeg.rotation.x = Math.max(0.05, Math.sin(sCycle - 0.65)) * kneeMax;

        // Lateral leg swing when strafing while aiming
        const sideSwing = Math.sin(stride) * 0.26 * strafeDir;
        p.leftUpperLeg.rotation.z = THREE.MathUtils.damp(p.leftUpperLeg.rotation.z, sideSwing, 14, safeDt);
        p.rightUpperLeg.rotation.z = THREE.MathUtils.damp(p.rightUpperLeg.rotation.z, -sideSwing, 14, safeDt);
      } else {
        const breath = Math.sin(time * 2.2) * 0.018;
        p.pelvis.position.y = THREE.MathUtils.damp(p.pelvis.position.y, 0.88 + breath, 12, safeDt);
        p.torso.rotation.x = THREE.MathUtils.damp(p.torso.rotation.x, 0.03 + breath * 0.5, 10, safeDt);
        p.torso.rotation.y = THREE.MathUtils.damp(p.torso.rotation.y, aiming ? 0.14 : 0.06, 8, safeDt);
        p.leftUpperLeg.rotation.x = THREE.MathUtils.damp(p.leftUpperLeg.rotation.x, -0.06, 12, safeDt);
        p.rightUpperLeg.rotation.x = THREE.MathUtils.damp(p.rightUpperLeg.rotation.x, 0.08, 12, safeDt);
        p.leftLowerLeg.rotation.x = THREE.MathUtils.damp(p.leftLowerLeg.rotation.x, 0.1, 12, safeDt);
        p.rightLowerLeg.rotation.x = THREE.MathUtils.damp(p.rightLowerLeg.rotation.x, 0.06, 12, safeDt);
        p.leftUpperLeg.rotation.z = THREE.MathUtils.damp(p.leftUpperLeg.rotation.z, 0.04, 12, safeDt);
        p.rightUpperLeg.rotation.z = THREE.MathUtils.damp(p.rightUpperLeg.rotation.z, -0.04, 12, safeDt);
      }

      const clampedPitch = THREE.MathUtils.clamp(aimPitch, -0.65, 0.65);
      p.head.rotation.x = THREE.MathUtils.damp(
        p.head.rotation.x,
        aiming ? -clampedPitch * 0.55 : state === 'sprint' ? -0.18 : 0,
        12,
        safeDt
      );
      p.head.rotation.y = THREE.MathUtils.damp(p.head.rotation.y, aiming && state === 'idle' ? -0.1 : 0, 10, safeDt);

      const recoilLift = shootKick * 0.28;
      if (aiming || shootKick > 0.04) {
        // Raised two-hand tactical aiming posture
        p.rightUpperArm.rotation.x = THREE.MathUtils.damp(
          p.rightUpperArm.rotation.x,
          -Math.PI * 0.48 - clampedPitch * 0.85 - recoilLift,
          18,
          safeDt
        );
        p.rightUpperArm.rotation.y = -0.1;
        p.rightLowerArm.rotation.x = -0.12 - shootKick * 0.12;
        p.weaponMount.position.z = 0.09 - shootKick * 0.08;

        p.leftUpperArm.rotation.x = THREE.MathUtils.damp(
          p.leftUpperArm.rotation.x,
          -Math.PI * 0.44 - clampedPitch * 0.7 - recoilLift * 0.6,
          18,
          safeDt
        );
        p.leftUpperArm.rotation.y = 0.44;
        p.leftLowerArm.rotation.x = -0.4;
      } else if (isGroundLocomotion && horizSpeed > 0.35) {
        // Natural athletic GTA SA arm pumping while jogging/sprinting (carbine carried low-ready!)
        const armAmp = 0.52 + sprintBlend * 0.58;
        p.leftUpperArm.rotation.x = -Math.sin(stride) * armAmp;
        p.leftUpperArm.rotation.y = 0.08;
        p.leftLowerArm.rotation.x = -0.45 - sprintBlend * 0.52;

        p.rightUpperArm.rotation.x = THREE.MathUtils.damp(
          p.rightUpperArm.rotation.x,
          Math.sin(stride) * armAmp * 0.55 - 0.32,
          14,
          safeDt
        );
        p.rightUpperArm.rotation.y = -0.05;
        p.rightLowerArm.rotation.x = -0.48;
      } else if (state === 'jump' || state === 'fall') {
        // Arms swing outward for mid-air balance!
        p.leftUpperArm.rotation.x = THREE.MathUtils.damp(p.leftUpperArm.rotation.x, vy > 0 ? -1.1 : -0.65, 12, safeDt);
        p.leftUpperArm.rotation.y = 0.25;
        p.leftLowerArm.rotation.x = -0.5;
        p.rightUpperArm.rotation.x = THREE.MathUtils.damp(p.rightUpperArm.rotation.x, -0.75, 12, safeDt);
        p.rightLowerArm.rotation.x = -0.45;
      } else {
        // Relaxed tactical low-ready idle stance
        p.rightUpperArm.rotation.x = THREE.MathUtils.damp(p.rightUpperArm.rotation.x, -0.46, 10, safeDt);
        p.rightUpperArm.rotation.y = -0.14;
        p.rightLowerArm.rotation.x = -0.58;
        p.leftUpperArm.rotation.x = THREE.MathUtils.damp(p.leftUpperArm.rotation.x, -0.22, 10, safeDt);
        p.leftUpperArm.rotation.y = THREE.MathUtils.damp(p.leftUpperArm.rotation.y, 0.22, 10, safeDt);
        p.leftLowerArm.rotation.x = THREE.MathUtils.damp(p.leftLowerArm.rotation.x, -0.35, 10, safeDt);
      }
    },
  };

  return rig;
}

export interface EnemyVisualRig {
  root: THREE.Group;
  procedural: ArticulatedLimbs;
  appearance: EnemyAppearance;
  glbWrapper: THREE.Group | null;
  glbMixer: THREE.AnimationMixer | null;
  glbActions: Partial<Record<GlbCharActionKey, THREE.AnimationAction>>;
  hitFlashMaterials: Map<THREE.Mesh, THREE.Material>;
  flashWhiteMat: THREE.MeshBasicMaterial;
  telegraphLine: THREE.Line;
  muzzleWorld: () => THREE.Vector3;
  setHitFlash: (active: boolean) => void;
  updateAnimation: (dt: number, time: number, speed: number, windupRatio: number, recoil: number) => void;
}

const _sharedFlashMat = new THREE.MeshBasicMaterial({ color: 0xfff5e0 });

export const BOSS_RAXEN_APPEARANCE: EnemyAppearance = {
  skinHex: 0x4f2f1e,
  jacketHex: 0x16181c, // armored black field coat
  vestHex: 0x2d1d1c,   // dark crimson-tinted heavy rig
  pantsHex: 0x1e2126,  // tactical black cargo pants
  bootHex: 0x0e0f11,   // heavy combat boots
  accentHex: 0xe63932, // bright Black Crown crimson trim
  headgear: 'cap',
};

export function createEnemyVisualRig(
  glb: GlbAssetRegistry,
  textures: ProceduralTextures,
  variantIndex = 0,
  isBoss = false
): EnemyVisualRig {
  const root = new THREE.Group();
  const appearance = isBoss
    ? BOSS_RAXEN_APPEARANCE
    : ENEMY_APPEARANCES[variantIndex % ENEMY_APPEARANCES.length];

  const shadowGeo = new THREE.PlaneGeometry(isBoss ? 1.75 : 1.36, isBoss ? 1.75 : 1.36);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: isBoss ? 0.68 : 0.52,
    })
  );
  shadow.position.y = 0.025;
  root.add(shadow);

  const procedural = buildHumanoidLimbs('enemy', appearance);
  procedural.root.position.y = 0;
  if (isBoss) {
    procedural.root.scale.set(1.16, 1.12, 1.16);
  }
  root.add(procedural.root);

  // Swap procedural enemy weapon if user uploaded a custom weapon model
  while (procedural.weaponMount.children.length > 0) {
    procedural.weaponMount.remove(procedural.weaponMount.children[0]);
  }
  const procEnemyWeapon = buildWeaponVisual(glb, true);
  procedural.weaponMount.add(procEnemyWeapon.group);
  procedural.muzzleAnchor = procEnemyWeapon.muzzle;

  const hitFlashMaterials = new Map<THREE.Mesh, THREE.Material>();
  procedural.hitFlashMeshes.forEach((m) => {
    hitFlashMaterials.set(m, m.material as THREE.Material);
  });

  // Use uploaded human enemy GLB if present
  let glbWrapper: THREE.Group | null = null;
  let glbMixer: THREE.AnimationMixer | null = null;
  let glbActions: EnemyVisualRig['glbActions'] = {};
  let glbWeaponMount: THREE.Group | null = null;
  let glbWeaponMuzzle: THREE.Object3D | null = null;
  let glbRightHandBone: THREE.Object3D | null = null;
  let glbSkeletonDriver: SkeletonDriver | null = null;
  const enemyHeight = isBoss ? 2.12 : 1.88;
  const glbEnemy = glb.instantiateCharacter(isBoss ? 'boss' : 'enemy', enemyHeight, variantIndex);
  if (glbEnemy) {
    procedural.root.visible = false;
    glbWrapper = glbEnemy.group;
    glbMixer = glbEnemy.mixer;
    glbActions = glbEnemy.actions;
    root.add(glbWrapper);

    // Attach real 3D weapon (uploaded gun model or built-in tactical carbine) so enemies never shoot from thin air!
    glbRightHandBone = findRightHandBone(glbEnemy.group);
    glbSkeletonDriver = glbEnemy.mixer ? null : createSkeletonDriver(glbEnemy.group);
    const wMount = new THREE.Group();
    const wBuilt = buildWeaponVisual(glb, true);
    wMount.add(wBuilt.group);
    wMount.position.set(0.28, enemyHeight * 0.66, 0.22);
    if (isBoss) wMount.scale.setScalar(1.1);
    root.add(wMount);
    glbWeaponMount = wMount;
    glbWeaponMuzzle = wBuilt.muzzle;

    if (glbActions.idle) glbActions.idle.play();
    glbWrapper.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        const m = c as THREE.Mesh;
        hitFlashMaterials.set(m, m.material as THREE.Material);
      }
    });
  }

  const lineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]);
  const lineMat = new THREE.LineBasicMaterial({ color: 0xff3b3b, transparent: true, opacity: 0.0 });
  const telegraphLine = new THREE.Line(lineGeo, lineMat);
  telegraphLine.frustumCulled = false;

  const _muzzleTmp = new THREE.Vector3();
  const _handTmp = new THREE.Vector3();

  return {
    root,
    procedural,
    appearance,
    glbWrapper,
    glbMixer,
    glbActions,
    hitFlashMaterials,
    flashWhiteMat: _sharedFlashMat,
    telegraphLine,
    muzzleWorld: () => {
      if (glbWrapper && glbWrapper.visible) {
        if (glbWeaponMuzzle) {
          glbWeaponMuzzle.getWorldPosition(_muzzleTmp);
          return _muzzleTmp.clone();
        }
        _muzzleTmp.set(0.28, 1.28, 0.7);
        return root.localToWorld(_muzzleTmp);
      }
      procedural.muzzleAnchor.getWorldPosition(_muzzleTmp);
      return _muzzleTmp.clone();
    },
    setHitFlash: (active: boolean) => {
      hitFlashMaterials.forEach((origMat, mesh) => {
        mesh.material = active ? _sharedFlashMat : origMat;
      });
    },
    updateAnimation: (dt, time, speed, windupRatio, recoil) => {
      if (glbWrapper && glbWrapper.visible) {
        if (glbMixer) {
          const desired = speed > 0.3 ? 'run' : 'idle';
          const a = glbActions[desired] ?? glbActions.idle;
          if (a && !a.isRunning()) {
            Object.values(glbActions).forEach((act) => act?.fadeOut(0.15));
            a.reset().fadeIn(0.15).play();
          }
          glbMixer.update(dt);
        } else if (glbSkeletonDriver) {
          glbSkeletonDriver.poseEnemy(time, speed, windupRatio, recoil);
        }
        if (glbWeaponMount) {
          if (glbRightHandBone) {
            root.updateMatrixWorld(true);
            glbRightHandBone.getWorldPosition(_handTmp);
            root.worldToLocal(_handTmp);
            glbWeaponMount.position.set(
              THREE.MathUtils.clamp(_handTmp.x, -0.6, 0.68),
              THREE.MathUtils.clamp(_handTmp.y, enemyHeight * 0.32, enemyHeight * 0.85),
              THREE.MathUtils.clamp(_handTmp.z + 0.08, -0.2, 0.58)
            );
          } else {
            const bob = speed > 0.3 ? Math.abs(Math.sin(time * 8.5)) * 0.04 : 0;
            glbWeaponMount.position.set(0.28, enemyHeight * 0.66 + bob, 0.22 - recoil * 0.08);
          }
          const raise = windupRatio > 0 ? 0 : 0.14;
          glbWeaponMount.rotation.x = THREE.MathUtils.damp(glbWeaponMount.rotation.x, raise - recoil * 0.22, 12, dt);
        }
        return;
      }

      const p = procedural;
      const runFactor = THREE.MathUtils.clamp(speed / 4.2, 0, 1);
      const stride = time * 8.5;

      p.pelvis.position.y = 0.88 + Math.abs(Math.sin(stride)) * 0.055 * runFactor;
      p.torso.rotation.x = 0.08 * runFactor + windupRatio * 0.14 - recoil * 0.18;
      p.torso.rotation.y = windupRatio > 0 ? 0.05 : Math.sin(time * 1.4) * 0.08;

      const legSwing = Math.sin(stride) * 0.68 * runFactor;
      p.leftUpperLeg.rotation.x = legSwing;
      p.rightUpperLeg.rotation.x = -legSwing;
      p.leftLowerLeg.rotation.x = Math.max(0, -Math.sin(stride - 0.5)) * 0.7 * runFactor;
      p.rightLowerLeg.rotation.x = Math.max(0, Math.sin(stride - 0.5)) * 0.7 * runFactor;

      const aimRaise = windupRatio > 0 ? -Math.PI * 0.48 : -Math.PI * 0.38;
      p.rightUpperArm.rotation.x = THREE.MathUtils.damp(p.rightUpperArm.rotation.x, aimRaise - recoil * 0.25, 10, dt);
      p.leftUpperArm.rotation.x = THREE.MathUtils.damp(p.leftUpperArm.rotation.x, -Math.PI * 0.36, 10, dt);
      p.leftUpperArm.rotation.y = 0.34;
    },
  };
}

/**
 * Accra Market lanes, concrete stall decks, ramps, balconies & plaster boundary walls.
 */
export function buildPlatformMesh(def: PlatformDef, textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();
  group.position.set(def.x, def.y, def.z);
  group.rotation.set(def.rotX ?? 0, def.rotY ?? 0, def.rotZ ?? 0);

  if (def.kind === 'ground' && def.id === 'ground') {
    const mat = new THREE.MeshStandardMaterial({
      map: textures.deckAlbedo,
      bumpMap: textures.deckBump,
      bumpScale: 0.05,
      roughness: 0.92,
      metalness: 0.02,
      color: def.color ?? 0x9b8672,
    });
    textures.deckAlbedo.repeat.set(12, 12);
    textures.deckBump.repeat.set(12, 12);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(def.w, def.h, def.d), mat);
    mesh.receiveShadow = true;
    group.add(mesh);

    // Subtle dusty laterite road edge curb stripes marking the main market alley
    const curbMat = makeMat(0xb67a4e, 0.9, 0.02, {
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const laneL = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 22), curbMat);
    laneL.rotation.x = -Math.PI / 2;
    laneL.position.set(-2.6, def.h * 0.5 + 0.014, 11.5);
    laneL.receiveShadow = true;
    group.add(laneL);

    const laneR = laneL.clone();
    laneR.position.x = 2.6;
    group.add(laneR);
    return group;
  }

  // Painted plaster concrete decks / ramps / market perimeter walls
  const isWall = def.id.startsWith('wall_');
  const baseMat = new THREE.MeshStandardMaterial({
    map: isWall ? textures.stuccoAlbedo : textures.panelAlbedo,
    color: def.color ?? 0xc6ae8e,
    roughness: 0.88,
    metalness: 0.03,
    flatShading: true,
  });

  const mainMesh = new THREE.Mesh(new THREE.BoxGeometry(def.w, def.h, def.d), baseMat);
  mainMesh.castShadow = true;
  mainMesh.receiveShadow = true;
  group.add(mainMesh);

  if (def.trimColor) {
    const trimMat = makeMat(def.trimColor, 0.72, 0.08);
    const edgeH = Math.min(0.24, def.h * 0.28);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(def.w + 0.14, edgeH, def.d + 0.14), trimMat);
    collar.position.y = def.h * 0.5 - edgeH * 0.55;
    collar.receiveShadow = true;
    collar.castShadow = true;
    group.add(collar);
  }

  if (def.kind === 'ramp') {
    const curbMat = makeMat(0x5b4636, 0.86, 0.05);
    const curbGeo = new THREE.BoxGeometry(0.2, 0.26, def.d);
    const cL = new THREE.Mesh(curbGeo, curbMat);
    cL.position.set(-def.w * 0.5 + 0.11, def.h * 0.5 + 0.09, 0);
    cL.castShadow = true;
    group.add(cL);
    const cR = cL.clone();
    cR.position.x = def.w * 0.5 - 0.11;
    group.add(cR);
  }

  if (def.kind === 'catwalk') {
    // Market upper balcony support posts & timber railings along back edge
    const postMat = makeMat(0x6e4f35, 0.88, 0.04);
    for (const sx of [-def.w * 0.36, -def.w * 0.12, def.w * 0.12, def.w * 0.36]) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, def.h, 6), postMat);
      s.position.set(sx, -0.05, 2.4);
      s.castShadow = true;
      group.add(s);
    }
  }

  return group;
}

/**
 * Composite Accra Market cover props: wooden produce crates, concrete lane barriers, arcade columns
 * (and live GLB overrides when uploaded!).
 */
export function buildPropMesh(
  def: PropDef,
  textures: ProceduralTextures,
  glb: GlbAssetRegistry
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(def.x, def.y, def.z);
  group.rotation.y = def.rotY ?? 0;

  const customGlb = glb.instantiateProp(def.kind, def.w, def.h, def.d);
  if (customGlb) {
    group.add(customGlb);
    return group;
  }

  if (def.kind === 'cover') {
    // Sun-baked concrete lane barrier with painted terracotta/amber market stripe
    const concMat = makeMat(0xb6a58e, 0.9, 0.03);
    const baseMat = makeMat(0x7c6855, 0.92, 0.02);
    const hazardMat = new THREE.MeshStandardMaterial({
      map: textures.hazardAlbedo,
      roughness: 0.72,
      metalness: 0.08,
    });

    const shape = makeRoundedRectShape(def.w, def.h * 0.82, 0.12);
    const extrude = new THREE.ExtrudeGeometry(shape, {
      depth: def.d * 0.62,
      bevelEnabled: true,
      bevelThickness: def.d * 0.14,
      bevelSize: 0.05,
      bevelSegments: 1,
    });
    extrude.center();
    const shield = new THREE.Mesh(extrude, concMat);
    shield.position.y = def.h * 0.54;
    shield.castShadow = true;
    shield.receiveShadow = true;
    group.add(shield);

    const footGeo = new THREE.BoxGeometry(def.w * 0.25, def.h * 0.2, def.d * 1.15);
    const fL = new THREE.Mesh(footGeo, baseMat);
    fL.position.set(-def.w * 0.34, def.h * 0.1, 0);
    fL.castShadow = true;
    group.add(fL);
    const fR = fL.clone();
    fR.position.x = def.w * 0.34;
    group.add(fR);

    const band = new THREE.Mesh(new THREE.BoxGeometry(def.w * 0.86, 0.16, def.d * 0.94), hazardMat);
    band.position.y = def.h * 0.72;
    group.add(band);
    return group;
  }

  if (def.kind === 'pillar') {
    // Painted plaster market arcade column with steel awning bracket & warm lantern top
    const plasterMat = makeMat(0xd9c2a2, 0.88, 0.02);
    const baseMat = makeMat(0x9a5838, 0.84, 0.05);
    const metalMat = makeMat(0x3a4046, 0.45, 0.65);
    const lampMat = makeMat(0xffd28a, 0.25, 0.1, {
      emissive: new THREE.Color(0xf59e0b),
      emissiveIntensity: 0.9,
    });

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(def.w * 1.05, 0.85, def.d * 1.05), baseMat);
    plinth.position.y = 0.425;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    group.add(plinth);

    const shaft = new THREE.Mesh(new THREE.BoxGeometry(def.w * 0.76, def.h - 1.1, def.d * 0.76), plasterMat);
    shaft.position.y = 0.85 + (def.h - 1.1) * 0.5;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    group.add(shaft);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(def.w * 0.98, 0.28, def.d * 0.98), metalMat);
    cap.position.y = def.h - 0.14;
    cap.castShadow = true;
    group.add(cap);

    const lamp = new THREE.Mesh(new THREE.BoxGeometry(def.w * 0.42, 0.22, def.d * 0.42), lampMat);
    lamp.position.y = def.h + 0.12;
    group.add(lamp);
    return group;
  }

  // Slatted wooden market cargo crate (with timber trim & painted corner stencil)
  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.crateWoodAlbedo,
    roughness: 0.88,
    metalness: 0.03,
    flatShading: true,
  });
  const trimMat = makeMat(0x5e3e22, 0.92, 0.02);

  const body = new THREE.Mesh(new THREE.BoxGeometry(def.w, def.h, def.d), woodMat);
  body.position.y = def.h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const b1 = new THREE.Mesh(new THREE.BoxGeometry(def.w + 0.06, 0.1, def.d + 0.06), trimMat);
  b1.position.y = def.h * 0.14;
  group.add(b1);
  const b2 = b1.clone();
  b2.position.y = def.h * 0.88;
  group.add(b2);

  // Small produce basket or cloth sack resting flush on top of alternate crates for market flavor
  if ((Math.round(def.x * 10 + def.z * 7) & 1) === 0) {
    const basketMat = makeMat(0xc8462f, 0.8, 0.04);
    const tub = new THREE.Mesh(new THREE.CylinderGeometry(def.w * 0.28, def.w * 0.22, 0.18, 7), basketMat);
    tub.position.set(def.w * 0.14, def.h + 0.09, -def.d * 0.1);
    tub.castShadow = true;
    group.add(tub);
  }

  return group;
}

/**
 * Composite Accra Market Stall: timber frame, painted counter, stacked produce/goods,
 * striped canvas awning OR corrugated zinc roof!
 */
export function buildMarketStallMesh(def: MarketStallDef, textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  g.position.set(def.x, def.y, def.z);
  g.rotation.y = def.rotY;

  const woodMat = makeMat(0x6e4b2e, 0.9, 0.03);
  const counterMat = makeMat(def.accentColor, 0.78, 0.04);
  const tableTopMat = makeMat(0x9b724a, 0.84, 0.02);

  // 4 timber framing posts
  const postGeo = new THREE.BoxGeometry(0.16, def.h, 0.16);
  for (const sx of [-def.w * 0.46, def.w * 0.46]) {
    for (const sz of [-def.d * 0.44, def.d * 0.44]) {
      const p = new THREE.Mesh(postGeo, woodMat);
      p.position.set(sx, def.h * 0.5 + (sz < 0 ? 0.16 : 0), sz);
      p.scale.y = sz < 0 ? 1.12 : 1.0;
      p.castShadow = true;
      p.receiveShadow = true;
      g.add(p);
    }
  }

  // Front wooden counter / stall display table
  const counter = new THREE.Mesh(new THREE.BoxGeometry(def.w * 0.92, 0.92, def.d * 0.44), counterMat);
  counter.position.set(0, 0.46, def.d * 0.24);
  counter.castShadow = true;
  counter.receiveShadow = true;
  g.add(counter);

  const top = new THREE.Mesh(new THREE.BoxGeometry(def.w * 0.98, 0.1, def.d * 0.54), tableTopMat);
  top.position.set(0, 0.95, def.d * 0.24);
  top.castShadow = true;
  top.receiveShadow = true;
  g.add(top);

  // Stacked market goods on the counter (plantains/tomatoes/fabric bolts/enamel bowls!)
  const goodColors = [0xd94832, 0xe8a82e, 0x3b7a52, 0x26658c, 0xc8742a, 0xefe2c6];
  for (let i = 0; i < 5; i++) {
    const col = goodColors[(i + def.id.length) % goodColors.length];
    const gx = -def.w * 0.36 + i * (def.w * 0.18);
    if (i % 2 === 0) {
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.24, 7), makeMat(col, 0.65, 0.1));
      bowl.position.set(gx, 1.12, def.d * 0.26);
      bowl.castShadow = true;
      g.add(bowl);
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.4), makeMat(col, 0.82, 0.04));
      box.position.set(gx, 1.14, def.d * 0.24);
      box.rotation.y = (i - 2) * 0.12;
      box.castShadow = true;
      g.add(box);
    }
  }

  // Sloped corrugated zinc roof OR vibrant striped canvas awning
  let roofMat: THREE.MeshStandardMaterial;
  if (def.roofStyle === 'zinc') {
    roofMat = new THREE.MeshStandardMaterial({
      map: textures.zincRoofAlbedo,
      bumpMap: textures.zincRoofBump,
      bumpScale: 0.08,
      roughness: 0.48,
      metalness: 0.58,
      flatShading: true,
    });
  } else {
    const map =
      def.roofStyle === 'stripeA'
        ? textures.awningStripeA
        : def.roofStyle === 'stripeB'
          ? textures.awningStripeB
          : textures.awningStripeC;
    roofMat = new THREE.MeshStandardMaterial({
      map,
      roughness: 0.9,
      metalness: 0.02,
      flatShading: true,
    });
  }

  const roof = new THREE.Mesh(new THREE.BoxGeometry(def.w + 0.55, 0.14, def.d + 0.95), roofMat);
  roof.position.set(0, def.h + 0.18, 0.16);
  roof.rotation.x = 0.16; // shed rain & shade lane
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Hanging valance trim along front awning edge
  if (def.roofStyle !== 'zinc') {
    const valance = new THREE.Mesh(new THREE.BoxGeometry(def.w + 0.52, 0.34, 0.08), roofMat);
    valance.position.set(0, def.h - 0.14, def.d * 0.5 + 0.56);
    g.add(valance);
  }

  return g;
}

/**
 * Tilted octagonal Accra market umbrella with alternating colorful canvas gores.
 */
export function buildMarketUmbrellaMesh(def: MarketUmbrellaDef): THREE.Group {
  const g = new THREE.Group();
  g.position.set(def.x, def.y, def.z);
  g.rotation.set(def.tiltX, 0, def.tiltZ);

  const poleMat = makeMat(0x524234, 0.72, 0.25);
  const baseMat = makeMat(0x6c655c, 0.88, 0.08);
  const matA = makeMat(def.colorA, 0.88, 0.02);
  const matB = makeMat(def.colorB, 0.88, 0.02);

  // Weighted concrete base tub
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.3, 8), baseMat);
  base.position.y = 0.15;
  base.castShadow = true;
  g.add(base);

  // Center pole
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, def.height, 6), poleMat);
  pole.position.y = def.height * 0.5;
  pole.castShadow = true;
  g.add(pole);

  // Alternating 8-segment canopy umbrella
  const canopyGroup = new THREE.Group();
  canopyGroup.position.y = def.height - 0.2;
  g.add(canopyGroup);

  const segs = 8;
  const coneH = def.radius * 0.34;
  for (let i = 0; i < segs; i++) {
    const thetaStart = (i / segs) * Math.PI * 2;
    const thetaLen = (Math.PI * 2) / segs;
    const slice = new THREE.ConeGeometry(def.radius, coneH, 1, 1, true, thetaStart, thetaLen);
    const mat = (i % 2 === 0 ? matA : matB).clone();
    mat.side = THREE.DoubleSide;
    const mesh = new THREE.Mesh(slice, mat);
    mesh.position.y = coneH * 0.5;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    canopyGroup.add(mesh);
  }

  // Finial cap at apex
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.2, 6), poleMat);
  cap.position.y = coneH + 0.06;
  canopyGroup.add(cap);

  return g;
}

export function buildJumpPadMesh(def: JumpPadDef): { group: THREE.Group; ring: THREE.Mesh; core: THREE.Mesh } {
  const group = new THREE.Group();
  group.position.set(def.x, def.y, def.z);

  const housingMat = makeMat(0x2a2d30, 0.5, 0.65);
  const accentMat = makeMat(0xd98f24, 0.5, 0.24);
  const glowMat = makeMat(0x38bdf8, 0.18, 0.1, {
    emissive: new THREE.Color(0x38bdf8),
    emissiveIntensity: 1.8,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(def.radius, def.radius * 1.12, 0.2, 8), housingMat);
  base.position.y = 0.1;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(def.radius * 0.86, 0.08, 6, 8), accentMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.22;
  group.add(rim);

  const core = new THREE.Mesh(new THREE.CylinderGeometry(def.radius * 0.62, def.radius * 0.68, 0.08, 8), glowMat);
  core.position.y = 0.22;
  group.add(core);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(def.radius * 0.72, 0.042, 5, 16), glowMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.6;
  group.add(ring);

  return { group, ring, core };
}

/**
 * Warm West African late-afternoon sky dome: deep coastal blue zenith melting into golden amber haze.
 */
export function createSkyDome(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(260, 24, 16);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(0x3574a8) },
      midColor: { value: new THREE.Color(0xa6bfd0) },
      horizonColor: { value: new THREE.Color(0xf6c98e) },
      sunDir: { value: new THREE.Vector3(0.68, 0.28, -0.66).normalize() },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 horizonColor;
      uniform vec3 sunDir;
      varying vec3 vWorldPos;
      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.28, h));
        col = mix(col, topColor, smoothstep(0.24, 0.82, h));
        float sun = pow(max(dot(dir, sunDir), 0.0), 160.0);
        float halo = pow(max(dot(dir, sunDir), 0.0), 9.0);
        col += vec3(1.0, 0.82, 0.52) * halo * 0.34;
        col += vec3(1.0, 0.94, 0.78) * sun * 1.15;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Surrounding Accra urban market shopfronts, painted concrete buildings, rooftop water tanks,
 * power poles, and coastal coconut palms fading into warm golden afternoon haze.
 */
export function buildOuterEnvironment(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  // Warm laterite/dusty urban street apron extending smoothly to horizon
  const groundMat = new THREE.MeshStandardMaterial({
    map: textures.sandAlbedo,
    bumpMap: textures.sandBump,
    bumpScale: 0.1,
    roughness: 0.95,
    metalness: 0.0,
    color: 0xb68158,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), groundMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.35;
  floor.receiveShadow = true;
  group.add(floor);

  // Two-story sunlit plaster shopfront buildings encircling the Accra market!
  const buildingColors = [0xe4be8a, 0xcf8964, 0x99b8b4, 0xe8d4ae, 0xd4a25e, 0xa89284];
  const shutterMat = makeMat(0x3a4046, 0.62, 0.45);
  const zincMat = new THREE.MeshStandardMaterial({
    map: textures.zincRoofAlbedo,
    roughness: 0.52,
    metalness: 0.55,
    flatShading: true,
  });
  const tankMat = makeMat(0x1f262e, 0.5, 0.2);

  const ringBuildings: Array<[number, number, number, number, number, number]> = [
    // North street skyline behind catwalk
    [-19, -35, 14, 11, 10, 0],
    [-4, -36, 15, 14, 10, 0],
    [12, -35, 14, 10, 10, 0],
    [26, -34, 13, 13, 10, 0],
    // West flank
    [-35, -18, 11, 12, 14, 0],
    [-36, -2, 11, 15, 14, 0],
    [-35, 14, 11, 10, 14, 0],
    // East flank
    [35, -18, 11, 13, 14, 0],
    [36, -2, 11, 11, 14, 0],
    [35, 14, 11, 14, 14, 0],
    // South backdrop behind player spawn
    [-18, 36, 14, 10, 10, 0],
    [0, 38, 16, 12, 10, 0],
    [18, 36, 14, 11, 10, 0],
    // Distant background blocks for lush city depth
    [-52, -48, 22, 18, 18, 0.1],
    [-20, -56, 20, 22, 16, -0.05],
    [18, -58, 22, 16, 16, 0.08],
    [54, -46, 20, 20, 18, -0.1],
    [-56, 6, 18, 17, 22, 0.05],
    [56, 8, 18, 19, 20, -0.06],
  ];

  ringBuildings.forEach(([x, z, w, h, d, ry], idx) => {
    const b = new THREE.Group();
    b.position.set(x, -0.35, z);
    b.rotation.y = ry;

    const wallMat = new THREE.MeshStandardMaterial({
      map: textures.stuccoAlbedo,
      color: buildingColors[idx % buildingColors.length],
      roughness: 0.9,
      metalness: 0.02,
      flatShading: true,
    });

    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
    box.position.y = h * 0.5;
    b.add(box);

    // Corrugated overhang eaves facing market
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.35, d + 0.8), zincMat);
    roof.position.y = h + 0.18;
    b.add(roof);

    // Dark recessed upper-story windows
    const faceZ = z < 0 ? d * 0.5 + 0.08 : -d * 0.5 - 0.08;
    if (Math.abs(z) > 25) {
      for (const wx of [-w * 0.28, 0, w * 0.28]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.8, 0.18), shutterMat);
        win.position.set(wx, h * 0.68, faceZ);
        b.add(win);
      }
      // Iconic black rooftop polytank on alternate Accra buildings!
      if (idx % 2 === 0) {
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.8, 8), tankMat);
        tank.position.set(w * 0.22, h + 1.25, 0);
        b.add(tank);
      }
    }

    group.add(b);
  });

  // Coastal coconut palms rising behind the market walls
  const trunkMat = makeMat(0x6d5038, 0.92, 0.02);
  const frondMat = makeMat(0x466d3e, 0.86, 0.02);
  const palmSpots: Array<[number, number, number]> = [
    [-29, -28, 12.5],
    [29, -28, 13.5],
    [-30, 25, 11.2],
    [30, 25, 12.0],
    [-12, -46, 15.5],
    [22, -46, 14.8],
  ];
  palmSpots.forEach(([x, z, h], idx) => {
    const palm = new THREE.Group();
    palm.position.set(x, -0.35, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, h, 6), trunkMat);
    trunk.position.y = h * 0.5;
    trunk.rotation.z = (idx % 2 === 0 ? 1 : -1) * 0.08;
    palm.add(trunk);

    const crown = new THREE.Group();
    crown.position.set((idx % 2 === 0 ? -1 : 1) * 0.45, h, 0);
    palm.add(crown);

    for (let f = 0; f < 6; f++) {
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.85, 4.2, 4), frondMat);
      frond.rotation.z = Math.PI * 0.42;
      frond.rotation.y = (f / 6) * Math.PI * 2;
      frond.position.set(Math.cos((f / 6) * Math.PI * 2) * 1.4, -0.25, -Math.sin((f / 6) * Math.PI * 2) * 1.4);
      crown.add(frond);
    }
    group.add(palm);
  });

  // Wooden utility poles lining outer corners for authentic city horizon framing
  const poleMat = makeMat(0x523e2e, 0.9, 0.05);
  for (const [px, pz] of [[-28, -24], [28, -24], [-28, 20], [28, 20]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 10.5, 6), poleMat);
    p.position.set(px, 5.2, pz);
    group.add(p);
    const cross = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 0.16), poleMat);
    cross.position.set(px, 9.6, pz);
    group.add(cross);
  }

  return group;
}
