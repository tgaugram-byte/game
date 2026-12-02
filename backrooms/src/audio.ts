/** Procedural audio: fluorescent hum & buzz, carpet footsteps, distant noises, entity growls, chase heartbeat, stingers. */
export class Sound {
    ctx: AudioContext | null = null; master!: GainNode; humG!: GainNode; buzzG!: GainNode; noise!: AudioBuffer; vol = 0.8; heart = 0;
    init() {
        if (this.ctx) { this.ctx.resume(); return; } try { this.ctx = new AudioContext(); } catch { return; } const c = this.ctx;
        this.master = c.createGain(); this.master.gain.value = this.vol; this.master.connect(c.destination);
        this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        this.humG = c.createGain(); this.humG.gain.value = 0.05; this.humG.connect(this.master);
        for (const [f, a] of [[60, 1], [120, 0.6], [180, 0.25], [240, 0.15]]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 400; const g = c.createGain(); g.gain.value = a; o.connect(lp); lp.connect(g); g.connect(this.humG); o.start(); }
        const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 7200; bp.Q.value = 6; this.buzzG = c.createGain(); this.buzzG.gain.value = 0.02; s.connect(bp); bp.connect(this.buzzG); this.buzzG.connect(this.master); s.start();
    }
    setVol(v: number) { this.vol = v; if (this.ctx) this.master.gain.value = v; }
    level(hum: number, buzz: number) { if (!this.ctx) return; this.humG.gain.setTargetAtTime(hum, this.ctx.currentTime, 0.3); this.buzzG.gain.setTargetAtTime(buzz, this.ctx.currentTime, 0.1); }
    private nz(dur: number, f: number, q: number, g: number, type: BiquadFilterType = 'lowpass', pan = 0, delay = 0) {
        const c = this.ctx!, t = c.currentTime + delay, s = c.createBufferSource(); s.buffer = this.noise; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const e = c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.01); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); const p = c.createStereoPanner(); p.pan.value = pan;
        s.connect(fl); fl.connect(e); e.connect(p); p.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
    }
    private tone(f: number, f2: number, dur: number, g: number, type: OscillatorType = 'sine', pan = 0) { const c = this.ctx!, t = c.currentTime, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur); const e = c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(g, t + 0.02); e.gain.exponentialRampToValueAtTime(0.0001, t + dur); const p = c.createStereoPanner(); p.pan.value = pan; o.connect(e); e.connect(p); p.connect(this.master); o.start(t); o.stop(t + dur + 0.05); }
    step(level: number, run: boolean) { if (!this.ctx) return; if (level === 0) this.nz(0.12, 380 + Math.random() * 120, 0.8, run ? 0.35 : 0.22); else { this.nz(0.08, 1800, 1.2, run ? 0.3 : 0.18, 'bandpass'); if (level === 1 && Math.random() < 0.3) this.nz(0.2, 2500, 2, 0.08, 'highpass'); } }
    distant(pan: number) { if (!this.ctx) return; const r = Math.random(); if (r < 0.4) for (let i = 0; i < 3; i++) this.nz(0.15, 250, 1, 0.12, 'lowpass', pan, i * 0.45); else if (r < 0.7) this.tone(90, 60, 1.6, 0.06, 'sawtooth', pan); else this.nz(1.2, 600, 0.6, 0.06, 'bandpass', pan); }
    growl(pan: number, g = 0.25) { if (!this.ctx) return; this.tone(70, 40, 1.2, g, 'sawtooth', pan); this.nz(1.0, 300, 0.7, g * 0.8, 'lowpass', pan); }
    heartbeat() { if (!this.ctx) return; this.tone(60, 40, 0.15, 0.4); setTimeout(() => this.tone(55, 38, 0.15, 0.3), 220); }
    pickup() { if (!this.ctx) return; this.tone(660, 990, 0.15, 0.15, 'triangle'); }
    click() { if (!this.ctx) return; this.nz(0.03, 3000, 1, 0.2, 'bandpass'); }
    scream() { if (!this.ctx) return; this.tone(900, 300, 1.2, 0.5, 'sawtooth'); this.nz(1.4, 2000, 0.4, 0.8, 'bandpass'); this.tone(140, 50, 1.5, 0.6, 'square'); }
    exitHum(g: number, pan: number) { if (!this.ctx || g < 0.02 || Math.random() > 0.04) return; this.tone(220, 218, 0.8, g * 0.2, 'sine', pan); }
}
