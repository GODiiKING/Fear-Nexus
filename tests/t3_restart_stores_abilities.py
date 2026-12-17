from tlib import *
srv = serve(GAME_DIR, 8814)
errors=[]
def enemy_speed(pg):
    pg.evaluate("""
      GameLoop.pause('t'); enemies.length=0; spawnCountdown=1e9;
      const e=new Component(172,186,enemySprite,100,100,'image'); initEnemyState(e); e.maxHp=99; e.hp=99; enemies.push(e);
      window.__sx=e.x; window.__sy=e.y; GameLoop.resume('t'); window.__t0=performance.now();""")
    pg.wait_for_timeout(1000)
    return pg.evaluate("(()=>{const e=enemies[0];return Math.hypot(e.x-__sx,e.y-__sy)/((performance.now()-__t0)/1000)})()")

with sync_playwright() as p:
    print("# 3.4 restart after death")
    b,ctx,pg = open_game(p, 8814, errors)
    base = enemy_speed(pg)
    print(f"   baseline enemy speed {base:.1f} px/s (theory 125 px/s)")
    speeds=[]
    for n in range(1,7):
        ev(pg,"player.hp=0"); pg.wait_for_timeout(120)
        assert ev(pg,"gameOver")
        pg.keyboard.press("r"); pg.wait_for_timeout(150)
        # mash dialogue-ish keys that used to create loops
        pg.keyboard.press("z"); pg.keyboard.press("z"); pg.keyboard.press("x"); pg.keyboard.press("x")
        speeds.append(enemy_speed(pg))
        check(f"restart #{n}: exactly 1 loop, no store left open, run state clean", loops20(pg)==1 and not ev(pg,"StoreRouter.isOpen()") and not ev(pg,"gameOver") and ev(pg,"[RoundManager.round,PlayerStats.level,player.hp,player.magic,score]")==[1,1,100,100,0], f"loops={loops20(pg)}")
    check("enemy speed unchanged after 6 restarts (+/-12% of baseline)", all(abs(s-base)/base<0.12 for s in speeds), f"base={base:.0f} speeds={[round(s) for s in speeds]}")
    # Z opens store after restarts (used to be broken by duplicated listeners)
    ev(pg,"GameLoop.clearAll()"); pg.keyboard.press("z"); 
    check("Z opens the Upgrade Store after 6 restarts (no duplicated listeners)", ev(pg,"StoreRouter.current")=="upgrade")
    pg.keyboard.press("z")
    # spawn behaviour: enemies spawn at sane rate after restart, array consistency
    ev(pg,"clearEnemies()"); 
    pg.evaluate("GameLoop.pause('t')"); 
    pg.evaluate("for(let i=0;i<500;i++) updateGameArea()")   # 10 s of game time
    spawned = ev(pg,"enemies.length")
    check("spawner after restarts is in a sane range (1..8 enemies in 10 s)", 1<=spawned<=8, f"{spawned}")
    check("enemy state lives on the enemy objects (no parallel arrays)", ev(pg,"typeof enemiesWaitTime")=="undefined" and ev(pg,"enemies.every(e=>typeof e.animWait==='number')"))
    # spawn timer frozen in game time / interval no longer shrinks
    r1=ev(pg,"(()=>{const a=[];for(let i=0;i<200;i++)a.push(getRandomInterval());return [Math.min(...a),Math.max(...a)]})()")
    ev(pg,"for(let i=0;i<5;i++){ GameLoop.resume('t'); GameLoop.pause('t'); } NovelEngine.startScene('scene2'); NovelEngine.cancel(); GameLoop.pause('t')")
    r2=ev(pg,"(()=>{const a=[];for(let i=0;i<200;i++)a.push(getRandomInterval());return [Math.min(...a),Math.max(...a)]})()")
    check("spawn interval range is stable (does not shrink with scenes/restarts)", r1[1]>=60 and abs(r1[1]-r2[1])<12, f"{r1} vs {r2}")
    # perks persist, upgrades reset
    ev(pg,"GameLoop.resume('t'); PlayerStats.souls=5000; PerkManager.buy('mobDamage'); UpgradeManager.owned.lifesteal=true; PlayerStats.increaseHealth(); player.hp=0")
    pg.wait_for_timeout(150); pg.keyboard.press("r"); pg.wait_for_timeout(150)
    check("restart: perks + souls persist, run upgrades / level bonuses reset", ev(pg,"[PerkManager.trees.mobDamage.level,PlayerStats.mobDamageBonus,UpgradeManager.has('lifesteal'),PlayerStats.maxHealth,PlayerStats.souls>0]")==[1,1,False,100,True])
    # death while a bullet is in flight / keys held
    ev(pg,"moveForward=true; bulletActive=true; canShoot=false; player.hp=0"); pg.wait_for_timeout(120); pg.keyboard.press("r"); pg.wait_for_timeout(100)
    check("restart clears held keys and bullet state", ev(pg,"[moveForward,bulletActive,canShoot]")==[False,False,True])
    b.close()

    print("# 3.12 store switching / 3.5 hints")
    b,ctx,pg = open_game(p, 8814, errors)
    vis = lambda id: not ev(pg,f"document.getElementById('{id}').classList.contains('hidden')")
    pg.keyboard.press("z"); check("Z opens Upgrade Store, game paused", vis("upgrade-panel") and not vis("perk-panel") and not ev(pg,"GameLoop.isRunning()"))
    pg.keyboard.press("x"); check("X while Upgrade open switches to Perk Store", vis("perk-panel") and not vis("upgrade-panel") and not ev(pg,"GameLoop.isRunning()") and loops20(pg)==0)
    pg.keyboard.press("z"); check("Z while Perk open switches to Upgrade Store", vis("upgrade-panel") and not vis("perk-panel") and not ev(pg,"GameLoop.isRunning()"))
    ok=True
    for i in range(30):
        pg.keyboard.press("x" if i%2==0 else "z")
        both = vis("upgrade-panel") and vis("perk-panel")
        if both or ev(pg,"GameLoop.isRunning()"): ok=False
    check("30 rapid Z/X switches: never both open, never unpaused", ok)
    pg.keyboard.press("z" if ev(pg,"StoreRouter.current")=="upgrade" else "x"); pg.wait_for_timeout(50)
    check("pressing the active store's key closes it and resumes (1 loop)", not vis("upgrade-panel") and not vis("perk-panel") and loops20(pg)==1)
    pg.keyboard.press("z"); pg.keyboard.press("Escape")
    check("ESC closes an open store and resumes (no pause menu)", not ev(pg,"StoreRouter.isOpen()") and ev(pg,"GameLoop.isRunning()") and not ev(pg,"PauseMenu.isOpen"))
    pg.keyboard.down("z"); pg.wait_for_timeout(700); pg.keyboard.up("z")
    check("holding Z does not flicker the store (auto-repeat ignored)", ev(pg,"StoreRouter.current")=="upgrade")
    pg.keyboard.press("z")
    # no unintended purchase / action from key presses; stores closed during dialogue
    ev(pg,"PlayerStats.souls=1000"); pg.keyboard.press("z"); pg.keyboard.press("1"); pg.keyboard.press("2")
    check("1/2 while store open do nothing, no purchase", ev(pg,"player.hp")==100 and ev(pg,"player.magic")==100 and ev(pg,"PlayerStats.souls")==1000)
    pg.keyboard.press("z")
    ev(pg,"NovelEngine.startScene('scene1')"); pg.keyboard.press("z"); pg.keyboard.press("x")
    check("Z/X ignored during dialogue", not ev(pg,"StoreRouter.isOpen()"))
    ev(pg,"NovelEngine.completeScene()")
    pg.keyboard.press("Escape"); pg.keyboard.press("z"); pg.keyboard.press("x")
    check("Z/X ignored while pause menu open", not ev(pg,"StoreRouter.isOpen()"))
    pg.keyboard.press("Escape")
    # level-up forced choice, store cannot open
    ev(pg,"PlayerStats.addXP(20)"); pg.keyboard.press("z"); pg.keyboard.press("Escape")
    check("level-up panel blocks stores and ESC; game stays paused", ev(pg,"LevelUpManager.isOpen") and not ev(pg,"StoreRouter.isOpen()") and not ev(pg,"PauseMenu.isOpen") and not ev(pg,"GameLoop.isRunning()"))
    pg.click("#levelup-panel .reward-card:first-child"); pg.wait_for_timeout(50)
    check("choosing a reward resumes the game; max HP +20 & full heal", ev(pg,"GameLoop.isRunning()") and ev(pg,"[PlayerStats.maxHealth,player.hp]")==[120,120])
    # hints bar
    txt = ev(pg,"document.getElementById('hud-hints').innerText")
    check("on-screen hints show Z Upgrade Store and X Perk Store", "Upgrade Store" in txt and "Perk Store" in txt and ev(pg,"getComputedStyle(document.getElementById('hud-hints')).pointerEvents")=="none", txt.replace("\n"," "))
    # HUD store icons route through the same router
    pg.click(".store-item >> nth=0"); pg.wait_for_timeout(60)
    check("HUD store icon opens the Upgrade Store through the router", ev(pg,"StoreRouter.current")=="upgrade" and ev(pg,"player.hp")==120)
    pg.keyboard.press("z")
    b.close()

    print("# 3.10 abilities, lifesteal, manasteal")
    b,ctx,pg = open_game(p, 8814, errors)
    pg.keyboard.press("1"); pg.wait_for_timeout(60)
    check("ability 1 press: exactly -10 HP, 1 charge", ev(pg,"[player.hp,abilitySystem.data.square.charges,player.magic]")==[90,2,100], str(ev(pg,"[player.hp,abilitySystem.data.square.charges,player.magic]")))
    pg.keyboard.down("1"); pg.wait_for_timeout(300); pg.keyboard.up("1")
    check("holding key 1 does not repeat the ability", ev(pg,"player.hp")==90)
    ev(pg,"canShoot=true; bulletActive=false")
    pg.keyboard.press("2"); pg.wait_for_timeout(60)
    check("ability 2 press: exactly -15 magic, HP untouched", ev(pg,"[player.hp,player.magic,abilitySystem.data.triangle.charges]")==[90,85,2])
    # after restarts the cost must still be single
    for _ in range(3):
        ev(pg,"player.hp=0"); pg.wait_for_timeout(100); pg.keyboard.press("r"); pg.wait_for_timeout(100)
    pg.keyboard.press("1"); pg.wait_for_timeout(60)
    check("after 3 restarts ability 1 still costs exactly 10 HP and 1 charge", ev(pg,"[player.hp,abilitySystem.data.square.charges]")==[90,2])
    # not enough resources
    ev(pg,"canShoot=true; bulletActive=false; player.hp=10"); pg.keyboard.press("1")
    check("ability 1 with HP<=cost is refused, nothing deducted", ev(pg,"[player.hp,abilitySystem.data.square.charges]")==[10,2])
    # charge regen is game-time and pause-safe
    ev(pg,"GameLoop.pause('t'); abilitySystem.data.square.charges=0; abilitySystem.chargeTimer=0; for(let i=0;i<500;i++) abilitySystem.tick();")
    check("charge regenerates after 10 s of GAME time", ev(pg,"abilitySystem.data.square.charges")==1)

    # lifesteal: the bug (HP > 100 lowered to 100) + scoping to health volleys + chance + kill trigger
    def kill_with(source, hp0=120, mp0=100, rnd=0.0):
        pg.evaluate(f"""(()=>{{ GameLoop.pause('t'); PlayerStats.maxHealth=120; PlayerStats.maxMagic=120; player.hp={hp0}; player.magic={mp0}; enemies.length=0;
          Math.random=()=>{rnd};
          const e=new Component(172,186,enemySprite,0,0,'image'); initEnemyState(e); e.maxHp=1; e.hp=1; enemies.push(e);
          bulletActive=true; abilitySystem.volley='{source}';
          bullets[0].x=e.x+80*0.6*2; bullets[0].y=e.y+150*0.6; checkBulletCollisions(); }})()""")
        return ev(pg,"[player.hp, player.magic, enemies.length]")
    ev(pg,"UpgradeManager.owned.lifesteal=true; UpgradeManager.owned.manasteal=true")
    r=kill_with("health", 120, 100); check("LIFESTEAL at HP 120/120 never lowers HP (old bug: 120->100)", r[0]==120 and r[2]==0, str(r))
    r=kill_with("health", 60, 100);  check("Lifesteal: kill with health-ability volley heals +10", r[0]==70 and r[1]==100, str(r))
    r=kill_with("normal", 60, 60);   check("Lifesteal/Manasteal do NOT trigger on normal shots", r[0]==60 and r[1]==60, str(r))
    r=kill_with("magic", 60, 60);    check("Manasteal: kill with magic-ability volley restores +10 magic, HP untouched", r[0]==60 and r[1]==70, str(r))
    r=kill_with("health", 60, 60);   check("Lifesteal does not give magic", r[1]==60, str(r))
    r=kill_with("health", 60, 100, rnd=0.99); check("Lifesteal chance can fail (50% baseline)", r[0]==60, str(r))
    b.close()
print("errors:", errors)
summary()
