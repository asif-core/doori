import os
from playwright.sync_api import sync_playwright
URL = os.environ.get("BASE_URL", "http://localhost:5173/")
with sync_playwright() as p:
    b=p.chromium.launch()

    # --- reduced motion: reveal is complete immediately, nothing waits on animation
    c=b.new_context(viewport={"width":1280,"height":800}, reduced_motion="reduce"); pg=c.new_page()
    errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_selector("#start-match"); pg.click("#start-match")
    pg.fill("#player-name-1","Asif"); pg.fill("#player-name-2","Mira"); pg.click("#player-setup-form button[type=submit]")
    for s in range(2):
        pg.wait_for_selector(".screen--handover"); pg.click(".screen--handover .primary-action")
        pg.wait_for_selector("#guess"); pg.fill("#guess","700"); pg.press("#guess","Enter")
    pg.wait_for_selector(".screen--reveal"); pg.wait_for_timeout(250)
    km=pg.inner_text(".reveal-km"); chip=pg.inner_text(".reveal-chip")
    labels=pg.evaluate("[...document.querySelectorAll('.reveal-label')].every(l=>getComputedStyle(l).opacity==='1')")
    print("reduced motion: km",km,"| chip",chip,"| labels visible",labels,"| errors",errs)
    assert km==chip and labels and km!="0 km"
    c.close()

    # --- theme persistence and system following
    c=b.new_context(viewport={"width":1280,"height":800}, color_scheme="light"); pg=c.new_page()
    pg.goto(URL); pg.wait_for_selector("#start-match")
    assert pg.evaluate("document.documentElement.style.colorScheme")=="light"
    pg.emulate_media(color_scheme="dark"); pg.wait_for_timeout(200)
    print("system follows device -> colorScheme:", pg.evaluate("document.documentElement.style.colorScheme"))
    assert pg.evaluate("document.documentElement.style.colorScheme")=="dark"
    pg.click("[data-theme-choice=light]"); pg.wait_for_timeout(100)
    assert pg.evaluate("document.documentElement.style.colorScheme")=="light"
    pg.reload(); pg.wait_for_selector("#start-match")
    th=pg.evaluate("[document.documentElement.dataset.theme, localStorage.getItem('doori-color-theme'), document.querySelector('[data-theme-choice=light]').getAttribute('aria-pressed')]")
    print("after reload (device is dark, choice is Light):", th)
    assert th==["light","light","true"]
    bg=pg.evaluate("getComputedStyle(document.body).backgroundColor"); print("body background after reload:", bg)
    pg.click("[data-theme-choice=system]"); pg.wait_for_timeout(100)
    assert pg.evaluate("localStorage.getItem('doori-color-theme')") is None
    c.close()

    # --- focus management with the keyboard only
    c=b.new_context(viewport={"width":1280,"height":800}); pg=c.new_page()
    pg.goto(URL); pg.wait_for_selector("#start-match")
    pg.focus("#start-match"); pg.keyboard.press("Enter"); pg.wait_for_selector(".setup-title")
    f=lambda: pg.evaluate("document.activeElement.id || document.activeElement.className.split(' ')[0] || document.activeElement.tagName")
    print("setup focus ->", f())
    pg.keyboard.press("Tab"); pg.keyboard.press("Tab")   # back link already passed? just move on
    pg.fill("#player-name-1","Asif"); pg.fill("#player-name-2","Mira")
    pg.focus("#player-name-2"); pg.keyboard.press("Enter"); pg.wait_for_selector(".screen--handover")
    print("handover focus ->", f()); assert "primary-action" in f()
    pg.keyboard.press("Enter"); pg.wait_for_selector("#guess"); print("gameplay focus ->", f()); assert f()=="guess"
    pg.keyboard.type("1500"); pg.keyboard.press("Enter"); pg.wait_for_selector(".screen--handover")
    pg.keyboard.press("Enter"); pg.wait_for_selector("#guess"); pg.keyboard.type("1600"); pg.keyboard.press("Enter")
    pg.wait_for_selector(".screen--reveal"); print("reveal focus ->", f()); assert "primary-action" in f()
    pg.keyboard.press("Enter"); pg.wait_for_selector(".screen--roundResult"); print("result focus ->", f()); assert "primary-action" in f()
    # (the leave dialog is checked in checks_dialog.py)
    c.close(); b.close()
print("checks2 ok")
