import subprocess, time, sys, json, os, threading, http.server, socketserver, functools
from playwright.sync_api import sync_playwright
GAME_DIR = os.environ.get('FEAR_NEXUS_DIR', os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')))

def serve(directory, port):
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=directory)
    class Q(handler.func):
        def log_message(self, *a): pass
    handler = functools.partial(Q, directory=directory)
    socketserver.TCPServer.allow_reuse_address = True
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", port), handler)
    t = threading.Thread(target=srv.serve_forever, daemon=True); t.start()
    return srv

INIT = """
(() => {
  const _si = window.setInterval.bind(window), _ci = window.clearInterval.bind(window);
  window.__ivals = new Map();
  window.setInterval = function(fn, d, ...a){ const id=_si(fn,d,...a); window.__ivals.set(id,{d, name: (fn&&fn.name)||'anon'}); return id; };
  window.clearInterval = function(id){ window.__ivals.delete(id); return _ci(id); };
  window.__activeIntervals = () => Array.from(window.__ivals.values());
})();
"""

def new_page(p, url, errors):
    b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width":1280,"height":720})
    ctx.route("**/*", lambda r: r.abort() if not r.request.url.startswith("http://127.0.0.1") else r.continue_())
    pg = ctx.new_page()
    pg.add_init_script(INIT)
    pg.on("pageerror", lambda e: errors.append("PAGEERROR: "+str(e)))
    pg.on("console", lambda m: errors.append("CONSOLE.error: "+m.text) if m.type=="error" else None)
    pg.goto(url)
    return b, pg
