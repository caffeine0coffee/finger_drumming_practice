import type { PadMapping, PadPreset } from '../types/drum';

/**
 * Physical pad layout on Akai MPD218 (4x4):
 * Visual top-to-bottom rows:
 *   Row 3 (Top):    Pad 13 (12), Pad 14 (13), Pad 15 (14), Pad 16 (15)
 *   Row 2:          Pad  9 ( 8), Pad 10 ( 9), Pad 11 (10), Pad 12 (11)
 *   Row 1:          Pad  5 ( 4), Pad  6 ( 5), Pad  7 ( 6), Pad  8 ( 7)
 *   Row 0 (Bottom): Pad  1 ( 0), Pad  2 ( 1), Pad  3 ( 2), Pad  4 ( 3)
 */
export const VISUAL_PAD_ROWS: number[][] = [
  [12, 13, 14, 15],
  [8, 9, 10, 11],
  [4, 5, 6, 7],
  [0, 1, 2, 3],
];

/**
 * PC keyboard fallback mapping matching the 4x4 grid.
 * Key = KeyboardEvent.code for layout independence (works on JIS / US Mac keyboards).
 */
export const KEYBOARD_CODE_TO_PAD: Record<string, number> = {
  // Top row (Pads 13-16)
  Digit1: 12,
  Digit2: 13,
  Digit3: 14,
  Digit4: 15,
  // Row 3 (Pads 9-12)
  KeyQ: 8,
  KeyW: 9,
  KeyE: 10,
  KeyR: 11,
  // Row 2 (Pads 5-8)
  KeyA: 4,
  KeyS: 5,
  KeyD: 6,
  KeyF: 7,
  // Bottom row (Pads 1-4)
  KeyZ: 0,
  KeyX: 1,
  KeyC: 2,
  KeyV: 3,
};

export const PAD_TO_KEY_LABEL: Record<number, string> = {
  12: '1',
  13: '2',
  14: '3',
  15: '4',
  8: 'Q',
  9: 'W',
  10: 'E',
  11: 'R',
  4: 'A',
  5: 'S',
  6: 'D',
  7: 'F',
  0: 'Z',
  1: 'X',
  2: 'C',
  3: 'V',
};

function createPads(sounds: PadMapping['soundId'][]): PadMapping[] {
  return sounds.map((soundId, padIndex) => ({
    padIndex,
    // Akai MPD218 Bank A factory default: Pad 1 = 36 (C1) .. Pad 16 = 51 (D#2)
    midiNote: 36 + padIndex,
    soundId,
  }));
}

export const BUILT_IN_PRESETS: PadPreset[] = [
  {
    id: 'mpd218-default',
    name: 'MPD218 Default (Bank A)',
    description: 'Akai MPD218 工場出荷 Bank A (MIDI 36〜51) に準拠したGM標準配列',
    builtIn: true,
    pads: createPads([
      // Row 0 (Pads 1-4): MIDI 36-39
      'kick', 'rimshot', 'snare', 'clap',
      // Row 1 (Pads 5-8): MIDI 40-43
      'snare', 'tom_low', 'hihat_closed', 'tom_low',
      // Row 2 (Pads 9-12): MIDI 44-47
      'hihat_pedal', 'tom_mid', 'hihat_open', 'tom_mid',
      // Row 3 (Pads 13-16): MIDI 48-51
      'tom_high', 'crash', 'tom_high', 'ride',
    ]),
  },
  {
    id: 'symmetrical-qfg',
    name: 'Symmetrical (Quest for Groove風)',
    description: '左右両親指にKick・人差し指にSnare/HHを重複配置した左右対称フィンガードラミング配列',
    builtIn: true,
    pads: createPads([
      // Row 0 (Pads 1-4): L-Thumb & R-Thumb on Kick (pads 1,2), outer Snare/Kick
      'snare', 'kick', 'kick', 'snare',
      // Row 1 (Pads 5-8): Closed HH & Snare symmetric for fast 16ths
      'hihat_closed', 'snare', 'hihat_closed', 'hihat_open',
      // Row 2 (Pads 9-12): Toms & Rim/Clap
      'tom_high', 'tom_mid', 'tom_low', 'rimshot',
      // Row 3 (Pads 13-16): Cymbals & Percussion
      'crash', 'ride', 'hihat_pedal', 'clap',
    ]),
  },
  {
    id: 'melodics-style',
    name: 'Melodics Style (4×4)',
    description: 'Melodics準拠の直感的な配置（下段Kick/Snare、中段HH/Clap、上段Toms/Cymbals）',
    builtIn: true,
    pads: createPads([
      // Row 0 (Pads 1-4)
      'kick', 'kick', 'snare', 'snare',
      // Row 1 (Pads 5-8)
      'hihat_closed', 'hihat_closed', 'hihat_open', 'clap',
      // Row 2 (Pads 9-12)
      'tom_high', 'tom_mid', 'tom_low', 'rimshot',
      // Row 3 (Pads 13-16)
      'crash', 'ride', 'cowbell', 'tambourine',
    ]),
  },
];
