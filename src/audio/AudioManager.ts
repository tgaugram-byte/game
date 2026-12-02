import { bus } from '../core/EventBus';
import type { Acoustic } from '../level/LevelData';

/**
 * Procedural Web Audio (docs/AUDIO_DESIGN.md). Every sound is synthesised at runtime: no third-party audio files.
 * Buses: sfx / ambience -> dry + room reverb -> compressor -> master.
 */
export class AudioManager {
    ctx!: AudioContext;
    private master!: GainNode;
    private sfx!: GainNode;
    private amb!: GainNode;
    private reverb!: ConvolverNode;
    private wet!: GainNode;
    private noise!: AudioBuffer;
    private irCache = new Map<Acoustic, AudioBuffer>();
    private clockPan?: PannerNode;
    ready = false;
    volume = 0.9;

    start() {
        if (this.ready) return;
        const Ctx = window.AudioContext || (window as any).webkitAudioContext;
        this.ctx = new Ctx();
        void this.ctx.resume();
        const c = this.ctx;
        const comp = c.createDynamicsCompressor();
        comp.threshold.value = -14; comp.ratio.value = 4;
        this.master = c.createGain(); this.master.gain.value = this.volume;
        comp.connect(this.master); this.master.connect(c.destination);
        this.sfx = c.createGain(); this.sfx.connect(comp);
        this.amb = c.createGain(); this.amb.gain.value = 0.8; this.amb.connect(comp);
        this.reverb = c.createConvolver(); this.wet = c.createGain(); this.wet.gain.value = 0.55;
        this.sfx.connect(this.reverb); this.reverb.connect(this.wet); this.wet.connect(comp);
        const len = c.sampleRate * 2;
        this.noise = c.createBuffer(1, len, c.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.setAcoustic('soft');
        this.startAmbience();
        this.ready = true;
        bus.on('player:footstep', e => this.footstep(e.surface, e.mode));
        bus.on('door:state', e => this.doorCreak(e.open, e.speed, e.pos));
        bus.on('door:locked', e => this.rattle(e.pos));
        bus.on('sfx', e => this.play(e.name, e.pos, e.gain));
        document.addEventListener('visibilitychange', () => { if (document.hidden) void c.suspend(); else void c.resume(); });
    }

    setVolume(v: number) { this.volume = v; if (this.master) this.master.gain.value = v; }

    setAcoustic(a: Acoustic) {
        if (!this.ctx) return;
        const rt: Record<Acoustic, [number, number]> = { soft: [0.35, 0.25], hard: [0.6, 0.35], tile: [0.9, 0.5], corridor: [0.7, 0.4], basement: [1.2, 0.5], cistern: [2.5, 0.6], dead: [0.1, 0.05], closet: [0.15, 0.1] };
        let ir = this.irCache.get(a);
        if (!ir) {
            const [t, bright] = rt[a];
            const n = Math.max(1, Math.floor(this.ctx.sampleRate * t));
            ir = this.ctx.createBuffer(2, n, this.ctx.sampleRate);
            for (let ch = 0; ch < 2; ch++) {
                const data = ir.getChannelData(ch);
                let lp = 0;
                for (let i = 0; i < n; i++) {
                    const env = Math.pow(1 - i / n, 3.2);
                    lp += (Math.random() * 2 - 1 - lp) * (bright * (1 - i / n) + 0.04);
                    data[i] = lp * env;
                }
            }
            this.irCache.set(a, ir);
        }
        this.reverb.buffer = ir;
        this.wet.gain.setTargetAtTime(a === 'dead' ? 0.05 : a === 'cistern' ? 0.8 : 0.5, this.ctx.currentTime, 0.2);
    }

    /** Listener follows the camera. */
    setListener(p: { x: number; y: number; z: number }, fwd: { x: number; y: number; z: number }) {
        if (!this.ready) return;
        const l = this.ctx.listener as any;
        const t = this.ctx.currentTime;
        if (l.positionX) {
            l.positionX.setTargetAtTime(p.x, t, 0.02); l.positionY.setTargetAtTime(p.y, t, 0.02); l.positionZ.setTargetAtTime(p.z, t, 0.02);
            l.forwardX.setTargetAtTime(fwd.x, t, 0.02); l.forwardY.setTargetAtTime(fwd.y, t, 0.02); l.forwardZ.setTargetAtTime(fwd.z, t, 0.02);
            l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
        } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(fwd.x, fwd.y, fwd.z, 0, 1, 0); }
    }

    private panner(pos: [number, number, number], ref = 1.2) {
        const p = this.ctx.createPanner();
        p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.maxDistance = 30; p.rolloffFactor = 1.3;
        p.positionX.value = pos[0]; p.positionY.value = pos[1]; p.positionZ.value = pos[2];
        p.connect(this.sfx);
        return p;
    }

    private burst(dest: AudioNode, dur: number, f: number, q: number, gain: number, type: BiquadFilterType = 'bandpass', delay = 0) {
        const c = this.ctx, t = c.currentTime + delay;
        const src = c.createBufferSource(); src.buffer = this.noise; src.playbackRate.value = 0.8 + Math.random() * 0.4;
        const flt = c.createBiquadFilter(); flt.type = type; flt.frequency.value = f; flt.Q.value = q;
        const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(flt); flt.connect(g); g.connect(dest);
        src.start(t, Math.random() * 1.5, dur + 0.05);
    }

    private thump(dest: AudioNode, f: number, dur: number, gain: number, delay = 0) {
        const c = this.ctx, t = c.currentTime + delay;
        const o = c.createOscillator(); o.frequency.setValueAtTime(f * 1.6, t); o.frequency.exponentialRampToValueAtTime(f, t + dur * 0.6);
        const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
    }

    footstep(surface: string, mode: string) {
        if (!this.ready) return;
        const m = mode === 'run' ? 1.5 : mode === 'crouch' ? 0.35 : 0.85;
        const v = 0.9 + Math.random() * 0.2;
        switch (surface) {
            case 'carpet': this.burst(this.sfx, 0.09, 500 * v, 0.8, 0.12 * m, 'lowpass'); this.thump(this.sfx, 70, 0.07, 0.12 * m); break;
            case 'tile': this.burst(this.sfx, 0.06, 2600 * v, 1.2, 0.22 * m); this.thump(this.sfx, 120, 0.05, 0.12 * m); break;
            case 'concrete': this.burst(this.sfx, 0.08, 1500 * v, 0.9, 0.2 * m); this.thump(this.sfx, 85, 0.07, 0.14 * m); break;
            case 'water': this.burst(this.sfx, 0.22, 900 * v, 0.7, 0.25 * m); this.burst(this.sfx, 0.15, 2400 * v, 2, 0.08 * m, 'bandpass', 0.05); break;
            case 'wood_creaky':
                this.burst(this.sfx, 0.09, 900 * v, 1, 0.2 * m); this.thump(this.sfx, 75, 0.09, 0.2 * m);
                if (Math.random() < 0.35) this.creak(this.sfx, 0.25 + Math.random() * 0.25, 0.06 * m);
                break;
            default: this.burst(this.sfx, 0.08, 1000 * v, 1, 0.18 * m); this.thump(this.sfx, 80, 0.08, 0.18 * m);
        }
    }

    private creak(dest: AudioNode, dur: number, gain: number, delay = 0) {
        const c = this.ctx, t = c.currentTime + delay;
        const o = c.createOscillator(); o.type = 'sawtooth';
        const base = 140 + Math.random() * 160;
        o.frequency.setValueAtTime(base, t);
        o.frequency.linearRampToValueAtTime(base * (0.7 + Math.random() * 0.8), t + dur);
        const lfo = c.createOscillator(); lfo.frequency.value = 18 + Math.random() * 25;
        const lg = c.createGain(); lg.gain.value = base * 0.25; lfo.connect(lg); lg.connect(o.frequency);
        const flt = c.createBiquadFilter(); flt.type = 'bandpass'; flt.frequency.value = 900; flt.Q.value = 3;
        const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.04); g.gain.linearRampToValueAtTime(0, t + dur);
        o.connect(flt); flt.connect(g); g.connect(dest);
        o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
    }

    doorCreak(open: boolean, speed: string, pos: [number, number, number]) {
        if (!this.ready) return;
        const p = this.panner(pos);
        const g = speed === 'slow' ? 0.05 : speed === 'fast' ? 0.25 : 0.14;
        if (open) { this.burst(p, 0.05, 2000, 2, 0.25); this.creak(p, speed === 'slow' ? 1.6 : 0.8, g, 0.03); }
        else this.creak(p, 0.5, g * 0.6);
    }

    rattle(pos: [number, number, number]) {
        if (!this.ready) return;
        const p = this.panner(pos);
        for (let i = 0; i < 3; i++) { this.burst(p, 0.04, 3000, 4, 0.25, 'bandpass', i * 0.09); this.thump(p, 160, 0.05, 0.15, i * 0.09); }
    }

    private hum?: { pan: PannerNode; gain: GainNode };
    private tension?: { gain: GainNode; beat: number; next: number };

    /** Valve hum of Orrin's hearing amplifier: always on, positional. Louder when he "listens". */
    updateEnemy(pos: { x: number; y: number; z: number }, listening: boolean, tension: number, occluded: boolean) {
        if (!this.ready) return;
        const c = this.ctx, t = c.currentTime;
        if (!this.hum) {
            const pan = this.panner([pos.x, pos.y, pos.z], 1.0); pan.rolloffFactor = 1.8; pan.maxDistance = 12;
            const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000; lp.connect(pan);
            const gain = c.createGain(); gain.gain.value = 0.05; gain.connect(lp);
            for (const [f, g] of [[50, 1], [100, 0.6], [150, 0.35], [250, 0.15]] as const) {
                const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f * (1 + Math.random() * 0.003);
                const og = c.createGain(); og.gain.value = g; o.connect(og); og.connect(gain); o.start();
            }
            const hiss = c.createBufferSource(); hiss.buffer = this.noise; hiss.loop = true;
            const hf = c.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 5000; hf.Q.value = 0.7;
            const hg = c.createGain(); hg.gain.value = 0.12; hiss.connect(hf); hf.connect(hg); hg.connect(gain); hiss.start();
            this.hum = { pan, gain };
            (this.hum as any).lp = lp;
            // tension bed: low pulsing drone + heartbeat
            const tg = c.createGain(); tg.gain.value = 0; tg.connect(this.amb);
            for (const f of [41.2, 43.7, 61.7]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const lp2 = c.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 160; o.connect(lp2); lp2.connect(tg); o.start(); }
            this.tension = { gain: tg, beat: 0, next: 0 };
        }
        this.hum.pan.positionX.setTargetAtTime(pos.x, t, 0.05); this.hum.pan.positionY.setTargetAtTime(pos.y + 1.4, t, 0.05); this.hum.pan.positionZ.setTargetAtTime(pos.z, t, 0.05);
        this.hum.gain.gain.setTargetAtTime(listening ? 0.12 : 0.05, t, 0.3);
        (this.hum as any).lp.frequency.setTargetAtTime(occluded ? 700 : 3500, t, 0.15);
        const T = this.tension!;
        T.gain.gain.setTargetAtTime(Math.max(0, tension - 0.15) * 0.22, t, 0.6);
        if (tension > 0.35 && t > T.next) {
            const rate = 0.95 - tension * 0.45;
            this.thump(this.amb, 48, 0.18, 0.25 * tension); this.thump(this.amb, 44, 0.16, 0.18 * tension, 0.17);
            T.next = t + rate;
        }
    }

    /** Struck pipe: inharmonic metallic partials with a long ring. i = 0 (thick, low) .. 4 (thin, high). */
    pipe(i: number, pos: [number, number, number]) {
        if (!this.ready) return;
        const c = this.ctx, t = c.currentTime, dest = this.panner(pos, 1.5);
        const f0 = [196, 233, 277, 330, 392][i];
        for (const [r, g] of [[1, 0.22], [2.76, 0.09], [5.4, 0.05], [8.9, 0.025]] as const) {
            const o = c.createOscillator(); o.frequency.value = f0 * r;
            const gg = c.createGain(); gg.gain.setValueAtTime(g, t); gg.gain.exponentialRampToValueAtTime(0.0001, t + 2.8 / Math.sqrt(r));
            o.connect(gg); gg.connect(dest); o.start(t); o.stop(t + 3);
        }
        this.burst(dest, 0.03, 3000, 2, 0.3);
    }

    /** Music box: plucked high notes. notes = pitch steps 0..4. */
    melody(notes: number[], pos: [number, number, number]) {
        if (!this.ready) return;
        const c = this.ctx, dest = this.panner(pos, 1.2);
        const scale = [784, 880, 988, 1175, 1319];
        notes.forEach((n, k) => {
            const t = c.currentTime + 0.4 + k * 0.48;
            for (const [r, g] of [[1, 0.12], [3, 0.03], [5.04, 0.012]] as const) {
                const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = scale[4 - n] * r;
                const gg = c.createGain(); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(g, t + 0.004); gg.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
                o.connect(gg); gg.connect(dest); o.start(t); o.stop(t + 1.3);
            }
        });
    }

    play(name: string, pos?: [number, number, number], gain = 1) {
        if (!this.ready) return;
        const dest: AudioNode = pos ? this.panner(pos) : this.sfx;
        if (name.startsWith('orrin_step:')) {
            // felt slippers: soft, but the floor still gives him away
            const surf = name.slice(11), g = 0.16 * gain;
            if (surf === 'tile') { this.burst(dest, 0.07, 1900, 1, g * 1.2); this.thump(dest, 90, 0.06, g * 0.6); }
            else if (surf === 'carpet') { this.burst(dest, 0.1, 380, 0.8, g * 0.6, 'lowpass'); }
            else if (surf === 'concrete') { this.burst(dest, 0.09, 1200, 0.8, g * 1.1); this.thump(dest, 70, 0.08, g * 0.8); }
            else if (surf === 'water') { this.burst(dest, 0.25, 800, 0.7, g * 1.5); }
            else { this.burst(dest, 0.1, 650, 0.8, g, 'lowpass'); this.thump(dest, 62, 0.1, g * 0.9); if (surf === 'wood_creaky' && Math.random() < 0.5) this.creak(dest, 0.45, 0.07 * gain); }
            return;
        }
        switch (name) {
            case 'whisper': {
                // breathy, syllable-like noise bursts
                for (let i = 0; i < 6 + Math.floor(Math.random() * 5); i++) this.burst(dest, 0.08 + Math.random() * 0.12, 1800 + Math.random() * 2600, 4, 0.05 * gain, 'bandpass', i * (0.11 + Math.random() * 0.06));
                break;
            }
            case 'door_close': this.thump(dest, 60, 0.25, 0.35 * gain); this.burst(dest, 0.1, 600, 1, 0.2 * gain, 'lowpass'); break;
            case 'pickup': this.burst(dest, 0.05, 3500, 3, 0.15 * gain); this.thump(dest, 300, 0.04, 0.05 * gain, 0.03); break;
            case 'paper': this.burst(dest, 0.25, 4000, 0.6, 0.12 * gain, 'highpass'); break;
            case 'unlock': for (let i = 0; i < 2; i++) { this.burst(dest, 0.03, 2500, 5, 0.3 * gain, 'bandpass', i * 0.12); this.thump(dest, 200, 0.05, 0.15, i * 0.12); } break;
            case 'furniture': this.burst(dest, 0.9, 300, 0.5, 0.35 * gain, 'lowpass'); this.creak(dest, 0.9, 0.08 * gain); break;
            case 'switch': this.burst(dest, 0.02, 4000, 2, 0.3 * gain); break;
            case 'power_on': this.thump(dest, 45, 0.6, 0.5 * gain); this.burst(dest, 0.4, 200, 0.5, 0.2 * gain, 'lowpass'); break;
            case 'orrin_step': this.burst(dest, 0.12, 500, 0.7, 0.16 * gain, 'lowpass'); this.thump(dest, 60, 0.1, 0.14 * gain); break;
            case 'orrin_step_run': this.burst(dest, 0.12, 700, 0.7, 0.3 * gain, 'lowpass'); this.thump(dest, 55, 0.12, 0.3 * gain); break;
            case 'orrin_alert': this.burst(dest, 0.5, 1800, 6, 0.06 * gain, 'bandpass'); this.burst(dest, 0.6, 600, 2, 0.05 * gain, 'bandpass', 0.15); break;
            case 'chase_start': {
                const c = this.ctx, t = c.currentTime;
                for (const f of [55, 58.3, 82.4, 116.5]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.06, t + 1.4); const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6); const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; o.connect(lp); lp.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 1.7); }
                break;
            }
            case 'caught': this.burst(dest, 1.2, 300, 0.5, 0.6 * gain, 'lowpass'); this.thump(dest, 35, 1.0, 0.7 * gain); break;
            case 'bolt': for (let i = 0; i < 3; i++) { this.thump(dest, 90 - i * 10, 0.2, 0.4, i * 0.35); this.burst(dest, 0.25, 900, 1, 0.3, 'lowpass', i * 0.35); } break;
            case 'glass': for (let i = 0; i < 5; i++) this.burst(dest, 0.06 + Math.random() * 0.08, 4000 + Math.random() * 3000, 3, 0.25 * gain, 'bandpass', i * 0.025); break;
            case 'hatch': this.thump(dest, 70, 0.3, 0.4 * gain); this.creak(dest, 0.7, 0.1 * gain, 0.05); this.burst(dest, 0.5, 500, 0.6, 0.15 * gain, 'lowpass', 0.2); break;
            // ---------------- haunting (src/game/Haunting.ts) ----------------
            case 'sting': {
                // dissonant string-like cluster that tears in, plus a sub hit and a hiss
                const c = this.ctx, t = c.currentTime;
                for (const f of [466, 494, 554, 587, 932, 988]) {
                    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.03, t + 1.4);
                    const lfo = c.createOscillator(); lfo.frequency.value = 6 + Math.random() * 3; const lg = c.createGain(); lg.gain.value = f * 0.012; lfo.connect(lg); lg.connect(o.frequency); lfo.start(t); lfo.stop(t + 1.8);
                    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(6000, t); lp.frequency.exponentialRampToValueAtTime(900, t + 1.6);
                    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.045 * gain, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.7);
                    o.connect(lp); lp.connect(g); g.connect(this.sfx); o.start(t); o.stop(t + 1.8);
                }
                this.thump(this.sfx, 38, 0.9, 0.8 * gain); this.burst(this.sfx, 0.6, 5000, 0.5, 0.18 * gain, 'highpass');
                break;
            }
            case 'sting_soft': {
                // reversed swell that cuts off dead, then a low knock
                const c = this.ctx, t = c.currentTime;
                const src = c.createBufferSource(); src.buffer = this.noise;
                const hp = c.createBiquadFilter(); hp.type = 'bandpass'; hp.Q.value = 0.6; hp.frequency.setValueAtTime(800, t); hp.frequency.exponentialRampToValueAtTime(5000, t + 1.1);
                const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25 * gain, t + 1.1); g.gain.setValueAtTime(0, t + 1.11);
                src.connect(hp); hp.connect(g); g.connect(this.sfx); src.start(t); src.stop(t + 1.2);
                for (const f of [220, 233]) this.tone(this.sfx, 'sine', f, f * 0.98, t + 1.1, 1.4, 0.06 * gain, 0.01);
                this.thump(this.sfx, 45, 0.5, 0.5 * gain, 1.1);
                break;
            }
            case 'knock': for (let i = 0; i < 3; i++) { this.thump(dest, 120, 0.07, 0.55 * gain, i * 0.34); this.burst(dest, 0.05, 900, 1, 0.3 * gain, 'lowpass', i * 0.34); } break;
            case 'knock_fast': for (let i = 0; i < 7; i++) { this.thump(dest, 110 + Math.random() * 20, 0.06, 0.6 * gain, i * 0.13); this.burst(dest, 0.04, 1000, 1, 0.35 * gain, 'lowpass', i * 0.13); } break;
            case 'slam': this.thump(dest, 52, 0.45, 1.0 * gain); this.thump(dest, 140, 0.08, 0.5 * gain); this.burst(dest, 0.35, 500, 0.6, 0.5 * gain, 'lowpass'); this.burst(dest, 0.08, 3000, 1, 0.15 * gain, 'bandpass', 0.02); break;
            case 'laugh': {
                // a small child giggling: pitched, breathy syllables through a vowel formant
                const c = this.ctx, t0 = c.currentTime;
                const n = 5 + Math.floor(Math.random() * 3), base = 430 + Math.random() * 60;
                const form = c.createBiquadFilter(); form.type = 'bandpass'; form.frequency.value = 1400; form.Q.value = 1.6; form.connect(dest);
                for (let i = 0; i < n; i++) {
                    const t = t0 + i * (0.13 + Math.random() * 0.03), f = base * (1 - i * 0.025);
                    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 1.12, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.08);
                    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09 * gain, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);
                    o.connect(g); g.connect(form); o.start(t); o.stop(t + 0.13);
                    this.burst(dest, 0.07, 3000, 1.5, 0.03 * gain, 'bandpass', t - t0);
                }
                break;
            }
            case 'breath': {
                // slow, heavy breathing right there (in, out, in, out)
                for (let i = 0; i < 2; i++) {
                    this.swell(dest, 1500, 0.9, 1.0, 0.16 * gain, i * 2.6);
                    this.swell(dest, 700, 0.7, 1.3, 0.2 * gain, i * 2.6 + 1.1);
                }
                break;
            }
            case 'static': {
                const c = this.ctx, t = c.currentTime;
                const src = c.createBufferSource(); src.buffer = this.noise; src.loop = true;
                const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.5;
                const g = c.createGain(); g.gain.setValueAtTime(0, t);
                for (let k = 0; k < 40; k++) g.gain.setValueAtTime((Math.random() < 0.7 ? 0.12 : 0.03) * gain, t + k * 0.06);
                g.gain.setValueAtTime(0, t + 2.5);
                src.connect(bp); bp.connect(g); g.connect(dest); src.start(t); src.stop(t + 2.6);
                for (let k = 0; k < 3; k++) this.tone(dest, 'square', 180 + k * 7, 160, t + 0.6 + k * 0.5, 0.25, 0.012 * gain, 0.05); // a voice buried in it
                break;
            }
            case 'thud_fall': {
                this.thump(dest, 95, 0.14, 0.6 * gain); this.burst(dest, 0.05, 2200, 1.2, 0.25 * gain);
                for (let i = 0; i < 6; i++) this.burst(dest, 0.06, 1400 - i * 120, 2, (0.12 - i * 0.015) * gain, 'bandpass', 0.25 + i * (0.14 + i * 0.02)); // rolling away
                break;
            }
            case 'chime': {
                const c = this.ctx, t = c.currentTime;
                for (const [r, g0] of [[1, 0.12], [2.01, 0.06], [2.98, 0.04], [4.16, 0.025], [5.43, 0.012]] as const) this.tone(dest, 'sine', 147 * r, 147 * r, t, 3.2 / Math.sqrt(r), g0 * gain, 0.004);
                break;
            }
            case 'scratch': for (let i = 0; i < 9; i++) this.burst(dest, 0.12 + Math.random() * 0.15, 2500 + Math.random() * 2500, 6, 0.07 * gain, 'bandpass', i * 0.19 + Math.random() * 0.05); break;
            case 'heartbeat': this.thump(this.sfx, 52, 0.16, 0.45 * gain); this.thump(this.sfx, 46, 0.14, 0.32 * gain, 0.17); break;
            case 'whoosh': {
                const c = this.ctx, t = c.currentTime;
                const src = c.createBufferSource(); src.buffer = this.noise;
                const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2; bp.frequency.setValueAtTime(250, t); bp.frequency.exponentialRampToValueAtTime(1600, t + 0.25); bp.frequency.exponentialRampToValueAtTime(300, t + 0.6);
                const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35 * gain, t + 0.22); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
                src.connect(bp); bp.connect(g); g.connect(dest); src.start(t); src.stop(t + 0.7);
                break;
            }
            case 'drip': { const t = this.ctx.currentTime; this.tone(dest, 'sine', 1900, 700, t, 0.08, 0.06 * gain, 0.002); break; }
            case 'wet_step': this.burst(dest, 0.12, 700, 0.8, 0.22 * gain, 'lowpass'); this.burst(dest, 0.05, 2600, 2, 0.06 * gain, 'bandpass', 0.04); break;
            case 'cry': {
                // a woman sobbing somewhere far away
                const c = this.ctx, t0 = c.currentTime;
                const form = c.createBiquadFilter(); form.type = 'bandpass'; form.frequency.value = 900; form.Q.value = 2; form.connect(dest);
                for (let i = 0; i < 4; i++) {
                    const t = t0 + i * 0.9 + Math.random() * 0.2, f = 370 - i * 12;
                    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f * 1.15, t); o.frequency.exponentialRampToValueAtTime(f * 0.8, t + 0.6);
                    const vib = c.createOscillator(); vib.frequency.value = 7; const vg = c.createGain(); vg.gain.value = 9; vib.connect(vg); vg.connect(o.frequency);
                    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 * gain, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
                    o.connect(g); g.connect(form); o.start(t); o.stop(t + 0.75); vib.start(t); vib.stop(t + 0.75);
                    this.swell(dest, 1200, 0.25, 0.3, 0.05 * gain, t - t0 + 0.65);
                }
                break;
            }
            case 'scream_far': {
                const c = this.ctx, t = c.currentTime;
                const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1300; lp.connect(dest);
                for (const r of [1, 1.5, 2.02]) {
                    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(520 * r, t); o.frequency.linearRampToValueAtTime(820 * r, t + 0.35); o.frequency.exponentialRampToValueAtTime(430 * r, t + 1.5);
                    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05 * gain / r, t + 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
                    o.connect(g); g.connect(lp); o.start(t); o.stop(t + 1.7);
                }
                break;
            }
            case 'hum_song': {
                // a child humming the music-box tune, off key
                const c = this.ctx, t0 = c.currentTime;
                const form = c.createBiquadFilter(); form.type = 'bandpass'; form.frequency.value = 700; form.Q.value = 1.2; form.connect(dest);
                [392, 440, 494, 587, 494, 440, 392, 330].forEach((f, i) => this.tone(form, 'triangle', f * (1 + (Math.random() - 0.5) * 0.02), f * 0.99, t0 + i * 0.42, 0.45, 0.08 * gain, 0.06));
                break;
            }
            case 'flicker_buzz': for (let i = 0; i < 6; i++) this.burst(dest, 0.04 + Math.random() * 0.05, 120, 3, 0.18 * gain, 'bandpass', i * 0.09 + Math.random() * 0.04); break;
            case 'beep': { const c = this.ctx, t = c.currentTime; const o = c.createOscillator(); o.frequency.value = 1200; const g = c.createGain(); g.gain.setValueAtTime(0.08 * gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12); o.connect(g); g.connect(dest); o.start(t); o.stop(t + 0.15); break; }
        }
    }

    /** Single oscillator note with a pitch glide and an attack/decay envelope. */
    private tone(dest: AudioNode, type: OscillatorType, f0: number, f1: number, t: number, dur: number, gain: number, attack = 0.01) {
        const c = this.ctx, o = c.createOscillator(); o.type = type;
        o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
        const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
    }

    /** Filtered noise that rises and falls (breath, sob, air). */
    private swell(dest: AudioNode, f: number, rise: number, fall: number, gain: number, delay = 0) {
        const c = this.ctx, t = c.currentTime + delay;
        const src = c.createBufferSource(); src.buffer = this.noise;
        const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 0.8;
        const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + rise); g.gain.exponentialRampToValueAtTime(0.0001, t + rise + fall);
        src.connect(bp); bp.connect(g); g.connect(dest); src.start(t); src.stop(t + rise + fall + 0.05);
    }

    /** Wind + house drone + grandfather-clock tick in the hall. */
    private startAmbience() {
        const c = this.ctx;
        const wind = c.createBufferSource(); wind.buffer = this.noise; wind.loop = true;
        const wf = c.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 380; wf.Q.value = 0.8;
        const wg = c.createGain(); wg.gain.value = 0.05;
        const lfo = c.createOscillator(); lfo.frequency.value = 0.07; const lg = c.createGain(); lg.gain.value = 0.035; lfo.connect(lg); lg.connect(wg.gain);
        const lfo2 = c.createOscillator(); lfo2.frequency.value = 0.11; const lg2 = c.createGain(); lg2.gain.value = 180; lfo2.connect(lg2); lg2.connect(wf.frequency);
        wind.connect(wf); wf.connect(wg); wg.connect(this.amb); wind.start(); lfo.start(); lfo2.start();
        for (const [f, g] of [[55, 0.018], [82.4, 0.01], [110.5, 0.006]] as const) {
            const o = c.createOscillator(); o.frequency.value = f;
            const og = c.createGain(); og.gain.value = g; o.connect(og); og.connect(this.amb); o.start();
        }
        this.clockPan = this.panner([7.65, 1.6, 0.35], 1.0);
        let tick = 0;
        setInterval(() => {
            if (c.state !== 'running') return;
            tick ^= 1;
            this.burst(this.clockPan!, 0.03, tick ? 3200 : 2600, 6, 0.12);
            this.thump(this.clockPan!, tick ? 900 : 760, 0.02, 0.03);
        }, 1000);
        // occasional house settling creaks
        setInterval(() => {
            if (c.state !== 'running' || Math.random() > 0.4) return;
            const p = this.panner([Math.random() * 18, Math.random() * 6 - 1, Math.random() * 13], 2);
            this.creak(p, 0.4 + Math.random() * 0.8, 0.03 + Math.random() * 0.04);
        }, 9000);
    }
}
