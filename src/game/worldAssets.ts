import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export type WorldAssetKey =
  | 'taxi'
  | 'trotro'
  | 'suv'
  | 'coupe'
  | 'police'
  | 'delivery'
  | 'heli'
  | 'bldg_balcony'
  | 'bldg_wide'
  | 'bldg_shop'
  | 'bldg_3story'
  | 'bldg_4story'
  | 'bldg_6story'
  | 'streetlamp'
  | 'trafficlight'
  | 'sign_stop'
  | 'palm_1'
  | 'palm_2'
  | 'bush'
  | 'trashcan'
  | 'gascan'
  | 'propane'
  | 'cone'
  | 'woman_casual'
  | 'woman_formal'
  | 'woman_worker'
  | 'man_casual'
  | 'man_formal'
  | 'man_worker'
  | 'police_officer';

const ASSET_URLS: Record<WorldAssetKey, string> = {
  // Kenney Car Kit (CC0) + Sketchbook heli (MIT)
  taxi: '/models/vehicles/taxi.glb',
  trotro: '/models/vehicles/trotro.glb',
  suv: '/models/vehicles/suv.glb',
  coupe: '/models/vehicles/coupe.glb',
  police: '/models/vehicles/police.glb',
  delivery: '/models/vehicles/delivery.glb',
  heli: '/models/vehicles/heli.glb',
  // Quaternius Buildings Pack 3 (CC0)
  bldg_balcony: '/models/city/bldg_balcony.glb',
  bldg_wide: '/models/city/bldg_wide.glb',
  bldg_shop: '/models/city/bldg_shop.glb',
  bldg_3story: '/models/city/bldg_3story.glb',
  bldg_4story: '/models/city/bldg_4story.glb',
  bldg_6story: '/models/city/bldg_6story.glb',
  // Quaternius Street & Nature Packs (CC0) + Kenney cone (CC0)
  streetlamp: '/models/city/streetlamp.glb',
  trafficlight: '/models/city/trafficlight.glb',
  sign_stop: '/models/props/sign_stop.glb',
  palm_1: '/models/city/palm_1.glb',
  palm_2: '/models/city/palm_2.glb',
  bush: '/models/props/bush.glb',
  trashcan: '/models/props/trashcan.glb',
  gascan: '/models/props/gascan.glb',
  propane: '/models/props/propane.glb',
  cone: '/models/props/cone.glb',
  // Quaternius Modular Women NPCs (CC0)
  woman_casual: '/models/npcs/woman_casual.glb',
  woman_formal: '/models/npcs/woman_formal.glb',
  woman_worker: '/models/npcs/woman_worker.glb',
  // Additional bundled male rigs broaden the pedestrian mix until high-detail human assets are integrated.
  man_casual: '/models/enemy_punk.glb',
  man_formal: '/models/enemy_suit.glb',
  man_worker: '/models/enemy_worker.glb',
  // Reuse the bundled rigged suit character as the base for a visible patrol officer.
  police_officer: '/models/enemy_suit.glb',
};

interface CachedEntry {
  scene: THREE.Object3D;
  size: THREE.Vector3;
}

export class WorldAssets {
  private loader = new GLTFLoader();
  private cache = new Map<WorldAssetKey, CachedEntry>();
  private loadingPromise: Promise<void> | null = null;

  public async loadAll(): Promise<void> {
    if (this.loadingPromise) return this.loadingPromise;
    const keys = Object.keys(ASSET_URLS) as WorldAssetKey[];
    this.loadingPromise = Promise.all(
      keys.map(async (key) => {
        try {
          const gltf = await this.loader.loadAsync(ASSET_URLS[key]);
          const root = gltf.scene;
          root.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const m = obj as THREE.Mesh;
              m.castShadow = true;
              m.receiveShadow = true;
              const materials = Array.isArray(m.material) ? m.material : [m.material];
              materials.forEach((material) => {
                const pbr = material as THREE.MeshStandardMaterial;
                if ('envMapIntensity' in pbr) {
                  pbr.flatShading = false;
                  pbr.envMapIntensity = 0.85;
                  if (Number.isFinite(pbr.roughness)) {
                    pbr.roughness = THREE.MathUtils.clamp(pbr.roughness, 0.38, 0.94);
                  }
                  pbr.needsUpdate = true;
                }
                if (pbr.map && pbr.map.colorSpace !== THREE.SRGBColorSpace) {
                  pbr.map.colorSpace = THREE.SRGBColorSpace;
                  pbr.map.needsUpdate = true;
                }
              });
            }
          });
          root.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(root);
          const size = box.getSize(new THREE.Vector3());
          this.cache.set(key, { scene: root, size });
        } catch (err) {
          console.warn(`WorldAsset failed to load: ${key}`, err);
        }
      })
    ).then(() => {});
    return this.loadingPromise;
  }

  public has(key: WorldAssetKey): boolean {
    return this.cache.has(key);
  }

  /**
   * Clones a static or vehicle GLB fitted to targetHeight (or targetWidth/Length) with bottom-center at y = 0.
   */
  public cloneFitted(
    key: WorldAssetKey,
    opts: {
      height?: number;
      width?: number;
      depth?: number;
      fitBox?: { w: number; h: number; d: number };
      cloneMaterials?: boolean;
      disableCastShadow?: boolean;
    } = {}
  ): THREE.Group | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    const cloned = entry.scene.clone(true);
    if (opts.cloneMaterials) {
      cloned.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) => m.clone());
          } else if (mesh.material) {
            mesh.material = mesh.material.clone();
          }
        }
      });
    }
    if (opts.disableCastShadow) {
      cloned.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) obj.castShadow = false;
      });
    }

    const sz = entry.size;
    if (opts.fitBox) {
      // Scale uniformly on X/Z so footprint fits inside the lot while matching building height closely
      const sx = sz.x > 0.001 ? opts.fitBox.w / sz.x : 1;
      const sy = sz.y > 0.001 ? opts.fitBox.h / sz.y : 1;
      const s = Math.max(0.01, Math.min(sx, opts.fitBox.d / Math.max(0.001, sz.z)));
      cloned.scale.set(s, Math.min(sy * 1.15, s * 1.45), s);
    } else if (opts.height && sz.y > 0.001) {
      cloned.scale.setScalar(opts.height / sz.y);
    } else if (opts.depth && sz.z > 0.001) {
      cloned.scale.setScalar(opts.depth / sz.z);
    } else if (opts.width && sz.x > 0.001) {
      cloned.scale.setScalar(opts.width / sz.x);
    }

    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const center = box.getCenter(new THREE.Vector3());
    cloned.position.x -= center.x;
    cloned.position.z -= center.z;
    cloned.position.y -= box.min.y;

    const wrapper = new THREE.Group();
    wrapper.add(cloned);
    return wrapper;
  }

  /**
   * Clones a rigged Quaternius NPC (female/male civilian) using SkeletonUtils with unique materials.
   */
  public cloneNpcRigged(key: WorldAssetKey, targetHeight = 1.72): THREE.Group | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    const cloned = SkeletonUtils.clone(entry.scene) as THREE.Object3D;
    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map((m) => m.clone());
        } else if (mesh.material) {
          mesh.material = mesh.material.clone();
        }
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });

    const scale = entry.size.y > 0.001 ? targetHeight / entry.size.y : 1;
    cloned.scale.setScalar(scale);
    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const center = box.getCenter(new THREE.Vector3());
    cloned.position.x -= center.x;
    cloned.position.z -= center.z;
    cloned.position.y -= box.min.y;

    const wrapper = new THREE.Group();
    wrapper.add(cloned);

    if (key === 'police_officer') {
      // Give the patrol model a clear Ghanaian-police-inspired navy uniform treatment.
      cloned.traverse((obj) => {
        if (!(obj as THREE.Mesh).isMesh) return;
        const mesh = obj as THREE.Mesh;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        materials.forEach((material) => {
          const mat = material as THREE.MeshStandardMaterial;
          const name = (mat.name || '').toLowerCase();
          if (/skin|flesh|face|hair|beard|eye/.test(name)) return;
          mat.color.set(name.includes('metal') ? 0xb69a52 : 0x172d48);
          mat.roughness = 0.78;
          mat.metalness = 0.04;
          mat.needsUpdate = true;
        });
      });

      const capMaterial = new THREE.MeshStandardMaterial({ color: 0x142840, roughness: 0.82 });
      const badgeMaterial = new THREE.MeshStandardMaterial({ color: 0xc6a34b, metalness: 0.55, roughness: 0.38 });
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.15, 0.075, 16), capMaterial);
      cap.position.set(0, targetHeight * 0.965, 0);
      cap.castShadow = true;
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.13), capMaterial);
      brim.position.set(0, targetHeight * 0.947, 0.105);
      brim.castShadow = true;
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.09, 0.018), badgeMaterial);
      badge.position.set(0.13, targetHeight * 0.735, 0.12);
      badge.castShadow = true;
      wrapper.add(cap, brim, badge);
    }

    return wrapper;
  }
}
