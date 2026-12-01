# Development Progress

## 現在のステータス
- **現在のフェーズ**: Phase 4（ライブラリ管理＆成長記録）完了 — 全フェーズ (Phase 0〜4) 実装完了
- **最終更新日**: 2026-12-01

---

## マイルストーン・タスク一覧

### Phase 0: 設計・ドキュメント整備
- [x] 要件定義・技術選定のヒアリング完了
- [x] `blueprint.md` 作成
- [x] `progress.md` 作成
- [x] `GEMINI.md` 作成

### Phase 1: コア基盤＆パッド演奏（MVP）
- [x] Vite + React + TypeScript + Tailwind CSS プロジェクト初期化
- [x] Web MIDI API ラッパー＆MPD218接続管理＋PCキーボード代替入力
- [x] 4×4 パッドUI＆マッピング管理（プリセット＋MIDIラーン＋重複配置対応）
- [x] Web Audio ドラムエンジン（アコースティック風・エレクトロ風標準キット、WAV差し替え、ミュート）
- [x] File System Access API ローカルフォルダ連携＆IndexedDBフォールバック基盤

### Phase 2: 基礎練習モード
- [x] AudioContext 基準の Lookahead 高精度メトロノーム
- [x] リアルタイムタイミングズレ（ms）＆ベロシティ可視化HUD
- [x] タイミング精度チェックモード
- [x] リズムパターン・ルーディメンツ反復モード
- [x] ベロシティ（強弱）コントロール練習モード
- [x] 指の独立性・運指ドリルモード

### Phase 3: 曲の練習モード
- [x] `@tonejs/midi` による `.mid` パース＆トラック選択
- [x] HTML5 Canvas 2D による横スクロール・タイムライン＋4×4パッド連動ハイライト
- [x] バッキング音源（MP3/WAV）同期再生・ピッチ維持BPM変更・オフセット微調整
- [x] A-B区間ループ＆パート別絞り込み機能
- [x] ウェイトモード（正しいパッド入力まで一時停止）

### Phase 4: ライブラリ管理＆成長記録
- [x] ローカルフォルダ（`songs/`, `kits/`, `presets.json`, `history.json`）読み書きUI
- [x] 演奏スコア集計・履歴保存＆振り返りグラフ画面

---

## 対応履歴 (Changelog)

### 2026-12-01
- **Phase 4 実装完了（ライブラリ管理＆成長記録）**:
  - `indexedDb.ts` をスキーマ v2（`songs` / `kits` ストア追加）へ拡張し、`storageManager.ts` に `songs/<slug>/`（`chart.mid`・`backing.*`・`meta.json` および直下単体 `.mid` スキャン）、`kits/<kit-id>/`（名前付きカスタムキット保存・切替・削除）、`history.json` の読み書きCRUDを実装（File System Access API＋IndexedDBフォールバック両対応）。
  - `useLibraryStore.ts` を新設し、基礎練習（`usePracticeStore.ts`）および曲の練習（`useSongStore.ts`）の停止・完走時に5ヒット以上のセッションを自動で `history.json` に記録。さらに曲練習画面からライブラリへの保存・`meta.json` 設定更新・手動スコア記録に対応。
  - 「ライブラリ・記録」ビュー（`LibraryWorkspace.tsx`）をナビゲーションに追加し、達成率 (%)・平均タイミングズレ (ms, ±20ms帯付き) の Canvas 2D 推移グラフ＋走り/モタリ傾向分析＋履歴テーブル＋JSON出力（`HistoryAnalyticsView.tsx`）および曲・キット・プリセット管理UI（`LibraryManagerView.tsx`）を実装。

### 2026-11-30
- **Phase 3 実装完了（曲の練習モード）**:
  - `@tonejs/midi` を導入し、標準MIDIファイル（`.mid`）のテンポマップ・拍子記号・小節境界・GMドラムノートマッピング解析およびドラムトラック自動優先選択（＋手動トラック切替）を実装（`src/midi/songParser.ts`）。即座に動作確認できる内蔵デモ曲3曲（`src/constants/demoSongs.ts`）も同梱。
  - `AudioContext.currentTime` を唯一の基準クロックとする `SongEngine`（`src/audio/songEngine.ts`）を実装。Lookahead メトロノーム・カウントイン・お手本ガイド音、および `HTMLAudioElement` (`preservesPitch = true`) → `MediaElementAudioSourceNode` 経由のピッチ維持テンポ変更（50%〜150%）＆バッキング音源同期再生・頭出しオフセット調整に対応。
  - 60fps HTML5 Canvas 2D の横スクロール・タイムライン（`src/components/SongTimelineCanvas.tsx`）と DOM Ref 直結のゼロ再レンダリング・スコアHUD、インタラクティブシークバー、4×4 パッドグリッド連動事前ハイライトを実装。
  - A-B区間ループ、パート別絞り込み（Kick / Snare / Hi-Hat / Tom / Cymbal / Perc）、および同時打ち和音クラスター対応のウェイトモード（正しいパッドを叩くまで一時停止＆再開）を `SongControlPanel`（`src/components/SongControlPanel.tsx`）に統合。

### 2026-11-29
- **設計確定**: MacBook Air M2 + MPD218 + Chromium系ブラウザ（Vivaldi / Chrome / Edge）向けのフィンガードラミング練習アプリの要件・アーキテクチャを確定。
- **データ管理方針確定**: File System Access API による Mac ローカルフォルダ直接管理（＋IndexedDB補助）を採用。
- **初期ドキュメント作成**: `blueprint.md`、`progress.md`、`GEMINI.md` を作成。
- **リポジトリ初期設定**: GitHub リポジトリ (`caffeine0coffee/finger_drumming_practice`) をクローンし、初期ドキュメントを `main` ブランチへ commit & push。
- **Phase 1 実装完了（コア基盤＆パッド演奏 MVP）**:
  - Vite + React 19 + TypeScript + Tailwind CSS v4 + Zustand でプロジェクトを構築。
  - Web MIDI API ラッパー（MPD218自動優先選択・ホットプラグ・MIDIラーン対応）および PCキーボード 4×4 代替入力（`1-4 / Q-R / A-F / Z-V`、Shift/Alt による強弱入力）を実装。
  - 3層分離（物理パッド → 受信MIDIノート → 割り当て音色）の 4×4 パッドUI＆インスペクター、標準プリセット3種（MPD218 Default / Symmetrical / Melodics Style）、重複配置、名前付きカスタムプリセット保存を実装。
  - React再レンダリングを避けた Imperative Pub/Sub バス（`padHitBus`）＋ DOM Ref 発光＆HTML5 Canvas 2D リアルタイムベロシティモニターを実装。
  - Web Audio ドラムエンジン（Acoustic / Electro 2種の標準シンセキット、ハイハット・チョーク、ベロシティ連動フィルター、パッド単位のWAV/MP3差し替え、DAW併用ミュート）を実装。
  - File System Access API によるローカルフォルダ初期化・再接続・`presets.json` / `kits/custom/` 読み書きおよび IndexedDB フォールバック基盤を実装。`main` ブランチへ commit & push 完了。
- **Phase 2 実装完了（基礎練習モード）**:
  - `AudioContext.currentTime` を唯一の基準クロックとする Lookahead スケジューラ（25ms間隔・120ms先読み予約）による高精度メトロノーム・1小節カウントイン・お手本ガイド音予約再生を実装（`practiceEngine.ts`）。
  - `MIDIMessageEvent.timeStamp` / `performance.now()` と `AudioContext.getOutputTimestamp()` を突合し、ユーザー調整可能なオフセット（-100ms〜+100ms）を反映した ms ズレ判定（Perfect ≤ ±20ms / Good ≤ ±45ms / Early / Late）とベロシティ帯判定を実装。
  - 60fps HTML5 Canvas 2D の `PracticeHudCanvas`（16ステップタイムライン＆プレイヘッド、Early/Late ms 散布図、ベロシティ帯プロット、DOM Ref直結ライブ統計）と、`PadGrid` 上の事前ターゲットガイド枠・運指ヒント（R/L/LT）表示を実装。
  - 4カテゴリー・10種類の基礎練習ドリル（タイミング精度／リズム＆ルーディメンツ／ベロシティ強弱制御／指の独立性＆運指）と、フリー演奏／基礎練習のモード切替UIを実装。`tsc -b && vite build` の成功を確認。
- **Cloudflare Workers (Static Assets) デプロイ設定整備**:
  - `.node-version`（Node.js 22 固定）、`wrangler.jsonc`（`assets.directory: "./dist"`・`not_found_handling: "single-page-application"`）、`public/_headers`（`Permissions-Policy: midi=(self)`・セキュリティヘッダー・`/assets/*` 長期キャッシュ）、`public/favicon.svg` を整備し、新しい「Create Application (Workers)」フローに対応。
