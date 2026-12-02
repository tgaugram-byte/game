/**
 * Procedural audio on the Web Audio API: every sound and the music are synthesized at runtime,
 * so nothing can fail to download. The context is created on the first user gesture (browser rule).
 *
 * Graph:  sources -> sfxBus ----\
 *         music   -> musicBus --> compressor -> master -> speakers
 *         music lead -> feedback delay (synthwave echo) -> musicBus
 */
export class AudioManager {
    constructor() {
        this.ctx = null; this.sfxOn = true; this.musicOn = true;
        this.playingMusic = false; this.step = 0; this.nextTime = 0;
        this.jetSrc = null;
    }

    init() {
        if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
        const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
        const c = this.ctx = new AC();
        this.master = c.createGain(); this.master.gain.value = 0.9;
        const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
        comp.connect(this.master); this.master.connect(c.destination);
        this.sfx = c.createGain(); this.sfx.gain.value = this.sfxOn ? 0.8 : 0; this.sfx.connect(comp);
        this.music = c.createGain(); this.music.gain.value = this.musicOn ? 0.34 : 0; this.music.connect(comp);
        // echo for the lead line
        this.delay = c.createDelay(1); this.delay.delayTime.value = 0.375;
        const fb = c.createGain(); fb.gain.value = 0.35; const dl = c.createBiquadFilter(); dl.type = 'lowpass'; dl.frequency.value = 2400;
        this.delay.connect(dl); dl.connect(fb); fb.connect(this.delay); dl.connect(this.music);
        // ducking bus for pads/bass (kick "pumps" them like a sidechain compressor)
        this.duck = c.createGain(); this.duck.connect(this.music);
        const n = c.createBuffer(1, c.sampleRate, c.sampleRate), d = n.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = n;
    }
    setSfx(on) { this.sfxOn = on; if (this.sfx) this.sfx.gain.value = on ? 0.8 : 0; }
    setMusic(on) { this.musicOn = on; if (this.music) this.music.gain.value = on ? 0.34 : 0; }

    // ---------------------------------------------------------------- primitives
    tone(f, dur, { type = 'sine', vol = 0.2, slide = 0, at = 0, dest = this.sfx, attack = 0.005 } = {}) {
        if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at;
        const o = c.createOscillator(), g = c.createGain(); o.type = type;
        o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(25, f + slide), t + dur);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.03);
    }
    noise(dur, { f = 1000, q = 1, vol = 0.2, type = 'bandpass', at = 0, dest = this.sfx, sweep = 0 } = {}) {
        if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at;
        const s = c.createBufferSource(); s.buffer = this.noiseBuf;
        const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); fl.Q.value = q;
        if (sweep) fl.frequency.exponentialRampToValueAtTime(Math.max(40, f + sweep), t + dur);
        const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        s.connect(fl); fl.connect(g); g.connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.03);
    }

    // ---------------------------------------------------------------- effects
    swipe() { this.noise(0.12, { f: 1800, sweep: 2400, q: 0.7, vol: 0.1 }); }
    jump() { this.tone(260, 0.22, { type: 'triangle', vol: 0.16, slide: 520 }); this.noise(0.14, { f: 2500, vol: 0.05, type: 'highpass' }); }
    superJump() { this.tone(200, 0.4, { type: 'square', vol: 0.09, slide: 900 }); this.tone(300, 0.4, { type: 'triangle', vol: 0.12, slide: 1200 }); }
    land(h = 1) { this.noise(0.12, { f: 260, type: 'lowpass', vol: 0.12 + 0.12 * Math.min(1, h) }); }
    roll() { this.noise(0.3, { f: 600, sweep: -400, type: 'lowpass', vol: 0.2 }); }
    /** Coin "ding": pitch climbs one semitone per coin in a combo (capped at two octaves). */
    coin(combo) {
        const k = Math.min(combo, 24), f = 988 * Math.pow(2, k / 12);
        this.tone(f, 0.09, { type: 'square', vol: 0.045 }); this.tone(f * 1.5, 0.16, { type: 'square', vol: 0.035, at: 0.045 });
    }
    power() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.16, { type: 'square', vol: 0.06, at: i * 0.05 })); }
    crash() { this.noise(0.6, { f: 380, type: 'lowpass', vol: 0.6 }); this.tone(130, 0.5, { type: 'sawtooth', vol: 0.22, slide: -80 }); this.noise(0.25, { f: 3000, type: 'highpass', vol: 0.15 }); }
    stumble() { this.noise(0.22, { f: 700, type: 'lowpass', vol: 0.35 }); this.tone(220, 0.22, { type: 'square', vol: 0.1, slide: -90 }); }
    board() { this.tone(380, 0.35, { type: 'sawtooth', vol: 0.08, slide: 700 }); this.noise(0.35, { f: 3500, vol: 0.06 }); }
    boardBreak() { this.noise(0.4, { f: 1600, vol: 0.4 }); this.tone(700, 0.35, { type: 'square', vol: 0.09, slide: -500 }); }
    horn(vol = 1) { this.tone(233, 0.9, { type: 'sawtooth', vol: 0.08 * vol, attack: 0.04 }); this.tone(294, 0.9, { type: 'sawtooth', vol: 0.06 * vol, attack: 0.04 }); }
    whistle() { this.tone(2200, 0.22, { type: 'square', vol: 0.05 }); this.tone(2200, 0.4, { type: 'square', vol: 0.05, at: 0.28 }); }
    bark() { this.tone(560, 0.09, { type: 'sawtooth', vol: 0.12, slide: -280 }); this.tone(500, 0.11, { type: 'sawtooth', vol: 0.12, slide: -260, at: 0.17 }); }
    click() { this.tone(900, 0.05, { type: 'square', vol: 0.05 }); }
    /** Continuous rocket roar while the jetpack is on. */
    jet(on) {
        if (!this.ctx) return;
        if (on && !this.jetSrc) {
            const c = this.ctx, s = c.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
            const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.6;
            const g = c.createGain(); g.gain.value = 0; g.gain.linearRampToValueAtTime(0.22, c.currentTime + 0.3);
            s.connect(f); f.connect(g); g.connect(this.sfx); s.start(); this.jetSrc = { s, g };
        } else if (!on && this.jetSrc) {
            const { s, g } = this.jetSrc, t = this.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.3); s.stop(t + 0.35); this.jetSrc = null;
        }
    }

    // ---------------------------------------------------------------- music: 120 bpm synthwave loop (own composition)
    startMusic() { if (!this.ctx) return; this.playingMusic = true; this.nextTime = this.ctx.currentTime + 0.05; this.step = 0; }
    stopMusic() { this.playingMusic = false; }
    /** Look-ahead scheduler: call every frame, schedules the next ~150 ms of 16th notes. */
    update() {
        if (!this.ctx || !this.playingMusic) return;
        const c = this.ctx, s16 = 60 / 120 / 4;
        // Am - F - C - G (MIDI roots), chord tones for the arpeggio
        const prog = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
        const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
        while (this.nextTime < c.currentTime + 0.15) {
            const t = Math.max(0, this.nextTime - c.currentTime), st = this.step % 16, bar = Math.floor(this.step / 16) % 4, ch = prog[bar];
            if (st % 4 === 0) { // kick + duck
                this.tone(140, 0.22, { vol: 0.5, slide: -100, at: t, dest: this.music });
                const g = this.duck.gain, tt = c.currentTime + t; g.setValueAtTime(0.35, tt); g.linearRampToValueAtTime(1, tt + 0.22);
            }
            if (st === 4 || st === 12) { this.noise(0.18, { f: 1900, q: 0.8, vol: 0.18, at: t, dest: this.music }); this.tone(220, 0.08, { type: 'triangle', vol: 0.08, at: t, dest: this.music }); }
            if (st % 2 === 1) this.noise(0.04, { f: 9000, type: 'highpass', vol: 0.06, at: t, dest: this.music });
            if (st % 2 === 0) { // bass: root, octave bounce
                const m = ch[0] - 24 + (st % 4 === 2 ? 12 : 0);
                this.tone(mtof(m), s16 * 1.8, { type: 'sawtooth', vol: 0.09, at: t, dest: this.duck });
            }
            if (st === 0) for (const m of ch) for (const det of [-6, 6]) { // pad
                const o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter(), tt = c.currentTime + t;
                o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det; lp.type = 'lowpass'; lp.frequency.value = 1200;
                g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(0.018, tt + 0.3); g.gain.linearRampToValueAtTime(0, tt + s16 * 16);
                o.connect(lp); lp.connect(g); g.connect(this.duck); o.start(tt); o.stop(tt + s16 * 16 + 0.05);
            }
            if (st % 2 === 0 && bar % 2 === 1 || st % 4 === 0) { // lead arpeggio through the echo
                const m = ch[(st / 2) % 3 | 0] + 12 + (st >= 8 ? 12 : 0);
                this.tone(mtof(m), s16 * 1.5, { type: 'square', vol: 0.025, at: t, dest: this.delay });
                this.tone(mtof(m), s16 * 1.5, { type: 'square', vol: 0.03, at: t, dest: this.music });
            }
            this.nextTime += s16; this.step++;
        }
    }
}
