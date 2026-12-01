import { useEffect, useRef, useState } from 'react';
import {
  AudioLines,
  BookmarkCheck,
  FileMusic,
  Hand,
  Headphones,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Save,
  Square,
  Timer,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DEMO_SONGS } from '../constants/demoSongs';
import { useSongStore } from '../store/useSongStore';
import type { DrumCategory } from '../types/drum';

const PART_CHIPS: { id: DrumCategory; label: string; color: string }[] = [
  { id: 'kick', label: 'Kick', color: '#ef4444' },
  { id: 'snare', label: 'Snare', color: '#f59e0b' },
  { id: 'hihat', label: 'Hi-Hat', color: '#06b6d4' },
  { id: 'tom', label: 'Tom', color: '#10b981' },
  { id: 'cymbal', label: 'Cymbal', color: '#eab308' },
  { id: 'perc', label: 'Perc', color: '#94a3b8' },
];

const TEMPO_PRESETS = [0.7, 0.85, 1.0, 1.15];

export function SongControlPanel() {
  const song = useSongStore((s) => s.song);
  const selectedTrackIndex = useSongStore((s) => s.selectedTrackIndex);
  const activeLibrarySongSlug = useSongStore((s) => s.activeLibrarySongSlug);
  const loadedMidiFile = useSongStore((s) => s.loadedMidiFile);
  const isPlaying = useSongStore((s) => s.isPlaying);
  const isWaiting = useSongStore((s) => s.isWaiting);
  const loadError = useSongStore((s) => s.loadError);
  const songNotice = useSongStore((s) => s.songNotice);

  const backingFileName = useSongStore((s) => s.backingFileName);
  const backingVolume = useSongStore((s) => s.backingVolume);
  const backingMuted = useSongStore((s) => s.backingMuted);
  const backingOffsetMs = useSongStore((s) => s.backingOffsetMs);

  const tempoRate = useSongStore((s) => s.tempoRate);
  const metronomeEnabled = useSongStore((s) => s.metronomeEnabled);
  const guideSoundEnabled = useSongStore((s) => s.guideSoundEnabled);
  const countInEnabled = useSongStore((s) => s.countInEnabled);
  const latencyOffsetMs = useSongStore((s) => s.latencyOffsetMs);

  const loopEnabled = useSongStore((s) => s.loopEnabled);
  const loopStartBar = useSongStore((s) => s.loopStartBar);
  const loopEndBar = useSongStore((s) => s.loopEndBar);
  const enabledCategories = useSongStore((s) => s.enabledCategories);
  const waitMode = useSongStore((s) => s.waitMode);

  const selectDemoSong = useSongStore((s) => s.selectDemoSong);
  const loadMidiFile = useSongStore((s) => s.loadMidiFile);
  const selectTrack = useSongStore((s) => s.selectTrack);
  const loadBackingFile = useSongStore((s) => s.loadBackingFile);
  const clearBackingFile = useSongStore((s) => s.clearBackingFile);
  const saveCurrentSongToLibrary = useSongStore((s) => s.saveCurrentSongToLibrary);
  const saveCurrentMetaToLibrary = useSongStore((s) => s.saveCurrentMetaToLibrary);
  const saveCurrentScoreToHistory = useSongStore((s) => s.saveCurrentScoreToHistory);

  const togglePlayPause = useSongStore((s) => s.togglePlayPause);
  const stopSong = useSongStore((s) => s.stopSong);
  const setTempoRate = useSongStore((s) => s.setTempoRate);
  const toggleMetronome = useSongStore((s) => s.toggleMetronome);
  const toggleGuideSound = useSongStore((s) => s.toggleGuideSound);
  const toggleCountIn = useSongStore((s) => s.toggleCountIn);
  const setLatencyOffsetMs = useSongStore((s) => s.setLatencyOffsetMs);
  const setBackingVolume = useSongStore((s) => s.setBackingVolume);
  const toggleBackingMuted = useSongStore((s) => s.toggleBackingMuted);
  const setBackingOffsetMs = useSongStore((s) => s.setBackingOffsetMs);

  const toggleLoopEnabled = useSongStore((s) => s.toggleLoopEnabled);
  const setLoopStartBar = useSongStore((s) => s.setLoopStartBar);
  const setLoopEndBar = useSongStore((s) => s.setLoopEndBar);
  const setLoopFromCurrentBar = useSongStore((s) => s.setLoopFromCurrentBar);

  const toggleCategory = useSongStore((s) => s.toggleCategory);
  const enableAllCategories = useSongStore((s) => s.enableAllCategories);
  const toggleWaitMode = useSongStore((s) => s.toggleWaitMode);
  const resetSongStats = useSongStore((s) => s.resetSongStats);
  const clearLoadError = useSongStore((s) => s.clearLoadError);
  const clearSongNotice = useSongStore((s) => s.clearSongNotice);

  const midiInputRef = useRef<HTMLInputElement | null>(null);
  const backingInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    if (!songNotice) return;
    const t = window.setTimeout(() => clearSongNotice(), 4000);
    return () => window.clearTimeout(t);
  }, [songNotice, clearSongNotice]);

  const maxBar = Math.max(1, song.bars.length);
  const effectiveBpm = Math.round(song.initialBpm * tempoRate);

  const handleFileDrop = async (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer.files);
    for (const file of files) {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.mid') || lower.endsWith('.midi')) {
        await loadMidiFile(file);
      } else if (
        lower.endsWith('.mp3') ||
        lower.endsWith('.wav') ||
        lower.endsWith('.m4a') ||
        lower.endsWith('.ogg') ||
        file.type.startsWith('audio/')
      ) {
        await loadBackingFile(file);
      }
    }
  };

  return (
    <section
      className={`studio-panel rounded-2xl p-4 transition-colors sm:p-5 ${
        dragActive ? 'border-sky-400/70 bg-sky-500/10' : ''
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => void handleFileDrop(e)}
    >
      {/* Hidden File Inputs */}
      <input
        ref={midiInputRef}
        type="file"
        accept=".mid,.midi,audio/midi,audio/x-midi"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadMidiFile(f);
          e.target.value = '';
        }}
      />
      <input
        ref={backingInputRef}
        type="file"
        accept=".mp3,.wav,.m4a,.ogg,audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadBackingFile(f);
          e.target.value = '';
        }}
      />

      {/* Header + Transport Controls */}
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-white/[0.06] pb-3.5">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">曲の練習コントロール</h2>
          <p className="font-mono-tech text-[10px] text-zinc-500">
            MIDI CHART · BACKING SYNC · WAIT MODE
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            id="song-reset-stats-btn"
            type="button"
            onClick={resetSongStats}
            title="統計をリセット"
            className="rounded-lg border border-white/10 bg-[#1a1f28] p-2 text-zinc-400 transition-colors hover:border-white/20 hover:text-zinc-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            id="song-stop-btn"
            type="button"
            onClick={stopSong}
            title="停止して先頭へ戻す"
            className="rounded-lg border border-white/10 bg-[#1a1f28] p-2 text-zinc-300 transition-colors hover:border-white/20 hover:text-white"
          >
            <Square className="h-3.5 w-3.5 fill-current" />
          </button>

          <button
            id="song-play-pause-btn"
            type="button"
            onClick={togglePlayPause}
            className={`flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold tracking-wide transition-colors ${
              isPlaying
                ? isWaiting
                  ? 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                  : 'bg-sky-500 text-zinc-950 hover:bg-sky-400'
                : 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5 fill-current" />
                <span>PAUSE</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>PLAY</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Error / Info Notices */}
      {loadError && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
          <span>{loadError}</span>
          <button type="button" onClick={clearLoadError} className="text-red-300 hover:text-red-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {songNotice && (
        <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
          <span>{songNotice}</span>
          <button type="button" onClick={clearSongNotice} className="text-emerald-300 hover:text-emerald-100">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* MIDI & Backing File Loaders */}
      <div className="mb-4 space-y-2 rounded-xl border border-white/[0.06] bg-[#0f1217] p-3">
        <div className="flex items-center justify-between">
          <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            譜面 (.mid) / バッキング音源 (.mp3 / .wav)
          </span>
          <span className="font-mono-tech text-[9px] text-zinc-500">D&amp;D対応</span>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            id="load-midi-btn"
            type="button"
            onClick={() => midiInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/35 bg-sky-500/12 px-2.5 py-2 text-xs font-medium text-sky-200 transition-colors hover:bg-sky-500/20"
          >
            <FileMusic className="h-3.5 w-3.5" />
            <span>MIDI読込</span>
          </button>

          <button
            id="load-backing-btn"
            type="button"
            onClick={() => backingInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-[#171c24] px-2.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20"
          >
            <Upload className="h-3.5 w-3.5 text-zinc-400" />
            <span>伴奏音源読込</span>
          </button>
        </div>

        {/* Save to Library / Update meta.json / Manual Score Record */}
        <div className="grid grid-cols-2 gap-2">
          {activeLibrarySongSlug ? (
            <button
              id="song-save-meta-btn"
              type="button"
              onClick={() => void saveCurrentMetaToLibrary()}
              className="flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 transition-colors hover:bg-emerald-500/20"
            >
              <Save className="h-3 w-3" />
              <span>設定保存 (meta)</span>
            </button>
          ) : (
            <button
              id="song-save-library-btn"
              type="button"
              disabled={!loadedMidiFile}
              onClick={() => void saveCurrentSongToLibrary()}
              title={
                loadedMidiFile
                  ? '現在のMIDI＋伴奏＋設定をライブラリ (songs/) に保存'
                  : '.midファイルを読み込むとライブラリへ保存できます'
              }
              className="flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-[#161a22] px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition-colors hover:border-white/20 disabled:opacity-40"
            >
              <Save className="h-3 w-3" />
              <span>ライブラリ保存</span>
            </button>
          )}

          <button
            id="song-save-score-btn"
            type="button"
            onClick={() => void saveCurrentScoreToHistory()}
            className="flex items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-[#161a22] px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 transition-colors hover:border-white/20"
          >
            <BookmarkCheck className="h-3 w-3 text-emerald-400" />
            <span>スコア記録</span>
          </button>
        </div>

        {/* Built-in Demo Song Selector */}
        <div className="flex items-center gap-2 pt-1">
          <label htmlFor="demo-song-select" className="shrink-0 text-[11px] text-zinc-400">
            デモ曲:
          </label>
          <select
            id="demo-song-select"
            value={song.isDemo ? song.id : ''}
            onChange={(e) => {
              if (e.target.value) selectDemoSong(e.target.value);
            }}
            className="w-full cursor-pointer rounded-lg border border-white/10 bg-[#171b22] px-2.5 py-1.5 text-xs text-zinc-200 outline-none"
          >
            {!song.isDemo && (
              <option value="" className="bg-[#171b22]">
                読み込み中: {song.fileName ?? song.name}
              </option>
            )}
            {DEMO_SONGS.map((demo) => (
              <option key={demo.id} value={demo.id} className="bg-[#171b22]">
                {demo.name} ({demo.initialBpm} BPM)
              </option>
            ))}
          </select>
        </div>

        {/* MIDI Track Selector */}
        {song.tracks.length > 1 && (
          <div className="flex items-center gap-2 pt-0.5">
            <label htmlFor="midi-track-select" className="shrink-0 text-[11px] text-zinc-400">
              トラック:
            </label>
            <select
              id="midi-track-select"
              value={selectedTrackIndex}
              onChange={(e) => selectTrack(Number(e.target.value))}
              className="w-full cursor-pointer rounded-lg border border-white/10 bg-[#171b22] px-2.5 py-1.5 text-xs text-zinc-200 outline-none"
            >
              {song.tracks.map((tr) => (
                <option key={tr.index} value={tr.index} className="bg-[#171b22]">
                  {tr.isPercussion ? '🥁 ' : ''}
                  {tr.name} (Ch.{tr.channel + 1} · {tr.noteCount} notes)
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Loaded Backing Audio Status */}
        {backingFileName && (
          <div className="mt-1 space-y-2 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] p-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5 text-xs text-emerald-200">
                <AudioLines className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{backingFileName}</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={toggleBackingMuted}
                  title={backingMuted ? '伴奏ミュート解除' : '伴奏ミュート'}
                  className="rounded p-1 text-emerald-300 hover:bg-emerald-500/15"
                >
                  {backingMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={clearBackingFile}
                  title="伴奏音源を解除"
                  className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="w-12 shrink-0 font-mono-tech text-[10px] text-zinc-400">VOL</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(backingVolume * 100)}
                onChange={(e) => setBackingVolume(Number(e.target.value) / 100)}
                className="h-1.5 flex-1 cursor-pointer accent-emerald-400"
              />
              <span className="w-9 text-right font-mono-tech text-[10px] text-zinc-300">
                {Math.round(backingVolume * 100)}%
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="w-12 shrink-0 font-mono-tech text-[10px] text-zinc-400">SYNC</span>
              <input
                type="range"
                min={-500}
                max={500}
                step={5}
                value={backingOffsetMs}
                onChange={(e) => setBackingOffsetMs(Number(e.target.value))}
                className="h-1.5 flex-1 cursor-pointer accent-emerald-400"
              />
              <span className="w-12 text-right font-mono-tech text-[10px] text-zinc-300">
                {backingOffsetMs >= 0 ? '+' : ''}
                {backingOffsetMs}ms
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Tempo / Speed Control (50%..150%, pitch preserved) */}
      <div className="mb-4 rounded-xl border border-white/[0.06] bg-[#0f1217] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            テンポ速度（ピッチ維持）
          </span>
          <span className="font-mono-tech text-xs font-bold text-sky-300">
            {Math.round(tempoRate * 100)}% · {effectiveBpm} BPM
          </span>
        </div>

        <input
          id="song-tempo-slider"
          type="range"
          min={50}
          max={150}
          step={1}
          value={Math.round(tempoRate * 100)}
          onChange={(e) => setTempoRate(Number(e.target.value) / 100)}
          className="mb-2 h-1.5 w-full cursor-pointer accent-sky-400"
        />

        <div className="grid grid-cols-4 gap-1.5">
          {TEMPO_PRESETS.map((rate) => {
            const active = Math.abs(tempoRate - rate) < 0.005;
            return (
              <button
                key={rate}
                type="button"
                onClick={() => setTempoRate(rate)}
                className={`rounded-md border py-1 font-mono-tech text-[11px] font-semibold transition-colors ${
                  active
                    ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                    : 'border-white/[0.07] bg-[#161a22] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {Math.round(rate * 100)}%
              </button>
            );
          })}
        </div>
      </div>

      {/* Wait Mode + A-B Loop */}
      <div className="mb-4 space-y-2.5 rounded-xl border border-white/[0.06] bg-[#0f1217] p-3">
        {/* Wait Mode Toggle */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Hand className="h-3.5 w-3.5 text-amber-400" />
            <div>
              <div className="text-xs font-semibold text-zinc-200">ウェイトモード</div>
              <div className="text-[10px] text-zinc-500">正しいパッドを叩くまで一時停止</div>
            </div>
          </div>
          <button
            id="song-wait-mode-toggle"
            type="button"
            onClick={toggleWaitMode}
            className={`rounded-lg border px-3 py-1.5 font-mono-tech text-[11px] font-bold transition-colors ${
              waitMode
                ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                : 'border-white/10 bg-[#171b22] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {waitMode ? 'WAIT ON' : 'OFF'}
          </button>
        </div>

        <div className="border-t border-white/[0.06] pt-2.5">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Repeat className="h-3.5 w-3.5 text-amber-400" />
              <span className="text-xs font-semibold text-zinc-200">A-B 区間ループ</span>
            </div>
            <button
              id="song-loop-toggle"
              type="button"
              onClick={toggleLoopEnabled}
              className={`rounded-lg border px-3 py-1 font-mono-tech text-[11px] font-bold transition-colors ${
                loopEnabled
                  ? 'border-amber-400/60 bg-amber-500/20 text-amber-300'
                  : 'border-white/10 bg-[#171b22] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {loopEnabled ? 'LOOP ON' : 'OFF'}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-[#161a22] px-2 py-1">
              <span className="font-mono-tech text-[10px] font-bold text-amber-400">A</span>
              <input
                id="loop-start-bar-input"
                type="number"
                min={1}
                max={maxBar}
                value={loopStartBar}
                onChange={(e) => setLoopStartBar(Number(e.target.value))}
                className="w-full bg-transparent font-mono-tech text-xs text-zinc-100 outline-none"
              />
              <button
                type="button"
                onClick={() => setLoopFromCurrentBar('start')}
                title="現在の小節をAに設定"
                className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono-tech text-[9px] text-zinc-300 hover:bg-white/20"
              >
                現在
              </button>
            </div>

            <div className="flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-[#161a22] px-2 py-1">
              <span className="font-mono-tech text-[10px] font-bold text-amber-400">B</span>
              <input
                id="loop-end-bar-input"
                type="number"
                min={loopStartBar}
                max={maxBar}
                value={loopEndBar}
                onChange={(e) => setLoopEndBar(Number(e.target.value))}
                className="w-full bg-transparent font-mono-tech text-xs text-zinc-100 outline-none"
              />
              <button
                type="button"
                onClick={() => setLoopFromCurrentBar('end')}
                title="現在の小節をBに設定"
                className="shrink-0 rounded bg-white/10 px-1.5 py-0.5 font-mono-tech text-[9px] text-zinc-300 hover:bg-white/20"
              >
                現在
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Part-by-Part Filter */}
      <div className="mb-4 rounded-xl border border-white/[0.06] bg-[#0f1217] p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            パート別絞り込み（ONのみ判定）
          </span>
          <button
            type="button"
            onClick={enableAllCategories}
            className="font-mono-tech text-[10px] text-sky-400 hover:text-sky-300"
          >
            すべてON
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {PART_CHIPS.map((part) => {
            const active = enabledCategories.includes(part.id);
            return (
              <button
                key={part.id}
                id={`part-filter-${part.id}`}
                type="button"
                onClick={() => toggleCategory(part.id)}
                className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'border-white/20 bg-[#1a202b] text-zinc-100'
                    : 'border-white/[0.05] bg-[#101319] text-zinc-500 opacity-60 hover:opacity-85'
                }`}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: active ? part.color : '#52525b' }}
                />
                <span className="truncate">{part.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Audio Assist & Latency Calibration */}
      <div className="space-y-2.5 rounded-xl border border-white/[0.06] bg-[#0f1217] p-3">
        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            onClick={toggleMetronome}
            className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-medium transition-colors ${
              metronomeEnabled
                ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                : 'border-white/[0.07] bg-[#161a22] text-zinc-400'
            }`}
          >
            <Timer className="h-3 w-3" />
            <span>クリック</span>
          </button>

          <button
            type="button"
            onClick={toggleGuideSound}
            className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-medium transition-colors ${
              guideSoundEnabled
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-200'
                : 'border-white/[0.07] bg-[#161a22] text-zinc-400'
            }`}
          >
            <Headphones className="h-3 w-3" />
            <span>お手本音</span>
          </button>

          <button
            type="button"
            onClick={toggleCountIn}
            className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[11px] font-medium transition-colors ${
              countInEnabled
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                : 'border-white/[0.07] bg-[#161a22] text-zinc-400'
            }`}
          >
            <span>カウント</span>
          </button>
        </div>

        {/* Latency Calibration Offset (-100ms..+100ms) */}
        <div className="flex items-center gap-2 pt-1">
          <span className="shrink-0 font-mono-tech text-[10px] text-zinc-400">判定オフセット</span>
          <input
            id="song-latency-offset-slider"
            type="range"
            min={-100}
            max={100}
            step={1}
            value={latencyOffsetMs}
            onChange={(e) => setLatencyOffsetMs(Number(e.target.value))}
            className="h-1.5 flex-1 cursor-pointer accent-amber-400"
          />
          <span className="w-12 text-right font-mono-tech text-[10px] text-zinc-300">
            {latencyOffsetMs >= 0 ? '+' : ''}
            {latencyOffsetMs}ms
          </span>
        </div>
      </div>
    </section>
  );
}
