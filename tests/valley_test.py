"""Exercise identity, quiet adoption, art and transfer on the actual offline page."""
from pathlib import Path
from sys import argv
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit, parse_qs
import json
from playwright.sync_api import sync_playwright, expect

SITE = Path(__file__).resolve().parents[1]/'web'
target = Path(argv[1]) if len(argv)>1 else SITE
url = (target/'index.html' if target.is_dir() else target).resolve(strict=True).as_uri()
KEY = 'pixel-perch:home:1'

with sync_playwright() as pw, TemporaryDirectory() as temp:
    browser = pw.chromium.launch()
    errors = []

    def open_page(width=1440):
        page = browser.new_page(viewport={'width':width,'height':900}, timezone_id='Asia/Shanghai')
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.route('https://**',lambda r:r.abort())
        page.add_init_script("Math.random = () => .01; Object.defineProperty(window,'PopSDK',{get(){throw Error('single player must not use PopSDK')}})")
        page.clock.install(time='2027-07-01T04:00:00Z')
        page.goto(url)
        expect(page.locator('#actors button')).to_have_count(3)
        expect(page.locator('#delivery-name')).to_have_text('宠物谷邮局')
        page.click('#delivery'); page.click('#official-close')
        return page

    def inspect(page, name):
        page.get_by_role('button',name=f'查看伙伴：{name}',exact=True).last.click()
        expect(page.locator('#profile-name')).to_have_text(name)

    def traits(page):
        return [page.locator(f'#profile-{field}').inner_text() for field in ['personality','phrase','hobby','favorite']]

    def transfer(page):
        href = page.get_attribute('#work','href') or ''
        name = page.locator('#profile-name').inner_text()
        pet = page.evaluate("key=>{const s=JSON.parse(localStorage.getItem(key)); return s.pets.find(p=>p.id===s.active)}",KEY)
        assert pet['name']==name
        if href.endswith('/import'):
            # Suppress only the external app launch; test the real click and file content.
            page.locator('#work').evaluate("el=>el.addEventListener('click',e=>e.preventDefault(),{once:true})")
            with page.expect_download() as download:
                page.click('#work')
            assert download.value.suggested_filename.endswith('.perch')
            assert json.loads(download.value.path().read_text())=={'version':1,'name':name,'pixels':pet['pixels']}
        else:
            assert '/adopt?' in href
        page.click('#profile-close')
        if '/adopt?' in href:
            uri = urlsplit(href)
            assert (uri.scheme,uri.netloc,uri.path)==('vscode','skz4ra.pixel-perch','/adopt')
            args = parse_qs(uri.query)
            assert bytes.fromhex(args['name'][0]).decode()==pet['name']
            art = args['art'][0]
            if art!='octo':
                art = ''.join(art[i+2:i+6]*int(art[i:i+2],16) for i in range(0,len(art),6))
            assert art == pet['pixels']
        return pet

    # Moving from the easel to its caption must not send the click to the map.
    a = open_page()
    a.evaluate('document.documentElement.requestFullscreen()')
    a.hover('#make')
    caption = a.locator('#make span').bounding_box()
    assert caption
    a.mouse.click(caption['x'] + caption['width']/2, caption['y'] + caption['height']/2)
    expect(a.locator('#studio')).to_be_visible()
    a.click('#portrait')
    expect(a.locator('#undo')).to_be_enabled()
    a.click('#undo'); a.click('#close')
    a.evaluate('document.exitFullscreen()')

    for width, height in [(1920,1080),(1440,900),(844,390),(390,844),(320,720)]:
        a.set_viewport_size({'width':width,'height':height})
        box = a.locator('#valley').bounding_box()
        assert box and box['width'] <= min(width - 24, 1080), box
        assert abs(box['height']-box['width']*312/480) < 1, box
        assert abs(2*box['x']+box['width']-width) < 1 and box['y'] > 0, box
        assert box['y'] + box['height'] <= height, box
        for selector in ['#open-help','#make']:
            expect(a.locator(selector)).to_be_in_viewport(ratio=1)
        assert a.evaluate('document.documentElement.scrollWidth <= innerWidth')
        expect(a.locator('main button:visible:not(#valley *, #scene-name), main select:visible')).to_have_count(0)
        expect(a.locator('#roster, #resident-count, #open-studio, #idev-guide')).to_have_count(0)
        a.click('#open-help')
        expect(a.locator('#tips select, #tips details')).to_have_count(0)
        expect(a.locator('#mail-letter')).to_be_visible()
        assert a.locator('#tips').evaluate('el => el.scrollWidth <= el.clientWidth')
        a.click('#tips-close')
        a.click('#scene-name')
        expect(a.locator('#weather')).to_be_visible()
        expect(a.locator('#season')).to_be_visible()
        a.click('#scenery-close')
    a.set_viewport_size({'width':1440,'height':900})
    a.clock.run_for(7000)
    assert not a.locator('dialog[open]').count()
    inspect(a,'灰豆')
    original = traits(a)
    expect(a.locator('#profile-personality')).to_have_text('文静')
    expect(a.locator('#work')).to_be_hidden()
    expect(a.locator('#visitor-name')).to_have_value('灰豆')
    a.fill('#visitor-name','年糕')
    a.click('#keep-companion')
    expect(a.locator('dialog[open]')).to_have_count(0)
    expect(a.locator('#actors button')).to_have_count(3)
    inspect(a,'年糕')
    expect(a.locator('#work')).to_contain_text('带去 VS Code')
    assert traits(a)==original
    expect(a.locator('#keep-companion')).to_be_hidden()
    expect(a.locator('#work')).to_be_visible()
    assert len(transfer(a)['pixels'])==4096

    a.evaluate("""() => {
        Math.random = () => .32;
        home.showVisitor('cat');
    }""")
    a.clock.run_for(7000)
    inspect(a,'灰豆')
    second = traits(a)
    assert second != original
    a.fill('#visitor-name','糯米'); a.click('#keep-companion')
    expect(a.locator('#delivery')).to_have_text('年糕寄来了一封信')
    a.click('#delivery')
    expect(a.locator('#letter-name')).to_have_text('年糕')
    a.click('#letter-close')
    a.reload()
    expect(a.locator('#delivery')).to_have_text('糯米寄来了一封信')
    a.click('#delivery')
    expect(a.locator('#letter-name')).to_have_text('糯米')
    expect(a.locator('#travel-guide')).to_be_hidden()
    a.click('#letter-close')
    expect(a.locator('#delivery')).to_be_hidden()
    for name, expected in [('年糕',original),('糯米',second)]:
        inspect(a,name)
        assert traits(a)==expected
        a.click('#profile-close')
    saved = a.evaluate('(key) => JSON.parse(localStorage.getItem(key))',KEY)
    assert saved['version']==2 and len(saved['pets'])==2
    assert saved['pets'][0]['id'] != saved['pets'][1]['id']
    inspect(a,'年糕')
    yearcake_id = next(pet['id'] for pet in saved['pets'] if pet['name']=='年糕')
    assert a.evaluate('(args) => JSON.parse(localStorage.getItem(args[0])).active===args[1]',[KEY,yearcake_id])
    a.reload()
    assert a.evaluate('(args) => JSON.parse(localStorage.getItem(args[0])).active===args[1]',[KEY,yearcake_id])
    a.click('#open-help')
    expect(a.locator('#export')).to_have_count(0)
    a.click('#tips-close')

    a.click('#make'); a.fill('#nickname','棉花糖')
    a.set_input_files('#file',{'name':'bad.svg','mimeType':'image/svg+xml','buffer':b'<svg></svg>'})
    expect(a.locator('#studio-note')).to_contain_text('图片无效')
    expect(a.locator('#adopt')).to_be_disabled()
    a.click('#portrait'); expect(a.locator('#adopt')).to_be_enabled()
    a.click('#erase'); a.click('#portrait'); expect(a.locator('#adopt')).to_be_disabled()
    a.click('#undo'); a.click('#cancel'); a.click('#make')
    expect(a.locator('#nickname')).to_have_value('棉花糖')
    a.click('#adopt'); a.reload()
    expect(a.locator('#delivery')).to_have_text('棉花糖寄来了一封信')
    inspect(a,'棉花糖')
    assert transfer(a)['pixels'].count('d74f')==1

    a.click('#make'); a.set_input_files('#file',SITE/'valley.png')
    expect(a.locator('#studio-note')).to_contain_text('预览已生成')
    a.fill('#nickname','画里来'); a.click('#adopt'); a.reload()
    inspect(a,'画里来')
    assert a.get_attribute('#work','href')=='vscode://skz4ra.pixel-perch/import'
    assert len(transfer(a)['pixels'])==4096
    assert 'data:' not in a.evaluate('(key) => localStorage.getItem(key)',KEY)

    for width in [320,390,768,1024,1440]:
        b = open_page(width)
        b.click('#make'); b.set_input_files('#file',SITE/'sprout.png')
        expect(b.locator('#studio-note')).to_contain_text('预览已生成')
        nickname = 'W'*12 if width == 320 else '超级超级超级可爱的团子君'
        b.fill('#nickname',nickname)
        assert b.evaluate('studio.scrollWidth <= studio.clientWidth')
        b.click('#adopt')
        expect(b.locator('dialog[open]')).to_have_count(0)
        expect(b.locator('#delivery')).to_be_in_viewport(ratio=1)
        b.click('#delivery')
        expect(b.locator('#letter-name')).to_have_text(nickname)
        assert b.locator('#letter').evaluate('d => d.scrollWidth <= d.clientWidth'), width
        b.click('#letter-close')
        inspect(b,nickname)
        expect(b.locator('#work')).to_be_visible()
        assert b.locator('#profile').evaluate('card => card.scrollWidth <= card.clientWidth'), width
        assert b.evaluate('document.documentElement.scrollWidth <= innerWidth'), width
        b.close()

    a.evaluate("""(key) => {
        const pixels = 'f00f'.repeat(1024);
        const pets = Array.from({length:11}, (_,i)=>({id:`made-${i}`,name:`伙伴${i}`,pixels,bond:1}));
        pets.push({id:'octo',name:'小橘',pixels:'octo',bond:1});
        localStorage.setItem(key,JSON.stringify({version:1,pets,active:'octo'}));
    }""",KEY)
    a.reload()
    expect(a.locator('#delivery')).to_have_text('伙伴0寄来了一封信')
    # A visiting 克劳德 may share the migrated resident's name.
    a.evaluate_handle("valleyApp.get('octo').actor").as_element().click()
    expect(a.locator('#profile-name')).to_have_text('克劳德')
    assert transfer(a)['pixels']=='octo'
    a.clock.run_for(7500)
    inspect(a,'灰豆'); expect(a.locator('#keep-companion')).to_be_disabled()
    a.click('#profile-close'); a.click('#make')
    expect(a.locator('#adopt')).to_be_disabled()
    expect(a.locator('#studio-note')).to_contain_text('住满')
    a.click('#close')
    a.evaluate("(key) => localStorage.setItem(key,'{')",KEY)
    a.reload(); expect(a.locator('#save-state')).to_contain_text('存档不可用')
    a.click('#make'); a.click('#portrait'); a.fill('#nickname','这一页'); a.click('#adopt')
    a.click('#delivery')
    expect(a.locator('#letter-name')).to_have_text('这一页')
    a.click('#letter-close')
    assert a.evaluate('(key) => localStorage.getItem(key)',KEY)=='{'

    record = {
        'id':'made-1','kind':'frog','name':'坏档伙伴','pixels':'f00f'*1024,'bond':1,
        'personality':'gentle','phrase':'你好','hobby':'散步','favorite':'树荫'
    }
    for invalid in [{'kind':['frog']}, {'kind':None}, {'kind':''}, {'personality':['gentle']}]:
        original_save = json.dumps({'version':2,'pets':[{**record,**invalid}]})
        a.evaluate('([key,save]) => localStorage.setItem(key,save)',[KEY,original_save])
        a.reload()
        assert not errors,errors
        expect(a.locator('#save-state')).to_contain_text('存档不可用')
        assert a.evaluate("home.adopt('custom','临时伙伴','f00f'.repeat(1024))")
        assert a.evaluate('(key) => localStorage.getItem(key)',KEY)==original_save, invalid

    a.add_init_script('Date.now = () => 1800000000000')
    a.evaluate('Date.now = () => 1800000000000')
    ids = a.evaluate('''key => {
        const stamp = Date.now(), pixels = 'f00f'.repeat(1024);
        const made = `made-${stamp}-4`, guest = `guest-${stamp.toString(36)}-4`;
        const pet = (id,kind,name) => ({id,kind,name,pixels,bond:1,personality:'gentle',phrase:'你好',hobby:'散步',favorite:'树荫'});
        localStorage.setItem(key,JSON.stringify({version:2,active:made,pets:[pet(made,'custom','原伙伴')]}));
        return {made,guest,pixels};
    }''',KEY)
    a.reload()
    assert a.evaluate("home.adopt('custom','新伙伴','f00f'.repeat(1024))")
    saved = a.evaluate('(key) => JSON.parse(localStorage.getItem(key))',KEY)
    assert len(saved['pets'])==2
    assert len({pet['id'] for pet in saved['pets']})==2

    a.evaluate('''(args) => {
        const save = JSON.parse(localStorage.getItem(args[0]));
        save.pets.push({id:args[1].guest,kind:'frog',name:'已有青蛙',pixels:args[1].pixels,bond:1,
            personality:'gentle',phrase:'你好',hobby:'游泳',favorite:'浅水'});
        localStorage.setItem(args[0],JSON.stringify(save));
    }''',[KEY,ids])
    a.reload()
    created = a.evaluate("home.showVisitor('frog')")
    assert created != ids['guest']
    assert a.evaluate('(id) => valleyApp.get(id).profile.owned',ids['guest'])
    # One unreadable companion is skipped; the rest stay and the original is kept aside.
    damaged = a.evaluate('''(key) => {
        const save = JSON.parse(localStorage.getItem(key));
        save.pets.push({id:'made-1-1',kind:'custom',name:'坏掉的',pixels:'xyz',bond:1,
            personality:'gentle',phrase:'你好',hobby:'散步',favorite:'树荫'});
        const raw = JSON.stringify(save);
        localStorage.setItem(key,raw);
        return raw;
    }''',KEY)
    a.reload()
    expect(a.locator('#save-state')).to_contain_text('有 1 只伙伴的资料读不出来')
    assert a.evaluate("(id) => !!valleyApp.get(id)?.profile.owned",ids['guest'])
    assert a.evaluate("(key) => localStorage.getItem(key+':backup')",KEY)==damaged

    # Rare, shiny and holiday companions say so on their card; ordinary ones don't.
    for kind,label in [('star','超稀有'),('cat-shiny','异色'),('santa','节日限定'),('pig',None)]:
        b = open_page()
        b.evaluate("kind => home.showVisitor(kind,false)",kind)
        b.clock.run_for(500)
        name = b.evaluate("kind => ({star:'星灵','cat-shiny':'异色·灰豆',santa:'圣诞克劳德',pig:'桃桃'})[kind]",kind)
        inspect(b,name)
        badge = b.locator('#profile-rarity')
        if label: expect(badge).to_contain_text(label)
        else: expect(badge).to_be_hidden()
        if kind == 'pig':
            # 桃桃 is a regular resident that can be kept and taken to VS Code like the others.
            b.click('#keep-companion')
            inspect(b,'桃桃')
            assert len(transfer(b)['pixels'])==4096
        b.close()

    assert not errors,errors
    a.screenshot(path=Path(temp)/'valley.png',full_page=True)
    print('同外观个体、资料与旧档、绘制/选图、容量、损坏存档与传送、稀有标识、桃桃、五档布局通过')
    browser.close()
