import os
import json, sys
from playwright.sync_api import sync_playwright
URL = os.environ.get("BASE_URL", "http://localhost:5173/")
AXE=open(os.environ.get("AXE_PATH", "./node_modules/axe-core/axe.min.js")).read()

def scan(pg, label, issues):
    pg.wait_for_timeout(500)
    pg.evaluate("window.scrollTo(0,0)")
    r = pg.evaluate("""async () => { const r = await axe.run(document, {runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','best-practice']}}); return r.violations.map(v => ({id:v.id, impact:v.impact, n:v.nodes.length, help:v.help, sample:v.nodes.slice(0,2).map(n=>n.target.join(' ')+' :: '+(n.any[0]?.message||n.all[0]?.message||''))})); }""")
    for v in r: issues.append((label, v))
    return r

def play_to_each_screen(pg, tag, issues):
    scan(pg, f"{tag} home", issues)
    pg.click("#start-match"); pg.wait_for_selector(".setup-title"); scan(pg, f"{tag} setup", issues)
    pg.fill("#player-name-1","Asif"); pg.fill("#player-name-2","Mira")
    pg.fill("#player-name-2","asif"); pg.click("#player-setup-form button[type=submit]"); scan(pg, f"{tag} setup-error", issues)
    pg.fill("#player-name-2","Mira"); pg.click("#player-setup-form button[type=submit]")
    pg.wait_for_selector(".screen--handover"); scan(pg, f"{tag} handover", issues)
    pg.click(".screen--handover .primary-action"); pg.wait_for_selector("#guess")
    pg.fill("#guess","12.5"); scan(pg, f"{tag} gameplay-invalid", issues)
    pg.fill("#guess","800"); scan(pg, f"{tag} gameplay", issues)
    pg.press("#guess","Enter")
    pg.wait_for_selector(".screen--handover"); pg.click(".screen--handover .primary-action")
    pg.wait_for_selector("#guess"); pg.fill("#guess","900"); pg.press("#guess","Enter")
    pg.wait_for_selector(".screen--reveal"); pg.wait_for_timeout(4800); scan(pg, f"{tag} reveal", issues)
    pg.click(".screen--reveal .primary-action"); pg.wait_for_selector(".screen--roundResult"); pg.wait_for_timeout(900); scan(pg, f"{tag} roundresult", issues)
    for r in range(4):
        pg.click(".screen--roundResult .primary-action")
        for s in range(2):
            pg.wait_for_selector(".screen--handover"); pg.click(".screen--handover .primary-action")
            pg.wait_for_selector("#guess"); pg.fill("#guess", str(500+s*200)); pg.press("#guess","Enter")
        pg.wait_for_selector(".screen--reveal"); pg.click(".screen--reveal .primary-action"); pg.wait_for_selector(".screen--roundResult")
    pg.click(".screen--roundResult .primary-action"); pg.wait_for_selector(".screen--finalResults"); scan(pg, f"{tag} final", issues)
    pg.click(".final-actions .ghost-action"); pg.wait_for_selector("#open-history")
    pg.click("#open-history"); pg.wait_for_selector(".history-item"); scan(pg, f"{tag} history", issues)
    pg.click(".history-item .ghost-action"); pg.wait_for_selector("dialog[open]"); scan(pg, f"{tag} delete-dialog", issues)
    pg.keyboard.press("Escape")
    pg.click(".back-link"); pg.wait_for_selector("#start-match")
    pg.click(".footer-link:nth-child(2)"); pg.wait_for_selector(".credit-card"); scan(pg, f"{tag} credits", issues)

issues=[]
with sync_playwright() as p:
    b=p.chromium.launch()
    for (w,h,scheme) in [(1280,800,"light"),(1280,800,"dark"),(390,844,"light"),(390,844,"dark")]:
        c=b.new_context(viewport={"width":w,"height":h}, color_scheme=scheme)
        pg=c.new_page()
        pg.add_init_script(AXE)
        pg.goto(URL); pg.wait_for_selector(".hero-title"); pg.wait_for_timeout(1500)
        play_to_each_screen(pg, f"{w}-{scheme}", issues)
        c.close()
    b.close()
print("TOTAL violations:", len(issues))
seen=set()
for label,v in issues:
    key=(v['id'], v['sample'][0] if v['sample'] else '')
    print(f"[{label}] {v['impact']} {v['id']} x{v['n']}: {v['help']}")
    for s in v['sample']: print("      ", s[:200])
