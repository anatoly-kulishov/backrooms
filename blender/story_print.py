"""Draw the die-cut sign and bottle wrap. Uses Pillow and the game's own fonts."""
from pathlib import Path
from random import Random
import json
import sys

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

FONTS = Path(__file__).resolve().parents[1] / 'node_modules/@fontsource'
PAPER = '#dcc591'
INK = '#1c2120'
GOLD = '#c99a59'
RED = '#9b382c'


def lettering(draw, xy, text, size, color, mono=False):
    family = 'ibm-plex-mono' if mono else 'barlow-condensed'
    font = ImageFont.truetype(FONTS / family / 'files' / f'{family}-latin-700-normal.woff', size)
    draw.text(xy, text, fill=color, font=font, anchor='mm')


def mirror(points):
    return [(512 - x, y) for x, y in points]


def curve(a, b, c, steps=12):
    return [tuple(round(x*(1-t)**2 + 2*y*t*(1-t) + z*t*t, 2) for x,y,z in zip(a,b,c))
            for t in (i/steps for i in range(steps+1))]


# Each drawing unit is 2.1 mm. These same points cut the mesh in Blender.
SIDE = [(246,995),(96,995),(97,976),(105,965),(132,952),
        (134,929),(125,924),(137,801),(134,778),(142,635),
        (106,632),(105,538),(89,598),(85,632),(88,660),
        (83,688),(73,700),(61,703),(50,694),(42,675),(37,642),
        (39,626),(27,622),(37,504),(35,475),(44,394),(57,309),
        (64,290),(83,273),(179,235),(191,219),(192,200),
        (185,177),(180,158),(169,144),(165,122),(168,109),
        (175,106),(169,65),(175,36),(195,23),(198,15),
        (229,6),(254,5)]
OUTLINE = SIDE + list(reversed(mirror(SIDE))) + [(263,670),(249,670)]


def stock(image, name, directory, rough, folds=()):
    """Tint the paper, add scuffed fold lines and vary the varnish at worn spots."""
    w, h = image.size
    rng = Random(1977)
    fibers = Image.frombytes('L', (w//8,h//8), rng.randbytes(w*h//64)).resize((w,h), Image.Resampling.BICUBIC)
    image = ImageChops.add(image, fibers.point(lambda x: 124+x/32).convert('RGB'), offset=-128)
    pen = ImageDraw.Draw(image, 'RGBA')
    varnish = Image.new('L', (w,h), rough)
    gloss = ImageDraw.Draw(varnish)
    for y in range(h):
        pen.line((0,y,w,y), (68,36,19,int(64*(y/h)**4)))
    for y in folds:
        pen.line((0,y+3,w,y-7), (38,22,12,100), 5)
        pen.line((0,y,w,y-10), (255,234,184,120), 2)
        gloss.line((0,y,w,y-10), 251, 6)
        for _ in range(220):
            x = rng.randrange(w)
            v = y - 10*x/w + rng.gauss(0,1.8)
            pen.line((x,v,x+rng.randrange(1,9),v), (242,213,167,rng.randrange(32,160)), 2)
    for _ in range(w*h//270):
        x,y = rng.randrange(w),rng.randrange(h)
        pen.line((x,y,x+rng.randrange(-2,3),y+rng.randrange(1,6)),
                 (*rng.choice([(31,18,8),(255,241,199)]),rng.randrange(12,82)), rng.choice([1,1,2]))
    for _ in range(27):
        x,y = rng.randrange(w),rng.randrange(h)
        for _ in range(24):
            u,v = rng.gauss(x,9),rng.gauss(y,14)
            pen.ellipse((u,v,u+2,v+3), (64,32,12,rng.randrange(12,70)))
            gloss.ellipse((u,v,u+3,v+4), 246)
    image.save(directory / f'{name}.png')
    varnish = ImageChops.add(varnish,fibers.point(lambda x: 124+x/32), offset=-128)
    varnish = varnish.resize((w//4,h//4), Image.Resampling.LANCZOS)
    black = Image.new('L', varnish.size)
    Image.merge('RGB', (black,varnish,black)).save(directory / f'{name}_mr.png')


def greeter(directory):
    image = Image.new('RGB',(1024,2048),PAPER)
    pen = ImageDraw.Draw(image, 'RGBA')

    def pts(path):
        return [(2*x,2*y) for x,y in path]

    def fill(color, *path):
        pen.polygon(pts(path), color)

    def line(color, width, *path):
        pen.line(pts(path),color,int(width*2),joint='curve')

    def oval(color,x,y,w,h):
        pen.ellipse((2*(x-w),2*(y-h),2*(x+w),2*(y+h)),color)

    # A two-colour department store suit with ink shadows and dry-brush highlights.
    suit, light, shadow = '#506d63','#8b997f','#364840'
    skin, cheek, shade = '#dfc99e','#c69b72','#86634d'
    for flip in (False,True):
        def panel(color, *path):
            fill(color, *(mirror(path) if flip else path))

        def stroke(color, width, *path):
            line(color, width, *(mirror(path) if flip else path))

        panel(INK,(147,601),(254,601),(240,965),(239,991),(100,991),(107,980),(114,972),
              (138,957),(141,930),(130,920),(142,803),(138,775))
        panel('#4b574e',(150,613),(246,611),(218,810),(231,904),(185,926),(146,922),
              (169,900),(138,915),(149,819),(161,797),(144,772))
        panel('#788475',(160,642),(193,650),(177,764),(191,790),(155,771))
        stroke('#879786',1.5,(195,638),(185,767),(194,804),(168,895))
        panel('#151719',(145,945),(187,925),(228,934),(213,942),(163,937))
        stroke('#81765e',2,(111,980),(231,984))
        panel('#61594a',(109,976),(140,962),(163,964),(144,965),(137,971))
        for i in range(4):
            stroke('#988669',1.5,(144+i*3,955-i*5),(173+i*3,960-i*5))
        # Long knuckles bent beneath the cuffs.
        panel(shade,(45,606),(77,599),(84,657),(79,683),(72,694),(63,698),(55,690),(47,674),(42,640))
        panel(skin,(48,608),(75,608),(71,630),(79,652),(74,674),(64,694),(52,675),(45,641))
        panel(cheek,(64,635),(80,660),(69,682),(73,664))
        for i in range(3):
            stroke(shade,1.5,(50+i*6,649+i*3),(54+i*6,672+i*2),(60+i*6,685+i))
        stroke(INK,1,(66,628),(75,648),(73,659),(65,655),(61,646))
        panel('#bab49a',(42,595),(85,604),(79,624),(43,614))
        panel(INK,(33,612),(42,502),(40,468),(61,311),(68,292),(85,277),(203,237),
              (256,258),(256,565),(228,620),(113,626),(110,489),(86,596),(83,624))
        panel(suit,(41,600),(53,482),(49,459),(66,314),(77,298),(105,289),
              (115,421),(88,531),(80,577),(61,572),(76,591),(76,611))
        panel(light,(49,450),(68,315),(82,299),(63,421),(78,457),(57,436),(75,466))
        panel(shadow,(97,338),(109,439),(80,467),(96,466),(78,493),(66,491),(88,512),(55,497))
        stroke(light,2,(53,512),(47,587),(73,595))
        panel(suit,(83,284),(191,244),(256,365),(256,558),(224,608),(120,618),
              (122,509),(113,421),(103,306))
        panel(shadow,(102,292),(139,316),(133,410),(148,528),(215,518),(179,538),
              (143,592),(130,611),(123,492),(115,397))
        stroke(light,2,(82,292),(132,275),(105,296),(116,382))
        for i in range(9):
            stroke('#727e70',.5,(129+i*13,334),(142+i*13,512),(140+i*13,603))
        panel(INK,(133,511),(209,503),(210,526),(141,534))
        panel('#708575',(133,508),(208,500),(208,519),(138,529))
        stroke('#899079',1,(135,509),(207,501))
        panel(INK,(155,247),(197,224),(256,265),(256,454),(143,322),(172,313),(129,289))
        panel('#708c79',(154,252),(197,229),(249,434),(152,325),(182,315),(138,287))
        stroke('#8d9781',2,(145,285),(192,241),(223,355))
        stroke('#86907b',1.5,(154,325),(190,364),(246,432))
        for i in range(5):
            stroke('#36483f',1,(155+i*5,287),(181+i*5,305))

    fill(INK,(224,611),(256,562),(288,611))
    fill('#e0d4ae',(193,226),(319,226),(256,417))
    fill(RED,(245,296),(267,296),(278,349),(256,414),(234,349))
    for y in range(310,387,19):
        line('#ca8150',3,*[(x,y-(x-256)*.65) for x in range(244 if y < 361 else 250,269 if y < 361 else 263)])
    fill('#61271e',(229,272),(281,272),(266,305),(245,302))
    fill(RED,(232,274),(275,276),(258,299),(245,297))
    fill(shade,(203,184),(309,184),(315,229),(256,275),(199,231))
    for side in (-1,1):
        fill('#f1e2bb',(256+56*side,220),(256+62*side,241),(256+31*side,310),(256,268))
        line('#81775b',1.5,(256+31*side,310),(256,268))
    for y in (437,493,549):
        oval(INK,253,y,8,8)
        oval('#927c54',252,y-1,6,6)
        oval('#453421',252,y-1,4,4)
        line('#dac891',1,(250,y-1),(254,y-1))

    # Off-square pin badge. The type stays legible at the mobile mip level.
    badge = Image.new('RGB',(216,76),'#221f17')
    b = ImageDraw.Draw(badge)
    b.rounded_rectangle((4,4,211,71),8,'#e1c98b')
    b.rounded_rectangle((9,9,206,66),6,outline='#825537',width=2)
    lettering(b,(108,36),'WELCOME',50,'#48271c')
    badge = badge.rotate(4,resample=Image.Resampling.BICUBIC,expand=True,fillcolor=shadow)
    image.paste(badge,(609,727))

    # Face plates. Let the cheeks and temples share a severe, angular shadow.
    for x in (186,326):
        oval(shade,x,131,16,24)
        oval(cheek,x,130,12,21)
        oval(shade,x,130,8,14)
    fill(shade,(180,55),(326,38),(328,126),(315,176),(307,208),(280,234),
         (242,234),(208,210),(195,169),(183,138))
    fill(skin,(188,49),(315,47),(320,122),(308,156),(298,198),(275,225),
         (242,228),(213,204),(207,164),(192,138))
    fill(cheek,(254,60),(323,56),(316,145),(300,161),(289,194),(258,207),
         (269,218),(242,227),(277,224),(307,198),(326,126),(322,49))
    fill('#eddbb6',(196,79),(241,87),(253,100),(210,104))
    # Pomade waves and widow's peak.
    fill('#211e1a',(185,126),(175,66),(181,40),(201,26),(203,20),(229,11),(269,10),
         (303,21),(303,26),(329,39),(338,67),(327,118),(316,89),(310,64),
         (288,67),(255,89),(225,69),(201,63),(193,86))
    for i in range(6):
        line('#5b5040',1.5,*curve((182+i*2,69),(184+i*5,23),(265-i*3,16+i*7)))
        line('#453e34',1.5,*curve((333-i*2,72),(331-i*4,25),(276+i*3,18+i*6)))
    line('#796b52',2,*curve((202,47),(233,33),(272,41)))
    line('#100f0e',4,*curve((199,50),(235,43),(254,77)))
    for flip in (False,True):
        panel(cheek,(194,125),(229,139),(238,165),(214,152),(209,182))
        panel(shade,(201,152),(217,160),(227,175),(213,170),(216,193),(205,174))
        for i in range(6):
            stroke('#755540',.5,(200+i*2,144+i),(208+i*3,150+i))
        panel('#916b4d',(192,112),(204,98),(245,105),(248,125),(233,145),(207,139),(197,128))
        panel('#392c24',(196,112),(211,102),(237,107),(245,120),(233,139),(217,139),(200,129))
        panel('#1e1814',*curve((200,117),(223,99),(241,120)),*curve((241,120),(217,146),(200,117)))
        stroke('#281e17',5,*curve((193,102),(209,86),(244,102)))
        stroke('#6b4833',1,*curve((196,92),(218,83),(241,96)))
        stroke('#795743',1.5,*curve((201,134),(217,151),(235,142)))
        x = 292 if flip else 220
        oval('#e7daaa',x,120,5,5)
        oval('#18130e',x,120,2.4,2.8)
        oval('#fff1cf',x-1,118,1,1)
    fill('#9c704d',(256,109),(243,149),(234,156),(246,164),(269,160),(257,154))
    fill('#eed8a6',(257,119),(248,154),(261,152))
    line('#583925',2,(237,157),(248,161),(256,160),(262,156),(271,158))
    fill('#774136',*curve((211,170),(253,201),(301,168)),
         *curve((301,168),(257,223),(211,170)))
    fill('#261712',*curve((211,170),(253,201),(301,168)),
         *curve((301,168),(257,211),(211,170)))
    line('#e1ba86',2,*curve((223,180),(253,198),(288,179)))
    line('#815d41',2,*curve((234,201),(254,208),(277,200)))
    # Inner keyline and tiny tears in the cream die-cut border.
    line('#94754e',2,*OUTLINE,OUTLINE[0])
    rng = Random(81)
    for a,b in zip(OUTLINE, OUTLINE[1:]):
        if rng.random() < .4:
            x,y = a
            fill('#987349',a,(x+3,y+1),(x+(-1 if x>256 else 1)*rng.randrange(2,8),y+9))
    stock(image,'greeter',directory,197,(652,1206,1728))
    (directory / 'outline.json').write_text(json.dumps(OUTLINE))


def almond(directory):
    image = Image.new('RGB',(1024,304),'#e7d8aa')
    pen = ImageDraw.Draw(image)
    green, gold = '#19463e','#b0813e'
    for y in (16,288):
        pen.line((0,y,1024,y),green,18)
        pen.line((0,y,1024,y),gold,2)
    for y in (31,273):
        pen.line((0,y,1024,y),green,3)
    # Almond fruit, midribs and engraved leaves above the wordmark.
    pen.ellipse((463,6,561,103),green,outline=gold,width=4)
    pen.ellipse((471,14,553,95),'#e4d1a2',outline='#fff4c9',width=2)
    nut = curve((525,24),(469,67),(509,83)) + curve((509,83),(540,82),(525,24))
    pen.polygon(nut,fill='#bb7737',outline='#63361a',width=3)
    for i in range(4):
        pen.line(curve((522,32),(479+i*15,72),(506+i*4,78)),['#f5c382','#864722'][i%2],2)
    for direction in (-1,1):
        for i in range(3):
            x = 512 + direction*(38+i*31)
            for dy in (-23,23):
                tip = (x+direction*37,67+dy)
                pen.polygon(curve((x,72),(x+direction*8,72+dy),tip)
                            +curve(tip,(x+direction*26,70+dy/3),(x,72)),green)
                pen.line((x,72,*tip),'#f4db97',2)
        pen.line((512+direction*33,72,512+direction*145,69),gold,2)
    lettering(pen,(512,142),'ALMOND',103,green)
    lettering(pen,(512,210),'W A T E R',62,RED)
    for x in (384,640):
        pen.line((x-24,212,x+24,212),gold,3)
        pen.polygon([(x-7,212),(x,205),(x+7,212),(x,219)],green)
    for x in (184,840):
        pen.rounded_rectangle((x-119,82,x+119,221),14,outline=green,width=3)
        lettering(pen,(x,107),'ALMOND WATER',30,green)
        pen.line((x-105,132,x+105,132),gold,3)
        lettering(pen,(x,154),'LOT  0187-B',24,green,True)
        rng = Random(1977)
        for u in range(x-85,x+85,5):
            pen.line((u,177,u,204),green,rng.randrange(1,5))
    stock(image,'almond',directory,189)


def kraft(directory):
    image = Image.new('RGB',(256,512),'#ab8352')
    pen = ImageDraw.Draw(image,'RGBA')
    for x in range(0,256,5):
        pen.line((x,0,x,512),(57,32,14,18),1)
    stock(image,'kraft',directory,230,(163,301,432))


if __name__ == '__main__':
    out = Path(sys.argv[1])
    greeter(out)
    almond(out)
    kraft(out)
