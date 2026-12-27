# Autoplay policy ON (unlike the other tests): no errors or blocked-audio/vibration warnings.
from tlib import *
srv = serve(GAME_DIR, 8798)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--autoplay-policy=user-gesture-required"])
    pg = b.new_page()
    pg.route("**/*", lambda r: r.continue_() if r.request.url.startswith("http://127.0.0.1") else r.abort())
    log = []
    pg.on("pageerror", lambda e: log.append(str(e)))
    pg.on("console", lambda m: log.append(m.text) if m.type in ("error", "warning") and "ERR_FAILED" not in m.text else None)
    pg.goto("http://127.0.0.1:8798/gameplay.html")
    pg.wait_for_timeout(1500)   # intro dialogue types and tries to blip
    # evaluate() without a gesture: Playwright would otherwise grant user activation
    cdp = pg.context.new_cdp_session(pg)
    def js(code):
        return cdp.send("Runtime.evaluate", {"expression": code, "returnByValue": True, "userGesture": False})["result"].get("value")
    js("AudioManager.sfx('notify'); damagePlayer(1)")
    pg.wait_for_timeout(200)
    check("no gesture yet", js("navigator.userActivation.hasBeenActive") is False)
    check("no AudioContext before a gesture", js("AudioManager.ctx === null"))
    check("no vibration before a gesture", js("Haptics.vibrate(50)") is False)
    pg.mouse.click(640, 100)
    pg.wait_for_timeout(500)
    check("AudioContext running after click", js("AudioManager.ctx.state") == "running")
    check("music playing after click", js("!AudioManager.music.paused"))
    check("vibration allowed after click", js("Haptics.vibrate(50)") is True)
    js("Settings.set('vibration', false)")
    check("vibration setting respected", js("Haptics.vibrate(50)") is False)
    js("window.__c = AudioManager.ctx; AudioManager.ctx.suspend()")
    pg.wait_for_timeout(200); pg.mouse.click(640, 100); pg.wait_for_timeout(300)
    check("same context resumed", js("__c === AudioManager.ctx && __c.state") == "running")
    js("NovelEngine.completeScene(); RoundManager.round = 3; restartGame()")
    check("restart resets round", js("RoundManager.round") == 1)
    for _ in range(5): js("RoundManager.registerKill(false)")
    check("round progresses", js("RoundManager.round") == 2)
    check("clean console", not log, "; ".join(log[:5]))
    b.close()
summary()
