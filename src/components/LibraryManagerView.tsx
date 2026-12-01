import { useRef, useState } from 'react';
import {
  AudioLines,
  Check,
  Disc3,
  FileMusic,
  FolderPlus,
  Layers,
  Play,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePracticeStore } from '../store/usePracticeStore';
import { useSongStore } from '../store/useSongStore';

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
  } catch {
    return iso;
  }
}

export function LibraryManagerView() {
  const songs = useLibraryStore((s) => s.songs);
  const kits = useLibraryStore((s) => s.kits);
  const addSongToLibrary = useLibraryStore((s) => s.addSongToLibrary);
  const deleteSongFromLibrary = useLibraryStore((s) => s.deleteSongFromLibrary);
  const saveCurrentKitAs = useLibraryStore((s) => s.saveCurrentKitAs);
  const applyNamedKit = useLibraryStore((s) => s.applyNamedKit);
  const deleteNamedKit = useLibraryStore((s) => s.deleteNamedKit);

  const openLibrarySong = useSongStore((s) => s.openLibrarySong);

  const presets = useAppStore((s) => s.presets);
  const activePresetId = useAppStore((s) => s.activePresetId);
  const selectPreset = useAppStore((s) => s.selectPreset);
  const deleteCustomPreset = useAppStore((s) => s.deleteCustomPreset);
  const customSampleNames = useAppStore((s) => s.customSampleNames);
  const setViewMode = usePracticeStore((s) => s.setViewMode);

  // Add Song form state
  const [songTitle, setSongTitle] = useState('');
  const [midiFile, setMidiFile] = useState<File | null>(null);
  const [backingFile, setBackingFile] = useState<File | null>(null);
  const [savingSong, setSavingSong] = useState(false);
  const midiInputRef = useRef<HTMLInputElement | null>(null);
  const backingInputRef = useRef<HTMLInputElement | null>(null);

  // Save Named Kit form state
  const [kitName, setKitName] = useState('');

  const customSampleCount = Object.keys(customSampleNames).length;
  const customPresets = presets.filter((p) => !p.builtIn);

  const handleSaveSong = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!midiFile) return;
    setSavingSong(true);
    try {
      await addSongToLibrary({
        title: songTitle.trim() || midiFile.name.replace(/\.(mid|midi)$/i, ''),
        midiFile,
        backingFile: backingFile ?? undefined,
      });
      setSongTitle('');
      setMidiFile(null);
      setBackingFile(null);
    } finally {
      setSavingSong(false);
    }
  };

  const handleSaveKit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kitName.trim()) return;
    await saveCurrentKitAs(kitName.trim());
    setKitName('');
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start">
      {/* Left Column: Songs Library (`songs/`) */}
      <div className="space-y-4 lg:col-span-7">
        <section className="studio-panel rounded-2xl p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
            <div className="flex items-center gap-2">
              <FileMusic className="h-4 w-4 text-sky-400" />
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">曲ライブラリ (songs/)</h3>
                <p className="font-mono-tech text-[10px] text-zinc-500">
                  chart.mid + backing.mp3/wav + meta.json をフォルダ管理
                </p>
              </div>
            </div>
            <span className="rounded bg-[#1a1f28] px-2 py-0.5 font-mono-tech text-[11px] text-zinc-300">
              {songs.length} 曲
            </span>
          </div>

          {/* Add New Song Form */}
          <form
            onSubmit={(e) => void handleSaveSong(e)}
            className="mb-4 space-y-2.5 rounded-xl border border-white/[0.07] bg-[#0f1217] p-3.5"
          >
            <div className="flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              <FolderPlus className="h-3.5 w-3.5 text-sky-400" />
              <span>新しい曲をライブラリに登録</span>
            </div>

            <input
              id="library-new-song-title"
              type="text"
              value={songTitle}
              onChange={(e) => setSongTitle(e.target.value)}
              placeholder="曲タイトル（省略時はMIDIファイル名）"
              className="w-full rounded-lg border border-white/10 bg-[#171b22] px-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-sky-400/60"
            />

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                ref={midiInputRef}
                type="file"
                accept=".mid,.midi,audio/midi,audio/x-midi"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setMidiFile(f);
                  if (f && !songTitle.trim()) {
                    setSongTitle(f.name.replace(/\.(mid|midi)$/i, ''));
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => midiInputRef.current?.click()}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  midiFile
                    ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                    : 'border-white/10 bg-[#171b22] text-zinc-300 hover:border-white/20'
                }`}
              >
                <FileMusic className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{midiFile ? midiFile.name : 'MIDI (.mid) を選択 *'}</span>
              </button>

              <input
                ref={backingInputRef}
                type="file"
                accept=".mp3,.wav,.m4a,.ogg,audio/*"
                className="hidden"
                onChange={(e) => {
                  setBackingFile(e.target.files?.[0] ?? null);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => backingInputRef.current?.click()}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  backingFile
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                    : 'border-white/10 bg-[#171b22] text-zinc-300 hover:border-white/20'
                }`}
              >
                <Upload className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">
                  {backingFile ? backingFile.name : '伴奏音源 (.mp3/.wav) 任意'}
                </span>
              </button>
            </div>

            <div className="flex justify-end">
              <button
                id="library-save-song-btn"
                type="submit"
                disabled={!midiFile || savingSong}
                className="flex items-center gap-1.5 rounded-lg bg-sky-500 px-3.5 py-1.5 text-xs font-bold text-zinc-950 transition-colors hover:bg-sky-400 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{savingSong ? '保存中...' : 'ライブラリに追加'}</span>
              </button>
            </div>
          </form>

          {/* Saved Songs List */}
          {songs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-[#0d1015] p-6 text-center text-xs text-zinc-500">
              登録されている曲はまだありません。上のフォームから `.mid`（＋任意の伴奏音源）を追加するか、ローカルフォルダの `songs/` に `.mid` を配置して「再読込」してください。
            </div>
          ) : (
            <div className="space-y-2">
              {songs.map((entry) => (
                <div
                  key={entry.slug}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0f1217] px-3.5 py-2.5 transition-colors hover:border-white/15"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold text-zinc-100">
                        {entry.title}
                      </span>
                      {entry.backingFileName && (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono-tech text-[9px] font-semibold text-emerald-300">
                          <AudioLines className="h-2.5 w-2.5" />
                          BACKING
                        </span>
                      )}
                      {entry.meta?.tempoRate && Math.abs(entry.meta.tempoRate - 1) > 0.01 && (
                        <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-mono-tech text-[9px] text-sky-300">
                          {Math.round(entry.meta.tempoRate * 100)}%
                        </span>
                      )}
                      {entry.meta?.loopEnabled && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono-tech text-[9px] text-amber-300">
                          LOOP M{entry.meta.loopStartBar}-{entry.meta.loopEndBar}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 font-mono-tech text-[10px] text-zinc-500">
                      songs/{entry.slug} · {formatShortDate(entry.updatedAt)}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void openLibrarySong(entry)}
                      className="flex items-center gap-1 rounded-lg bg-sky-500/20 px-3 py-1.5 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-500/30"
                    >
                      <Play className="h-3 w-3 fill-current" />
                      <span>練習する</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`「${entry.title}」をライブラリから削除しますか？`)) {
                          void deleteSongFromLibrary(entry);
                        }
                      }}
                      title="削除"
                      className="rounded-lg border border-white/[0.08] p-1.5 text-zinc-400 transition-colors hover:border-red-500/30 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Custom Kits (`kits/`) & Pad Presets (`presets.json`) */}
      <div className="space-y-4 lg:col-span-5">
        {/* Custom Kits */}
        <section className="studio-panel rounded-2xl p-4 sm:p-5">
          <div className="mb-3.5 flex items-center justify-between border-b border-white/[0.06] pb-3">
            <div className="flex items-center gap-2">
              <Disc3 className="h-4 w-4 text-emerald-400" />
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">カスタムキット (kits/)</h3>
                <p className="font-mono-tech text-[10px] text-zinc-500">
                  現在の差し替え WAV/MP3: {customSampleCount} パッド
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={(e) => void handleSaveKit(e)} className="mb-3.5 flex gap-2">
            <input
              id="library-new-kit-name"
              type="text"
              value={kitName}
              onChange={(e) => setKitName(e.target.value)}
              placeholder="現在のカスタム音源に名前を付けて保存..."
              className="flex-1 rounded-lg border border-white/10 bg-[#0f1217] px-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-500 outline-none focus:border-emerald-400/60"
            />
            <button
              type="submit"
              disabled={!kitName.trim() || customSampleCount === 0}
              className="flex shrink-0 items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-zinc-950 transition-colors hover:bg-emerald-400 disabled:opacity-40"
            >
              <Save className="h-3.5 w-3.5" />
              <span>保存</span>
            </button>
          </form>

          {kits.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-[#0d1015] p-4 text-center text-xs text-zinc-500">
              保存済みのカスタムキットはありません。フリー演奏画面のパッドインスペクターで WAV / MP3 を差し替えた後、ここから名前付きキットとして保存できます。
            </div>
          ) : (
            <div className="space-y-2">
              {kits.map((kit) => (
                <div
                  key={kit.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0f1217] px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-zinc-100">{kit.name}</div>
                    <div className="font-mono-tech text-[10px] text-zinc-500">
                      {kit.padCount} pads · kits/{kit.id}/
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void applyNamedKit(kit.id)}
                      className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30"
                    >
                      適用
                    </button>
                    {kit.id !== 'custom' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`キット「${kit.name}」を削除しますか？`)) {
                            void deleteNamedKit(kit.id);
                          }
                        }}
                        className="rounded p-1 text-zinc-500 hover:text-red-300"
                        title="削除"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Custom Pad Mapping Presets (`presets.json`) */}
        <section className="studio-panel rounded-2xl p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between border-b border-white/[0.06] pb-3">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-amber-400" />
              <div>
                <h3 className="text-sm font-semibold text-zinc-100">
                  カスタムパッド配列 (presets.json)
                </h3>
                <p className="font-mono-tech text-[10px] text-zinc-500">
                  MPD218 マッピングプリセット一覧
                </p>
              </div>
            </div>
            <span className="font-mono-tech text-[11px] text-zinc-400">
              {customPresets.length} 件
            </span>
          </div>

          {customPresets.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-[#0d1015] p-4 text-center text-xs text-zinc-500">
              ユーザー作成プリセットはまだありません。フリー演奏画面で配列をカスタマイズして保存するとここに表示されます。
            </div>
          ) : (
            <div className="space-y-2">
              {customPresets.map((preset) => {
                const isActive = preset.id === activePresetId;
                return (
                  <div
                    key={preset.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-[#0f1217] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-zinc-100">
                        {preset.name}
                      </div>
                      <div className="truncate text-[10px] text-zinc-500">{preset.description}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          selectPreset(preset.id);
                          setViewMode('freeplay');
                        }}
                        className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                          isActive
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-white/[0.07] text-zinc-200 hover:bg-white/15'
                        }`}
                      >
                        {isActive && <Check className="h-3 w-3" />}
                        <span>{isActive ? '使用中' : '選択'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteCustomPreset(preset.id)}
                        className="rounded p-1 text-zinc-500 hover:text-red-300"
                        title="削除"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
