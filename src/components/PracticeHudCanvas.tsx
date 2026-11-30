import { useEffect, useRef } from 'react';
import { getDrillById } from '../constants/drills';
import { DRUM_SOUNDS } from '../constants/drumSounds';
import { practiceEngine } from '../audio/practiceEngine';
import { practiceBus } from '../events/practiceBus';
import { usePracticeStore } from '../store/usePracticeStore';
import type { PracticeJudgementEvent, PracticeSessionStats } from '../types/practice';

const MAX_DOTS = 36;

function judgementColor(j: PracticeJudgementEvent['judgement']): string {
  switch (j) {
    case 'perfect':
      return '#34d399'; // emerald
    case 'good':
      return '#f59e0b'; // amber
    case 'early':
      return '#38bdf8'; // sky (early)
    case 'late':
      return '#fb7185'; // rose (late)
    case 'wrong':
      return '#ef4444'; // red
  }
}

function judgementLabel(e: PracticeJudgementEvent): string {
  if (e.judgement === 'wrong') return 'WRONG PAD';
  const sign = e.deltaMs > 0 ? '+' : '';
  const tag =
    e.judgement === 'perfect'
      ? 'PERFECT'
      : e.judgement === 'good'
        ? 'GOOD'
        : e.judgement === 'early'
          ? 'EARLY'
          : 'LATE';
  return `${tag} ${sign}${e.deltaMs.toFixed(1)}ms`;
}

/**
 * 60fps HTML5 Canvas 2D HUD for Basic Practice Mode.
 * Renders:
 *  1) 16-step groove lane with continuous AudioContext-synced playhead & count-in indicator
 *  2) Real-time Early / Perfect / Late ms timing scatter graph & center meter
 *  3) Real-time velocity dynamics plot with target velocity band overlay
 */
export function PracticeHudCanvas() {
  const drillId = usePracticeStore((s) => s.drillId);
  const statsResetCounter = usePracticeStore((s) => s.statsResetCounter);
  const drill = getDrillById(drillId);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const historyRef = useRef<PracticeJudgementEvent[]>([]);

  // Imperative stat readout refs (zero React re-renders during drumming)
  const lastJudgementRef = useRef<HTMLDivElement | null>(null);
  const statPerfectRef = useRef<HTMLSpanElement | null>(null);
  const statMeanRef = useRef<HTMLSpanElement | null>(null);
  const statSdRef = useRef<HTMLSpanElement | null>(null);
  const statVelRef = useRef<HTMLSpanElement | null>(null);

  // Clear visual history when drill changes or stats are reset
  useEffect(() => {
    historyRef.current = [];
    if (lastJudgementRef.current) {
      lastJudgementRef.current.textContent = 'READY — START を押して練習を開始';
      lastJudgementRef.current.style.color = '#a1a1aa';
    }
    if (statPerfectRef.current) statPerfectRef.current.textContent = '--%';
    if (statMeanRef.current) statMeanRef.current.textContent = '-- ms';
    if (statSdRef.current) statSdRef.current.textContent = '-- ms';
    if (statVelRef.current) statVelRef.current.textContent = '--%';
  }, [drillId, statsResetCounter]);

  useEffect(() => {
    const updateStatsDom = (event: PracticeJudgementEvent, stats: PracticeSessionStats) => {
      if (lastJudgementRef.current) {
        let text = judgementLabel(event);
        if (event.velocityJudgement) {
          const vLabel =
            event.velocityJudgement === 'target'
              ? 'VEL OK'
              : event.velocityJudgement === 'soft'
                ? 'TOO SOFT'
                : 'TOO HARD';
          text += ` · ${vLabel} (${event.velocity})`;
        }
        lastJudgementRef.current.textContent = text;
        lastJudgementRef.current.style.color = judgementColor(event.judgement);
      }

      if (statPerfectRef.current && stats.totalHits > 0) {
        const pct = Math.round((stats.perfectCount / stats.totalHits) * 100);
        statPerfectRef.current.textContent = `${pct}% (${stats.perfectCount}/${stats.totalHits})`;
      }
      if (statMeanRef.current) {
        const sign = stats.meanDeltaMs > 0 ? '+' : '';
        statMeanRef.current.textContent = `${sign}${stats.meanDeltaMs.toFixed(1)} ms`;
      }
      if (statSdRef.current) {
        statSdRef.current.textContent = `±${stats.stdDevMs.toFixed(1)} ms`;
      }
      if (statVelRef.current) {
        if (stats.velEvaluatedCount > 0) {
          const vPct = Math.round((stats.velTargetCount / stats.velEvaluatedCount) * 100);
          statVelRef.current.textContent = `${vPct}%`;
        } else {
          statVelRef.current.textContent = 'N/A';
        }
      }
    };

    const unsub = practiceBus.onJudgement((event, stats) => {
      historyRef.current.push(event);
      if (historyRef.current.length > MAX_DOTS) {
        historyRef.current.shift();
      }
      updateStatsDom(event, stats);
    });

    return unsub;
  }, []);

  useEffect(() => {
    let rafId = 0;

    const render = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (
          canvas.width !== Math.floor(width * dpr) ||
          canvas.height !== Math.floor(height * dpr)
        ) {
          canvas.width = Math.floor(width * dpr);
          canvas.height = Math.floor(height * dpr);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);

          // Chassis background
          ctx.fillStyle = '#0f1217';
          ctx.fillRect(0, 0, width, height);

          const snap = practiceEngine.getTransportSnapshot();
          const pad = 12;
          const stepLaneY = 10;
          const stepLaneH = 62;

          // -------------------------------------------------------------------
          // 1. 16-STEP PATTERN TIMELINE & PLAYHEAD
          // -------------------------------------------------------------------
          const laneX = pad;
          const laneW = Math.max(100, width - pad * 2);
          const steps = drill.totalSteps;
          const cellW = laneW / steps;

          // Beat background alternation
          for (let s = 0; s < steps; s++) {
            const x = laneX + s * cellW;
            const isBeat = s % 4 === 0;
            ctx.fillStyle = isBeat ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0.015)';
            ctx.fillRect(x + 1, stepLaneY, cellW - 2, stepLaneH);

            if (isBeat) {
              ctx.fillStyle = 'rgba(161,161,170,0.55)';
              ctx.font = '600 10px "JetBrains Mono", monospace';
              ctx.fillText(String(Math.floor(s / 4) + 1), x + 4, stepLaneY + 11);
            }
          }

          // Draw scheduled drill notes on the step lane
          const notesByStep = new Map<number, typeof drill.notes>();
          for (const n of drill.notes) {
            const arr = notesByStep.get(n.step) ?? [];
            arr.push(n);
            notesByStep.set(n.step, arr);
          }

          for (const [stepIdx, notes] of notesByStep.entries()) {
            const x = laneX + stepIdx * cellW + cellW * 0.14;
            const noteW = Math.max(6, cellW * 0.72);
            const rowCount = Math.min(3, notes.length);
            const availH = stepLaneH - 18;
            const rowH = Math.min(14, (availH - (rowCount - 1) * 2) / rowCount);

            notes.slice(0, 3).forEach((note, idx) => {
              const y = stepLaneY + 15 + idx * (rowH + 2);
              const color = note.soundId
                ? DRUM_SOUNDS[note.soundId]?.color ?? '#f59e0b'
                : note.accent
                  ? '#f59e0b'
                  : '#38bdf8';

              // Velocity drills: scale height/opacity subtly for accent vs ghost
              const isGhost = note.targetVelMax !== undefined && note.targetVelMax <= 65;
              ctx.fillStyle = color;
              ctx.globalAlpha = isGhost ? 0.45 : note.accent ? 0.95 : 0.78;
              ctx.beginPath();
              ctx.roundRect(x, y, noteW, rowH, 3);
              ctx.fill();
              ctx.globalAlpha = 1;

              // Draw short label (hand hint or pad index) when space permits
              if (cellW >= 24 && (note.handHint || note.padIndex !== undefined)) {
                ctx.fillStyle = '#0b0d10';
                ctx.font = '700 9px "JetBrains Mono", monospace';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                const txt = note.padIndex !== undefined ? `P${note.padIndex + 1}` : note.handHint ?? '';
                ctx.fillText(txt, x + noteW / 2, y + rowH / 2 + 0.5);
                ctx.textAlign = 'left';
                ctx.textBaseline = 'alphabetic';
              }
            });
          }

          // Continuous AudioContext Playhead
          if (snap.isRunning && !snap.isCountIn) {
            const headX = laneX + (snap.stepProgress / steps) * laneW;
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(headX, stepLaneY - 2);
            ctx.lineTo(headX, stepLaneY + stepLaneH + 2);
            ctx.stroke();
            ctx.lineWidth = 1;
          }

          // Count-in overlay
          if (snap.isRunning && snap.isCountIn) {
            ctx.fillStyle = 'rgba(15, 18, 23, 0.78)';
            ctx.fillRect(laneX, stepLaneY, laneW, stepLaneH);
            ctx.fillStyle = '#fbbf24';
            ctx.font = '700 20px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`COUNT IN  ${snap.countInBeat} / 4`, laneX + laneW / 2, stepLaneY + stepLaneH / 2);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'alphabetic';
          }

          // -------------------------------------------------------------------
          // 2. LOWER SPLIT: TIMING ERROR GRAPH (LEFT) & VELOCITY PLOT (RIGHT)
          // -------------------------------------------------------------------
          const lowerY = stepLaneY + stepLaneH + 14;
          const lowerH = Math.max(70, height - lowerY - 10);
          const gap = 12;
          const timingW = Math.floor((laneW - gap) * 0.62);
          const velX = laneX + timingW + gap;
          const velW = laneW - timingW - gap;

          // --- Left: Timing Deviation Scatter (-90ms Early .. +90ms Late) ---
          ctx.fillStyle = '#12161d';
          ctx.beginPath();
          ctx.roundRect(laneX, lowerY, timingW, lowerH, 8);
          ctx.fill();

          const maxMs = 90;
          const midY = lowerY + lowerH / 2;
          const msToY = (ms: number) => {
            const clamped = Math.max(-maxMs, Math.min(maxMs, ms));
            return midY + (clamped / maxMs) * (lowerH / 2 - 12);
          };

          // Good zone (±45ms) & Perfect zone (±20ms) bands
          const goodTop = msToY(-45);
          const goodBot = msToY(45);
          ctx.fillStyle = 'rgba(245, 158, 11, 0.06)';
          ctx.fillRect(laneX + 34, goodTop, timingW - 42, goodBot - goodTop);

          const perfTop = msToY(-20);
          const perfBot = msToY(20);
          ctx.fillStyle = 'rgba(52, 211, 153, 0.11)';
          ctx.fillRect(laneX + 34, perfTop, timingW - 42, perfBot - perfTop);

          // Center 0ms line
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.45)';
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(laneX + 34, midY);
          ctx.lineTo(laneX + timingW - 8, midY);
          ctx.stroke();
          ctx.setLineDash([]);

          // Axis labels
          ctx.fillStyle = 'rgba(161,161,170,0.6)';
          ctx.font = '9px "JetBrains Mono", monospace';
          ctx.fillText('EARLY', laneX + 5, lowerY + 13);
          ctx.fillText('0ms', laneX + 8, midY + 3);
          ctx.fillText('LATE', laneX + 7, lowerY + lowerH - 6);

          // Plot recent hits
          const hist = historyRef.current;
          const plotX = laneX + 38;
          const plotW = Math.max(10, timingW - 48);
          const slotW = plotW / MAX_DOTS;

          for (let i = 0; i < hist.length; i++) {
            const item = hist[i];
            const x = plotX + (MAX_DOTS - hist.length + i) * slotW + slotW / 2;
            const y = msToY(item.deltaMs);
            const isLatest = i === hist.length - 1;

            ctx.fillStyle = judgementColor(item.judgement);
            ctx.beginPath();
            ctx.arc(x, y, isLatest ? 4.5 : 3, 0, Math.PI * 2);
            ctx.fill();
          }

          // --- Right: Velocity Control Plot ---
          ctx.fillStyle = '#12161d';
          ctx.beginPath();
          ctx.roundRect(velX, lowerY, velW, lowerH, 8);
          ctx.fill();

          const velToY = (v: number) => {
            const clamped = Math.max(0, Math.min(127, v));
            return lowerY + lowerH - 10 - (clamped / 127) * (lowerH - 20);
          };

          // If this drill has a single steady velocity band, shade it
          const velTargets = drill.notes.filter(
            (n) => n.targetVelMin !== undefined && n.targetVelMax !== undefined
          );
          if (velTargets.length > 0) {
            const uniqueBands = new Set(velTargets.map((n) => `${n.targetVelMin}-${n.targetVelMax}`));
            for (const band of uniqueBands) {
              const [minV, maxV] = band.split('-').map(Number);
              const topY = velToY(maxV);
              const botY = velToY(minV);
              ctx.fillStyle = 'rgba(52, 211, 153, 0.12)';
              ctx.fillRect(velX + 26, topY, velW - 34, Math.max(2, botY - topY));
            }
          }

          ctx.fillStyle = 'rgba(161,161,170,0.55)';
          ctx.font = '9px "JetBrains Mono", monospace';
          ctx.fillText('127', velX + 5, lowerY + 13);
          ctx.fillText('VEL', velX + 5, lowerY + lowerH - 6);

          const vPlotX = velX + 28;
          const vPlotW = Math.max(10, velW - 36);
          const vBars = Math.min(16, hist.length);
          const vSlotW = vPlotW / 16;

          for (let i = 0; i < vBars; i++) {
            const item = hist[hist.length - vBars + i];
            const x = vPlotX + (16 - vBars + i) * vSlotW;
            const y = velToY(item.velocity);
            const barH = Math.max(2, lowerY + lowerH - 10 - y);

            const barColor =
              item.velocityJudgement === 'target'
                ? '#34d399'
                : item.velocityJudgement === 'soft'
                  ? '#38bdf8'
                  : item.velocityJudgement === 'hard'
                    ? '#fb7185'
                    : DRUM_SOUNDS[item.soundId]?.color ?? '#f59e0b';

            ctx.fillStyle = barColor;
            ctx.beginPath();
            ctx.roundRect(x, y, Math.max(3, vSlotW - 3), barH, [2, 2, 0, 0]);
            ctx.fill();
          }

          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [drill]);

  return (
    <div className="studio-panel rounded-2xl p-3.5 sm:p-4">
      {/* Live Judgement & Stats Header (DOM-ref updated, zero React re-renders) */}
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div
          ref={lastJudgementRef}
          className="font-mono-tech text-xs font-semibold tracking-wide text-zinc-400"
        >
          READY — START を押して練習を開始
        </div>

        <div className="flex flex-wrap items-center gap-3 font-mono-tech text-[11px] text-zinc-400">
          <span>
            PERFECT <strong ref={statPerfectRef} className="text-emerald-300">--%</strong>
          </span>
          <span>
            AVG <strong ref={statMeanRef} className="text-zinc-200">-- ms</strong>
          </span>
          <span>
            SD <strong ref={statSdRef} className="text-zinc-200">-- ms</strong>
          </span>
          <span>
            VEL <strong ref={statVelRef} className="text-amber-300">--%</strong>
          </span>
        </div>
      </div>

      {/* 60fps Canvas HUD */}
      <canvas
        ref={canvasRef}
        className="h-[196px] w-full rounded-xl border border-white/[0.06]"
      />
    </div>
  );
}
