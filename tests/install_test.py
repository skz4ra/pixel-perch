"""Verify direct adoption and 带去 VS Code flow in offline HTML and a simulated HTTPS static site."""
from pathlib import Path
from sys import argv
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import sync_playwright, expect

if len(argv) != 2:
    raise SystemExit('参数：离线 HTML 或静态目录')
target = Path(argv[1]).resolve(strict=True)
base = 'https://game.test/valley/'
site = target.is_dir()
files = list(target.iterdir()) if site else [target]
assets = {base+f.name:f for f in files} if site else {base+'index.html':target}
for path in files:
    if path.suffix in ('.html','.js','.css'):
        longest = max(map(len, path.read_text().splitlines()))
        assert longest < 10000, (path.name, longest)
sources = [base+'index.html'] if site else [target.as_uri(), base+'index.html']
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    errors = []
    for source in sources:
        tab = browser.new_page()
        tab.on('pageerror', lambda e: errors.append(str(e)))

        def serve(route):
            url = route.request.url.split('#')[0].split('?')[0]
            if url.startswith('https://api.open-meteo.com/'):
                return route.abort()
            if url not in assets:
                errors.append(url)
                return route.abort()
            route.fulfill(path=assets[url])

        if source.startswith('https:'):
            tab.route('**/*', serve)
        else:
            tab.route('https://api.open-meteo.com/**', lambda route: route.abort())
        tab.clock.set_fixed_time('2027-07-01T04:00:00Z')
        tab.add_init_script('Math.random = () => .01')
        tab.goto(source)
        assert tab.evaluate('document.getElementById("terrain").naturalHeight === 312')
        assert not tab.locator('#install, #install-idev, #choose-pet, #mac-required, #download, #pause').count()
        assert not tab.locator('nav a[href="#install"]').count()
        expect(tab.locator('#outdoors')).to_be_visible()
        expect(tab.locator('#work')).not_to_be_visible()
        actor = tab.get_by_role('button',name='查看伙伴：麦芽')
        expect(tab.locator('dialog[open],#export')).to_have_count(0)
        expect(tab.locator('#delivery-name')).to_have_text('宠物谷邮局')
        tab.reload()
        tab.click('#delivery')
        notice = tab.locator('#official-letter')
        expect(notice).to_be_visible()
        expect(notice.locator('.signature')).to_have_text('宠物谷邮局')
        for text in ['从 VSIX 安装','Pixel Perch 扩展','系统设置 → 隐私与安全性 → 辅助功能','已信任的工作区','Chat 视图']:
            expect(notice.locator('.letter-steps')).to_contain_text(text)
        # The only link is the public release page, opened in a new tab.
        assert notice.locator('a[href]').evaluate_all('links => links.map(a => [a.href, a.target])') == \
            [['https://github.com/skz4ra/pixel-perch/releases/latest', '_blank']]
        expect(notice).not_to_contain_text('iDev')
        tab.click('#official-close')
        tab.reload()
        expect(tab.locator('#delivery')).to_be_hidden()
        actor.click(); tab.click('#keep-companion')
        expect(tab.locator('dialog[open]')).to_have_count(0)
        expect(tab.locator('#delivery')).to_contain_text('麦芽')
        actor.click()
        expect(tab.locator('#profile-name')).to_have_text('麦芽')
        expect(tab.locator('#work')).to_be_visible()
        uri = urlsplit(tab.get_attribute('#work','href') or '')
        assert (uri.scheme, uri.netloc, uri.path) == ('vscode', 'skz4ra.pixel-perch', '/adopt')
        assert bytes.fromhex(parse_qs(uri.query)['name'][0]).decode() == '麦芽'
        assert not tab.locator('#export').is_visible()
        tab.click('#profile-close')
        tab.reload()
        tab.click('#delivery')
        letter = tab.locator('#letter')
        expect(letter).to_be_visible()
        expect(letter).not_to_contain_text('VS Code')
        expect(letter.locator('details')).to_have_count(0)
        expect(tab.locator('#letter-name')).to_have_text('麦芽')
        assert not letter.locator('a[href^="vscode:"]').count()
        tab.click('#letter-close')
        tab.reload()
        expect(tab.locator('#delivery')).to_be_hidden()
        tab.click('#open-help'); tab.click('#mail-letter')
        expect(notice).to_be_visible()
        tab.keyboard.press('Escape')
        expect(tab.locator('#tips')).to_be_visible()
        tab.click('#tips-close')
        actor.first.click()
        tab.click('#work-help')
        expect(notice).to_be_visible()
        expect(tab.locator('.letter-steps')).to_be_visible()
        tab.click('#official-close')
        expect(tab.locator('#work')).to_be_visible()
        assert tab.get_attribute('#work','href') == uri.geturl()
        tab.close()
    assert not errors, errors
    print('通过：', '静态目录（模拟 HTTPS）' if site else '离线文件及模拟 HTTPS',
          '领养来信、已读记忆、信箱与资料重读、VS Code 链接通过')
    browser.close()
