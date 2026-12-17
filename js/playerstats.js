"use strict";

// ==========================================
// FEAR NEXUS UNIFIED PROGRESSION SYSTEM
// Single source of truth for level, xp, souls, max health / magic and perk bonuses.
// (player.hp / player.magic hold the *current* values.)
// ==========================================

window.PlayerStats = {
    // ---- RUN PROGRESSION (reset on every new run) ----
    level: 1,
    xp: 0,
    xpToNext: 20,
    maxHealth: 100,
    maxMagic: 100,
    kills: 0,
    healthKills: 0,   // kills made with a volley from ability 1 (health ability)
    magicKills: 0,    // kills made with a volley from ability 2 (magic ability)

    // ---- PERSISTENT CURRENCY / PERK BONUSES (survive a restart, see PerkManager) ----
    souls: 0,
    healthRegen: 0,        // HP per 5 seconds
    magicRegen: 0,         // magic per 5 seconds
    damageMitigation: 0,   // 0..1
    cooldownReduction: 0,  // 0..1
    mobDamageBonus: 0,
    bossDamageBonus: 0,
    xpMultiplier: 1,

    /** Resets only what belongs to a single run. Souls and perk bonuses are kept. */
    resetRun() {
        this.level = 1;
        this.xp = 0;
        this.xpToNext = 20;
        this.maxHealth = 100;
        this.maxMagic = 100;
        this.kills = 0;
        this.healthKills = 0;
        this.magicKills = 0;
        this.renderXpBar();
        this.renderSoulCounter();
    },

    addXP(amount) {
        this.xp += amount * (this.xpMultiplier || 1);
        while (this.xp >= this.xpToNext) {
            this.xp -= this.xpToNext;
            this._gainLevel();
        }
        this.renderXpBar();
    },

    /** Used by rewards that grant an instant level (Asmodeus). */
    grantLevel() {
        this._gainLevel();
        this.renderXpBar();
    },

    _gainLevel() {
        this.level++;
        this.xpToNext = Math.floor(this.xpToNext * 1.5);
        if (window.AudioManager) AudioManager.sfx("levelup");
        if (window.LevelUpManager) LevelUpManager.queue();
    },

    addSouls(amount) {
        this.souls += amount;
        this._soulsChanged();
    },

    canAfford(cost) { return this.souls >= cost; },

    /** Deducts souls. Returns false (and changes nothing) if the balance is too low. */
    spendSouls(cost) {
        if (cost < 0 || this.souls < cost) return false;
        this.souls -= cost;
        this._soulsChanged();
        return true;
    },

    _soulsChanged() {
        this.renderSoulCounter();
        if (window.Notifier) Notifier.onSoulsChanged();
        if (window.StoreRouter) StoreRouter.refresh();
    },

    increaseHealth() {
        this.maxHealth += 20;
        if (typeof player !== "undefined" && player) player.hp = this.maxHealth;
    },

    increaseMagic() {
        this.maxMagic += 20;
        if (typeof player !== "undefined" && player) player.magic = this.maxMagic;
    },

    renderXpBar() {
        const fillElement = document.getElementById("xp-fill");
        const textElement = document.getElementById("xp-text");
        if (!fillElement || !textElement) return;
        const pct = Math.min((this.xp / this.xpToNext) * 100, 100);
        fillElement.style.width = `${pct}%`;
        textElement.textContent = `Level ${this.level}`;
    },

    renderSoulCounter() {
        const soulDisplay = document.getElementById("hud-perks-count");
        if (soulDisplay) soulDisplay.textContent = Math.floor(this.souls);
    }
};
