import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { HeaderBar } from './components/HeaderBar';
import { KitControls } from './components/KitControls';
import { LibraryWorkspace } from './components/LibraryWorkspace';
import { PadGrid } from './components/PadGrid';
import { PadInspector } from './components/PadInspector';
import { PracticeHudCanvas } from './components/PracticeHudCanvas';
import { PracticePanel } from './components/PracticePanel';
import { PresetBar } from './components/PresetBar';
import { SongControlPanel } from './components/SongControlPanel';
import { SongTimelineCanvas } from './components/SongTimelineCanvas';
import { StorageModal } from './components/StorageModal';
import { VelocityMeterCanvas } from './components/VelocityMeterCanvas';
import { usePerformanceInput } from './hooks/usePerformanceInput';
import { useAppStore } from './store/useAppStore';
import { usePracticeStore } from './store/usePracticeStore';

export function App() {
  const initializeApp = useAppStore((s) => s.initializeApp);
  const midiError = useAppStore((s) => s.midiError);
  const storageNotice = useAppStore((s) => s.storageNotice);
  const clearStorageNotice = useAppStore((s) => s.clearStorageNotice);

  const viewMode = usePracticeStore((s) => s.viewMode);

  const [storageModalOpen, setStorageModalOpen] = useState(false);

  const { triggerPad } = usePerformanceInput();

  useEffect(() => {
    void initializeApp();
  }, [initializeApp]);

  useEffect(() => {
    if (!storageNotice) return;
    const timer = window.setTimeout(() => clearStorageNotice(), 4500);
    return () => window.clearTimeout(timer);
  }, [storageNotice, clearStorageNotice]);

  return (
    <div className="flex min-h-screen flex-col bg-[#0e1013] text-[#e6e8ec]">
      <HeaderBar onOpenStorageModal={() => setStorageModalOpen(true)} />

      {/* Main Studio Workspace */}
      <main className="mx-auto flex w-full max-w-[1400px] flex-1 flex-col gap-4 px-4 py-4 sm:px-6 sm:py-6">
        {/* Status Notices */}
        {midiError && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
            {midiError}（PCキーボード 1-4 / Q-R / A-F / Z-V およびマウス・タップで演奏できます）
          </div>
        )}

        {storageNotice && (
          <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
            <span>{storageNotice}</span>
            <button
              type="button"
              onClick={clearStorageNotice}
              className="rounded p-0.5 text-emerald-300/70 hover:text-emerald-200"
              aria-label="通知を閉じる"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {viewMode === 'library' ? (
          <LibraryWorkspace onOpenStorageModal={() => setStorageModalOpen(true)} />
        ) : (
          /* 2-Column Studio Grid */
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-5">
            {/* Left / Main Stage */}
            <div className="flex flex-col gap-4 lg:col-span-7 xl:col-span-8">
              {viewMode === 'song' ? (
                <>
                  <SongTimelineCanvas />
                  <div className="mx-auto w-full max-w-[580px] lg:max-w-[600px]">
                    <PadGrid onTriggerPad={triggerPad} />
                  </div>
                  <PresetBar />
                </>
              ) : viewMode === 'practice' ? (
                <>
                  <PracticeHudCanvas />
                  <div className="mx-auto w-full max-w-[580px] lg:max-w-[600px]">
                    <PadGrid onTriggerPad={triggerPad} />
                  </div>
                  <PresetBar />
                </>
              ) : (
                <>
                  <PresetBar />
                  <VelocityMeterCanvas />
                  <div className="mx-auto w-full max-w-[600px] lg:max-w-[620px]">
                    <PadGrid onTriggerPad={triggerPad} />
                  </div>
                </>
              )}
            </div>

            {/* Right Side Rack */}
            <aside className="flex flex-col gap-4 lg:col-span-5 xl:col-span-4">
              {viewMode === 'song' ? (
                <>
                  <SongControlPanel />
                  <KitControls />
                </>
              ) : viewMode === 'practice' ? (
                <>
                  <PracticePanel />
                  <KitControls />
                </>
              ) : (
                <>
                  <PadInspector onTriggerPad={triggerPad} />
                  <KitControls />
                </>
              )}
            </aside>
          </div>
        )}
      </main>

      <StorageModal open={storageModalOpen} onClose={() => setStorageModalOpen(false)} />
    </div>
  );
}

export default App;
