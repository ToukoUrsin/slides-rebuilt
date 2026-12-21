import sys, asyncio, subprocess, os, time
from playwright.async_api import async_playwright
async def main():
    srv = subprocess.Popen([sys.executable, os.path.join(os.path.dirname(__file__), 'spa.py'), 'webout', '8766']); time.sleep(0.8)
    try:
        async with async_playwright() as p:
            for eng in ['webkit', 'chromium']:
                br = await getattr(p, eng).launch(); pg = await br.new_page()
                await pg.goto('http://127.0.0.1:8766/sheets'); await pg.wait_for_selector('.namebox'); await pg.wait_for_timeout(500)
                await pg.locator('.namebox').fill('Z900'); await pg.locator('.namebox').press('Enter')
                a0 = await pg.evaluate('document.activeElement.className'); await pg.wait_for_timeout(150)
                a1 = await pg.evaluate('document.activeElement.className')
                await pg.keyboard.type('abc'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(100)
                await pg.locator('.namebox').fill('Z900'); await pg.locator('.namebox').press('Enter'); await pg.wait_for_timeout(150)
                v = await pg.locator('.barinput input').first.input_value()
                # click a cell then type
                await pg.mouse.click(300, 300); await pg.wait_for_timeout(100); a2 = await pg.evaluate('document.activeElement.className')
                print(eng, 'after Enter:', repr(a0), '150ms:', repr(a1), 'Z900 =', repr(v), 'after click:', repr(a2))
                await br.close()
    finally: srv.kill()
asyncio.run(main())
