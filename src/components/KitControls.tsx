import { Sliders, Volume2, VolumeX } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { KitId } from '../types/drum';

const KIT_OPTIONS: { id: KitId; label: string; desc: string }[] = [
  { id: 'acoustic', label: 'Acoustic Kit', desc: '自然なアコースティック系ドラム' },
  { id: 'electro', label: 'Electro 808/909', desc: 'タイトなエレクトロ・ビートメイク系' },
];

export function KitControls() {
  const kit = useAppStore((s) => s.kit);
  const volume = useAppStore((s) => s.volume);
  const dawMute = useAppStore((s) => s.dawMute);
  const setKit = useAppStore((s) => s.setKit);
  const setVolume = useAppStore((s) => s.setVolume);
  const toggleDawMute = useAppStore((s) => s.toggleDawMute);

  return (
    <section className="studio-panel rounded-2xl p-4 sm:p-5">
      <div className="mb-3.5 flex items-center gap-2 border-b border-white/[0.06] pb-3">
        <Sliders className="h-4 w-4 text-amber-400" />
        <h2 className="text-sm font-semibold text-zinc-100">サウンドエンジン</h2>
      </div>

      {/* Kit Switcher */}
      <div className="mb-4">
        <div className="mb-1.5 text-xs font-medium text-zinc-400">内蔵ドラムキット</div>
        <div className="grid grid-cols-2 gap-2">
          {KIT_OPTIONS.map((opt) => {
            const active = kit === opt.id;
            return (
              <button
                key={opt.id}
                id={`kit-btn-${opt.id}`}
                type="button"
                onClick={() => setKit(opt.id)}
                className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'border-amber-500/50 bg-amber-500/12 text-zinc-100'
                    : 'border-white/[0.07] bg-[#0f1217] text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                }`}
              >
                <div className="text-xs font-semibold">{opt.label}</div>
                <div className="mt-0.5 text-[10px] text-zinc-500">{opt.desc}</div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Master Volume */}
      <div className="mb-4">
        <div className="mb-1.5 flex items-center justify-between">
          <label htmlFor="master-volume-slider" className="text-xs font-medium text-zinc-400">
            マスター音量
          </label>
          <span className="font-mono-tech text-xs text-zinc-300">
            {dawMute ? 'MUTE' : `${Math.round(volume * 100)}%`}
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleDawMute}
            className="text-zinc-400 transition-colors hover:text-zinc-100"
            aria-label="ミュート切替"
          >
            {dawMute ? <VolumeX className="h-4 w-4 text-amber-400" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <input
            id="master-volume-slider"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            disabled={dawMute}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="studio-slider flex-1 disabled:opacity-40"
          />
        </div>
      </div>

      {/* DAW Mode Info */}
      <div className="rounded-xl border border-white/[0.06] bg-[#0f1217]/80 p-3 text-[11px] leading-relaxed text-zinc-400">
        <div className="mb-1 font-medium text-zinc-300">DAW併用モード (macOS CoreMIDI)</div>
        Logic Pro / Ableton Live 等の音源を鳴らしながら練習する場合は、右上の
        <span className="mx-1 font-semibold text-amber-300">DAW併用ミュート</span>
        をONにしてください。パッド発光とMIDI受信のみ動作します。
      </div>
    </section>
  );
}
