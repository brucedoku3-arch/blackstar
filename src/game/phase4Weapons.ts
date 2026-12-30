import * as THREE from 'three';
import type { WeaponId } from './types';

export interface ActiveProjectile {
  id: number;
  kind: 'rocket' | 'grenade';
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  radius: number;
  damage: number;
  smokeTimer: number;
  bounced: boolean;
}

export interface ShockwaveRing {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  maxRadius: number;
}

export interface WeaponPickup {
  id: number;
  weaponId: WeaponId;
  weaponIndex: number;
  label: string;
  pos: THREE.Vector3;
  mesh: THREE.Group;
  ring: THREE.Mesh;
  respawnTimer: number;
  ammoGrant: number;
}

export interface DecalEntry {
  mesh: THREE.Mesh;
  active: boolean;
}

export class Phase4VfxPool {
  private decalPool: DecalEntry[] = [];
  private decalIdx = 0;
  private decalGeo = new THREE.PlaneGeometry(0.18, 0.18);
  private decalMats: Record<'concrete' | 'metal' | 'dirt' | 'flesh', THREE.MeshBasicMaterial>;
  private ringGeo = new THREE.RingGeometry(0.55, 1.0, 28);
  public shockwaves: ShockwaveRing[] = [];
  public projectiles: ActiveProjectile[] = [];
  private nextProjId = 1;
  private disposed = false;
  private rocketGeo = new THREE.CylinderGeometry(0.055, 0.075, 0.52, 8);
  private rocketMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.45, metalness: 0.5, emissive: 0x9a3412, emissiveIntensity: 0.65 });
  private grenadeGeo = new THREE.SphereGeometry(0.11, 8, 8);
  private grenadeMat = new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.5, metalness: 0.35, emissive: 0x713f12, emissiveIntensity: 0.35 });

  constructor(private scene: THREE.Scene, maxDecals = 48) {
    this.rocketGeo.rotateX(Math.PI / 2);
    this.ringGeo.rotateX(-Math.PI / 2);

    this.decalMats = {
      concrete: new THREE.MeshBasicMaterial({ color: 0x1e2228, transparent: true, opacity: 0.85, depthWrite: false }),
      metal: new THREE.MeshBasicMaterial({ color: 0x4b5563, transparent: true, opacity: 0.9, depthWrite: false }),
      dirt: new THREE.MeshBasicMaterial({ color: 0x452c1a, transparent: true, opacity: 0.78, depthWrite: false }),
      flesh: new THREE.MeshBasicMaterial({ color: 0x7f1d1d, transparent: true, opacity: 0.75, depthWrite: false }),
    };

    for (let i = 0; i < maxDecals; i++) {
      const m = new THREE.Mesh(this.decalGeo, this.decalMats.concrete);
      m.visible = false;
      this.scene.add(m);
      this.decalPool.push({ mesh: m, active: false });
    }
  }

  public spawnDecal(
    pos: THREE.Vector3,
    normal: THREE.Vector3,
    surface: 'concrete' | 'metal' | 'dirt' | 'flesh' = 'concrete'
  ): void {
    const entry = this.decalPool[this.decalIdx % this.decalPool.length];
    this.decalIdx++;
    entry.active = true;
    entry.mesh.material = this.decalMats[surface];
    entry.mesh.position.copy(pos).addScaledVector(normal, 0.025);
    entry.mesh.lookAt(
      entry.mesh.position.x + normal.x,
      entry.mesh.position.y + normal.y,
      entry.mesh.position.z + normal.z
    );
    entry.mesh.rotation.z = Math.random() * Math.PI * 2;
    const s = surface === 'metal' ? 0.85 : 1.05 + Math.random() * 0.35;
    entry.mesh.scale.set(s, s, 1);
    entry.mesh.visible = true;
  }

  public spawnShockwave(pos: THREE.Vector3, maxRadius: number, colorHex = 0xf97316): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.set(pos.x, Math.max(0.08, pos.y + 0.08), pos.z);
    mesh.scale.setScalar(0.5);
    this.scene.add(mesh);
    this.shockwaves.push({
      mesh,
      life: 0,
      maxLife: 0.42,
      maxRadius,
    });
  }

  public spawnRocket(start: THREE.Vector3, dir: THREE.Vector3, speed: number, radius: number, damage: number): void {
    const mesh = new THREE.Mesh(this.rocketGeo, this.rocketMat);
    mesh.position.copy(start);
    mesh.lookAt(start.x + dir.x, start.y + dir.y, start.z + dir.z);
    this.scene.add(mesh);
    this.projectiles.push({
      id: this.nextProjId++,
      kind: 'rocket',
      mesh,
      pos: start.clone(),
      vel: dir.clone().multiplyScalar(speed),
      life: 0,
      maxLife: 3.4,
      radius,
      damage,
      smokeTimer: 0,
      bounced: false,
    });
  }

  public spawnGrenade(start: THREE.Vector3, dir: THREE.Vector3, speed: number, radius: number, damage: number): void {
    const mesh = new THREE.Mesh(this.grenadeGeo, this.grenadeMat);
    mesh.position.copy(start);
    this.scene.add(mesh);
    const vel = dir.clone().multiplyScalar(speed);
    vel.y += 5.2;
    this.projectiles.push({
      id: this.nextProjId++,
      kind: 'grenade',
      mesh,
      pos: start.clone(),
      vel,
      life: 0,
      maxLife: 2.0,
      radius,
      damage,
      smokeTimer: 0,
      bounced: false,
    });
  }

  public update(
    dt: number,
    spawnSmoke: (pos: THREE.Vector3, count: number, colorHex: number, speed: number) => void,
    checkSolidHit: (pos: THREE.Vector3, radius: number) => boolean,
    onDetonate: (pos: THREE.Vector3, radius: number, damage: number, label: string) => void
  ): void {
    // Update radial explosion shockwave rings
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life += dt;
      const t = sw.life / sw.maxLife;
      if (t >= 1) {
        this.scene.remove(sw.mesh);
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
      } else {
        const s = THREE.MathUtils.lerp(0.6, sw.maxRadius, 1 - Math.pow(1 - t, 3));
        sw.mesh.scale.setScalar(s);
        (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.82;
      }
    }

    // Update RPG-7 rockets & frag grenades
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life += dt;

      if (p.kind === 'rocket') {
        // Subtle gravity sag on rocket arc + blazing thrust plume
        p.vel.y -= 1.8 * dt;
        p.pos.addScaledVector(p.vel, dt);
        p.mesh.position.copy(p.pos);
        p.mesh.lookAt(p.pos.x + p.vel.x, p.pos.y + p.vel.y, p.pos.z + p.vel.z);

        p.smokeTimer -= dt;
        if (p.smokeTimer <= 0) {
          p.smokeTimer = 0.03;
          spawnSmoke(p.pos, 1, 0x9ca3af, 1.4);
          spawnSmoke(p.pos, 1, 0xf97316, 2.2);
        }

        if (p.pos.y <= 0.15 || p.life >= p.maxLife || checkSolidHit(p.pos, 0.45)) {
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
          onDetonate(p.pos.clone(), p.radius, p.damage, 'RPG-7');
        }
      } else {
        // Frag grenade parabolic arc with ground bounce & blinking fuse
        p.vel.y -= 18.5 * dt;
        p.pos.addScaledVector(p.vel, dt);
        if (p.pos.y <= 0.14) {
          p.pos.y = 0.14;
          p.vel.y = Math.abs(p.vel.y) * 0.42;
          p.vel.x *= 0.62;
          p.vel.z *= 0.62;
          p.bounced = true;
        }
        p.mesh.position.copy(p.pos);
        p.mesh.rotation.x += dt * 7;
        p.mesh.rotation.z += dt * 5;

        p.smokeTimer -= dt;
        if (p.smokeTimer <= 0) {
          p.smokeTimer = 0.09;
          spawnSmoke(p.pos, 1, p.life > p.maxLife - 0.55 ? 0xef4444 : 0xd1d5db, 0.9);
        }

        if (p.life >= p.maxLife) {
          this.scene.remove(p.mesh);
          this.projectiles.splice(i, 1);
          onDetonate(p.pos.clone(), p.radius, p.damage, 'Frag Grenade');
        }
      }
    }
  }

  public clearProjectiles(): void {
    for (const p of this.projectiles) this.scene.remove(p.mesh);
    this.projectiles = [];
    for (const sw of this.shockwaves) {
      this.scene.remove(sw.mesh);
      (sw.mesh.material as THREE.Material).dispose();
    }
    this.shockwaves = [];
    for (const d of this.decalPool) {
      d.active = false;
      d.mesh.visible = false;
    }
  }

  /** Release pooled VFX resources when the owning game engine shuts down. */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearProjectiles();
    for (const decal of this.decalPool) this.scene.remove(decal.mesh);
    this.decalPool = [];
    this.decalGeo.dispose();
    this.ringGeo.dispose();
    this.rocketGeo.dispose();
    this.rocketMat.dispose();
    this.grenadeGeo.dispose();
    this.grenadeMat.dispose();
    for (const material of Object.values(this.decalMats)) material.dispose();
  }
}

export function createWorldWeaponPickups(scene: THREE.Scene): WeaponPickup[] {
  const specs: Array<{ weaponId: WeaponId; weaponIndex: number; label: string; x: number; z: number; color: number; ammoGrant: number }> = [
    { weaponId: 'smg', weaponIndex: 2, label: 'Micro-Uzi SMG', x: -12, z: 22, color: 0xfbbf24, ammoGrant: 64 },
    { weaponId: 'shotgun', weaponIndex: 3, label: 'Pump Shotgun', x: 14, z: 18, color: 0xf97316, ammoGrant: 18 },
    { weaponId: 'sniper', weaponIndex: 5, label: 'Sniper Rifle', x: -24, z: -26, color: 0x38bdf8, ammoGrant: 12 },
    { weaponId: 'rpg', weaponIndex: 6, label: 'RPG-7 Rockets', x: 24, z: -26, color: 0xef4444, ammoGrant: 4 },
    { weaponId: 'grenade', weaponIndex: 7, label: 'Frag Grenades', x: 0, z: 46, color: 0x22c55e, ammoGrant: 3 },
  ];

  const pickups: WeaponPickup[] = [];
  const crateGeo = new THREE.BoxGeometry(0.68, 0.28, 0.42);
  const ringGeo = new THREE.RingGeometry(0.62, 0.78, 18);
  ringGeo.rotateX(-Math.PI / 2);

  specs.forEach((s, idx) => {
    const group = new THREE.Group();
    group.position.set(s.x, 0.65, s.z);

    const crateMat = new THREE.MeshStandardMaterial({
      color: s.color,
      roughness: 0.32,
      metalness: 0.55,
      emissive: s.color,
      emissiveIntensity: 0.35,
    });
    const crate = new THREE.Mesh(crateGeo, crateMat);
    crate.castShadow = true;
    group.add(crate);

    const ringMat = new THREE.MeshBasicMaterial({
      color: s.color,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(s.x, 0.06, s.z);
    scene.add(ring);
    scene.add(group);

    pickups.push({
      id: idx + 1,
      weaponId: s.weaponId,
      weaponIndex: s.weaponIndex,
      label: s.label,
      pos: new THREE.Vector3(s.x, 0.65, s.z),
      mesh: group,
      ring,
      respawnTimer: 0,
      ammoGrant: s.ammoGrant,
    });
  });

  return pickups;
}
