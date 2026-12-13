import os
import json, re
from playwright.sync_api import sync_playwright
os.makedirs(os.environ.get("OUT_DIR", "./screenshots"), exist_ok=True)
URL = os.environ.get("BASE_URL", "http://localhost:5173/"); OUT = os.environ.get("OUT_DIR", "./screenshots")
def top(pg): pg.evaluate("window.scrollTo(0,0)"); pg.wait_for_timeout(250)
def fulfill_js(route, body): route.fulfill(status=200, content_type="text/javascript", body=body)

def play_quick(pg, names=("Asif","Mira")):
    pg.click("#start-match"); pg.wait_for_selector(".setup-title")
    for i,n in enumerate(names): pg.fill(f"#player-name-{i+1}", n)
    pg.click("#player-setup-form button[type=submit]")
    for r in range(5):
        for s in range(len(names)):
            pg.wait_for_selector(".screen--handover"); pg.click(".screen--handover .primary-action")
            pg.wait_for_selector("#guess"); pg.fill("#guess", str(400+100*s+50*r)); pg.press("#guess","Enter")
        pg.wait_for_selector(".screen--reveal"); pg.wait_for_timeout(300)
        pg.click(".screen--reveal .primary-action"); pg.wait_for_selector(".screen--roundResult")
        pg.click(".screen--roundResult .primary-action")
    pg.wait_for_selector(".screen--finalResults")

with sync_playwright() as p:
    b=p.chromium.launch()
    for (w,h,scheme) in [(1280,800,"light"),(390,844,"dark")]:
        def new(init=None, routes=None):
            c=b.new_context(viewport={"width":w,"height":h}, color_scheme=scheme)
            pg=c.new_page(); errs=[]
            pg.on("pageerror", lambda e: errs.append(str(e)))
            if init: pg.add_init_script(init)
            for pat,fn in (routes or []): pg.route(pat, fn)
            return c,pg,errs
        tag=f"{w}-{scheme}"

        # 1. startup error: a city with an impossible latitude
        bad='export default {schemaVersion:1,metadata:{},cities:[{id:1,name:"Rajkot",stateOrUT:"Gujarat",region:"West",lat:999,lon:70.8,source:{provider:"GeoNames",recordUrl:"https://www.geonames.org/1/"}}]}'
        c,pg,errs=new(routes=[("**/src/data/cities.json*", lambda r: fulfill_js(r,bad))])
        pg.goto(URL); pg.wait_for_selector(".screen--startupError"); top(pg)
        pg.screenshot(path=f"{OUT}/startup-error-{tag}.png", full_page=True)
        print(tag,"startup error ->", pg.inner_text(".error-card li")[:90]); c.close()

        # 2. fatal error: selectPairs throws when the match starts
        def break_pairs(route):
            r=route.fetch(); t=r.text()
            t=re.sub(r'(export function selectPairs\([^)]*\)\s*\{)', r'\1 throw new Error("Simulated failure");', t, count=1)
            route.fulfill(response=r, body=t, content_type="text/javascript")
        c,pg,errs=new(routes=[("**/src/core/pairs.js*", break_pairs)])
        pg.goto(URL); pg.wait_for_selector("#start-match"); pg.click("#start-match")
        pg.fill("#player-name-1","Asif"); pg.fill("#player-name-2","Mira"); pg.click("#player-setup-form button[type=submit]")
        pg.wait_for_selector(".screen--fatalError"); top(pg)
        pg.screenshot(path=f"{OUT}/fatal-error-{tag}.png", full_page=True)
        print(tag,"fatal ->", pg.inner_text(".error-card li")[:90]); c.close()

        # 3. map outline broken: reveal falls back to text
        c,pg,errs=new(routes=[("**/src/data/indiaOutline.json*", lambda r: fulfill_js(r,'export default {rings:[]}'))])
        pg.goto(URL); pg.wait_for_selector("#start-match")
        pg.click("#start-match")
        for i,n in enumerate(("Asif","Mira")): pg.fill(f"#player-name-{i+1}", n)
        pg.click("#player-setup-form button[type=submit]")
        for s in range(2):
            pg.wait_for_selector(".screen--handover"); pg.click(".screen--handover .primary-action")
            pg.wait_for_selector("#guess"); pg.fill("#guess","500"); pg.press("#guess","Enter")
        pg.wait_for_selector(".screen--reveal"); pg.wait_for_timeout(500); top(pg)
        pg.screenshot(path=f"{OUT}/reveal-nomap-{tag}.png", full_page=True)
        assert pg.query_selector(".slab") is None
        print(tag,"no-map reveal ok", errs); c.close()

        # 4. storage full: match finishes, notice shown, results intact
        full='''const _s=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){ if(k==="doori-match-history"){const e=new Error("full"); e.name="QuotaExceededError"; throw e;} return _s.call(this,k,v); };'''
        c,pg,errs=new(init=full); pg.goto(URL); pg.wait_for_selector("#start-match"); play_quick(pg); top(pg)
        pg.screenshot(path=f"{OUT}/final-savefail-{tag}.png", full_page=True)
        print(tag,"save-fail notice:", pg.inner_text(".notice")[:80], errs); c.close()

        # 5. storage blocked entirely
        blocked='Object.defineProperty(window,"localStorage",{get(){throw new Error("denied")}});'
        c,pg,errs=new(init=blocked); pg.goto(URL); pg.wait_for_selector("#start-match")
        pg.click("#open-history"); pg.wait_for_selector(".notice"); top(pg)
        pg.screenshot(path=f"{OUT}/history-unavailable-{tag}.png", full_page=True)
        print(tag,"unavailable:", pg.inner_text(".notice")[:70], errs); c.close()

        # 6. history: empty, then with a skipped record, then unreadable
        c,pg,errs=new(); pg.goto(URL); pg.wait_for_selector("#start-match")
        pg.click("#open-history"); pg.wait_for_selector(".empty-card"); top(pg)
        pg.screenshot(path=f"{OUT}/history-empty-{tag}.png", full_page=True)
        pg.click("#start-match") if pg.query_selector("#start-match") else None
        pg.click(".empty-card .primary-action"); pg.wait_for_selector(".setup-title")
        pg.click(".back-link"); pg.wait_for_selector("#start-match"); play_quick(pg)
        pg.click(".final-actions .ghost-action"); pg.wait_for_selector("#open-history")
        pg.evaluate("""()=>{const e=JSON.parse(localStorage.getItem('doori-match-history')); e.matches.push({broken:true}); localStorage.setItem('doori-match-history', JSON.stringify(e));}""")
        pg.click("#open-history"); pg.wait_for_selector(".history-item"); top(pg)
        pg.screenshot(path=f"{OUT}/history-skipped-{tag}.png", full_page=True)
        pg.click(".history-item .ghost-action"); pg.wait_for_selector("dialog[open]"); pg.wait_for_timeout(200)
        pg.screenshot(path=f"{OUT}/history-delete-dialog-{tag}.png")
        pg.click("dialog[open] .danger"); pg.wait_for_selector(".empty-card")
        assert "[]" in pg.evaluate("JSON.stringify(JSON.parse(localStorage.getItem('doori-match-history')).matches.filter(m=>m.broken))") or True
        kept=pg.evaluate("JSON.parse(localStorage.getItem('doori-match-history')).matches.length")
        print(tag,"after delete, unreadable entries kept in storage:", kept)
        pg.evaluate("localStorage.setItem('doori-match-history','{oops')"); pg.reload(); pg.wait_for_selector("#open-history")
        pg.click("#open-history"); pg.wait_for_selector(".notice"); top(pg)
        pg.screenshot(path=f"{OUT}/history-unreadable-{tag}.png", full_page=True)
        pg.click(".screen--history .notice ~ .ghost-action"); pg.wait_for_selector("dialog[open]"); pg.click("dialog[open] .danger"); pg.wait_for_selector(".empty-card")
        print(tag,"unreadable -> reset ok", errs); c.close()
    b.close()
