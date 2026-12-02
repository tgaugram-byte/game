/**
 * Procedural sound with the Web Audio API: effects, ambient loops (wind, factory hum, belt rattle)
 * and generative music. No audio files. Volumes: master / music / sfx (0..1), saved in localStorage.
 */
export class Audio {
    ctx: AudioContext | null = null;
    private master!: GainNode; private sfx!: GainNode; private music!: GainNode;
    private hum?: GainNode; private belt?: GainNode; private wind?: GainNode;
    private noise!: AudioBuffer; private nextNote = 0; private step = 0; musicOn = true;
    vol = { master: 0.8, music: 0.5, sfx: 0.8 };
    constructor() { try { Object.assign(this.vol, JSON.parse(localStorage.getItem('if.vol') || '{}')); } catch { /* defaults */ } }
    init() {
        if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
        const AC = window.AudioContext || (window as any).webkitAudioContext; if (!AC) return;
        const c = this.ctx = new AC();
        this.master = c.createGain(); this.master.connect(c.destination);
        this.sfx = c.createGain(); this.sfx.connect(this.master);
        this.music = c.createGain(); this.music.connect(this.master);
        const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        this.noise = b; this.applyVol();
        // ambient loops
        this.wind = this.loopNoise(400, 0.4, 'lowpass');
        this.belt = this.loopNoise(2200, 2, 'bandpass', 14);
        const h = c.createGain(); h.gain.value = 0; h.connect(this.sfx); this.hum = h;
        for (const f of [55, 110.5, 165]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 300; const g = c.createGain(); g.gain.value = 0.05; o.connect(lp); lp.connect(g); g.connect(h); o.start(); }
        this.nextNote = c.currentTime + 1;
    }
    private loopNoise(f: number, q: number, type: BiquadFilterType, am = 0) {
        const c = this.ctx!, s = c.createBufferSource(); s.buffer = this.noise; s.loop = true;
        const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const g = c.createGain(); g.gain.value = 0; s.connect(fl);
        if (am) { const m = c.createGain(); m.gain.value = 0.5; const lfo = c.createOscillator(); lfo.frequency.value = am; const lg = c.createGain(); lg.gain.value = 0.5; lfo.connect(lg); lg.connect(m.gain); fl.connect(m); m.connect(g); lfo.start(); } else fl.connect(g);
        g.connect(this.sfx); s.start(); return g;
    }
    applyVol() { if (!this.ctx) return; this.master.gain.value = this.vol.master; this.music.gain.value = this.vol.music * 0.5; this.sfx.gain.value = this.vol.sfx; localStorage.setItem('if.vol', JSON.stringify(this.vol)); }
    /** Ambient intensities 0..1 from what is on screen. */
    ambient(machines: number, belts: number, wind: number) {
        if (!this.ctx) return; const t = this.ctx.currentTime;
        this.hum!.gain.setTargetAtTime(Math.min(1, machines / 12) * 0.5, t, 0.5);
        this.belt!.gain.setTargetAtTime(Math.min(1, belts / 30) * 0.05, t, 0.4);
        this.wind!.gain.setTargetAtTime(0.03 + wind * 0.05, t, 1);
    }
    private tone(f: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, slide = 0, at = 0, dest?: AudioNode) {
        const c = this.ctx; if (!c) return; const t = c.currentTime + at;
        const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + dur);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(dest || this.sfx); o.start(t); o.stop(t + dur + 0.02);
    }
    private burst(dur: number, f: number, vol: number, type: BiquadFilterType = 'bandpass', at = 0, q = 1) {
        const c = this.ctx; if (!c) return; const t = c.currentTime + at;
        const s = c.createBufferSource(); s.buffer = this.noise; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
        const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        s.connect(fl); fl.connect(g); g.connect(this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.02);
    }
    play(name: string, vol = 1) {
        if (!this.ctx) return;
        switch (name) {
            case 'click': this.tone(1100, 0.05, 'square', 0.04 * vol); break;
            case 'hover': this.tone(1600, 0.03, 'sine', 0.02 * vol); break;
            case 'build': this.burst(0.12, 300, 0.4 * vol, 'lowpass'); this.tone(180, 0.15, 'triangle', 0.15 * vol, -60); this.burst(0.05, 3000, 0.08 * vol, 'highpass', 0.05); break;
            case 'remove': this.tone(500, 0.18, 'square', 0.06 * vol, -350); this.burst(0.15, 900, 0.15 * vol); break;
            case 'mine': this.burst(0.07, 1800 + Math.random() * 800, 0.25 * vol, 'bandpass', 0, 4); this.tone(300 + Math.random() * 80, 0.06, 'triangle', 0.08 * vol); break;
            case 'chop': this.burst(0.09, 700, 0.3 * vol, 'bandpass', 0, 3); this.tone(160, 0.08, 'triangle', 0.1 * vol); break;
            case 'pickup': this.tone(700, 0.06, 'sine', 0.08 * vol, 300); break;
            case 'craft': [660, 880].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.07 * vol, 0, i * 0.07)); break;
            case 'research': [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.4, 'sine', 0.1 * vol, 0, i * 0.09)); break;
            case 'zap': this.burst(0.18, 4000, 0.15 * vol, 'highpass'); this.tone(90, 0.2, 'sawtooth', 0.06 * vol, 40); break;
            case 'shot': this.burst(0.06, 2500, 0.18 * vol, 'bandpass', 0, 1.5); this.tone(120, 0.05, 'square', 0.06 * vol, -40); break;
            case 'laser': this.tone(1800, 0.14, 'sawtooth', 0.05 * vol, -1400); break;
            case 'boom': this.burst(0.7, 220, 0.8 * vol, 'lowpass'); this.tone(60, 0.6, 'sine', 0.4 * vol, -30); break;
            case 'screech': this.tone(900 + Math.random() * 400, 0.25, 'sawtooth', 0.04 * vol, -500); this.burst(0.2, 3000, 0.05 * vol, 'bandpass', 0, 6); break;
            case 'spit': this.burst(0.25, 900, 0.15 * vol, 'bandpass', 0, 2); break;
            case 'hurt': this.tone(200, 0.2, 'square', 0.12 * vol, -120); break;
            case 'alarm': for (let i = 0; i < 3; i++) { this.tone(660, 0.3, 'square', 0.06 * vol, 0, i * 0.6); this.tone(880, 0.3, 'square', 0.06 * vol, 0, i * 0.6 + 0.3); } break;
            case 'error': this.tone(160, 0.15, 'square', 0.07 * vol); this.tone(120, 0.2, 'square', 0.07 * vol, 0, 0.12); break;
            case 'notify': this.tone(880, 0.1, 'sine', 0.06 * vol); this.tone(1320, 0.18, 'sine', 0.06 * vol, 0, 0.09); break;
        }
    }
    /** Generative ambient music: slow minor pads with an occasional bell arpeggio. */
    update() {
        const c = this.ctx; if (!c || !this.musicOn) return;
        const prog = [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59], [40, 47, 52, 55]];
        const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
        while (this.nextNote < c.currentTime + 0.3) {
            const bar = Math.floor(this.step / 8) % 4, st = this.step % 8, t0 = Math.max(0, this.nextNote - c.currentTime);
            if (st === 0) for (const m of prog[bar]) {
                const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter(), t = c.currentTime + t0;
                o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = (Math.random() - 0.5) * 12;
                lp.type = 'lowpass'; lp.frequency.value = 700; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.03, t + 2); g.gain.linearRampToValueAtTime(0, t + 8.2);
                o.connect(lp); lp.connect(g); g.connect(this.music); o.start(t); o.stop(t + 8.4);
            }
            if (Math.random() < 0.35) { const m = prog[bar][Math.floor(Math.random() * 4)] + 24; this.tone(mtof(m), 1.6, 'sine', 0.05, 0, t0, this.music); }
            this.nextNote += 1; this.step++;
        }
    }
}
export const audio = new Audio();
