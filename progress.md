# Development Progress

## 現在のステータス
- **現在のフェーズ**: Phase 0（設計・ドキュメント整備）完了 → Phase 1 着手待ち
- **最終更新日**: 2026-11-29

---

## マイルストーン・タスク一覧

### Phase 0: 設計・ドキュメント整備
- [x] 要件定義・技術選定のヒアリング完了
- [x] `blueprint.md` 作成
- [x] `progress.md` 作成
- [x] `GEMINI.md` 作成

### Phase 1: コア基盤＆パッド演奏（MVP）
- [ ] Vite + React + TypeScript + Tailwind CSS プロジェクト初期化
- [ ] Web MIDI API ラッパー＆MPD218接続管理＋PCキーボード代替入力
- [ ] 4×4 パッドUI＆マッピング管理（プリセット＋MIDIラーン＋重複配置対応）
- [ ] Web Audio ドラムエンジン（アコースティック風・エレクトロ風標準キット、WAV差し替え、ミュート）
- [ ] File System Access API ローカルフォルダ連携＆IndexedDBフォールバック基盤

### Phase 2: 基礎練習モード
- [ ] AudioContext 基準の Lookahead 高精度メトロノーム
- [ ] リアルタイムタイミングズレ（ms）＆ベロシティ可視化HUD
- [ ] タイミング精度チェックモード
- [ ] リズムパターン・ルーディメンツ反復モード
- [ ] ベロシティ（強弱）コントロール練習モード
- [ ] 指の独立性・運指ドリルモード

### Phase 3: 曲の練習モード
- [ ] `@tonejs/midi` による `.mid` パース＆トラック選択
- [ ] HTML5 Canvas 2D による横スクロール・タイムライン＋4×4パッド連動ハイライト
- [ ] バッキング音源（MP3/WAV）同期再生・ピッチ維持BPM変更・オフセット微調整
- [ ] A-B区間ループ＆パート別絞り込み機能
- [ ] ウェイトモード（正しいパッド入力まで一時停止）

### Phase 4: ライブラリ管理＆成長記録
- [ ] ローカルフォルダ（`songs/`, `kits/`, `presets.json`, `history.json`）読み書きUI
- [ ] 演奏スコア集計・履歴保存＆振り返りグラフ画面

---

## 対応履歴 (Changelog)

### 2026-11-29
- **設計確定**: MacBook Air M2 + MPD218 + Chromium系ブラウザ（Vivaldi / Chrome / Edge）向けのフィンガードラミング練習アプリの要件・アーキテクチャを確定。
- **データ管理方針確定**: File System Access API による Mac ローカルフォルダ直接管理（＋IndexedDB補助）を採用。
- **初期ドキュメント作成**: `blueprint.md`、`progress.md`、`GEMINI.md` を作成。
- **リポジトリ初期設定**: GitHub リポジトリ (`caffeine0coffee/finger_drumming_practice`) をクローンし、初期ドキュメントを `main` ブランチへ commit & push。
