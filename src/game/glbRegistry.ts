import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { MTLLoader } from 'three/addons/loaders/MTLLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import type { GlbSlotKey, GlbSlotStatus, SkinTonePreset } from './types';
import { disposeObject3DResources } from './worldAssets';

export interface LoadedGlbEntry {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  size: THREE.Vector3;
  bottomOffset: number;
  fileName: string;
}

interface PersistedAssetRecord {
  slot: string;
  modelName: string;
  modelBuffer: ArrayBuffer;
  mtlName: string | null;
  mtlText: string | null;
  savedAt: number;
}

export type CharacterSlotKey = 'bruce' | 'hero' | 'agovi' | 'kweku' | 'enemy' | 'boss';

const ASSET_DB_NAME = 'kestrel_3d_assets_v1';
const ASSET_STORE_NAME = 'slots';
const SKIN_TONE_KEY = 'blackstar_skin_tone_v1';
const MODEL_EXT_RE = /\.(glb|gltf|fbx|obj)$/i;

const SKIN_TONE_PALETTES: Record<Exclude<SkinTonePreset, 'original'>, number[]> = {
  deep_ebony: [0x3d2214, 0x351d11, 0x452718, 0x4c2c1b],
  rich_dark: [0x54321e, 0x492a19, 0x623b24, 0x3f2415],
  warm_brown: [0x74472c, 0x683e26, 0x7f4f32, 0x5c3721],
};

function readSavedSkinTone(): SkinTonePreset {
  if (typeof localStorage === 'undefined') return 'rich_dark';
  try {
    const v = localStorage.getItem(SKIN_TONE_KEY);
    if (v === 'deep_ebony' || v === 'rich_dark' || v === 'warm_brown' || v === 'original') return v;
  } catch {
    // ignore storage errors
  }
  return 'rich_dark';
}

/**
 * Restyles Quaternius / uploaded character materials to natural Ghanaian dark skin tones,
 * dark natural hair/brows, and cohesive modern action clothing (preserving original colors for toggling).
 */
export function applyCharacterAppearance(
  root: THREE.Object3D,
  slot: CharacterSlotKey,
  preset: SkinTonePreset,
  variantIndex = 0
): void {
  const palette = preset === 'original' ? null : SKIN_TONE_PALETTES[preset];
  const slotOffset =
    slot === 'bruce' ? 4 : slot === 'kweku' ? 3 : slot === 'agovi' ? 2 : slot === 'boss' ? 1 : variantIndex;
  const skinHex = palette ? palette[Math.abs(slotOffset) % palette.length] : null;
  const skinDarkerHex = skinHex !== null ? new THREE.Color(skinHex).multiplyScalar(0.84).getHex() : null;

  const outfitOverrides: Record<string, number> =
    slot === 'bruce'
      ? { Purple: 0x18242c, White: 0xc18a32, LightBlue: 0x29343b, Green: 0x27332f } // Bruce: charcoal street jacket with restrained gold detail
      : slot === 'hero'
        ? { Purple: 0x181c21, White: 0x2f353d, LightBlue: 0x2b3138 } // Slimboy: black tactical jacket, dark tee, cargo pants
        : slot === 'agovi'
        ? { LightBrown: 0x28353d, Red_Dark: 0x1c252b, White: 0x3a4249, LightBlue: 0x2b333a } // Agovi: tactical slate
        : slot === 'kweku'
          ? { Green: 0x4b2121, LightGreen: 0x2c1b1c, Brown: 0x202328, Brown2: 0x1a1d21 } // Kweku Storm: crimson/dark heavy gear
          : slot === 'boss'
            ? { Swat_Black: 0x121418, Swat: 0x2e1a1a, Visor: 0x111216 } // Commander Raxen: armored black & crimson
            : {};

  root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    list.forEach((m) => {
      const mat = m as THREE.MeshStandardMaterial;
      if (!mat || !mat.color) return;
      if (mat.userData.origColorHex === undefined) {
        mat.userData.origColorHex = mat.color.getHex();
      }
      const name = (mat.name || '').trim();
      const lower = name.toLowerCase();

      if (skinHex !== null) {
        if (lower.includes('skin_darker') || lower.includes('skin_dark')) {
          mat.color.setHex(skinDarkerHex!);
          mat.roughness = 0.72;
          return;
        }
        if (lower.includes('skin') || lower.includes('flesh') || lower === 'face') {
          mat.color.setHex(skinHex);
          mat.roughness = 0.72;
          return;
        }
        if (lower === 'hair' || lower === 'eyebrows' || lower === 'moustache' || lower === 'beard') {
          mat.color.setHex(0x141110);
          return;
        }
      }

      if (outfitOverrides[name] !== undefined) {
        mat.color.setHex(outfitOverrides[name]);
        return;
      }

      if (preset === 'original') {
        mat.color.setHex(mat.userData.origColorHex as number);
      }
    });
  });
}

export const GLB_SLOT_META: Record<GlbSlotKey, { label: string; recommendedFile: string; packHint: string; targetHeight: number }> = {
  bruce: {
    label: 'Bruce (Main Character)',
    recommendedFile: 'Bruce.glb / .fbx / .obj',
    packHint: 'Main player character model. Falls back to the bundled realistic Ghanaian operative.',
    targetHeight: 1.85,
  },
  hero: {
    label: 'Slimboy (Crew Character)',
    recommendedFile: 'Slimboy.glb / .fbx / .obj',
    packHint: 'Slimboy remains a separate playable character and story companion.',
    targetHeight: 1.85,
  },
  agovi: {
    label: 'Agovi (Tactical)',
    recommendedFile: 'Agovi.glb / .fbx / .obj',
    packHint: 'Optional unique model for Agovi (falls back to Slimboy)',
    targetHeight: 1.84,
  },
  kweku: {
    label: 'Kweku Storm',
    recommendedFile: 'Kweku.glb / .fbx / .obj',
    packHint: 'Optional unique model for Kweku Storm (falls back to Slimboy)',
    targetHeight: 1.94,
  },
  enemy: {
    label: 'Enemy Troopers',
    recommendedFile: '1 or many .glb / .fbx / .obj',
    packHint: 'Select multiple files to mix different enemies across waves',
    targetHeight: 1.88,
  },
  boss: {
    label: 'Commander Raxen',
    recommendedFile: 'Boss.glb / .fbx / .obj',
    packHint: 'Optional boss model (falls back to an enemy model, scaled up)',
    targetHeight: 2.12,
  },
  weapon: {
    label: 'Hero Weapon',
    recommendedFile: 'AssaultRifle.glb / .fbx / .obj',
    packHint: 'Kenney Blaster Kit or Quaternius Guns Pack (CC0)',
    targetHeight: 0.34,
  },
  cover: {
    label: 'Cover Barricade',
    recommendedFile: 'barricade.glb / .fbx / .obj',
    packHint: 'Kenney Prototype Kit or City Kit (CC0)',
    targetHeight: 1.15,
  },
  pillar: {
    label: 'Arena Pillar',
    recommendedFile: 'column.glb / .fbx / .obj',
    packHint: 'Kenney City Kit / Modular Kit (CC0)',
    targetHeight: 4.4,
  },
  crate: {
    label: 'Supply Crate',
    recommendedFile: 'crate.glb / .fbx / .obj',
    packHint: 'Kenney Prototype Kit or Market Pack (CC0)',
    targetHeight: 1.05,
  },
};

export const GLB_SLOT_ORDER: GlbSlotKey[] = [
  'bruce',
  'hero',
  'agovi',
  'kweku',
  'enemy',
  'boss',
  'weapon',
  'cover',
  'pillar',
  'crate',
];

function stemOf(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '').toLowerCase();
}

function classifySlotFromName(fileName: string): GlbSlotKey | null {
  const name = stemOf(fileName);
  if (/bruce|main[_-]?player|protagonist/.test(name)) return 'bruce';
  if (/slimboy|leader|main[_-]?hero|player/.test(name)) return 'hero';
  if (/agovi|tactical|hacker|tech|scout/.test(name)) return 'agovi';
  if (/kweku|storm|heavy|titan|brute|tank|juggernaut/.test(name)) return 'kweku';
  if (/raxen|boss|commander|captain|chief|general|warlord/.test(name)) return 'boss';
  if (/enemy|trooper|guard|thug|bandit|merc|gang|hostile|grunt|mafia|goon/.test(name)) return 'enemy';
  if (/gun|rifle|pistol|weapon|carbine|shotgun|blaster|smg|ak|m4/.test(name)) return 'weapon';
  if (/crate|box|chest/.test(name)) return 'crate';
  if (/barricade|cover|barrier/.test(name)) return 'cover';
  if (/pillar|column/.test(name)) return 'pillar';
  if (/hero|soldier|swat/.test(name)) return 'hero';
  return null;
}

export class GlbAssetRegistry {
  private gltfLoader = new GLTFLoader();
  private fbxLoader = new FBXLoader();
  private mtlLoader = new MTLLoader();

  private entries = new Map<GlbSlotKey, LoadedGlbEntry>();
  private enemyEntries: LoadedGlbEntry[] = [];
  private errors = new Map<GlbSlotKey, string>();
  private listeners = new Set<(slot: GlbSlotKey) => void>();
  private disposed = false;
  private skinTone: SkinTonePreset = readSavedSkinTone();

  /** Release registry-owned source models and their shared GPU resources at shutdown. */
  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    const roots = new Set<THREE.Object3D>();
    for (const entry of this.entries.values()) roots.add(entry.scene);
    for (const entry of this.enemyEntries) roots.add(entry.scene);
    disposeObject3DResources(roots);
    this.entries.clear();
    this.enemyEntries = [];
    this.errors.clear();
    this.listeners.clear();
  }

  public getSkinTone(): SkinTonePreset {
    return this.skinTone;
  }

  public setSkinTone(preset: SkinTonePreset): void {
    if (this.skinTone === preset) return;
    this.skinTone = preset;
    if (typeof localStorage !== 'undefined') {
      try {
        localStorage.setItem(SKIN_TONE_KEY, preset);
      } catch {
        // ignore storage errors
      }
    }
    this.emit('hero');
    this.emit('enemy');
  }

  public subscribe(fn: (slot: GlbSlotKey) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit(slot: GlbSlotKey): void {
    this.listeners.forEach((fn) => fn(slot));
  }

  public getEntry(slot: GlbSlotKey): LoadedGlbEntry | null {
    if (slot === 'enemy') return this.enemyEntries[0] ?? this.entries.get('enemy') ?? null;
    return this.entries.get(slot) ?? null;
  }

  public getEnemyCount(): number {
    return this.enemyEntries.length;
  }

  public getStatuses(): GlbSlotStatus[] {
    return GLB_SLOT_ORDER.map((key) => {
      const meta = GLB_SLOT_META[key];
      if (key === 'enemy' && this.enemyEntries.length > 0) {
        const fileNames = this.enemyEntries.map((e) => e.fileName);
        const clipSet = Array.from(
          new Set(this.enemyEntries.flatMap((e) => e.animations.map((c) => c.name)))
        );
        return {
          key,
          label: meta.label,
          loaded: true,
          fileName:
            fileNames.length === 1
              ? fileNames[0]
              : `${fileNames.length} models (${fileNames[0]}...)`,
          fileNames,
          clips: clipSet,
          recommendedFile: meta.recommendedFile,
          packHint: meta.packHint,
          error: this.errors.get(key) ?? null,
        };
      }

      const entry = this.entries.get(key);
      return {
        key,
        label: meta.label,
        loaded: Boolean(entry),
        fileName: entry ? entry.fileName : null,
        fileNames: entry ? [entry.fileName] : [],
        clips: entry ? entry.animations.map((c) => c.name) : [],
        recommendedFile: meta.recommendedFile,
        packHint: meta.packHint,
        error: this.errors.get(key) ?? null,
      };
    });
  }

  private openDb(): Promise<IDBDatabase | null> {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        const req = indexedDB.open(ASSET_DB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(ASSET_STORE_NAME)) {
            db.createObjectStore(ASSET_STORE_NAME, { keyPath: 'slot' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  private async saveToDb(record: PersistedAssetRecord): Promise<void> {
    const db = await this.openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(ASSET_STORE_NAME, 'readwrite');
        tx.objectStore(ASSET_STORE_NAME).put(record);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      } catch {
        db.close();
        resolve();
      }
    });
  }

  private async deleteKeysFromDb(keys: string[]): Promise<void> {
    if (keys.length === 0) return;
    const db = await this.openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(ASSET_STORE_NAME, 'readwrite');
        const store = tx.objectStore(ASSET_STORE_NAME);
        for (const k of keys) store.delete(k);
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      } catch {
        db.close();
        resolve();
      }
    });
  }

  private async deleteEnemyKeysFromDb(): Promise<void> {
    const db = await this.openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(ASSET_STORE_NAME, 'readwrite');
        const store = tx.objectStore(ASSET_STORE_NAME);
        const req = store.getAllKeys();
        req.onsuccess = () => {
          const allKeys = (req.result as string[]) ?? [];
          for (const k of allKeys) {
            if (k === 'enemy' || String(k).startsWith('enemy:')) {
              store.delete(k);
            }
          }
        };
        tx.oncomplete = () => {
          db.close();
          resolve();
        };
        tx.onerror = () => {
          db.close();
          resolve();
        };
      } catch {
        db.close();
        resolve();
      }
    });
  }

  public async restoreSavedAssets(): Promise<void> {
    if (this.disposed) return;
    const db = await this.openDb();
    if (!db) return;
    if (this.disposed) { db.close(); return; }
    const records = await new Promise<PersistedAssetRecord[]>((resolve) => {
      try {
        const tx = db.transaction(ASSET_STORE_NAME, 'readonly');
        const req = tx.objectStore(ASSET_STORE_NAME).getAll();
        req.onsuccess = () => {
          db.close();
          resolve((req.result as PersistedAssetRecord[]) ?? []);
        };
        req.onerror = () => {
          db.close();
          resolve([]);
        };
      } catch {
        db.close();
        resolve([]);
      }
    });

    if (this.disposed) return;
    const enemyRecords: Array<{ idx: number; rec: PersistedAssetRecord }> = [];
    for (const rec of records) {
      if (rec.slot === 'enemy' || rec.slot.startsWith('enemy:')) {
        const idx = rec.slot === 'enemy' ? 0 : parseInt(rec.slot.split(':')[1] ?? '0', 10) || 0;
        enemyRecords.push({ idx, rec });
        continue;
      }
      if (!GLB_SLOT_ORDER.includes(rec.slot as GlbSlotKey)) continue;
      try {
        const entry = await this.parseEntry(
          rec.slot as GlbSlotKey,
          rec.modelName,
          rec.modelBuffer,
          rec.mtlText
        );
        if (this.disposed) { disposeObject3DResources([entry.scene]); return; }
        this.entries.set(rec.slot as GlbSlotKey, entry);
      } catch {
        // Ignore corrupted cached entry so startup never fails
      }
    }

    if (enemyRecords.length > 0) {
      enemyRecords.sort((a, b) => a.idx - b.idx);
      const restoredEnemies: LoadedGlbEntry[] = [];
      for (const item of enemyRecords) {
        try {
          const entry = await this.parseEntry(
            'enemy',
            item.rec.modelName,
            item.rec.modelBuffer,
            item.rec.mtlText
          );
          if (this.disposed) {
            disposeObject3DResources([entry.scene, ...restoredEnemies.map((restored) => restored.scene)]);
            return;
          }
          restoredEnemies.push(entry);
        } catch {
          // Ignore corrupted cached enemy entry
        }
      }
      this.enemyEntries = restoredEnemies;
      if (restoredEnemies[0]) {
        this.entries.set('enemy', restoredEnemies[0]);
      }
    }
  }

  /**
   * Loads the bundled CC0 Quaternius character cast (from /models/*.glb) for any slot
   * the user hasn't already overridden with their own uploaded file.
   */
  public async loadBundledDefaults(): Promise<void> {
    if (this.disposed) return;
    const realisticCharacterUrl = '/models/realistic/characters/special-forces-soldier-animated.glb';
    const defaults: Array<{ slot: GlbSlotKey; url: string; fileName: string }> = [
      { slot: 'bruce', url: realisticCharacterUrl, fileName: 'Bruce — Blackstar Tactical Operative (CC0)' },
      { slot: 'hero', url: realisticCharacterUrl, fileName: 'Slimboy — Blackstar Tactical Operative (CC0)' },
      { slot: 'agovi', url: realisticCharacterUrl, fileName: 'Agovi Tactical Operative (CC0)' },
      { slot: 'kweku', url: realisticCharacterUrl, fileName: 'Kweku Tactical Operative (CC0)' },
      { slot: 'boss', url: realisticCharacterUrl, fileName: 'Commander Raxen (CC0 tactical rig)' },
      { slot: 'weapon', url: '/models/weapons/carbine.glb', fileName: 'AR-1 Carbine (built-in)' },
    ];

    // Reuse one parsed skeleton/animation set for all default squad roles. Each spawned
    // character still receives its own SkeletonUtils clone and cloned materials.
    const parsedByUrl = new Map<string, Promise<LoadedGlbEntry>>();
    const loadEntry = (slot: GlbSlotKey, item: { url: string; fileName: string }) => {
      let pending = parsedByUrl.get(item.url);
      if (!pending) {
        pending = (async () => {
          const res = await fetch(item.url);
          if (!res.ok) throw new Error(`Bundled asset request failed: ${item.url} (${res.status})`);
          const buffer = await res.arrayBuffer();
          const urlExt = item.url.split('.').pop()?.split('?')[0]?.toLowerCase() ?? 'glb';
          return this.parseEntry(slot, item.fileName, buffer, null, urlExt);
        })();
        parsedByUrl.set(item.url, pending);
      }
      return pending;
    };

    let realisticSquadEntry: LoadedGlbEntry | null = null;
    await Promise.all(
      defaults.map(async (item) => {
        if (this.entries.has(item.slot)) return;
        try {
          const entry = await loadEntry(item.slot, item);
          if (this.disposed) return;
          if (item.url === realisticCharacterUrl) realisticSquadEntry = entry;
          if (!this.entries.has(item.slot)) {
            this.entries.set(item.slot, entry);
            this.emit(item.slot);
          }
        } catch {
          // Legacy character defaults are loaded below if the realistic asset is unavailable.
        }
      })
    );

    if (this.disposed) {
      const settled = await Promise.allSettled([...parsedByUrl.values()]);
      const roots = settled.flatMap((result) => result.status === 'fulfilled' ? [result.value.scene] : []);
      disposeObject3DResources(roots);
      return;
    }

    if (!realisticSquadEntry && ['bruce', 'hero', 'agovi', 'kweku', 'boss'].some((slot) => !this.entries.has(slot as GlbSlotKey))) {
      const legacyDefaults: Array<{ slot: GlbSlotKey; url: string; fileName: string }> = [
        { slot: 'bruce', url: '/models/realistic/man_base_rigged.glb', fileName: 'Bruce (bundled rig fallback)' },
        { slot: 'hero', url: '/models/slimboy.glb', fileName: 'Slimboy (built-in fallback)' },
        { slot: 'agovi', url: '/models/agovi.glb', fileName: 'Agovi (built-in fallback)' },
        { slot: 'kweku', url: '/models/kweku.glb', fileName: 'Kweku Storm (built-in fallback)' },
        { slot: 'boss', url: '/models/raxen.glb', fileName: 'Commander Raxen (built-in fallback)' },
      ];
      await Promise.all(legacyDefaults.map(async (item) => {
        if (this.entries.has(item.slot)) return;
        try {
          const res = await fetch(item.url);
          if (!res.ok) return;
          const urlExt = item.url.split('.').pop()?.split('?')[0]?.toLowerCase() ?? 'glb';
          const entry = await this.parseEntry(item.slot, item.fileName, await res.arrayBuffer(), null, urlExt);
          if (this.disposed) { disposeObject3DResources([entry.scene]); return; }
          if (!this.entries.has(item.slot)) {
            this.entries.set(item.slot, entry);
            this.emit(item.slot);
          }
        } catch {
          // Preserve procedural fallback if the legacy model cannot load.
        }
      }));
    }

    if (this.enemyEntries.length === 0) {
      if (realisticSquadEntry) {
        this.enemyEntries = [realisticSquadEntry];
        this.entries.set('enemy', realisticSquadEntry);
        this.emit('enemy');
      } else {
        const enemyDefaults = [
          { url: '/models/enemy_punk.glb', fileName: 'Street Enforcer (built-in fallback)' },
          { url: '/models/enemy_suit.glb', fileName: 'Black Crown Agent (built-in fallback)' },
          { url: '/models/enemy_worker.glb', fileName: 'Syndicate Heavy (built-in fallback)' },
        ];
        const loadedEnemies: LoadedGlbEntry[] = [];
        for (const item of enemyDefaults) {
          try {
            const res = await fetch(item.url);
            if (!res.ok) continue;
            const urlExt = item.url.split('.').pop()?.split('?')[0]?.toLowerCase() ?? 'glb';
            const entry = await this.parseEntry('enemy', item.fileName, await res.arrayBuffer(), null, urlExt);
            if (this.disposed) {
              disposeObject3DResources([entry.scene, ...loadedEnemies.map((loaded) => loaded.scene)]);
              return;
            }
            loadedEnemies.push(entry);
          } catch {
            // Ignore an individual missing fallback.
          }
        }
        if (loadedEnemies.length > 0 && this.enemyEntries.length === 0) {
          this.enemyEntries = loadedEnemies;
          this.entries.set('enemy', loadedEnemies[0]);
          this.emit('enemy');
        }
      }
    }
  }

  public async loadFromFile(slot: GlbSlotKey, file: File): Promise<GlbSlotStatus> {
    return this.loadFromFiles(slot, [file]);
  }

  private pairModelFiles(files: File[]): Array<{ modelFile: File; mtlFile: File | null }> {
    const modelFiles = files.filter((f) => MODEL_EXT_RE.test(f.name));
    const mtlFiles = files.filter((f) => /\.mtl$/i.test(f.name));
    const mtlByStem = new Map<string, File>();
    for (const m of mtlFiles) mtlByStem.set(stemOf(m.name), m);

    const list = modelFiles.length > 0 ? modelFiles : [files[0]];
    return list.map((modelFile) => {
      const exact = mtlByStem.get(stemOf(modelFile.name)) ?? null;
      const fallback = modelFiles.length === 1 && mtlFiles.length === 1 ? mtlFiles[0] : null;
      return { modelFile, mtlFile: exact ?? fallback };
    });
  }

  public async loadFromFiles(slot: GlbSlotKey, files: File[]): Promise<GlbSlotStatus> {
    if (this.disposed) return this.getStatuses().find((status) => status.key === slot)!;
    this.errors.delete(slot);
    if (files.length === 0) {
      throw new Error('No file selected');
    }

    const pairs = this.pairModelFiles(files);

    // Selecting multiple models on the Enemy slot builds a varied enemy pool!
    if (slot === 'enemy' && pairs.length > 1) {
      await this.replaceEnemyPool(pairs);
      return this.getStatuses().find((s) => s.key === 'enemy')!;
    }

    // Selecting multiple models on the Hero slot distributes them across Slimboy, Agovi, Kweku, and extra enemies!
    if (slot === 'hero' && pairs.length > 1) {
      await this.loadMultipleAndDistribute(files);
      return this.getStatuses().find((s) => s.key === 'hero')!;
    }

    const { modelFile, mtlFile } = pairs[0];
    const buffer = await modelFile.arrayBuffer();
    const mtlText = mtlFile ? await mtlFile.text() : null;

    if (slot === 'enemy') {
      await this.deleteEnemyKeysFromDb();
      const entry = await this.parseAndStore('enemy', modelFile.name, buffer, mtlText, true, mtlFile?.name ?? null, 'enemy');
      if (this.disposed) { disposeObject3DResources([entry.scene]); return this.getStatuses().find((s) => s.key === 'enemy')!; }
      this.enemyEntries = [entry];
      this.entries.set('enemy', entry);
      this.emit('enemy');
      return this.getStatuses().find((s) => s.key === 'enemy')!;
    }

    const entry = await this.parseAndStore(slot, modelFile.name, buffer, mtlText, true, mtlFile?.name ?? null, slot);
    if (this.disposed) { disposeObject3DResources([entry.scene]); return this.getStatuses().find((s) => s.key === slot)!; }
    this.entries.set(slot, entry);
    this.emit(slot);
    return this.getStatuses().find((s) => s.key === slot)!;
  }

  private async replaceEnemyPool(pairs: Array<{ modelFile: File; mtlFile: File | null }>): Promise<void> {
    if (this.disposed) return;
    await this.deleteEnemyKeysFromDb();
    if (this.disposed) return;
    const loaded: LoadedGlbEntry[] = [];
    for (let i = 0; i < pairs.length; i++) {
      const { modelFile, mtlFile } = pairs[i];
      const buffer = await modelFile.arrayBuffer();
      const mtlText = mtlFile ? await mtlFile.text() : null;
      const dbKey = i === 0 ? 'enemy' : `enemy:${i}`;
      const entry = await this.parseAndStore(
        'enemy',
        modelFile.name,
        buffer,
        mtlText,
        true,
        mtlFile?.name ?? null,
        dbKey
      );
      if (this.disposed) {
        disposeObject3DResources([entry.scene, ...loaded.map((loadedEntry) => loadedEntry.scene)]);
        return;
      }
      loaded.push(entry);
    }
    if (this.disposed) { disposeObject3DResources(loaded.map((entry) => entry.scene)); return; }
    this.enemyEntries = loaded;
    if (loaded[0]) this.entries.set('enemy', loaded[0]);
    else this.entries.delete('enemy');
    this.emit('enemy');
  }

  /**
   * Smart batch uploader: matches filenames by keyword (e.g. slimboy, agovi, kweku, boss, enemy, weapon)
   * and distributes any remaining character models across Slimboy -> Agovi -> Kweku -> Enemy Pool -> Boss.
   */
  public async loadMultipleAndDistribute(files: File[]): Promise<{ summary: string; assigned: GlbSlotKey[] }> {
    if (this.disposed) return { summary: '', assigned: [] };
    const pairs = this.pairModelFiles(files);
    if (pairs.length === 0) {
      throw new Error('No 3D model files selected');
    }

    const assignedSlots = new Set<GlbSlotKey>();
    const assignedSingle = new Map<GlbSlotKey, { modelFile: File; mtlFile: File | null }>();
    const enemyBatch: Array<{ modelFile: File; mtlFile: File | null }> = [];
    const unmatched: Array<{ modelFile: File; mtlFile: File | null }> = [];

    // Pass 1: assign obvious filename matches
    for (const pair of pairs) {
      const match = classifySlotFromName(pair.modelFile.name);
      if (match === 'enemy') {
        enemyBatch.push(pair);
      } else if (match && !assignedSingle.has(match)) {
        assignedSingle.set(match, pair);
      } else {
        unmatched.push(pair);
      }
    }

    // Pass 2: distribute remaining character files cleanly across the cast
    const fallbackOrder: GlbSlotKey[] = ['hero', 'agovi', 'kweku'];
    for (const slot of fallbackOrder) {
      if (!assignedSingle.has(slot) && unmatched.length > 0) {
        assignedSingle.set(slot, unmatched.shift()!);
      }
    }

    // If 4+ files remain and no enemy files matched yet, give at least one to enemies and one to boss before pooling extras
    if (enemyBatch.length === 0 && unmatched.length > 0) {
      enemyBatch.push(unmatched.shift()!);
    }
    if (!assignedSingle.has('boss') && unmatched.length > 0) {
      assignedSingle.set('boss', unmatched.shift()!);
    }
    // Any remaining unmatched models enrich the enemy variety pool!
    while (unmatched.length > 0) {
      enemyBatch.push(unmatched.shift()!);
    }

    const failed: string[] = [];

    for (const [slot, pair] of assignedSingle.entries()) {
      if (this.disposed) break;
      this.errors.delete(slot);
      try {
        const buffer = await pair.modelFile.arrayBuffer();
        const mtlText = pair.mtlFile ? await pair.mtlFile.text() : null;
        const entry = await this.parseAndStore(
          slot,
          pair.modelFile.name,
          buffer,
          mtlText,
          true,
          pair.mtlFile?.name ?? null,
          slot
        );
        if (this.disposed) { disposeObject3DResources([entry.scene]); break; }
        this.entries.set(slot, entry);
        assignedSlots.add(slot);
        this.emit(slot);
      } catch {
        failed.push(pair.modelFile.name);
      }
    }

    if (this.disposed) return { summary: '', assigned: [] };

    if (enemyBatch.length > 0) {
      this.errors.delete('enemy');
      try {
        await this.replaceEnemyPool(enemyBatch);
        assignedSlots.add('enemy');
      } catch {
        failed.push(...enemyBatch.map((b) => b.modelFile.name));
      }
    }

    const parts: string[] = [];
    for (const slot of ['hero', 'agovi', 'kweku', 'boss', 'weapon', 'cover', 'pillar', 'crate'] as GlbSlotKey[]) {
      if (assignedSlots.has(slot)) parts.push(GLB_SLOT_META[slot].label);
    }
    if (assignedSlots.has('enemy')) {
      parts.push(
        this.enemyEntries.length > 1
          ? `Enemies (${this.enemyEntries.length} models)`
          : 'Enemy Troopers'
      );
    }

    const baseMsg = parts.length > 0
      ? `Distributed ${pairs.length - failed.length} model${pairs.length - failed.length === 1 ? '' : 's'} → ${parts.join(', ')}`
      : 'Could not load selected files.';
    const summary = failed.length > 0 ? `${baseMsg} (${failed.length} failed)` : baseMsg;
    return { summary, assigned: Array.from(assignedSlots) };
  }

  private async parseEntry(
    slot: GlbSlotKey,
    modelName: string,
    modelBuffer: ArrayBuffer,
    mtlText: string | null,
    formatHint?: string
  ): Promise<LoadedGlbEntry> {
    const ext = (formatHint ?? modelName.split('.').pop() ?? '').toLowerCase();
    let root: THREE.Group;
    let animations: THREE.AnimationClip[] = [];

    if (ext === 'glb' || ext === 'gltf') {
      const parseCopy = modelBuffer.slice(0);
      const gltf = await new Promise<GLTF>((resolve, reject) => {
        this.gltfLoader.parse(parseCopy, '', resolve, reject);
      });
      root = gltf.scene;
      animations = gltf.animations ?? [];
    } else if (ext === 'fbx') {
      const parseCopy = modelBuffer.slice(0);
      const fbx = this.fbxLoader.parse(parseCopy, '');
      root = fbx;
      animations = fbx.animations ?? [];
    } else if (ext === 'obj') {
      const objText = new TextDecoder().decode(modelBuffer);
      const loader = new OBJLoader();
      if (mtlText) {
        const materials = this.mtlLoader.parse(mtlText, '');
        materials.preload();
        loader.setMaterials(materials);
      }
      root = loader.parse(objText);
      // Ensure bare OBJ meshes without materials receive a crisp neutral PBR material
      if (!mtlText) {
        const fallbackMat = new THREE.MeshStandardMaterial({
          color: slot === 'enemy' || slot === 'boss' ? 0x6b4d44 : 0x9aa2a8,
          roughness: 0.78,
          metalness: 0.08,
          flatShading: true,
        });
        root.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            if (!mesh.material || (Array.isArray(mesh.material) && mesh.material.length === 0)) {
              mesh.material = fallbackMat;
            }
          }
        });
      }
    } else {
      throw new Error(`Unsupported format ".${ext}". Use .glb, .gltf, .fbx, or .obj.`);
    }

    root.updateMatrixWorld(true);

    const capTex = (tex: THREE.Texture | null | undefined, maxDim = 512): void => {
      if (!tex || !tex.image || typeof document === 'undefined') return;
      const img = tex.image as { width?: number; height?: number };
      const w = img.width ?? 0;
      const h = img.height ?? 0;
      if (w <= maxDim && h <= maxDim) return;
      try {
        const s = maxDim / Math.max(w, h);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * s));
        canvas.height = Math.max(1, Math.round(h * s));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(tex.image as CanvasImageSource, 0, 0, canvas.width, canvas.height);
        tex.image = canvas;
        tex.anisotropy = 1;
        tex.needsUpdate = true;
      } catch {
        // leave original texture if canvas draw fails
      }
    };

    // Enable shadows and tune PBR response nicely for uploaded models
    root.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const matAny = m as THREE.MeshStandardMaterial;
          capTex(matAny?.map, 512);
          capTex(matAny?.normalMap, 512);
          capTex(matAny?.roughnessMap, 512);
          capTex(matAny?.metalnessMap, 512);
          if (matAny && 'envMapIntensity' in matAny) {
            let recompile = false;
            matAny.envMapIntensity = 0.9;
            if (matAny.flatShading) {
              matAny.flatShading = false;
              recompile = true;
            }
            if (Number.isFinite(matAny.roughness)) {
              matAny.roughness = THREE.MathUtils.clamp(matAny.roughness, 0.42, 0.92);
            }
            if (recompile) matAny.needsUpdate = true;
          }
          // Ensure base-colour maps render in sRGB; data maps keep their linear colour space.
          if (matAny?.map && matAny.map.colorSpace !== THREE.SRGBColorSpace) {
            matAny.map.colorSpace = THREE.SRGBColorSpace;
            matAny.map.needsUpdate = true;
          }
        });
      }
    });

    const box = new THREE.Box3().setFromObject(root);
    const size = box.getSize(new THREE.Vector3());
    const minY = isFinite(box.min.y) ? box.min.y : 0;

    return {
      scene: root,
      animations,
      size,
      bottomOffset: -minY,
      fileName: modelName,
    };
  }

  private async parseAndStore(
    slot: GlbSlotKey,
    modelName: string,
    modelBuffer: ArrayBuffer,
    mtlText: string | null,
    persist: boolean,
    mtlName: string | null = null,
    dbSlotKey: string = slot
  ): Promise<LoadedGlbEntry> {
    try {
      const entry = await this.parseEntry(slot, modelName, modelBuffer, mtlText);
      if (persist) {
        await this.saveToDb({
          slot: dbSlotKey,
          modelName,
          modelBuffer,
          mtlName,
          mtlText,
          savedAt: Date.now(),
        });
      }
      return entry;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to parse 3D model file';
      this.errors.set(slot, msg);
      this.emit(slot);
      throw err;
    }
  }

  public clearSlot(slot: GlbSlotKey): void {
    this.entries.delete(slot);
    this.errors.delete(slot);
    if (slot === 'enemy') {
      this.enemyEntries = [];
      this.deleteEnemyKeysFromDb().catch(() => {});
    } else {
      this.deleteKeysFromDb([slot]).catch(() => {});
    }
    this.emit(slot);
  }

  /**
   * Clones an uploaded model fitted to a target bounding box or height,
   * pivoted cleanly at bottom-center (y = 0).
   */
  public instantiateProp(
    slot: GlbSlotKey,
    targetW: number,
    targetH: number,
    targetD: number
  ): THREE.Group | null {
    const entry = this.getEntry(slot);
    if (!entry) return null;

    const wrapper = new THREE.Group();
    const cloned = SkeletonUtils.clone(entry.scene) as THREE.Object3D;

    if (slot === 'weapon') {
      const targetLen = Math.max(targetW, targetH, targetD);
      // Orient weapon so its longest horizontal dimension runs along +Z (barrel forward)
      if (entry.size.x > entry.size.z * 1.15) {
        cloned.rotation.y = Math.PI * 0.5;
      }
      const longest = Math.max(entry.size.x, entry.size.y, entry.size.z, 0.001);
      const weaponScale = targetLen / longest;
      cloned.scale.setScalar(weaponScale);

      cloned.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(cloned);
      const center = box.getCenter(new THREE.Vector3());
      cloned.position.x -= center.x;
      cloned.position.y -= center.y;
      // Place grip near back-third so barrel extends cleanly forward (+Z)
      cloned.position.z -= center.z - (box.max.z - box.min.z) * 0.14;

      wrapper.add(cloned);
      return wrapper;
    }

    const sx = entry.size.x > 0.001 ? targetW / entry.size.x : 1;
    const sy = entry.size.y > 0.001 ? targetH / entry.size.y : 1;
    const sz = entry.size.z > 0.001 ? targetD / entry.size.z : 1;

    const scale = slot === 'pillar' ? sy : Math.min(Math.max(sx, sy, sz), (sx + sy + sz) / 3);
    cloned.scale.setScalar(scale);

    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const center = box.getCenter(new THREE.Vector3());
    cloned.position.x -= center.x;
    cloned.position.z -= center.z;
    cloned.position.y -= box.min.y;

    wrapper.add(cloned);
    return wrapper;
  }

  /**
   * Clones an animated character model fitted to targetHeight, with bottom-center at y=0,
   * and returns an AnimationMixer + fuzzy-mapped clips.
   * Supports dedicated hero slots (with fallback to Slimboy 'hero'), dedicated 'boss' (with fallback to enemy pool),
   * and round-robin variety across multiple uploaded 'enemy' models.
   */
  public instantiateCharacter(
    slot: CharacterSlotKey,
    targetHeight: number,
    variantIndex = 0
  ): {
    group: THREE.Group;
    mixer: THREE.AnimationMixer | null;
    actions: Partial<Record<'idle' | 'walk' | 'run' | 'sprint' | 'jump' | 'fall' | 'roll' | 'dive' | 'vault' | 'shoot' | 'death', THREE.AnimationAction>>;
  } | null {
    let entry: LoadedGlbEntry | null = null;
    if (slot === 'enemy') {
      if (this.enemyEntries.length > 0) {
        const idx = Math.abs(variantIndex) % this.enemyEntries.length;
        entry = this.enemyEntries[idx];
      } else {
        entry = this.entries.get('enemy') ?? null;
      }
    } else if (slot === 'boss') {
      entry =
        this.entries.get('boss') ??
        (this.enemyEntries.length > 0 ? this.enemyEntries[this.enemyEntries.length - 1] : null) ??
        this.entries.get('enemy') ??
        null;
    } else if (slot === 'bruce') {
      entry = this.entries.get('bruce') ?? this.entries.get('hero') ?? null;
    } else if (slot === 'agovi' || slot === 'kweku') {
      entry = this.entries.get(slot) ?? this.entries.get('hero') ?? null;
    } else {
      entry = this.entries.get('hero') ?? null;
    }
    if (!entry) return null;

    const wrapper = new THREE.Group();
    const cloned = SkeletonUtils.clone(entry.scene) as THREE.Object3D;

    // Clone materials per instance so per-character Ghanaian skin tone & hit flash never bleed across clones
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

    // Apply natural Ghanaian dark skin tone & modern tactical/street outfit colors
    applyCharacterAppearance(cloned, slot, this.skinTone, variantIndex);

    const scale = entry.size.y > 0.001 ? targetHeight / entry.size.y : 1;
    cloned.scale.setScalar(scale);

    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const center = box.getCenter(new THREE.Vector3());
    cloned.position.x -= center.x;
    cloned.position.z -= center.z;
    cloned.position.y -= box.min.y;

    wrapper.add(cloned);

    let mixer: THREE.AnimationMixer | null = null;
    const actions: Partial<Record<'idle' | 'walk' | 'run' | 'sprint' | 'jump' | 'fall' | 'roll' | 'dive' | 'vault' | 'shoot' | 'death', THREE.AnimationAction>> = {};

    if (entry.animations.length > 0) {
      mixer = new THREE.AnimationMixer(cloned);
      const findClip = (patterns: RegExp[]): THREE.AnimationClip | undefined => {
        for (const pat of patterns) {
          const hit = entry.animations.find((c) => pat.test(c.name));
          if (hit) return hit;
        }
        return undefined;
      };

      const idleClip = findClip([/idle/i, /stand/i, /breath/i]) ?? entry.animations[0];
      const walkClip = findClip([/walk/i, /jog/i, /run/i]);
      const runClip = findClip([/run/i, /jog/i, /sprint/i, /walk/i]);
      const sprintClip = findClip([/sprint/i, /run.*fast/i, /run/i]);
      const jumpClip = findClip([/jump/i, /hop/i, /leap/i]);
      const fallClip = findClip([/fall/i, /air/i, /jump/i]);
      const rollClip = findClip([/roll/i, /dodge/i, /evade/i, /tumble/i]);
      const diveClip = findClip([/dive/i, /leap/i, /roll/i, /jump/i]);
      const vaultClip = findClip([/vault/i, /climb/i, /hurdle/i, /jump/i]);
      const shootClip = findClip([/shoot/i, /fire/i, /attack/i, /gun/i, /punch/i]);
      const deathClip = findClip([/death/i, /die/i, /dead/i, /fall.*back/i]);

      if (idleClip) actions.idle = mixer.clipAction(idleClip);
      if (walkClip) actions.walk = mixer.clipAction(walkClip);
      if (runClip) actions.run = mixer.clipAction(runClip);
      if (sprintClip) actions.sprint = mixer.clipAction(sprintClip);
      if (jumpClip) {
        actions.jump = mixer.clipAction(jumpClip);
        actions.jump.setLoop(THREE.LoopOnce, 1);
        actions.jump.clampWhenFinished = true;
      }
      if (fallClip) actions.fall = mixer.clipAction(fallClip);
      if (rollClip) {
        actions.roll = mixer.clipAction(rollClip);
        actions.roll.setLoop(THREE.LoopOnce, 1);
        actions.roll.clampWhenFinished = true;
      }
      if (diveClip) {
        actions.dive = mixer.clipAction(diveClip);
        actions.dive.setLoop(THREE.LoopOnce, 1);
        actions.dive.clampWhenFinished = true;
      }
      if (vaultClip) {
        actions.vault = mixer.clipAction(vaultClip);
        actions.vault.setLoop(THREE.LoopOnce, 1);
        actions.vault.clampWhenFinished = true;
      }
      if (shootClip) {
        actions.shoot = mixer.clipAction(shootClip);
        actions.shoot.setLoop(THREE.LoopOnce, 1);
      }
      if (deathClip) {
        actions.death = mixer.clipAction(deathClip);
        actions.death.setLoop(THREE.LoopOnce, 1);
        actions.death.clampWhenFinished = true;
      }
    }

    return { group: wrapper, mixer, actions };
  }
}
