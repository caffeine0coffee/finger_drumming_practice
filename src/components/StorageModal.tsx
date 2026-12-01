import { FolderCheck, FolderOpen, FolderSync, HardDrive, Unplug, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

interface StorageModalProps {
  open: boolean;
  onClose: () => void;
}

export function StorageModal({ open, onClose }: StorageModalProps) {
  const storageSupported = useAppStore((s) => s.storageSupported);
  const storageMode = useAppStore((s) => s.storageMode);
  const storageFolderName = useAppStore((s) => s.storageFolderName);
  const pickLocalFolder = useAppStore((s) => s.pickLocalFolder);
  const reconnectLocalFolder = useAppStore((s) => s.reconnectLocalFolder);
  const disconnectLocalFolder = useAppStore((s) => s.disconnectLocalFolder);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="storage-modal-title"
    >
      <div className="studio-panel w-full max-w-lg rounded-2xl p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between border-b border-white/[0.08] pb-3">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-amber-400" />
            <h2 id="storage-modal-title" className="text-sm font-semibold text-zinc-100">
              ローカルフォルダ連携 (File System Access API)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
            aria-label="閉じる"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Status Card */}
        <div className="mb-4 rounded-xl border border-white/[0.08] bg-[#0f1217] p-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold">
            {storageMode === 'fs-connected' ? (
              <>
                <FolderCheck className="h-4 w-4 text-emerald-400" />
                <span className="text-emerald-300">
                  接続中: {storageFolderName}
                </span>
              </>
            ) : storageMode === 'fs-reconnectable' ? (
              <>
                <FolderSync className="h-4 w-4 text-amber-400" />
                <span className="text-amber-300">
                  再接続待ち: {storageFolderName}
                </span>
              </>
            ) : (
              <>
                <HardDrive className="h-4 w-4 text-zinc-400" />
                <span className="text-zinc-200">
                  ブラウザ保存モード (IndexedDB フォールバック)
                </span>
              </>
            )}
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
            {storageMode === 'fs-connected'
              ? 'カスタムプリセットと差し替え音源は選択した Mac ローカルフォルダに直接保存されます。'
              : 'ローカルフォルダ未接続でも、ブラウザ内の IndexedDB にプリセットやカスタム音源を自動保存して利用できます。'}
          </p>
        </div>

        {/* Expected Directory Layout */}
        <div className="mb-5 rounded-xl border border-white/[0.06] bg-[#0c0e12] p-3.5 font-mono-tech text-[11px] leading-relaxed text-zinc-400">
          <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
            管理フォルダ構成 (自動初期化)
          </div>
          <pre className="overflow-x-auto text-zinc-300">{`<選択フォルダ>/
├── songs/         # 曲の .mid / バッキング音源 / meta.json
├── kits/          # カスタムワンショット WAV / MP3 + kit.json
├── presets.json   # MPD218 パッド配列プリセット
└── history.json   # 練習スコア・タイミング傾向履歴`}</pre>
        </div>

        {/* Actions */}
        {!storageSupported ? (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            このブラウザは File System Access API に非対応のため、IndexedDB フォールバックモードで動作しています。Mac のローカルフォルダと直接連携するには Vivaldi / Chrome / Edge をご利用ください。
          </p>
        ) : (
          <div className="flex flex-wrap items-center justify-end gap-2">
            {storageMode === 'fs-reconnectable' && (
              <button
                type="button"
                onClick={() => void reconnectLocalFolder()}
                className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-amber-400"
              >
                <FolderSync className="h-3.5 w-3.5" />
                <span>前回のフォルダに再接続</span>
              </button>
            )}

            {storageMode === 'fs-connected' && (
              <button
                type="button"
                onClick={() => void disconnectLocalFolder()}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 px-3.5 py-2 text-xs font-medium text-zinc-300 transition-colors hover:border-red-500/40 hover:text-red-300"
              >
                <Unplug className="h-3.5 w-3.5" />
                <span>連携解除</span>
              </button>
            )}

            <button
              id="pick-local-folder-btn"
              type="button"
              onClick={() => void pickLocalFolder()}
              className="flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition-colors hover:bg-white"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>{storageMode === 'fs-connected' ? '別のフォルダを選択' : 'ローカルフォルダを選択'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
