import { useState } from 'react';
import { BookmarkPlus, Eye, Keyboard, Trash2 } from 'lucide-react';
import { getActivePreset, useAppStore } from '../store/useAppStore';

export function PresetBar() {
  const presets = useAppStore((s) => s.presets);
  const activePresetId = useAppStore((s) => s.activePresetId);
  const showKeyHints = useAppStore((s) => s.showKeyHints);
  const showMidiNotes = useAppStore((s) => s.showMidiNotes);
  const selectPreset = useAppStore((s) => s.selectPreset);
  const saveCurrentAsNewPreset = useAppStore((s) => s.saveCurrentAsNewPreset);
  const deleteCustomPreset = useAppStore((s) => s.deleteCustomPreset);
  const toggleShowKeyHints = useAppStore((s) => s.toggleShowKeyHints);
  const toggleShowMidiNotes = useAppStore((s) => s.toggleShowMidiNotes);

  const [isSaving, setIsSaving] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');

  const activePreset = getActivePreset({ presets, activePresetId });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPresetName.trim()) return;
    await saveCurrentAsNewPreset(newPresetName);
    setNewPresetName('');
    setIsSaving(false);
  };

  return (
    <div className="studio-panel rounded-2xl p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Preset Selector */}
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <label
            htmlFor="preset-select"
            className="font-mono-tech text-[11px] font-semibold uppercase tracking-wider text-zinc-400"
          >
            PRESET
          </label>
          <select
            id="preset-select"
            value={activePresetId}
            onChange={(e) => selectPreset(e.target.value)}
            className="min-w-[220px] flex-1 cursor-pointer rounded-lg border border-white/10 bg-[#0f1217] px-3 py-1.5 text-xs font-medium text-zinc-100 outline-none focus:border-amber-500/50 sm:max-w-[300px]"
          >
            <optgroup label="標準プリセット" className="bg-[#15181d] text-zinc-400">
              {presets
                .filter((p) => p.builtIn)
                .map((p) => (
                  <option key={p.id} value={p.id} className="bg-[#15181d] text-zinc-100">
                    {p.name}
                  </option>
                ))}
            </optgroup>
            {presets.some((p) => !p.builtIn) && (
              <optgroup label="カスタムプリセット" className="bg-[#15181d] text-zinc-400">
                {presets
                  .filter((p) => !p.builtIn)
                  .map((p) => (
                    <option key={p.id} value={p.id} className="bg-[#15181d] text-zinc-100">
                      {p.name}
                    </option>
                  ))}
              </optgroup>
            )}
          </select>

          <button
            id="save-preset-open-btn"
            type="button"
            onClick={() => setIsSaving((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#1a1f28] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 hover:bg-[#222834]"
            title="現在の配列を名前を付けて保存"
          >
            <BookmarkPlus className="h-3.5 w-3.5 text-amber-400" />
            <span>別名保存</span>
          </button>

          {!activePreset.builtIn && (
            <button
              id="delete-preset-btn"
              type="button"
              onClick={() => void deleteCustomPreset(activePreset.id)}
              className="flex items-center gap-1 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20"
              title="このカスタムプリセットを削除"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Display Toggles */}
        <div className="flex items-center gap-1.5">
          <button
            id="toggle-key-hints"
            type="button"
            onClick={toggleShowKeyHints}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
              showKeyHints
                ? 'border-white/15 bg-white/[0.08] text-zinc-100'
                : 'border-white/[0.06] bg-transparent text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" />
            <span>キー</span>
          </button>
          <button
            id="toggle-midi-notes"
            type="button"
            onClick={toggleShowMidiNotes}
            className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
              showMidiNotes
                ? 'border-white/15 bg-white/[0.08] text-zinc-100'
                : 'border-white/[0.06] bg-transparent text-zinc-500 hover:text-zinc-300'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>MIDI</span>
          </button>
        </div>
      </div>

      {/* Preset description */}
      <p className="mt-2 text-xs text-zinc-500">{activePreset.description}</p>

      {/* Inline Save As Form */}
      {isSaving && (
        <form onSubmit={(e) => void handleSave(e)} className="mt-3 flex items-center gap-2 border-t border-white/[0.06] pt-3">
          <input
            id="new-preset-name-input"
            type="text"
            value={newPresetName}
            onChange={(e) => setNewPresetName(e.target.value)}
            placeholder="新しいプリセット名 (例: My Live Layout)"
            autoFocus
            className="flex-1 rounded-lg border border-white/15 bg-[#0f1217] px-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-amber-500/60"
          />
          <button
            type="submit"
            className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
          >
            保存
          </button>
          <button
            type="button"
            onClick={() => {
              setIsSaving(false);
              setNewPresetName('');
            }}
            className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-zinc-400 hover:text-zinc-200"
          >
            キャンセル
          </button>
        </form>
      )}
    </div>
  );
}
