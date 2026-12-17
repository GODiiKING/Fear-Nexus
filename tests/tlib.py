from harness import *
RESULTS=[]
def check(name, cond, detail=""):
    RESULTS.append((name, bool(cond), detail))
    print(("  PASS  " if cond else "  FAIL  ")+name+(f"   [{detail}]" if detail and not cond else (f"   [{detail}]" if detail else "")))

def open_game(p, port, errors, viewport=(1280,720), skip_intro=True, init_extra=None, storage=None):
    b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width":viewport[0],"height":viewport[1]})
    ctx.route("**/*", lambda r: r.abort() if not r.request.url.startswith("http://127.0.0.1") else r.continue_())
    pg = ctx.new_page(); pg.add_init_script(INIT)
    if init_extra: pg.add_init_script(init_extra)
    pg.on("pageerror", lambda e: errors.append("PAGEERROR: "+str(e)))
    pg.on("console", lambda m: errors.append("CONSOLE: "+m.text) if (m.type=="error" and "ERR_FAILED" not in m.text) else None)
    pg.goto(f"http://127.0.0.1:{port}/gameplay.html"); pg.wait_for_timeout(500)
    if skip_intro:
        pg.evaluate("NovelEngine.completeScene()"); pg.wait_for_timeout(100)
    return b, ctx, pg

def loops20(pg): return len([i for i in pg.evaluate("__activeIntervals()") if i['d']==20])
def ev(pg, js): return pg.evaluate(js)

def stop_and_step(pg, n=1):
    """pause with a private reason and step the simulation n ticks deterministically"""
    pg.evaluate("GameLoop.pause('test')")
    pg.evaluate(f"for(let i=0;i<{n};i++) updateGameArea()")

def spawn_test_enemy(pg, x=900, y=300, hp=3, boss=False):
    return pg.evaluate(f"""(()=>{{ const e=new Component(172,186,enemySprite,{x},{y},'image'); initEnemyState(e); e.maxHp={hp}; e.hp={hp}; if({str(boss).lower()}) e.isBoss=true; enemies.push(e); return enemies.length; }})()""")

def summary():
    p=sum(1 for r in RESULTS if r[1]); f=len(RESULTS)-p
    print(f"\n==== {p} passed, {f} failed ====")
    for r in RESULTS:
        if not r[1]: print("FAILED:", r[0], r[2])
