import { useCallback, useEffect } from 'react';
import { drumEngine } from '../audio/drumEngine';
import { padHitBus } from '../events/padHitBus';
import { attachKeyboardPadInput } from '../midi/keyboardInput';
import { midiManager } from '../midi/midiManager';
import { getActivePreset, useAppStore } from '../store/useAppStore';
import type { InputSource } from '../types/drum';

/**
 * Connects Web MIDI input, PC keyboard fallback, and direct pointer triggers
 * to the Web Audio drum engine and imperative padHitBus without causing React re-renders.
 */
export function usePerformanceInput() {
  const triggerPad = useCallback(
    (padIndex: number, velocity: number, source: InputSource, timestamp?: number) => {
      const state = useAppStore.getState();
      const preset = getActivePreset(state);
      const pad = preset.pads.find((p) => p.padIndex === padIndex);
      if (!pad) return;

      drumEngine.triggerPad(pad.padIndex, pad.soundId, velocity);
      padHitBus.emit({
        padIndex: pad.padIndex,
        midiNote: pad.midiNote,
        soundId: pad.soundId,
        velocity,
        timestamp: timestamp ?? performance.now(),
        source,
      });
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

      // Trigger sound once per unique (padIndex / soundId) and flash all matched pads
      for (const pad of matchedPads) {
        drumEngine.triggerPad(pad.padIndex, pad.soundId, midiEvent.velocity);
        padHitBus.emit({
          padIndex: pad.padIndex,
          midiNote: midiEvent.note,
          soundId: pad.soundId,
          velocity: midiEvent.velocity,
          timestamp: midiEvent.timestamp,
          source: 'midi',
        });
      }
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
