import * as THREE from 'three';
import type RAPIER_NS from '@dimforge/rapier3d-compat';
import type { EnemyVisualRig } from './models';

export interface RagdollLimb {
  body: RAPIER_NS.RigidBody;
  mesh: THREE.Object3D;
  localOffset: THREE.Vector3;
}

export interface ActiveRagdoll {
  id: number;
  limbs: RagdollLimb[];
  joints: RAPIER_NS.ImpulseJoint[];
  group: THREE.Group;
  age: number;
  maxAge: number;
  playedThud: boolean;
  disposed: boolean;
}

// Collision group membership:
// Group 0 (bit 0) = static world
// Group 1 (bit 1) = player/enemy capsules
// Group 2 (bit 2) = ragdoll limbs (collide with world ONLY so joints never self-explode)
const RAGDOLL_GROUPS = (0x0004 << 16) | 0x0001;

export class RagdollManager {
  private ragdolls: ActiveRagdoll[] = [];
  private nextId = 1;
  private maxConcurrent = 10;

  constructor(
    private rapier: typeof RAPIER_NS,
    private world: RAPIER_NS.World,
    private scene: THREE.Scene,
    private onThud: (intensity: number) => void
  ) {}

  public spawnFromEnemy(
    rig: EnemyVisualRig,
    impulseDir: THREE.Vector3,
    killForce: number,
    isFlipKill: boolean
  ): void {
    // Enforce cap so physics stays silky 60fps
    while (this.ragdolls.length >= this.maxConcurrent) {
      const oldest = this.ragdolls.shift();
      if (oldest) this.disposeRagdoll(oldest);
    }

    const group = new THREE.Group();
    this.scene.add(group);
    const limbs: RagdollLimb[] = [];
    const joints: RAPIER_NS.ImpulseJoint[] = [];
    const R = this.rapier;

    const worldPos = new THREE.Vector3();
    const worldQuat = new THREE.Quaternion();

    const makeBody = (
      pos: THREE.Vector3,
      quat: THREE.Quaternion,
      halfExt: [number, number, number],
      mass: number,
      meshColor: number,
      shape: 'capsule' | 'box' | 'sphere' = 'box'
    ): RagdollLimb => {
      const rbDesc = R.RigidBodyDesc.dynamic()
        .setTranslation(pos.x, pos.y, pos.z)
        .setRotation({ x: quat.x, y: quat.y, z: quat.z, w: quat.w })
        .setLinearDamping(0.45)
        .setAngularDamping(0.75)
        .setCanSleep(true);
      const body = this.world.createRigidBody(rbDesc);

      let colDesc: RAPIER_NS.ColliderDesc;
      if (shape === 'sphere') {
        colDesc = R.ColliderDesc.ball(halfExt[0]);
      } else if (shape === 'capsule') {
        colDesc = R.ColliderDesc.capsule(halfExt[1], halfExt[0]);
      } else {
        colDesc = R.ColliderDesc.cuboid(halfExt[0], halfExt[1], halfExt[2]);
      }
      colDesc.setDensity(mass).setRestitution(0.18).setFriction(0.65).setCollisionGroups(RAGDOLL_GROUPS);
      this.world.createCollider(colDesc, body);

      // Build matching crisp low-poly limb mesh
      const mat = new THREE.MeshStandardMaterial({
        color: meshColor,
        roughness: 0.56,
        metalness: 0.25,
        flatShading: true,
      });
      let geo: THREE.BufferGeometry;
      if (shape === 'sphere') {
        geo = new THREE.IcosahedronGeometry(halfExt[0], 1);
      } else if (shape === 'capsule') {
        geo = new THREE.CylinderGeometry(halfExt[0], halfExt[0] * 0.88, halfExt[1] * 2 + halfExt[0], 6);
      } else {
        geo = new THREE.BoxGeometry(halfExt[0] * 2, halfExt[1] * 2, halfExt[2] * 2);
      }
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);

      return { body, mesh, localOffset: new THREE.Vector3() };
    };

    const p = rig.procedural;
    const app = rig.appearance;
    rig.root.updateMatrixWorld(true);

    // 1. Torso (modern street/tactical jacket)
    p.torso.getWorldPosition(worldPos);
    p.torso.getWorldQuaternion(worldQuat);
    worldPos.y += 0.24;
    const torsoLimb = makeBody(worldPos, worldQuat, [0.23, 0.25, 0.16], 3.2, app.jacketHex, 'box');
    limbs.push(torsoLimb);

    // Tactical chest patch / vest front accent
    const rigPatch = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.24, 0.06),
      new THREE.MeshStandardMaterial({ color: app.vestHex, roughness: 0.65, flatShading: true })
    );
    rigPatch.position.set(0, 0.04, 0.165);
    torsoLimb.mesh.add(rigPatch);

    // 2. Human Head (skin tone + hair/cap accent)
    p.head.getWorldPosition(worldPos);
    p.head.getWorldQuaternion(worldQuat);
    worldPos.y += 0.15;
    const headLimb = makeBody(worldPos, worldQuat, [0.155, 0.16, 0.155], 1.1, app.skinHex, 'sphere');
    const hairCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.145, 0.152, 0.09, 7),
      new THREE.MeshStandardMaterial({ color: app.headgear === 'hair' ? 0x161413 : app.jacketHex, roughness: 0.85, flatShading: true })
    );
    hairCap.position.set(0, 0.09, -0.01);
    headLimb.mesh.add(hairCap);
    limbs.push(headLimb);

    // 3. Pelvis (trousers)
    p.pelvis.getWorldPosition(worldPos);
    p.pelvis.getWorldQuaternion(worldQuat);
    const pelvisLimb = makeBody(worldPos, worldQuat, [0.19, 0.11, 0.14], 2.2, app.pantsHex, 'box');
    limbs.push(pelvisLimb);

    // 4. Arms (jacket sleeves)
    p.leftUpperArm.getWorldPosition(worldPos);
    p.leftUpperArm.getWorldQuaternion(worldQuat);
    const lArmLimb = makeBody(worldPos, worldQuat, [0.068, 0.23, 0.068], 0.85, app.jacketHex, 'capsule');
    limbs.push(lArmLimb);

    p.rightUpperArm.getWorldPosition(worldPos);
    p.rightUpperArm.getWorldQuaternion(worldQuat);
    const rArmLimb = makeBody(worldPos, worldQuat, [0.068, 0.23, 0.068], 0.85, app.jacketHex, 'capsule');
    limbs.push(rArmLimb);

    // 5. Legs (cargo/denim trousers + dark boots)
    p.leftUpperLeg.getWorldPosition(worldPos);
    p.leftUpperLeg.getWorldQuaternion(worldQuat);
    worldPos.y -= 0.18;
    const lThigh = makeBody(worldPos, worldQuat, [0.08, 0.18, 0.08], 1.15, app.pantsHex, 'capsule');
    limbs.push(lThigh);

    p.leftLowerLeg.getWorldPosition(worldPos);
    p.leftLowerLeg.getWorldQuaternion(worldQuat);
    worldPos.y -= 0.18;
    const lShin = makeBody(worldPos, worldQuat, [0.068, 0.18, 0.068], 0.9, app.bootHex, 'capsule');
    limbs.push(lShin);

    p.rightUpperLeg.getWorldPosition(worldPos);
    p.rightUpperLeg.getWorldQuaternion(worldQuat);
    worldPos.y -= 0.18;
    const rThigh = makeBody(worldPos, worldQuat, [0.08, 0.18, 0.08], 1.15, app.pantsHex, 'capsule');
    limbs.push(rThigh);

    p.rightLowerLeg.getWorldPosition(worldPos);
    p.rightLowerLeg.getWorldQuaternion(worldQuat);
    worldPos.y -= 0.18;
    const rShin = makeBody(worldPos, worldQuat, [0.068, 0.18, 0.068], 0.9, app.bootHex, 'capsule');
    limbs.push(rShin);

    // Connect body with Rapier spherical joints for authentic ragdoll flail
    const connect = (
      a: RAPIER_NS.RigidBody,
      b: RAPIER_NS.RigidBody,
      ax: number,
      ay: number,
      az: number,
      bx: number,
      by: number,
      bz: number
    ) => {
      const data = R.JointData.spherical({ x: ax, y: ay, z: az }, { x: bx, y: by, z: bz });
      const j = this.world.createImpulseJoint(data, a, b, true);
      joints.push(j);
    };

    connect(torsoLimb.body, headLimb.body, 0, 0.28, 0, 0, -0.17, 0);
    connect(torsoLimb.body, pelvisLimb.body, 0, -0.27, 0, 0, 0.12, 0);
    connect(torsoLimb.body, lArmLimb.body, -0.29, 0.18, 0, 0, 0.24, 0);
    connect(torsoLimb.body, rArmLimb.body, 0.29, 0.18, 0, 0, 0.24, 0);
    connect(pelvisLimb.body, lThigh.body, -0.13, -0.09, 0, 0, 0.2, 0);
    connect(pelvisLimb.body, rThigh.body, 0.13, -0.09, 0, 0, 0.2, 0);
    connect(lThigh.body, lShin.body, 0, -0.22, 0, 0, 0.2, 0);
    connect(rThigh.body, rShin.body, 0, -0.22, 0, 0, 0.2, 0);

    // Apply dramatic kill impulse + angular kick so ragdoll launches across the deck!
    const boost = isFlipKill ? 1.55 : 1.0;
    const fx = impulseDir.x * killForce * boost;
    const fy = (Math.max(0.28, impulseDir.y) * killForce * 0.7 + 4.8) * boost;
    const fz = impulseDir.z * killForce * boost;

    torsoLimb.body.applyImpulse({ x: fx, y: fy, z: fz }, true);
    headLimb.body.applyImpulse({ x: fx * 0.45, y: fy * 0.45, z: fz * 0.45 }, true);
    torsoLimb.body.applyTorqueImpulse(
      {
        x: (Math.random() - 0.5) * 4.5,
        y: (Math.random() - 0.5) * 6.0,
        z: (Math.random() - 0.5) * 4.5,
      },
      true
    );
    // Subtle limb scatter so it breaks cleanly out of standing silhouette
    lArmLimb.body.applyImpulse({ x: -1.4, y: 1.6, z: (Math.random() - 0.5) * 2 }, true);
    rArmLimb.body.applyImpulse({ x: 1.4, y: 1.4, z: (Math.random() - 0.5) * 2 }, true);

    this.ragdolls.push({
      id: this.nextId++,
      limbs,
      joints,
      group,
      age: 0,
      maxAge: 18,
      playedThud: false,
      disposed: false,
    });
  }

  public syncMeshes(simDt: number): void {
    for (let i = this.ragdolls.length - 1; i >= 0; i--) {
      const r = this.ragdolls[i];
      r.age += simDt;
      if (r.age >= r.maxAge) {
        this.disposeRagdoll(r);
        this.ragdolls.splice(i, 1);
        continue;
      }

      // Sync every Three.js limb to its Rapier dynamic rigid body transform
      for (const limb of r.limbs) {
        const t = limb.body.translation();
        const q = limb.body.rotation();
        limb.mesh.position.set(t.x, t.y, t.z);
        limb.mesh.quaternion.set(q.x, q.y, q.z, q.w);
      }

      // Play one grounded thud when torso drops onto deck
      if (!r.playedThud && r.age > 0.25) {
        const vel = r.limbs[0].body.linvel();
        if (Math.hypot(vel.x, vel.y, vel.z) < 2.2) {
          r.playedThud = true;
          this.onThud(0.55);
        }
      }

      // Gently shrink out during the final 1.2s of life
      if (r.age > r.maxAge - 1.2) {
        const fade = Math.max(0.01, (r.maxAge - r.age) / 1.2);
        r.limbs.forEach((l) => l.mesh.scale.setScalar(fade));
      }
    }
  }

  public clearAll(): void {
    while (this.ragdolls.length > 0) {
      const r = this.ragdolls.pop()!;
      this.disposeRagdoll(r);
    }
  }

  private disposeRagdoll(r: ActiveRagdoll): void {
    if (r.disposed) return;
    r.disposed = true;
    for (const j of r.joints) {
      if (this.world.impulseJoints.contains(j.handle)) {
        this.world.removeImpulseJoint(j, true);
      }
    }
    r.joints.length = 0;
    for (const limb of r.limbs) {
      if (this.world.bodies.contains(limb.body.handle)) {
        this.world.removeRigidBody(limb.body);
      }
      limb.mesh.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          const m = c as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
          else m.material.dispose();
        }
      });
    }
    this.scene.remove(r.group);
  }
}
