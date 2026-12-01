import {
  FolderCheck,
  FolderOpen,
  FolderSync,
  HardDrive,
  MidiIcon,
  Volume2,
  VolumeX,
} from './Icons';
import { useAppStore } from '../store/useAppStore';
import { usePracticeStore } from '../store/usePracticeStore';

interface HeaderBarProps {
  onOpenStorageModal: () => void;
}

export function HeaderBar({ onOpenStorageModal }: HeaderBarProps) {
  const midiSupported = useAppStore((s) => s.midiSupported);
  const midiDevices = useAppStore((s) => s.midiDevices);
  const activeMidiDeviceId = useAppStore((s) => s.activeMidiDeviceId);
  const selectMidiDevice = useAppStore((s) => s.selectMidiDevice);

  const dawMute = useAppStore((s) => s.dawMute);
  const toggleDawMute = useAppStore((s) => s.toggleDawMute);

  const storageMode = useAppStore((s) => s.storageMode);
  const storageFolderName = useAppStore((s) => s.storageFolderName);
  const reconnectLocalFolder = useAppStore((s) => s.reconnectLocalFolder);

  const viewMode = usePracticeStore((s) => s.viewMode);
  const setViewMode = usePracticeStore((s) => s.setViewMode);

  const isMidiConnected = midiDevices.length > 0 && activeMidiDeviceId !== null;

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#111419]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Brand + Mode Switcher */}
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="grid h-8 w-8 grid-cols-2 gap-0.5 rounded-md border border-white/10 bg-[#1a1f28] p-1">
              <span className="rounded-[2px] bg-amber-500/80" />
              <span className="rounded-[2px] bg-white/20" />
              <span className="rounded-[2px] bg-white/20" />
              <span className="rounded-[2px] bg-red-500/85" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-wide text-zinc-100">
                FINGER DRUM STUDIO
              </h1>
              <p className="font-mono-tech text-[10px] tracking-wider text-zinc-500">
                MPD218 PRACTICE WORKBENCH
              </p>
            </div>
          </div>

          {/* Mode Tabs */}
          <nav
            aria-label="Practice Mode Navigation"
            className="flex items-center rounded-lg border border-white/[0.08] bg-[#171b22] p-0.5"
          >
            <button
              id="nav-mode-freeplay"
              type="button"
              onClick={() => setViewMode('freeplay')}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                viewMode === 'freeplay'
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              フリー演奏
            </button>
            <button
              id="nav-mode-practice"
              type="button"
              onClick={() => setViewMode('practice')}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                viewMode === 'practice'
                  ? 'bg-amber-500 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              基礎練習
            </button>
            <button
              id="nav-mode-song"
              type="button"
              onClick={() => setViewMode('song')}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                viewMode === 'song'
                  ? 'bg-sky-500 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              曲の練習
            </button>
            <button
              id="nav-mode-library"
              type="button"
              onClick={() => setViewMode('library')}
              className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                viewMode === 'library'
                  ? 'bg-emerald-500 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              ライブラリ・記録
            </button>
          </nav>
        </div>

        {/* Right Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* MIDI Device Selector */}
          <div className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-[#171b22] px-2.5 py-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                isMidiConnected
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]'
                  : 'bg-zinc-600'
              }`}
              title={isMidiConnected ? 'MIDI Connected' : 'No MIDI Device'}
            />
            <MidiIcon className="h-3.5 w-3.5 text-zinc-400" />
            {midiSupported ? (
              <select
                id="midi-device-select"
                aria-label="MIDI Input Device"
                value={activeMidiDeviceId ?? ''}
                onChange={(e) => selectMidiDevice(e.target.value || null)}
                className="max-w-[200px] cursor-pointer bg-transparent text-xs font-medium text-zinc-200 outline-none"
              >
                {midiDevices.length === 0 ? (
                  <option value="" className="bg-[#171b22] text-zinc-400">
                    MIDI未接続（キーボード可）
                  </option>
                ) : (
                  <>
                    <option value="__all__" className="bg-[#171b22] text-zinc-200">
                      All MIDI Inputs ({midiDevices.length})
                    </option>
                    {midiDevices.map((dev) => (
                      <option key={dev.id} value={dev.id} className="bg-[#171b22] text-zinc-200">
                        {dev.name}
                      </option>
                    ))}
                  </>
                )}
              </select>
            ) : (
              <span className="text-xs text-amber-400">Web MIDI 非対応</span>
            )}
          </div>

          {/* DAW Co-existence Mute Toggle */}
          <button
            id="daw-mute-toggle"
            type="button"
            onClick={toggleDawMute}
            title="Logic / Ableton 等と併用する場合は内蔵音源をミュートできます"
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
              dawMute
                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                : 'border-white/[0.08] bg-[#171b22] text-zinc-300 hover:border-white/20 hover:text-zinc-100'
            }`}
          >
            {dawMute ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            <span>{dawMute ? 'DAW併用ミュート中' : '内蔵音源 ON'}</span>
          </button>

          {/* Local Folder Storage Button */}
          {storageMode === 'fs-reconnectable' ? (
            <button
              id="storage-reconnect-btn"
              type="button"
              onClick={() => void reconnectLocalFolder()}
              className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-medium text-amber-200 transition-colors hover:bg-amber-500/25"
            >
              <FolderSync className="h-3.5 w-3.5" />
              <span>再接続: {storageFolderName}</span>
            </button>
          ) : (
            <button
              id="storage-status-btn"
              type="button"
              onClick={onOpenStorageModal}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                storageMode === 'fs-connected'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                  : 'border-white/[0.08] bg-[#171b22] text-zinc-300 hover:border-white/20 hover:text-zinc-100'
              }`}
            >
              {storageMode === 'fs-connected' ? (
                <>
                  <FolderCheck className="h-3.5 w-3.5" />
                  <span className="max-w-[140px] truncate">{storageFolderName}</span>
                </>
              ) : (
                <>
                  <HardDrive className="h-3.5 w-3.5 text-zinc-400" />
                  <span>ローカルフォルダ連携</span>
                  <FolderOpen className="h-3 w-3 text-zinc-500" />
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
