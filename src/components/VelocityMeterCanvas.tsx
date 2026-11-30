import { useEffect, useRef } from 'react';
import { DRUM_SOUNDS, midiNoteToName } from '../constants/drumSounds';
import { padHitBus } from '../events/padHitBus';
import type { PadHitEvent } from '../types/drum';

const MAX_HISTORY = 32;

/**
 * 60fps Canvas 2D real-time velocity & hit monitor strip.
 * Reads directly from `padHitBus` without triggering React state updates.
 */
export function VelocityMeterCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastHitTextRef = useRef<HTMLDivElement | null>(null);
  const lastVelRef = useRef<HTMLDivElement | null>(null);
  const historyRef = useRef<PadHitEvent[]>([]);

  useEffect(() => {
    const unsub = padHitBus.subscribe((event) => {
      const list = historyRef.current;
      list.push(event);
      if (list.length > MAX_HISTORY) {
        list.shift();
      }

      const sound = DRUM_SOUNDS[event.soundId];
      if (lastHitTextRef.current) {
        lastHitTextRef.current.textContent = `PAD ${event.padIndex + 1} · ${sound.shortName} · MIDI ${event.midiNote} (${midiNoteToName(event.midiNote)}) · ${event.source.toUpperCase()}`;
      }
      if (lastVelRef.current) {
        lastVelRef.current.textContent = `VEL ${String(event.velocity).padStart(3, '0')}`;
        lastVelRef.current.style.color = sound.color;
      }
    });

    let rafId = 0;

    const render = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = window.devicePixelRatio || 1;
        const width = canvas.clientWidth;
        const height = canvas.clientHeight;
        if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
          canvas.width = Math.floor(width * dpr);
          canvas.height = Math.floor(height * dpr);
        }

        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.save();
          ctx.scale(dpr, dpr);

          // Background
          ctx.fillStyle = '#0f1217';
          ctx.fillRect(0, 0, width, height);

          // Reference velocity guide lines (Ghost 40 / Normal 90 / Accent 120)
          const guides = [
            { vel: 120, label: '120' },
            { vel: 80, label: '80' },
            { vel: 40, label: '40' },
          ];
          ctx.font = '10px "JetBrains Mono", monospace';
          ctx.textBaseline = 'middle';
          for (const g of guides) {
            const y = height - (g.vel / 127) * (height - 12) - 6;
            ctx.strokeStyle = 'rgba(255,255,255,0.06)';
            ctx.beginPath();
            ctx.moveTo(28, y);
            ctx.lineTo(width - 8, y);
            ctx.stroke();

            ctx.fillStyle = 'rgba(161,161,170,0.45)';
            ctx.fillText(g.label, 4, y);
          }

          // Draw velocity bars
          const history = historyRef.current;
          const plotX = 34;
          const plotW = Math.max(1, width - plotX - 10);
          const slotW = plotW / MAX_HISTORY;
          const barW = Math.max(3, slotW - 4);
          const now = performance.now();

          for (let i = 0; i < history.length; i++) {
            const hit = history[i];
            const sound = DRUM_SOUNDS[hit.soundId];
            const x = plotX + (MAX_HISTORY - history.length + i) * slotW;
            const barH = Math.max(3, (hit.velocity / 127) * (height - 12));
            const y = height - barH - 6;

            const ageMs = now - hit.timestamp;
            const alpha = ageMs < 200 ? 1 : Math.max(0.35, 1 - (ageMs - 200) / 8000);

            ctx.globalAlpha = alpha;
            ctx.fillStyle = sound?.color ?? '#f59e0b';
            ctx.beginPath();
            ctx.roundRect(x, y, barW, barH, [3, 3, 1, 1]);
            ctx.fill();
          }

          ctx.globalAlpha = 1;
          ctx.restore();
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      unsub();
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div className="studio-panel rounded-2xl p-3.5 sm:p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div
          ref={lastHitTextRef}
          className="font-mono-tech text-xs text-zinc-400"
        >
          READY — パッドまたはキーボード (1-4 / Q-R / A-F / Z-V) を叩いて演奏
        </div>
        <div
          ref={lastVelRef}
          className="font-mono-tech text-xs font-semibold text-zinc-500"
        >
          VEL ---
        </div>
      </div>
      <canvas
        ref={canvasRef}
        className="h-[68px] w-full rounded-lg border border-white/[0.06]"
      />
    </div>
  );
}
