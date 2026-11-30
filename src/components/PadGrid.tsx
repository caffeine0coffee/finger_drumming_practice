import { useEffect, useRef } from 'react';
import { DRUM_SOUNDS, midiNoteToName } from '../constants/drumSounds';
import { PAD_TO_KEY_LABEL, VISUAL_PAD_ROWS } from '../constants/presets';
import { padHitBus } from '../events/padHitBus';
import { practiceBus } from '../events/practiceBus';
import { getActivePreset, useAppStore } from '../store/useAppStore';
import type { InputSource, PadMapping } from '../types/drum';

interface PadGridProps {
  onTriggerPad: (padIndex: number, velocity: number, source: InputSource) => void;
}

/**
 * Akai MPD218 4x4 Hardware Pad Grid.
 * High-frequency hit illumination, velocity bar, press animation, and upcoming drill target guides
 * are driven directly via DOM refs subscribed to `padHitBus` & `practiceBus` (zero React re-renders).
 */
export function PadGrid({ onTriggerPad }: PadGridProps) {
  const presets = useAppStore((s) => s.presets);
  const activePresetId = useAppStore((s) => s.activePresetId);
  const selectedPadIndex = useAppStore((s) => s.selectedPadIndex);
  const midiLearnPadIndex = useAppStore((s) => s.midiLearnPadIndex);
  const showKeyHints = useAppStore((s) => s.showKeyHints);
  const showMidiNotes = useAppStore((s) => s.showMidiNotes);
  const customSampleNames = useAppStore((s) => s.customSampleNames);
  const selectPad = useAppStore((s) => s.selectPad);

  const activePreset = getActivePreset({ presets, activePresetId });

  // Imperative DOM refs for zero-rerender 60fps+ pad illumination & practice guides
  const padElRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const glowElRefs = useRef<(HTMLDivElement | null)[]>([]);
  const guideElRefs = useRef<(HTMLDivElement | null)[]>([]);
  const handHintRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const velBarRefs = useRef<(HTMLDivElement | null)[]>([]);
  const decayTimers = useRef<Record<number, number>>({});

  useEffect(() => {
    const unsubHit = padHitBus.subscribe((event) => {
      const idx = event.padIndex;
      const padEl = padElRefs.current[idx];
      const glowEl = glowElRefs.current[idx];
      const velBarEl = velBarRefs.current[idx];
      const sound = DRUM_SOUNDS[event.soundId];
      const color = sound?.color ?? '#f59e0b';
      const velRatio = Math.max(0.15, Math.min(1, event.velocity / 127));

      if (padEl) {
        padEl.classList.add('mpd-pad-pressed');
        padEl.style.borderColor = color;
      }

      if (glowEl) {
        glowEl.style.transition = 'none';
        glowEl.style.opacity = String(0.25 + velRatio * 0.55);
        glowEl.style.background = `radial-gradient(circle at 50% 45%, ${color} 0%, transparent 74%)`;
        // Force reflow for crisp re-trigger on rapid 16th/32nd notes
        void glowEl.offsetWidth;
        glowEl.style.transition = 'opacity 180ms ease-out';
        glowEl.style.opacity = '0';
      }

      if (velBarEl) {
        velBarEl.style.transition = 'none';
        velBarEl.style.width = `${Math.round(velRatio * 100)}%`;
        velBarEl.style.backgroundColor = color;
        velBarEl.style.opacity = '1';
        void velBarEl.offsetWidth;
        velBarEl.style.transition = 'opacity 280ms ease-out';
        velBarEl.style.opacity = '0.25';
      }

      if (decayTimers.current[idx]) {
        window.clearTimeout(decayTimers.current[idx]);
      }
      decayTimers.current[idx] = window.setTimeout(() => {
        if (padEl) {
          padEl.classList.remove('mpd-pad-pressed');
          padEl.style.borderColor = '';
        }
      }, 95);
    });

    const unsubGuide = practiceBus.onGuide((guide) => {
      const activeSet = new Set(guide.padIndices);
      for (let i = 0; i < 16; i++) {
        const guideEl = guideElRefs.current[i];
        const hintEl = handHintRefs.current[i];
        const isTarget = activeSet.has(i);
        if (guideEl) {
          guideEl.style.opacity = isTarget ? '1' : '0';
          guideEl.style.borderColor = guide.accent ? '#f59e0b' : '#38bdf8';
        }
        if (hintEl) {
          const hint = guide.handHints?.[i];
          if (isTarget && hint) {
            hintEl.textContent = hint;
            hintEl.style.opacity = '1';
          } else {
            hintEl.style.opacity = '0';
          }
        }
      }
    });

    return () => {
      unsubHit();
      unsubGuide();
      for (const timer of Object.values(decayTimers.current)) {
        window.clearTimeout(timer);
      }
    };
  }, []);

  const padMap = new Map<number, PadMapping>(activePreset.pads.map((p) => [p.padIndex, p]));

  const handlePointerDown = (padIndex: number, e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    selectPad(padIndex);
    // Estimate velocity from vertical tap position on the pad (bottom = softer, top/center = harder)
    const rect = e.currentTarget.getBoundingClientRect();
    const relY = 1 - Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const velocity = Math.round(68 + relY * 52);
    onTriggerPad(padIndex, velocity, 'pointer');
  };

  return (
    <div className="studio-panel rounded-2xl p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="font-mono-tech text-[11px] font-semibold uppercase tracking-widest text-zinc-400">
            AKAI MPD218 · 4×4 PAD MATRIX
          </span>
          {midiLearnPadIndex !== null && (
            <span className="animate-pulse rounded bg-amber-500/20 px-2 py-0.5 font-mono-tech text-[11px] font-semibold text-amber-300">
              MIDI LEARN: PAD {midiLearnPadIndex + 1} — 物理パッドを叩いてください
            </span>
          )}
        </div>
        <span className="font-mono-tech text-[11px] text-zinc-500">
          Shift=Accent · Alt=Ghost
        </span>
      </div>

      {/* 4x4 Pad Matrix */}
      <div
        className="grid grid-cols-4 gap-2.5 sm:gap-3.5"
        role="group"
        aria-label="MPD218 4x4 Drum Pads"
      >
        {VISUAL_PAD_ROWS.flat().map((padIndex) => {
          const pad = padMap.get(padIndex);
          if (!pad) return null;

          const sound = DRUM_SOUNDS[pad.soundId];
          const isSelected = selectedPadIndex === padIndex;
          const isLearning = midiLearnPadIndex === padIndex;
          const hasCustomWav = Boolean(customSampleNames[padIndex]);
          const keyLabel = PAD_TO_KEY_LABEL[padIndex];
          const displayLabel = pad.customLabel?.trim() || sound.shortName;

          return (
            <button
              key={padIndex}
              id={`drum-pad-${padIndex + 1}`}
              ref={(el) => {
                padElRefs.current[padIndex] = el;
              }}
              type="button"
              onPointerDown={(e) => handlePointerDown(padIndex, e)}
              className={`mpd-pad group relative flex aspect-square select-none flex-col justify-between overflow-hidden rounded-xl border p-2.5 text-left outline-none sm:p-3 ${
                isLearning
                  ? 'border-amber-400 ring-2 ring-amber-400/40'
                  : isSelected
                    ? 'border-zinc-400/60 ring-1 ring-white/15'
                    : 'border-white/[0.08]'
              }`}
            >
              {/* Imperative Hit Glow Overlay */}
              <div
                ref={(el) => {
                  glowElRefs.current[padIndex] = el;
                }}
                className="pointer-events-none absolute inset-0 opacity-0"
              />

              {/* Imperative Upcoming Target Guide Ring (Phase 2 Practice) */}
              <div
                ref={(el) => {
                  guideElRefs.current[padIndex] = el;
                }}
                className="pointer-events-none absolute inset-0 rounded-xl border-2 border-amber-400 opacity-0 transition-opacity duration-75"
              />

              {/* Top Row: Pad Number + Sound Color Indicator + Key Hint */}
              <div className="relative z-10 flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: sound.color }}
                  />
                  <span className="font-mono-tech text-[10px] font-medium text-zinc-500">
                    P{String(padIndex + 1).padStart(2, '0')}
                  </span>
                </div>

                <div className="flex items-center gap-1">
                  <span
                    ref={(el) => {
                      handHintRefs.current[padIndex] = el;
                    }}
                    className="rounded bg-amber-500 px-1.5 py-0.5 font-mono-tech text-[9px] font-bold text-zinc-950 opacity-0 transition-opacity duration-75"
                  />
                  {hasCustomWav && (
                    <span
                      className="rounded bg-emerald-500/20 px-1 py-0.5 font-mono-tech text-[9px] font-semibold text-emerald-300"
                      title={customSampleNames[padIndex]}
                    >
                      WAV
                    </span>
                  )}
                  {showKeyHints && (
                    <kbd className="rounded border border-white/10 bg-black/35 px-1.5 py-0.5 font-mono-tech text-[10px] font-semibold text-zinc-400">
                      {keyLabel}
                    </kbd>
                  )}
                </div>
              </div>

              {/* Center: Drum Sound Name */}
              <div className="relative z-10 my-auto py-1">
                <div className="truncate text-sm font-bold tracking-tight text-zinc-100 sm:text-base">
                  {displayLabel}
                </div>
                {showMidiNotes && (
                  <div className="mt-0.5 font-mono-tech text-[10px] text-zinc-500">
                    MIDI {pad.midiNote} ({midiNoteToName(pad.midiNote)})
                  </div>
                )}
              </div>

              {/* Bottom: Imperative Velocity Bar */}
              <div className="relative z-10 h-1 w-full overflow-hidden rounded-full bg-black/40">
                <div
                  ref={(el) => {
                    velBarRefs.current[padIndex] = el;
                  }}
                  className="h-full w-0 rounded-full opacity-0"
                />
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
