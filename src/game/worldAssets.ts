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
  // Realistic CC0 Mint vehicles with embedded PBR textures.
  taxi: '/models/realistic/vehicles/taxi.glb',
  trotro: '/models/realistic/vehicles/trotro.glb',
  suv: '/models/realistic/vehicles/suv.glb',
  coupe: '/models/realistic/vehicles/coupe.glb',
  police: '/models/realistic/vehicles/police.glb',
  delivery: '/models/realistic/vehicles/delivery.glb',
  heli: '/models/realistic/vehicles/heli.glb',
  // Realistic CC0 urban architecture; varied residential and commercial silhouettes.
  bldg_balcony: '/models/realistic/city/building-residential.glb',
  bldg_wide: '/models/realistic/city/building-modern.glb',
  bldg_shop: '/models/realistic/city/building-apartment.glb',
  bldg_3story: '/models/realistic/city/building-residential.glb',
  bldg_4story: '/models/realistic/city/building-apartment.glb',
  bldg_6story: '/models/realistic/city/building-modern.glb',
  // Realistic CC0 street furniture, tropical foliage and roadside props.
  streetlamp: '/models/realistic/city/streetlight.glb',
  trafficlight: '/models/realistic/city/trafficlight.glb',
  sign_stop: '/models/realistic/city/stop-sign.glb',
  palm_1: '/models/realistic/city/palm-tree.glb',
  palm_2: '/models/realistic/city/palm-coconut.glb',
  bush: '/models/realistic/city/bush.glb',
  trashcan: '/models/realistic/city/trashcan.glb',
  gascan: '/models/realistic/city/gascan.glb',
  propane: '/models/realistic/city/propane.glb',
  cone: '/models/realistic/city/cone.glb',
  // High-detail CC0 human models with embedded PBR textures and walk/run clips.
  // NPC movement is driven by the game's compatible humanoid skeleton controller.
  woman_casual: '/models/realistic/woman_base_rigged.glb',
  woman_formal: '/models/realistic/woman_base_rigged.glb',
  woman_worker: '/models/realistic/woman_base_rigged.glb',
  man_casual: '/models/realistic/man_base_rigged.glb',
  man_formal: '/models/realistic/man_base_rigged.glb',
  man_worker: '/models/realistic/man_base_rigged.glb',
  police_officer: '/models/realistic/man_base_rigged.glb',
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
    // Several NPC roles intentionally share the same high-detail base model. Load each
    // unique GLB once so the shared PBR textures do not get duplicated in memory.
    const keysByUrl = new Map<string, WorldAssetKey[]>();
    keys.forEach((key) => {
      const url = ASSET_URLS[key];
      const aliases = keysByUrl.get(url) ?? [];
      aliases.push(key);
      keysByUrl.set(url, aliases);
    });
    this.loadingPromise = Promise.all(
      [...keysByUrl.entries()].map(async ([url, aliases]) => {
        try {
          const gltf = await this.loader.loadAsync(url);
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
          aliases.forEach((key) => this.cache.set(key, { scene: root, size }));
        } catch (err) {
          console.warn(`WorldAsset failed to load: ${url} (NPC roles: ${aliases.join(', ')})`, err);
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
   * Clones a rigged realistic NPC using SkeletonUtils with unique materials.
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
      // Keep the source skin and clothing textures intact; add recognisable patrol details
      // as separate meshes instead of tinting the model's single combined skin/clothing material.
      const capMaterial = new THREE.MeshStandardMaterial({ color: 0x142840, roughness: 0.82 });
      const vestMaterial = new THREE.MeshStandardMaterial({ color: 0x172d48, roughness: 0.86 });
      const badgeMaterial = new THREE.MeshStandardMaterial({ color: 0xc6a34b, metalness: 0.45, roughness: 0.42 });
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.15, 0.075, 24), capMaterial);
      cap.position.set(0, targetHeight * 0.965, 0);
      cap.castShadow = true;
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.025, 0.13), capMaterial);
      brim.position.set(0, targetHeight * 0.947, 0.105);
      brim.castShadow = true;
      const vest = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.12), vestMaterial);
      vest.position.set(0, targetHeight * 0.715, 0.055);
      vest.castShadow = true;
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.09, 0.018), badgeMaterial);
      badge.position.set(0.13, targetHeight * 0.735, 0.12);
      badge.castShadow = true;
      wrapper.add(cap, brim, vest, badge);
    }

    return wrapper;
  }
}
