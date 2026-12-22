// Real-time synthesized ambient soundscapes via Web Audio API.
// Zero external MP3 files required — works 100% offline & inside Chrome extensions.

export type SoundChannelId = 'rain' | 'waves' | 'wind' | 'drone';

export interface SoundChannelMeta {
  id: SoundChannelId;
  label: string;
  description: string;
}

export const SOUND_CHANNELS: SoundChannelMeta[] = [
  { id: 'rain', label: 'Rain', description: 'Soft steady rainfall' },
  { id: 'waves', label: 'Ocean', description: 'Slow rolling surf' },
  { id: 'wind', label: 'Pines', description: 'Airy mountain breeze' },
  { id: 'drone', label: 'Focus', description: 'Warm harmonic hum' },
];

interface ActiveNodes {
  masterGain: GainNode;
  channelGains: Record<SoundChannelId, GainNode>;
  cleanup: () => void;
}

class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private nodes: ActiveNodes | null = null;
  private volumes: Record<SoundChannelId, number> = {
    rain: 0.45,
    waves: 0,
    wind: 0.25,
    drone: 0,
  };
  private masterVolume = 0.55;
  private playing = false;
  private listeners = new Set<() => void>();

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  private buildNoiseBuffer(ctx: AudioContext, type: 'pink' | 'brown'): AudioBuffer {
    const length = ctx.sampleRate * 4;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    if (type === 'brown') {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 3.2;
      }
    } else {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
        b6 = white * 0.115926;
      }
    }

    return buffer;
  }

  private buildGraph(ctx: AudioContext): ActiveNodes {
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
    masterGain.connect(ctx.destination);

    const sources: AudioScheduledSourceNode[] = [];
    const pinkBuf = this.buildNoiseBuffer(ctx, 'pink');
    const brownBuf = this.buildNoiseBuffer(ctx, 'brown');

    const makeChannelGain = (id: SoundChannelId) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(this.volumes[id], ctx.currentTime);
      g.connect(masterGain);
      return g;
    };

    // Rain: pink noise through gentle bandpass + high shimmer
    const rainGain = makeChannelGain('rain');
    const rainSrc = ctx.createBufferSource();
    rainSrc.buffer = pinkBuf;
    rainSrc.loop = true;
    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'lowpass';
    rainFilter.frequency.value = 1850;
    const rainHp = ctx.createBiquadFilter();
    rainHp.type = 'highpass';
    rainHp.frequency.value = 320;
    rainSrc.connect(rainFilter);
    rainFilter.connect(rainHp);
    rainHp.connect(rainGain);
    rainSrc.start();
    sources.push(rainSrc);

    // Ocean Waves: brown noise modulated slowly by sine LFO
    const wavesGain = makeChannelGain('waves');
    const wavesSrc = ctx.createBufferSource();
    wavesSrc.buffer = brownBuf;
    wavesSrc.loop = true;
    const wavesFilter = ctx.createBiquadFilter();
    wavesFilter.type = 'lowpass';
    wavesFilter.frequency.value = 420;
    const wavesLfo = ctx.createOscillator();
    wavesLfo.frequency.value = 0.11;
    const wavesLfoDepth = ctx.createGain();
    wavesLfoDepth.gain.value = 260;
    wavesLfo.connect(wavesLfoDepth);
    wavesLfoDepth.connect(wavesFilter.frequency);
    wavesSrc.connect(wavesFilter);
    wavesFilter.connect(wavesGain);
    wavesSrc.start();
    wavesLfo.start();
    sources.push(wavesSrc, wavesLfo);

    // Forest Wind: airy bandpass pink noise with gentle drift
    const windGain = makeChannelGain('wind');
    const windSrc = ctx.createBufferSource();
    windSrc.buffer = pinkBuf;
    windSrc.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 520;
    windFilter.Q.value = 2.4;
    const windLfo = ctx.createOscillator();
    windLfo.frequency.value = 0.08;
    const windLfoDepth = ctx.createGain();
    windLfoDepth.gain.value = 220;
    windLfo.connect(windLfoDepth);
    windLfoDepth.connect(windFilter.frequency);
    windSrc.connect(windFilter);
    windFilter.connect(windGain);
    windSrc.start();
    windLfo.start();
    sources.push(windSrc, windLfo);

    // Deep Focus: warm low harmonic chord (C3 + G3 + subtle brown warmth)
    const droneGain = makeChannelGain('drone');
    const droneMix = ctx.createGain();
    droneMix.gain.value = 0.16;
    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 340;
    droneMix.connect(droneFilter);
    droneFilter.connect(droneGain);

    for (const freq of [130.81, 196.0, 261.63]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      osc.connect(droneMix);
      osc.start();
      sources.push(osc);
    }

    return {
      masterGain,
      channelGains: {
        rain: rainGain,
        waves: wavesGain,
        wind: windGain,
        drone: droneGain,
      },
      cleanup: () => {
        for (const s of sources) {
          try {
            s.stop();
          } catch {
            // already stopped
          }
        }
        masterGain.disconnect();
      },
    };
  }

  public async setPlaying(nextPlaying: boolean): Promise<void> {
    this.playing = nextPlaying;
    this.emit();
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended' && nextPlaying) {
      await ctx.resume();
    }
    if (!this.nodes && nextPlaying) {
      this.nodes = this.buildGraph(ctx);
    }
    if (this.nodes) {
      const now = ctx.currentTime;
      this.nodes.masterGain.gain.cancelScheduledValues(now);
      this.nodes.masterGain.gain.setTargetAtTime(
        nextPlaying ? this.masterVolume : 0.0001,
        now,
        0.18
      );
    }
  }

  public setMasterVolume(value: number): void {
    const clamped = Math.max(0, Math.min(1, value));
    this.masterVolume = clamped;
    this.emit();
    if (this.ctx && this.nodes && this.playing) {
      const now = this.ctx.currentTime;
      this.nodes.masterGain.gain.cancelScheduledValues(now);
      this.nodes.masterGain.gain.setTargetAtTime(clamped, now, 0.08);
    }
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public setVolume(id: SoundChannelId, value: number): void {
    const clamped = Math.max(0, Math.min(1, value));
    this.volumes[id] = clamped;
    this.emit();
    if (this.ctx && this.nodes) {
      const now = this.ctx.currentTime;
      this.nodes.channelGains[id].gain.cancelScheduledValues(now);
      this.nodes.channelGains[id].gain.setTargetAtTime(clamped, now, 0.08);
    }
  }

  public getVolumes(): Record<SoundChannelId, number> {
    return { ...this.volumes };
  }

  public isPlaying(): boolean {
    return this.playing;
  }
}

export const ambientAudio = new AmbientAudioEngine();
