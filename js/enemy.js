"use strict";

// ==========================================
// ENEMY STATE & VARIABLES
// Per-enemy state (animation timers, "touching player" flag) lives ON the enemy
// object. The old parallel arrays could fall out of sync after a restart.
// ==========================================
let enemies = [];
let enemySprite = "images/enemy/demon/movement/demon-move_0.png";
let spawnCountdown = 0;   // ticks until the next spawn

window.bossSpawnedThisRound = false;
window.asmodeusSpawnedThisRound = false;

function clearEnemies() {
    enemies = [];
    spawnCountdown = 0;
}

function sweepDeadEnemies() {
    if (enemies.some((e) => e.dead)) enemies = enemies.filter((e) => !e.dead);
}

function initEnemyState(e) {
    e.animWait = 5;
    e.animPos = 0;
    e.canMove = true;      // false while touching the player
    e.lastHitTime = 0;     // tick of the last hit (health bar visibility)
    e.dead = false;
}

// ==========================================
// SPAWNING (driven by the game loop, so it pauses with the game)
// ==========================================
function getRandomInterval() {
    // Random delay in ticks. Gets shorter every round, with a floor.
    const round = window.RoundManager ? window.RoundManager.round : 1;
    const factor = Math.max(BALANCE.spawnTighteningFloor, 1 - BALANCE.spawnTighteningPerRound * (round - 1));
    const lo = BALANCE.spawnDelayMs.min * factor;
    const hi = BALANCE.spawnDelayMs.max * factor;
    return Math.max(1, Math.round((lo + Math.random() * (hi - lo)) / TICK_MS));
}

function updateSpawner() {
    if (spawnCountdown > 0) { spawnCountdown--; return; }
    spawnEnemy();
    spawnCountdown = getRandomInterval();
}

function spawnBossComponent(opts) {
    const size = 400 * imagesScale * (opts.scale || 1);
    const boss = new Component(size, size, "images/boss/demon-lord.png", 1280 + size, 360 - size / 2, "image");
    initEnemyState(boss);
    boss.maxHp = opts.hp;
    boss.hp = boss.maxHp;
    boss.isBoss = true;
    boss.optionalBoss = !!opts.optional;
    boss.glow = opts.glow || null;
    boss.label = opts.label || null;
    enemies.push(boss);
    return boss;
}

function spawnEnemy() {
    if (enemies.length >= BALANCE.maxEnemiesOnScreen) return;

    if (window.RoundManager && window.RoundManager.isBossRound()) {
        if (!window.bossSpawnedThisRound) {
            spawnBossComponent({ hp: window.RoundManager.getBossMaxHP() });
            window.bossSpawnedThisRound = true;
        }
        return;   // no grunts during a boss round
    }

    // Asmodeus upgrade: optional boss, once per round if the round roll succeeded
    if (window.UpgradeManager && UpgradeManager.has("asmodeus") && window.RoundManager &&
        RoundManager.asmodeusRoll && !window.asmodeusSpawnedThisRound &&
        RoundManager.killsThisRound >= BALANCE.asmodeus.spawnAfterKills) {
        window.asmodeusSpawnedThisRound = true;
        spawnBossComponent({ hp: RoundManager.getBossMaxHP(), optional: true, scale: 1.25, glow: "#ff3366", label: "ASMODEUS" });
        if (window.Effects) Effects.text(640, 120, "ASMODEUS APPROACHES", "#ff3366", 26);
        return;
    }

    const eW = 288 * imagesScale;
    const eH = 311 * imagesScale;
    const e = new Component(eW, eH, enemySprite, 0, 0, "image");
    const side = Math.floor(Math.random() * 4) + 1;
    if (side === 1) { e.x = -eW / 2; e.y = Math.random() * 720 - eH / 2; }
    else if (side === 2) { e.x = 1280 - eW / 2; e.y = Math.random() * 720 - eH / 2; }
    else if (side === 3) { e.x = Math.random() * 1280 - eW / 2; e.y = 720 - eH / 2; }
    else { e.x = Math.random() * 1280 - eW / 2; e.y = -eH / 2; }

    initEnemyState(e);
    e.maxHp = window.RoundManager ? window.RoundManager.getEnemyMaxHP() : 2 + Math.floor(score / 10);
    e.hp = e.maxHp;
    enemies.push(e);
}

// ==========================================
// ENEMY ANIMATION ASSETS
// ==========================================
let enemyMovementAnimation = [];
for (let n = 0; n < 16; n++) {
    enemyMovementAnimation.push(new Image());
    enemyMovementAnimation[n].src = "images/enemy/demon/movement/demon-move_" + n.toString() + ".png";
}

let enemyAttackAnimation = [];
for (let n = 0; n < 8; n++) {
    enemyAttackAnimation.push(new Image());
    enemyAttackAnimation[n].src = "images/enemy/demon/attack/demon-attack_" + n.toString() + ".png";
}

function enemyMovementAnimationFunction(e) {
    if (e.isBoss) return;   // the boss uses its own single sprite
    if (e.animWait === 0) {
        e.image = enemyMovementAnimation[e.animPos % enemyMovementAnimation.length];
        e.animPos = (e.animPos + 1) % enemyMovementAnimation.length;
        e.animWait = 5;
    } else {
        e.animWait--;
    }
}

// ==========================================
// ENEMY HEALTH BAR RENDERER
// ==========================================
function drawEnemyHealthBars(ctx) {
    const now = GameArea.frame;
    for (let i = 0; i < enemies.length; i++) {
        const enemy = enemies[i];
        if (!enemy.maxHp || isNaN(enemy.maxHp)) continue;
        const showAlways = enemy.isBoss;
        if (!showAlways && !(enemy.lastHitTime && now - enemy.lastHitTime < BALANCE.enemyHealthBarTicks)) continue;

        const barWidth = showAlways ? 90 : 60;
        const barHeight = showAlways ? 8 : 6;
        const pct = Math.max(0, enemy.hp / enemy.maxHp);
        const barX = enemy.x + enemy.width / 2 - barWidth / 2;
        const barY = enemy.y - 15;

        ctx.fillStyle = "rgba(0, 0, 0, 0.6)";
        ctx.fillRect(barX, barY, barWidth, barHeight);
        ctx.fillStyle = enemy.optionalBoss ? "#ff3366" : (enemy.isBoss ? "#ffc048" : "#ff0000");
        ctx.fillRect(barX, barY, barWidth * pct, barHeight);

        if (enemy.label) {
            ctx.save();
            ctx.textAlign = "center";
            ctx.font = "bold 14px Arial";
            ctx.fillStyle = "#ff3366";
            ctx.fillText(enemy.label, barX + barWidth / 2, barY - 6);
            ctx.restore();
        }
    }
}
