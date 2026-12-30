import { useState } from 'react';
import { ChevronDown, ChevronUp, RotateCcw, Upload, Check, X } from 'lucide-react';
import type { GlbSlotKey, GlbSlotStatus, MovementConfig, SkinTonePreset } from '../game/types';

interface AssetTuningDockProps {
  open: boolean;
  onToggleOpen: () => void;
  config: MovementConfig;
  onConfigChange: (next: MovementConfig) => void;
  onResetConfig: () => void;
  onRespawnWave: () => void;
  slots: GlbSlotStatus[];
  onUploadGlb: (slot: GlbSlotKey, files: File[]) => void;
  onUploadMultiple: (files: File[]) => void;
  onClearGlb: (slot: GlbSlotKey) => void;
  distributeStatus?: string | null;
  skinTone: SkinTonePreset;
  onSkinToneChange: (preset: SkinTonePreset) => void;
}

const SKIN_TONE_OPTIONS: Array<{ id: SkinTonePreset; label: string; swatch: string }> = [
  { id: 'deep_ebony', label: 'Deep Ebony', swatch: '#3d2214' },
  { id: 'rich_dark', label: 'Rich Dark', swatch: '#54321e' },
  { id: 'warm_brown', label: 'Warm Brown', swatch: '#74472c' },
  { id: 'original', label: 'Original', swatch: '#cdac85' },
];

const SLIDER_SPECS: Array<{
  key: keyof MovementConfig;
  label: string;
  min: number;
  max: number;
  step: number;
  unit: string;
}> = [
  { key: 'gravity', label: 'Gravity', min: 14, max: 42, step: 0.5, unit: 'm/s²' },
  { key: 'walkSpeed', label: 'Walk Speed', min: 1.8, max: 6, step: 0.2, unit: 'm/s' },
  { key: 'runSpeed', label: 'Run Speed', min: 4.5, max: 14, step: 0.2, unit: 'm/s' },
  { key: 'sprintSpeed', label: 'Sprint Speed', min: 7.5, max: 18, step: 0.2, unit: 'm/s' },
  { key: 'groundAccel', label: 'Ground Accel', min: 20, max: 120, step: 2, unit: '' },
  { key: 'airAccel', label: 'Air Accel', min: 8, max: 60, step: 1, unit: '' },
  { key: 'heightAccel', label: 'Apex Hang', min: 0, max: 0.75, step: 0.02, unit: '' },
  { key: 'jumpVelocity', label: 'Jump Force', min: 7, max: 18, step: 0.2, unit: 'm/s' },
  { key: 'doubleJumpVelocity', label: 'Double Jump', min: 7, max: 17, step: 0.2, unit: 'm/s' },
  { key: 'coyoteTime', label: 'Coyote Time', min: 0, max: 0.3, step: 0.01, unit: 's' },
  { key: 'jumpBufferTime', label: 'Jump Buffer', min: 0, max: 0.3, step: 0.01, unit: 's' },
  { key: 'rollSpeed', label: 'Roll Speed', min: 7, max: 18, step: 0.2, unit: 'm/s' },
];

export function AssetTuningDock({
  open,
  onToggleOpen,
  config,
  onConfigChange,
  onResetConfig,
  onRespawnWave,
  slots,
  onUploadGlb,
  onUploadMultiple,
  onClearGlb,
  distributeStatus,
  skinTone,
  onSkinToneChange,
}: AssetTuningDockProps) {
  const [tab, setTab] = useState<'physics' | 'glb'>('physics');

  return (
    <div
      className="blackstar-asset-dock fixed bottom-4 left-1/2 -translate-x-1/2 z-30 flex flex-col items-center pointer-events-none"
      style={{ width: 'min(880px, 92vw)' }}
    >
      {/* Collapsible handle */}
      <button
        type="button"
        onClick={onToggleOpen}
        className="pointer-events-auto flex items-center gap-1.5 px-3 py-1 text-[11px] font-medium bg-[rgba(14,20,27,0.88)] text-[rgba(243,240,232,0.86)] border border-[rgba(255,255,255,0.16)] border-b-0 hover:text-[#f59e0b] transition-colors cursor-pointer"
        aria-expanded={open}
        aria-controls={open ? "blackstar-asset-dock-panel" : undefined}
      >
        {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
        <span>{open ? 'Hide Lab' : 'Physics & 3D Assets'}</span>
      </button>

      {open && (
        <div id="blackstar-asset-dock-panel" className="pointer-events-auto w-full bg-[rgba(14,20,27,0.92)] border border-[rgba(255,255,255,0.16)] p-4 shadow-2xl">
          {/* Header tabs + actions */}
          <div className="flex items-center justify-between gap-4 pb-3 mb-3 border-b border-[rgba(255,255,255,0.1)]">
            <div className="flex items-center gap-1 p-0.5 bg-[rgba(255,255,255,0.06)]">
              <button
                type="button"
                onClick={() => setTab('physics')}
                aria-pressed={tab === 'physics'}
                className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === 'physics'
                    ? 'bg-[#f59e0b] text-[#0e141b]'
                    : 'text-[rgba(243,240,232,0.75)] hover:text-[#f3f0e8]'
                }`}
              >
                Movement Feel
              </button>
              <button
                type="button"
                onClick={() => setTab('glb')}
                aria-pressed={tab === 'glb'}
                className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === 'glb'
                    ? 'bg-[#f59e0b] text-[#0e141b]'
                    : 'text-[rgba(243,240,232,0.75)] hover:text-[#f3f0e8]'
                }`}
              >
                3D Asset Slots
              </button>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onRespawnWave}
                className="px-3 py-1.5 text-xs font-medium bg-[rgba(255,255,255,0.08)] text-[#f3f0e8] border border-[rgba(255,255,255,0.14)] hover:bg-[rgba(255,255,255,0.14)] transition-colors cursor-pointer whitespace-nowrap"
              >
                Respawn Wave
              </button>
              {tab === 'physics' && (
                <button
                  type="button"
                  onClick={onResetConfig}
                  className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[rgba(255,255,255,0.08)] text-[rgba(243,240,232,0.85)] border border-[rgba(255,255,255,0.14)] hover:bg-[rgba(255,255,255,0.14)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          {tab === 'physics' ? (
            <div
              role="region"
              aria-label="Physics tuning controls"
              tabIndex={0}
              className="blackstar-scroll-region grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-x-5 gap-y-3 max-h-48 overflow-y-auto kestrel-scroll pr-1"
            >
              {SLIDER_SPECS.map((s) => (
                <label key={s.key} className="flex flex-col gap-1">
                  <div className="flex justify-between text-[11px] font-mono-num">
                    <span className="text-[rgba(243,240,232,0.78)]">{s.label}</span>
                    <span className="text-[#f59e0b]">
                      {config[s.key].toFixed(s.step < 0.1 ? 2 : 1)}
                      {s.unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    className="kestrel-slider"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={config[s.key]}
                    onChange={(e) =>
                      onConfigChange({
                        ...config,
                        [s.key]: parseFloat(e.target.value),
                      })
                    }
                  />
                </label>
              ))}
            </div>
          ) : (
            <div
              role="region"
              aria-label="3D model upload slots"
              tabIndex={0}
              className="blackstar-scroll-region flex flex-col gap-2.5 max-h-60 overflow-y-auto kestrel-scroll pr-1"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 bg-[rgba(245,158,11,0.08)] border border-[rgba(245,158,11,0.32)]">
                <p className="text-[11px] text-[rgba(243,240,232,0.82)] leading-snug">
                  Select <span className="text-[#f3f0e8] font-medium">multiple models at once</span> (.glb, .gltf, .fbx, or .obj + .mtl). Matching names auto-assign to <span className="text-[#f59e0b]">Slimboy, Agovi, Kweku, Raxen &amp; Enemies</span>; extra models distribute automatically across the cast and enemy pool.
                </p>
                <label className="shrink-0 flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#f59e0b] text-[#0e141b] hover:bg-[#fbbf24] transition-colors cursor-pointer whitespace-nowrap focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#f6bd45]">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Auto-Distribute Batch</span>
                  <input
                    type="file"
                    accept=".glb,.gltf,.fbx,.obj,.mtl"
                    multiple
                    className="sr-only"
                    aria-label="Choose multiple 3D model files for automatic distribution"
                    onChange={(e) => {
                      const list = e.target.files ? Array.from(e.target.files) : [];
                      if (list.length > 0) onUploadMultiple(list);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              {distributeStatus && (
                <div role="status" aria-live="polite" className="text-[11px] text-[#38bdf8] font-mono-num px-1">
                  {distributeStatus}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 bg-[rgba(255,255,255,0.03)] border border-[rgba(255,255,255,0.1)]">
                <span className="text-[11px] font-medium text-[rgba(243,240,232,0.82)]">
                  Character Skin Tone (applies to built-in &amp; uploaded models)
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {SKIN_TONE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onSkinToneChange(opt.id)}
                      aria-label={`Set character skin tone to ${opt.label}`}
                      aria-pressed={skinTone === opt.id}
                      className={`flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium border transition-colors cursor-pointer ${
                        skinTone === opt.id
                          ? 'border-[#f59e0b] bg-[rgba(245,158,11,0.14)] text-[#f3f0e8]'
                          : 'border-[rgba(255,255,255,0.14)] bg-[rgba(255,255,255,0.04)] text-[rgba(243,240,232,0.72)] hover:border-[rgba(255,255,255,0.3)]'
                      }`}
                    >
                      <span
                        className="w-3 h-3 inline-block border border-[rgba(255,255,255,0.28)]"
                        style={{ backgroundColor: opt.swatch }}
                      />
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                {slots.map((slot) => (
                  <div
                    key={slot.key}
                    className="flex flex-col justify-between gap-2 p-2.5 bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.1)]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#f3f0e8] truncate">{slot.label}</div>
                        <div className="text-[11px] text-[rgba(243,240,232,0.55)] truncate" title={slot.packHint}>
                          {slot.recommendedFile}
                        </div>
                      </div>
                      {slot.loaded && (
                        <button
                          type="button"
                          onClick={() => onClearGlb(slot.key)}
                          className="p-1 text-[rgba(243,240,232,0.6)] hover:text-[#ef4444] cursor-pointer shrink-0"
                          title="Revert to built-in low-poly mesh"
                          aria-label={`Clear uploaded model for ${slot.label} and restore the built-in model`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    {slot.error && (
                      <div role="alert" aria-live="assertive" className="text-[11px] text-[#f87171] truncate">{slot.error}</div>
                    )}

                    <label className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap bg-[rgba(255,255,255,0.06)] border-[rgba(255,255,255,0.14)] hover:border-[#f59e0b] text-[#f3f0e8] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#f6bd45]">
                      {slot.loaded ? <Check className="w-3 h-3 text-[#38bdf8]" /> : <Upload className="w-3 h-3" />}
                      <span className="truncate max-w-[160px]">
                        {slot.loaded ? slot.fileName : 'Upload 3D file'}
                      </span>
                      <input
                        type="file"
                        accept=".glb,.gltf,.fbx,.obj,.mtl"
                        multiple
                        className="sr-only"
                        aria-label={`Choose 3D model files for ${slot.label}`}
                        onChange={(e) => {
                          const list = e.target.files ? Array.from(e.target.files) : [];
                          if (list.length > 0) onUploadGlb(slot.key, list);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {slot.loaded && slot.fileNames && slot.fileNames.length > 1 && (
                      <div className="text-[10px] text-[#f59e0b] truncate font-mono-num" title={slot.fileNames.join(', ')}>
                        {slot.fileNames.join(', ')}
                      </div>
                    )}
                    {slot.loaded && slot.clips.length > 0 && (
                      <div className="text-[10px] text-[#38bdf8] truncate font-mono-num">
                        Clips: {slot.clips.slice(0, 5).join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
