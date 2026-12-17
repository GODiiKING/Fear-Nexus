"use strict";

// ==========================================
// PAUSE MENU
//   ESC  : open / resume   (ESC closes an open store, or goes back from Settings)
//   The loop is paused with the reason "pause" for the whole time the pause menu OR
//   the settings screen is visible, so opening Settings can never resume the game.
// ==========================================
window.PauseMenu = {
    isOpen: false,
    settingsOpen: false,

    canPause() {
        return !gameOver && !LevelUpManager.isOpen && !GameLoop.has("victory");
    },

    handleEscape() {
        if (this.settingsOpen) { this.closeSettings(); return; }
        if (this.isOpen) { this.resume(); return; }
        if (StoreRouter.isOpen()) { StoreRouter.close(); return; }
        this.open();
    },

    /** Used by the fullscreen handler (the browser swallows ESC while in fullscreen). */
    requestPause() {
        if (!this.isOpen && !StoreRouter.isOpen()) this.open();
    },

    open() {
        if (this.isOpen || !this.canPause()) return;
        this.isOpen = true;
        this.settingsOpen = false;
        NovelEngine._stopHold();
        GameLoop.pause("pause");
        AudioManager.pauseVoice();
        this._show("pause-menu");
        AudioManager.sfx("ui-open");
        const first = document.querySelector("#pause-menu .menu-btn");
        if (first) first.focus({ preventScroll: true });
    },

    resume() {
        if (!this.isOpen) return;
        this.isOpen = false;
        this.settingsOpen = false;
        this._hideAll();
        GameLoop.resume("pause");
        AudioManager.resumeVoice();
        AudioManager.sfx("ui-close");
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    },

    openSettings() {
        if (!this.isOpen) return;
        this.settingsOpen = true;
        SettingsUI.syncFromSettings();
        this._show("settings-panel");
        AudioManager.sfx("ui-click");
    },

    closeSettings() {
        if (!this.settingsOpen) return;
        this.settingsOpen = false;
        this._show("pause-menu");
        AudioManager.sfx("ui-click");
        const first = document.querySelector("#pause-menu .menu-btn");
        if (first) first.focus({ preventScroll: true });
    },

    exitToMenu() {
        FullscreenControl.suspendSync = true;   // leaving the page must not overwrite the saved setting
        Settings.save();
        window.location.href = "index.html";
    },

    _show(id) {
        ["pause-menu", "settings-panel"].forEach((p) => {
            document.getElementById(p).classList.toggle("hidden", p !== id);
        });
        const el = document.getElementById(id);
        el.classList.remove("panel-in"); void el.offsetWidth; el.classList.add("panel-in");
    },

    _hideAll() {
        ["pause-menu", "settings-panel"].forEach((p) => document.getElementById(p).classList.add("hidden"));
    },

    /** Called by newRun(). */
    reset() {
        this.isOpen = false;
        this.settingsOpen = false;
        this._hideAll();
    }
};

// ==========================================
// SETTINGS UI (binds the static markup in gameplay.html to Settings)
// ==========================================
window.SettingsUI = {
    init() {
        document.querySelectorAll("[data-setting]").forEach((el) => {
            const key = el.dataset.setting;
            if (el.type === "range") {
                el.addEventListener("input", () => {
                    Settings.set(key, el.value);
                    this._paintSlider(el);
                    this._label(key);
                });
                // audible preview when the slider is released
                el.addEventListener("change", () => this._preview(key));
            } else if (el.type === "checkbox") {
                el.addEventListener("change", () => this._onToggle(key, el));
            } else if (el.tagName === "SELECT") {
                el.addEventListener("change", () => Settings.set(key, el.value));
            }
        });

        document.getElementById("settings-back").addEventListener("click", () => PauseMenu.closeSettings());
        Settings.onChange(() => this.syncFromSettings());
        document.addEventListener("fullscreenchange", () => this.syncFromSettings());

        const note = document.getElementById("vibration-note");
        if (note && !Haptics.supported()) note.textContent = "Not supported on this device";

        this.syncFromSettings();
    },

    _onToggle(key, el) {
        if (key === "fullscreen") {
            if (el.checked) {
                FullscreenControl.enter().then((ok) => { if (!ok) { el.checked = false; Notifier.toast("Fullscreen is not available", "bad"); } });
            } else {
                FullscreenControl.exit();
            }
            return;
        }
        Settings.set(key, el.checked);
        if (key === "vibration" && el.checked) Haptics.vibrate(40);
        AudioManager.sfx("ui-click");
    },

    _preview(key) {
        if (key === "dialogue") { AudioManager.sfx("blip"); setTimeout(() => AudioManager.sfx("blip"), 90); }
        else if (key === "effects") AudioManager.sfx("heal");
        else if (key === "ui" || key === "master") AudioManager.sfx("ui-click");
    },

    _paintSlider(el) {
        el.style.setProperty("--pct", el.value + "%");
    },

    _label(key) {
        const out = document.querySelector(`[data-setting-label="${key}"]`);
        if (!out) return;
        const v = Settings.get(key);
        out.textContent = key === "textSpeed" ? String(v) : v + "%";
    },

    syncFromSettings() {
        document.querySelectorAll("[data-setting]").forEach((el) => {
            const key = el.dataset.setting;
            if (el.type === "range") { el.value = Settings.get(key); this._paintSlider(el); this._label(key); }
            else if (el.type === "checkbox") {
                el.checked = key === "fullscreen" ? FullscreenControl.isActive() : !!Settings.get(key);
            }
            else if (el.tagName === "SELECT") el.value = Settings.get(key);
        });
    }
};

// ==========================================
// UI SOUNDS (hover / click on menu elements, delegated: one listener for all)
// ==========================================
(function initUiSounds() {
    let lastHover = 0;
    document.addEventListener("pointerover", (e) => {
        const t = e.target.closest && e.target.closest(".menu-btn, .reward-card, .store-item");
        if (!t || (e.relatedTarget && t.contains(e.relatedTarget))) return;
        const now = performance.now();
        if (now - lastHover < 80) return;
        lastHover = now;
        AudioManager.sfx("ui-hover");
    });
    document.addEventListener("click", (e) => {
        const t = e.target.closest && e.target.closest(".menu-btn");
        if (t) AudioManager.sfx("ui-click");
    });
})();

document.addEventListener("DOMContentLoaded", () => SettingsUI.init());
