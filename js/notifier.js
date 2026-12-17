"use strict";

// ==========================================
// NOTIFIER
//  1. Soul notifications: one per store, in the top-right corner of the game.
//     - shown when something becomes affordable (new item), for ~10 s of game time
//     - updated live while the balance changes, removed as soon as nothing is affordable
//     - a reminder every ~45 s of game time while the player keeps the Souls unspent
//     - never shown while a store is open
//  2. Toasts: short real-time messages for purchase / denied feedback (visible above the stores)
//  All gameplay timers here count game ticks, so pausing freezes them.
// ==========================================
window.Notifier = {
    VISIBLE_TICKS: ticksFromSeconds(10),
    REMIND_TICKS: ticksFromSeconds(45),
    CHECK_EVERY: 25,

    kinds: {
        upgrade: { icon: "🏪", store: "Upgrade Store", key: "Z", names: () => UpgradeManager.affordable() },
        perk:    { icon: "💀", store: "Perk Store",    key: "X", names: () => PerkManager.affordable() }
    },
    state: {},

    _init() {
        Object.keys(this.kinds).forEach((k) => {
            this.state[k] = { known: [], el: null, expireAt: 0, remindAt: Infinity };
        });
    },

    reset() {
        Object.keys(this.kinds).forEach((k) => {
            const st = this.state[k];
            if (st.el) st.el.remove();
            this.state[k] = { known: [], el: null, expireAt: 0, remindAt: Infinity };
        });
        this.refreshHud();
    },

    onSoulsChanged() { this.evaluate(); },
    onStoreChanged() { this.evaluate(); },

    tick() {
        const now = GameArea.frame;
        if (now % this.CHECK_EVERY === 0) this.evaluate();
        Object.keys(this.kinds).forEach((k) => {
            const st = this.state[k];
            if (st.el) {
                const left = Math.max(0, (st.expireAt - now) / this.VISIBLE_TICKS);
                st.el.style.setProperty("--life", (left * 100).toFixed(1) + "%");
                if (now >= st.expireAt) this._hide(k);
            }
        });
    },

    evaluate() {
        if (!window.GameArea || gameOver) return;
        const now = GameArea.frame;
        this.refreshHud();

        Object.keys(this.kinds).forEach((k) => {
            const st = this.state[k];
            const names = this.kinds[k].names();

            if (names.length === 0) {                 // nothing affordable any more
                this._hide(k);
                st.known = [];
                st.remindAt = Infinity;
                return;
            }
            if (StoreRouter.isOpen() || NovelEngine.isActive || LevelUpManager.isOpen) {
                // the player is busy / already looking at the stores: count it as "seen"
                this._hide(k);
                st.known = names.slice();
                if (st.remindAt === Infinity) st.remindAt = now + this.REMIND_TICKS;
                return;
            }

            const fresh = names.filter((n) => st.known.indexOf(n) === -1);
            st.known = names.slice();

            if (fresh.length > 0) {
                this._show(k, names, "NEW");
                st.expireAt = now + this.VISIBLE_TICKS;
                st.remindAt = now + this.REMIND_TICKS;
                AudioManager.sfx("notify");
            } else if (st.el) {
                this._setText(k, names, st.el.dataset.tag);       // balance changed: keep it accurate
            } else if (now >= st.remindAt) {
                this._show(k, names, "REMINDER");
                st.expireAt = now + this.VISIBLE_TICKS;
                st.remindAt = now + this.REMIND_TICKS;
            }
        });
    },

    refreshHud() {
        const el = document.getElementById("hud-upgrades-count");
        if (el) {
            const n = UpgradeManager.affordable().length;
            if (el.textContent !== String(n)) el.textContent = String(n);
        }
    },

    _stack() { return document.getElementById("notification-stack"); },

    _show(kind, names, tag) {
        const st = this.state[kind];
        const stack = this._stack();
        if (!stack) return;
        if (!st.el) {
            st.el = document.createElement("div");
            st.el.className = "soul-note";
            st.el.innerHTML = '<div class="soul-note-title"></div><div class="soul-note-body"></div><div class="soul-note-bar"></div>';
            stack.appendChild(st.el);
        }
        this._setText(kind, names, tag);
    },

    _setText(kind, names, tag) {
        const st = this.state[kind];
        const cfg = this.kinds[kind];
        if (!st.el) return;
        st.el.dataset.tag = tag;
        st.el.querySelector(".soul-note-title").textContent = `${cfg.icon} ${tag}: ${cfg.store} (${cfg.key})`;
        const shown = names.slice(0, 2).join(", ");
        st.el.querySelector(".soul-note-body").textContent =
            names.length > 2 ? `${shown} +${names.length - 2} more` : shown;
    },

    _hide(kind) {
        const st = this.state[kind];
        if (st.el) { st.el.remove(); st.el = null; }
    },

    // ---------- toasts (real time, UI only) ----------
    toast(message, type) {
        const box = document.getElementById("toast-stack");
        if (!box) return;
        while (box.children.length >= 3) box.firstChild.remove();
        const t = document.createElement("div");
        t.className = "toast toast-" + (type || "info");
        t.textContent = message;
        box.appendChild(t);
        setTimeout(() => t.classList.add("toast-out"), 1700);
        setTimeout(() => t.remove(), 2100);
    }
};
Notifier._init();
