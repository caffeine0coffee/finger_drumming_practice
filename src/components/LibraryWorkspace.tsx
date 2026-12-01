import { useEffect, useState } from 'react';
import { BarChart3, FolderOpen, HardDrive, RefreshCw, X } from 'lucide-react';
import { HistoryAnalyticsView } from './HistoryAnalyticsView';
import { LibraryManagerView } from './LibraryManagerView';
import { useAppStore } from '../store/useAppStore';
import { useLibraryStore } from '../store/useLibraryStore';

interface LibraryWorkspaceProps {
  onOpenStorageModal: () => void;
}

export function LibraryWorkspace({ onOpenStorageModal }: LibraryWorkspaceProps) {
  const [subTab, setSubTab] = useState<'history' | 'library'>('history');

  const storageMode = useAppStore((s) => s.storageMode);
  const storageFolderName = useAppStore((s) => s.storageFolderName);

  const isLoading = useLibraryStore((s) => s.isLoading);
  const notice = useLibraryStore((s) => s.notice);
  const refreshAll = useLibraryStore((s) => s.refreshAll);
  const clearNotice = useLibraryStore((s) => s.clearNotice);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    if (!notice) return;
    const t = window.setTimeout(() => clearNotice(), 4000);
    return () => window.clearTimeout(t);
  }, [notice, clearNotice]);

  return (
    <div className="space-y-4">
      {/* Workspace Header & Sub-Tabs */}
      <div className="studio-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 sm:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center rounded-lg border border-white/[0.08] bg-[#0f1217] p-0.5">
            <button
              id="library-subtab-history"
              type="button"
              onClick={() => setSubTab('history')}
              className={`flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'history'
                  ? 'bg-emerald-500 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>成長記録・傾向分析</span>
            </button>
            <button
              id="library-subtab-files"
              type="button"
              onClick={() => setSubTab('library')}
              className={`flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                subTab === 'library'
                  ? 'bg-sky-500 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>曲・キットライブラリ</span>
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenStorageModal}
            className="flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#0f1217] px-3 py-1.5 text-xs text-zinc-300 hover:border-white/20"
          >
            <HardDrive className="h-3.5 w-3.5 text-zinc-400" />
            <span>
              {storageMode === 'fs-connected'
                ? `ローカル接続中: ${storageFolderName}`
                : 'IndexedDB 保存モード（フォルダ連携可）'}
            </span>
          </button>

          <button
            id="library-refresh-btn"
            type="button"
            onClick={() => void refreshAll()}
            disabled={isLoading}
            title="ローカルフォルダを再スキャン"
            className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#171b22] px-3 py-1.5 text-xs font-medium text-zinc-200 transition-colors hover:border-white/20 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>再読込</span>
          </button>
        </div>
      </div>

      {/* Notice Banner */}
      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          <span>{notice}</span>
          <button
            type="button"
            onClick={clearNotice}
            className="rounded p-0.5 text-emerald-300/70 hover:text-emerald-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Active Sub-View */}
      {subTab === 'history' ? <HistoryAnalyticsView /> : <LibraryManagerView />}
    </div>
  );
}
