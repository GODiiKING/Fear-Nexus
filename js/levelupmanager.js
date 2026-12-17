"use strict";

// ==========================================
// STORES, PERKS, UPGRADES & LEVEL-UP
// This file is the single source of truth for these systems.
// (Older duplicates were moved to /legacy.)
// ==========================================

// ------------------------------------------
// PERKS: permanent, survive death / restart (until the page is reloaded)
// ------------------------------------------
window.PerkManager = {
    get souls() { return PlayerStats.souls; },

    trees: {
        healthRegen: {
            name: "Celestial Vitality", desc: "Regenerate health passively over time",
            baseCost: 100, cost: 100, level: 0, maxLevel: 16,
            effect(l) { return `+${l} HP every 5 s`; },
            apply() { PlayerStats.healthRegen = this.level; }
        },
        magicRegen: {
            name: "Astral Attunement", desc: "Regenerate magic points over time",
            baseCost: 100, cost: 100, level: 0, maxLevel: 16,
            effect(l) { return `+${l} MP every 5 s`; },
            apply() { PlayerStats.magicRegen = this.level; }
        },
        mobDamage: {
            name: "Horde Cleaver", desc: "Deal increased permanent strike damage to standard minions",
            baseCost: 120, cost: 120, level: 0, maxLevel: 16,
            effect(l) { return `+${l} damage vs minions`; },
            apply() { PlayerStats.mobDamageBonus = this.level * 1; }
        },
        bossDamage: {
            name: "Titan Slayer", desc: "Deal increased permanent strike damage against catastrophic bosses",
            baseCost: 150, cost: 150, level: 0, maxLevel: 16,
            effect(l) { return `+${l * 2} damage vs bosses`; },
            apply() { PlayerStats.bossDamageBonus = this.level * 2; }
        },
        damageMitigation: {
            name: "Cosmic Shell", desc: "Permanently mitigate a percentage of incoming enemy damage",
            baseCost: 150, cost: 150, level: 0, maxLevel: 10,
            effect(l) { return `-${l * 5}% damage taken`; },
            apply() { PlayerStats.damageMitigation = this.level * 0.05; }
        },
        cooldownReduction: {
            name: "Time Warp", desc: "Accelerate cosmic ability reload frequencies",
            baseCost: 200, cost: 200, level: 0, maxLevel: 10,
            effect(l) { return `-${l * 5}% ability / Astra cooldowns`; },
            apply() { PlayerStats.cooldownReduction = this.level * 0.05; }
        },
        xpGain: {
            name: "Starlight Wisdom", desc: "Amplify total combat experience acquisition values",
            baseCost: 120, cost: 120, level: 0, maxLevel: 10,
            effect(l) { return `+${l * 5}% experience`; },
            apply() { PlayerStats.xpMultiplier = 1 + this.level * 0.05; }
        }
    },

    /** Re-applies every purchased rank to PlayerStats (used after PlayerStats.resetRun()). */
    applyAll() {
        Object.values(this.trees).forEach((t) => t.apply());
    },

    canBuy(key) {
        const t = this.trees[key];
        return !!t && t.level < t.maxLevel && PlayerStats.canAfford(t.cost);
    },

    affordable() {
        return Object.keys(this.trees).filter((k) => this.canBuy(k)).map((k) => this.trees[k].name);
    },

    buy(key) {
        const t = this.trees[key];
        if (!t) return { ok: false, reason: "unknown" };
        if (t.level >= t.maxLevel) return { ok: false, reason: "maxed" };
        if (!PlayerStats.spendSouls(t.cost)) return { ok: false, reason: "souls", need: t.cost };
        t.level++;
        t.apply();
        t.cost = Math.floor(t.cost * 1.25);
        return { ok: true };
    }
};

// ------------------------------------------
// PERK STORE UI
// ------------------------------------------
window.PerkStoreManager = {
    toggleStore() { StoreRouter.toggle("perk"); },
    open() { StoreRouter.open("perk"); },
    close() { StoreRouter.close(); },

    buyPerk(key) {
        const t = PerkManager.trees[key];
        const res = PerkManager.buy(key);
        const card = document.getElementById("card-" + key);
        if (res.ok) {
            AudioManager.sfx("purchase");
            Notifier.toast(`${t.name} → rank ${t.level}`, "good");
            StoreRouter.pulse(card, "purchase-flash");
        } else if (res.reason === "souls") {
            AudioManager.sfx("deny");
            Notifier.toast(`Not enough Souls (need ${res.need})`, "bad");
            StoreRouter.pulse(card, "deny-shake");
        } else if (res.reason === "maxed") {
            AudioManager.sfx("deny");
            Notifier.toast(`${t.name} is already at max rank`, "bad");
            StoreRouter.pulse(card, "deny-shake");
        }
        this.updateUI();
    },

    updateUI() {
        const souls = document.getElementById("perk-souls");
        if (souls) souls.textContent = Math.floor(PlayerStats.souls);
        for (const key in PerkManager.trees) {
            const t = PerkManager.trees[key];
            const lvl = document.getElementById("level-" + key);
            const cost = document.getElementById("cost-" + key);
            const eff = document.getElementById("effect-" + key);
            const card = document.getElementById("card-" + key);
            if (lvl) lvl.textContent = `Rank: ${t.level}/${t.maxLevel}`;
            if (eff) eff.textContent = t.level > 0 ? `Now: ${t.effect(t.level)}` : `Per rank: ${t.effect(1)}`;
            const maxed = t.level >= t.maxLevel;
            if (cost) cost.textContent = maxed ? "MAXED" : `${t.cost} Souls`;
            if (card) {
                card.classList.toggle("state-owned", maxed);
                card.classList.toggle("state-available", !maxed && PlayerStats.canAfford(t.cost));
                card.classList.toggle("state-unaffordable", !maxed && !PlayerStats.canAfford(t.cost));
            }
        }
    }
};

// ------------------------------------------
// LEVEL-UP (forced choice, may be queued several times)
// ------------------------------------------
window.LevelUpManager = {
    pending: 0,
    isOpen: false,

    queue() {
        this.pending++;
        if (!this.isOpen) this._show();
    },

    _show() {
        this.isOpen = true;
        if (window.StoreRouter) StoreRouter.close(true);
        document.getElementById("levelup-panel").classList.remove("hidden");
        GameLoop.pause("levelup");
    },

    _choiceMade() {
        this.pending = Math.max(0, this.pending - 1);
        if (this.pending > 0) return;     // another level is waiting, keep the panel
        this.close();
    },

    close() {
        this.isOpen = false;
        this.pending = 0;
        document.getElementById("levelup-panel").classList.add("hidden");
        GameLoop.resume("levelup");
    },

    chooseHealth() {
        if (!this.isOpen) return;
        PlayerStats.increaseHealth();
        Effects.text(PLAYER_CENTER.x, PLAYER_CENTER.y - 90, "MAX HEALTH +20", "#ff6b9d", 22);
        AudioManager.sfx("ui-click");
        this._choiceMade();
    },

    chooseMagic() {
        if (!this.isOpen) return;
        PlayerStats.increaseMagic();
        Effects.text(PLAYER_CENTER.x, PLAYER_CENTER.y - 90, "MAX MAGIC +20", "#33ccff", 22);
        AudioManager.sfx("ui-click");
        this._choiceMade();
    },

    reset() {
        this.pending = 0;
        this.isOpen = false;
        const p = document.getElementById("levelup-panel");
        if (p) p.classList.add("hidden");
    }
};

// ------------------------------------------
// UPGRADES: run-only mechanics bought with Souls
// ------------------------------------------
window.UpgradeManager = {
    owned: {},

    defs: {
        lifesteal: {
            name: "LIFESTEAL", cost: 150,
            desc: "Kills made with health abilities (key 1) have a chance to restore your health",
            reqText: () => `Defeat ${BALANCE.killsToUnlockSteal} enemies with Ability 1 (${Math.min(PlayerStats.healthKills, BALANCE.killsToUnlockSteal)}/${BALANCE.killsToUnlockSteal})`,
            unlocked: () => PlayerStats.healthKills >= BALANCE.killsToUnlockSteal
        },
        manasteal: {
            name: "MANASTEAL", cost: 150,
            desc: "Kills made with magic abilities (key 2) have a chance to replenish your magic",
            reqText: () => `Defeat ${BALANCE.killsToUnlockSteal} enemies with Ability 2 (${Math.min(PlayerStats.magicKills, BALANCE.killsToUnlockSteal)}/${BALANCE.killsToUnlockSteal})`,
            unlocked: () => PlayerStats.magicKills >= BALANCE.killsToUnlockSteal
        },
        revival: {
            name: "REVIVAL", cost: 250,
            desc: "One automatic resurrection at half health when your health hits zero",
            reqText: () => "", unlocked: () => true
        },
        sanguineAura: {
            name: "SANGUINE AURA", cost: 200,
            desc: "Every second cast of the health ability releases a blood aura that damages nearby enemies",
            reqText: () => "Requires Lifesteal", unlocked: () => UpgradeManager.has("lifesteal")
        },
        manaZone: {
            name: "MANA ZONE", cost: 200,
            desc: "Standing still for three seconds opens a field that fires automatic bolts at nearby enemies",
            reqText: () => "Requires Manasteal", unlocked: () => UpgradeManager.has("manasteal")
        },
        astra: {
            name: "ASTRA", cost: 300,
            desc: `Unlocks your powerful LEFT-CLICK special attack: a piercing celestial beam. No magic cost, just a ${BALANCE.astra.cooldownSeconds}s cooldown`,
            reqText: () => "Reach Round 2", unlocked: () => RoundManager.round >= 2
        },
        asmodeus: {
            name: "ASMODEUS", cost: 300,
            desc: "Grants a permanent chance for an optional boss to appear, rewarding an instant level up upon victory",
            reqText: () => `Defeat ${BALANCE.killsToUnlockAsmodeus} enemies (${Math.min(PlayerStats.kills, BALANCE.killsToUnlockAsmodeus)}/${BALANCE.killsToUnlockAsmodeus})`,
            unlocked: () => PlayerStats.kills >= BALANCE.killsToUnlockAsmodeus
        }
    },

    has(id) { return !!this.owned[id]; },

    state(id) {
        const d = this.defs[id];
        if (this.has(id)) return "owned";
        if (!d.unlocked()) return "locked";
        return PlayerStats.canAfford(d.cost) ? "available" : "unaffordable";
    },

    affordable() {
        return Object.keys(this.defs).filter((id) => this.state(id) === "available").map((id) => this.defs[id].name);
    },

    resetRun() {
        this.owned = {};
        this.render();
    },

    toggleStore() { StoreRouter.toggle("upgrade"); },
    open() { StoreRouter.open("upgrade"); },
    close() { StoreRouter.close(); },

    selectUpgrade(id) {
        const d = this.defs[id];
        if (!d) return;
        const card = document.getElementById("upgrade-card-" + id);
        const st = this.state(id);

        if (st === "owned") { AudioManager.sfx("deny"); Notifier.toast(`${d.name} is already active`, "bad"); StoreRouter.pulse(card, "deny-shake"); return; }
        if (st === "locked") { AudioManager.sfx("deny"); Notifier.toast(`Locked: ${d.reqText()}`, "bad"); StoreRouter.pulse(card, "deny-shake"); return; }
        if (!PlayerStats.spendSouls(d.cost)) {
            AudioManager.sfx("deny");
            Notifier.toast(`Not enough Souls (need ${d.cost})`, "bad");
            StoreRouter.pulse(card, "deny-shake");
            return;
        }

        this.owned[id] = true;
        AudioManager.sfx("purchase");
        Notifier.toast(`${d.name} acquired`, "good");
        Effects.text(PLAYER_CENTER.x, PLAYER_CENTER.y - 100, d.name, "#ffc048", 24);
        this.render();
        StoreRouter.pulse(document.getElementById("upgrade-card-" + id), "purchase-flash");
        if (id === "astra") abilitySystem.updateAstraHud();
    },

    consumeRevival() {
        if (!this.has("revival")) return false;
        delete this.owned.revival;
        this.render();
        return true;
    },

    render() {
        const box = document.getElementById("upgrade-cards-container");
        if (!box) return;
        const souls = document.getElementById("upgrade-souls");
        if (souls) souls.textContent = Math.floor(PlayerStats.souls);

        Object.keys(this.defs).forEach((id) => {
            const d = this.defs[id];
            let card = document.getElementById("upgrade-card-" + id);
            if (!card) {
                card = document.createElement("div");
                card.id = "upgrade-card-" + id;
                card.className = "reward-card";
                card.addEventListener("click", () => this.selectUpgrade(id));
                card.innerHTML =
                    `<h2 class="reward-title"></h2><p class="reward-desc"></p>` +
                    `<div class="card-status"></div><div class="badge card-cost"></div>`;
                card.querySelector(".reward-title").textContent = d.name;
                card.querySelector(".reward-desc").textContent = d.desc;
                box.appendChild(card);
            }
            const st = this.state(id);
            ["owned", "locked", "available", "unaffordable"].forEach((s) => card.classList.toggle("state-" + s, s === st));
            const status = card.querySelector(".card-status");
            const cost = card.querySelector(".card-cost");
            if (st === "owned") { status.textContent = "ACTIVE"; cost.textContent = "Purchased"; }
            else if (st === "locked") { status.textContent = "🔒 " + d.reqText(); cost.textContent = `${d.cost} Souls`; }
            else { status.textContent = st === "available" ? "Ready to buy" : "Not enough Souls"; cost.textContent = `${d.cost} Souls`; }
        });
    }
};

// ------------------------------------------
// STORE ROUTER: the only code that opens / closes the stores
//   Z -> Upgrade Store, X -> Perk Store. Pressing the other key switches directly.
//   The loop is paused with the reason "store" for as long as ANY store is open;
//   switching never releases it, so it can never unpause by accident.
// ------------------------------------------
window.StoreRouter = {
    current: null,   // null | "upgrade" | "perk"

    panels: { upgrade: "upgrade-panel", perk: "perk-panel" },

    canInteract() {
        return !gameOver && !NovelEngine.isActive && !LevelUpManager.isOpen &&
            !GameLoop.has("pause") && !GameLoop.has("victory");
    },

    isOpen() { return this.current !== null; },

    toggle(kind) {
        if (!this.canInteract()) return;
        if (this.current === kind) this.close();
        else this.open(kind);
    },

    open(kind) {
        if (!this.panels[kind] || !this.canInteract()) return;
        const switching = this.current !== null && this.current !== kind;
        Object.keys(this.panels).forEach((k) => {
            document.getElementById(this.panels[k]).classList.toggle("hidden", k !== kind);
        });
        this.current = kind;
        GameLoop.pause("store");
        const panel = document.getElementById(this.panels[kind]);
        panel.classList.remove("panel-in"); void panel.offsetWidth; panel.classList.add("panel-in");
        this.refresh();
        AudioManager.sfx(switching ? "ui-click" : "ui-open");
        if (window.Notifier) Notifier.onStoreChanged();
    },

    /** silent = true when another system takes over (dialogue / level-up / new run). */
    close(silent) {
        if (this.current === null) return;
        Object.keys(this.panels).forEach((k) => document.getElementById(this.panels[k]).classList.add("hidden"));
        this.current = null;
        GameLoop.resume("store");
        if (!silent) AudioManager.sfx("ui-close");
        if (window.Notifier) Notifier.onStoreChanged();
    },

    refresh() {
        if (this.current === "upgrade") UpgradeManager.render();
        if (this.current === "perk") PerkStoreManager.updateUI();
    },

    pulse(el, cls) {
        if (!el) return;
        el.classList.remove("purchase-flash", "deny-shake");
        void el.offsetWidth;
        el.classList.add(cls);
    }
};
