"""Exercise the release CLI against a temporary copy of the web sources."""
from hashlib import sha256
from pathlib import Path
import re
from shutil import copy2, copytree
from subprocess import run
from sys import executable
from tempfile import TemporaryDirectory
from unittest import TestCase, main

ROOT = Path(__file__).resolve().parents[1]


class BundleTest(TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.web = copytree(ROOT/'web', self.root/'web')
        (self.root/'scripts').mkdir()
        self.script = self.root/'scripts'/'preview.py'
        copy2(ROOT/'scripts'/'preview.py', self.script)

    def build(self, *args):
        return run([executable, '-I', '-B', self.script, *args], cwd=self.root, capture_output=True, text=True)

    def test_offline_html_has_no_long_lines(self):
        result = self.build()
        self.assertEqual(result.returncode, 0, result.stderr)
        lines = (self.root/'pet-valley-preview.html').read_text().splitlines()
        self.assertLess(max(map(len, lines)), 10000)

    def test_phaser_and_mit_notice_travel_with_both_formats(self):
        site, html = self.root/'public', self.root/'offline.html'
        for args in [('--site', site), (html,)]:
            result = self.build(*args)
            self.assertEqual(result.returncode, 0, result.stderr)
        self.assertTrue((site/'phaser.js').is_file(), '静态站缺少本地 Phaser')
        self.assertTrue((site/'engine.js').is_file(), '静态站缺少角色渲染器')
        library = (site/'phaser.js').read_text()
        self.assertLess(max(map(len, library.splitlines())), 10000)
        self.assertIn('Richard Davey, Phaser Studio Inc.', library)
        self.assertIn('Permission is hereby granted', library)
        offline = html.read_text()
        self.assertTrue(library in offline, '离线文件缺少完整引擎及授权声明')
        self.assertIn('function startPetEngine', offline)

    def test_site_keeps_assets_separate_and_excludes_unrelated_files(self):
        (self.web/'private.js').write_text('not for release')
        (self.web/'draft.png').write_bytes(b'draft')
        site = self.root/'public'
        result = self.build('--site', site)
        self.assertEqual(result.returncode, 0, result.stderr)
        page = (site/'index.html').read_text()
        stamps = dict(re.findall(r'(?:href|src)="([a-z]+\.(?:css|js))\?v=([0-9a-f]{10})"', page))
        self.assertIn('valley.js', stamps)
        for name, stamp in stamps.items():
            self.assertEqual(stamp, sha256((site/name).read_bytes()).hexdigest()[:10], name)
        self.assertEqual(re.sub(r'\?v=[0-9a-f]{10}', '', page).replace('\r\n','\n'),
                         (self.web/'index.html').read_text().replace('\r\n','\n'))
        for name in ['style.css','valley.js','engine.js','phaser.js','coast.png','valley.png','collect.js','themes.js','events.js','personality.js','mail.js',
                     'holiday-christmas.png','holiday-halloween.png','holiday-spring.png']:
            self.assertEqual((site/name).read_bytes().replace(b'\r\n',b'\n'),
                             (self.web/name).read_bytes().replace(b'\r\n',b'\n'))
        self.assertFalse((site/'private.js').exists())
        self.assertFalse((site/'draft.png').exists())
        self.assertFalse(list(site.glob('*.vsix')))

    def test_exact_limit_rejected_before_writing_any_output(self):
        index = self.web/'index.html'
        index.write_text('好'*9999 + '\n' + '好'*10000 + '\n' + index.read_text())
        line = 2
        for args, name in [((), 'preview.html'), (('--site',), 'index.html')]:
            with self.subTest(name=name):
                target = self.root/('site' if args else name)
                result = self.build(*args, target)
                self.assertNotEqual(result.returncode, 0)
                self.assertFalse(target.exists())
                self.assertIn(f'{name}:{line}', result.stderr)
                self.assertIn('10000', result.stderr)

    def test_site_checks_script_lines_too(self):
        with (self.web/'home.js').open('a') as handle:
            handle.write('\n' + 'x'*10001)
        site = self.root/'public'
        result = self.build('--site', site)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn('home.js:', result.stderr)
        self.assertIn('10001', result.stderr)
        self.assertFalse(site.exists())


if __name__ == '__main__':
    main()
