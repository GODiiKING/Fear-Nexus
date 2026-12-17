"use strict";

// ==========================================
// ABILITY SYSTEM
//   Key 1  : "health" ability (square icons)   costs HP,    3 charges
//   Key 2  : "magic" ability  (triangle icons) costs magic, 3 charges
//   Left click (after buying Astra): Astra, a piercing celestial beam
//   Upgrades hooked in here: Sanguine Aura, Mana Zone, Astra
// All timers are counted in game ticks, so they stop while the game is paused.
// ==========================================
window.abilitySystem = {
    data: {
        square:   { charges: 3, maxCharges: 3, ids: ["ab1", "ab2", "ab3"], costType: "hp",    costAmount: BALANCE.abilityHealthCost, casts: 0 },
        triangle: { charges: 3, maxCharges: 3, ids: ["ab4", "ab5", "ab6"], costType: "magic", costAmount: BALANCE.abilityMagicCost,  casts: 0 }
    },

    chargeTimer: 0,
    volley: "normal",          // source of the projectiles currently in flight
    astraCooldown: 0,          // ticks left
    zone: { still: 0, active: false, shotTimer: 0, phase: 0 },

    reset() {
        this.data.square.charges = this.data.square.maxCharges;
        this.data.triangle.charges = this.data.triangle.maxCharges;
        this.data.square.casts = 0;
        this.data.triangle.casts = 0;
        this.chargeTimer = 0;
        this.volley = "normal";
        this.astraCooldown = 0;
        this.zone = { still: 0, active: false, shotTimer: 0, phase: 0 };
        this.updateUI();
        this.updateAstraHud();
    },

    volumeSource() { return bulletActive ? this.volley : "normal"; },

    cooldownScale() {
        const cdr = (window.PlayerStats && PlayerStats.cooldownReduction) || 0;
        return Math.max(0.25, 1 - cdr);
    },

    // ---------- keys 1 / 2 ----------
    handleKey(key) {
        if (key === "1") this.use("square");
        if (key === "2") this.use("triangle");
    },

    use(type) {
        if (!canShoot || gameOver || !player) return;
        const ability = this.data[type];
        if (!ability || ability.charges <= 0) { this.flashIcon(ability, true); return; }

        // Exactly one deduction per press: the cost is the intended ability cost.
        if (ability.costType === "hp") {
            if (player.hp <= ability.costAmount) { this.denied("Not enough health"); return; }
            player.hp -= ability.costAmount;
        } else {
            if (player.magic < ability.costAmount) { this.denied("Not enough magic"); return; }
            player.magic -= ability.costAmount;
        }

        ability.charges--;
        ability.casts++;
        this.volley = type === "square" ? "health" : "magic";
        executeProjectileLaunch();
        AudioManager.sfx("ability");

        const costLabel = ability.costType === "hp" ? "-" + ability.costAmount + " HP" : "-" + ability.costAmount + " MP";
        Effects.text(PLAYER_CENTER.x, PLAYER_CENTER.y - 70, costLabel, ability.costType === "hp" ? "#ff6b9d" : "#33ccff", 18);

        // Sanguine Aura: every Nth cast of the health ability releases a damaging pulse
        if (type === "square" && UpgradeManager.has("sanguineAura") &&
            ability.casts % BALANCE.aura.everyNthHealthCast === 0) {
            this.auraPulse();
        }

        this.flashIcon(ability, false);
        this.updateUI();
    },

    denied(msg) {
        AudioManager.sfx("deny");
        Effects.text(PLAYER_CENTER.x, PLAYER_CENTER.y - 70, msg, "#ffc048", 16);
    },

    // ---------- Sanguine Aura ----------
    auraPulse() {
        const r = BALANCE.aura.radius;
        Effects.ring(PLAYER_CENTER.x, PLAYER_CENTER.y, r + 30, "#ff3366", 26, true);
        AudioManager.sfx("aura");
        let healed = 0;
        enemies.forEach((e) => {
            if (e.dead) return;
            const c = enemyCenter(e);
            if (Math.hypot(c.x - PLAYER_CENTER.x, c.y - PLAYER_CENTER.y) <= r + 45) {
                damageEnemy(e, BALANCE.aura.damage, { source: "aura", bonus: false });
                healed += BALANCE.aura.healPerEnemy;
            }
        });
        if (healed > 0) {
            const got = healPlayer(healed);
            if (got > 0) Effects.text(PLAYER_CENTER.x, PLAYER_CENTER.y - 95, "+" + Math.round(got) + " HP", "#ff6b9d", 18);
        }
        sweepDeadEnemies();
    },

    // ---------- Astra (left mouse button) ----------
    /** Returns true if Astra consumed this left click. */
    tryAstra() {
        if (!UpgradeManager.has("astra") || gameOver) return false;
        const cfg = BALANCE.astra;
        if (this.astraCooldown > 0) return false;                 // on cooldown: normal shot (Astra costs no magic)

        this.astraCooldown = Math.round(ticksFromSeconds(cfg.cooldownSeconds) * this.cooldownScale());

        const a = player.angle || 0;
        Effects.beam(PLAYER_CENTER.x, PLAYER_CENTER.y, a, cfg.beamLength, cfg.beamHalfWidth * 2, "#ffc048", 16);
        Effects.ring(PLAYER_CENTER.x, PLAYER_CENTER.y, 120, "#ffffff", 18, false);
        Effects.flash("fx-astra");
        AudioManager.sfx("astra");
        Haptics.vibrate([40, 30, 80]);
        Effects.text(PLAYER_CENTER.x, PLAYER_CENTER.y - 70, "ASTRA", "#ffc048", 26);

        const dx = Math.cos(a), dy = Math.sin(a);
        enemies.forEach((e) => {
            if (e.dead) return;
            const c = enemyCenter(e);
            const vx = c.x - PLAYER_CENTER.x, vy = c.y - PLAYER_CENTER.y;
            const along = vx * dx + vy * dy;                       // distance along the beam
            if (along < 0 || along > cfg.beamLength) return;
            const across = Math.abs(vx * dy - vy * dx);            // distance from the beam axis
            if (across <= cfg.beamHalfWidth + 40) damageEnemy(e, cfg.damage, { source: "astra", bonus: true });
        });
        sweepDeadEnemies();
        this.updateAstraHud();
        return true;
    },

    // ---------- per tick ----------
    tick() {
        // charge regeneration: one charge per type every N seconds (Time Warp makes it faster)
        this.chargeTimer++;
        const need = Math.round(ticksFromSeconds(BALANCE.abilityChargeSeconds) * this.cooldownScale());
        if (this.chargeTimer >= need) {
            this.chargeTimer = 0;
            for (const t in this.data) {
                if (this.data[t].charges < this.data[t].maxCharges) this.data[t].charges++;
            }
            this.updateUI();
        }

        if (this.astraCooldown > 0) {
            this.astraCooldown--;
            this.updateAstraHud();
        }

        this.tickZone();
    },

    // ---------- Mana Zone ----------
    // Standing still for 3 seconds opens a field that automatically fires bolts at nearby enemies.
    // (The player never moves on screen, the world scrolls, so "moving" means W / S is held.)
    tickZone() {
        const z = this.zone;
        if (!UpgradeManager.has("manaZone")) { z.active = false; z.still = 0; return; }

        if (moveForward || moveBackwards) {
            if (z.active) AudioManager.sfx("ui-close");
            z.still = 0; z.active = false; z.shotTimer = 0;
            return;
        }
        z.still++;
        z.phase++;
        if (!z.active && z.still >= ticksFromSeconds(BALANCE.zone.stillSeconds)) {
            z.active = true;
            z.shotTimer = 0;
            Effects.ring(PLAYER_CENTER.x, PLAYER_CENTER.y, BALANCE.zone.radius, "#33ccff", 24, true);
            Effects.text(PLAYER_CENTER.x, PLAYER_CENTER.y - 90, "MANA ZONE", "#33ccff", 22);
            AudioManager.sfx("zone-on");
        }
        if (!z.active) return;

        z.shotTimer++;
        if (z.shotTimer >= ticksFromSeconds(BALANCE.zone.shotEverySeconds)) {
            let best = null, bestD = BALANCE.zone.radius;
            enemies.forEach((e) => {
                if (e.dead) return;
                const c = enemyCenter(e);
                const d = Math.hypot(c.x - PLAYER_CENTER.x, c.y - PLAYER_CENTER.y);
                if (d <= bestD) { best = e; bestD = d; }
            });
            if (best) {
                z.shotTimer = 0;
                const c = enemyCenter(best);
                Effects.bolt(PLAYER_CENTER.x, PLAYER_CENTER.y, c.x, c.y, "#33ccff", 8);
                AudioManager.sfx("zone");
                damageEnemy(best, BALANCE.zone.damage, { source: "zone", bonus: true });
                sweepDeadEnemies();
            }
        }
    },

    /** Persistent zone ring, drawn every frame while active. */
    draw(ctx) {
        const z = this.zone;
        if (!z.active) return;
        const pulse = 0.5 + 0.5 * Math.sin(z.phase / 12);
        ctx.save();
        ctx.beginPath();
        ctx.arc(PLAYER_CENTER.x, PLAYER_CENTER.y, BALANCE.zone.radius, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(51,204,255," + (0.07 + 0.05 * pulse) + ")";
        ctx.fill();
        ctx.strokeStyle = "rgba(51,204,255," + (0.5 + 0.3 * pulse) + ")";
        ctx.lineWidth = 3;
        ctx.setLineDash([14, 10]);
        ctx.lineDashOffset = -z.phase / 2;
        ctx.stroke();
        ctx.restore();
    },

    // ---------- HUD ----------
    flashIcon(ability, denied) {
        if (!ability) return;
        const el = document.getElementById(ability.ids[Math.max(0, Math.min(ability.charges, ability.maxCharges - 1))]);
        const target = el || document.getElementById(ability.ids[0]);
        if (!target) return;
        const cls = denied ? "ability-denied" : "ability-used";
        target.classList.remove("ability-used", "ability-denied");
        void target.offsetWidth;
        target.classList.add(cls);
    },

    updateUI() {
        for (const type in this.data) {
            this.data[type].ids.forEach((id, index) => {
                const el = document.getElementById(id);
                if (!el) return;
                const ready = index < this.data[type].charges;
                el.style.opacity = ready ? "1" : "0.3";
                el.classList.toggle("ready", ready);
                el.classList.toggle("cooldown", !ready);
            });
        }
    },

    updateAstraHud() {
        const el = document.getElementById("astra-indicator");
        if (!el) return;
        const owned = UpgradeManager.has("astra");
        el.classList.toggle("hidden", !owned);
        if (!owned) return;
        const total = Math.round(ticksFromSeconds(BALANCE.astra.cooldownSeconds) * this.cooldownScale());
        const pct = this.astraCooldown > 0 ? 100 * (1 - this.astraCooldown / total) : 100;
        el.style.setProperty("--astra-pct", pct + "%");
        el.classList.toggle("ready", this.astraCooldown <= 0);
        el.classList.toggle("cooling", this.astraCooldown > 0);
    }
};
