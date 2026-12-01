import { Midi } from '@tonejs/midi';
import { DRUM_SOUNDS } from '../constants/drumSounds';
import type { DrumSoundId } from '../types/drum';
import type {
  BarInfo,
  ParsedSong,
  SongNote,
  SongTrackInfo,
  TempoEvent,
  TimeSignatureEvent,
} from '../types/song';

/**
 * Maps a General MIDI drum note number (typically 35..81) to the app's DrumSoundId.
 */
export function gmNoteToDrumSound(midiNote: number): DrumSoundId {
  switch (midiNote) {
    case 35: // Acoustic Bass Drum
    case 36: // Bass Drum 1
      return 'kick';
    case 37: // Side Stick
      return 'rimshot';
    case 38: // Acoustic Snare
    case 40: // Electric Snare
      return 'snare';
    case 39: // Hand Clap
      return 'clap';
    case 42: // Closed Hi-Hat
      return 'hihat_closed';
    case 44: // Pedal Hi-Hat
      return 'hihat_pedal';
    case 46: // Open Hi-Hat
      return 'hihat_open';
    case 41: // Low Floor Tom
    case 43: // High Floor Tom
      return 'tom_low';
    case 45: // Low Tom
    case 47: // Low-Mid Tom
      return 'tom_mid';
    case 48: // Hi-Mid Tom
    case 50: // High Tom
      return 'tom_high';
    case 49: // Crash Cymbal 1
    case 52: // Chinese Cymbal
    case 55: // Splash Cymbal
    case 57: // Crash Cymbal 2
      return 'crash';
    case 51: // Ride Cymbal 1
    case 53: // Ride Bell
    case 59: // Ride Cymbal 2
      return 'ride';
    case 54: // Tambourine
      return 'tambourine';
    case 56: // Cowbell
      return 'cowbell';
    case 60: // Hi Bongo
    case 62: // Mute Hi Conga
    case 63: // Open Hi Conga
    case 65: // High Timbale
    case 67: // High Agogo
    case 69: // Cabasa
    case 70: // Maracas
    case 75: // Claves
    case 76: // Hi Wood Block
      return 'perc_high';
    case 61: // Low Bongo
    case 64: // Low Conga
    case 66: // Low Timbale
    case 68: // Low Agogo
    case 77: // Low Wood Block
      return 'perc_low';
    default: {
      // Fallback for non-standard drum mappings or melodic tracks tested as drums
      if (midiNote < 37) return 'kick';
      if (midiNote <= 40) return 'snare';
      if (midiNote <= 46) return 'hihat_closed';
      if (midiNote <= 50) return 'tom_mid';
      if (midiNote <= 59) return 'ride';
      return midiNote % 2 === 0 ? 'perc_high' : 'perc_low';
    }
  }
}

/**
 * Builds bar boundaries across the song duration respecting tempo & time signature maps.
 */
function buildBarsFromMidi(midi: Midi, totalDurationSec: number): BarInfo[] {
  const ppq = midi.header.ppq || 480;
  const timeSigs = [...midi.header.timeSignatures].sort((a, b) => a.ticks - b.ticks);
  const tempos = [...midi.header.tempos].sort((a, b) => a.ticks - b.ticks);

  const getTimeSigAtTick = (tick: number): { numerator: number; denominator: number } => {
    let numerator = 4;
    let denominator = 4;
    for (const ts of timeSigs) {
      if (ts.ticks <= tick) {
        numerator = ts.timeSignature[0] || 4;
        denominator = ts.timeSignature[1] || 4;
      } else {
        break;
      }
    }
    return { numerator, denominator };
  };

  const getBpmAtTick = (tick: number): number => {
    let bpm = tempos[0]?.bpm ?? 120;
    for (const t of tempos) {
      if (t.ticks <= tick) {
        bpm = t.bpm;
      } else {
        break;
      }
    }
    return Math.round(bpm * 10) / 10;
  };

  const bars: BarInfo[] = [];
  let currentTick = 0;
  let barNumber = 1;
  const maxBars = 2000;

  while (barNumber <= maxBars) {
    const startSec = midi.header.ticksToSeconds(currentTick);
    if (barNumber > 1 && startSec >= totalDurationSec + 0.05) {
      break;
    }

    const { numerator, denominator } = getTimeSigAtTick(currentTick);
    const barTicks = Math.max(1, Math.round(ppq * numerator * (4 / denominator)));
    const nextTick = currentTick + barTicks;
    const endSec = midi.header.ticksToSeconds(nextTick);

    bars.push({
      barNumber,
      startSec,
      endSec,
      numerator,
      denominator,
      bpm: getBpmAtTick(currentTick),
    });

    currentTick = nextTick;
    barNumber += 1;

    if (endSec >= totalDurationSec + 0.05 && bars.length >= 1) {
      break;
    }
  }

  return bars;
}

/**
 * Finds the bar & beat position for a given song timestamp (binary search).
 */
export function locateBarAndBeat(bars: BarInfo[], timeSec: number): { bar: number; beatInBar: number } {
  if (bars.length === 0) return { bar: 1, beatInBar: 0 };

  let low = 0;
  let high = bars.length - 1;
  let foundIdx = 0;

  while (low <= high) {
    const mid = (low + high) >> 1;
    const b = bars[mid];
    if (timeSec < b.startSec) {
      high = mid - 1;
    } else if (timeSec >= b.endSec) {
      foundIdx = mid;
      low = mid + 1;
    } else {
      foundIdx = mid;
      break;
    }
  }

  const bar = bars[foundIdx];
  const barDur = Math.max(0.001, bar.endSec - bar.startSec);
  const progress = Math.max(0, Math.min(0.9999, (timeSec - bar.startSec) / barDur));
  return {
    bar: bar.barNumber,
    beatInBar: progress * bar.numerator,
  };
}

/**
 * Parses a Standard MIDI File (.mid) ArrayBuffer into a ParsedSong structure.
 */
export function parseMidiArrayBuffer(buffer: ArrayBuffer, fileName: string): ParsedSong {
  const midi = new Midi(buffer);
  const ppq = midi.header.ppq || 480;

  const tempos: TempoEvent[] =
    midi.header.tempos.length > 0
      ? midi.header.tempos.map((t) => ({
          ticks: t.ticks,
          timeSec: midi.header.ticksToSeconds(t.ticks),
          bpm: Math.round(t.bpm * 10) / 10,
        }))
      : [{ ticks: 0, timeSec: 0, bpm: 120 }];

  const timeSignatures: TimeSignatureEvent[] =
    midi.header.timeSignatures.length > 0
      ? midi.header.timeSignatures.map((ts) => ({
          ticks: ts.ticks,
          timeSec: midi.header.ticksToSeconds(ts.ticks),
          numerator: ts.timeSignature[0] || 4,
          denominator: ts.timeSignature[1] || 4,
        }))
      : [{ ticks: 0, timeSec: 0, numerator: 4, denominator: 4 }];

  const rawDuration = Math.max(midi.duration, 2);
  const bars = buildBarsFromMidi(midi, rawDuration);
  const finalDurationSec = bars.length > 0 ? bars[bars.length - 1].endSec : rawDuration;

  const tracks: SongTrackInfo[] = [];

  midi.tracks.forEach((track, idx) => {
    if (track.notes.length === 0) return;

    const sortedRawNotes = [...track.notes].sort((a, b) => a.time - b.time || a.midi - b.midi);
    const notes: SongNote[] = sortedRawNotes.map((n, noteIdx) => {
      const soundId = gmNoteToDrumSound(n.midi);
      const def = DRUM_SOUNDS[soundId];
      const pos = locateBarAndBeat(bars, n.time);
      return {
        id: noteIdx + 1,
        midiNote: n.midi,
        soundId,
        category: def.category,
        timeSec: n.time,
        durationSec: Math.max(0.04, n.duration),
        velocity: Math.max(1, Math.min(127, Math.round(n.velocity * 127))),
        bar: pos.bar,
        beatInBar: pos.beatInBar,
      };
    });

    const isPerc =
      track.channel === 9 ||
      track.instrument.percussion ||
      /drum|kit|perc|rhythm|beat/i.test(track.name || '');

    tracks.push({
      index: tracks.length,
      name: track.name?.trim() || `Track ${idx + 1}`,
      channel: track.channel,
      instrumentName: track.instrument.name || (isPerc ? 'Drums' : 'Instrument'),
      isPercussion: isPerc,
      noteCount: notes.length,
      notes,
    });
  });

  if (tracks.length === 0) {
    throw new Error('このMIDIファイルにはノートが含まれていません。');
  }

  // Prefer GM channel 10 (index 9), percussion tracks, then highest note count
  let defaultTrackIndex = 0;
  let bestScore = -1;
  tracks.forEach((t, i) => {
    let score = t.noteCount * 0.01;
    if (t.channel === 9) score += 1000;
    if (t.isPercussion) score += 500;
    if (score > bestScore) {
      bestScore = score;
      defaultTrackIndex = i;
    }
  });

  const cleanName =
    midi.name?.trim() || fileName.replace(/\.(mid|midi)$/i, '') || 'Untitled MIDI';

  return {
    id: `midi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    fileName,
    isDemo: false,
    durationSec: finalDurationSec,
    initialBpm: tempos[0]?.bpm ?? 120,
    ppq,
    tempos,
    timeSignatures,
    bars,
    tracks,
    defaultTrackIndex,
  };
}
