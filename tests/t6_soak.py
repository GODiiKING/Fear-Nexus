from tlib import *
import random
srv = serve(GAME_DIR, 8818)
errors=[]
with sync_playwright() as p:
    b,ctx,pg = open_game(p, 8818, errors, skip_intro=False)
    print("# full real-flow: intro -> round 1 -> kills -> round scene")
    box = pg.locator("#interactiveBox").bounding_box(); cx,cy=box["x"]+box["width"]/2, box["y"]+box["height"]/2
    for _ in range(12):
        if not ev(pg,"NovelEngine.isActive"): break
        pg.mouse.click(cx,cy,button="left"); pg.wait_for_timeout(180)
    check("intro dialogue completed purely with left-clicks inside the box", not ev(pg,"NovelEngine.isActive") and ev(pg,"GameLoop.isRunning()"))
    ev(pg,"PlayerStats.souls=0")
    # kill 5 enemies through the real pipeline
    ev(pg,"for(let i=0;i<5;i++){ const e=new Component(172,186,enemySprite,5000,5000,'image'); initEnemyState(e); e.maxHp=1;e.hp=1; enemies.push(e); damageEnemy(e,5,{source:'normal'});} sweepDeadEnemies()")
    pg.wait_for_timeout(200)
    check("5 kills complete round 1 -> scene starts, game paused", ev(pg,"RoundManager.round")==2 and ev(pg,"NovelEngine.isActive") and not ev(pg,"GameLoop.isRunning()"), str(ev(pg,"[RoundManager.round,NovelEngine.isActive]")))
    check("kills awarded souls (5 x 50)", ev(pg,"PlayerStats.souls")==250, str(ev(pg,"PlayerStats.souls")))
    check("level-up from the 5 kills (25 xp >= 20) is pending behind the dialogue", ev(pg,"LevelUpManager.isOpen"))
    pg.click("#levelup-panel .reward-card:nth-child(2)"); pg.wait_for_timeout(100)
    for _ in range(12):
        if not ev(pg,"NovelEngine.isActive"): break
        pg.mouse.click(cx,cy,button="left"); pg.wait_for_timeout(180)
    check("after round scene: loop resumes with exactly 1 interval", ev(pg,"GameLoop.isRunning()") and loops20(pg)==1, f"loops={loops20(pg)} reasons={ev(pg,'[...GameLoop.reasons]')}")
    pg.wait_for_timeout(2500)
    check("boss spawned in round 2", ev(pg,"enemies.some(e=>e.isBoss && !e.optionalBoss)"))

    print("# victory")
    ev(pg,"RoundManager.round=10; clearEnemies()")
    ev(pg,"RoundManager.completeRound(); ")
    pg.wait_for_timeout(100)
    for _ in range(12):
        if not ev(pg,"NovelEngine.isActive"): break
        pg.mouse.click(cx,cy,button="left"); pg.wait_for_timeout(180)
    vis = not ev(pg,"document.getElementById('victory-panel').classList.contains('hidden')")
    check("victory panel shows and the game is paused behind it", vis and not ev(pg,"GameLoop.isRunning()") and ev(pg,"GameLoop.has('victory')"))
    # restart wipes victory pause
    ev(pg,"restartGame()")
    check("new run clears the victory pause", ev(pg,"GameLoop.isRunning()") and not ev(pg,"GameLoop.has('victory')"))

    print("# 90 s soak with random real input")
    random.seed(7)
    ev(pg,"PlayerStats.souls=3000")
    f_start=ev(pg,"GameArea.frame"); import time; t0=time.time()
    deaths=0
    keys=["w","s","1","2","z","x","Escape","z","x","Escape"]
    while time.time()-t0 < 90:
        a=random.random()
        if a<0.35: pg.mouse.move(random.randint(300,1000), random.randint(100,600)); pg.mouse.click(random.randint(300,1000), random.randint(100,600), button="left")
        elif a<0.45: pg.mouse.click(random.randint(300,1000), random.randint(100,600), button="right")
        elif a<0.85:
            k=random.choice(keys); pg.keyboard.press(k)
        else:
            pg.keyboard.down("w"); pg.wait_for_timeout(random.randint(50,400)); pg.keyboard.up("w")
        if ev(pg,"gameOver"):
            deaths+=1; pg.keyboard.press("r")
        # buy things when a store is open
        if ev(pg,"StoreRouter.current")=="perk": ev(pg,"PerkStoreManager.buyPerk(Object.keys(PerkManager.trees)[Math.floor(Math.random()*7)])")
        if ev(pg,"StoreRouter.current")=="upgrade": ev(pg,"UpgradeManager.selectUpgrade(Object.keys(UpgradeManager.defs)[Math.floor(Math.random()*7)])")
        if ev(pg,"LevelUpManager.isOpen"): pg.click("#levelup-panel .reward-card:first-child")
        if ev(pg,"NovelEngine.isActive"):
            pg.mouse.click(cx,cy,button="left")
        pg.wait_for_timeout(random.randint(20,120))
        n=loops20(pg)
        if n>1: errors.append(f"MULTIPLE LOOPS: {n}"); break
    ev(pg,"if(PauseMenu.isOpen) PauseMenu.resume(); StoreRouter.close(true)")
    print(f"   soak finished: deaths/restarts={deaths}, frames simulated={ev(pg,'GameArea.frame')-f_start}")
    for _ in range(3):
        if ev(pg,"LevelUpManager.isOpen"): ev(pg,"LevelUpManager.close()")
        if ev(pg,"NovelEngine.isActive"): ev(pg,"NovelEngine.completeScene()")
    reasons = ev(pg,"[...GameLoop.reasons]")
    check("soak: never more than one 20 ms loop", not any("MULTIPLE" in e for e in errors))
    check("soak: no JavaScript errors", not any("PAGEERROR" in e or "CONSOLE" in e for e in errors), str(errors[:3]))
    check("soak: no leaked pause reasons after closing everything", reasons in ([], ['victory']) or reasons==[] , str(reasons))
    check("soak: enemies <= cap, no dead enemies lingering", ev(pg,"enemies.length")<=8 and ev(pg,"enemies.every(e=>!e.dead)"))
    check("soak: effects/text lists bounded", ev(pg,"Effects.texts.length")<=24 and ev(pg,"Effects.items.length")<60)
    check("soak: only 1 notification element per kind", ev(pg,"document.querySelectorAll('#notification-stack .soul-note').length")<=2)
    b.close()
print("errors:", errors)
summary()
