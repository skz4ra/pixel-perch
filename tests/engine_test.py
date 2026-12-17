"""Check the rendered pixels and the map profile and adoption flow in Chromium."""
from pathlib import Path
from sys import argv
from playwright.sync_api import sync_playwright, expect


# Measure orange pixels relative to the moving button, not the page. A blank
# canvas, a stale sprite or an animation applied only to the DOM must fail.
PROBE = '''() => {
    const canvas = document.querySelector('#pet-engine canvas');
    const pet = document.querySelector('#actors [aria-label="查看伙伴：克劳德"]').getBoundingClientRect();
    const area = canvas.getBoundingClientRect();
    const scale = canvas.width/area.width;
    const size = Math.round(pet.width*scale);
    const x = Math.round((pet.left-area.left)*scale);
    const y = Math.round((pet.bottom-area.top)*scale)-2*size;
    const pixels = canvas.getContext('2d').getImageData(x, y, size, 2*size).data;
    let bottom = -1, count = 0, ink = 0;
    for (let i=0; i<pixels.length; i+=4) {
        if (pixels[i+3] && pixels[i]===0 && pixels[i+1]===0 && pixels[i+2]===0) ink++;
        if (pixels[i]===215 && pixels[i+1]===119 && pixels[i+2]===87) {
            bottom = Math.floor(i/(4*size));
            count++;
        }
    }
    return {count, ink, lift: (2*size-1-bottom)/size};
}'''


def verify(browser, target):
    site = target.is_dir()
    base = 'https://engine.test/'
    url = base+'index.html' if site else target.as_uri()
    errors = []
    page = browser.new_page(viewport={'width': 1024, 'height': 850}, timezone_id='Asia/Shanghai')
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('https://api.open-meteo.com/**', lambda route: route.abort())
    if site:
        page.route(base+'**', lambda route: route.fulfill(path=target/route.request.url.removeprefix(base).split('?')[0]))
    page.add_init_script('Math.random = () => .01')
    page.clock.set_fixed_time('2027-07-01T04:00:00Z')
    page.goto(url)
    expect(page.locator('#actors button')).to_have_count(3)
    actor = page.locator('#actors [aria-label="查看伙伴：克劳德"]')
    canvas = page.locator('#pet-engine canvas')
    expect(canvas).to_be_visible()
    expect(canvas).to_have_attribute('height','624')
    expect(canvas).to_have_attribute('width','960')
    page.wait_for_function('document.querySelector("#terrain").naturalHeight === 312')
    expect(actor.locator('img')).to_be_hidden()
    page.evaluate(f'window.probe = {PROBE}')
    page.wait_for_function('probe().count > 100')
    page.wait_for_function('probe().ink > 0', timeout=1000)
    initial = page.evaluate('probe().count')
    page.wait_for_function('first => probe().count > 100 && probe().count !== first', arg=initial, timeout=3000)

    # Hops come from the pet itself; a click only opens the profile.
    page.evaluate('''() => {
        const p = [...valleyApp.world.pets.values()].find(p=>p.profile.kind==='octo');
        valleyApp.world.gesture(p,'jump','hop',.62);
    }''')
    page.wait_for_function('probe().count > 100 && probe().lift > .22', timeout=1500)
    page.wait_for_function('probe().lift < .05', timeout=1500)
    actor.click()
    expect(page.locator('#profile-name')).to_have_text('克劳德')
    page.clock.run_for(300)
    assert page.evaluate('probe().lift') < .05
    expect(page.locator('#visitor-name')).to_have_value('克劳德')
    page.click('#keep-companion')
    expect(page.locator('#actors button')).to_have_count(3)
    page.set_viewport_size({'width':390,'height':844})
    expect(canvas).to_be_visible()
    page.wait_for_function('probe().count > 100')
    alignment = '''() => {
        const canvas = document.querySelector('#pet-engine canvas').getBoundingClientRect();
        const valley = document.querySelector('#valley').getBoundingClientRect();
        return ['x','y','width','height'].every(key => Math.abs(canvas[key]-valley[key]) < 1);
    }'''
    page.wait_for_function(alignment)
    page.emulate_media(reduced_motion='reduce')
    page.wait_for_function('''() => document.querySelector('#actors [aria-label="查看伙伴：克劳德"]').style.getPropertyValue("--lift") === "0%"''')
    # Recreate the entrance queue on a narrow screen. The next arrival must
    # not cover the selected companion's feet, even below the old map edge.
    page.evaluate('''() => {
        const [first, next] = valleyApp.world.pets.values();
        Object.assign(first, {x:180, y:300});
        Object.assign(next, {x:180, y:315});
    }''')
    actor.press('Enter')
    expect(page.locator('#work')).to_be_visible()
    # The DOM moves immediately, but Phaser paints on its next capped frame.
    page.wait_for_function('probe().count > 100')
    page.wait_for_function('probe().lift < .05')
    samples = page.evaluate('''async () => {
        const samples = [];
        for (let i=0;i<12;i++) {
            await new Promise(requestAnimationFrame);
            samples.push(probe());
        }
        return samples;
    }''')
    assert all(sample['count'] > 100 and sample['lift'] < .17 for sample in samples), samples
    assert max(s['lift'] for s in samples)-min(s['lift'] for s in samples) < .1, samples
    page.click('#profile-close')
    page.evaluate('''() => {
        const id = home.showVisitor('frog');
        const frog = valleyApp.world.pets.get(id);
        frog.speech = .1;
        valleyApp.world.direct(id,'water');
        for (let i=0;i<300 && frog.place !== 'water';i++) valleyApp.world.tick(.1,'sun');
        frog.speech = .1;
    }''')
    frog = page.get_by_role('button',name='查看伙伴：青团')
    expect(frog.locator('span')).to_have_text('风好舒服呀……')
    frog.click()
    expect(page.locator('#profile-state')).to_contain_text('浅水')
    page.evaluate('''() => {
        const p = [...valleyApp.world.pets.values()].find(p=>p.profile.kind==='frog');
        p.profile.personality = 'sleepy'; p.profile.phrase = '慢慢来呀……';
        p.speech = 120; p.speaking = 0; p.action = 'hello'; p.wait = 30; p.route = [];
    }''')
    frog_bubble = page.locator('#actors [aria-label="查看伙伴：青团"] span')
    page.clock.run_for(500)
    expect(frog_bubble).to_have_text('')
    page.evaluate('''() => {
        const p = [...valleyApp.world.pets.values()].find(p=>p.profile.kind==='frog');
        p.speaking = 1; p.line = p.profile.phrase;
    }''')
    expect(frog_bubble).to_have_text('慢慢来呀……')
    page.evaluate('''() => {
        const p = [...valleyApp.world.pets.values()].find(p=>p.profile.kind==='frog');
        p.speaking = 0; p.action = 'watch';
    }''')
    page.emulate_media(reduced_motion='reduce')
    patch = page.evaluate('''() => {
        const p = [...valleyApp.world.pets.values()].find(p=>p.profile.kind==='frog');
        const ctx = document.querySelector('#pet-engine canvas').getContext('2d');
        return Array.from(ctx.getImageData(Math.round(p.x*2-50),Math.round(p.y*2-24),100,48).data);
    }''')
    water_samples = []
    for _ in range(10):
        page.clock.run_for(60)
        water_samples.append(page.evaluate('''() => {
            const p = [...valleyApp.world.pets.values()].find(p=>p.profile.kind==='frog');
            const ctx = document.querySelector('#pet-engine canvas').getContext('2d');
            return Array.from(ctx.getImageData(Math.round(p.x*2-50),Math.round(p.y*2-24),100,48).data);
        }'''))
    assert all(sample==patch for sample in water_samples),'water ripple animates with reduced motion enabled'
    page.click('#profile-close')
    page.emulate_media(reduced_motion='no-preference')
    page.evaluate('''() => {
        const pixels = Array(1024).fill('0000'); pixels[28*32+16] = 'f0ff';
        home.adopt('custom','手绘点点',pixels.join(''));
        const pet = [...valleyApp.world.pets.values()].find(p=>p.profile.kind==='custom');
        pet.route = [[pet.x+80,pet.y]]; pet.action = 'walk'; pet.to = 'lawn'; pet.wait = 0;
    }''')
    probe = '''() => {
        const canvas = document.querySelector('#pet-engine canvas');
        const data = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
        let count = 0;
        for (let i=0;i<data.length;i+=4) if (data[i]===255 && data[i+1]===0 && data[i+2]===255 && data[i+3]) count++;
        return count;
    }'''
    page.wait_for_function(f'({probe})() > 0')
    samples = page.evaluate('''async () => {
        const values = [];
        for (let i=0;i<48;i++) {
            await new Promise(requestAnimationFrame);
            const canvas = document.querySelector('#pet-engine canvas');
            const data = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
            let count = 0;
            for (let j=0;j<data.length;j+=4) if (data[j]===255 && data[j+1]===0 && data[j+2]===255 && data[j+3]) count++;
            values.push(count);
        }
        return values;
    }''')
    assert min(samples)>0,samples
    assert not errors, errors
    page.close()

    if site:
        # With the bundled engine unavailable, the existing DOM sprites and
        # animation loop remain usable instead of leaving an empty map.
        fallback = browser.new_page(viewport={'width': 1024, 'height': 850}, timezone_id='Asia/Shanghai')
        fallback.clock.set_fixed_time('2027-07-01T04:00:00Z')
        fallback.on('pageerror', lambda error: errors.append(str(error)))
        fallback.route(base+'**', lambda route: route.fulfill(path=target/route.request.url.removeprefix(base).split('?')[0]))
        fallback.route(base+'phaser.js*', lambda route: route.abort())
        fallback.route('https://api.open-meteo.com/**', lambda route: route.abort())
        fallback.add_init_script('Math.random = () => .01')
        fallback.goto(url)
        expect(fallback.locator('#actors button')).to_have_count(3)
        expect(fallback.locator('#pet-engine canvas')).to_have_count(0)
        expect(fallback.locator('#actors button img').first).to_be_visible()
        fallback.locator('#actors button').first.click()
        expect(fallback.locator('#profile-name')).to_have_text('克劳德')
        fallback.set_viewport_size({'width': 390, 'height': 844})
        assert not errors, errors
        fallback.close()
    print(f'{target.name}：角色动画、跳跃、领养、窄屏与减少动态通过' +
          ('；引擎缺失时原生地图正常' if site else ''))


with sync_playwright() as playwright:
    browser = playwright.chromium.launch()
    for argument in argv[1:] or ['web']:
        verify(browser, Path(argument).resolve(strict=True))
    browser.close()
