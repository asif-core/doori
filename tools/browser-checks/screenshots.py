import os
import sys, json, re
from playwright.sync_api import sync_playwright
os.makedirs(os.environ.get("OUT_DIR", "./screenshots"), exist_ok=True)

URL = os.environ.get("BASE_URL", "http://localhost:5173/")
OUT = os.environ.get("OUT_DIR", "./screenshots")

def play_match(pg, shot, names=("Asif","Mira","Piyush"), tag="", full=True, wait_reveal=4500):
    """Plays a full match through the real UI, calling shot(name) at each screen."""
    pg.click("#start-match")
    pg.wait_for_selector(".setup-title")
    pg.wait_for_timeout(400)
    shot("setup-empty")
    # choose player count
    pg.check(f"input[name=player-count][value='{len(names)}']", force=True)
    for i, n in enumerate(names):
        pg.fill(f"#player-name-{i+1}", n)
    pg.fill(f"#player-name-{len(names)}", names[0].upper())   # duplicate to see error
    pg.click("#player-setup-form button[type=submit]")
    pg.wait_for_timeout(200)
    shot("setup-error")
    pg.fill(f"#player-name-{len(names)}", names[-1])
    pg.click("#player-setup-form button[type=submit]")
    for rnd in range(5):
        for seat in range(len(names)):
            pg.wait_for_selector(".screen--handover")
            pg.wait_for_timeout(250)
            if rnd == 0 and seat == 0: shot("handover")
            pg.click(".screen--handover .primary-action")
            pg.wait_for_selector("#guess")
            if rnd == 0 and seat == 0:
                pg.fill("#guess", "850")
                pg.wait_for_timeout(200)
                shot("gameplay")
            guess = str(300 + 400*seat + 150*rnd)
            pg.fill("#guess", guess)
            pg.press("#guess", "Enter")
        pg.wait_for_selector(".screen--reveal")
        if rnd == 0:
            pg.wait_for_timeout(wait_reveal)
            shot("reveal")
        pg.click(".screen--reveal .primary-action")
        pg.wait_for_selector(".screen--roundResult")
        pg.wait_for_timeout(900)
        if rnd == 0: shot("roundresult")
        pg.click(".screen--roundResult .primary-action")
    pg.wait_for_selector(".screen--finalResults")
    pg.wait_for_timeout(500)
    shot("final")

def run(width, height, scheme):
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={"width": width, "height": height}, color_scheme=scheme, device_scale_factor=1)
        pg = ctx.new_page()
        errors = []
        pg.on("console", lambda m: errors.append(m.text) if m.type in ("error","warning") else None)
        pg.on("pageerror", lambda e: errors.append("PAGEERROR " + str(e)))
        def shot(name, full=True):
            if name == "home":
                # scroll through so every reveal-on-scroll section is visible in the capture
                h = pg.evaluate("document.documentElement.scrollHeight")
                for y in range(0, h, 400):
                    pg.evaluate(f"window.scrollTo(0,{y})"); pg.wait_for_timeout(120)
                pg.wait_for_timeout(1700)
            pg.evaluate("window.scrollTo(0,0)")
            pg.wait_for_timeout(200)
            sw = pg.evaluate("document.documentElement.scrollWidth")
            if sw > width:
                culprits = pg.evaluate("""() => [...document.querySelectorAll('body *')].filter(e => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.ticker') && !e.closest('.slab') && !e.closest('.stage')).slice(0,4).map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().right))""")
                print("OVERFLOW", name, width, scheme, "scrollWidth", sw, culprits)
            pg.screenshot(path=f"{OUT}/{name}-{width}-{scheme}.png", full_page=full)
        pg.goto(URL)
        pg.wait_for_selector(".hero-title")
        pg.wait_for_timeout(2500)
        shot("home")
        play_match(pg, shot)
        # history + credits
        pg.click(".final-actions .ghost-action")   # back to home
        pg.wait_for_selector(".hero-title")
        pg.click("#open-history"); pg.wait_for_selector(".history-item")
        pg.wait_for_timeout(300); shot("history")
        pg.click(".back-link"); pg.wait_for_selector(".hero-title")
        pg.click(".footer-link:nth-child(2)"); pg.wait_for_selector(".credit-card")
        pg.wait_for_timeout(300); shot("credits")
        print(width, scheme, "console problems:", errors)
        b.close()

if __name__ == "__main__":
    w, h, s = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3]
    run(w, h, s)
