"use strict";

// ==========================================
// BROWSER-UI HARDENING (runs immediately, before the game starts)
// Rapid clicking can start a text selection or an image drag, and the browser's own mouse
// UI (including the context menu) can then take over. Block every one of those paths.
// ==========================================
(function hardenPointerInput() {
    const isFormControl = (t) => t && t.closest && t.closest("input, select, textarea, label");
    const stop = (e) => { e.preventDefault(); };
    // capture phase on window AND document: nothing can swallow the event before us
    window.addEventListener("contextmenu", stop, true);
    document.addEventListener("contextmenu", stop, true);
    document.addEventListener("auxclick", (e) => { if (e.button !== 0) e.preventDefault(); }, true);
    document.addEventListener("dragstart", stop, true);
    document.addEventListener("selectstart", (e) => { if (!isFormControl(e.target)) e.preventDefault(); }, true);
    // mousedown default (text selection start, middle-click autoscroll) is blocked outside form controls
    document.addEventListener("mousedown", (e) => { if (!isFormControl(e.target) && e.button !== 0) e.preventDefault(); }, true);
    // keyboard route to the menu (Menu key, Shift+F10)
    document.addEventListener("keydown", (e) => { if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) e.preventDefault(); }, true);
})();

// ==========================================
// GAME AREA (canvas only; it does NOT own a timer any more)
// ==========================================
const GameArea = {
    canvas: document.createElement("canvas"),
    context: null,
    interval: null,   // id of THE one game-loop interval (managed only by GameLoop)
    frame: 0,         // number of simulated ticks = the game clock

    start: function () {
        this.canvas.width = 1280;
        this.canvas.height = 720;
        this.context = this.canvas.getContext("2d");
        this.canvas.id = "GameWindow";
        const container = document.getElementById("game-container");
        container.insertBefore(this.canvas, container.firstChild);
    },

    clear: function () {
        this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
};

// ==========================================
// GAME LOOP CONTROLLER
// The ONLY code that creates / clears the game interval. Systems that need the game
// to stand still (dialogue, stores, level-up, pause menu, victory) register a *reason*.
// The loop runs if and only if there is no reason, so it can never be started twice and
// one system can never resume the game while another still needs it paused.
// ==========================================
const GameLoop = {
    reasons: new Set(),

    pause(reason) { this.reasons.add(reason); this._sync(); },
    resume(reason) { this.reasons.delete(reason); this._sync(); },
    has(reason) { return this.reasons.has(reason); },
    clearAll() { this.reasons.clear(); this._sync(); },
    isRunning() { return GameArea.interval !== null; },

    _sync() {
        const shouldRun = this.reasons.size === 0 && !!GameArea.context;
        if (shouldRun && GameArea.interval === null) {
            GameArea.interval = setInterval(updateGameArea, TICK_MS);
        } else if (!shouldRun && GameArea.interval !== null) {
            clearInterval(GameArea.interval);
            GameArea.interval = null;
        }
    }
};

// ==========================================
// WORLD CONSTRUCTION / RESET
// ==========================================
const GRASS_LAYOUT = [
    ["images/background/bg3.png", -1280, 720], ["images/background/bg3.png", 0, 720], ["images/background/bg3.png", 1280, 720],
    ["images/background/bg3.png", -1280, 0],   ["images/background/bg2.png", 0, 0],   ["images/background/bg3.png", 1280, 0],
    ["images/background/bg3.png", -1280, -720], ["images/background/bg1.png", 0, -720], ["images/background/bg3.png", 1280, -720]
];
let grassTiles = [];

function buildWorldOnce() {
    player = new Component(313 * imagesScale, 207 * imagesScale, playerSprite,
        640 - (313 * imagesScale) / 2, 360 - (202 * imagesScale) / 2, "player", 0);

    grassTiles = GRASS_LAYOUT.map((g) => new Component(1280, 720, g[0], g[1], g[2], "grass"));
    [grass1, grass2, grass3, grass4, grass5, grass6, grass7, grass8, grass9] = grassTiles;

    bullet1 = new Component(100, 2, "images/bullet/bullet1.png", -10, -2, "image");
    bullet2 = new Component(100, 2, "images/bullet/bullet2.png", -10, -2, "image");
    bullet3 = new Component(100, 2, "images/bullet/bullet1.png", -10, -2, "image");
    bullets = [bullet1, bullet2, bullet3];

    crosshair = new Component(40, 40, "images/crosshair/crosshair.png", 640, 360, "image");
    restartScreen = new Component(1280, 720, "images/gameover/gameoverbg.png", 0, 0, "image");
}

function resetWorld() {
    grassTiles.forEach((g, i) => { g.x = GRASS_LAYOUT[i][1]; g.y = GRASS_LAYOUT[i][2]; });
    grassArray = grassTiles.slice();
    currentMaxX = 1280; currentMinX = -1280; currentMaxY = 720; currentMinY = -720;
    bullets.forEach((b) => { b.x = -10; b.y = -2; });
    crosshair.x = 640; crosshair.y = 360;
    player.angle = 0;
    angle = 0;
}

// ==========================================
// NEW RUN (used for the first start AND for every restart)
// Everything that belongs to a run is reset here, nothing is "compensated" elsewhere.
// ==========================================
function newRun(showIntro) {
    // 1. stop everything that could still be running
    NovelEngine.cancel();
    GameLoop.clearAll();
    StoreRouter.close(true);
    LevelUpManager.reset();
    PauseMenu.reset();
    document.getElementById("victory-panel").classList.add("hidden");

    // 2. reset state
    gameOver = false;
    score = 0;
    GameArea.frame = 0;
    window.globalPlayerInvincibleTime = -1e9;
    moveForward = false;
    moveBackwards = false;
    canShoot = true;
    bulletActive = false;
    shootAnimationOver = true;
    passiveRegenTimer = 0;

    PlayerStats.resetRun();      // level / xp / max health / max magic / kill counters
    PerkManager.applyAll();      // perks are permanent: re-apply their bonuses
    UpgradeManager.resetRun();   // run-only upgrades
    RoundManager.reset();
    abilitySystem.reset();
    clearEnemies();
    resetWorld();
    Effects.reset();
    Notifier.reset();
    resetHudCache();

    player.hp = PlayerStats.maxHealth;
    player.magic = PlayerStats.maxMagic;

    showUI();
    updateUI();

    // 3. go
    if (showIntro) NovelEngine.startScene("scene1");
    else GameLoop._sync();
}

function startGame() {
    if (window.__fearNexusStarted) return;          // never initialise twice
    window.__fearNexusStarted = true;

    GameArea.start();
    buildWorldOnce();
    initInput();

    highscore = parseInt(GameStorage.get("fearNexus.highscore") || "0", 10) || 0;
    newRun(true);
}

function restartGame() {
    newRun(false);
}

// ==========================================
// INPUT: registered exactly once
// ==========================================
function pointerToCanvas(e) {
    // Correct for CSS scaling (fit-to-screen / fullscreen) and the canvas border
    const c = GameArea.canvas;
    const rect = c.getBoundingClientRect();
    const sx = rect.width / c.offsetWidth || 1;
    const border = c.clientLeft || 0;
    const innerW = c.clientWidth * sx;
    const innerH = c.clientHeight * sx;
    return {
        x: (e.clientX - rect.left - border * sx) * (c.width / innerW),
        y: (e.clientY - rect.top - (c.clientTop || 0) * sx) * (c.height / innerH)
    };
}

function updateAim(e) {
    if (!player || !crosshair) return;
    const p = pointerToCanvas(e);
    angle = Math.atan2(p.y - player.y - 75, p.x - player.x - 128);
    player.angle = angle;
    crosshair.x = p.x - 20;
    crosshair.y = p.y - 17;
}

function isGameplayActive() {
    return GameLoop.isRunning() && !gameOver;
}

function onKeyDown(e) {
    const tag = e.target && e.target.tagName;
    const typing = tag === "TEXTAREA" || (tag === "INPUT" && e.target.type === "text");
    if (typing) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;   // leave browser shortcuts alone

    const k = (e.key || "").toLowerCase();

    if (k === "escape") {
        e.preventDefault();
        if (!e.repeat) PauseMenu.handleEscape();
        return;
    }

    if (k === "w") { moveForward = true; return; }
    if (k === "s") { moveBackwards = true; return; }

    if (e.repeat) return;   // holding a key must not toggle stores / spam abilities

    if (k === "r") {
        if (gameOver) restartGame();
        return;
    }
    if (k === "z") { e.preventDefault(); StoreRouter.toggle("upgrade"); return; }
    if (k === "x") { e.preventDefault(); StoreRouter.toggle("perk"); return; }
    if ((k === "1" || k === "2") && isGameplayActive()) {
        abilitySystem.handleKey(k);
    }
}

function onKeyUp(e) {
    const k = (e.key || "").toLowerCase();
    if (k === "w") moveForward = false;
    else if (k === "s") moveBackwards = false;
}

function onMouseDown(e) {
    // Dialogue is handled exclusively by NovelEngine (left button inside the textbox).
    if (e.button !== 0) return;                       // right / middle button have no gameplay action
    if (!isGameplayActive()) return;
    // the click that just advanced / ended a dialogue must not also fire a shot
    if (performance.now() - NovelEngine.lastPointerAt < 250) return;
    if (e.target && e.target.closest && e.target.closest(".store-item, button, input, select, label, .reward-card")) return;

    updateAim(e);
    // Left click: Astra if it is unlocked and ready, otherwise the normal shot.
    if (abilitySystem.tryAstra()) return;
    Shoot(e);
}

function initInput() {
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("mousemove", updateAim);
    window.addEventListener("mousedown", onMouseDown);
    // never leave W / S "stuck" when focus is lost
    window.addEventListener("blur", () => { moveForward = false; moveBackwards = false; });
}

// ==========================================
// MAIN REFRESH TICK LOOP
// ==========================================
function stepSimulation() {
    moveEnemies();
    updateBullets();
    checkBulletCollisions();
    checkEnemyPlayerCollisions();
    updateSpawner();
    runPassiveRegeneration();
    abilitySystem.tick();
    Notifier.tick();
    sweepDeadEnemies();

    if (player.hp <= 0) handlePlayerDeath();
}

function updateGameArea() {
    GameArea.frame++;
    GameArea.clear();
    const ctx = GameArea.context;

    if (!gameOver) stepSimulation();

    grassArray.forEach((grass) => grass.update());
    player.update();
    abilitySystem.draw(ctx);
    bullets.forEach((bullet) => bullet.update());
    crosshair.update();
    for (let i = 0; i < enemies.length; i++) enemies[i].update();

    drawEnemyHealthBars(ctx);
    Effects.draw(ctx);
    updateUI();

    ctx.textAlign = "center";

    if (gameOver) {
        restartScreen.update();
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 20px Arial";
        ctx.fillText("High Score: " + highscore.toString(), 640, 650);
    }
}

// ==========================================
// DEATH / GAME OVER
// ==========================================
function handlePlayerDeath() {
    if (gameOver) return;
    if (UpgradeManager.consumeRevival()) {
        player.hp = Math.max(1, Math.floor(PlayerStats.maxHealth * 0.5));
        window.globalPlayerInvincibleTime = GameArea.frame + ticksFromSeconds(1);   // brief grace period
        Effects.ring(PLAYER_CENTER.x, PLAYER_CENTER.y, 260, "#ffffff", 30, true);
        Effects.text(PLAYER_CENTER.x, PLAYER_CENTER.y - 100, "REVIVED", "#ffffff", 30);
        Effects.flash("fx-heal");
        AudioManager.sfx("revive");
        Haptics.vibrate([60, 40, 60]);
        return;
    }
    endGame();
}

function endGame() {
    gameOver = true;
    if (highscore < score) {
        highscore = score;
        GameStorage.set("fearNexus.highscore", highscore);
    }
    hideUI();
    Notifier.reset();
    AudioManager.play(gameOverSound, "effects", 1, true);
    Haptics.vibrate(250);
}

// ==========================================
// UI VISIBILITY
// ==========================================
function hideUI() {
    [".health-group", ".magic-group", ".xp-group", "#hud-hints", "#round-hud", "#astra-indicator"].forEach((sel) => {
        const el = document.querySelector(sel);
        if (el) el.classList.add("hidden");
    });
}

function showUI() {
    [".health-group", ".magic-group", ".xp-group"].forEach((sel) => {
        const el = document.querySelector(sel);
        if (el) el.classList.remove("hidden");
    });
    ["hud-hints", "round-hud"].forEach((id) => { const el = document.getElementById(id); if (el) el.classList.remove("hidden"); });
    abilitySystem.updateAstraHud();
}

// `const` at the top level of a classic script is not a window property; expose what other files probe for.
window.GameArea = GameArea;
window.GameLoop = GameLoop;
