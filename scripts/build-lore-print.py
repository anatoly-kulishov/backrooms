"""Generate bilingual Level 0 paper and sign atlases from existing game copy."""
from functools import lru_cache
import json
from math import cos, sin, tau
from pathlib import Path
from random import Random
import subprocess
from textwrap import wrap

from PIL import Image, ImageChops, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
FONTS = ROOT / 'node_modules/@fontsource'
MONO, DISPLAY = 'ibm-plex-mono', 'barlow-condensed'
INK, RED, BLUE = '#282621', '#932f23', '#1d3946'
CREAM, WHITE = '#dfc99e', '#e3e3d6'


@lru_cache(None)
def font(size, family=MONO, alphabet='latin', weight=600, slant='normal'):
    name = f'{family}-{alphabet}-{weight}-{slant}.woff'
    return ImageFont.truetype(FONTS / family / 'files' / name, size)


def type_line(draw, x, y, text, size, color, handwritten=False):
    """Combine the project's Latin and Cyrillic font subsets on one baseline."""
    rng = Random(text)
    for char in text:
        alphabet = 'cyrillic' if 'А' <= char <= 'я' or char in 'ёЁ' else 'latin'
        face = font(size, MONO, alphabet, 500 if handwritten else 600,
                    'italic' if handwritten else 'normal')
        dy = rng.choice((-1,0,0,0,1)) if handwritten else 0
        draw.text((x,y+dy), char, color, font=face, anchor='lm')
        x += face.getlength(char)
    return x


def stamp(draw, x, y, text, size, color):
    draw.text((x,y), text, color, font=font(size, DISPLAY, weight=700), anchor='mm')


def finish(image, seed, fold=None):
    """Fibre, foxing, worn edges and a pressed fold with a broken highlight."""
    w,h = image.size
    rng = Random(seed)
    fibers = Image.frombytes('L',(w//4,h//4),rng.randbytes(w*h//16)).resize(image.size)
    image = ImageChops.add(image,fibers.point(lambda v: 121+v/18).convert('RGB'),offset=-128)
    pen = ImageDraw.Draw(image,'RGBA')
    for n in range(22):
        pen.rectangle((n,n,w-1-n,h-1-n),outline=(75,39,14,int(78/(n+1))))
    for _ in range(25):
        x,y = rng.choice((rng.randrange(w),12,w-15)),rng.randrange(h)
        for _ in range(18):
            u,v = rng.gauss(x,10),rng.gauss(y,12)
            r = rng.choice((.5,1,1,2,3))
            pen.ellipse((u,v,u+r,v+r),(77,43,12,rng.randrange(16,90)))
    if fold:
        for dy in range(-9,6):
            pen.line((0,fold+dy,w,fold+dy-5),(62,31,9,int(58/(abs(dy)+1))))
        pen.line((0,fold+1,w,fold-4),(255,253,236,160),2)
        for _ in range(200):
            x = rng.randrange(w)
            y = rng.gauss(fold-5*x/w,1.3)
            pen.line((x,y,x+rng.randrange(3,8),y),(255,240,217,rng.randrange(20,108)))
    return image


def compass(draw,x,y,r,color):
    draw.ellipse((x-r,y-r,x+r,y+r),outline=color,width=max(2,r//10))
    for j in range(8):
        a = tau*j/8
        tip = r*(1.15 if j%2==0 else .7)
        draw.polygon([(x+tip*cos(a),y+tip*sin(a)),
                      (x+r*.21*cos(a+1.6),y+r*.21*sin(a+1.6)),
                      (x+r*.21*cos(a-1.6),y+r*.21*sin(a-1.6))],color)


def staple(pen,x,y):
    pen.line((x-16,y+2,x+16,y+2),'#5f5345',5)
    pen.line((x-13,y,x+13,y),'#908e80',4)
    pen.line((x-13,y-1,x+13,y-1),'#f4f4e3',2)


def meg(copy):
    sheet = Image.new('RGB',(512,672),'#eee1bc')
    pen = ImageDraw.Draw(sheet,'RGBA')
    pen.rectangle((24,26,487,647),outline=RED,width=3)
    pen.rectangle((31,33,480,640),outline=RED)
    pen.rectangle((32,35,479,123),RED)
    compass(pen,80,79,31,CREAM)
    title = copy['loreMegTitle']
    type_line(pen,128,78,title,min(39,555//len(title)),'#fff6dc')
    y = 158
    for number,sentence in enumerate(copy['loreMegBody'][:-1].split('. '),1):
        pen.rounded_rectangle((47,y-15,84,y+17),5,RED)
        stamp(pen,65,y-1,str(number),27,WHITE)
        for line in wrap(sentence+'.',32):
            type_line(pen,99,y,line,19,INK)
            y += 24
        pen.line((48,y,461,y),'#b79668')
        y += 23
    assert y <= 600, y
    # A red pencil circles the last instruction and stamps the depot seal.
    pen.line((48,y+21,66,y+13,81,y-13,67,y-7,81,y-13,84,y+2),RED,3)
    seal = Image.new('RGBA',(138,108))
    mark = ImageDraw.Draw(seal)
    mark.ellipse((8,5,129,100),outline=RED,width=4)
    mark.ellipse((13,10,124,95),outline=RED,width=1)
    stamp(mark,69,49,'M.E.G.',37,RED)
    mark.line((31,71,107,71),RED,2)
    seal = seal.rotate(-11,Image.Resampling.BICUBIC)
    sheet.paste(seal,(307,531),seal)
    for x in (94,416):
        pen.polygon([(x-65,0),(x+50,0),(x+62,44),(x-57,53)],(202,152,58,98))
        pen.line((x-60,48,x+59,40),(255,244,181,137),3)
        staple(pen,x,22)
    return finish(sheet,14,332)


def field_log(copy):
    sheet = Image.new('RGB',(512,672),'#d7dfd9')
    pen = ImageDraw.Draw(sheet)
    pen.rectangle((25,28,487,646),outline=BLUE,width=3)
    pen.rectangle((28,31,485,106),BLUE)
    title = copy['loreAsyncTitle']
    type_line(pen,46,68,title,min(35,680//len(title)),WHITE)
    pen.rectangle((35,116,477,276),'#355260')
    for x in range(44,473,12):
        pen.line((x,117,x,275),'#436374')
    for y in range(122,275,12):
        pen.line((36,y,476,y),'#436374')
    # The repeating thresholds in the field log. Not a navigation map.
    for x in (57,157,257):
        pen.line((x+87,177,x+87,144,x,144,x,184),WHITE,4)
        pen.line((x,206,x,249,x+87,249,x+87,206),WHITE,4)
        pen.line((x+87,206,x+58,206),WHITE,2)
        pen.arc((x+58,177,x+116,235),180,270,WHITE,1)
        pen.rectangle((x+20,155,x+29,172),WHITE)
    for x in range(50,356,12):
        pen.line((x,195,x+7,195),'#f4b879',3)
    pen.polygon([(364,195),(348,188),(348,202)],'#f4b879')
    pen.line((376,125,376,267),WHITE,2)
    stamp(pen,425,191,'12',77,WHITE)
    pen.line((392,232,458,232),WHITE,2)
    lines = wrap(copy['loreAsyncBody'],29)
    assert len(lines) <= 10
    for i,line in enumerate(lines):
        y = 311+i*29
        pen.line((42,y+13,469,y+13),'#8faaa9')
        type_line(pen,47,y,line,20,BLUE)
    pen.line((44,584,470,584),BLUE,3)
    pen.rectangle((363,590,464,635),outline=RED,width=3)
    stamp(pen,414,609,'04',37,RED)
    pen.line((49,620,72,605,63,630,117,593,113,619,135,602,136,616,180,612,169,622,247,602),BLUE,3)
    for x in (63,444):
        staple(pen,x,22)
    return finish(sheet,71,284)


def diary(copy):
    sheet = Image.new('RGB',(512,672),'#e7d4a9')
    pen = ImageDraw.Draw(sheet,'RGBA')
    rng = Random(541)
    for y in range(65,661,35):
        pen.line((17,y,506,y),'#9dabad',2)
    pen.line((58,4,58,671),'#bd7355',2)
    for y in range(30,659,47):
        pen.ellipse((15,y-4,31,y+12),'#76583c')
        pen.ellipse((16,y-3,30,y+9),'#26232a')
        pen.line((0,y,22,y),'#847056',7)
        pen.line((1,y-2,21,y-2),'#f4ecc9',2)
    type_line(pen,74,46,copy['loreDiaryTitle'],30,BLUE,True)
    pen.line((75,70,423,65,123,74),BLUE,2)
    title,body = copy['loreDiaryBody'].split('. ',1)
    type_line(pen,77,118,title+'.',26,RED,True)
    for j in range(9):
        x=333+12*j
        if j==4:
            pen.line((317,135,375,107),RED,3)
        else:
            pen.line((x,104,x-6,133),RED,3)
    lines = wrap(body,30)
    assert len(lines) <= 10
    for i,line in enumerate(lines):
        y = 153+35*i
        type_line(pen,rng.randrange(72,81),y,line,22,BLUE,True)
    # A graphite figure in the margin, with repeated strokes and a wavering gait.
    for _ in range(4):
        for path in [[(205,494),(203,523),(191,558),(201,560),(190,641)],
                     [(212,489),(219,535),(217,556),(228,632)],
                     [(207,507),(179,520),(158,595),(155,605)],
                     [(211,510),(235,521),(247,594),(245,608)]]:
            pen.line([(x+rng.randrange(-4,4),y+rng.randrange(-2,3)) for x,y in path],BLUE,2)
    pen.ellipse((197,472,218,509),BLUE)
    for j in range(21):
        pen.line((197+j,510,190+j,559),BLUE,2)
    pen.line((112,642,191,636,239,639,339,629,282,639,386,634),BLUE,2)
    for j in range(8):
        pen.arc((332+j,444,564+j,672),88,290,(103,60,14,29),3)
    return finish(sheet,9,342)


def sign(meg):
    fg,bg = (RED,'#e7d5a9') if meg else (WHITE,BLUE)
    image = Image.new('RGB',(768,224),bg)
    pen = ImageDraw.Draw(image)
    pen.rounded_rectangle((10,11,757,212),12,outline=fg,width=6)
    if meg:
        compass(pen,148,111,63,RED)
        stamp(pen,454,101,'M.E.G.',174,RED)
    else:
        for j in range(3):
            y = 54+j*39
            pen.polygon([(84,y+20),(151,y-9),(218,y+20),(218,y+39),(151,y+10),(84,y+39)],fg)
        stamp(pen,461,100,'ASYNC',164,WHITE)
    for x in (35,733):
        for y in (35,189):
            pen.ellipse((x-11,y-11,x+11,y+11),'#483b2d')
            pen.ellipse((x-8,y-9,x+9,y+8),'#bcb39e')
            pen.line((x-5,y+5,x+5,y-6),'#635949',3)
    return finish(image,5 if meg else 7)


if __name__ == '__main__':
    copy = json.loads(subprocess.check_output([
        'node','--import','tsx','--input-type=module','-e',
        "import {copy} from './src/app/content/i18n.ts'; console.log(JSON.stringify(copy))"
    ],cwd=ROOT))
    for lang, words in copy.items():
        atlas = Image.new('RGB',(1536,896))
        for i,layout in enumerate((meg,field_log,diary)):
            atlas.paste(layout(words),(512*i,0))
        atlas.paste(sign(True),(0,672))
        atlas.paste(sign(False),(768,672))
        for base,size,q in [('public',atlas.size,91),('public/mobile',(768,448),85)]:
            out = ROOT/base/'artwork/level0'/'decals'/f'lore-{lang}.webp'
            atlas.resize(size,Image.Resampling.LANCZOS).save(out,quality=q,method=6)
            print(out.relative_to(ROOT),out.stat().st_size)
