import type { MidiDeviceInfo } from '../types/drum';

export interface MidiNoteEvent {
  note: number;
  velocity: number;
  channel: number;
  timestamp: number;
  deviceId: string;
}

type NoteOnHandler = (event: MidiNoteEvent) => void;
type DevicesChangeHandler = (devices: MidiDeviceInfo[], activeDeviceId: string | null) => void;

/**
 * Web MIDI API wrapper tailored for Akai MPD218 and macOS Chromium browsers (Vivaldi / Chrome / Edge).
 * - Automatically prioritizes MPD218 if multiple MIDI inputs are connected.
 * - Handles hot-plugging via MIDIAccess.onstatechange.
 * - Preserves MIDIMessageEvent.timeStamp for accurate ms timing analysis.
 */
class MidiManager {
  private access: MIDIAccess | null = null;
  private activeInputId: string | null = null;
  private noteOnListeners = new Set<NoteOnHandler>();
  private deviceListeners = new Set<DevicesChangeHandler>();
  private initialized = false;

  public isSupported(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function';
  }

  public async init(): Promise<{ supported: boolean; error?: string }> {
    if (!this.isSupported()) {
      return {
        supported: false,
        error: 'このブラウザは Web MIDI API に非対応です。Vivaldi / Chrome / Edge をご利用ください。',
      };
    }

    if (this.initialized && this.access) {
      this.refreshDevices();
      return { supported: true };
    }

    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.initialized = true;
      this.access.onstatechange = () => {
        this.refreshDevices();
      };
      this.refreshDevices();
      return { supported: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'MIDIアクセスが拒否されました';
      return { supported: true, error: msg };
    }
  }

  public onNoteOn(handler: NoteOnHandler): () => void {
    this.noteOnListeners.add(handler);
    return () => this.noteOnListeners.delete(handler);
  }

  public onDevicesChange(handler: DevicesChangeHandler): () => void {
    this.deviceListeners.add(handler);
    return () => this.deviceListeners.delete(handler);
  }

  public selectDevice(deviceId: string | null): void {
    this.activeInputId = deviceId;
    this.bindInputListeners();
    this.emitDeviceList();
  }

  public getDevices(): MidiDeviceInfo[] {
    if (!this.access) return [];
    const list: MidiDeviceInfo[] = [];
    for (const input of this.access.inputs.values()) {
      if (input.state === 'connected') {
        list.push({
          id: input.id,
          name: input.name || 'Unknown MIDI Device',
          manufacturer: input.manufacturer || '',
          state: input.state,
        });
      }
    }
    return list;
  }

  private refreshDevices(): void {
    const devices = this.getDevices();

    // Auto-select MPD218 if currently unset or disconnected
    const stillPresent = devices.some((d) => d.id === this.activeInputId);
    if (!stillPresent) {
      const mpd = devices.find((d) => /mpd\s*218|akai/i.test(`${d.name} ${d.manufacturer}`));
      this.activeInputId = mpd ? mpd.id : devices[0]?.id ?? null;
    }

    this.bindInputListeners();
    this.emitDeviceList();
  }

  private bindInputListeners(): void {
    if (!this.access) return;

    for (const input of this.access.inputs.values()) {
      // If activeInputId is '__all__', listen to all connected inputs; otherwise only activeInputId
      const shouldListen =
        this.activeInputId === '__all__' || input.id === this.activeInputId;

      if (shouldListen && input.state === 'connected') {
        input.onmidimessage = (e: MIDIMessageEvent) => this.handleMidiMessage(input.id, e);
      } else {
        input.onmidimessage = null;
      }
    }
  }

  private handleMidiMessage(deviceId: string, event: MIDIMessageEvent): void {
    const data = event.data;
    if (!data || data.length < 3) return;

    const status = data[0];
    const command = status & 0xf0;
    const channel = (status & 0x0f) + 1;
    const note = data[1];
    const velocity = data[2];

    // Note On (0x90) with velocity > 0
    if (command === 0x90 && velocity > 0) {
      const payload: MidiNoteEvent = {
        note,
        velocity,
        channel,
        timestamp: event.timeStamp,
        deviceId,
      };
      for (const listener of this.noteOnListeners) {
        listener(payload);
      }
    }
  }

  private emitDeviceList(): void {
    const devices = this.getDevices();
    for (const listener of this.deviceListeners) {
      listener(devices, this.activeInputId);
    }
  }
}

export const midiManager = new MidiManager();
