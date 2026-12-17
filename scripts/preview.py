"""Build a standalone offline HTML or a static site with separate assets."""
from argparse import ArgumentParser
from base64 import b64encode
from hashlib import sha256
from pathlib import Path
import re

root = Path(__file__).resolve().parent.parent
site = root/'web'
styles = re.compile(r'<link rel="stylesheet" href="([a-z]+\.css)">')
scripts = re.compile(r'  <script defer src="([a-z]+\.js)"></script>\n')


def chunks(raw):
    encoded = b64encode(raw).decode('ascii')
    return [encoded[i:i+512] for i in range(0, len(encoded), 512)]


def check_lines(name, text):
    longest = 0
    for number, line in enumerate(text.split('\n'), 1):
        if len(line) >= 10000:
            raise SystemExit(f'{name}:{number}: 单行 {len(line)} 字符，必须少于 10000 字符')
        longest = max(longest, len(line))
    return longest


def standalone(html, files, assets):
    html = styles.sub(lambda m: '<style>\n'+files[m[1]]+'</style>', html)
    inline = ''.join('<script>\n'+files[s]+'</script>\n' for s in scripts.findall(html))
    html = scripts.sub('', html).replace('</body>', inline+'</body>')
    # HTML URL parsing strips line feeds; CSS strings need escaped newlines.
    for name, raw in assets.items():
        parts = chunks(raw)
        src = 'data:image/png;base64,' + '\n'.join(parts)
        css = 'data:image/png;base64,' + '\\\n'.join(parts)
        html = html.replace(f'url({name})', f'url("{css}")').replace(f'"{name}"', f'"{src}"')
    return html


def build(target, separate):
    html = (site/'index.html').read_text()
    files = {name:(site/name).read_text() for name in styles.findall(html)+scripts.findall(html)}
    assets = {name:(site/name).read_bytes() for name in ('orange-octopus.png','valley.png','coast.png',
              'holiday-christmas.png','holiday-spring.png','holiday-halloween.png')}
    starters = ('orange-octopus.png','bean.png','sprout.png','frog.png','penguin.png','ghost.png','santa.png')
    for name in (*starters, *('shiny-'+file for file in starters), 'star.png', 'pig.png'):
        data = 'data:image/png;base64,' + b64encode((site/name).read_bytes()).decode('ascii')
        if data not in html:
            raise SystemExit(f'请同步更新页面内嵌的 {name}')
    if separate:
        # A redeploy must not pair the new page with cached scripts from the last one.
        def stamp(match):
            name = match[1]
            return match[0].replace(f'"{name}"', f'"{name}?v={sha256(files[name].encode()).hexdigest()[:10]}"')
        files['index.html'] = re.sub(r'(?:href|src)="([a-z]+\.(?:css|js))"', stamp, html)
    else:
        files = {target.name:standalone(html, files, assets)}
    longest = max(check_lines(name, text) for name,text in files.items())
    for name,text in files.items():
        if any(s in text for s in ('.vsix" download','cdn.bcebos.com/','/Users/','/home/')):
            raise SystemExit(f'{name}: 请移除旧附件或本机路径')
    if separate:
        target.mkdir()
        for name,text in files.items():
            (target/name).write_text(text, encoding='utf-8')
        for name,raw in assets.items():
            (target/name).write_bytes(raw)
    else:
        with target.open('x', encoding='utf-8') as handle:
            handle.write(files[target.name])
    print(target, '最长单行', longest, '字符')


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('--site', action='store_true', help='生成独立静态目录，供 HTTPS 部署')
    parser.add_argument('target', type=Path, nargs='?')
    args = parser.parse_args()
    if args.site and not args.target:
        parser.error('--site 需要指定新目录')
    build(args.target or root/'pet-valley-preview.html', args.site)
