"use strict";

// ==========================================
// SAFE STORAGE (works even if localStorage is blocked)
// ==========================================
window.GameStorage = {
    _memory: {},
    get(key) {
        try {
            const v = window.localStorage.getItem(key);
            return v === null ? (this._memory[key] ?? null) : v;
        } catch (e) {
            return this._memory[key] ?? null;
        }
    },
    set(key, value) {
        this._memory[key] = String(value);
        try { window.localStorage.setItem(key, String(value)); } catch (e) { /* ignore */ }
    }
};

// ==========================================
// SETTINGS (persisted, validated, observable)
// ==========================================
window.Settings = {
    STORAGE_KEY: "fearNexus.settings.v1",

    defaults: {
        language: "en",
        textSpeed: 50,          // 0..100
        fullscreen: false,
        master: 100,            // 0..100 (%)
        music: 50,
        dialogue: 100,
        effects: 100,
        ui: 100,
        backgroundAudio: true,
        vibration: true
    },

    values: {},
    listeners: [],

    load() {
        this.values = Object.assign({}, this.defaults);
        try {
            const raw = GameStorage.get(this.STORAGE_KEY);
            if (raw) {
                const saved = JSON.parse(raw);
                Object.keys(this.defaults).forEach((k) => {
                    if (saved[k] !== undefined) this.values[k] = this._coerce(k, saved[k]);
                });
            }
        } catch (e) {
            console.warn("[Settings] Could not read saved settings, using defaults.", e);
        }
        // Fullscreen is a live browser state, never trust the stored value on load.
        this.values.fullscreen = !!document.fullscreenElement;
        return this.values;
    },

    _coerce(key, value) {
        const def = this.defaults[key];
        if (typeof def === "boolean") return value === true || value === "true";
        if (typeof def === "number") {
            const n = Number(value);
            return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.round(n))) : def;
        }
        return key === "language" ? "en" : String(value);
    },

    get(key) { return this.values[key]; },

    set(key, value, opts) {
        if (!(key in this.defaults)) return;
        const v = this._coerce(key, value);
        if (this.values[key] === v && !(opts && opts.force)) return;
        this.values[key] = v;
        this.save();
        this.listeners.forEach((fn) => { try { fn(key, v); } catch (e) { console.error(e); } });
    },

    save() {
        // fullscreen is remembered as the *wish* of the player, see applyFullscreenOnGesture()
        GameStorage.set(this.STORAGE_KEY, JSON.stringify(this.values));
    },

    onChange(fn) { this.listeners.push(fn); },

    resetToDefaults() {
        Object.keys(this.defaults).forEach((k) => { if (k !== "fullscreen") this.set(k, this.defaults[k]); });
    }
};

// ==========================================
// USER GESTURE
// Browsers refuse audio and vibration until the player has clicked, tapped or typed.
// ==========================================
window.UserGesture = {
    seen: false,
    has() {
        return navigator.userActivation ? navigator.userActivation.hasBeenActive : this.seen;
    }
};
// Fallback for browsers without navigator.userActivation. Registered first, so it runs
// before every other gesture listener. Escape and touch pointerdown do not count.
["mousedown", "pointerup", "touchend", "keydown"].forEach((type) => {
    window.addEventListener(type, (e) => {
        if (e.isTrusted && e.key !== "Escape") window.UserGesture.seen = true;
    }, true);
});

// ==========================================
// HAPTICS (vibration)
// ==========================================
window.Haptics = {
    supported() { return typeof navigator !== "undefined" && typeof navigator.vibrate === "function"; },
    vibrate(pattern) {
        if (!Settings.get("vibration") || !this.supported() || !UserGesture.has()) return false;
        try { return navigator.vibrate(pattern); } catch (e) { return false; }
    },
    stop() { if (this.supported() && UserGesture.has()) { try { navigator.vibrate(0); } catch (e) { /* ignore */ } } }
};

// ==========================================
// FULLSCREEN (real browser fullscreen)
// ==========================================
window.FullscreenControl = {
    selfExit: false,        // we asked for the exit ourselves (checkbox / menu)
    suspendSync: false,     // true while leaving the page

    isActive() { return !!document.fullscreenElement; },

    async enter() {
        const el = document.documentElement;
        if (!el.requestFullscreen) return false;
        try { await el.requestFullscreen(); return true; } catch (e) { return false; }
    },

    async exit() {
        if (!document.fullscreenElement || !document.exitFullscreen) return;
        this.selfExit = true;
        try { await document.exitFullscreen(); } catch (e) { this.selfExit = false; }
    },

    init() {
        document.addEventListener("fullscreenchange", () => {
            if (this.suspendSync) return;
            const active = this.isActive();
            Settings.set("fullscreen", active);
            const wasSelf = this.selfExit;
            this.selfExit = false;
            // Browsers swallow ESC while fullscreen (it only leaves fullscreen), so the
            // game never sees the key. Treat an ESC-style exit as a pause request.
            if (!active && !wasSelf && window.PauseMenu && typeof PauseMenu.requestPause === "function") {
                PauseMenu.requestPause();
            }
        });

        // Browsers only allow fullscreen after a user gesture. If the player had it enabled
        // last time (or came back from the main menu) re-enter it on the first gesture.
        let saved = false;
        try { saved = JSON.parse(GameStorage.get(Settings.STORAGE_KEY) || "{}").fullscreen === true; } catch (e) { /* ignore */ }
        if (saved && !this.isActive()) {
            const once = () => {
                window.removeEventListener("pointerdown", once, true);
                window.removeEventListener("keydown", once, true);
                this.enter();
            };
            window.addEventListener("pointerdown", once, true);
            window.addEventListener("keydown", once, true);
        }
        window.addEventListener("pagehide", () => { this.suspendSync = true; });
    }
};

// ==========================================
// AUDIO MANAGER
// Categories: master, music, dialogue, effects, ui
// ==========================================
window.AudioManager = {
    ctx: null,
    music: null,
    musicWanted: false,        // the game wants music to be playing
    backgroundMuted: false,    // currently silenced because the tab is in the background
    tracks: [],
    musicStarted: false,

    categories: ["music", "dialogue", "effects", "ui"],

    // effective volume 0..1 for a category (Master x Category)
    volume(category) {
        const master = Settings.get("master") / 100;
        if (category === "master") return master;
        return master * (Settings.get(category) / 100);
    },

    // ---------- Music ----------
    initMusic(audioElement, tracks) {
        this.music = audioElement;
        this.tracks = tracks.slice();
        this.applyVolumes();
        this.music.addEventListener("ended", () => this.playRandomTrack());

        const firstGesture = () => {
            if (!this.musicStarted && UserGesture.has()) { this.musicStarted = true; this.playRandomTrack(); }
        };
        // pointerdown (any button) - the dialogue is advanced with the RIGHT button,
        // so a plain "click" listener would never fire for the very first interaction.
        window.addEventListener("pointerdown", firstGesture, true);
        window.addEventListener("pointerup", firstGesture, true);   // touch screens
        window.addEventListener("keydown", firstGesture, true);
    },

    playRandomTrack() {
        if (!this.music || !this.tracks.length) return;
        this.musicWanted = true;
        const idx = Math.floor(Math.random() * this.tracks.length);
        this.music.src = this.tracks[idx];
        this.applyVolumes();
        if (this.backgroundMuted) return;
        const p = this.music.play();
        if (p && p.catch) p.catch((e) => {
            if (e && e.name === "NotAllowedError") this.musicStarted = false;   // next gesture retries
        });
    },

    applyVolumes() {
        if (this.music) this.music.volume = Math.min(1, Math.max(0, this.volume("music")));
    },

    // ---------- HTMLAudio sound effects ----------
    play(audioEl, category, baseVolume, restart) {
        if (!audioEl || this.backgroundMuted) return;
        const vol = Math.min(1, Math.max(0, (baseVolume === undefined ? 1 : baseVolume) * this.volume(category || "effects")));
        if (vol <= 0) return;
        try {
            audioEl.volume = vol;
            if (restart) { audioEl.pause(); audioEl.currentTime = 0; }
            else if (!audioEl.paused) return;
            const p = audioEl.play();
            if (p && p.catch) p.catch(() => {});
        } catch (e) { /* ignore */ }
    },

    // ---------- Voice lines (Dialogue category) ----------
    voiceEl: null,

    playVoice(src) {
        this.stopVoice();
        if (!src || this.backgroundMuted) return;
        const vol = Math.min(1, Math.max(0, this.volume("dialogue")));
        if (vol <= 0) return;
        try {
            const el = new Audio(src);
            el.volume = vol;
            this.voiceEl = el;
            const p = el.play();
            if (p && p.catch) p.catch(() => {});
        } catch (e) { /* ignore */ }
    },

    // Pause menu: freeze the current clip and continue it from the same spot.
    pauseVoice() {
        if (this.voiceEl && !this.voiceEl.ended) { try { this.voiceEl.pause(); } catch (e) { /* ignore */ } }
    },

    resumeVoice() {
        if (!this.voiceEl || this.voiceEl.ended || this.backgroundMuted) return;
        this.voiceEl.volume = Math.min(1, Math.max(0, this.volume("dialogue")));
        const p = this.voiceEl.play();
        if (p && p.catch) p.catch(() => {});
    },

    stopVoice() {
        if (!this.voiceEl) return;
        try { this.voiceEl.pause(); } catch (e) { /* ignore */ }
        this.voiceEl = null;
    },

    // ---------- Synthesised sounds (WebAudio) ----------
    // The one shared AudioContext. It is only created or resumed after a user gesture.
    _ctx() {
        if (!UserGesture.has()) return null;
        if (!this.ctx || this.ctx.state === "closed") {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            try { this.ctx = new AC(); } catch (e) { return null; }
        }
        this._resume();
        return this.ctx;
    },

    // Wakes a "suspended" or (iOS) "interrupted" context.
    _resume() {
        const ctx = this.ctx;
        if (!ctx || ctx.state === "running" || ctx.state === "closed") return;
        if (this.backgroundMuted || !UserGesture.has()) return;
        ctx.resume().catch(() => {});
    },

    _tone(o, category) {
        const ctx = this._ctx();
        if (!ctx || this.backgroundMuted) return;
        const vol = this.volume(category) * (o.gain === undefined ? 0.15 : o.gain);
        if (vol <= 0.0005) return;
        const t0 = ctx.currentTime + (o.delay || 0);
        const dur = o.dur || 0.12;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = o.type || "sine";
        osc.frequency.setValueAtTime(o.freq, t0);
        if (o.freq2) osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.freq2), t0 + dur);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.015, dur / 3));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(t0); osc.stop(t0 + dur + 0.02);
    },

    presets: {
        "ui-hover":  { cat: "ui",       t: [{ freq: 520, freq2: 640, dur: 0.05, gain: 0.05, type: "triangle" }] },
        "ui-click":  { cat: "ui",       t: [{ freq: 300, freq2: 440, dur: 0.07, gain: 0.12, type: "square" }] },
        "ui-open":   { cat: "ui",       t: [{ freq: 330, freq2: 520, dur: 0.12, gain: 0.1, type: "triangle" }] },
        "ui-close":  { cat: "ui",       t: [{ freq: 520, freq2: 300, dur: 0.12, gain: 0.1, type: "triangle" }] },
        "purchase":  { cat: "ui",       t: [{ freq: 520, dur: 0.09, gain: 0.12, type: "sine" }, { freq: 780, dur: 0.14, gain: 0.12, delay: 0.08, type: "sine" }] },
        "deny":      { cat: "ui",       t: [{ freq: 180, freq2: 120, dur: 0.18, gain: 0.14, type: "sawtooth" }] },
        "astra":     { cat: "effects",  t: [{ freq: 160, freq2: 1400, dur: 0.45, gain: 0.16, type: "sawtooth" }, { freq: 880, freq2: 220, dur: 0.5, gain: 0.1, type: "sine", delay: 0.05 }] },
        "aura":      { cat: "effects",  t: [{ freq: 140, freq2: 380, dur: 0.3, gain: 0.14, type: "sine" }] },
        "zone":      { cat: "effects",  t: [{ freq: 700, freq2: 900, dur: 0.06, gain: 0.07, type: "triangle" }] },
        "zone-on":   { cat: "effects",  t: [{ freq: 220, freq2: 660, dur: 0.35, gain: 0.12, type: "sine" }] },
        "heal":      { cat: "effects",  t: [{ freq: 520, freq2: 780, dur: 0.12, gain: 0.1, type: "sine" }] },
        "mana":      { cat: "effects",  t: [{ freq: 620, freq2: 940, dur: 0.12, gain: 0.1, type: "triangle" }] },
        "hurt":      { cat: "effects",  t: [{ freq: 200, freq2: 90, dur: 0.18, gain: 0.16, type: "square" }] },
        "ability":   { cat: "effects",  t: [{ freq: 260, freq2: 520, dur: 0.12, gain: 0.1, type: "square" }] },
        "levelup":   { cat: "effects",  t: [{ freq: 440, dur: 0.1, gain: 0.12 }, { freq: 660, dur: 0.1, gain: 0.12, delay: 0.1 }, { freq: 880, dur: 0.2, gain: 0.12, delay: 0.2 }] },
        "revive":    { cat: "effects",  t: [{ freq: 300, freq2: 900, dur: 0.5, gain: 0.16, type: "triangle" }] },
        "notify":    { cat: "ui",       t: [{ freq: 660, dur: 0.08, gain: 0.08 }, { freq: 990, dur: 0.12, gain: 0.08, delay: 0.09 }] },
        "blip":      { cat: "dialogue", t: [{ freq: 420, freq2: 380, dur: 0.035, gain: 0.07, type: "square" }] }
    },

    sfx(name) {
        const p = this.presets[name];
        if (!p) return;
        p.t.forEach((tone) => this._tone(tone, p.cat));
    },

    // ---------- Background behaviour ----------
    updateBackgroundState() {
        const inBackground = document.hidden || !document.hasFocus();
        const shouldMute = inBackground && !Settings.get("backgroundAudio");
        if (shouldMute === this.backgroundMuted) return;
        this.backgroundMuted = shouldMute;
        if (shouldMute) {
            if (this.music) this.music.pause();
            this.stopVoice();
            if (this.ctx && this.ctx.state === "running") this.ctx.suspend().catch(() => {});
        } else {
            if (this.music && this.musicWanted && this.musicStarted) {
                const p = this.music.play();
                if (p && p.catch) p.catch(() => {});
            }
            this._resume();
        }
    },

    init() {
        // unlock on the first gesture, and recover after an interruption on later ones
        const unlock = () => { this._ctx(); };
        ["pointerdown", "pointerup", "keydown"].forEach((t) => window.addEventListener(t, unlock, true));

        Settings.onChange((key) => {
            if (["master", "music"].includes(key)) this.applyVolumes();
            if (["master", "dialogue"].includes(key) && this.voiceEl) this.voiceEl.volume = Math.min(1, Math.max(0, this.volume("dialogue")));
            if (key === "backgroundAudio") this.updateBackgroundState();
        });
        document.addEventListener("visibilitychange", () => this.updateBackgroundState());
        window.addEventListener("blur", () => this.updateBackgroundState());
        window.addEventListener("focus", () => this.updateBackgroundState());
    }
};

Settings.load();
AudioManager.init();
FullscreenControl.init();
