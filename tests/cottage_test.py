"""Exercise the visible door and autonomous indoor visits in an isolated browser, advancing only animation frames."""
from pathlib import Path
from tempfile import mkdtemp
from sys import argv
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[1]
preview = Path(argv[1]).resolve() if len(argv)>1 else root/'web'/'index.html'
out = Path(mkdtemp(prefix='cottage-'))
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for width in [1440, 390]:
        tab = browser.new_page(viewport={'width':width,'height':950})
        errors = []
        tab.on('pageerror',lambda e: errors.append(str(e)))
        local = 'http://127.0.0.1:10777/'
        tab.on('request',lambda r: errors.append(r.url.split('/')[2]) if r.url.startswith('http') and not r.url.startswith(local) and not r.url.startswith('https://api.open-meteo.com/') else None)
        # Each file: asset has an opaque origin. Use same-origin responses for the
        # multi-file source, but open the self-contained preview directly on disk.
        if len(argv)==1:
            assets = {local+f.name:f for f in preview.parent.iterdir() if f.is_file()}
            tab.route(local+'**',lambda route:route.fulfill(path=assets[route.request.url]))
        tab.route('https://api.open-meteo.com/**',lambda route:route.abort())
        tab.add_init_script('''
            let seed = 42;
            Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
        ''')
        tab.clock.install(time='2027-07-01T04:00:00Z')
        tab.goto(local+'index.html' if len(argv)==1 else preview.as_uri())
        total = tab.locator('#actors button').count()
        assert tab.locator('#door').count()==1, '没有门动画图层'
        tab.evaluate("document.querySelector('#weather').value='sun';document.querySelector('#weather').dispatchEvent(new Event('change'))")
        def wait(state, frames=160):
            # Advance one render at a time so transient door states remain observable.
            for _ in range(frames):
                if tab.locator(f'#actors [data-state="{state}"]').count():
                    return
                tab.clock.run_for(50)
            raise AssertionError((state,errors))
        def door_pixel():
            return tab.evaluate("Array.from(document.querySelector('#door').getContext('2d').getImageData(77,118,1,1).data)")
        wait('opening',1200)
        idx = tab.evaluate("[...document.querySelectorAll('#actors button')].findIndex(b=>b.dataset.state==='opening')")
        actor = tab.locator('#actors button').nth(idx)
        wait('entering')
        tab.clock.run_for(500)
        assert door_pixel()[3]==255 and max(door_pixel()[:3])<100, door_pixel()
        assert actor.is_visible()
        tab.evaluate("document.querySelector('#weather').value='rain';document.querySelector('#weather').dispatchEvent(new Event('change'))")
        assert door_pixel()[3]==255 and max(door_pixel()[:3])<100
        assert actor.get_attribute('data-state')=='entering'
        tab.screenshot(path=out/f'entering-{width}.png')
        wait('inside')
        assert door_pixel()[3]==0
        assert actor.is_hidden()
        assert tab.locator('#actors button:visible').count() == total-1
        assert tab.locator('#actors button').count() == total
        tab.screenshot(path=out/f'inside-{width}.png')
        wait('reopening',420)
        wait('exiting')
        tab.clock.run_for(500)
        assert actor.is_visible() and door_pixel()[3]==255
        tab.screenshot(path=out/f'exiting-{width}.png')
        wait('shutting')
        tab.clock.run_for(650)
        assert door_pixel()[3]==0 and actor.get_attribute('data-state')=='walk'
        assert not errors,errors
        print(width,'通过：进出、门洞遮住夜雨窗光、进屋暂时隐藏并自然出屋')
        tab.close()
    browser.close()
    print(out)
