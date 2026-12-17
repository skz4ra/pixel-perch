"""Run the production locator against an isolated Chromium window. No iDev input."""
from pathlib import Path
from tempfile import mkdtemp
from subprocess import Popen, run, PIPE
from sys import argv
from playwright.sync_api import sync_playwright

here = Path(__file__).resolve().parent
src = Path(argv[1]).resolve() if len(argv)>1 else here.parents[1]/'extension'
binary = Path(mkdtemp(prefix='fixture-'))/'check'
run(['swiftc','-swift-version','5','-import-objc-header',src/'spring.h',
     src/'Anchor.swift',src/'Sprites.swift',here/'main.swift','-o',binary],check=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=False, args=['--force-renderer-accessibility','--window-size=1000,750'])
    page = browser.new_page(no_viewport=True)
    page.set_content('''<style>
        section {position:fixed; bottom:36px; left:15%; width:70%; height:120px}
        section>div {height:120px;background:#eee} .ProseMirror {height:80px}
        [role=dialog] {position:fixed;bottom:16px;left:15%;width:70%;height:296px;background:#ddd;z-index:50}
        form,button{width:100%;height:100%} #viewer {inset:0;width:100%;height:100%}
        #viewer>div {width:100%;height:100%} #viewer img {width:100%;height:100%}
        #viewer.small {pointer-events:none}
        #viewer.small img {position:absolute;left:25%;top:30%;width:50%;height:40%;pointer-events:auto}
        #shade {position:fixed;inset:0;z-index:45;background:#1239}
    </style>
    <section class="mission-composer" aria-label="fixture">
      <div role="group" class="cursor-text border-2"><div role="textbox" aria-multiline="true" contenteditable class="ProseMirror"></div></div>
    </section>
    <div id="ask" role="dialog" class="group/drawer-popup @container rounded-2xl [--bleed:0px]" hidden>
      <form class="group/questionnaire" aria-label="fixture"><button class="group/questionnaire-choice">A</button></form>
    </div>
    <div id="shade" class="fixed inset-0 z-50 min-h-dvh ease-drawer" aria-hidden="true" hidden></div>
    <div id="viewer" role="dialog" class="!inset-0 !size-full !max-h-none !max-w-none !transform-none !scale-100" hidden>
      <div class="!size-full cursor-grab active:cursor-grabbing"><img alt="fixture" class="block max-w-none select-none" src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=="></div>
    </div>''')
    info = browser.new_browser_cdp_session().send('SystemInfo.getProcessInfo')
    pid = next(proc['id'] for proc in info['processInfo'] if proc['type']=='browser')
    failures = []
    with Popen([binary,str(pid)],text=True,stdin=PIPE,stdout=PIPE) as helper:
        def sample(mode):
            assert helper.stdin and helper.stdout
            print(mode,file=helper.stdin,flush=True)
            line = helper.stdout.readline().strip()
            print(line, flush=True)
            assert line, helper.poll()
            return line.split()[0]
        for _ in range(10):
            page.wait_for_timeout(100)
            if sample('baseline') == 'original': break
        else: raise AssertionError('测试窗口未定位到输入框')
        for mode in ['ask','chat','viewer','chat','rebuild','chat','ask','viewer','chat','small','chat','short','chat']:
            page.evaluate('''mode => {
                ask.hidden = !['ask','short'].includes(mode);
                ask.style.height = mode==='short' ? '26px' : '';
                ask.style.bottom = mode==='short' ? '158px' : '';
                viewer.hidden = !['viewer','small'].includes(mode);
                viewer.classList.toggle('small',mode==='small');
                shade.hidden = mode!=='small';
                document.querySelector('[role=textbox]').className = mode === 'rebuild' ? 'rebuilding' : 'ProseMirror';
            }''',mode)
            page.wait_for_timeout(120)
            expected = 'hidden' if mode in ('ask','viewer','small','short') else 'original'
            # Chromium may return the previous hit for one poll while the AX tree updates.
            # Require a stable result by poll two (well before the 650ms grace expires).
            sample(mode)
            for _ in range(2):
                page.wait_for_timeout(100)
                if sample(mode)!=expected: failures.append(mode)
        assert helper.stdin
        helper.stdin.close()
    browser.close()
    assert not failures, failures
    print('通过：保留原编辑器的追问/大图、连续切换、短时重建、原偏移恢复')
