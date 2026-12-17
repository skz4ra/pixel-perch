from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from tempfile import mkdtemp
from sys import argv

ROOT = Path(__file__).resolve().parents[1]
preview = Path(argv[1]).resolve() if len(argv)>1 else ROOT/'pet-valley-preview.html'
assert preview.is_file(), '缺少单文件预览'
out = Path(mkdtemp(prefix='preview-'))
with sync_playwright() as w:
    browser = w.chromium.launch()
    tab = browser.new_page(viewport={'width':1440,'height':990}, reduced_motion='reduce',timezone_id='Asia/Shanghai')
    external, weather_urls, errors = [], [], []
    def record(req):
        if not req.url.startswith('http'):
            return
        if req.url.startswith('https://api.open-meteo.com/'):
            weather_urls.append(req.url)
        else:
            external.append(req.url.split('/')[2])
    tab.on('request', record)
    tab.on('pageerror',lambda e:errors.append(str(e)))
    tab.route('http://**',lambda route:route.abort())
    tab.route('https://**',lambda route:route.abort())
    tab.clock.set_fixed_time('2027-07-01T04:00:00Z')
    tab.add_init_script('''Math.random = () => .01;
        window.locationRequests = 0;
        Object.defineProperty(navigator,'geolocation',{configurable:true,value:{
            getCurrentPosition(success,error){window.locationRequests++;error({code:1});}
        }});''')
    tab.goto(preview.as_uri())
    expect(tab.locator('#actors button')).to_have_count(3)
    assert not tab.locator('#pause').count()
    expect(tab.locator('#save-state')).to_be_hidden()
    expect(tab.locator('dialog[open], select:visible, #open-studio, #roster, #idev-guide')).to_have_count(0)
    tab.click('#open-help')
    tab.click('#mail-letter')
    expect(tab.locator('#official-letter')).to_contain_text('不用安装扩展')
    tab.click('#official-close')
    tab.click('#tips-close')
    # Default follows local weather: one location prompt, denied, so Shanghai is
    # queried; the query fails here, so the valley keeps its own weather cycle.
    tab.wait_for_function('locationRequests === 1')
    expect(tab.locator('#sky-label')).to_contain_text('上海 · 实况不可用 · 模拟')
    assert not external and weather_urls and all('latitude=31.23' in url for url in weather_urls), (external,weather_urls)
    assert tab.evaluate('''() => Array.from(document.images).every(i =>
        (['holiday-art','profile-image'].includes(i.id) && !i.hasAttribute('src')) ||
        (i.naturalWidth > 0 && i.src.startsWith('data:image/png')))''')
    tab.locator('#actors button').first.click()
    expect(tab.locator('#profile-name')).to_have_text('克劳德')
    expect(tab.locator('#profile-personality')).to_have_text('文静')
    tab.locator('#profile-close').click()
    tab.screenshot(path=out/'sun.png',full_page=True)
    tab.click('#scene-name')
    tab.locator('#weather').select_option('snow')
    tab.click('#scenery-close')
    expect(tab.locator('#valley')).to_have_attribute('data-weather','snow')
    tab.screenshot(path=out/'snow.png',full_page=True)
    # A fixed choice is remembered and stops asking for the location.
    asked, queried = tab.evaluate('locationRequests'), len(weather_urls)
    tab.reload()
    expect(tab.locator('#weather')).to_have_value('snow')
    expect(tab.locator('#valley')).to_have_attribute('data-weather','snow')
    tab.clock.run_for(2000)
    assert tab.evaluate('locationRequests') == 0 and len(weather_urls) == queried, (asked, weather_urls)
    assert not tab.locator('#install, #work-title, #install-idev, #choose-pet, #mac-required, #download, #pause').count()
    assert not tab.locator('#install, #choose-pet').count()
    assert not external and not errors, (external,errors)
    tab.route('https://api.open-meteo.com/**',lambda route:route.fulfill(json={'current':{
        'weather_code':63,'temperature_2m':7,'time':tab.evaluate('Math.floor(Date.now()/1000)'),'is_day':1}},headers={'Access-Control-Allow-Origin':'*'}))
    tab.click('#scene-name')
    tab.locator('#weather').select_option('local')
    tab.click('#scenery-close')
    tab.wait_for_function('locationRequests === 1')
    expect(tab.locator('#sky-label')).to_contain_text('上海',timeout=11000)
    expect(tab.locator('#valley')).to_have_attribute('data-weather','rain')
    assert not external and not errors and weather_urls and all('latitude=31.23' in url and 'longitude=121.47' in url for url in weather_urls),(external,errors,weather_urls)
    print('单文件离线打开、默认跟随本地天气并回退上海与模拟、固定天气记住选择、无其他外联、减弱动态、查看资料通过：',tab.locator('#sky-label').inner_text(),out)
    browser.close()
