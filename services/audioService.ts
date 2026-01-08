
class AudioService {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private isEnabled: boolean = false;
  private musicDesired: boolean = false;
  
  // For procedural ambient music
  private ambientNodes: AudioNode[] = [];
  private ambientGain: GainNode | null = null;

  constructor() {
    // Listener to unlock audio context on first interaction
    const unlock = () => {
      this.ensureStarted();
      if (this.musicDesired) {
        this.startProceduralAmbient();
      }
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
  }

  private init() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.3; // Global volume
      this.masterGain.connect(this.ctx.destination);
      this.isEnabled = true;
    } catch (e) {
      console.warn("AudioContext not supported", e);
    }
  }

  private async ensureStarted() {
    this.init();
    if (this.ctx?.state === 'suspended') {
      await this.ctx.resume();
    }
  }

  private startProceduralAmbient() {
    if (!this.ctx || !this.masterGain) return;
    if (this.ambientNodes.length > 0) return; // Already playing

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.setValueAtTime(0, this.ctx.currentTime);
    this.ambientGain.gain.linearRampToValueAtTime(0.3, this.ctx.currentTime + 2);
    this.ambientGain.connect(this.masterGain);

    // Dark, atmospheric drone (A minor based)
    const freqs = [55, 110, 164.81, 220]; // A1, A2, E3, A3
    
    freqs.forEach((freq, i) => {
        const osc = this.ctx!.createOscillator();
        osc.type = i < 2 ? 'sawtooth' : 'sine';
        osc.frequency.value = freq;
        // Detune for thickness
        osc.detune.value = (Math.random() - 0.5) * 20;

        const filter = this.ctx!.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 300 + Math.random() * 200;
        filter.Q.value = 1;

        const oscGain = this.ctx!.createGain();
        oscGain.gain.value = 0.15 / (i + 1); 

        // LFO for subtle movement
        const lfo = this.ctx!.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.05 + Math.random() * 0.1;
        const lfoGain = this.ctx!.createGain();
        lfoGain.gain.value = 100;
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        this.ambientNodes.push(lfo, lfoGain);
        lfo.start();

        osc.connect(filter);
        filter.connect(oscGain);
        oscGain.connect(this.ambientGain!);
        
        osc.start();
        this.ambientNodes.push(osc, filter, oscGain);
    });
  }

  private stopProceduralAmbient() {
    if (this.ambientGain && this.ctx) {
        // Fade out
        const fadeTime = 1.0;
        try {
            this.ambientGain.gain.cancelScheduledValues(this.ctx.currentTime);
            this.ambientGain.gain.setValueAtTime(this.ambientGain.gain.value, this.ctx.currentTime);
            this.ambientGain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + fadeTime);
        } catch (e) {}

        const nodesToStop = [...this.ambientNodes];
        const gainToDisconnect = this.ambientGain;
        
        setTimeout(() => {
            nodesToStop.forEach(node => {
                if (node instanceof OscillatorNode) {
                    try { node.stop(); } catch(e) {}
                }
                node.disconnect();
            });
            gainToDisconnect.disconnect();
        }, fadeTime * 1000 + 100);

        this.ambientNodes = [];
        this.ambientGain = null;
    } else {
        this.ambientNodes.forEach(node => {
            if (node instanceof OscillatorNode) {
                try { node.stop(); } catch(e) {}
            }
            node.disconnect();
        });
        this.ambientNodes = [];
    }
  }

  playMenuMusic() {
    this.musicDesired = true;
    this.ensureStarted().then(() => {
        if (this.ctx?.state === 'running') {
            this.startProceduralAmbient();
        }
    });
  }

  stopMenuMusic() {
    this.musicDesired = false;
    this.stopProceduralAmbient();
  }

  playRoll() {
    this.ensureStarted();
    if (!this.ctx || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(150, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(40, this.ctx.currentTime + 0.1);

    gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.1);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.1);
  }

  playLand() {
    this.ensureStarted();
    if (!this.ctx || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(80, this.ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(20, this.ctx.currentTime + 0.2);

    gain.gain.setValueAtTime(0.5, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.2);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start();
    osc.stop(this.ctx.currentTime + 0.2);
  }

  playCrash() {
    this.ensureStarted();
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    
    // Low rumble
    const rumble = this.ctx.createOscillator();
    const rumbleGain = this.ctx.createGain();
    rumble.type = 'sawtooth';
    rumble.frequency.setValueAtTime(60, now);
    rumble.frequency.linearRampToValueAtTime(30, now + 0.3);
    rumbleGain.gain.setValueAtTime(0.4, now);
    rumbleGain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
    rumble.connect(rumbleGain);
    rumbleGain.connect(this.masterGain);
    rumble.start();
    rumble.stop(now + 0.3);

    // High shatter noise
    const noise = this.ctx.createBufferSource();
    const bufferSize = this.ctx.sampleRate * 0.4;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    noise.buffer = buffer;
    const noiseGain = this.ctx.createGain();
    noiseGain.gain.setValueAtTime(0.3, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
    noise.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.start();
  }

  playMatch(combo: number = 0) {
    this.ensureStarted();
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const baseFreq = 440 * Math.pow(1.059, combo); 

    [0, 4, 7, 12].forEach((interval, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq * Math.pow(1.059, interval), now + i * 0.05);
      
      gain.gain.setValueAtTime(0, now + i * 0.05);
      gain.gain.linearRampToValueAtTime(0.2, now + i * 0.05 + 0.02);
      gain.gain.linearRampToValueAtTime(0, now + i * 0.05 + 0.3);

      osc.connect(gain);
      gain.connect(this.masterGain!);

      osc.start(now + i * 0.05);
      osc.stop(now + i * 0.05 + 0.4);
    });
  }

  playGameOver() {
    this.ensureStarted();
    if (!this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    [440, 330, 220, 110].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + i * 0.2);
      
      gain.gain.setValueAtTime(0.2, now + i * 0.2);
      gain.gain.linearRampToValueAtTime(0, now + i * 0.2 + 0.5);

      osc.connect(gain);
      gain.connect(this.masterGain!);

      osc.start(now + i * 0.2);
      osc.stop(now + i * 0.2 + 0.5);
    });
  }
}

export const audioService = new AudioService();
