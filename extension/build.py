"""Build a small, local-only UI extension without fetching npm packages."""
from io import BytesIO
import json
from pathlib import Path
import subprocess
import sys
from xml.sax.saxutils import escape
from zipfile import ZipFile, ZIP_DEFLATED

from PIL import Image

src = Path(__file__).resolve().parent
out = Path(sys.argv[1]).resolve()
out.mkdir(parents=True, exist_ok=False)
meta = json.loads((src / 'package.json').read_text())
binary = out / 'OctoAnchor'
preview = out / 'orange-octopus.png'
zig = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else 'zig'
subprocess.run(['node', '--check', src / 'extension.js'], check=True)
subprocess.run(['node', '--test', src / 'extension.test.js'], check=True)
subprocess.run(['clang', '-std=c11', '-Wall', '-Wextra', '-Werror', src / 'geometry_test.c',
                '-o', out / 'geometry-test'], check=True)
subprocess.run([out / 'geometry-test'], check=True)
mac = []
for cpu in ('arm64', 'x86_64'):
    part = out / f'OctoAnchor-{cpu}'
    # The x86_64 SDK has no compatibility pack archive. This helper uses no variadic generics.
    flags = ['-runtime-compatibility-version', 'none'] if cpu == 'x86_64' else []
    subprocess.run(['swiftc', '-swift-version', '5', '-O', *flags, '-target', f'{cpu}-apple-macosx13.0',
                    '-import-objc-header', src / 'spring.h',
                    *(src / f for f in ('Anchor.swift', 'Sprites.swift', 'Check.swift', 'main.swift')),
                    '-o', part], check=True)
    mac.append(part)
subprocess.run(['lipo', '-create', *mac, '-output', binary], check=True)
subprocess.run(['codesign', '--force', '--sign', '-', '--identifier', 'skz4ra.OctoAnchor', binary], check=True)
subprocess.run(['codesign', '--verify', '--all-architectures', binary], check=True)
subprocess.run([binary, '--check', preview], check=True)

icon = Image.new('RGBA', (192, 192))
with Image.open(preview) as sprite:
    icon.alpha_composite(sprite.convert('RGBA'), ((icon.width - sprite.width) // 2, (icon.height - sprite.height) // 2))
    # Use the same rendered source for Windows; no runtime image files or decoders.
    rgba = sprite.convert('RGBA')
    assert rgba.size == (119, 85)
    rows = []
    for y in range(8, 85, 17):
        colors = []
        for x in range(3, 119, 7):
            pixel = rgba.getpixel((x, y))
            assert isinstance(pixel, tuple) and len(pixel) == 4
            r, g, b, a = pixel
            assert a in (0, 255)
            colors.append(f'0x{a:02x}{r:02x}{g:02x}{b:02x}u' if a else '0')
        rows.append('{' + ','.join(colors) + '}')
    (out / 'sprite.h').write_text('static const DWORD sprite[5][17] = {\n' + ',\n'.join(rows) + '\n};\n')
windows = []
for cpu, target in [('x64', 'x86_64'), ('arm64', 'aarch64')]:
    exe = out / f'OctoAnchor-{cpu}.exe'
    subprocess.run([zig, 'cc', '-target', f'{target}-windows-gnu', '-std=c11', '-Os', '-s',
                    '-Wall', '-Wextra', '-Werror', '-Wl,--subsystem,windows', '-I', out,
                    src / 'windows.c', '-lole32', '-loleaut32', '-luser32', '-lgdi32', '-o', exe], check=True)
    windows.append(exe)
png = BytesIO()
icon.save(png, format='PNG')

manifest = f'''<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
 <Metadata>
  <Identity Language="zh-CN" Id="{meta['name']}" Version="{meta['version']}" Publisher="{meta['publisher']}"/>
  <DisplayName>{escape(meta['displayName'])}</DisplayName>
  <Description xml:space="preserve">{escape(meta['description'])}</Description>
  <Tags>{escape(','.join(meta['keywords']))}</Tags>
  <Categories>Other</Categories><GalleryFlags>Public</GalleryFlags>
  <Properties>
   <Property Id="Microsoft.VisualStudio.Code.Engine" Value="{meta['engines']['vscode']}"/>
   <Property Id="Microsoft.VisualStudio.Code.ExtensionKind" Value="ui"/>
   <Property Id="Microsoft.VisualStudio.Code.ExecutesCode" Value="true"/>
  </Properties>
  <License>extension/LICENSE.txt</License>
  <Icon>extension/icon.png</Icon>
 </Metadata>
 <Installation><InstallationTarget Id="Microsoft.VisualStudio.Code"/></Installation>
 <Dependencies/>
 <Assets>
  <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true"/>
  <Asset Type="Microsoft.VisualStudio.Services.Content.Details" Path="extension/README.md" Addressable="true"/>
  <Asset Type="Microsoft.VisualStudio.Services.Content.License" Path="extension/LICENSE.txt" Addressable="true"/>
  <Asset Type="Microsoft.VisualStudio.Services.Icons.Default" Path="extension/icon.png" Addressable="true"/>
 </Assets>
</PackageManifest>'''
content_types = '''<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
 <Default Extension="vsixmanifest" ContentType="text/xml"/>
 <Default Extension="json" ContentType="application/json"/>
 <Default Extension="js" ContentType="application/javascript"/>
 <Default Extension="png" ContentType="image/png"/>
 <Default Extension="md" ContentType="text/markdown"/>
 <Default Extension="txt" ContentType="text/plain"/>
 <Default Extension="exe" ContentType="application/octet-stream"/>
 <Override PartName="/extension/bin/OctoAnchor" ContentType="application/octet-stream"/>
</Types>'''
vsix = out / f"{meta['name']}-{meta['version']}.vsix"
with ZipFile(vsix, 'x', compression=ZIP_DEFLATED) as package:
    package.writestr('[Content_Types].xml', content_types)
    package.writestr('extension.vsixmanifest', manifest)
    package.writestr('extension/icon.png', png.getvalue())
    for filename in ('extension.js', 'README.md', 'LICENSE.txt', 'package.json'):
        package.write(src / filename, 'extension/' + filename)
    for helper in [binary, *windows]:
        package.write(helper, 'extension/bin/' + helper.name)
subprocess.run([sys.executable, '-I', '-B', src / 'check_package.py', vsix], check=True)
print(vsix)
