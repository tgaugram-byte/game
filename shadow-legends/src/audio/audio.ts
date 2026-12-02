/**
 * Procedural audio (Web Audio API, no files): hits, weapon swishes, metal clashes, blocks, steps, falls,
 * energy attacks, explosions, thunder, ambience (wind, rain, fire) and a generative music system:
 * pentatonic koto-like plucks, shakuhachi-like pad, taiko drums; different seeds for menu, characters and bosses.
 * Separate music / effects volume.
 */
class Audio {
    ctx: AudioContext | null = null; master!: GainNode; sfx!: GainNode; mus!: GainNode; amb!: GainNode; noise!: AudioBuffer; verb!: ConvolverNode;
    vol = { music: 0.6, sfx: 0.8 }; private seq: number | null = null; private step = 0; private theme = 1; private boss = false; private ambSrc: AudioBufferSourceNode | null = null;
    init() {
        if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
        try { this.ctx = new AudioContext(); } catch { return; }
        const c = this.ctx; this.master = c.createGain(); this.master.connect(c.destination);
        this.sfx = c.createGain(); this.mus = c.createGain(); this.amb = c.createGain(); this.amb.gain.value = 0.25;
        this.verb = c.createConvolver(); const ir = c.createBuffer(2, c.sampleRate * 2.2, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); } this.verb.buffer = ir;
        const vg = c.createGain(); vg.gain.value = 0.3; this.verb.connect(vg); vg.connect(this.master);
        for (const g of [this.sfx, this.mus, this.amb]) { g.connect(this.master); }
        this.mus.connect(this.verb); this.setVol(this.vol.music, this.vol.sfx);
        this.noise = c.createBuffer(1, c.sampleRate * 1.5, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    setVol(m: number, s: number) { this.vol = { music: m, sfx: s }; if (!this.ctx) return; this.mus.gain.value = m * 0.5; this.sfx.gain.value = s; }
    private env(g: GainNode, t: number, a: number, peak: number, dec: number) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec); }
    private nz(t: number, dur: number, f: number, q: number, peak: number, type: BiquadFilterType = 'bandpass', sweep?: number, out?: AudioNode) {
        const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.noise; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (sweep) fl.frequency.exponentialRampToValueAtTime(sweep, t + dur); fl.Q.value = q;
        const g = c.createGain(); this.env(g, t, 0.004, peak, dur); s.connect(fl); fl.connect(g); g.connect(out || this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
    }
    private tone(t: number, f: number, dur: number, type: OscillatorType, peak: number, f2?: number, out?: AudioNode, a = 0.004) {
        const c = this.ctx!, o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
        const g = c.createGain(); this.env(g, t, a, peak, dur); o.connect(g); g.connect(out || this.sfx); o.start(t); o.stop(t + dur + a + 0.05);
    }
    play(n: string, v = 1) {
        if (!this.ctx) return; const t = this.ctx.currentTime, r = 0.9 + Math.random() * 0.2;
        switch (n) {
            case 'hit': this.tone(t, 120 * r, 0.14, 'sine', 0.9 * v, 45); this.nz(t, 0.09, 1800 * r, 0.8, 0.7 * v); break;
            case 'hitHeavy': this.tone(t, 90 * r, 0.25, 'sine', 1 * v, 32); this.nz(t, 0.18, 900, 0.6, 0.9 * v, 'lowpass', 200); this.nz(t, 0.06, 3500, 1, 0.4 * v); break;
            case 'slashHit': this.nz(t, 0.12, 4200 * r, 2, 0.6 * v, 'bandpass', 1500); this.tone(t, 160, 0.12, 'triangle', 0.5 * v, 60); break;
            case 'whoosh': this.nz(t, 0.18, 600 * r, 1.5, 0.35 * v, 'bandpass', 2600); break;
            case 'whooshBig': this.nz(t, 0.3, 300 * r, 1.2, 0.5 * v, 'bandpass', 1800); break;
            case 'clash': for (const f of [1870, 2513, 3311, 4120]) this.tone(t, f * r, 0.5, 'square', 0.06 * v, f * 0.98); this.nz(t, 0.05, 6000, 1, 0.6 * v); break;
            case 'block': this.tone(t, 300 * r, 0.08, 'triangle', 0.5 * v, 180); this.nz(t, 0.06, 2500, 1.2, 0.4 * v); break;
            case 'parry': for (const f of [880, 1320, 1760]) this.tone(t, f, 0.6, 'sine', 0.18 * v); this.nz(t, 0.08, 7000, 1, 0.5 * v); break;
            case 'step': this.nz(t, 0.05, 300 * r, 1, 0.2 * v, 'lowpass'); break;
            case 'land': this.tone(t, 70, 0.15, 'sine', 0.6 * v, 40); this.nz(t, 0.1, 400, 1, 0.4 * v, 'lowpass'); break;
            case 'fall': this.tone(t, 60, 0.35, 'sine', 1 * v, 30); this.nz(t, 0.3, 500, 0.7, 0.7 * v, 'lowpass', 120); break;
            case 'jump': this.nz(t, 0.08, 800, 1, 0.15 * v, 'bandpass', 1600); break;
            case 'energy': this.tone(t, 220, 0.5, 'sawtooth', 0.15 * v, 880); this.tone(t, 330, 0.5, 'sine', 0.3 * v, 1320); this.nz(t, 0.4, 1200, 3, 0.25 * v, 'bandpass', 5000); break;
            case 'blast': this.tone(t, 80, 0.8, 'sine', 1 * v, 25); this.nz(t, 0.7, 2000, 0.5, 0.9 * v, 'lowpass', 100); break;
            case 'thunder': this.nz(t, 1.4, 3000, 0.4, 1 * v, 'lowpass', 80); this.tone(t, 50, 1, 'sine', 0.8 * v, 25); break;
            case 'fire': this.nz(t, 0.8, 900, 0.5, 0.6 * v, 'bandpass', 300); break;
            case 'teleport': this.tone(t, 1600, 0.25, 'sine', 0.3 * v, 200); this.nz(t, 0.2, 3000, 2, 0.3 * v, 'bandpass', 600); break;
            case 'ko': this.tone(t, 110, 1.6, 'sawtooth', 0.25 * v, 40); this.tone(t, 55, 2, 'sine', 0.8 * v, 30); this.nz(t, 1, 600, 0.5, 0.6 * v, 'lowpass', 80); break;
            case 'gong': for (const f of [110, 165.5, 221, 297]) this.tone(t, f, 2.5, 'sine', 0.25 * v, f * 0.99, undefined, 0.01); break;
            case 'ui': this.tone(t, 900, 0.06, 'sine', 0.15 * v, 1300); break;
            case 'uiOk': this.tone(t, 660, 0.12, 'triangle', 0.25 * v, 990); this.tone(t + 0.06, 990, 0.18, 'triangle', 0.2 * v); break;
            case 'coin': this.tone(t, 1320, 0.1, 'square', 0.08 * v); this.tone(t + 0.08, 1760, 0.2, 'square', 0.08 * v); break;
        }
    }
    ambient(kind: string) {
        if (!this.ctx) return; this.ambSrc?.stop(); const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
        const f = c.createBiquadFilter(); f.type = kind === 'rain' ? 'highpass' : kind === 'embers' || kind === 'ash' ? 'lowpass' : 'bandpass'; f.frequency.value = kind === 'rain' ? 2500 : kind === 'embers' ? 400 : 500; f.Q.value = 0.4;
        const g = c.createGain(); g.gain.value = kind === 'rain' ? 0.35 : 0.18; s.connect(f); f.connect(g); g.connect(this.amb); s.start(); this.ambSrc = s;
    }
    /** Generative music. theme = seed (menu 0, characters 1..11, bosses 21..25). */
    music(theme: number, boss = false) {
        this.theme = theme; this.boss = boss; if (!this.ctx) return; if (this.seq) clearInterval(this.seq);
        const bpm = boss ? 132 : theme === 0 ? 72 : 104 + (theme % 5) * 6, stepDur = 60 / bpm / 2; this.step = 0;
        const scales = [[0, 2, 5, 7, 9], [0, 3, 5, 7, 10], [0, 1, 5, 7, 8], [0, 2, 3, 7, 9]];
        const sc = boss ? scales[2] : scales[theme % 4], root = 146.83 * Math.pow(2, ((theme * 5) % 7 - 3) / 12);
        let next = this.ctx.currentTime + 0.1;
        const tick = () => {
            const c = this.ctx!; while (next < c.currentTime + 0.25) {
                const s = this.step++, bar = Math.floor(s / 16) % 4, i = s % 16, t = next;
                // taiko
                if (theme !== 0 || i % 8 === 0) { if (i % 8 === 0 || (boss && i % 4 === 2) || (theme && i === 11)) { this.tone(t, boss ? 60 : 75, 0.35, 'sine', 0.55, 38, this.mus); this.nz(t, 0.08, 300, 1, 0.25, 'lowpass', undefined, this.mus); } if (theme && i % 4 === 2) this.nz(t, 0.04, 5000, 2, 0.06, 'highpass', undefined, this.mus); }
                // pluck melody (seeded pattern)
                const h = Math.sin((s * 12.9898 + theme * 78.233)) * 43758.5453, rnd = h - Math.floor(h);
                if (rnd < (theme === 0 ? 0.28 : 0.45)) { const deg = sc[Math.floor(rnd * 97) % 5] + 12 * (Math.floor(rnd * 13) % 2); this.tone(t, root * 2 * Math.pow(2, deg / 12), 0.6, 'triangle', 0.13, undefined, this.mus); }
                // bass / pad on bar starts
                if (i === 0) { const deg = [0, sc[3], sc[1], sc[4]][bar]; this.tone(t, root / 2 * Math.pow(2, deg / 12), stepDur * 15, boss ? 'sawtooth' : 'sine', boss ? 0.08 : 0.16, undefined, this.mus, 0.3); this.tone(t, root * Math.pow(2, (deg + 7) / 12), stepDur * 15, 'sine', 0.05, undefined, this.mus, 0.6); }
                next += stepDur;
            }
        };
        this.seq = window.setInterval(tick, 60); tick();
    }
    stopMusic() { if (this.seq) clearInterval(this.seq); this.seq = null; }
}
export const audio = new Audio();
