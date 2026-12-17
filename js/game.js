"use strict";

// ==========================================
// BACKGROUND MOVEMENT (CAMERA) CONTROLLERS
// ==========================================
function moveLeft() {
    grassArray[2].x -= 3840;
    grassArray[5].x -= 3840;
    grassArray[8].x -= 3840;
    grassArray = [grassArray[2], grassArray[0], grassArray[1], grassArray[5], grassArray[3], grassArray[4], grassArray[8], grassArray[6], grassArray[7]];
}

function moveRight() {
    grassArray[0].x += 3840;
    grassArray[3].x += 3840;
    grassArray[6].x += 3840;
    grassArray = [grassArray[1], grassArray[2], grassArray[0], grassArray[4], grassArray[5], grassArray[3], grassArray[7], grassArray[8], grassArray[6]];
}

function moveUp() {
    grassArray[6].y += 2160;
    grassArray[7].y += 2160;
    grassArray[8].y += 2160;
    grassArray = [grassArray[6], grassArray[7], grassArray[8], grassArray[0], grassArray[1], grassArray[2], grassArray[3], grassArray[4], grassArray[5]];
}

function moveDown() {
    grassArray[0].y -= 2160;
    grassArray[1].y -= 2160;
    grassArray[2].y -= 2160;
    grassArray = [grassArray[3], grassArray[4], grassArray[5], grassArray[6], grassArray[7], grassArray[8], grassArray[0], grassArray[1], grassArray[2]];
}

// ==========================================
// HUD (only touches the DOM when a value actually changed)
// ==========================================
const hudCache = {};
function setHud(id, prop, value) {
    const key = id + ":" + prop;
    if (hudCache[key] === value) return;
    hudCache[key] = value;
    const el = document.getElementById(id);
    if (!el) return;
    if (prop === "width") el.style.width = value;
    else el.textContent = value;
}

function updateUI() {
    const maxHealth = PlayerStats.maxHealth;
    const maxMagic = PlayerStats.maxMagic;
    const hp = player && player.hp !== undefined ? player.hp : maxHealth;
    const mp = player && player.magic !== undefined ? player.magic : maxMagic;

    setHud("health-fill", "width", Math.min(100, (hp / maxHealth) * 100) + "%");
    setHud("health-text", "text", Math.ceil(hp) + "/" + maxHealth);
    setHud("magic-fill", "width", Math.min(100, (mp / maxMagic) * 100) + "%");
    setHud("magic-text", "text", Math.ceil(mp) + "/" + maxMagic);
    setHud("xp-text", "text", "Level " + PlayerStats.level);
    setHud("xp-fill", "width", Math.min(100, (PlayerStats.xp / PlayerStats.xpToNext) * 100) + "%");
    setHud("hud-perks-count", "text", String(Math.floor(PlayerStats.souls)));
    updateRoundHud();
}

// ==========================================
// ROUND HUD (label, goal, kill progress / boss health)
// ==========================================
const ROUND_BAR_INNER_WIDTH = 308;   // CSS: 340 hud - 2*14 padding - 2 border - 2 bar border
let lastRoundShown = 0;
let lastKillsShown = -1;

function updateRoundHud() {
    if (!window.RoundManager) return;
    const hud = document.getElementById("round-hud");
    if (!hud) return;

    const round = RoundManager.round;
    const req = RoundManager.roundRequirements[round];
    const isBoss = req === "boss";
    let pct, text, goal;

    if (isBoss) {
        const boss = enemies.find((e) => e.isBoss && !e.optionalBoss && !e.dead);
        goal = "⚠ BOSS ENCOUNTER";
        if (boss) {
            pct = Math.max(0, (boss.hp / boss.maxHp) * 100);
            text = "BOSS  " + Math.max(0, Math.ceil(boss.hp)) + " / " + boss.maxHp;
        } else {
            pct = window.bossSpawnedThisRound ? 0 : 100;
            text = window.bossSpawnedThisRound ? "BOSS DEFEATED" : "THE BOSS APPROACHES...";
        }
    } else {
        const kills = Math.min(RoundManager.killsThisRound, req);
        const left = req - kills;
        goal = left > 0 ? "Defeat " + left + " more enem" + (left === 1 ? "y" : "ies") : "Round complete!";
        pct = (kills / req) * 100;
        text = kills + " / " + req;
    }

    setHud("round-label", "text", "ROUND " + round);
    setHud("round-goal", "text", goal);
    setHud("round-bar-text", "text", text);
    setHud("round-bar-fill", "width", pct + "%");

    const bar = document.getElementById("round-bar");
    if (bar && hudCache["round-seg"] !== req) {
        hudCache["round-seg"] = req;
        bar.style.setProperty("--seg-w", isBoss ? "0px" : (ROUND_BAR_INNER_WIDTH / req) + "px");
    }
    if (hudCache["round-boss"] !== isBoss) {
        hudCache["round-boss"] = isBoss;
        hud.classList.toggle("boss", isBoss);
    }

    // animations: new round banner / kill pulse (restarted by toggling the class)
    const kills = RoundManager.killsThisRound;
    if (round !== lastRoundShown) {
        lastRoundShown = round;
        lastKillsShown = kills;
        hud.classList.remove("pulse", "new-round"); void hud.offsetWidth; hud.classList.add("new-round");
    } else if (kills > lastKillsShown) {
        lastKillsShown = kills;
        hud.classList.remove("pulse"); void hud.offsetWidth; hud.classList.add("pulse");
    } else {
        lastKillsShown = kills;
    }
}

function resetHudCache() {
    for (const k in hudCache) delete hudCache[k];
    lastRoundShown = 0;
    lastKillsShown = -1;
}

function showHudHints() { ["hud-hints", "round-hud"].forEach((id) => { const el = document.getElementById(id); if (el) el.classList.remove("hidden"); }); }
function hideHudHints() { ["hud-hints", "round-hud"].forEach((id) => { const el = document.getElementById(id); if (el) el.classList.add("hidden"); }); }

// ==========================================
// PASSIVE REGENERATION (Celestial Vitality / Astral Attunement), once per 5 s of game time
// ==========================================
let passiveRegenTimer = 0;
const PASSIVE_REGEN_TICKS = ticksFromSeconds(5);

function runPassiveRegeneration() {
    if (!player || gameOver) return;
    if (!(PlayerStats.healthRegen > 0 || PlayerStats.magicRegen > 0)) return;

    passiveRegenTimer++;
    if (passiveRegenTimer < PASSIVE_REGEN_TICKS) return;
    passiveRegenTimer = 0;

    if (PlayerStats.healthRegen > 0) {
        const got = healPlayer(PlayerStats.healthRegen);
        if (got > 0) Effects.text(PLAYER_CENTER.x - 40, PLAYER_CENTER.y - 80, "+" + Math.round(got), "#ff6b9d", 16);
    }
    if (PlayerStats.magicRegen > 0) {
        const got = restoreMagic(PlayerStats.magicRegen);
        if (got > 0) Effects.text(PLAYER_CENTER.x + 40, PLAYER_CENTER.y - 80, "+" + Math.round(got), "#33ccff", 16);
    }
}
