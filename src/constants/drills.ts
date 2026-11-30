import type { DrillCategory, PracticeDrill } from '../types/practice';

export const DRILL_CATEGORIES: { id: DrillCategory; label: string; shortLabel: string; description: string }[] = [
  {
    id: 'timing',
    label: 'タイミング精度',
    shortLabel: 'Timing',
    description: 'メトロノームに合わせて叩き、早すぎ／遅すぎを ms 単位で計測します',
  },
  {
    id: 'rudiments',
    label: 'リズム＆ルーディメンツ',
    shortLabel: 'Rudiments',
    description: '8ビート・16ビート・パラディドル等の定番パターンを反復練習します',
  },
  {
    id: 'velocity',
    label: 'ベロシティ強弱制御',
    shortLabel: 'Velocity',
    description: 'アクセントとゴーストノートの打ち分け・目標ベロシティ帯の安定度を鍛えます',
  },
  {
    id: 'independence',
    label: '指の独立性＆運指',
    shortLabel: 'Independence',
    description: '左右分離や4×4パッド上の移動・交互打ちで指のコントロールを磨きます',
  },
];

export const PRACTICE_DRILLS: PracticeDrill[] = [
  // =========================================================================
  // 1. TIMING ACCURACY CHECK
  // =========================================================================
  {
    id: 'timing-quarter',
    category: 'timing',
    name: '4分音符 クリック合わせ',
    description: 'メトロノームの各拍（1, 2, 3, 4）に任意のパッドを正確に合わせる基礎チェック',
    defaultBpm: 90,
    totalSteps: 16,
    subdivision: 4,
    anyPadAllowed: true,
    notes: [
      { step: 0, accent: true },
      { step: 4 },
      { step: 8 },
      { step: 12 },
    ],
  },
  {
    id: 'timing-eighth',
    category: 'timing',
    name: '8分音符 ウラ拍キープ',
    description: 'オモテとウラの8分音符を均等な間隔で叩くタイミング精度チェック',
    defaultBpm: 95,
    totalSteps: 16,
    subdivision: 8,
    anyPadAllowed: true,
    notes: [0, 2, 4, 6, 8, 10, 12, 14].map((step) => ({
      step,
      accent: step % 4 === 0,
    })),
  },
  {
    id: 'timing-sixteenth',
    category: 'timing',
    name: '16分音符 均等連打',
    description: '1拍4打の16分グリッドに対するヨレ・ツッコミ・モタリを可視化',
    defaultBpm: 80,
    totalSteps: 16,
    subdivision: 16,
    anyPadAllowed: true,
    notes: Array.from({ length: 16 }, (_, step) => ({
      step,
      accent: step % 4 === 0,
    })),
  },

  // =========================================================================
  // 2. RHYTHM PATTERNS & RUDIMENTS
  // =========================================================================
  {
    id: 'rudiment-8beat',
    category: 'rudiments',
    name: '基本 8ビート (Kick / Snare / CHH)',
    description: '8分ハイハット＋1・3拍Kick、2・4拍Snareの王道ロック/ポップスビート',
    defaultBpm: 96,
    totalSteps: 16,
    notes: [
      // Closed HH on every 8th
      ...[0, 2, 4, 6, 8, 10, 12, 14].map((step) => ({
        step,
        soundId: 'hihat_closed' as const,
        handHint: 'R',
      })),
      // Kick on 1 and 3 (plus "3-and" syncopation on step 10)
      { step: 0, soundId: 'kick', handHint: 'LT', accent: true },
      { step: 8, soundId: 'kick', handHint: 'LT' },
      { step: 10, soundId: 'kick', handHint: 'LT' },
      // Snare on 2 and 4
      { step: 4, soundId: 'snare', handHint: 'L', accent: true },
      { step: 12, soundId: 'snare', handHint: 'L', accent: true },
    ],
  },
  {
    id: 'rudiment-16beat',
    category: 'rudiments',
    name: 'ファンク 16ビート (シンコペーション)',
    description: '16分ハイハットに裏拍Kickを絡めたグルーヴ練習パターン',
    defaultBpm: 84,
    totalSteps: 16,
    notes: [
      ...Array.from({ length: 16 }, (_, step) => ({
        step,
        soundId: 'hihat_closed' as const,
        handHint: step % 2 === 0 ? 'R' : 'L',
      })),
      { step: 0, soundId: 'kick', handHint: 'LT', accent: true },
      { step: 6, soundId: 'kick', handHint: 'LT' },
      { step: 10, soundId: 'kick', handHint: 'LT' },
      { step: 4, soundId: 'snare', handHint: 'L', accent: true },
      { step: 12, soundId: 'snare', handHint: 'L', accent: true },
    ],
  },
  {
    id: 'rudiment-paradiddle',
    category: 'rudiments',
    name: 'パラディドル (R L R R / L R L L)',
    description: 'スネアとタム/ハットを使ったシングル・パラディドルの左右交互反復',
    defaultBpm: 82,
    totalSteps: 16,
    notes: [
      // R L R R (steps 0..3)
      { step: 0, soundId: 'snare', handHint: 'R', accent: true },
      { step: 1, soundId: 'hihat_closed', handHint: 'L' },
      { step: 2, soundId: 'snare', handHint: 'R' },
      { step: 3, soundId: 'snare', handHint: 'R' },
      // L R L L (steps 4..7)
      { step: 4, soundId: 'hihat_closed', handHint: 'L', accent: true },
      { step: 5, soundId: 'snare', handHint: 'R' },
      { step: 6, soundId: 'hihat_closed', handHint: 'L' },
      { step: 7, soundId: 'hihat_closed', handHint: 'L' },
      // R L R R (steps 8..11)
      { step: 8, soundId: 'snare', handHint: 'R', accent: true },
      { step: 9, soundId: 'hihat_closed', handHint: 'L' },
      { step: 10, soundId: 'snare', handHint: 'R' },
      { step: 11, soundId: 'snare', handHint: 'R' },
      // L R L L (steps 12..15)
      { step: 12, soundId: 'hihat_closed', handHint: 'L', accent: true },
      { step: 13, soundId: 'snare', handHint: 'R' },
      { step: 14, soundId: 'hihat_closed', handHint: 'L' },
      { step: 15, soundId: 'hihat_closed', handHint: 'L' },
    ],
  },

  // =========================================================================
  // 3. VELOCITY (DYNAMICS) CONTROL
  // =========================================================================
  {
    id: 'velocity-accent-ghost',
    category: 'velocity',
    name: 'アクセント & ゴーストノート打ち分け',
    description: '2・4拍を強く（VEL 100〜127）、間の16分を弱く（VEL 25〜60）叩き分けるダイナミクス練習',
    defaultBpm: 84,
    totalSteps: 16,
    notes: [
      { step: 0, soundId: 'snare', targetVelMin: 25, targetVelMax: 60 },
      { step: 2, soundId: 'snare', targetVelMin: 25, targetVelMax: 60 },
      { step: 4, soundId: 'snare', targetVelMin: 100, targetVelMax: 127, accent: true },
      { step: 6, soundId: 'snare', targetVelMin: 25, targetVelMax: 60 },
      { step: 8, soundId: 'snare', targetVelMin: 25, targetVelMax: 60 },
      { step: 10, soundId: 'snare', targetVelMin: 25, targetVelMax: 60 },
      { step: 12, soundId: 'snare', targetVelMin: 100, targetVelMax: 127, accent: true },
      { step: 14, soundId: 'snare', targetVelMin: 25, targetVelMax: 60 },
    ],
  },
  {
    id: 'velocity-steady-band',
    category: 'velocity',
    name: '一定ベロシティ安定度 (VEL 75〜105)',
    description: 'すべての8分音符を均一な強さ（75〜105）で叩き続けるコントロール練習',
    defaultBpm: 92,
    totalSteps: 16,
    anyPadAllowed: true,
    notes: [0, 2, 4, 6, 8, 10, 12, 14].map((step) => ({
      step,
      targetVelMin: 75,
      targetVelMax: 105,
    })),
  },

  // =========================================================================
  // 4. FINGER INDEPENDENCE & PAD NAVIGATION
  // =========================================================================
  {
    id: 'indep-bottom-walk',
    category: 'independence',
    name: '下段〜中段 4×4 運指ウォーク (P1→P8)',
    description: '物理パッド P1→P2→P3→P4→P5→P6→P7→P8 を8分音符で正確に移動する指運びドリル',
    defaultBpm: 88,
    totalSteps: 16,
    notes: [
      { step: 0, padIndex: 0, handHint: 'L', accent: true },
      { step: 2, padIndex: 1, handHint: 'L' },
      { step: 4, padIndex: 2, handHint: 'R' },
      { step: 6, padIndex: 3, handHint: 'R' },
      { step: 8, padIndex: 4, handHint: 'L', accent: true },
      { step: 10, padIndex: 5, handHint: 'L' },
      { step: 12, padIndex: 6, handHint: 'R' },
      { step: 14, padIndex: 7, handHint: 'R' },
    ],
  },
  {
    id: 'indep-thumb-index',
    category: 'independence',
    name: '左右分離: 親指Kick + 人差し指HH/Snare',
    description: '8分ハイハットをキープしながら親指Kickを裏拍で独立して打ち込む分離トレーニング',
    defaultBpm: 86,
    totalSteps: 16,
    notes: [
      ...[0, 2, 4, 6, 8, 10, 12, 14].map((step) => ({
        step,
        soundId: 'hihat_closed' as const,
        handHint: 'R',
      })),
      { step: 0, soundId: 'kick', handHint: 'LT', accent: true },
      { step: 3, soundId: 'kick', handHint: 'LT' },
      { step: 4, soundId: 'snare', handHint: 'L', accent: true },
      { step: 9, soundId: 'kick', handHint: 'LT' },
      { step: 12, soundId: 'snare', handHint: 'L', accent: true },
      { step: 14, soundId: 'kick', handHint: 'LT' },
    ],
  },
];

export function getDrillById(id: string): PracticeDrill {
  return PRACTICE_DRILLS.find((d) => d.id === id) ?? PRACTICE_DRILLS[0];
}
