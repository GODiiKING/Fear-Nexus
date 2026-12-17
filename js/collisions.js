"use strict";

// ==========================================
// HELPERS
// ==========================================
function enemyCenter(e) {
    return { x: e.x + e.width / 2, y: e.y + e.height / 2 };
}

function getMaxHealth() { return window.PlayerStats ? PlayerStats.maxHealth : 100; }
function getMaxMagic() { return window.PlayerStats ? PlayerStats.maxMagic : 100; }

/** Heals the player (never lowers health, respects the real max). Returns the amount healed. */
function healPlayer(amount) {
    if (!player) return 0;
    const before = player.hp;
    player.hp = Math.max(before, Math.min(getMaxHealth(), before + amount));
    return player.hp - before;
}

/** Restores magic (never lowers magic, respects the real max). Returns the amount restored. */
function restoreMagic(amount) {
    if (!player) return 0;
    const before = player.magic;
    player.magic = Math.max(before, Math.min(getMaxMagic(), before + amount));
    return player.magic - before;
}

// ==========================================
// BULLET MOVEMENT
// ==========================================
function updateBullets() {
    if (!bulletActive) return;

    const bullet1Turn = ((Math.random()) * 3) * Math.PI / 180;
    const bullet2Turn = 0;
    const bullet3Turn = ((Math.random() - 1) * 3) * Math.PI / 180;

    bullet1.x += bulletSpeed * Math.cos(bulletAngle + bullet1Turn);
    bullet1.y += bulletSpeed * Math.sin(bulletAngle + bullet1Turn);

    bullet2.x += bulletSpeed * Math.cos(bulletAngle + bullet2Turn);
    bullet2.y += bulletSpeed * Math.sin(bulletAngle + bullet2Turn);

    bullet3.x += bulletSpeed * Math.cos(bulletAngle + bullet3Turn);
    bullet3.y += bulletSpeed * Math.sin(bulletAngle + bullet3Turn);

    if (bullet1.x > 1280 || bullet1.x < 0 || bullet1.y < 0 || bullet1.y > 720) {
        canShoot = true;
    }
}

// ==========================================
// DAMAGE + DEATH PIPELINE (single place for every damage source)
// opts.source : 'normal' | 'health' | 'magic' | 'astra' | 'aura' | 'zone'
//   'health' / 'magic' = projectile of ability 1 / 2 (they feed Lifesteal / Manasteal)
// opts.bonus  : apply Horde Cleaver / Titan Slayer perk damage
// Returns true when this hit killed the enemy.
// ==========================================
function damageEnemy(enemy, amount, opts) {
    opts = opts || {};
    if (!enemy || enemy.dead) return false;

    let dmg = amount;
    if (opts.bonus && window.PlayerStats) {
        dmg += enemy.isBoss ? PlayerStats.bossDamageBonus : PlayerStats.mobDamageBonus;
    }
    enemy.hp -= dmg;
    enemy.lastHitTime = GameArea.frame;

    if (enemy.hp <= 0) {
        enemy.dead = true;
        onEnemyKilled(enemy, opts);
        return true;
    }
    return false;
}

function onEnemyKilled(enemy, opts) {
    const isBoss = enemy.isBoss === true;
    const c = enemyCenter(enemy);
    score += isBoss ? 10 : 1;

    if (window.PlayerStats) {
        PlayerStats.kills++;
        if (opts.source === "health") PlayerStats.healthKills++;
        if (opts.source === "magic") PlayerStats.magicKills++;
        PlayerStats.addSouls(isBoss ? 100 : 50);
        PlayerStats.addXP(isBoss ? 25 : 5);
    }
    if (window.Effects) Effects.text(c.x, c.y - 30, "+" + (isBoss ? 100 : 50), "#d9a3ff", 16);

    // Lifesteal / Manasteal: only for kills made with the matching ability volley
    if (opts.source === "health" && window.UpgradeManager && UpgradeManager.has("lifesteal")) {
        if (Math.random() < BALANCE.lifesteal.chance) {
            const got = healPlayer(BALANCE.lifesteal.amount);
            if (got > 0) {
                Effects.text(PLAYER_CENTER.x, PLAYER_CENTER.y - 90, "+" + Math.round(got) + " HP", "#ff6b9d", 22);
                AudioManager.sfx("heal");
            }
        }
    }
    if (opts.source === "magic" && window.UpgradeManager && UpgradeManager.has("manasteal")) {
        if (Math.random() < BALANCE.manasteal.chance) {
            const got = restoreMagic(BALANCE.manasteal.amount);
            if (got > 0) {
                Effects.text(PLAYER_CENTER.x, PLAYER_CENTER.y - 90, "+" + Math.round(got) + " MP", "#33ccff", 22);
                AudioManager.sfx("mana");
            }
        }
    }

    if (enemy.optionalBoss) {
        // Asmodeus reward: an instant level up. Not part of the round progression.
        Effects.text(640, 160, "ASMODEUS DEFEATED", "#ffc048", 28);
        if (window.PlayerStats) PlayerStats.grantLevel();
    } else if (window.RoundManager) {
        window.RoundManager.registerKill(isBoss);
    }
}

// ==========================================
// BULLET HIT DETECTION
// ==========================================
function checkBulletCollisions() {
    const source = window.abilitySystem ? abilitySystem.volumeSource() : "normal";

    for (let j = 0; j < bullets.length; j++) {
        for (let i = 0; i < enemies.length; i++) {
            const e = enemies[i];
            if (!e || e.dead) continue;

            const isHitX = bullets[j].x > e.x + 27 * imagesScale && bullets[j].x < e.x + (27 + 206) * imagesScale;
            const isHitY = bullets[j].y > e.y + 77 * imagesScale && bullets[j].y < e.y + (77 + 197) * imagesScale;
            if (!(isHitX && isHitY)) continue;

            // Sounds (routed through AudioManager so the Effects / Master volume apply)
            AudioManager.play(shootSound, "effects", 1, true);
            AudioManager.play(alienDeathSound, "effects", 0.9, false);
            const r = Math.random();
            AudioManager.play(r < 0.33 ? alienSpeakSound : (r < 0.66 ? alienSpeakSound2 : alienSpeakSound3), "effects", 0.9, false);

            damageEnemy(e, BALANCE.baseShotDamage, { source: source, bonus: true });

            bullets[j].x = 9999;
            bullets[j].y = 9999;
            break;
        }
    }
    sweepDeadEnemies();
}

// ==========================================
// ENEMY TOUCHING PLAYER
// ==========================================
function damagePlayer(rawAmount) {
    if (!player) return;
    const mitigation = (window.PlayerStats && PlayerStats.damageMitigation) || 0;
    const dmg = rawAmount * (1 - mitigation);
    player.hp = Math.max(0, player.hp - dmg);
    Effects.text(PLAYER_CENTER.x, PLAYER_CENTER.y - 70, "-" + (Math.round(dmg * 10) / 10), "#ff3366", 24);
    Effects.flash("fx-hurt");
    AudioManager.sfx("hurt");
    Haptics.vibrate(80);
}

function checkEnemyPlayerCollisions() {
    const now = GameArea.frame;

    for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.dead) continue;

        const playerXStart = 640 - 37 - player.width * imagesScale;
        const playerXEnd = 640 + (256 - 37) * imagesScale - player.width * imagesScale;
        const playerYStart = 360 - 38 * imagesScale - player.height * imagesScale - 80;
        const playerYEnd = 360 + (150 - 38) * imagesScale - player.height * imagesScale + 50;

        const inRangeX = e.x + 27 * imagesScale > playerXStart && e.x + 27 * imagesScale < playerXEnd;
        const inRangeY = e.y + 79 * imagesScale > playerYStart && e.y + 79 * imagesScale < playerYEnd;

        if (inRangeX && inRangeY) {
            if (now - (window.globalPlayerInvincibleTime || -1e9) > BALANCE.invincibilityTicks) {
                damagePlayer(BALANCE.playerContactDamage);
                window.globalPlayerInvincibleTime = now;
            }
            e.canMove = false;
        } else {
            if (e.canMove === false) e.animPos = 0;
            e.canMove = true;
        }
    }
}

// ==========================================
// ENEMY MOVEMENT (2.5 px per tick, unchanged)
// ==========================================
function moveEnemies() {
    for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.dead || !e.canMove) continue;

        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const angleToPlayer = Math.atan2(dy, dx);
        e.angle = angleToPlayer + Math.PI;
        e.x -= movementSpeed * 5 * Math.cos(angleToPlayer);
        e.y -= movementSpeed * 5 * Math.sin(angleToPlayer);
        enemyMovementAnimationFunction(e);
    }
}
