/**
 * Procedural / synthesized audio engine built directly on the Web Audio API.
 *
 * NOTE ON ASSETS: this build does not ship licensed recorded sound effects or
 * composed music tracks (none were available to source under an acceptable
 * license within this environment). Every sound below is synthesized at
 * runtime from oscillators/filtered noise so the game is never silent and
 * every interaction has real audio feedback, but it is explicitly a
 * placeholder layer — see ASSET_MANIFEST.md for what a production pass
 * should replace it with.
 *
 * Handles: master/music/sfx volume busses, one-shot SFX (footsteps per
 * surface, chopping, mining, crafting, pickups, UI), looping ambient beds
 * (ocean, wind, jungle, night), and a simple adaptive music pad. All audio
 * is created lazily after the first user gesture to respect browser
 * autoplay restrictions.
 */
export class AudioManager {
    private ctx: AudioContext | null = null;
    private masterGain!: GainNode;
    private musicGain!: GainNode;
    private sfxGain!: GainNode;
    private ambientGain!: GainNode;
    private started = false;

    private ambientNodes: { stop: () => void }[] = [];
    private musicNodes: { stop: () => void }[] = [];
    private noiseBuffer: AudioBuffer | null = null;

    public ensureStarted(): void {
        if (this.started) return;
        this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.8;
        this.masterGain.connect(this.ctx.destination);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.5;
        this.musicGain.connect(this.masterGain);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.9;
        this.sfxGain.connect(this.masterGain);

        this.ambientGain = this.ctx.createGain();
        this.ambientGain.gain.value = 0.6;
        this.ambientGain.connect(this.masterGain);

        this.noiseBuffer = this.createNoiseBuffer();
        this.started = true;
    }

    public setMasterVolume(v: number): void {
        if (this.masterGain) this.masterGain.gain.value = v;
    }
    public setMusicVolume(v: number): void {
        if (this.musicGain) this.musicGain.gain.value = v;
    }
    public setSfxVolume(v: number): void {
        if (this.sfxGain) this.sfxGain.gain.value = v;
    }

    private createNoiseBuffer(): AudioBuffer {
        const ctx = this.ctx!;
        const length = ctx.sampleRate * 2;
        const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
        return buffer;
    }

    private noiseSource(loop = true): AudioBufferSourceNode {
        const src = this.ctx!.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = loop;
        return src;
    }

    // ---------------- One-shot SFX ----------------

    public playFootstep(surface: "sand" | "grass" | "rock" | "water"): void {
        if (!this.ctx) return;
        const ctx = this.ctx;
        const src = this.noiseSource(false);
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        const now = ctx.currentTime;

        const presets: Record<string, { freq: number; q: number; dur: number; type: BiquadFilterType }> = {
            sand: { freq: 1200, q: 0.6, dur: 0.12, type: "lowpass" },
            grass: { freq: 2200, q: 0.5, dur: 0.1, type: "bandpass" },
            rock: { freq: 3500, q: 1.2, dur: 0.07, type: "highpass" },
            water: { freq: 900, q: 0.8, dur: 0.2, type: "lowpass" },
        };
        const p = presets[surface];
        filter.type = p.type;
        filter.frequency.value = p.freq;
        filter.Q.value = p.q;
        gain.gain.setValueAtTime(0.5, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + p.dur);

        src.connect(filter).connect(gain).connect(this.sfxGain);
        src.start(now);
        src.stop(now + p.dur + 0.02);
    }

    public playChop(): void {
        this.playImpact(180, 0.18, "lowpass");
    }
    public playMine(): void {
        this.playImpact(320, 0.12, "bandpass");
    }
    public playBreak(): void {
        this.playImpact(120, 0.3, "lowpass");
    }

    private playImpact(freq: number, dur: number, type: BiquadFilterType): void {
        if (!this.ctx) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type = "square";
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.5, now + dur);

        const noise = this.noiseSource(false);
        const filter = ctx.createBiquadFilter();
        filter.type = type;
        filter.frequency.value = freq * 4;

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.6, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

        osc.connect(gain);
        noise.connect(filter).connect(gain);
        gain.connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + dur);
        noise.start(now);
        noise.stop(now + dur);
    }

    public playPickup(): void {
        this.playBlip(660, 880, 0.12);
    }
    public playCraft(): void {
        this.playBlip(440, 660, 0.25);
        setTimeout(() => this.playBlip(660, 990, 0.2), 90);
    }
    public playUiClick(): void {
        this.playBlip(320, 420, 0.06);
    }
    public playError(): void {
        this.playBlip(220, 140, 0.15);
    }

    private playBlip(fStart: number, fEnd: number, dur: number): void {
        if (!this.ctx) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(fStart, now);
        osc.frequency.linearRampToValueAtTime(fEnd, now + dur);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.35, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        osc.connect(gain).connect(this.sfxGain);
        osc.start(now);
        osc.stop(now + dur);
    }

    public playSplash(): void {
        if (!this.ctx) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const src = this.noiseSource(false);
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 1500;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.5, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        src.connect(filter).connect(gain).connect(this.sfxGain);
        src.start(now);
        src.stop(now + 0.4);
    }

    public playThunder(): void {
        if (!this.ctx) return;
        const ctx = this.ctx;
        const now = ctx.currentTime;
        const src = this.noiseSource(false);
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(400, now);
        filter.frequency.exponentialRampToValueAtTime(80, now + 1.8);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.9, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
        src.connect(filter).connect(gain).connect(this.sfxGain);
        src.start(now);
        src.stop(now + 2.2);
    }

    // ---------------- Ambient loops ----------------

    public startAmbience(): void {
        if (!this.ctx || this.ambientNodes.length) return;
        this.ambientNodes.push(this.makeOceanLoop());
        this.ambientNodes.push(this.makeWindLoop());
        this.ambientNodes.push(this.makeInsectLoop());
    }

    public stopAmbience(): void {
        this.ambientNodes.forEach((n) => n.stop());
        this.ambientNodes = [];
    }

    private makeOceanLoop(): { stop: () => void } {
        const ctx = this.ctx!;
        const src = this.noiseSource(true);
        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 600;
        const gain = ctx.createGain();
        gain.gain.value = 0.25;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.12;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = 0.12;
        lfo.connect(lfoGain).connect(gain.gain);
        src.connect(filter).connect(gain).connect(this.ambientGain);
        src.start();
        lfo.start();
        return {
            stop: () => {
                src.stop();
                lfo.stop();
            },
        };
    }

    private makeWindLoop(): { stop: () => void } {
        const ctx = this.ctx!;
        const src = this.noiseSource(true);
        const filter = ctx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.value = 350;
        filter.Q.value = 0.4;
        const gain = ctx.createGain();
        gain.gain.value = 0.08;
        src.connect(filter).connect(gain).connect(this.ambientGain);
        src.start();
        return { stop: () => src.stop() };
    }

    private makeInsectLoop(): { stop: () => void } {
        const ctx = this.ctx!;
        let alive = true;
        const schedule = () => {
            if (!alive || !this.ctx) return;
            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            osc.type = "sine";
            const freq = 3000 + Math.random() * 1500;
            osc.frequency.setValueAtTime(freq, now);
            const g = this.ctx.createGain();
            g.gain.setValueAtTime(0, now);
            g.gain.linearRampToValueAtTime(0.03, now + 0.02);
            g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
            osc.connect(g).connect(this.ambientGain);
            osc.start(now);
            osc.stop(now + 0.16);
            setTimeout(schedule, 400 + Math.random() * 1200);
        };
        schedule();
        return {
            stop: () => {
                alive = false;
            },
        };
    }

    // ---------------- Adaptive music pad ----------------

    public startMusic(mood: "explore" | "night" | "tension" = "explore"): void {
        this.stopMusic();
        const ctx = this.ctx;
        if (!ctx) return;
        const freqs = mood === "night" ? [110, 146.8, 174.6] : mood === "tension" ? [98, 116.5, 155.6] : [130.8, 164.8, 196];
        for (const f of freqs) {
            const osc = ctx.createOscillator();
            osc.type = "sine";
            osc.frequency.value = f;
            const gain = ctx.createGain();
            gain.gain.value = 0;
            gain.gain.linearRampToValueAtTime(0.045, ctx.currentTime + 3);
            const lfo = ctx.createOscillator();
            lfo.frequency.value = 0.05 + Math.random() * 0.05;
            const lfoGain = ctx.createGain();
            lfoGain.gain.value = 0.015;
            lfo.connect(lfoGain).connect(gain.gain);
            osc.connect(gain).connect(this.musicGain);
            osc.start();
            lfo.start();
            this.musicNodes.push({
                stop: () => {
                    osc.stop();
                    lfo.stop();
                },
            });
        }
    }

    public stopMusic(): void {
        this.musicNodes.forEach((n) => n.stop());
        this.musicNodes = [];
    }
}
