import { useRef } from 'react';
import { AudioWaveform, Play, Radio, RotateCcw, Upload } from 'lucide-react';
import { DRUM_SOUNDS, DRUM_SOUND_LIST, midiNoteToName } from '../constants/drumSounds';
import { PAD_TO_KEY_LABEL } from '../constants/presets';
import { getActivePreset, useAppStore } from '../store/useAppStore';
import type { DrumSoundId, InputSource } from '../types/drum';

interface PadInspectorProps {
  onTriggerPad: (padIndex: number, velocity: number, source: InputSource) => void;
}

export function PadInspector({ onTriggerPad }: PadInspectorProps) {
  const presets = useAppStore((s) => s.presets);
  const activePresetId = useAppStore((s) => s.activePresetId);
  const selectedPadIndex = useAppStore((s) => s.selectedPadIndex);
  const midiLearnPadIndex = useAppStore((s) => s.midiLearnPadIndex);
  const customSampleNames = useAppStore((s) => s.customSampleNames);

  const setMidiLearnPad = useAppStore((s) => s.setMidiLearnPad);
  const updatePadMapping = useAppStore((s) => s.updatePadMapping);
  const assignCustomSample = useAppStore((s) => s.assignCustomSample);
  const removeCustomSample = useAppStore((s) => s.removeCustomSample);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activePreset = getActivePreset({ presets, activePresetId });
  const pad = activePreset.pads.find((p) => p.padIndex === selectedPadIndex);
  if (!pad) return null;

  const sound = DRUM_SOUNDS[pad.soundId];
  const isLearning = midiLearnPadIndex === pad.padIndex;
  const customSampleName = customSampleNames[pad.padIndex];

  // Count how many pads share the same drum sound (e.g. dual-thumb Kick)
  const duplicateCount = activePreset.pads.filter((p) => p.soundId === pad.soundId).length;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await assignCustomSample(pad.padIndex, file);
      onTriggerPad(pad.padIndex, 105, 'pointer');
    } catch (err) {
      console.error('Failed to load custom sample:', err);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <section className="studio-panel rounded-2xl p-4 sm:p-5">
      {/* Header */}
      <div className="mb-4 flex items-center justify-between border-b border-white/[0.06] pb-3">
        <div className="flex items-center gap-2.5">
          <span
            className="h-3 w-3 rounded-full"
            style={{ backgroundColor: sound.color }}
          />
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              PAD {pad.padIndex + 1} 設定
            </h2>
            <p className="font-mono-tech text-[10px] text-zinc-500">
              KEY [{PAD_TO_KEY_LABEL[pad.padIndex]}] · GM NOTE {sound.gmNote}
            </p>
          </div>
        </div>

        <button
          id="inspector-test-hit-btn"
          type="button"
          onClick={() => onTriggerPad(pad.padIndex, 104, 'pointer')}
          className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#1c212b] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-[#252b37]"
        >
          <Play className="h-3 w-3 fill-current" />
          <span>試聴</span>
        </button>
      </div>

      {/* Layer 2: Incoming MIDI Note + MIDI Learn */}
      <div className="space-y-4">
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="pad-midi-note-input"
              className="text-xs font-medium text-zinc-300"
            >
              受信 MIDI ノート (MPD218)
            </label>
            <span className="font-mono-tech text-[11px] text-zinc-500">
              {midiNoteToName(pad.midiNote)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              id="pad-midi-note-input"
              type="number"
              min={0}
              max={127}
              value={pad.midiNote}
              onChange={(e) => {
                const val = Number(e.target.value);
                if (!Number.isNaN(val)) {
                  updatePadMapping(pad.padIndex, {
                    midiNote: Math.max(0, Math.min(127, val)),
                  });
                }
              }}
              className="font-mono-tech w-24 rounded-lg border border-white/10 bg-[#0f1217] px-3 py-1.5 text-xs font-semibold text-zinc-100 outline-none focus:border-amber-500/60"
            />

            <button
              id="midi-learn-btn"
              type="button"
              onClick={() => setMidiLearnPad(isLearning ? null : pad.padIndex)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                isLearning
                  ? 'animate-pulse border-amber-400 bg-amber-500/20 text-amber-200'
                  : 'border-white/10 bg-[#1a1f28] text-zinc-200 hover:border-amber-500/40 hover:text-amber-200'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              <span>{isLearning ? '待機中… キャンセル' : 'MIDI ラーン'}</span>
            </button>
          </div>
        </div>

        {/* Layer 3: Assigned Drum Sound */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label
              htmlFor="pad-sound-select"
              className="text-xs font-medium text-zinc-300"
            >
              割り当てドラム音色 / 譜面パート
            </label>
            {duplicateCount > 1 && (
              <span className="font-mono-tech text-[10px] text-amber-400">
                重複配置 ×{duplicateCount}
              </span>
            )}
          </div>

          <select
            id="pad-sound-select"
            value={pad.soundId}
            onChange={(e) =>
              updatePadMapping(pad.padIndex, { soundId: e.target.value as DrumSoundId })
            }
            className="w-full cursor-pointer rounded-lg border border-white/10 bg-[#0f1217] px-3 py-2 text-xs font-medium text-zinc-100 outline-none focus:border-amber-500/60"
          >
            {DRUM_SOUND_LIST.map((item) => (
              <option key={item.id} value={item.id} className="bg-[#15181d] text-zinc-100">
                {item.shortName} — {item.name} (GM {item.gmNote})
              </option>
            ))}
          </select>
        </div>

        {/* Custom WAV / MP3 Sample Override */}
        <div className="rounded-xl border border-white/[0.06] bg-[#0f1217]/80 p-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
              <AudioWaveform className="h-3.5 w-3.5 text-emerald-400" />
              <span>カスタムワンショット音源</span>
            </div>
            {customSampleName && (
              <button
                id="clear-custom-sample-btn"
                type="button"
                onClick={() => void removeCustomSample(pad.padIndex)}
                className="flex items-center gap-1 text-[11px] text-zinc-400 transition-colors hover:text-red-300"
                title="内蔵シンセ音源に戻す"
              >
                <RotateCcw className="h-3 w-3" />
                <span>標準に戻す</span>
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/wav,audio/mpeg,audio/ogg,audio/flac,.wav,.mp3,.ogg,.flac"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          {customSampleName ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-2">
              <span className="truncate font-mono-tech text-[11px] text-emerald-200">
                {customSampleName}
              </span>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="shrink-0 text-[11px] font-medium text-emerald-300 underline-offset-2 hover:underline"
              >
                変更
              </button>
            </div>
          ) : (
            <button
              id="upload-custom-sample-btn"
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-white/15 bg-white/[0.02] px-3 py-2 text-xs text-zinc-400 transition-colors hover:border-white/30 hover:bg-white/[0.04] hover:text-zinc-200"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>WAV / MP3 音源を差し替え</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
