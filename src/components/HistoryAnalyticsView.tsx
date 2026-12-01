import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Award,
  Download,
  Target,
  Timer,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useLibraryStore } from '../store/useLibraryStore';
import type { PracticeHistoryRecord } from '../types/library';

type ModeFilter = 'all' | 'practice' | 'song';

function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(
      d.getMinutes()
    ).padStart(2, '0')}`;
  } catch {
    return iso;
  }
}

function describeTimingTendency(meanMs: number): { label: string; colorClass: string } {
  const abs = Math.abs(meanMs);
  if (abs <= 6) {
    return { label: 'ジャスト・非常に安定', colorClass: 'text-emerald-300' };
  }
  if (meanMs < -20) {
    return { label: '走り傾向（早め）', colorClass: 'text-amber-300' };
  }
  if (meanMs < 0) {
    return { label: 'やや走り傾向', colorClass: 'text-sky-300' };
  }
  if (meanMs > 20) {
    return { label: 'モタリ傾向（遅め）', colorClass: 'text-orange-300' };
  }
  return { label: 'ややモタリ傾向', colorClass: 'text-sky-300' };
}

interface TrendCanvasProps {
  records: PracticeHistoryRecord[];
  metric: 'accuracy' | 'offset';
}

/**
 * High-DPI HTML5 Canvas 2D line chart for Accuracy (%) and Mean Timing Offset (ms).
 */
function HistoryTrendCanvas({ records, metric }: TrendCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(260, Math.round(rect.width));
    const height = Math.max(160, Math.round(rect.height));

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.save();
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = '#0b0d11';
    ctx.fillRect(0, 0, width, height);

    const padL = 40;
    const padR = 14;
    const padT = 16;
    const padB = 24;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;

    // Chronological order (oldest -> newest), capped at latest 30 points
    const series = [...records].reverse().slice(-30);

    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'middle';

    if (metric === 'accuracy') {
      // Y-axis grid: 0%, 25%, 50%, 75%, 100%
      for (const pct of [0, 25, 50, 75, 100]) {
        const y = padT + plotH * (1 - pct / 100);
        ctx.strokeStyle = pct === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.06)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(width - padR, y);
        ctx.stroke();

        ctx.fillStyle = '#71717a';
        ctx.textAlign = 'right';
        ctx.fillText(`${pct}%`, padL - 6, y);
      }

      if (series.length === 0) {
        ctx.fillStyle = '#52525b';
        ctx.textAlign = 'center';
        ctx.fillText('練習セッションを完了するとグラフが表示されます', padL + plotW / 2, padT + plotH / 2);
        ctx.restore();
        return;
      }

      const points = series.map((r, i) => {
        const x =
          series.length === 1
            ? padL + plotW / 2
            : padL + (i / (series.length - 1)) * plotW;
        const y = padT + plotH * (1 - Math.max(0, Math.min(100, r.accuracyPct)) / 100);
        return { x, y, r };
      });

      // Area fill
      if (points.length >= 2) {
        const grad = ctx.createLinearGradient(0, padT, 0, padT + plotH);
        grad.addColorStop(0, 'rgba(52, 211, 153, 0.28)');
        grad.addColorStop(1, 'rgba(52, 211, 153, 0.0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(points[0].x, padT + plotH);
        points.forEach((p) => ctx.lineTo(p.x, p.y));
        ctx.lineTo(points[points.length - 1].x, padT + plotH);
        ctx.closePath();
        ctx.fill();

        // Line
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2;
        ctx.beginPath();
        points.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
      }

      // Data points
      for (const p of points) {
        ctx.fillStyle = p.r.mode === 'song' ? '#38bdf8' : '#34d399';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0b0d11';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    } else {
      // Offset chart (-60ms .. +60ms)
      const rangeMs = 60;
      const msToY = (ms: number) => {
        const clamped = Math.max(-rangeMs, Math.min(rangeMs, ms));
        // Late (+ms) on top, Early (-ms) on bottom
        return padT + plotH * (0.5 - clamped / (rangeMs * 2));
      };

      // Perfect ±20ms green band
      const yTop20 = msToY(20);
      const yBot20 = msToY(-20);
      ctx.fillStyle = 'rgba(52, 211, 153, 0.08)';
      ctx.fillRect(padL, yTop20, plotW, yBot20 - yTop20);

      for (const ms of [-60, -20, 0, 20, 60]) {
        const y = msToY(ms);
        ctx.strokeStyle =
          ms === 0 ? 'rgba(56, 189, 248, 0.45)' : 'rgba(255,255,255,0.06)';
        ctx.lineWidth = ms === 0 ? 1.2 : 1;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(width - padR, y);
        ctx.stroke();

        ctx.fillStyle = ms === 0 ? '#38bdf8' : '#71717a';
        ctx.textAlign = 'right';
        ctx.fillText(`${ms > 0 ? '+' : ''}${ms}`, padL - 6, y);
      }

      if (series.length === 0) {
        ctx.fillStyle = '#52525b';
        ctx.textAlign = 'center';
        ctx.fillText('Early(-) / Late(+) の平均ズレ推移が表示されます', padL + plotW / 2, padT + plotH / 2);
        ctx.restore();
        return;
      }

      const points = series.map((r, i) => {
        const x =
          series.length === 1
            ? padL + plotW / 2
            : padL + (i / (series.length - 1)) * plotW;
        const y = msToY(r.meanDeltaMs);
        return { x, y, r };
      });

      if (points.length >= 2) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        points.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x, p.y);
          else ctx.lineTo(p.x, p.y);
        });
        ctx.stroke();
      }

      for (const p of points) {
        const abs = Math.abs(p.r.meanDeltaMs);
        ctx.fillStyle = abs <= 20 ? '#34d399' : p.r.meanDeltaMs < 0 ? '#38bdf8' : '#fb923c';
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0b0d11';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    // X-axis first & last date labels
    if (series.length > 0) {
      ctx.fillStyle = '#71717a';
      ctx.textAlign = 'left';
      ctx.fillText(formatDateTime(series[0].recordedAt), padL, height - 9);
      if (series.length > 1) {
        ctx.textAlign = 'right';
        ctx.fillText(formatDateTime(series[series.length - 1].recordedAt), width - padR, height - 9);
      }
    }

    ctx.restore();
  }, [records, metric]);

  return (
    <canvas
      ref={canvasRef}
      className="block h-[180px] w-full rounded-xl border border-white/[0.06]"
    />
  );
}

export function HistoryAnalyticsView() {
  const history = useLibraryStore((s) => s.history);
  const deleteHistory = useLibraryStore((s) => s.deleteHistory);
  const clearAllHistory = useLibraryStore((s) => s.clearAllHistory);
  const exportHistoryJson = useLibraryStore((s) => s.exportHistoryJson);

  const [modeFilter, setModeFilter] = useState<ModeFilter>('all');
  const [targetFilter, setTargetFilter] = useState<string>('all');

  // Unique song/drill titles for target dropdown
  const targetOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of history) {
      if (modeFilter !== 'all' && r.mode !== modeFilter) continue;
      if (!map.has(r.targetId)) map.set(r.targetId, r.title);
    }
    return Array.from(map.entries());
  }, [history, modeFilter]);

  const filtered = useMemo(() => {
    return history.filter((r) => {
      if (modeFilter !== 'all' && r.mode !== modeFilter) return false;
      if (targetFilter !== 'all' && r.targetId !== targetFilter) return false;
      return true;
    });
  }, [history, modeFilter, targetFilter]);

  const summary = useMemo(() => {
    if (filtered.length === 0) {
      return {
        sessions: 0,
        avgAccuracy: 0,
        bestAccuracy: 0,
        avgOffsetMs: 0,
        totalHits: 0,
      };
    }
    let accSum = 0;
    let bestAcc = 0;
    let offsetSum = 0;
    let hitsSum = 0;
    for (const r of filtered) {
      accSum += r.accuracyPct;
      if (r.accuracyPct > bestAcc) bestAcc = r.accuracyPct;
      offsetSum += r.meanDeltaMs;
      hitsSum += r.totalHits;
    }
    return {
      sessions: filtered.length,
      avgAccuracy: Math.round((accSum / filtered.length) * 10) / 10,
      bestAccuracy: Math.round(bestAcc * 10) / 10,
      avgOffsetMs: Math.round((offsetSum / filtered.length) * 10) / 10,
      totalHits: hitsSum,
    };
  }, [filtered]);

  const tendency = describeTimingTendency(summary.avgOffsetMs);

  return (
    <div className="space-y-4">
      {/* Filter & Export Toolbar */}
      <div className="studio-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#0f1217] p-0.5">
            {(
              [
                { id: 'all', label: 'すべて' },
                { id: 'practice', label: '基礎練習' },
                { id: 'song', label: '曲の練習' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setModeFilter(tab.id);
                  setTargetFilter('all');
                }}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  modeFilter === tab.id
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="曲・ドリルで絞り込み"
            value={targetFilter}
            onChange={(e) => setTargetFilter(e.target.value)}
            className="max-w-[260px] cursor-pointer rounded-lg border border-white/10 bg-[#0f1217] px-3 py-1.5 text-xs text-zinc-200 outline-none"
          >
            <option value="all" className="bg-[#171b22]">
              すべての曲・ドリル ({targetOptions.length})
            </option>
            {targetOptions.map(([id, title]) => (
              <option key={id} value={id} className="bg-[#171b22]">
                {title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            id="export-history-json-btn"
            type="button"
            onClick={exportHistoryJson}
            disabled={history.length === 0}
            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#171b22] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>history.json 出力</span>
          </button>

          {history.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('保存されている練習履歴をすべて削除しますか？')) {
                  void clearAllHistory();
                }
              }}
              className="flex items-center gap-1 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/20"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>全削除</span>
            </button>
          )}
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="studio-panel rounded-2xl p-4">
          <div className="flex items-center gap-1.5 font-mono-tech text-[10px] uppercase text-zinc-400">
            <Activity className="h-3.5 w-3.5 text-sky-400" />
            <span>SESSIONS</span>
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-zinc-100">
            {summary.sessions}
          </div>
          <div className="mt-0.5 text-[11px] text-zinc-500">
            累計 {summary.totalHits.toLocaleString()} ヒット
          </div>
        </div>

        <div className="studio-panel rounded-2xl p-4">
          <div className="flex items-center gap-1.5 font-mono-tech text-[10px] uppercase text-zinc-400">
            <Target className="h-3.5 w-3.5 text-emerald-400" />
            <span>AVG ACCURACY</span>
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-emerald-300">
            {summary.sessions > 0 ? `${summary.avgAccuracy.toFixed(1)}%` : '—'}
          </div>
          <div className="mt-0.5 text-[11px] text-zinc-500">
            自己ベスト: {summary.sessions > 0 ? `${summary.bestAccuracy.toFixed(1)}%` : '—'}
          </div>
        </div>

        <div className="studio-panel rounded-2xl p-4">
          <div className="flex items-center gap-1.5 font-mono-tech text-[10px] uppercase text-zinc-400">
            <Timer className="h-3.5 w-3.5 text-amber-400" />
            <span>AVG OFFSET (傾向)</span>
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-zinc-100">
            {summary.sessions > 0
              ? `${summary.avgOffsetMs >= 0 ? '+' : ''}${summary.avgOffsetMs.toFixed(1)}ms`
              : '—'}
          </div>
          <div className={`mt-0.5 text-[11px] font-medium ${summary.sessions > 0 ? tendency.colorClass : 'text-zinc-500'}`}>
            {summary.sessions > 0 ? tendency.label : 'データなし'}
          </div>
        </div>

        <div className="studio-panel rounded-2xl p-4">
          <div className="flex items-center gap-1.5 font-mono-tech text-[10px] uppercase text-zinc-400">
            <Award className="h-3.5 w-3.5 text-amber-400" />
            <span>LATEST SCORE</span>
          </div>
          <div className="mt-1.5 font-mono-tech text-2xl font-bold text-amber-300">
            {filtered[0] ? `${filtered[0].accuracyPct.toFixed(1)}%` : '—'}
          </div>
          <div className="mt-0.5 truncate text-[11px] text-zinc-500">
            {filtered[0] ? filtered[0].title : 'まだ記録がありません'}
          </div>
        </div>
      </div>

      {/* Dual Trend Charts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="studio-panel rounded-2xl p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-400" />
              <h3 className="text-xs font-semibold text-zinc-100">達成率 (Accuracy %) 推移</h3>
            </div>
            <span className="font-mono-tech text-[10px] text-zinc-500">直近最大30セッション</span>
          </div>
          <HistoryTrendCanvas records={filtered} metric="accuracy" />
        </section>

        <section className="studio-panel rounded-2xl p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Timer className="h-4 w-4 text-amber-400" />
              <h3 className="text-xs font-semibold text-zinc-100">
                平均タイミングズレ (Early − / Late +) 推移
              </h3>
            </div>
            <span className="font-mono-tech text-[10px] text-emerald-400/80">緑帯 = ±20ms</span>
          </div>
          <HistoryTrendCanvas records={filtered} metric="offset" />
        </section>
      </div>

      {/* Session History Table */}
      <section className="studio-panel rounded-2xl p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-zinc-100">練習セッション履歴</h3>
          <span className="font-mono-tech text-[11px] text-zinc-500">
            {filtered.length} 件表示（5ヒット以上のセッションを自動記録）
          </span>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 bg-[#0d1015] p-8 text-center text-xs text-zinc-500">
            基礎練習または曲の練習を実行して停止・完走すると、自動的にスコアとタイミング傾向が記録されます。
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] font-mono-tech text-[10px] uppercase text-zinc-500">
                  <th className="py-2 pr-3">日時</th>
                  <th className="py-2 pr-3">モード</th>
                  <th className="py-2 pr-3">曲 / ドリル名</th>
                  <th className="py-2 pr-3">BPM</th>
                  <th className="py-2 pr-3">達成率</th>
                  <th className="py-2 pr-3">P / G / Off・Miss</th>
                  <th className="py-2 pr-3">平均ズレ</th>
                  <th className="py-2 text-right">操作</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {filtered.slice(0, 80).map((rec) => (
                  <tr key={rec.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-3 font-mono-tech text-[11px] text-zinc-400">
                      {formatDateTime(rec.recordedAt)}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`rounded px-2 py-0.5 font-mono-tech text-[10px] font-semibold ${
                          rec.mode === 'song'
                            ? 'bg-sky-500/15 text-sky-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {rec.mode === 'song' ? '曲練習' : '基礎'}
                      </span>
                    </td>
                    <td className="max-w-[220px] truncate py-2.5 pr-3 font-medium text-zinc-200">
                      {rec.title}
                    </td>
                    <td className="py-2.5 pr-3 font-mono-tech text-[11px] text-zinc-300">
                      {rec.bpm}
                      {rec.tempoRate && Math.abs(rec.tempoRate - 1) > 0.01 && (
                        <span className="ml-1 text-zinc-500">
                          ({Math.round(rec.tempoRate * 100)}%)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 font-mono-tech font-bold text-emerald-300">
                      {rec.accuracyPct.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-3 font-mono-tech text-[11px] text-zinc-400">
                      <span className="text-emerald-300">{rec.perfectCount}</span> /{' '}
                      <span className="text-sky-300">{rec.goodCount}</span> /{' '}
                      <span className="text-red-300">{rec.offCount + rec.missCount}</span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono-tech text-[11px] text-zinc-300">
                      {rec.meanDeltaMs >= 0 ? '+' : ''}
                      {rec.meanDeltaMs.toFixed(1)}ms
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => void deleteHistory(rec.id)}
                        title="この記録を削除"
                        className="rounded p-1 text-zinc-500 hover:bg-white/[0.06] hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
