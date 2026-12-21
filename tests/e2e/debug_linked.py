import sys, asyncio, subprocess, os, time, json
from playwright.async_api import async_playwright
APP = sys.argv[1]
async def main():
    srv = subprocess.Popen([sys.executable, os.path.join(os.path.dirname(__file__), 'spa.py'), APP, '8765']); time.sleep(0.6)
    base = 'http://127.0.0.1:8765'
    try:
        async with async_playwright() as p:
            br = await p.chromium.launch(); ctx = await br.new_context(viewport={'width': 1400, 'height': 900})
            logs = []
            dp = await ctx.new_page(); dp.on('console', lambda m: logs.append('deck ' + m.type + ': ' + m.text)); dp.on('pageerror', lambda e: logs.append('deck pageerror: ' + str(e)))
            await dp.goto(base + '/#slide=9', wait_until='load')
            await dp.wait_for_function('window.__slides && window.__slides.mode === "ready"', timeout=20000)
            print('deck live', await dp.evaluate('[...window.__slides.live.entries()].map(([k,v])=>[k,v.ok,v.stale])'))
            sp = await ctx.new_page(); sp.on('console', lambda m: logs.append('sheet ' + m.type + ': ' + m.text)); sp.on('pageerror', lambda e: logs.append('sheet pageerror: ' + str(e)))
            await sp.goto(base + '/sheets', wait_until='load')
            await sp.wait_for_selector('.namebox', timeout=20000); await sp.wait_for_timeout(1500)
            nb = sp.locator('.namebox'); await nb.click(); await nb.fill('Compare!B2'); await nb.press('Enter'); await sp.wait_for_timeout(80)
            print('after goto, status:', await sp.evaluate('document.querySelector(".namebox").value'), await sp.evaluate('document.title'))
            await sp.keyboard.type('Japan'); await sp.keyboard.press('Enter'); await sp.wait_for_timeout(1200)
            print('focus:', await sp.evaluate('document.activeElement.className'), 'B2 text:', await sp.evaluate('[...document.querySelectorAll(".cell")].filter(c=>c.textContent.includes("Japan")).length'), 'namebox:', await sp.evaluate('document.querySelector(".namebox").value'))
            print('sheet badge:', await sp.evaluate('[...document.querySelectorAll(".badge, [class*=save]")].map(e=>e.className+":"+e.innerText).join(" | ")'))
            await dp.bring_to_front(); await dp.wait_for_timeout(1500)
            print('deck live after', await dp.evaluate('[...window.__slides.live.entries()].map(([k,v])=>[k,v.ok,v.stale])'))
            await dp.evaluate('window.__slides.refreshLinks(true)'); await dp.wait_for_timeout(1500)
            print('deck live after manual refresh', await dp.evaluate('[...window.__slides.live.entries()].map(([k,v])=>[k,v.ok,v.stale])'), await dp.evaluate('window.__slides.linkError'))
            print('\n'.join(logs[:30]))
            await br.close()
    finally:
        srv.kill()
asyncio.run(main())
