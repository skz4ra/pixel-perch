"""Sample an isolated Chromium and real background tabs, without Playwright's focus override."""
from pathlib import Path
from subprocess import DEVNULL, Popen
from sys import argv
from tempfile import TemporaryDirectory
from time import monotonic, sleep
from playwright.sync_api import sync_playwright, expect

target = Path(argv[1])
html = (target/'index.html' if target.is_dir() else target).resolve(strict=True)
seconds = int(argv[2]) if len(argv)>2 else 15
if seconds < 1:
    raise SystemExit('每段采样至少 1 秒')


def measure(browser):
    context = browser.contexts[0]
    page = context.pages[0]
    page.set_viewport_size({'width':1440,'height':900})
    context.set_offline(True)
    other = context.new_page()
    page.bring_to_front()
    page.clock.set_fixed_time('2027-07-01T04:00:00Z')
    page.goto(html.as_uri())
    process = browser.new_browser_cdp_session()
    session = context.new_cdp_session(page)
    print(browser.version, html.name, '1440×900 晴，每段',seconds,'秒', flush=True)

    def prepare(count):
        expect(page.locator('#actors button')).to_have_count(count)
        page.evaluate('''() => {
            window.ticks = 0;
            const tick = Meadow.prototype.tick;
            Meadow.prototype.tick = function(...args) { window.ticks++; return tick.apply(this,args); };
        }''')

    def snapshot():
        ticks = page.evaluate('window.ticks')
        cpu = {p['id']:p['cpuTime'] for p in process.send('SystemInfo.getProcessInfo')['processInfo']}
        heap = session.send('Runtime.getHeapUsage')['usedSize']/1024**2
        return monotonic(), ticks, cpu, heap

    def sample(label, hidden=False):
        page.wait_for_timeout(1000)
        assert page.evaluate('document.hidden') == hidden, label
        assert page.locator('#valley').evaluate("e => e.classList.contains('paused')") == hidden, label
        start, frames, before, heap = snapshot()
        page.wait_for_timeout(seconds*1000)
        end, current, after, used = snapshot()
        assert page.evaluate('document.hidden') == hidden, label
        duration = end-start
        cpu = sum(after[pid]-before[pid] for pid in before.keys() & after.keys())/duration*100
        print(f'{label}：CPU {cpu:.1f}%（单核），JS 堆 {heap:.1f} → {used:.1f} MiB，'
              f'地图 {(current-frames)/duration:.1f} 次/秒', flush=True)
        assert (current == frames) if hidden else (current > frames), label

    prepare(3)
    sample('空闲')
    page.evaluate('''() => {
        const pets = Array.from({length:12}, (_,i) => ({id:`made-${i}`,name:`伙伴${i}`,
            pixels:'d74f'.repeat(1024),bond:1}));
        localStorage.setItem('pixel-perch:home:1',JSON.stringify({pets,active:'made-0'}));
    }''')
    page.reload()
    prepare(15)
    sample('满员')
    other.bring_to_front()
    sample('后台', hidden=True)
    page.bring_to_front()
    sample('恢复')


# A fresh Chrome profile allows a normal tab switch to fire visibilitychange.
with sync_playwright() as pw, TemporaryDirectory() as profile:
    with Popen([pw.chromium.executable_path,'--headless','--disable-background-networking',
                '--no-first-run','--no-default-browser-check',f'--user-data-dir={profile}',
                '--remote-debugging-port=0','about:blank'], stderr=DEVNULL) as chrome:
        try:
            port = Path(profile)/'DevToolsActivePort'
            for _ in range(100):
                if port.is_file() or chrome.poll() is not None: break
                sleep(.1)
            url = 'http://127.0.0.1:'+port.read_text().splitlines()[0]
            browser = pw.chromium.connect_over_cdp(url, no_defaults=True)
            measure(browser)
            browser.close()
        finally:
            chrome.terminate()
