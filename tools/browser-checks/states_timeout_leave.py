import os
import sys, re
from playwright.sync_api import sync_playwright
os.makedirs(os.environ.get("OUT_DIR", "./screenshots"), exist_ok=True)
URL = os.environ.get("BASE_URL", "http://localhost:5173/"); OUT = os.environ.get("OUT_DIR", "./screenshots")

def ctx(p, w, h, scheme, **kw):
    b=p.chromium.launch()
    c=b.new_context(viewport={"width":w,"height":h}, color_scheme=scheme, **kw)
    return b,c

def start_match(pg, names=("Asif","Mira")):
    pg.click("#start-match"); pg.wait_for_selector(".setup-title")
    for i,n in enumerate(names): pg.fill(f"#player-name-{i+1}", n)
    pg.click("#player-setup-form button[type=submit]")
    pg.wait_for_selector(".screen--handover")

def top(pg): pg.evaluate("window.scrollTo(0,0)"); pg.wait_for_timeout(200)

with sync_playwright() as p:
    for (w,h,scheme) in [(1280,800,"light"),(390,844,"dark")]:
        b,c=ctx(p,w,h,scheme); pg=c.new_page()
        errs=[]; pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: errs.append(m.text) if m.type=="error" else None)

        # --- timeout with a fake clock
        pg.clock.install(); pg.goto(URL); pg.wait_for_selector(".hero-title")
        start_match(pg)
        pg.click(".screen--handover .primary-action"); pg.wait_for_selector("#guess")
        pg.fill("#guess","742")
        pg.clock.run_for(14000); pg.wait_for_timeout(100)
        top(pg); pg.screenshot(path=f"{OUT}/gameplay-urgent-{w}-{scheme}.png")
        pg.clock.run_for(6500); pg.wait_for_timeout(200)
        assert pg.inner_text(".notice").startswith("Time ran out for Asif"), pg.inner_text(".notice")
        top(pg); pg.screenshot(path=f"{OUT}/handover-timeout-{w}-{scheme}.png")
        # second player types junk then times out -> reveal with no answer
        pg.click(".screen--handover .primary-action"); pg.wait_for_selector("#guess")
        pg.fill("#guess","12.5"); pg.wait_for_timeout(100)
        top(pg); pg.screenshot(path=f"{OUT}/gameplay-invalid-{w}-{scheme}.png")
        pg.clock.run_for(21000); pg.wait_for_timeout(300)
        pg.wait_for_selector(".screen--reveal")
        pg.clock.run_for(5000); pg.wait_for_timeout(200)
        top(pg); pg.screenshot(path=f"{OUT}/reveal-timeout-{w}-{scheme}.png", full_page=True)
        pg.click(".screen--reveal .primary-action"); pg.wait_for_selector(".screen--roundResult")
        pg.clock.run_for(1500)
        top(pg); pg.screenshot(path=f"{OUT}/roundresult-timeout-{w}-{scheme}.png", full_page=True)

        # --- leave dialog (on handover of round 2)
        pg.click(".screen--roundResult .primary-action"); pg.wait_for_selector(".screen--handover")
        pg.click("[aria-label='Leave match']"); pg.wait_for_selector("dialog[open]")
        pg.wait_for_timeout(200); pg.screenshot(path=f"{OUT}/leave-dialog-{w}-{scheme}.png")
        assert pg.evaluate("document.activeElement.textContent") == "Keep playing"
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
        assert pg.query_selector("dialog[open]") is None
        assert pg.query_selector(".screen--handover") is not None   # still in the match
        pg.click("[aria-label='Leave match']"); pg.click("dialog[open] .danger"); pg.wait_for_selector(".hero-title")
        print(w,scheme,"timeout/leave ok; errors:",errs)
        b.close()
