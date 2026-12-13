import os
from playwright.sync_api import sync_playwright
URL = os.environ.get("BASE_URL", "http://localhost:5173/")
with sync_playwright() as p:
    b=p.chromium.launch(); c=b.new_context(viewport={"width":1280,"height":800}); pg=c.new_page()
    pg.goto(URL); pg.click("#start-match"); pg.fill("#player-name-1","Asif"); pg.fill("#player-name-2","Mira")
    pg.click("#player-setup-form button[type=submit]"); pg.wait_for_selector(".screen--handover")
    pg.click("[aria-label='Leave match']"); pg.wait_for_selector("dialog[open]")
    visited=[]
    for _ in range(6):
        visited.append(pg.evaluate("(()=>{const a=document.activeElement; return a.closest('dialog') ? 'dialog:'+a.textContent.trim() : a.tagName})()"))
        pg.keyboard.press("Tab")
    print("focus visits:", visited)
    assert all(v.startswith("dialog:") or v=="BODY" for v in visited), "focus escaped into the page behind the dialog"
    # the page behind is inert: clicking the header theme button does nothing
    inert = pg.evaluate("document.querySelector('.site-shell').matches(':modal') || !!document.querySelector('dialog:modal')")
    print("dialog is modal:", inert); assert inert
    pg.keyboard.press("Escape"); pg.wait_for_timeout(100)
    assert pg.query_selector("dialog[open]") is None and pg.query_selector(".screen--handover")
    print("escape closes, match intact")
    b.close()
