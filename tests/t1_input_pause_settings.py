from tlib import *
srv = serve(GAME_DIR, 8811)
errors=[]
with sync_playwright() as p:
    # ---------------- 3.1 / 3.9 dialogue input ----------------
    print("# 3.1 / 3.9 dialogue input")
    b,ctx,pg = open_game(p, 8811, errors, skip_intro=False)
    check("intro story active, loop paused", ev(pg,"NovelEngine.isActive") and not ev(pg,"GameLoop.isRunning()"))
    box = pg.locator("#interactiveBox").bounding_box()
    cx, cy = box["x"]+box["width"]/2, box["y"]+box["height"]/2
    idx = lambda: ev(pg,"NovelEngine.currentLineIndex")
    pg.wait_for_timeout(200)
    pg.mouse.click(cx, cy, button="right"); pg.wait_for_timeout(300)
    check("RIGHT click inside box does not advance", idx()==0 and ev(pg,"NovelEngine._typing")!=None, f"idx={idx()}")
    pg.mouse.click(60, 60, button="left"); pg.wait_for_timeout(400)
    check("LEFT click OUTSIDE box does not advance", idx()==0, f"idx={idx()}")
    pg.mouse.click(60, 60, button="right"); pg.wait_for_timeout(400)
    check("RIGHT click outside box does not advance", idx()==0)
    typing_before = ev(pg,"NovelEngine._typing")
    pg.mouse.click(cx, cy, button="left"); pg.wait_for_timeout(300)
    if typing_before:
        check("1st LEFT click completes typewriter line (no skip)", idx()==0 and not ev(pg,"NovelEngine._typing"), f"idx={idx()}")
        pg.mouse.click(cx, cy, button="left"); pg.wait_for_timeout(300)
    check("LEFT click inside box advances exactly ONE line", idx()==1, f"idx={idx()}")
    # hold: stays inside, should fast-forward
    pg.mouse.move(cx, cy); pg.mouse.down(button="left"); pg.wait_for_timeout(1000)
    during = idx(); pg.mouse.up(button="left"); pg.wait_for_timeout(100)
    check("HOLD left button inside box fast-forwards (several lines)", during>=2 or not ev(pg,"NovelEngine.isActive"), f"idx={during}")
    pg.wait_for_timeout(600)
    # new scene to test hold leaving the box
    pg.evaluate("NovelEngine.startScene('scene1')"); pg.wait_for_timeout(200)
    pg.mouse.move(cx, cy); pg.mouse.down(button="left"); pg.wait_for_timeout(100)
    i1 = idx()
    pg.mouse.move(60, 60); pg.wait_for_timeout(1200)   # leave the box while holding
    check("hold stops when pointer leaves the box", idx()==i1 and ev(pg,"NovelEngine._holdActive")==False, f"{i1}->{idx()}")
    pg.mouse.up(button="left")
    # release outside = no stuck state
    pg.mouse.move(cx, cy); pg.mouse.down(button="left"); pg.wait_for_timeout(80)
    pg.mouse.move(60,60); pg.mouse.up(button="left"); pg.wait_for_timeout(700)
    check("release outside window area leaves no stuck hold", ev(pg,"NovelEngine._holdActive")==False)
    # blur cancels hold
    pg.mouse.move(cx, cy); pg.mouse.down(button="left"); pg.wait_for_timeout(100)
    pg.evaluate("window.dispatchEvent(new Event('blur'))")
    check("window blur cancels hold", ev(pg,"NovelEngine._holdActive")==False)
    pg.mouse.up(button="left")
    # context menu suppressed
    prevented = pg.evaluate("""(()=>{const e=new MouseEvent('contextmenu',{bubbles:true,cancelable:true}); document.getElementById('interactiveBox').dispatchEvent(e); return e.defaultPrevented})()""")
    check("context menu is prevented", prevented)
    # no double listener after many scene starts: one click = one line
    for _ in range(3): pg.evaluate("NovelEngine.startScene('scene1')")
    pg.wait_for_timeout(200)
    ev(pg,"NovelEngine._finishTyping()")
    n0=idx(); pg.mouse.click(cx, cy, button="left"); pg.wait_for_timeout(300)
    check("repeated scene starts do not duplicate handlers (1 click = 1 line)", idx()==n0+1, f"{n0}->{idx()}")
    # gameplay controls not affected by dialogue handlers
    pg.evaluate("NovelEngine.completeScene()"); pg.wait_for_timeout(100)
    pg.keyboard.down("w"); pg.wait_for_timeout(50)
    check("W still works after dialogue", ev(pg,"moveForward")==True); pg.keyboard.up("w")
    check("loop resumed after dialogue (exactly 1 interval)", ev(pg,"GameLoop.isRunning()") and loops20(pg)==1, f"loops={loops20(pg)}")
    b.close()

    # ---------------- 3.2 pause ----------------
    print("# 3.2 pause menu")
    b,ctx,pg = open_game(p, 8811, errors)
    spawn_test_enemy(pg, 100, 100, 5)
    pg.wait_for_timeout(100)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(150)
    check("ESC opens pause menu", not ev(pg,"document.getElementById('pause-menu').classList.contains('hidden')"))
    check("pause menu has Resume / Settings / Exit to Menu", ev(pg,"[...document.querySelectorAll('#pause-menu .menu-btn')].map(b=>b.textContent.trim())")==["Resume","Settings","Exit to Menu"])
    check("loop stopped while paused", not ev(pg,"GameLoop.isRunning()") and loops20(pg)==0)
    f0=ev(pg,"GameArea.frame"); ex=ev(pg,"[enemies[0].x,enemies[0].y]"); sc=ev(pg,"spawnCountdown"); ab=ev(pg,"abilitySystem.chargeTimer")
    pg.wait_for_timeout(800)
    check("frame counter frozen", ev(pg,"GameArea.frame")==f0)
    check("enemies do not move while paused", ev(pg,"[enemies[0].x,enemies[0].y]")==ex)
    check("spawn timer / ability timers frozen", ev(pg,"spawnCountdown")==sc and ev(pg,"abilitySystem.chargeTimer")==ab)
    hp0=ev(pg,"player.hp")
    pg.keyboard.press("z"); pg.keyboard.press("x"); pg.keyboard.press("1"); pg.keyboard.press("2")
    check("Z/X/1/2 ignored while paused", not ev(pg,"StoreRouter.isOpen()") and ev(pg,"player.hp")==hp0)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(150)
    check("ESC again resumes", ev(pg,"GameLoop.isRunning()") and ev(pg,"document.getElementById('pause-menu').classList.contains('hidden')"))
    # settings must not resume
    pg.keyboard.press("Escape"); pg.wait_for_timeout(100)
    pg.click("#pause-menu .menu-btn:nth-child(2)"); pg.wait_for_timeout(150)
    check("Settings opens, game still paused", not ev(pg,"document.getElementById('settings-panel').classList.contains('hidden')") and not ev(pg,"GameLoop.isRunning()"))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(100)
    check("ESC in settings goes back to pause menu (no resume)", not ev(pg,"GameLoop.isRunning()") and not ev(pg,"document.getElementById('pause-menu').classList.contains('hidden')") and ev(pg,"document.getElementById('settings-panel').classList.contains('hidden')"))
    pg.click("#pause-menu .menu-btn:nth-child(2)"); pg.wait_for_timeout(100)
    pg.click("#settings-back"); pg.wait_for_timeout(100)
    check("Back button returns to pause menu", not ev(pg,"document.getElementById('pause-menu').classList.contains('hidden')") and not ev(pg,"GameLoop.isRunning()"))
    pg.click("#pause-menu .menu-btn:nth-child(1)"); pg.wait_for_timeout(100)
    check("Resume button resumes", ev(pg,"GameLoop.isRunning()"))
    # repeated open / close
    for _ in range(12):
        pg.keyboard.press("Escape"); pg.keyboard.press("Escape")
    pg.wait_for_timeout(100)
    check("12x ESC open/close: exactly 1 loop, running", loops20(pg)==1 and ev(pg,"GameLoop.isRunning()"), f"loops={loops20(pg)} reasons={ev(pg,'[...GameLoop.reasons]')}")
    # exit to menu
    pg.keyboard.press("Escape"); pg.wait_for_timeout(100)
    with pg.expect_navigation(timeout=5000):
        pg.click("#pause-menu .menu-btn:nth-child(3)")
    check("Exit to Menu navigates to index.html", pg.url.endswith("index.html"), pg.url)
    b.close()
print("errors:", errors)
summary()
