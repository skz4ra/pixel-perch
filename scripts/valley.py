from pathlib import Path
from random import Random
from sys import argv
from math import sin
from PIL import Image, ImageDraw

out = Path(argv[1]).resolve()
out.mkdir(parents=True, exist_ok=False)
r = Random(4128)
W, H, BASE_H = 480, 312, 252
im = Image.new('RGBA', (W,H))
d = ImageDraw.Draw(im)

def box(x,y,w,h,c):
    if w>0 and h>0:
        d.rectangle((x,y,x+w-1,y+h-1),fill='#'+c)

def blob(x,y,w,h,c):
    d.ellipse((x-w,y-h,x+w,y+h),fill='#'+c)

def poly(points,c):
    d.polygon(points,fill='#'+c)

def path(points,c,w=1):
    d.line(points,fill='#'+c,width=w,joint='curve')

def ridge(points,base,light,shade):
    for (x,y),(xx,yy) in zip(points,points[1:]):
        for i in range(x,xx,2):
            h = round(y+(yy-y)*(i-x)/(xx-x) + sin(i*.32)*.8 + sin(i*.11)*1.4)
            box(i,h,2,133-h,base)
            box(i,h,2,r.randrange(2,8),light if yy<y else shade)
            if r.random() < .28: box(i,h+r.randrange(8,15),2,2,shade)

def pine(x,y,h,a,b):
    box(x-1,y-7,2,7,a)
    for n in range(4):
        w = max(2,int(h*(.13+.032*n)))
        top = y-h+n*h//6
        poly([(x,top),(x-w,top+h//3),(x+w,top+h//3)],a)
        poly([(x,top),(x-w,top+h//3),(x-1,top+h//3-1)],b)

ridge([(0,57),(60,28),(96,52),(158,16),(208,52),(240,38),(280,62),(358,25),(390,46),(438,26),(480,54)],'93b9ce','b4d3d8','7fa9c4')
for x,y,s in [(60,28,1),(158,16,2),(358,25,2),(438,26,1)]:
    poly([(x-16*s,y+10*s),(x-4,y+1),(x+2,y),(x+14*s,y+10*s),(x+7*s,y+7*s),(x+5*s,y+9*s),(x-1,y+5*s),(x-5*s,y+10*s),(x-6*s,y+7*s)],'eaf2df')
    poly([(x+2,y+1),(x+14*s,y+10*s),(x+6*s,y+7*s),(x+5*s,y+9*s)],'c0dadd')
    path([(x-5*s,y+11*s),(x-10*s,y+18*s),(x-9*s,y+14*s)],'b9d6db',2)
ridge([(0,40),(43,55),(66,49),(120,76),(178,49),(214,68),(281,41),(316,66),(370,55),(410,35),(480,58)],'6ca1ac','91babb','6594a7')
ridge([(0,64),(51,45),(105,71),(142,61),(215,85),(256,64),(286,71),(333,54),(386,78),(454,54),(480,62)],'639a8b','8bb696','568e8f')
for x in range(-3,485,4):
    pine(x,91+round(6*sin(x/21)),r.randint(9,21),'518a85','609c89')
# Distant sunny terraces and windmill
for i,c in enumerate(['a9ca79','c8d982','91b665','7eae67']):
    for x in range(W):
        y=round(86+i*5+3*sin(x*.052+i*.9))
        box(x,y,1,130-y,c)
for x,y in [(298,91),(404,100)]:
    poly([(x-3,y-15),(x+3,y-15),(x+6,y),(x-6,y)],'f9dc9b')
    box(x+2,y-12,2,12,'cf9d6c');box(x-1,y-5,2,5,'66514c')
    poly([(x-5,y-14),(x,y-20),(x+5,y-14)],'a55740')
    for dx,dy in [(1,2),(-2,1),(-1,-2),(2,-1)]:
        path([(x,y-14),(x+dx*6,y-14+dy*6)],'695c4e')
        path([(x+dx*2,y-14+dy*2),(x+dx*6,y-14+dy*6)],'fff9c8',2)
    box(x-1,y-15,3,3,'735142')
for x in range(0,485,6):
    if 252<x<318 or 380<x<417: continue
    pine(x,112+r.randint(-2,3),r.randint(14,32),'3e796a','569163')

# The meadow, with a winding path from the front gate to the porch and farm
for x in range(W):
    y = 105 + round(3*sin(x/32))
    box(x,y,1,H-y,'a8ce64'); box(x,y,1,6,'8ab959')
for _ in range(2400):
    x,y=r.randrange(W),r.randrange(107,BASE_H)
    c=r.choice(['b3d966','9fc45a','c3dc70','92bd55'])
    box(x,y,r.randint(1,7),1,c)
    if r.random()<.15: box(x+1,y-1,1,1,c)

def trail(points):
    for (x,y,w),(xx,yy,ww) in zip(points,points[1:]):
        n=max(abs(xx-x),abs(yy-y))
        for i in range(n+1):
            t=i/n; a=round(x+t*(xx-x)); b=round(y+t*(yy-y)); k=round(w+t*(ww-w))
            blob(a,b,k+1,k//2+1,'d4b26b');blob(a,b-1,k,k//2,'f2d788')
            if r.random()<.6: box(a+r.randint(-k,k),b+r.randint(-k//2,k//2),r.randint(1,4),1,r.choice(['deb96c','f8e69b']))
trail([(95,135,11),(103,159,11),(134,170,12),(181,174,12),(217,166,11),(280,162,10),(326,159,10),(410,163,10),(483,157,12)])
trail([(184,173,11),(192,188,13),(180,201,14),(161,214,14),(156,229,16),(181,254,21)])
trail([(278,163,7),(264,145,6),(267,130,5),(286,120,4),(280,108,3)])

def fence(x,y,n):
    for h in (4,10):
        box(x,y-h,n*12+3,3,'864e36');box(x,y-h,n*12+3,1,'edbb70')
    for k in range(n+1):
        a=x+12*k;box(a-2,y-13,5,15,'855038');box(a-1,y-14,3,14,'cc8750');box(a-1,y-14,1,13,'f3c57a');box(a,y-12,2,1,'ffda92');box(a,y-9,1,1,'774739')

def tree(x,y,k=1,fruit=False):
    # Rounded clusters of leaves with deliberately offset warm highlights
    blob(x+6,y,22*k,4*k,'7ea950'); box(x-3*k,y-24*k,7*k,24*k,'61443a')
    box(x-2*k,y-21*k,3*k,20*k,'ad7343');box(x-2*k,y-14*k,k,10*k,'dd9453')
    for side in (-1,1):
        path([(x,y-7*k),(x+side*10*k,y-18*k),(x+side*10*k,y-24*k)],'644837',3*k)
    colors=['275c4c','387d49','62a449','90bf49','c1d655']
    for dx,dy,w in [(-11,21,9),(11,22,9),(2,22,11),(-8,29,10),(10,30,8),(2,35,9)]:
        a,b=x+dx*k,y-dy*k
        for i,c in enumerate(colors):
            blob(a-i*k//2,b-i*k,max(1,w*k-i*k),max(1,(w-i)*k*3//4),c)
        for _ in range(31*k):
            j=r.randint(-w*k,w*k);h=r.randint(-w*k//2,w*k//2)
            box(a+j,b+h-2*k,r.randint(1,3),r.randint(1,2),r.choice(colors[2:]) if h<0 else r.choice(colors[1:4]))
    if fruit:
        for dx,dy in [(-13,22),(-8,28),(-1,34),(2,26),(13,24),(7,33),(-1,20)]:
            a,b=x+dx*k,y-dy*k;box(a,b-3,1,3,'654032');blob(a,b,2,2,'b94a36');box(a-1,b-1,2,2,'ff8c48');box(a-1,b-1,1,1,'ffe399')

fence(0,127,15);fence(303,116,15)
for x,y,k in [(8,143,2),(38,121,1),(148,126,1),(181,119,1),(222,125,2),(460,126,2),(479,140,1)]:
    tree(x,y,k,x in (8,222,460))
# Cottage: timber gable, tile stripes, chimney, shutters, flower boxes and step
wood='694035';sunwood='a9613a';cream='ffdfa0';ink='513739'
blob(97,143,61,7,'7ca34d')
box(45,91,95,52,ink);box(48,92,89,47,cream);box(105,98,32,41,'e6ae68')
for y in range(106,140,6): box(48,y,89,1,'dfaa69')
box(109,54,12,30,ink);box(111,55,8,25,'b96242');box(107,53,16,6,ink);box(109,53,12,3,'efac6d');box(111,62,5,2,'ffad65')
poly([(34,101),(60,69),(123,69),(150,101),(150,107),(34,107)],ink)
for j in range(7):
    y=71+j*5; x=60-4*j
    box(x,y,63+8*j,5,'a14234');box(x,y,63+8*j,3,'db6138');box(x,y,63+8*j,1,'fc9452')
    for a in range(x+3,123+4*j,8): box(a,y+1,1,3,'ad4534')
poly([(39,103),(76,62),(113,103)],wood);poly([(46,102),(76,69),(106,102)],cream)
for c,y in [(ink,64),('b84c33',61),('ff9b55',59)]: path([(36,y+44),(76,y),(116,y+44)],c,4 if c==ink else 3)
box(73,78,6,26,wood);box(47,101,60,4,wood)
for a in (46,63,89,103,136): box(a,105,3,34,wood);box(a,105,1,33,sunwood)

def window(x,y,w,h):
    box(x-2,y-2,w+4,h+4,wood);box(x,y,w,h,'387079');box(x+1,y+1,w-2,h-3,'8ed3cd')
    box(x+2,y+1,2,3,'fff4c0');box(x+w//2,y,1,h,wood);box(x,y+h//2,w,1,wood);box(x-3,y+h+1,w+6,2,'8a5036')
window(70,84,12,11);window(113,112,15,13);window(51,112,9,12)
box(67,109,19,31,ink);box(69,111,15,29,'ac603b')
for a in (70,74,78,82):box(a,112,1,27,'dc8c4d')
window(72,114,9,8);box(81,129,2,3,'ffe07b')
box(45,138,96,6,wood);box(45,139,96,2,'d79152');box(62,142,29,4,wood);box(62,142,29,2,'f1b96e');box(58,146,37,3,'b67542');box(58,146,37,1,'ffd27d')
for x in (53,121):
    box(x-6,127,15,5,wood);box(x-5,128,12,2,'d97a42')
    for a in range(x-6,x+9,2):
        box(a,124,3,4,'4a8841');box(a,123+r.randint(-2,2),2,2,r.choice(['ffe7ac','ef6441','ffb23f']))
for x in [38,144]:
    blob(x,139,9,7,'417743');blob(x-1,136,7,5,'78a943');blob(x-2,134,4,2,'b4cb50')
# Mailbox beside the gate
box(154,134,4,17,wood);box(155,134,1,16,'d99756');box(149,130,15,10,wood);box(150,129,13,8,'c64c36');box(151,128,10,2,'ff9959');box(152,132,8,2,ink);box(163,124,1,12,wood);box(164,124,5,4,'ea5436')

# Two crops at distinct stages, with margins around the walkable lane
for x,w in [(309,64),(380,61)]:
    box(x,116,w,35,'935338');box(x+1,116,w-2,32,'b26b39')
    for y in range(118,149,7):
        box(x+2,y,w-4,3,'db9250');box(x+3,y+3,w-6,1,'884d33')
        for a in range(x+5,x+w-2,7):
            if x==309:
                for dx in (-2,0,2):
                    b=y-r.randint(6,10);box(a+dx,b,1,y-b+1,'86502f');box(a+dx,b-1,2,5,'ef9e37');box(a+dx,b,1,3,'fff27d');box(a+dx-1,b+3,1,2,'ffe661')
            else:
                blob(a,y,3,2,'534e2f');box(a-1,y-1,4,2,'f68039');box(a,y-5,2,5,'357343');box(a-2,y-5,2,3,'95ba42');box(a+2,y-4,2,2,'c5da51')
# Scarecrow
box(374,108,2,30,wood);box(366,116,18,2,wood);box(369,115,12,5,'466383');box(371,118,8,6,'386483');box(374,115,4,5,'c64639');box(371,107,8,8,'f6b76c');box(372,110,1,2,ink);box(377,110,1,2,ink);box(366,105,18,3,wood);box(371,100,8,6,'f7cb62');box(371,104,8,2,'cd6039');box(367,105,16,2,'ffe37c')
# Inset pond with scalloped banks, reflections, reeds and lilies
for j,c in enumerate(['7a9d49','98623c','dfab64','326f78','42a3a2','65c7bc']):
    for x,y,w,h in [(379,208,63,32),(430,212,63,37),(348,217,32,19),(400,194,42,18)]:
        blob(x,y,w-j*2,h-j,c)
for _ in range(100):
    x=r.randrange(332,472);y=r.randrange(185,240)
    if im.getpixel((x,y))==(101,199,188,255): box(x,y,r.randrange(2,10),1,r.choice(['8eddbf','4fb7b2','c8edc2']))
for x,y in [(350,217),(362,222),(416,202),(432,199),(397,230)]:
    blob(x,y,6,3,'277970');blob(x,y-1,5,2,'72ae48');box(x-3,y-2,4,1,'b0d859');box(x+2,y,4,1,'57b9ac')
    if x%3: box(x-2,y-5,5,3,'f88b88');box(x-1,y-6,3,3,'fff1d4')
for x,y in [(328,198),(343,236),(452,188),(467,203),(423,243)]:
    for a in range(x-5,x+5,2):
        n=r.randint(5,13);box(a,y-n,1,n,'467140');box(a-1,y-5,1,4,'9dba46')
        if n>9: box(a,y-n,2,5,'9b522e')
# Frame the clearing with daisies, tall grass and river stones
for x,y in [(26,164),(114,201),(24,231),(228,181),(262,210),(287,137),(174,146),(440,168),(272,239),(94,238),(320,186),(317,229),(198,237)]:
    for _ in range(14):
        a,b=x+r.randint(-10,10),y+r.randint(-5,5)
        box(a,b-3,1,4,'629444');box(a-1,b-2,1,2,'76a849');box(a+1,b-1,2,1,'edf186')
        if r.random()<.46:
            c=r.choice(['fffce2','fffce2','ffb141','f78358']);box(a-1,b-4,3,1,c);box(a,b-5,1,3,c);box(a,b-4,1,1,'ffba30')
for x,y in [(296,234),(319,194),(310,224),(324,200),(439,178),(32,213),(68,232),(253,121)]:
    blob(x,y,6,3,'6a8158');blob(x-1,y-2,4,3,'8a9885');box(x-3,y-4,4,2,'e6dda4')
# Keep the original upper clearing, then continue its trail into the foreground.
for x,y,k in [(0,240,2),(66,273,1),(476,273,2),(488,237,2),(21,277,2),(252,281,1)]: tree(x,y,k,False)
for x in list(range(0,127,6))+list(range(218,482,6)):
    y=r.randint(247,256);blob(x,y,8,6,'387644');blob(x-2,y-2,6,5,'649e46');blob(x-3,y-5,4,2,'94bf49')
for _ in range(620):
    x,y=r.randrange(W),r.randrange(BASE_H,H)
    box(x,y,r.randint(1,6),1,r.choice(['b3d966','9fc45a','c3dc70','92bd55']))
trail([(179,247,19),(181,254,21),(179,277,20),(180,295,22),(181,316,24)])
# A sandy opening past the reeds leads to the pond's shallows.
for j,c in enumerate(['7ea950','98623c','dfab64','397f82','55aaa0','77c9ad']):
    blob(450,265,58-j*2,32-j,c)
    blob(465,296,53-j*2,28-j,c)
for _ in range(140):
    x,y=r.randrange(401,W),r.randrange(246,H)
    if im.getpixel((x,y)) in [(119,201,173,255),(85,170,160,255)]:
        box(x,y,r.randint(2,6),1,r.choice(['94d9b7','67bdb1','acdec0']))
for x,y in [(430,258),(453,267),(458,286),(430,288),(466,298)]:
    blob(x,y,8,3,'28777a');blob(x-1,y-2,7,3,'7daf4b');box(x-4,y-3,6,1,'c6dc72')
    if x%2: box(x+3,y-5,2,2,'fff0ce');box(x+3,y-4,1,2,'ec8c88')
for x,y,w in [(392,262,7),(402,263,6),(415,262,6)]:
    blob(x,y,w,3,'877a59');blob(x-1,y-1,w-2,2,'d6c18a');box(x-w//2,y-1,2,1,'f1dfa7')
# A flower meadow and a swing hung from a new foreground fruit tree.
for x,y in [(232,270),(246,296),(274,268),(291,292),(312,273),(333,289),(263,307)]:
    for _ in range(10):
        a,b=x+r.randint(-8,8),y+r.randint(-4,4)
        box(a,b-3,1,4,'5e9144');box(a-1,b-4,3,2,r.choice(['fff5cf','f5c45e','f6a0a5','bb91d1']))
        box(a,b-3,1,1,'ffc05c')
tree(79,254,1,True)
path([(78,235),(91,228),(115,228)],'68483a',4)
path([(82,233),(92,227),(114,227)],'9f6740',2)
for x in (96,113):
    box(x,228,1,32,'8d613f');box(x+1,230,1,29,'e4b96d')
box(93,259,24,3,'795139');box(94,258,22,2,'e0a658');blob(105,270,16,2,'8eb35b')
im.save(out/'valley.png',optimize=True)

# Tiny independent sprites. Dots are transparent.
def pet(name,rows,palette):
    pic=Image.new('RGBA',(max(map(len,rows)),len(rows)))
    draw=ImageDraw.Draw(pic)
    for y,row in enumerate(rows):
        for x,char in enumerate(row):
            if char!='.': draw.point((x,y),fill='#'+palette[char])
    pic.save(out/name,optimize=True)

pet('bean.png',[
    '...kk.....kk....',
    '..klgk...kglk...',
    '..kplgkkkglpk...',
    '..kllllgllllk...',
    '.kllggllggllgk..',
    '.klllwwwwlllgk..',
    '.kllkwwwwkllgk..',
    '.klpkwwwwkplgk.k',
    '.klwwwbbwwwlgkkg',
    '..kwwwwwwwwgkklg',
    '..kggrrrrrgggkgk',
    '.klllrwwrllgggk.',
    '.kllgwwwwgllgk..',
    '..kwwkkkwwkgk...',
    '...kk...kk.k....'],
    dict(k='303a50',l='a2bbc7',g='617596',p='f49178',w='fff1ce',b='70514a',r='dd5c39'))
pet('sprout.png',[
    '.......ggg....',
    '..ggg.gllg....',
    '..gllgggg.....',
    '...gggk.......',
    '....kkkkkk....',
    '...kyywwyyk...',
    '..kyyyyyyyyk..',
    '..kyykyyykyk..',
    '..kypkyyykpk..',
    '.kkyyyroorrk..',
    'kyyyyyyyyyyk..',
    '.kyowwwwwyyk..',
    '..koowwwwok...',
    '...kkkkkkk....',
    '...rr...rr....'],
    dict(g='316640',l='abcd41',k='50372f',y='ffdb57',w='fff4b6',p='fa9d57',r='aa5025',o='ff9737'))
pet('frog.png',[
    '....kk....kk....',
    '...kllk..kllk...',
    '...klgk..kglk...',
    '..kkgggkkgggkk..',
    '.kggggggggggggk.',
    '.kgkggggggggkgk.',
    '.kgkkggggggkkgk.',
    '.kggggmmmmggggk.',
    '.kpggggggggggpk.',
    '..kggwwwwwwggk..',
    '..kggwwwwwwggk..',
    '...kgwwwwwwgk...',
    '...kkggggggkk...',
    '.....kk..kk.....',
    '....krr..rrk....'],
    dict(k='2f4a32',l='a7e089',g='63b96a',w='fff4cf',p='f49a86',m='7a4a35',r='e8905a'))
pet('penguin.png',[
    '.....kkkkkk.....',
    '...kkllllllkk...',
    '..kllllllllllk..',
    '.kllwwllllwwllk.',
    '.kllwkllllkwllk.',
    '.kllwwwwwwwwllk.',
    '.kllwwbbbbwwllk.',
    '.kllwwbyybwwllk.',
    '.kwlwwwwwwwwlwk.',
    '.kwwwwwwwwwwwwk.',
    '..kwwwwwwwwwwk..',
    '..kwwwwwwwwwwk..',
    '...kwwwwwwwwk...',
    '....krr..rrk....',
    '...krrr..rrrk...'],
    dict(k='26394d',l='89b8d6',w='fff6dc',b='e07a4f',y='ffd05c',r='ef9b47'))
pet('ghost.png',[
    '.....kkkkkk.....',
    '...kkllllllkk...',
    '..kllllllllllk..',
    '.kllllllllllllk.',
    '.kllklllllkkllk.',
    '.kllklllllkkllk.',
    '.kllllllllllllk.',
    '.klpkkllllkkplk.',
    '.klllllmmlllllk.',
    '.kpllllllllllpk.',
    '.kllllllllllllk.',
    '.kllllllllllllk.',
    '.klkllkllkllklk.',
    '.kk.kk.kk.kk.kk.',
    '................'],
    dict(k='4f4b6b',l='eef2ff',p='f8b4c8',m='7a6a94'))

santa_grid=[
    '...........kwwwk.',
    '...........kwwwk.',
    '..........kkkkkk.',
    '.........kkrrkk..',
    '........krrrdrk..',
    '......krrrrrdrrk.',
    '..krrrrrrrrrdrrk.',
    'kwwwwwwwwwwwwwwwk',
    'kwwwwwwwwwwwwwwwk',
    '..ooooooooooooo..',
    '..ookoooooookoo..',
    '..ookoooooookoo..',
    '..ookoooooookoo..',
    '..ookoooooookoo..',
    'ooooooooooooooooo',
    'ooooooooooooooooo',
    'ooooooooooooooooo',
    '..ooooooooooooo..',
    '..ooooooooooooo..',
    '..ooooooooooooo..',
    '..ooooooooooooo..',
    '..o.o.......o.o..',
    '..o.o.......o.o..',
    '..o.o.......o.o..']
pet('santa.png',[''.join(ch*7 for ch in row) for row in santa_grid for _ in range(5)],
    dict(o='d77757',k='36242a',r='d6463c',d='a42d2c',w='fff6e8'))

# 桃桃: drawn at twice the 16px grid so the snout and curly tail stay readable.
def pig():
    body=[
        '..##............',
        '.#hm#....###....',
        '.#msp####hmp#...',
        '.#rrphhhmprrp#..',
        '.#phhmmpppss#...',
        '#phmmmmpppp#....',
        '#mmkmmmmmkps#...',
        '#pmkmmmmmkpp#...',
        '#bbmmmmmmmbb#...',
        '#ppmmmmmmmpp#...',
        '#sppmmmmmpps#...',
        '.#sphhhhmps#....',
        '..#pwwwwpp#.....',
        '..#sp###ps#.....',
        '...ff...ff......']
    ink=dict(zip('#krpmswbfh',('563039','3f2631','db605e','ffb4a4','ffc8b3','ed857c','fff0ce','ff897b','814042','ffddbe')))
    pic=Image.new('RGBA',(32,30)); draw=ImageDraw.Draw(pic)
    for y,row in enumerate(body):
        for x,char in enumerate(row):
            if char!='.': draw.rectangle((x*2,y*2,x*2+1,y*2+1),fill='#'+ink[char])
    def stamp(u,v,rows,colors):
        for y,row in enumerate(rows):
            for x,char in enumerate(row):
                if char!='.': draw.point((u+x,v+y),fill='#'+colors[char])
    stamp(25,12,['..tttt.','.ttnntt','.tn..nt','.tn.tnt','.ttttnt','...tntt','tttntt.','tnntt..','ttt....'],
          dict(t='c15655',n='ffab94'))
    stamp(7,15,['..rrrrrrrr..','.rhhnnnnnnr.','.rnnknnknnr.','.rnnknnknnr.','.rsnnnnnnsr.','..arrrrrra..'],
          dict(a='bf5450',r='d86460',n='ff9184',k='77333c',s='f07a70',h='ffc19d'))
    pic.save(out/'pig.png',optimize=True)
pig()
