"use strict";

// ==========================================
// NOVEL ENGINE (dialogue scenes)
//
// Input contract (one system, one set of listeners):
//   * Dialogue advances ONLY with the LEFT mouse button pressed INSIDE the textbox.
//   * Pressing finishes the typewriter line first, pressing again moves to the next line.
//   * Holding the button fast-forwards (after HOLD_DELAY, one line every HOLD_REPEAT).
//   * The hold is cancelled when the pointer leaves the box, the button is released
//     anywhere, the window loses focus, the tab is hidden, the pointer is cancelled,
//     the pause menu opens, or the scene ends.
//   * Right clicks, and left clicks outside the box, do nothing.
// ==========================================

window.NovelEngine = {
    isActive: false,
    currentSceneKey: "scene1",
    currentLineIndex: 0,

    HOLD_DELAY: 450,       // ms the button must be held before fast-forward starts
    HOLD_REPEAT: 350,      // ms between fast-forward steps
    MIN_INPUT_GAP: 120,    // ms, guards against duplicated events

    _initialised: false,
    _typing: false,
    _fullText: "",
    _shown: 0,
    _typeTimer: null,
    _holdActive: false,
    _holdDelayTimer: null,
    _holdRepeatTimer: null,
    _lastInputAt: 0,
    lastPointerAt: -1e9,

    init: function () {
        if (this._initialised) return;       // never register listeners twice
        this._initialised = true;

        const box = document.getElementById("interactiveBox");
        if (box) {
            box.addEventListener("pointerdown", (e) => this._onPointerDown(e));
            box.addEventListener("pointerleave", () => this._stopHold());
            box.addEventListener("contextmenu", (e) => e.preventDefault());
        }
        const release = (e) => { if (!(e.buttons & 1)) this._stopHold(); };
        window.addEventListener("pointerup", release, true);
        window.addEventListener("pointermove", (e) => { if (this._holdActive) release(e); }, true);
        window.addEventListener("pointercancel", () => this._stopHold(), true);
        window.addEventListener("blur", () => this._stopHold());
        document.addEventListener("visibilitychange", () => { if (document.hidden) this._stopHold(); });
    },

    // ---------- input ----------
    _onPointerDown: function (e) {
        if (e.button !== 0) return;            // left button only
        e.preventDefault();                    // also suppresses the compatibility mousedown
        e.stopPropagation();
        if (!this.isActive) return;
        this.lastPointerAt = performance.now();  // lets gameplay ignore the click that ended a scene
        if (window.GameLoop && GameLoop.has("pause")) return;
        this._holdActive = true;
        this._input();
        clearTimeout(this._holdDelayTimer);
        this._holdDelayTimer = setTimeout(() => {
            if (!this._holdActive) return;
            clearInterval(this._holdRepeatTimer);
            this._holdRepeatTimer = setInterval(() => {
                if (!this._holdActive || !this.isActive || (window.GameLoop && GameLoop.has("pause"))) {
                    this._stopHold();
                    return;
                }
                this._input();
            }, this.HOLD_REPEAT);
        }, this.HOLD_DELAY);
    },

    _stopHold: function () {
        this._holdActive = false;
        clearTimeout(this._holdDelayTimer);
        clearInterval(this._holdRepeatTimer);
        this._holdDelayTimer = null;
        this._holdRepeatTimer = null;
    },

    /** One "advance" request: finish the typewriter line, otherwise go to the next line. */
    _input: function () {
        if (!this.isActive) return;
        const now = performance.now();
        if (now - this._lastInputAt < this.MIN_INPUT_GAP) return;
        this._lastInputAt = now;
        if (this._typing) this._finishTyping();
        else this.advanceLine();
    },

    // ---------- scenes ----------
    startScene: function (sceneKey) {
        if (!window.visualNovelData || !window.visualNovelData[sceneKey]) {
            console.error("Requested storyboard layout scene missing:", sceneKey);
            return;
        }
        this.init();
        this._stopHold();
        this.isActive = true;
        this.currentSceneKey = sceneKey;
        this.currentLineIndex = 0;

        if (window.GameLoop) GameLoop.pause("story");
        if (window.StoreRouter) StoreRouter.close(true);

        const panel = document.getElementById("story-panel");
        if (panel) panel.classList.remove("hidden");
        if (typeof hideHudHints === "function") hideHudHints();

        this.renderCurrentLine();
    },

    renderCurrentLine: function () {
        const lines = window.visualNovelData[this.currentSceneKey];
        const currentData = lines[this.currentLineIndex];

        const nameElement = document.getElementById("speakerName");
        const ziziusSprite = document.getElementById("ziziusSprite");
        const asmodeusSprite = document.getElementById("asmodeusSprite");

        if (nameElement) nameElement.innerText = currentData.speaker || "";

        if (ziziusSprite && asmodeusSprite) {
            ziziusSprite.classList.remove("active");
            asmodeusSprite.classList.remove("active");
            if (currentData.sprite) {
                if (currentData.sprite.includes("zizius")) {
                    ziziusSprite.src = currentData.sprite;
                    ziziusSprite.classList.add("active");
                } else if (currentData.sprite.includes("asmodeus")) {
                    asmodeusSprite.src = currentData.sprite;
                    asmodeusSprite.classList.add("active");
                }
            }
        }
        this._startTyping(currentData.text || "");
        if (window.AudioManager) {
            if (currentData.voice) AudioManager.playVoice(currentData.voice);
            else AudioManager.stopVoice();
        }
    },

    // ---------- typewriter ----------
    _setText: function (shown, pending) {
        const el = document.getElementById("sceneText");
        if (!el) return;
        el.style.opacity = "1";
        // two spans keep the full text laid out so the centred text does not jitter while typing
        el.textContent = "";
        const a = document.createElement("span");
        const b = document.createElement("span");
        b.style.visibility = "hidden";
        a.textContent = shown;
        b.textContent = pending;
        el.appendChild(a);
        el.appendChild(b);
    },

    _startTyping: function (text) {
        clearTimeout(this._typeTimer);
        this._fullText = text;
        this._shown = 0;
        const speed = Settings.get("textSpeed");
        if (speed >= 100 || text.length === 0) {
            this._typing = false;
            this._setText(text, "");
            return;
        }
        this._typing = true;
        this._setText("", text);
        this._typeStep();
    },

    _typeStep: function () {
        if (!this._typing) return;
        this._shown++;
        const ch = this._fullText.charAt(this._shown - 1);
        this._setText(this._fullText.slice(0, this._shown), this._fullText.slice(this._shown));
        if (ch.trim() !== "" && this._shown % 2 === 0 && window.AudioManager) AudioManager.sfx("blip");

        if (this._shown >= this._fullText.length) {
            this._typing = false;
            return;
        }
        // speed 0 -> 10 chars/s, 50 -> 45 chars/s, 99 -> ~79 chars/s, 100 -> instant
        const cps = 10 + 0.7 * Settings.get("textSpeed");
        let delay = 1000 / cps;
        if (/[.,!?…]/.test(ch)) delay += 90;   // tiny pause on punctuation
        this._typeTimer = setTimeout(() => this._typeStep(), delay);
    },

    _finishTyping: function () {
        clearTimeout(this._typeTimer);
        this._typing = false;
        this._setText(this._fullText, "");
    },

    advanceLine: function () {
        const lines = window.visualNovelData[this.currentSceneKey];
        this.currentLineIndex++;
        if (this.currentLineIndex < lines.length) {
            this.renderCurrentLine();
        } else {
            this.completeScene();
        }
    },

    completeScene: function () {
        this.isActive = false;
        this._stopHold();
        clearTimeout(this._typeTimer);
        this._typing = false;
        if (window.AudioManager) AudioManager.stopVoice();

        const panel = document.getElementById("story-panel");
        if (panel) panel.classList.add("hidden");
        if (typeof showHudHints === "function") showHudHints();

        // The only place that resumes the loop after dialogue: the loop controller
        // guarantees exactly one interval no matter who paused it.
        if (window.GameLoop) GameLoop.resume("story");

        if (window.RoundManager && typeof window.RoundManager.resumeAfterScene === "function") {
            window.RoundManager.resumeAfterScene();
        }
    },

    /** Hard stop used when a new run starts. */
    cancel: function () {
        this.isActive = false;
        this._stopHold();
        clearTimeout(this._typeTimer);
        this._typing = false;
        if (window.AudioManager) AudioManager.stopVoice();
        const panel = document.getElementById("story-panel");
        if (panel) panel.classList.add("hidden");
        if (window.GameLoop) GameLoop.resume("story");   // release the pause reason we hold
    }
};

const visualNovelData = {
    scene1: [
        { 
            speaker: "", 
            text: "Zizius awakens disoriented in heavy darkness.", 
            sprite: "" 
        },
        { 
            speaker: "Zizius", 
            text: "I don't recognize this place... where am I?", 
            sprite: "images/zizius.png",
            voice: "audio/dialogue/zizius-01.mp3" 
        },
        { 
            speaker: "Asmodeus", 
            text: "You never left, Zizius. You are bound here.", 
            sprite: "images/asmodeus.png",
            voice: "audio/dialogue/asmodeus-01.mp3" 
        },
        { 
            speaker: "", 
            text: "He steels himself and prepares to fight the first wave of enemies.", 
            sprite: "images/zizius.png" 
        }
    ],
    scene2: [
        { 
            speaker: "Zizius", 
            text: "I'm still here... I won't give up.", 
            sprite: "images/zizius.png",
            voice: "audio/dialogue/zizius-02.mp3" 
        },
        { 
            speaker: "Asmodeus", 
            text: "You can't win. Your soul is already mine.", 
            sprite: "images/asmodeus.png",
            voice: "audio/dialogue/asmodeus-02.mp3" 
        },
        { 
            speaker: "", 
            text: "Zizius pushes forward relentlessly toward the next battle.", 
            sprite: "images/zizius.png" 
        }
    ],
    scene3: [
        { 
            speaker: "Zizius", 
            text: "I need to understand why I'm here.", 
            sprite: "images/zizius.png",
            voice: "audio/dialogue/zizius-03.mp3" 
        },
        { 
            speaker: "Asmodeus", 
            text: "No one will save you. The fear is endless.", 
            sprite: "images/asmodeus.png",
            voice: "audio/dialogue/asmodeus-03.mp3" 
        },
        { 
            speaker: "", 
            text: "Zizius braces himself tightly for the next round.", 
            sprite: "images/zizius.png" 
        }
    ],
    scene4: [
        { 
            speaker: "", 
            text: "Zizius fights on, but flashbacks hit. He recalls Aien... his last memory is that historic battle.", 
            sprite: "images/zizius.png" 
        },
        { 
            speaker: "Asmodeus", 
            text: "Give me your soul, Zizius. I can leave through you.", 
            sprite: "images/asmodeus.png",
            voice: "audio/dialogue/asmodeus-04.mp3" 
        },
        { 
            speaker: "Zizius", 
            text: "No... I won't let you possess me.", 
            sprite: "images/zizius.png",
            voice: "audio/dialogue/zizius-04.mp3" 
        }
    ],
    scene5: [
        { 
            speaker: "Zizius", 
            text: "I won't let him take me.", 
            sprite: "images/zizius.png",
            voice: "audio/dialogue/zizius-05.mp3" 
        },
        { 
            speaker: "Asmodeus", 
            text: "This cycle never ends. You belong to me.", 
            sprite: "images/asmodeus.png",
            voice: "audio/dialogue/asmodeus-05.mp3" 
        },
        { 
            speaker: "", 
            text: "Zizius fights back with every single ounce of remaining human will.", 
            sprite: "images/zizius.png" 
        }
    ],
    scene6: [
        { 
            speaker: "Zizius", 
            text: "I don't know who I was, but I know who I am now.", 
            sprite: "images/zizius.png",
            voice: "audio/dialogue/zizius-06.mp3" 
        },
        { 
            speaker: "Asmodeus", 
            text: "You will never escape.", 
            sprite: "images/asmodeus.png",
            voice: "audio/dialogue/asmodeus-06.mp3" 
        },
        { 
            speaker: "", 
            text: "With a massive final burst of defiance, Zizius rejects him completely.", 
            sprite: "" 
        }
    ]
};

// Bind the script scope data to the window context safely
window.visualNovelData = visualNovelData;

// Run basic element link setup
window.NovelEngine.init();
