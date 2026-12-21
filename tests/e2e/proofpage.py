"""Opens /proof on a URL (or a built app folder), presses Run all checks, reports every result.
    python3 proofpage.py URL_OR_DIR [shotdir]"""
import sys, asyncio, json, os, subprocess, time
from playwright.async_api import async_playwright
URL = sys.argv[1].rstrip('/'); SHOTS = sys.argv[2] if len(sys.argv) > 2 else None
SRV = None
if not URL.startswith('http'):
    SRV = subprocess.Popen([sys.executable, os.path.join(os.path.dirname(__file__), 'spa.py'), URL, '8765']); time.sleep(0.8); URL = 'http://127.0.0.1:8765'
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch()
        for w, h in ([1440, 900], [390, 844]):
            ctx = await br.new_context(viewport={'width': w, 'height': h})
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
            await pg.goto(URL + '/proof', wait_until='networkidle')
            await pg.click('text=Run all checks')
            await pg.wait_for_timeout(1500)
            await pg.wait_for_function("!document.querySelector('.bench-run button').disabled", timeout=240000)
            stats = await pg.eval_on_selector_all('.proof-stats div', 'ds => ds.map(d => d.innerText.replace(/\\n/g, " "))')
            cases = await pg.eval_on_selector_all('.cases li', 'ls => ls.map(l => l.innerText.replace(/\\n/g, " | "))')
            fails = await pg.eval_on_selector_all('.fail-line', 'ls => ls.map(l => l.innerText)')
            body = await pg.evaluate('document.body.innerText')
            print(json.dumps({'width': w, 'stats': stats, 'cases': cases, 'fails': fails[:10], 'errors': errs[:10], 'hscroll': await pg.evaluate('document.documentElement.scrollWidth > innerWidth')}, ensure_ascii=False, indent=1))
            if SHOTS: await pg.screenshot(path=f'{SHOTS}/proof-{w}.png', full_page=True)
            await ctx.close()
        await br.close()
try:
    asyncio.run(main())
finally:
    if SRV: SRV.kill()
