import { useEffect, useMemo, useRef } from 'react';
import { songEngine } from '../audio/songEngine';
import { DRUM_SOUNDS } from '../constants/drumSounds';
import { songBus } from '../events/songBus';
import { useSongStore } from '../store/useSongStore';
import type { DrumSoundId } from '../types/drum';
import type { SongJudgement, SongJudgementEvent } from '../types/song';

const LANE_ORDER: DrumSoundId[] = [
  'crash',
  'ride',
  'hihat_open',
  'hihat_closed',
  'hihat_pedal',
  'tom_high',
  'tom_mid',
  'tom_low',
  'snare',
  'rimshot',
  'clap',
  'cowbell',
  'tambourine',
  'perc_high',
  'perc_low',
  'kick',
];

const JUDGEMENT_COLORS: Record<SongJudgement, string> = {
  perfect: '#34d399',
  good: '#38bdf8',
  early: '#f59e0b',
  late: '#fb923c',
  miss: '#f87171',
};

const JUDGEMENT_LABELS: Record<SongJudgement, string> = {
  perfect: 'PERFECT',
  good: 'GOOD',
  early: 'EARLY',
  late: 'LATE',
  miss: 'MISS',
};

interface HitFlash {
  soundId: DrumSoundId;
  judgement: SongJudgement;
  createdAt: number;
}

function formatTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const m = Math.floor(clamped / 60);
  const s = Math.floor(clamped % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * 60fps HTML5 Canvas 2D Horizontal Scrolling Drum Timeline (Right -> Left)
 * with live zero-rerender DOM-ref score HUD and interactive seek bar.
 */
export function SongTimelineCanvas() {
  const song = useSongStore((s) => s.song);
  const selectedTrackIndex = useSongStore((s) => s.selectedTrackIndex);
  const enabledCategories = useSongStore((s) => s.enabledCategories);
  const loopEnabled = useSongStore((s) => s.loopEnabled);
  const loopStartBar = useSongStore((s) => s.loopStartBar);
  const loopEndBar = useSongStore((s) => s.loopEndBar);
  const statsResetCounter = useSongStore((s) => s.statsResetCounter);
  const seekToSec = useSongStore((s) => s.seekToSec);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hitFlashesRef = useRef<HitFlash[]>([]);

  // Imperative DOM refs for zero-rerender HUD updates
  const barBeatElRef = useRef<HTMLSpanElement | null>(null);
  const timeElRef = useRef<HTMLSpanElement | null>(null);
  const bpmElRef = useRef<HTMLSpanElement | null>(null);
  const lastJudgeElRef = useRef<HTMLSpanElement | null>(null);
  const accuracyElRef = useRef<HTMLSpanElement | null>(null);
  const perfectElRef = useRef<HTMLSpanElement | null>(null);
  const goodElRef = useRef<HTMLSpanElement | null>(null);
  const missElRef = useRef<HTMLSpanElement | null>(null);
  const comboElRef = useRef<HTMLSpanElement | null>(null);
  const meanDeltaElRef = useRef<HTMLSpanElement | null>(null);
  const seekFillElRef = useRef<HTMLDivElement | null>(null);
  const seekThumbElRef = useRef<HTMLDivElement | null>(null);

  // Derive active lanes from the selected track's notes (ordered top-to-bottom)
  const lanes = useMemo<DrumSoundId[]>(() => {
    const track = song.tracks[selectedTrackIndex];
    const used = new Set<DrumSoundId>();
    if (track) {
      for (const n of track.notes) {
        used.add(n.soundId);
      }
    }
    const ordered = LANE_ORDER.filter((id) => used.has(id));
    if (ordered.length === 0) {
      return ['hihat_closed', 'snare', 'kick'];
    }
    return ordered;
  }, [song, selectedTrackIndex]);

  const enabledCategorySet = useMemo(() => new Set(enabledCategories), [enabledCategories]);

  // Reset HUD text on stats reset
  useEffect(() => {
    hitFlashesRef.current = [];
    if (lastJudgeElRef.current) {
      lastJudgeElRef.current.textContent = 'READY';
      lastJudgeElRef.current.style.color = '#a1a1aa';
    }
    if (accuracyElRef.current) accuracyElRef.current.textContent = '—';
    if (perfectElRef.current) perfectElRef.current.textContent = '0';
    if (goodElRef.current) goodElRef.current.textContent = '0';
    if (missElRef.current) missElRef.current.textContent = '0';
    if (comboElRef.current) comboElRef.current.textContent = '0';
    if (meanDeltaElRef.current) meanDeltaElRef.current.textContent = '0.0ms';
  }, [statsResetCounter]);

  // Subscribe to imperative judgement events from songEngine
  useEffect(() => {
    const unsub = songBus.onJudgement((ev: SongJudgementEvent, stats) => {
      hitFlashesRef.current.push({
        soundId: ev.soundId,
        judgement: ev.judgement,
        createdAt: performance.now(),
      });
      if (hitFlashesRef.current.length > 24) {
        hitFlashesRef.current.shift();
      }

      if (lastJudgeElRef.current) {
        const sign = ev.deltaMs >= 0 ? '+' : '';
        const text =
          ev.judgement === 'miss'
            ? 'MISS'
            : `${JUDGEMENT_LABELS[ev.judgement]} ${sign}${ev.deltaMs.toFixed(0)}ms`;
        lastJudgeElRef.current.textContent = text;
        lastJudgeElRef.current.style.color = JUDGEMENT_COLORS[ev.judgement];
      }
      if (accuracyElRef.current) {
        accuracyElRef.current.textContent =
          stats.totalNotesEvaluated > 0 ? `${stats.accuracyPct.toFixed(1)}%` : '—';
      }
      if (perfectElRef.current) perfectElRef.current.textContent = String(stats.perfectCount);
      if (goodElRef.current) goodElRef.current.textContent = String(stats.goodCount);
      if (missElRef.current) {
        missElRef.current.textContent = String(stats.missCount + stats.earlyLateCount);
      }
      if (comboElRef.current) comboElRef.current.textContent = String(stats.combo);
      if (meanDeltaElRef.current) {
        const sign = stats.meanDeltaMs >= 0 ? '+' : '';
        meanDeltaElRef.current.textContent = `${sign}${stats.meanDeltaMs.toFixed(1)}ms`;
      }
    });

    return unsub;
  }, []);

  // Main 60fps Canvas rendering loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const laneIndexMap = new Map<DrumSoundId, number>();
    lanes.forEach((id, idx) => laneIndexMap.set(id, idx));

    let rafId = 0;

    const render = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(320, Math.round(rect.width));
      const height = Math.max(190, Math.round(rect.height));

      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      // Background
      ctx.fillStyle = '#0b0d11';
      ctx.fillRect(0, 0, width, height);

      const snap = songEngine.getTransportSnapshot();
      const notes = songEngine.getActiveNotes();
      const bars = song.bars;
      const nowPerf = performance.now();

      // Update imperative HUD header & seek bar without React re-renders
      if (barBeatElRef.current) {
        barBeatElRef.current.textContent = `BAR ${snap.currentBar}.${snap.currentBeat}`;
      }
      if (timeElRef.current) {
        timeElRef.current.textContent = `${formatTime(snap.songTimeSec)} / ${formatTime(snap.durationSec)}`;
      }
      if (bpmElRef.current) {
        bpmElRef.current.textContent = `${snap.effectiveBpm.toFixed(0)} BPM`;
      }
      const progressPct =
        snap.durationSec > 0
          ? Math.max(0, Math.min(100, (snap.songTimeSec / snap.durationSec) * 100))
          : 0;
      if (seekFillElRef.current) {
        seekFillElRef.current.style.width = `${progressPct}%`;
      }
      if (seekThumbElRef.current) {
        seekThumbElRef.current.style.left = `${progressPct}%`;
      }

      // Layout constants
      const labelColW = 68;
      const topRulerH = 24;
      const bottomPad = 8;
      const trackAreaX = labelColW;
      const trackAreaW = width - labelColW;
      const trackAreaH = height - topRulerH - bottomPad;
      const laneCount = lanes.length;
      const laneH = trackAreaH / Math.max(1, laneCount);

      // Judgement line position (18% from left of scrolling area)
      const hitLineX = trackAreaX + Math.round(trackAreaW * 0.18);

      // Scroll speed: constant 185 px per real elapsed second for consistent visual reading
      const pxPerRealSec = 185;
      const pxPerSongSec = pxPerRealSec / Math.max(0.5, snap.tempoRate);
      const timeToX = (songSec: number) => hitLineX + (songSec - snap.songTimeSec) * pxPerSongSec;

      const visibleMinSongSec = snap.songTimeSec - (hitLineX - trackAreaX) / pxPerSongSec - 0.5;
      const visibleMaxSongSec = snap.songTimeSec + (width - hitLineX) / pxPerSongSec + 0.5;

      // 1. Top ruler background
      ctx.fillStyle = '#12161e';
      ctx.fillRect(0, 0, width, topRulerH);

      // 2. Lane alternating backgrounds
      for (let i = 0; i < laneCount; i++) {
        const y = topRulerH + i * laneH;
        const soundId = lanes[i];
        const sound = DRUM_SOUNDS[soundId];
        const isEnabled = enabledCategorySet.has(sound.category);

        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.14)';
        ctx.fillRect(trackAreaX, y, trackAreaW, laneH);

        // Subtle horizontal divider
        ctx.strokeStyle = 'rgba(255,255,255,0.05)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(trackAreaX, y + laneH);
        ctx.lineTo(width, y + laneH);
        ctx.stroke();

        // Dim disabled part lanes
        if (!isEnabled) {
          ctx.fillStyle = 'rgba(5, 7, 10, 0.45)';
          ctx.fillRect(trackAreaX, y, trackAreaW, laneH);
        }
      }

      // 3. Clip to scrolling area for grid, A-B loop band, and notes
      ctx.save();
      ctx.beginPath();
      ctx.rect(trackAreaX, 0, trackAreaW, height);
      ctx.clip();

      // 3a. A-B Loop Highlight Region
      if (snap.loopEnabled) {
        const lx1 = Math.max(trackAreaX, timeToX(snap.loopStartSec));
        const lx2 = Math.min(width, timeToX(snap.loopEndSec));
        if (lx2 > lx1) {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.08)';
          ctx.fillRect(lx1, topRulerH, lx2 - lx1, trackAreaH);
          ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
          ctx.fillRect(lx1, 0, lx2 - lx1, topRulerH);
        }
        // Loop boundary markers
        const startX = timeToX(snap.loopStartSec);
        const endX = timeToX(snap.loopEndSec);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.75)';
        ctx.lineWidth = 1.5;
        if (startX >= trackAreaX && startX <= width) {
          ctx.beginPath();
          ctx.moveTo(startX, 0);
          ctx.lineTo(startX, height);
          ctx.stroke();
        }
        if (endX >= trackAreaX && endX <= width) {
          ctx.beginPath();
          ctx.moveTo(endX, 0);
          ctx.lineTo(endX, height);
          ctx.stroke();
        }
      }

      // 3b. Bar, Beat & 16th Grid Lines
      ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textBaseline = 'middle';

      for (const bar of bars) {
        if (bar.endSec < visibleMinSongSec) continue;
        if (bar.startSec > visibleMaxSongSec) break;

        const barDur = bar.endSec - bar.startSec;
        const beatDur = barDur / Math.max(1, bar.numerator);
        const subDur = beatDur / 4; // 16th grid

        // 16th subdivisions
        ctx.strokeStyle = 'rgba(255,255,255,0.03)';
        ctx.lineWidth = 1;
        for (let b = 0; b < bar.numerator; b++) {
          for (let s = 1; s < 4; s++) {
            const gx = timeToX(bar.startSec + b * beatDur + s * subDur);
            if (gx < trackAreaX || gx > width) continue;
            ctx.beginPath();
            ctx.moveTo(gx, topRulerH);
            ctx.lineTo(gx, topRulerH + trackAreaH);
            ctx.stroke();
          }
        }

        // Quarter-note beat lines
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1;
        for (let b = 1; b < bar.numerator; b++) {
          const bx = timeToX(bar.startSec + b * beatDur);
          if (bx < trackAreaX || bx > width) continue;
          ctx.beginPath();
          ctx.moveTo(bx, topRulerH);
          ctx.lineTo(bx, topRulerH + trackAreaH);
          ctx.stroke();
        }

        // Bar downbeat line + Bar number in ruler
        const barX = timeToX(bar.startSec);
        if (barX >= trackAreaX - 30 && barX <= width) {
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(barX, 0);
          ctx.lineTo(barX, topRulerH + trackAreaH);
          ctx.stroke();

          ctx.fillStyle = '#a1a1aa';
          ctx.fillText(`M${bar.barNumber}`, barX + 5, topRulerH / 2 + 1);
        }
      }

      // 3c. Judgement Line (Hit Line)
      const hitLineGrad = ctx.createLinearGradient(hitLineX - 18, 0, hitLineX + 18, 0);
      hitLineGrad.addColorStop(0, 'rgba(245, 158, 11, 0)');
      hitLineGrad.addColorStop(0.5, snap.isWaiting ? 'rgba(245, 158, 11, 0.24)' : 'rgba(56, 189, 248, 0.14)');
      hitLineGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = hitLineGrad;
      ctx.fillRect(hitLineX - 18, topRulerH, 36, trackAreaH);

      ctx.strokeStyle = snap.isWaiting ? '#f59e0b' : '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(hitLineX, topRulerH);
      ctx.lineTo(hitLineX, topRulerH + trackAreaH);
      ctx.stroke();

      // 3d. Render Song Notes
      const waitingSet = new Set(snap.waitingNoteIds);
      const pillW = 14;
      const maxPillH = Math.max(8, Math.min(20, laneH * 0.64));

      for (const note of notes) {
        if (note.timeSec < visibleMinSongSec) continue;
        if (note.timeSec > visibleMaxSongSec) break;

        const laneIdx = laneIndexMap.get(note.soundId);
        if (laneIdx === undefined) continue;

        const nx = timeToX(note.timeSec);
        const cy = topRulerH + laneIdx * laneH + laneH / 2;
        const sound = DRUM_SOUNDS[note.soundId];
        const partActive = enabledCategorySet.has(note.category);
        const status = songEngine.getNoteStatus(note.id);
        const isWaitingNote = waitingSet.has(note.id);

        // Velocity-scaled pill height (ghost notes look subtly smaller)
        const velFactor = 0.68 + 0.32 * (note.velocity / 127);
        const ph = maxPillH * velFactor;
        const pw = pillW;

        let fillColor = sound.color;
        let alpha = partActive ? 0.94 : 0.18;

        if (status === 'perfect') {
          fillColor = JUDGEMENT_COLORS.perfect;
          alpha = 0.45;
        } else if (status === 'good') {
          fillColor = JUDGEMENT_COLORS.good;
          alpha = 0.45;
        } else if (status === 'early' || status === 'late') {
          fillColor = JUDGEMENT_COLORS[status];
          alpha = 0.45;
        } else if (status === 'miss') {
          fillColor = JUDGEMENT_COLORS.miss;
          alpha = 0.32;
        }

        // Pulsing ring for Wait Mode target note
        if (isWaitingNote) {
          const pulse = 0.5 + 0.5 * Math.sin(nowPerf * 0.012);
          ctx.save();
          ctx.strokeStyle = `rgba(245, 158, 11, ${0.55 + pulse * 0.45})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(nx, cy, maxPillH * 0.72 + pulse * 4, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Draw rounded note pill
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = fillColor;
        const rx = nx - pw / 2;
        const ry = cy - ph / 2;
        const radius = Math.min(4, ph / 2);
        ctx.beginPath();
        ctx.roundRect(rx, ry, pw, ph, radius);
        ctx.fill();

        // Crisp highlight border on pending active notes
        if (status === 'pending' && partActive) {
          ctx.strokeStyle = note.velocity >= 100 ? 'rgba(255,255,255,0.65)' : 'rgba(255,255,255,0.25)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3e. Hit Flash Effects on Judgement Line
      const activeFlashes: HitFlash[] = [];
      for (const flash of hitFlashesRef.current) {
        const age = nowPerf - flash.createdAt;
        if (age > 260) continue;
        activeFlashes.push(flash);

        const laneIdx = laneIndexMap.get(flash.soundId);
        if (laneIdx === undefined) continue;
        const cy = topRulerH + laneIdx * laneH + laneH / 2;
        const progress = age / 260;
        const radius = 8 + progress * 18;
        const color = JUDGEMENT_COLORS[flash.judgement];

        ctx.save();
        ctx.globalAlpha = (1 - progress) * 0.85;
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5 * (1 - progress) + 0.8;
        ctx.beginPath();
        ctx.arc(hitLineX, cy, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      hitFlashesRef.current = activeFlashes;

      // 3f. Count-In / Wait Mode Overlay Badge inside Timeline
      if (snap.isCountIn && snap.countInBeat > 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(11, 13, 17, 0.72)';
        ctx.fillRect(hitLineX + 20, topRulerH + 14, 152, 42);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(hitLineX + 20, topRulerH + 14, 152, 42);
        ctx.fillStyle = '#fbbf24';
        ctx.font = '700 16px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(`COUNT IN  ${snap.countInBeat}`, hitLineX + 34, topRulerH + 36);
        ctx.restore();
      } else if (snap.isWaiting) {
        ctx.save();
        ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
        ctx.fillRect(hitLineX + 16, topRulerH + 12, 224, 34);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.8)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(hitLineX + 16, topRulerH + 12, 224, 34);
        ctx.fillStyle = '#fcd34d';
        ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText('WAIT — 光っているパッドを叩いて再開', hitLineX + 26, topRulerH + 30);
        ctx.restore();
      }

      ctx.restore(); // End clip

      // 4. Left Fixed Lane Label Column
      ctx.fillStyle = '#11151d';
      ctx.fillRect(0, topRulerH, labelColW, trackAreaH + bottomPad);
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(labelColW, 0);
      ctx.lineTo(labelColW, height);
      ctx.stroke();

      ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < laneCount; i++) {
        const y = topRulerH + i * laneH;
        const sound = DRUM_SOUNDS[lanes[i]];
        const isEnabled = enabledCategorySet.has(sound.category);

        ctx.save();
        ctx.globalAlpha = isEnabled ? 1 : 0.35;
        ctx.fillStyle = sound.color;
        ctx.fillRect(6, y + laneH / 2 - 5, 3.5, 10);

        ctx.fillStyle = '#d4d4d8';
        ctx.fillText(sound.shortName, 14, y + laneH / 2 + 0.5);
        ctx.restore();

        ctx.strokeStyle = 'rgba(255,255,255,0.05)';
        ctx.beginPath();
        ctx.moveTo(0, y + laneH);
        ctx.lineTo(labelColW, y + laneH);
        ctx.stroke();
      }

      // Top-left corner label
      ctx.fillStyle = '#71717a';
      ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillText('LANE', 14, topRulerH / 2 + 1);

      ctx.restore();
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [song, lanes, enabledCategorySet]);

  // Compute A-B loop percentage bounds for seek bar overlay
  const loopOverlay = useMemo(() => {
    if (!loopEnabled || song.bars.length === 0 || song.durationSec <= 0) return null;
    const sBar = song.bars[Math.max(0, Math.min(song.bars.length - 1, loopStartBar - 1))];
    const eBar = song.bars[Math.max(0, Math.min(song.bars.length - 1, loopEndBar - 1))];
    const leftPct = (sBar.startSec / song.durationSec) * 100;
    const widthPct = ((eBar.endSec - sBar.startSec) / song.durationSec) * 100;
    return { leftPct, widthPct };
  }, [loopEnabled, loopStartBar, loopEndBar, song]);

  const handleSeekClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    seekToSec(ratio * song.durationSec);
  };

  return (
    <section className="studio-panel overflow-hidden rounded-2xl p-4 sm:p-5">
      {/* Top Status Strip */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="truncate text-sm font-semibold text-zinc-100">{song.name}</span>
          <span
            ref={barBeatElRef}
            className="rounded bg-[#1a1f28] px-2 py-0.5 font-mono-tech text-[11px] font-semibold text-sky-300"
          >
            BAR 1.1
          </span>
          <span
            ref={bpmElRef}
            className="rounded bg-[#1a1f28] px-2 py-0.5 font-mono-tech text-[11px] text-zinc-300"
          >
            {song.initialBpm} BPM
          </span>
          <span ref={timeElRef} className="font-mono-tech text-[11px] text-zinc-500">
            0:00 / {formatTime(song.durationSec)}
          </span>
        </div>

        {/* Last Hit Judgement Pill */}
        <span
          ref={lastJudgeElRef}
          className="rounded-md border border-white/[0.08] bg-[#0f1217] px-2.5 py-0.5 font-mono-tech text-xs font-bold tracking-wider text-zinc-400"
        >
          READY
        </span>
      </div>

      {/* Horizontal Scrolling Canvas */}
      <div className="relative overflow-hidden rounded-xl border border-white/[0.08]">
        <canvas
          id="song-timeline-canvas"
          ref={canvasRef}
          className="block h-[220px] w-full sm:h-[250px]"
        />
      </div>

      {/* Interactive Song Seek Bar */}
      <div className="mt-3">
        <div
          id="song-seek-bar"
          role="slider"
          aria-label="曲の再生位置シークバー"
          aria-valuemin={0}
          aria-valuemax={Math.round(song.durationSec)}
          tabIndex={0}
          onClick={handleSeekClick}
          className="relative h-3.5 cursor-pointer rounded-full border border-white/[0.08] bg-[#0d1015]"
        >
          {loopOverlay && (
            <div
              className="pointer-events-none absolute top-0 bottom-0 rounded-full bg-amber-500/25 ring-1 ring-amber-400/50"
              style={{
                left: `${loopOverlay.leftPct}%`,
                width: `${loopOverlay.widthPct}%`,
              }}
            />
          )}
          <div
            ref={seekFillElRef}
            className="pointer-events-none absolute top-0 bottom-0 left-0 rounded-full bg-sky-500/60"
            style={{ width: '0%' }}
          />
          <div
            ref={seekThumbElRef}
            className="pointer-events-none absolute top-1/2 h-3.5 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-300 shadow"
            style={{ left: '0%' }}
          />
        </div>
      </div>

      {/* Live Stats Bar (Zero-rerender DOM refs) */}
      <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
        <div className="rounded-lg border border-white/[0.06] bg-[#0f1217] px-2.5 py-1.5">
          <div className="font-mono-tech text-[9px] uppercase text-zinc-500">ACCURACY</div>
          <span ref={accuracyElRef} className="font-mono-tech text-sm font-bold text-zinc-100">
            —
          </span>
        </div>
        <div className="rounded-lg border border-white/[0.06] bg-[#0f1217] px-2.5 py-1.5">
          <div className="font-mono-tech text-[9px] uppercase text-emerald-400/80">PERFECT</div>
          <span ref={perfectElRef} className="font-mono-tech text-sm font-bold text-emerald-300">
            0
          </span>
        </div>
        <div className="rounded-lg border border-white/[0.06] bg-[#0f1217] px-2.5 py-1.5">
          <div className="font-mono-tech text-[9px] uppercase text-sky-400/80">GOOD</div>
          <span ref={goodElRef} className="font-mono-tech text-sm font-bold text-sky-300">
            0
          </span>
        </div>
        <div className="rounded-lg border border-white/[0.06] bg-[#0f1217] px-2.5 py-1.5">
          <div className="font-mono-tech text-[9px] uppercase text-red-400/80">OFF / MISS</div>
          <span ref={missElRef} className="font-mono-tech text-sm font-bold text-red-300">
            0
          </span>
        </div>
        <div className="rounded-lg border border-white/[0.06] bg-[#0f1217] px-2.5 py-1.5">
          <div className="font-mono-tech text-[9px] uppercase text-amber-400/80">COMBO</div>
          <span ref={comboElRef} className="font-mono-tech text-sm font-bold text-amber-300">
            0
          </span>
        </div>
        <div className="rounded-lg border border-white/[0.06] bg-[#0f1217] px-2.5 py-1.5">
          <div className="font-mono-tech text-[9px] uppercase text-zinc-500">AVG OFFSET</div>
          <span ref={meanDeltaElRef} className="font-mono-tech text-sm font-bold text-zinc-200">
            0.0ms
          </span>
        </div>
      </div>
    </section>
  );
}
