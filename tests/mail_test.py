"""Exercise real calendar transitions and archive behavior without contacting external services."""
from pathlib import Path
from sys import argv
from playwright.sync_api import expect, sync_playwright

root = Path(argv[1]) if len(argv) > 1 else Path(__file__).resolve().parents[1]/'web'
url = (root/'index.html' if root.is_dir() else root).resolve(strict=True).as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch()
    tab = browser.new_page(timezone_id='Asia/Shanghai', reduced_motion='reduce')
    errors = []
    tab.on('pageerror', lambda e: errors.append(str(e)))
    tab.route('https://**', lambda r: r.abort())
    tab.add_init_script('Math.random=()=>.01')
    rows = tab.locator('#mail-list button')
    delivery = tab.locator('#delivery')
    card = tab.locator('#postcard')

    def visit(day):
        # Just after midnight in the valley, still the preceding UTC day.
        tab.clock.set_fixed_time(day+'T00:05:00+08:00')
        tab.goto(url) if tab.url == 'about:blank' else tab.reload()
        expect(tab.locator('dialog[open]')).to_have_count(0)

    def read_card(theme):
        tab.click('#delivery')
        expect(card).to_be_visible()
        expect(tab.locator('#card-'+theme)).to_be_visible()
        expect(tab.locator('#postcard .enclosed')).to_have_count(1)
        assert card.bounding_box()['height'] > 70
        tab.click('#letter-close')

    visit('2026-12-16')
    expect(rows).to_have_count(0)
    expect(tab.locator('#delivery-name')).to_have_text('宠物谷邮局')
    tab.get_by_role('button', name='查看伙伴：麦芽', exact=True).first.click()
    tab.click('#keep-companion')
    expect(rows).to_have_count(1)
    tab.reload()
    expect(tab.locator('#delivery-name')).to_have_text('宠物谷邮局')
    tab.click('#open-help')
    tab.click('#mail-letter')
    expect(tab.locator('.letter-steps')).to_be_visible()
    tab.keyboard.press('Escape')
    tab.click('#tips-close')
    expect(delivery).to_be_visible()
    expect(tab.locator('#delivery-name')).to_have_text('麦芽')
    tab.reload()
    expect(tab.locator('#delivery-name')).to_have_text('麦芽')
    read_card('christmas')
    expect(tab.locator('#letter-date')).to_have_text('2026.12.16')
    visit('2026-12-18')
    expect(delivery).to_be_hidden()
    visit('2026-12-19')
    expect(rows).to_have_count(2)
    visit('2027-01-01')
    expect(rows).to_have_count(2)
    tab.click('#delivery')
    expect(tab.locator('#letter-type')).to_have_text('山谷问候')
    expect(card).to_be_hidden()
    expect(tab.locator('#letter')).not_to_contain_text('VS Code')
    assert tab.locator('#letter-greeting').evaluate('''async el => {
        const font = getComputedStyle(el).fontFamily;
        const faces = await document.fonts.load(`20px ${font}`, el.textContent);
        return faces.some(face => face.family === 'Valley Ink' && face.status === 'loaded');
    }''')
    tab.click('#letter-close')
    tab.reload()
    expect(delivery).to_be_hidden()
    visit('2027-02-06')
    read_card('spring')
    visit('2027-07-01')
    expect(rows).to_have_count(4)  # No backlog after months away.
    tab.click('#delivery')
    tab.click('#letter-close')
    tab.click('#scene-name')
    tab.select_option('#season','halloween')
    expect(tab.locator('#scene-name')).to_have_text('万圣南瓜夜')
    expect(rows).to_have_count(4)
    tab.click('#scenery-close')
    tab.click('#open-help')
    rows.last.click()
    expect(tab.locator('#card-christmas')).to_be_visible()
    tab.keyboard.press('Escape')
    expect(tab.locator('#tips')).to_be_visible()
    tab.click('#tips-close')
    tab.clock.set_fixed_time('2027-10-31T00:05:00+08:00')
    expect(delivery).to_be_visible()
    read_card('halloween')
    visit('2027-12-24')
    read_card('christmas')
    expect(rows).to_have_count(6)
    assert not errors, errors
    browser.close()
    print('节日附卡、跨年去重、日常问候间隔、长时间离开、历史重读、预览隔离及前台跨日投递通过')
