"""Check a built VSIX without executing the Windows programs on the build host."""
import json
import struct
import sys
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile


def check_pe(data, machine):
    assert data[:2] == b'MZ'
    pe, = struct.unpack_from('<I', data, 60)
    assert data[pe:pe + 4] == b'PE\0\0'
    arch, count = struct.unpack_from('<HH', data, pe + 4)
    assert arch == machine
    opt = pe + 24
    assert struct.unpack_from('<H', data, opt)[0] == 0x20b
    assert struct.unpack_from('<H', data, opt + 68)[0] == 2  # GUI
    sections = opt + struct.unpack_from('<H', data, pe + 20)[0]

    def offset(rva):
        for n in range(count):
            base, size, raw = struct.unpack_from('<III', data, sections + n * 40 + 12)
            if base <= rva < base + size:
                return raw + rva - base
        raise AssertionError('bad import address')

    pos = offset(struct.unpack_from('<I', data, opt + 120)[0])
    imports = set()
    while name := struct.unpack_from('<I', data, pos + 12)[0]:
        start = offset(name)
        imports.add(data[start:data.index(b'\0', start)].decode('ascii').lower())
        pos += 20
    required = {'kernel32.dll', 'user32.dll', 'gdi32.dll', 'ole32.dll', 'oleaut32.dll'}
    allowed = required | {'msvcrt.dll', 'ucrtbase.dll', 'advapi32.dll'}
    assert required <= imports, imports
    assert all(n.startswith('api-ms-win-crt-') or n in allowed for n in imports), imports
    print(hex(machine), sorted(imports))


with ZipFile(Path(sys.argv[1])) as z:
    assert z.testzip() is None
    root = ET.fromstring(z.read('extension.vsixmanifest'))
    node = root.find('.//{*}Identity')
    assert node is not None
    identity = node.attrib
    assert 'TargetPlatform' not in identity, '单平台包，无法两端通用'
    meta = json.loads(z.read('extension/package.json'))
    assert meta['name'] == identity['Id'] == 'pixel-perch'
    assert meta['publisher'] == identity['Publisher'] == 'skz4ra'
    assert meta['version'] == identity['Version']
    assert 'private' not in meta and meta['license'] == 'MIT', '公开市场需要许可证且不能标记 private'
    assert root.findtext('.//{*}GalleryFlags') == 'Public'
    assert root.findtext('.//{*}License') == 'extension/LICENSE.txt'
    assert z.read('extension/LICENSE.txt').startswith(b'MIT License')
    for name in z.namelist():
        if not name.startswith('extension/bin/'):
            text = z.read(name).decode('utf-8', 'ignore').lower()
            assert not any(word in text for word in ('泡泡', 'popo', 'icode')), name
    mac = z.read('extension/bin/OctoAnchor')
    assert struct.unpack_from('>II', mac) == (0xcafebabe, 2)
    assert {struct.unpack_from('>I', mac, i)[0] for i in (8, 28)} == {0x01000007, 0x0100000c}
    for cpu, machine in [('x64', 0x8664), ('arm64', 0xaa64)]:
        check_pe(z.read('extension/bin/OctoAnchor-' + cpu + '.exe'), machine)
    print('通过：通用 VSIX、身份版本、Mac 双架构、Windows 双架构 GUI 及系统依赖')
