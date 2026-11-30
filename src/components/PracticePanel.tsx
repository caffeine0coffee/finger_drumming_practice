import {
  Activity,
  Gauge,
  Hand,
  Headphones,
  Minus,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Square,
  Timer,
} from 'lucide-react';
import { DRILL_CATEGORIES, getDrillById, PRACTICE_DRILLS } from '../constants/drills';
import { usePracticeStore } from '../store/usePracticeStore';
import type { DrillCategory } from '../types/practice';

const CATEGORY_ICONS: Record<DrillCategory, typeof Activity> = {
  timing: Timer,
  rudiments: Repeat,
  velocity: Gauge,
  independence: Hand,
};

export function PracticePanel() {
  const category = usePracticeStore((s) => s.category);
  const drillId = usePracticeStore((s) => s.drillId);
  const isRunning = usePracticeStore((s) => s.isRunning);
  const bpm = usePracticeStore((s) => s.bpm);
  const metronomeEnabled = usePracticeStore((s) => s.metronomeEnabled);
  const guideSoundEnabled = usePracticeStore((s) => s.guideSoundEnabled);
  const countInEnabled = usePracticeStore((s) => s.countInEnabled);
  const offsetMs = usePracticeStore((s) => s.offsetMs);

  const setCategory = usePracticeStore((s) => s.setCategory);
  const selectDrill = usePracticeStore((s) => s.selectDrill);
  const toggleRunning = usePracticeStore((s) => s.toggleRunning);
  const setBpm = usePracticeStore((s) => s.setBpm);
  const nudgeBpm = usePracticeStore((s) => s.nudgeBpm);
  const toggleMetronome = usePracticeStore((s) => s.toggleMetronome);
  const toggleGuideSound = usePracticeStore((s) => s.toggleGuideSound);
  const toggleCountIn = usePracticeStore((s) => s.toggleCountIn);
  const setOffsetMs = usePracticeStore((s) => s.setOffsetMs);
  const resetSessionStats = usePracticeStore((s) => s.resetSessionStats);

  const drillsInCategory = PRACTICE_DRILLS.filter((d) => d.category === category);
  const activeDrill = getDrillById(drillId);

  return (
    <section className="studio-panel rounded-2xl p-4 sm:p-5">
      {/* Header + Start/Stop Transport */}
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-white/[0.06] pb-3.5">
        <div>
          <h2 className="text-sm font-semibold text-zinc-100">基礎練習コントロール</h2>
          <p className="font-mono-tech text-[10px] text-zinc-500">
            LOOKAHEAD METRONOME · AUDIOCONTEXT CLOCK
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            id="practice-reset-stats-btn"
            type="button"
            onClick={resetSessionStats}
            title="現在の統計をリセット"
            className="rounded-lg border border-white/10 bg-[#1a1f28] p-2 text-zinc-400 transition-colors hover:border-white/20 hover:text-zinc-100"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            id="practice-start-stop-btn"
            type="button"
            onClick={toggleRunning}
            className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold tracking-wide transition-colors ${
              isRunning
                ? 'bg-red-500 text-white hover:bg-red-400'
                : 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
            }`}
          >
            {isRunning ? (
              <>
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>STOP</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>START</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 4 Drill Categories */}
      <div className="mb-4 grid grid-cols-2 gap-1.5">
        {DRILL_CATEGORIES.map((cat) => {
          const Icon = CATEGORY_ICONS[cat.id];
          const active = category === cat.id;
          return (
            <button
              key={cat.id}
              id={`drill-cat-${cat.id}`}
              type="button"
              onClick={() => setCategory(cat.id)}
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-medium transition-colors ${
                active
                  ? 'border-amber-500/50 bg-amber-500/12 text-amber-200'
                  : 'border-white/[0.07] bg-[#0f1217] text-zinc-400 hover:border-white/15 hover:text-zinc-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{cat.label}</span>
            </button>
          );
        })}
      </div>

      {/* Drill Selector */}
      <div className="mb-4">
        <div className="mb-1.5 text-xs font-medium text-zinc-400">練習ドリル</div>
        <div className="space-y-1.5">
          {drillsInCategory.map((drill) => {
            const selected = drill.id === drillId;
            return (
              <button
                key={drill.id}
                id={`drill-item-${drill.id}`}
                type="button"
                onClick={() => selectDrill(drill.id)}
                className={`w-full rounded-xl border px-3 py-2 text-left transition-colors ${
                  selected
                    ? 'border-white/25 bg-[#1b2029] text-zinc-100'
                    : 'border-white/[0.06] bg-[#0f1217]/80 text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{drill.name}</span>
                  <span className="font-mono-tech text-[10px] text-zinc-500">
                    {drill.defaultBpm} BPM
                  </span>
                </div>
                {selected && (
                  <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">
                    {drill.description}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* BPM Control */}
      <div className="mb-4 rounded-xl border border-white/[0.06] bg-[#0f1217]/80 p-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-medium text-zinc-400">テンポ (BPM)</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => nudgeBpm(-5)}
              className="rounded border border-white/10 bg-[#171b22] px-1.5 py-0.5 font-mono-tech text-[10px] text-zinc-300 hover:border-white/25"
            >
              -5
            </button>
            <button
              type="button"
              onClick={() => nudgeBpm(-1)}
              className="rounded border border-white/10 bg-[#171b22] p-1 text-zinc-300 hover:border-white/25"
              aria-label="BPM -1"
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="font-mono-tech min-w-[54px] text-center text-sm font-bold text-amber-300">
              {bpm}
            </span>
            <button
              type="button"
              onClick={() => nudgeBpm(1)}
              className="rounded border border-white/10 bg-[#171b22] p-1 text-zinc-300 hover:border-white/25"
              aria-label="BPM +1"
            >
              <Plus className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => nudgeBpm(5)}
              className="rounded border border-white/10 bg-[#171b22] px-1.5 py-0.5 font-mono-tech text-[10px] text-zinc-300 hover:border-white/25"
            >
              +5
            </button>
          </div>
        </div>
        <input
          id="practice-bpm-slider"
          type="range"
          min={40}
          max={200}
          step={1}
          value={bpm}
          onChange={(e) => setBpm(Number(e.target.value))}
          className="studio-slider w-full"
        />
      </div>

      {/* Metronome / Guide / Count-in Toggles */}
      <div className="mb-4 grid grid-cols-3 gap-1.5">
        <button
          id="toggle-metronome-btn"
          type="button"
          onClick={toggleMetronome}
          className={`rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors ${
            metronomeEnabled
              ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-300'
              : 'border-white/[0.07] bg-[#0f1217] text-zinc-500 hover:text-zinc-300'
          }`}
        >
          クリック {metronomeEnabled ? 'ON' : 'OFF'}
        </button>

        <button
          id="toggle-guide-sound-btn"
          type="button"
          onClick={toggleGuideSound}
          disabled={Boolean(activeDrill.anyPadAllowed)}
          className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors disabled:opacity-40 ${
            guideSoundEnabled && !activeDrill.anyPadAllowed
              ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
              : 'border-white/[0.07] bg-[#0f1217] text-zinc-500 hover:text-zinc-300'
          }`}
        >
          <Headphones className="h-3 w-3" />
          <span>お手本 {guideSoundEnabled ? 'ON' : 'OFF'}</span>
        </button>

        <button
          id="toggle-countin-btn"
          type="button"
          onClick={toggleCountIn}
          className={`rounded-lg border px-2 py-2 text-[11px] font-semibold transition-colors ${
            countInEnabled
              ? 'border-white/20 bg-white/[0.08] text-zinc-100'
              : 'border-white/[0.07] bg-[#0f1217] text-zinc-500 hover:text-zinc-300'
          }`}
        >
          カウント {countInEnabled ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Latency Offset Calibration */}
      <div>
        <div className="mb-1 flex items-center justify-between text-xs">
          <label htmlFor="latency-offset-slider" className="font-medium text-zinc-400">
            判定オフセット微調整
          </label>
          <span className="font-mono-tech text-[11px] text-zinc-300">
            {offsetMs > 0 ? `+${offsetMs}` : offsetMs} ms
          </span>
        </div>
        <input
          id="latency-offset-slider"
          type="range"
          min={-100}
          max={100}
          step={1}
          value={offsetMs}
          onChange={(e) => setOffsetMs(Number(e.target.value))}
          className="studio-slider w-full"
        />
      </div>
    </section>
  );
}
