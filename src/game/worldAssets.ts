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
  // Rigged NPC & patrol officer models pointing to existing GLB assets on disk
  // (avoids 404s from missing woman_base_rigged.glb / man_base_rigged.glb files).
  woman_casual: '/models/npcs/woman_casual.glb',
  woman_formal: '/models/npcs/woman_formal.glb',
  woman_worker: '/models/npcs/woman_worker.glb',
  man_casual: '/models/enemy_punk.glb',
  man_formal: '/models/enemy_suit.glb',
  man_worker: '/models/enemy_worker.glb',
  police_officer: '/models/realistic/characters/special-forces-soldier-animated.glb',
};

/** Release shared resources owned by cached GLB roots exactly once. Cloned scene
 * instances share source geometry and textures, so de-duplicate across aliases. */
export function disposeObject3DResources(roots: Iterable<THREE.Object3D>): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const collectTexture = (value: unknown): void => {
    if (Array.isArray(value)) {
      value.forEach(collectTexture);
    } else if (value && typeof value === 'object' && (value as THREE.Texture).isTexture) {
      textures.add(value as THREE.Texture);
    }
  };

  for (const root of roots) {
    root.traverse((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      geometries.add(mesh.geometry);
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const material of list) {
        if (!material || materials.has(material)) continue;
        materials.add(material);
        for (const value of Object.values(material)) collectTexture(value);
      }
    });
  }

  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
  textures.forEach((texture) => texture.dispose());
}

interface CachedEntry {
  scene: THREE.Object3D;
  size: THREE.Vector3;
}

export class WorldAssets {
  private loader = new GLTFLoader();
  private cache = new Map<WorldAssetKey, CachedEntry>();
  private loadingPromise: Promise<void> | null = null;
  private disposed = false;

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
    const entries = [...keysByUrl.entries()];
    const BATCH_SIZE = 4;
    const capTexture = (tex: THREE.Texture | null | undefined, maxDim = 512): void => {
      if (!tex || !tex.image) return;
      const img = tex.image as HTMLImageElement | HTMLCanvasElement | ImageBitmap;
      const w = (img as { width?: number }).width ?? 0;
      const h = (img as { height?: number }).height ?? 0;
      if (w <= maxDim && h <= maxDim) return;
      if (typeof document === 'undefined') return;
      try {
        const scale = maxDim / Math.max(w, h);
        const cw = Math.max(1, Math.round(w * scale));
        const ch = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img as CanvasImageSource, 0, 0, cw, ch);
        tex.image = canvas;
        tex.anisotropy = 1;
        tex.needsUpdate = true;
      } catch {
        // Leave original image untouched if canvas draw is unavailable
      }
    };

    this.loadingPromise = (async () => {
      for (let i = 0; i < entries.length && !this.disposed; i += BATCH_SIZE) {
        const batch = entries.slice(i, i + BATCH_SIZE);
        await Promise.all(
          batch.map(async ([url, aliases]) => {
            try {
              const gltf = await this.loader.loadAsync(url);
              const root = gltf.scene;
              if (this.disposed) {
                disposeObject3DResources([root]);
                return;
              }
              const isHeroOrVeh = url.includes('/vehicles/') || url.includes('/characters/');
              const maxTexDim = isHeroOrVeh ? 512 : 384;
              root.traverse((obj) => {
                if ((obj as THREE.Mesh).isMesh) {
                  const m = obj as THREE.Mesh;
                  m.castShadow = true;
                  m.receiveShadow = true;
                  const materials = Array.isArray(m.material) ? m.material : [m.material];
                  materials.forEach((material) => {
                    const pbr = material as THREE.MeshStandardMaterial;
                    capTexture(pbr.map, maxTexDim);
                    capTexture(pbr.normalMap, maxTexDim);
                    capTexture(pbr.roughnessMap, maxTexDim);
                    capTexture(pbr.metalnessMap, maxTexDim);
                    capTexture(pbr.emissiveMap, maxTexDim);
                    if ('envMapIntensity' in pbr) {
                      let recompile = false;
                      if (pbr.flatShading) {
                        pbr.flatShading = false;
                        recompile = true;
                      }
                      pbr.envMapIntensity = 0.85;
                      if (Number.isFinite(pbr.roughness)) {
                        pbr.roughness = THREE.MathUtils.clamp(pbr.roughness, 0.38, 0.94);
                      }
                      if (recompile) pbr.needsUpdate = true;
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
        );
      }
    })();
    return this.loadingPromise;
  }

  /** Dispose the source GLBs after all cloned world instances have been removed. */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const roots = new Set<THREE.Object3D>();
    for (const entry of this.cache.values()) roots.add(entry.scene);
    disposeObject3DResources(roots);
    this.cache.clear();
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
