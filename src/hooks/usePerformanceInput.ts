import { useCallback, useEffect } from 'react';
import { drumEngine } from '../audio/drumEngine';
import { practiceEngine } from '../audio/practiceEngine';
import { songEngine } from '../audio/songEngine';
import { padHitBus } from '../events/padHitBus';
import { attachKeyboardPadInput } from '../midi/keyboardInput';
import { midiManager } from '../midi/midiManager';
import { getActivePreset, useAppStore } from '../store/useAppStore';
import type { InputSource } from '../types/drum';

/**
 * Connects Web MIDI input, PC keyboard fallback, and direct pointer triggers
 * to the Web Audio drum engine, imperative padHitBus, practiceEngine, and songEngine
 * without causing React re-renders.
 */
export function usePerformanceInput() {
  const presets = useAppStore((s) => s.presets);
  const activePresetId = useAppStore((s) => s.activePresetId);

  // Keep practiceEngine & songEngine aware of current pad layout for guide highlights & sound resolution
  useEffect(() => {
    const activePreset = getActivePreset({ presets, activePresetId });
    practiceEngine.setPresetPads(activePreset.pads);
    songEngine.setPresetPads(activePreset.pads);
  }, [presets, activePresetId]);

  const triggerPad = useCallback(
    (padIndex: number, velocity: number, source: InputSource, timestamp?: number) => {
      const state = useAppStore.getState();
      const preset = getActivePreset(state);
      const pad = preset.pads.find((p) => p.padIndex === padIndex);
      if (!pad) return;

      const ts = timestamp ?? performance.now();
      drumEngine.triggerPad(pad.padIndex, pad.soundId, velocity);
      padHitBus.emit({
        padIndex: pad.padIndex,
        midiNote: pad.midiNote,
        soundId: pad.soundId,
        velocity,
        timestamp: ts,
        source,
      });

      if (practiceEngine.getIsRunning()) {
        practiceEngine.evaluateHit(pad.padIndex, pad.soundId, velocity, ts);
      } else if (songEngine.getIsPlaying()) {
        songEngine.evaluateHit(pad.padIndex, pad.soundId, velocity, ts);
      }
    },
    []
  );

  useEffect(() => {
    const unsubMidi = midiManager.onNoteOn((midiEvent) => {
      const state = useAppStore.getState();

      // Handle MIDI Learn mode
      if (state.midiLearnPadIndex !== null) {
        const targetPadIndex = state.midiLearnPadIndex;
        state.updatePadMapping(targetPadIndex, { midiNote: midiEvent.note });
        state.setMidiLearnPad(null);
        // Audition & flash the learned pad immediately
        triggerPad(targetPadIndex, midiEvent.velocity, 'midi', midiEvent.timestamp);
        return;
      }

      // Match all pads mapped to this incoming MIDI note
      const preset = getActivePreset(state);
      const matchedPads = preset.pads.filter((p) => p.midiNote === midiEvent.note);

      if (matchedPads.length === 0) return;

      // Trigger sound and flash all matched pads; evaluate timing once for the primary matched pad
      matchedPads.forEach((pad, idx) => {
        drumEngine.triggerPad(pad.padIndex, pad.soundId, midiEvent.velocity);
        padHitBus.emit({
          padIndex: pad.padIndex,
          midiNote: midiEvent.note,
          soundId: pad.soundId,
          velocity: midiEvent.velocity,
          timestamp: midiEvent.timestamp,
          source: 'midi',
        });

        if (idx === 0) {
          if (practiceEngine.getIsRunning()) {
            practiceEngine.evaluateHit(pad.padIndex, pad.soundId, midiEvent.velocity, midiEvent.timestamp);
          } else if (songEngine.getIsPlaying()) {
            songEngine.evaluateHit(pad.padIndex, pad.soundId, midiEvent.velocity, midiEvent.timestamp);
          }
        }
      });
    });

    const detachKeyboard = attachKeyboardPadInput((kbEvent) => {
      triggerPad(kbEvent.padIndex, kbEvent.velocity, 'keyboard', kbEvent.timestamp);
    });

    return () => {
      unsubMidi();
      detachKeyboard();
    };
  }, [triggerPad]);

  return { triggerPad };
}
