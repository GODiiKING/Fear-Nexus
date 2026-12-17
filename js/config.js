"use strict";

// ==========================================
// GLOBAL VARIABLES & STATE
// ==========================================

let player;
let bullet1;
let bullet2;
let bullet3;
let crosshair;
let grass1;
let grass2;
let grass3;
let grass4;
let grass5;
let grass6;
let grass7;
let grass8;
let grass9;

let bullets;
let grassArray = [];

let moveForward;
let moveBackwards;
let angle;
let movementSpeed = 0.5;

let highscore = 0;
let score = 0;

let gameOver = false;
let restartScreen;

// Sound effects. They are played through AudioManager so the Master / Effects
// volume settings apply (see js/settings.js).
let shootSound = new Audio('audio/sfx/shootaudio.mp3');
let alienDeathSound = new Audio('audio/sfx/demondie.mp3');
let alienSpeakSound = new Audio('audio/sfx/demontalk.mp3');
let alienSpeakSound2 = new Audio('audio/sfx/demontalk2.mp3');
let alienSpeakSound3 = new Audio('audio/sfx/demontalk3.mp3');
let gameOverSound = new Audio('audio/sfx/gameoveraudio.mp3');

let bulletAngle;
let bulletSpeed = 25;
let canShoot = true;
let shootAnimationOver = true;
let bulletActive = false;

let currentMaxX = 1280;
let currentMinX = -1280;
let currentMaxY = 720;
let currentMinY = -720;

let playerSprite = "images/player/zizius/normal/idle/zizius-idle_shotgun_0.png";
let imagesScale = 0.6;

// ==========================================
// TIMING
// ==========================================
// The game is simulated in fixed 20 ms ticks (50 per second). Everything that
// is a "gameplay timer" is counted in ticks (GameArea.frame) instead of using
// setInterval / Date.now(), so pausing the loop pauses every timer as well.
const TICK_MS = 20;
const ticksFromSeconds = (s) => Math.round((s * 1000) / TICK_MS);

// ==========================================
// BALANCE TABLE (single place to tune numbers)
// ==========================================
const BALANCE = {
    baseShotDamage: 1,
    playerContactDamage: 10,
    invincibilityTicks: ticksFromSeconds(2),
    enemyHealthBarTicks: ticksFromSeconds(3),
    maxEnemiesOnScreen: 8,

    // Enemy spawner: random delay (ms) between spawns, tightening each round.
    spawnDelayMs: { min: 700, max: 2000 },
    spawnTighteningPerRound: 0.05,
    spawnTighteningFloor: 0.5,

    // Abilities 1 (health, key "1") and 2 (magic, key "2")
    abilityChargeSeconds: 10,
    abilityHealthCost: 10,
    abilityMagicCost: 15,

    // Upgrades
    lifesteal: { chance: 0.5, amount: 10 },
    manasteal: { chance: 0.5, amount: 10 },
    aura: { everyNthHealthCast: 2, radius: 170, damage: 2, healPerEnemy: 1 },
    zone: { stillSeconds: 3, radius: 230, shotEverySeconds: 0.6, damage: 1 },
    astra: { cooldownSeconds: 8, damage: 8, beamHalfWidth: 55, beamLength: 1500 },
    asmodeus: { chancePerRound: 0.5, spawnAfterKills: 2 },

    // Number of kills made with a given ability volley that unlock Lifesteal / Manasteal
    killsToUnlockSteal: 2,
    killsToUnlockAsmodeus: 10
};

// Player centre on the 1280x720 canvas (the world scrolls, the player never moves)
const PLAYER_CENTER = { x: 640, y: 360 };
