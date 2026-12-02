/** Procedural sound effects and a gentle generative day/night music loop (Web Audio, no files). */
export class Sfx {
    c: AudioContext | null = null; m!: GainNode; nb!: AudioBuffer; vol = 0.7; mus: number | null = null; night = false;
    init() { if (this.c) { this.c.resume(); return; } try { this.c = new AudioContext(); } catch { return; } this.m = this.c.createGain(); this.m.gain.value = this.vol; this.m.connect(this.c.destination);
        this.nb = this.c.createBuffer(1, this.c.sampleRate, this.c.sampleRate); const d = this.nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.music(); }
    setVol(v: number) { this.vol = v; if (this.c) this.m.gain.value = v; }
    private n(dur: number, f: number, g: number, type: BiquadFilterType = 'lowpass', q = 1) { const c = this.c!, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.nb; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const e = c.createGain(); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl); fl.connect(e); e.connect(this.m); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02); }
    private o(f: number, f2: number, dur: number, g: number, type: OscillatorType = 'square', when = 0) { const c = this.c!, t = c.currentTime + when, os = c.createOscillator(); os.type = type; os.frequency.setValueAtTime(f, t); os.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t + dur); const e = c.createGain(); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); os.connect(e); e.connect(this.m); os.start(t); os.stop(t + dur + 0.02); }
    play(k: string) { if (!this.c) return;
        switch (k) { case 'dig': this.n(0.08, 500 + Math.random() * 300, 0.25); break; case 'dig_stone': this.n(0.07, 1800, 0.25, 'bandpass', 3); break; case 'break': this.n(0.18, 700, 0.35); break; case 'place': this.n(0.06, 300, 0.3); break;
            case 'swing': this.n(0.12, 1200, 0.15, 'bandpass', 1.5); break; case 'hit': this.o(220, 90, 0.12, 0.2); this.n(0.06, 2000, 0.2); break; case 'hurt': this.o(300, 120, 0.25, 0.25, 'sawtooth'); break; case 'jump': this.o(260, 520, 0.08, 0.08); break;
            case 'pick': this.o(880, 1320, 0.08, 0.1, 'triangle'); break; case 'kill': this.o(400, 60, 0.3, 0.2); this.n(0.2, 600, 0.3); break; case 'bow': this.n(0.1, 3000, 0.2, 'highpass'); break; case 'craft': this.o(520, 780, 0.1, 0.12, 'triangle'); this.o(780, 1040, 0.12, 0.1, 'triangle', 0.08); break;
            case 'roar': this.o(90, 40, 1.4, 0.4, 'sawtooth'); this.n(1.2, 300, 0.4); break; case 'heal': this.o(600, 1200, 0.3, 0.15, 'sine'); break; case 'splash': this.n(0.25, 900, 0.2, 'bandpass'); break; }
    }
    music() { if (!this.c || this.mus) return; const day = [0, 4, 7, 9, 12, 16], ngt = [0, 3, 7, 10, 12, 15]; let step = 0;
        this.mus = window.setInterval(() => { if (!this.c) return; const sc = this.night ? ngt : day, root = this.night ? 110 : 196; if (Math.random() < 0.55) { const f = root * Math.pow(2, sc[Math.floor(Math.random() * sc.length)] / 12) * (Math.random() < 0.3 ? 2 : 1); this.o(f, f * 0.999, 1.4, 0.035, 'triangle'); } if (step % 8 === 0) this.o(root / 2, root / 2, 2.6, 0.03, 'sine'); step++; }, 420); }
}
