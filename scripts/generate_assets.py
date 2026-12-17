"""Generate complete seasonal terrains, shiny palette swaps, and the rare star into web/."""
from colorsys import rgb_to_hsv, hsv_to_rgb
from math import cos, sin
from pathlib import Path
from random import Random
from PIL import Image, ImageDraw

HERE = Path(__file__).resolve().parent
ASSETS = HERE.parent / 'web'
W, H = 480, 312


def rgba(hex_color, alpha=255):
    hex_color = hex_color.lstrip('#')
    return (int(hex_color[0:2], 16), int(hex_color[2:4], 16), int(hex_color[4:6], 16), alpha)


def box(d, x, y, w, h, color, alpha=255):
    if w > 0 and h > 0:
        d.rectangle((x, y, x + w - 1, y + h - 1), fill=rgba(color, alpha))


def blob(d, x, y, w, h, color, alpha=255):
    if w > 0 and h > 0:
        d.ellipse((x - w, y - h, x + w, y + h), fill=rgba(color, alpha))


def line(d, points, color, width=1, alpha=255):
    d.line(points, fill=rgba(color, alpha), width=width)


def snow_clump(d, x, y, w):
    box(d, x, y, w, 2, 'f6fcff')
    box(d, x + 1, y + 2, max(1, w - 2), 1, 'c7e0ec')
    box(d, x + w // 4, y - 1, max(1, w // 2), 1, 'ffffff')


# Preserve the walkable silhouettes and the transparent sky from the regular
# terrain; each exported scene replaces the terrain rather than decorating it.
PALETTES = [
    # Daytime, Christmas, Spring Festival, Halloween
    ('a8ce64 b3d966 9fc45a c3dc70 92bd55 8ab959 7ea950 7ca34d',
     'dceaf6 ecf5fd c9e1f1 f3f9ff b2d2e5 a3c3dd a0bed5 89acc7',
     'b9cf76 c9db87 acc371 d9e39b a2bb6b a0ba70 8fac61 8ca266',
     '748070 808c71 6b7966 929c7f 63715e 646f64 596456 4e6153'),
    ('275c4c 387d49 62a449 90bf49 c1d655 387644 649e46 94bf49 417743 78a943 b4cb50',
     '345570 47788c 6798aa abcfdf e3f2fa 4a7a8a 78a6b8 c6e0ed 58869a 94bbc9 d2e7ee',
     '853e64 b15579 d87594 ee9db0 ffd0d6 5b7e58 7ba364 a4c774 865775 cb7791 fdb0bc',
     '473857 70405a a65657 cc6f50 e69a59 4c3b54 7e4b58 bc7256 634057 996055 d08f5d'),
    ('93b9ce 6ca1ac 639a8b 518a85 609c89 3e796a 569163 568e8f 8bb696 7eae67 91b665 a9ca79 c8d982',
     'a6c4df 8aaccd 769bb6 6a8ca7 88aec0 547991 6995ad 648aa5 a9cbd5 a4bdd1 b9d2e1 d4e7f1 e3f2f8',
     'c5adbb 9e8fa6 86978c 6f8980 899982 647c69 7f9670 7a8990 aab397 b4bb77 bac482 d4cc91 f0dfa3',
     '8379a4 695a8c 56547a 4c4a71 67557b 3e405e 535371 595078 70648b 69617b 7d6b83 9a8393 b2949a'),
    ('d4b26b f2d788 deb96c f8e69b',
     'a1b5cc c7d3da b2c0cf e4e3dd',
     'd8a775 f1cf97 e7b781 fce3ac',
     '92726b b79878 ab846c d3aa81'),
    ('326f78 42a3a2 65c7bc 8eddbf 4fb7b2 c8edc2 397f82 55aaa0 77c9ad 94d9b7 67bdb1 acdec0',
     '41658f 699db9 96c8de c5e9f4 7ab5d3 e8f6fc 547da2 7daec8 a6d4e7 c4e6f2 92c4dc d5ecf6',
     '466b78 4b9b99 70c3ae 9ddac3 58b2a6 d4ecd1 4c7b84 58afa5 84c9b2 a3daca 6fbdaf bbe5cd',
     '30344f 434e77 54698c 8493aa 4c5c83 bcb5ba 384760 4b607b 5e7891 7e91a8 516986 9c9ebb'),
    ('fff27d ef9e37 ffe661 95ba42 c5da51 f68039',
     'edf3df a9b0a5 d2ddcf 819fa0 bfd4d0 d19b69',
     'ffdd8b dd9650 f1bf68 a7bb56 c8d16a ef874c',
     'e9ad63 ba683c d48045 737f55 909860 c5653e'),
]


def save_scene(ornaments, season, palette_index):
    with Image.open(ASSETS / 'valley.png') as image:
        terrain = image.convert('RGBA')
    if terrain.size != (W, H):
        raise ValueError(f'Expected a {W} × {H} valley.png, got {terrain.size}')
    palette: dict[tuple[int, ...], tuple[int, ...]] = {
        rgba(src): rgba(dst) for group in PALETTES
        for src, dst in zip(group[0].split(), group[palette_index].split(), strict=True)
    }
    pixels = terrain.load()
    assert pixels is not None
    for y in range(H):
        for x in range(W):
            pixel = pixels[x, y]
            if pixel in palette:
                pixels[x, y] = palette[pixel]
    Image.alpha_composite(terrain, ornaments).save(ASSETS / f'holiday-{season}.png', optimize=True)


def christmas_scene():
    im = Image.new('RGBA', (W, H))
    d = ImageDraw.Draw(im)
    # Snow cap on roof ridge and slopes
    for x in range(56, 127, 4):
        w = 4 if 65 < x < 118 else 3
        snow_clump(d, x, 66 + (1 if (x // 4) % 3 == 0 else 0), w)
    for i in range(28):
        t = i / 27
        x = round(60 + (34 - 60) * t)
        y = round(70 + (100 - 70) * t)
        box(d, x - 1, y, 4, 3, 'f4fbff')
        box(d, x - 1, y + 3, 3, 1, 'bfdbe7')
    for i in range(28):
        t = i / 27
        x = round(123 + (150 - 123) * t)
        y = round(70 + (100 - 70) * t)
        box(d, x - 2, y, 4, 3, 'f4fbff')
        box(d, x - 1, y + 3, 3, 1, 'bfdbe7')
    for x in range(36, 150, 5):
        snow_clump(d, x, 100, 5 if x % 10 else 6)
    # Chimney snow
    snow_clump(d, 105, 49, 18)
    box(d, 107, 52, 16, 2, 'e6f6fd')
    # Snow caps on main trees and bushes
    for x, y, w in [(205, 54, 17), (229, 51, 15), (186, 67, 12), (249, 64, 16), (218, 76, 18),
                    (27, 94, 12), (45, 99, 10), (145, 112, 8), (178, 105, 7),
                    (451, 99, 13), (469, 107, 11), (205, 154, 8), (262, 188, 9)]:
        snow_clump(d, x, y, w)
    # Snow drifts on open grass
    for x, y, w in [(22, 226, 15), (55, 240, 12), (285, 239, 13), (326, 188, 11),
                    (443, 232, 14), (118, 236, 12), (197, 241, 10), (268, 120, 8)]:
        blob(d, x, y, w, 2, 'effaff', 220)
        box(d, x - w + 2, y + 2, w * 2 - 4, 1, 'c5dfe9', 220)
    # Wreath on the door
    cx, cy = 77, 128
    for x in range(cx - 6, cx + 7):
        for y in range(cy - 6, cy + 7):
            dist = ((x - cx) ** 2 + (y - cy) ** 2) ** .5
            if 3.1 <= dist <= 5.7:
                c = '2f7a45' if (x + y) % 3 else '4fa35a'
                box(d, x, y, 1, 1, c)
    for x, y in [(71, 124), (81, 124), (70, 130), (83, 130), (75, 133), (79, 133), (76, 122), (78, 122)]:
        box(d, x, y, 1, 1, 'e8473b')
    box(d, 76, 131, 3, 3, 'd93b34')
    box(d, 77, 130, 1, 5, 'ffd76a')
    box(d, 74, 133, 2, 2, 'b72f2e')
    box(d, 79, 133, 2, 2, 'b72f2e')
    # Warm string lights under the eave
    for x in range(36, 149):
        y = 103 + round(1.8 * abs(((x - 92) / 56) ** 2))
        box(d, x, y, 1, 1, '47633e')
    colors = ['ff6b5e', 'ffd768', '7fd6ff', '8ce99a', 'ffb86b']
    for i, x in enumerate(range(42, 148, 9)):
        y = 104 + round(1.8 * abs(((x - 92) / 56) ** 2))
        c = colors[i % len(colors)]
        box(d, x - 1, y + 1, 3, 3, c)
        box(d, x, y + 2, 1, 1, 'fffbe6')
        box(d, x, y, 1, 1, '5e5445')
    # Gifts by the porch
    def gift(x, y, w, h, c, ribbon):
        box(d, x, y, w, h, c)
        box(d, x, y, w, 1, 'fff0c9' if c != 'f7c948' else 'fff7d6')
        box(d, x, y, 1, h, '6c4536')
        box(d, x + w - 1, y, 1, h, '6c4536')
        box(d, x, y + h - 1, w, 1, '6c4536')
        box(d, x + w // 2, y, 2, h, ribbon)
        box(d, x, y + h // 2 - 1, w, 2, ribbon)
        box(d, x + w // 2 - 2, y - 2, 2, 2, ribbon)
        box(d, x + w // 2 + 1, y - 2, 2, 2, ribbon)
    gift(137, 143, 9, 8, 'd94c45', 'ffe6a3')
    gift(146, 146, 8, 7, '4a8f6a', 'ffe6a3')
    gift(129, 147, 7, 6, 'e8b84b', 'c94d3d')
    # Snowman by the pond-side lawn
    sx, sy = 294, 178
    blob(d, sx, sy + 1, 8, 2, '8aa6a0', 110)
    blob(d, sx, sy - 3, 7, 6, 'f7fcff')
    box(d, sx - 6, sy - 3, 13, 6, 'f7fcff')
    box(d, sx - 5, sy + 2, 11, 1, 'c9e2ec')
    blob(d, sx, sy - 11, 5, 5, 'f7fcff')
    box(d, sx - 4, sy - 11, 9, 5, 'f7fcff')
    box(d, sx - 4, sy - 6, 9, 1, 'c9e2ec')
    blob(d, sx, sy - 17, 4, 4, 'f7fcff')
    box(d, sx - 3, sy - 17, 7, 4, 'f7fcff')
    box(d, sx - 1, sy - 16, 1, 1, '2f374d')
    box(d, sx + 1, sy - 16, 1, 1, '2f374d')
    box(d, sx, sy - 15, 3, 1, 'ee8a3c')
    for bx, by in [(sx - 3, sy - 12), (sx + 2, sy - 12), (sx - 2, sy - 8), (sx + 1, sy - 7), (sx, sy - 3)]:
        box(d, bx, by, 1, 1, '2f374d')
    box(d, sx - 5, sy - 21, 11, 2, '39435c')
    box(d, sx - 3, sy - 26, 7, 5, '39435c')
    box(d, sx - 4, sy - 11, 2, 2, 'e0473f')
    box(d, sx + 3, sy - 11, 2, 2, 'e0473f')
    line(d, [(sx, sy - 10), (sx - 5, sy - 13)], '6b4b32', 1)
    line(d, [(sx, sy - 10), (sx + 5, sy - 13)], '6b4b32', 1)
    # A decorated fir is the center of the winter scene, off the walking lane.
    tx, ty = 265, 118
    box(d, tx - 2, ty - 8, 5, 8, '785550')
    for offset, half in [(19,20),(9,16),(0,11)]:
        y = ty - 44 + offset
        d.polygon([(tx,y),(tx-half,y+20),(tx+half,y+20),(tx+half-5,y+23),(tx-half+5,y+23)],
                  fill=rgba('31646a'))
        d.polygon([(tx,y),(tx-half+2,y+19),(tx-3,y+17),(tx+half-6,y+19)],fill=rgba('538d85'))
        line(d, [(tx-half+5,y+15),(tx-3,y+17),(tx+half-4,y+14)], 'b3dddf', 2)
    for x, y, c in [(265,83,'ffda65'),(260,90,'f98580'),(269,95,'ffc967'),(256,99,'8cd8f1'),
                    (274,104,'f98580'),(263,107,'ffe182'),(251,111,'a7e6b1'),(269,113,'92dcff'),(279,115,'ff9b8b')]:
        box(d,x-1,y,3,3,c)
        box(d,x,y,1,1,'fff7db')
    box(d, tx-1, ty-50, 3, 9, 'ffd26d')
    box(d, tx-4, ty-47, 9, 3, 'ffd26d')
    box(d, tx-1, ty-47, 3, 3, 'fffbe2')
    gift(248, 114, 8, 7, 'd94c45', 'ffe6a3')
    gift(278, 116, 9, 7, '4a8f6a', 'ffe6a3')
    for x,y,w in [(5,140,24),(101,150,18),(335,181,14),(391,173,16),(413,247,12),(294,252,14),(448,129,19)]:
        snow_clump(d,x,y,w)
    save_scene(im, 'christmas', 1)


def spring_scene():
    im = Image.new('RGBA', (W, H))
    d = ImageDraw.Draw(im)
    r = Random(20260128)
    def lantern(x, y):
        blob(d, x, y + 8, 9, 10, 'ffd77d', 42)
        box(d, x, y - 2, 1, 4, '6b4a32')
        box(d, x - 3, y + 2, 7, 2, 'f0c75e')
        box(d, x - 4, y + 4, 9, 8, 'c83a32')
        box(d, x - 3, y + 5, 7, 6, 'e74b3e')
        box(d, x - 2, y + 5, 2, 6, 'f47a5e')
        box(d, x + 2, y + 5, 2, 5, 'b5302c')
        box(d, x - 2, y + 8, 5, 1, 'f6c85f')
        box(d, x - 1, y + 12, 3, 2, 'f0c75e')
        box(d, x, y + 14, 1, 3, 'f5d06b')
    for x, y in [(42,102),(101,106),(143,102),(121,108)]:
        lantern(x,y)
    for x in range(190,252):
        box(d,x,55+round(7*sin((x-190)/61*3.14159)),1,1,'76505d')
    for x,y in [(192,57),(206,61),(221,63),(236,61),(250,56)]:
        lantern(x,y)
    # Spring couplets either side of the door and a fu diamond
    for x in (62, 88):
        box(d, x, 111, 4, 28, 'bd342f')
        box(d, x, 111, 1, 28, 'e8604e')
        box(d, x + 2, 112, 1, 26, '8f2827')
        for y in range(114, 137, 5):
            box(d, x + 1, y, 2, 2, 'f5cd6a')
            box(d, x + 2, y + 2, 1, 1, 'f5cd6a')
    # Horizontal banner over the lintel
    box(d, 68, 105, 17, 4, 'bd342f')
    box(d, 69, 106, 15, 2, 'e8604e')
    for x in range(71, 83, 4):
        box(d, x, 106, 2, 2, 'f5cd6a')
    # Fu diamond on the door
    cx, cy = 77, 130
    for dy, half in [(-4, 1), (-3, 2), (-2, 3), (-1, 3), (0, 3), (1, 3), (2, 2), (3, 1)]:
        box(d, cx - half, cy + dy, half * 2 + 1, 1, 'c9372f')
        box(d, cx - half, cy + dy, 1, 1, 'e8664c')
    box(d, cx - 1, cy - 3, 2, 2, 'f7d273')
    box(d, cx - 2, cy - 1, 5, 2, 'f7d273')
    box(d, cx, cy + 1, 1, 2, 'f7d273')
    box(d, cx - 2, cy + 1, 1, 1, 'f7d273')
    box(d, cx + 2, cy + 1, 1, 1, 'f7d273')
    # Paper-cuts in the windows
    for wx, wy in [(55, 118), (120, 119)]:
        box(d, wx - 2, wy, 5, 5, 'c9372f')
        box(d, wx - 1, wy + 1, 3, 3, 'f7d273')
        box(d, wx, wy + 2, 1, 1, 'c9372f')
    # Plum blossoms scattered over the main tree canopies
    blossoms = ['ffd7e2', 'ff9db8', 'f26b8a', 'fff2f6', 'e84d6d']
    for cx, cy, radius, count in [(222, 82, 48, 42), (38, 102, 24, 18), (460, 104, 28, 22), (148, 112, 12, 7)]:
        for _ in range(count):
            angle = r.random() * 6.283
            dist = radius * (r.random() ** .5)
            x = round(cx + dist * 1.25 * cos(angle))
            y = round(cy + dist * sin(angle) * .72)
            c = r.choice(blossoms)
            box(d, x, y, 1, 2, c)
            if r.random() < .4:
                box(d, x + 1, y + 1, 1, 1, 'b8435c')
            if r.random() < .3:
                box(d, x - 1, y, 1, 1, c)
    # A few firecracker strings beside the mailbox
    line(d, [(166, 131), (169, 131), (169, 140)], '6b4a32', 1)
    for y in range(132, 144, 3):
        box(d, 168, y, 2, 2, 'd94036')
        box(d, 169, y, 1, 1, 'ffd273')
    # Blossom petals resting on the path edges
    for x, y in [(110, 174), (150, 184), (201, 207), (268, 210), (320, 164), (390, 166), (45, 209)]:
        box(d, x, y, 2, 1, 'ffd7e2')
        box(d, x + 1, y + 1, 1, 1, 'f26b8a')
    # Flower lamps on the pond, with a gold reflection on the water.
    for x, y in [(376,201),(404,220),(382,229),(443,214),(423,277),(467,258)]:
        box(d,x-4,y+3,8,1,'ffe994',150)
        box(d,x-2,y+5,5,1,'ffcf8c',115)
        blob(d,x,y,5,2,'e3494c')
        box(d,x-3,y-2,7,2,'ff8b8b')
        box(d,x-1,y-4,3,4,'ffdf75')
        box(d,x,y-4,1,2,'ffffd4')
    save_scene(im, 'spring', 2)


def halloween_scene():
    im = Image.new('RGBA', (W, H))
    d = ImageDraw.Draw(im)
    for dx, dy in [(12,30),(25,25),(35,13)]:
        line(d, [(479,0),(479-dx,dy)], 'd9d4e8', 1, 145)
    for r in (12, 24, 36):
        d.arc((479-r,-r,479+r,r),90,180,fill=rgba('d9d4e8',145),width=1)
    # Bats
    def bat(x, y, s=1):
        color = '2a1d3a'
        box(d, x - 2 * s, y, 4 * s, 2 * s, color)
        box(d, x - 4 * s, y - 1 * s, 2 * s, 2 * s, color)
        box(d, x + 2 * s, y - 1 * s, 2 * s, 2 * s, color)
        box(d, x - 5 * s, y - 2 * s, 1 * s, 2 * s, color)
        box(d, x + 4 * s, y - 2 * s, 1 * s, 2 * s, color)
        box(d, x - 1 * s, y - 1 * s, 1 * s, 1 * s, 'ffb347')
        box(d, x + 1 * s, y - 1 * s, 1 * s, 1 * s, 'ffb347')
    for x, y, s in [(236, 44, 1), (274, 34, 1), (316, 52, 1), (183, 56, 1), (402, 43, 1), (434, 62, 1)]:
        bat(x, y, s)
    # Witch hat on the scarecrow
    hx, hy = 375, 97
    for i in range(10):
        w = max(2, i // 2 + 1)
        box(d, hx - w, hy - 10 + i, w * 2 + 1, 1, '2c2038')
    box(d, hx - 10, hy, 21, 2, '241a30')
    box(d, hx - 6, hy - 2, 13, 2, 'e08a3c')
    box(d, hx - 1, hy - 10, 2, 2, 'e08a3c')
    # Jack-o-lanterns
    def pumpkin(x, y, w, h, face=True, glow=True):
        if glow:
            blob(d, x, y + h // 2, w + 3, h + 2, 'ffb347', 32)
        blob(d, x, y + h // 2, w // 2, h // 2, 'ad4b35')
        blob(d, x - 1, y + h // 2 - 1, w // 2 - 1, h // 2 - 1, 'f28d3a')
        box(d, x - 1, y - 1, 2, 2, '4f6b3a')
        box(d, x - w // 4, y + 1, 1, h - 2, 'c76525')
        box(d, x + w // 4, y + 1, 1, h - 2, 'c76525')
        if face:
            box(d, x - w // 4 - 1, y + h // 3, 2, 2, '4a2a16')
            box(d, x + w // 4 - 1, y + h // 3, 2, 2, '4a2a16')
            box(d, x - 2, y + h // 2 + 1, 5, 2, '4a2a16')
            box(d, x - 1, y + h // 2, 3, 1, '4a2a16')
            box(d, x - w // 4 - 1, y + h // 3, 1, 1, 'ffd86b')
            box(d, x + w // 4 - 1, y + h // 3, 1, 1, 'ffd86b')
    pumpkin(52, 142, 12, 10)
    pumpkin(148, 143, 11, 9)
    pumpkin(320, 235, 13, 10)
    pumpkin(458, 160, 11, 9, face=False, glow=False)
    # Little candy and cobweb tufts on the lawn
    for x, y, c in [(74, 156, 'ff9f43'), (86, 160, 'c06bff'), (164, 166, '7bd88f'), (337, 226, 'ffb3c7')]:
        box(d, x, y, 3, 2, c)
        box(d, x + 1, y, 1, 1, 'fff7e0')
    # Lantern posts mark the path from the gate; the round pumpkin patch frames the pond.
    for x,y in [(138,212),(177,238),(155,279),(207,299),(282,190),(334,154),(449,152)]:
        box(d,x,y-9,2,10,'624541')
        pumpkin(x,y-16,9,7)
    for x,y,w,h in [(318,244,14,11),(333,243,11,9),(345,247,17,13),
                    (358,244,12,10),(30,144,14,11),(78,269,10,8)]:
        pumpkin(x,y,w,h)
    for x,y,w,h in [(67,85,16,9),(116,110,9,17)]:
        box(d,x,y,w,h,'e89a65',32)
    save_scene(im, 'halloween', 3)


def shiny_variant(src: Path, dst: Path, hue_shift: float, sat_mult: float = 1.25, val_mult: float = 1.05):
    im = Image.open(src).convert('RGBA')
    px = im.load()
    assert px is not None
    for y in range(im.height):
        for x in range(im.width):
            sample = px[x, y]
            if not isinstance(sample, tuple):
                raise ValueError('Expected an RGBA pixel')
            r, g, b, a = sample
            if a == 0:
                continue
            h, s, v = rgb_to_hsv(r / 255, g / 255, b / 255)
            if v < 0.38:
                # Keep outlines and pupils dark, but tint them toward the new palette.
                px[x, y] = (44, 38, 74, a)
            else:
                h = (h + hue_shift) % 1.0
                s = min(1.0, s * sat_mult)
                v = min(1.0, v * val_mult)
                nr, ng, nb = hsv_to_rgb(h, s, v)
                px[x, y] = (round(nr * 255), round(ng * 255), round(nb * 255), a)
    im.save(dst, optimize=True)


SHINY_SPECS = {
    'orange-octopus.png': ('shiny-orange-octopus.png', 0.58, 1.35, 1.08),
    'bean.png': ('shiny-bean.png', 0.40, 1.38, 1.05),
    'sprout.png': ('shiny-sprout.png', 0.46, 1.30, 1.05),
    'frog.png': ('shiny-frog.png', 0.58, 1.30, 1.05),
    'penguin.png': ('shiny-penguin.png', 0.60, 1.40, 1.05),
    'ghost.png': ('shiny-ghost.png', 0.42, 1.35, 1.02),
    'santa.png': ('shiny-santa.png', 0.50, 1.30, 1.05),
    'star.png': ('shiny-star.png', 0.45, 1.35, 1.05),
}


def rare_star():
    rows = [
        '.......kk.......',
        '......kyyk......',
        '.....kywwyk.....',
        '....kywyywyk....',
        '.....kywwyk.....',
        '...kkkkkkkkkk...',
        '..kllllllllllk..',
        '..kllkllllkllk..',
        '..kllkllllkllk..',
        '..klllyyyylllk..',
        '..kllllllllllk..',
        '.kklllyyyylllkk.',
        'kplkllllllllkplk',
        '.kk.kk....kk.kk.',
        '....kk....kk....',
        '................',
    ]
    palette = {'k': '2e2b52', 'l': 'a8b9ff', 'y': 'ffd75e', 'w': 'fff8d6', 'p': 'ff9fc4'}
    im = Image.new('RGBA', (16, 16))
    d = ImageDraw.Draw(im)
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != '.':
                box(d, x, y, 1, 1, palette[ch])
    im.save(ASSETS / 'star.png', optimize=True)


if __name__ == '__main__':
    christmas_scene()
    spring_scene()
    halloween_scene()
    rare_star()
    for src, (dst, shift, sat, val) in SHINY_SPECS.items():
        shiny_variant(ASSETS / src, ASSETS / dst, shift, sat, val)
    print('assets generated in', ASSETS)
