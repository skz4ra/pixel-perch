"""Hands-off arrival, departure and holiday rollover in both release formats."""
from datetime import datetime, timezone
from pathlib import Path
from sys import argv
from playwright.sync_api import sync_playwright, expect


def day(year, month, date):
    return datetime(year, month, date, 12, tzinfo=timezone.utc)


def verify(browser, target):
    site = target.is_dir()
    base = 'https://game.test/'
    url = base+'index.html' if site else target.as_uri()
    errors = []

    def open_page(date, roll, *, first_visit=False):
        viewport = {'width':1440,'height':900} if first_visit else {'width':1024,'height':850}
        page = browser.new_page(timezone_id='UTC', viewport=viewport)
        page.on('pageerror',lambda error: errors.append(str(error)))
        page.route('https://api.open-meteo.com/**',lambda route: route.abort())
        if site:
            page.route(base+'**',lambda route: route.fulfill(path=target/route.request.url.removeprefix(base).split('?')[0]))
        page.clock.install(time=date)
        page.add_init_script(f'Math.random = () => {roll}')
        page.goto(url)
        if first_visit:
            # No scrolling or fast-forward: the first screen should already feel lived in.
            expect(page.locator('#actors button')).to_have_count(3)
            visible = page.locator('#actors button').evaluate_all('''buttons => buttons.filter(b => {
                const rect = b.getBoundingClientRect();
                const screen = document.querySelector('#valley').getBoundingClientRect();
                return rect.top >= screen.top && rect.bottom <= Math.min(innerHeight,screen.bottom) && !b.hidden;
            }).length''')
            assert visible == 2, f'{visible} companions fully visible on first visit'
        page.clock.run_for(8000)
        return page

    def actor(page, name):
        return page.get_by_role('button',name=f'查看伙伴：{name}',exact=True,include_hidden=True)

    def advance(page, seconds):
        # Use the real world/update loop for long visits without rendering thousands of frames.
        page.evaluate('''seconds => {
            for (let i=0;i<seconds*10;i++) {
                const held = document.querySelector('dialog[open]') ? valleyApp.selected : null;
                for (const id of valleyApp.world.tick(.1,'sun',held)) home.leaveVisitor(id);
            }
        }''',seconds)
        page.clock.run_for(250)

    def door_decoration(page, color):
        # Half open, the moving panel occupies the left eight pixels of the doorway.
        return page.evaluate('''color => {
            const world = valleyApp.world, previous = world.door;
            world.door = .5;
            valleyApp.focus(null);
            const ctx = document.querySelector('#door').getContext('2d');
            const pixels = ctx.getImageData(69,122,15,13).data;
            world.door = previous;
            valleyApp.focus(null);
            const columns = [];
            for (let i=0; i<pixels.length; i+=4) {
                if (color.every((v,j)=>pixels[i+j]===v)) columns.push(i/4%15);
            }
            return columns;
        }''',color)

    page = open_page(day(2027,7,1), .02, first_visit=True)
    # Seeding the lawn is silent. Let the first note drift away without reading it.
    expect(page.locator('#valley-hint > :visible')).to_have_count(0)
    expect(page.locator('#open-help .new-post')).to_be_visible()
    page.click('#open-help')
    expect(page.locator('#mail-letter.unread')).to_be_visible()
    page.click('#tips-close')
    initial_visitors = page.evaluate('() => [...valleyApp.world.pets.keys()]')
    expect(page.locator('#actors button')).to_have_count(3)
    page.clock.fast_forward(76_000)
    shiny = actor(page,'异色·克劳德')
    expect(shiny).to_have_count(1)
    top = lambda: float(shiny.evaluate('node => parseFloat(node.style.top)'))
    assert top() >= 95
    expect(page.locator('#visitor-hint')).to_be_hidden()
    page.clock.run_for(2400)
    expect(page.locator('#visitor-hint')).to_contain_text('颜色有点特别')
    expect(page.locator('#visitor-hint')).to_be_visible()
    assert top() <= 100
    page.clock.run_for(5600)
    expect(page.locator('#visitor-hint')).to_be_hidden()
    assert top() < 95
    expect(page.locator('dialog[open]')).to_have_count(0)
    shiny.click()
    advance(page,700)
    # The two initially on the lawn are visitors too, not permanent residents.
    assert page.evaluate('ids => ids.every(id => !home.isVisiting(id) && !valleyApp.world.pets.has(id))', initial_visitors)
    expect(shiny).to_have_count(1)
    expect(page.locator('#visitor-name')).to_have_value('异色·克劳德')
    page.fill('#visitor-name','暂时不留下')
    advance(page,700)
    expect(page.locator('#visitor-name')).to_have_value('暂时不留下')
    page.click('#profile-close')
    advance(page,700)
    expect(shiny).to_have_count(0)
    assert page.evaluate("localStorage.getItem('pixel-perch:home:1')") is None
    page.evaluate('Math.random = () => .002')
    page.clock.fast_forward(76_000)
    expect(actor(page,'星灵')).to_have_count(1)
    expect(page.locator('dialog[open]')).to_have_count(0)
    page.close()

    # Ordinary arrivals are mentioned at most once in ten minutes.
    quiet = open_page(day(2027,7,1),.9)
    hint = quiet.locator('#visitor-hint')
    shown = lambda: quiet.evaluate("window.hints ?? 0")
    quiet.evaluate('''() => {
        window.hints = 0;
        new MutationObserver(() => { if (!document.querySelector('#visitor-hint').hidden) window.hints++; })
            .observe(document.querySelector('#visitor-hint'),{attributes:true,attributeFilter:['hidden']});
    }''')
    for _ in range(7):
        advance(quiet,5)
        quiet.clock.fast_forward(76_000)
        quiet.clock.run_for(8000)
    assert shown() == 1, f'{shown()} ordinary arrival notices in about 10 minutes'
    expect(hint).to_be_hidden()
    quiet.close()

    preview = open_page(day(2027,7,1),.9)
    initial_ids = preview.evaluate('Array.from(valleyApp.world.pets.keys())')
    preview.click('#scene-name')
    for key,label in [('christmas','圣诞雪谷'), ('spring','春节灯会'), ('halloween','万圣南瓜夜')]:
        preview.select_option('#season',key)
        expect(preview.locator('#scene-name')).to_have_text(label)
        expect(preview.locator('#holiday-art')).to_be_visible()
        expect(preview.locator('#terrain')).to_be_hidden()
        expect(preview.locator('#scene-note')).to_contain_text('限定来客仍按真实节日到访')
        assert preview.locator('#holiday-art').evaluate('''img => {
            const canvas = document.createElement('canvas');
            canvas.width = 480; canvas.height = 312;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img,0,0);
            return [[10,0],[100,180],[245,190],[290,300],[395,215]].map(([x,y]) =>
                ctx.getImageData(x,y,1,1).data[3]).join(',') === '0,255,255,255,255';
        }''')
        assert preview.evaluate('Array.from(valleyApp.world.pets.keys())') == initial_ids
    preview.select_option('#season','auto')
    preview.click('#scenery-close')
    expect(preview.locator('#terrain')).to_be_visible()
    expect(preview.locator('#holiday-art')).to_be_hidden()
    preview.close()

    seasons = [
        (day(2026,12,24), day(2027,1,6), day(2027,12,24), 'christmas', '圣诞克劳德'),
        (day(2027,2,6), day(2027,2,21), day(2028,1,26), 'spring', '异色·麦芽'),
        (day(2027,10,31), day(2027,11,3), day(2028,10,31), 'halloween', '异色·阿飘'),
    ]
    for start, end, next_year, key, name in seasons:
        # Holiday guests come on a visit roll, not on every page load.
        page = open_page(start,.1)
        expect(actor(page,name)).to_have_count(0)
        page.clock.fast_forward(76_000)
        expect(actor(page,name)).to_have_count(1)
        page.clock.run_for(8000)
        valley, art = page.locator('#valley'), page.locator('#holiday-art')
        expect(valley).to_have_attribute('data-holiday',key)
        expect(art).to_be_visible()
        page.wait_for_function("document.querySelector('#holiday-art').naturalHeight === 312")
        assert art.bounding_box() == valley.bounding_box()
        color = {'christmas':[47,122,69], 'spring':[247,210,115]}.get(key)
        if color:
            columns = door_decoration(page,color)
            assert columns and max(columns) < 8, (key, 'missing or misplaced door ornament', columns)
        actor(page,name).click()
        page.clock.set_system_time(end); page.clock.fast_forward(1000)
        expect(valley).to_have_attribute('data-holiday','none')
        expect(art).to_be_hidden()
        advance(page,20)
        expect(actor(page,name)).to_have_count(1)
        expect(page.locator('#keep-companion')).to_be_enabled()
        page.click('#profile-close')
        if color:
            assert not door_decoration(page,color), (key, 'ornament outlived its season')
        advance(page,80)
        expect(actor(page,name)).to_have_count(0)
        page.clock.set_system_time(next_year); page.clock.fast_forward(1000)
        expect(valley).to_have_attribute('data-holiday',key)
        page.clock.fast_forward(76_000)
        expect(actor(page,name)).to_have_count(1)
        page.clock.run_for(8000)
        page.set_viewport_size({'width':320,'height':720})
        actor(page,name).click()
        expect(page.locator('#visitor-name')).to_be_in_viewport(ratio=1)
        assert page.locator('#profile').evaluate('card => card.scrollWidth <= card.clientWidth')
        page.click('#keep-companion')
        page.clock.set_system_time(day(2029,7,1)); page.clock.fast_forward(1000)
        page.reload()
        expect(valley).to_have_attribute('data-holiday','none')
        expect(actor(page,name)).to_have_count(1)
        actor(page,name).click()
        expect(page.locator('#work')).to_be_visible()
        page.close()

    assert not errors,errors
    print(f'{target.name}：无感进出、异色与星灵、查看/取名保护、三种节日及跨年存档通过')


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for arg in argv[1:] or ['web']:
        verify(browser,Path(arg).resolve(strict=True))
    browser.close()
