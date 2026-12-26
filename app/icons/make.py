# The app's icons: python3 app/icons/make.py. Give the files a new name when the drawing changes, or installed apps may keep the old one.
# Rosie, face on, in pixels: black head and folded ears, white blaze, speckled muzzle, red collar, white chest with grey ticking.
from PIL import Image
C={'K':(22,22,26),'k':(58,58,72),'W':(250,250,244),'g':(168,168,176),'E':(150,92,40),'R':(206,44,58),'r':(150,26,44),'P':(236,122,144),'Y':(240,192,64)}
HALF="""
....KKKK....
...KKKKKK...
..KKKkkKKK..
..KKKkkKKKKK
.KKKKkkKKKKK
.KKKKKKKKKKW
.KKKK.KKKKKW
.KKK..KKKKKW
..K...KKKKKW
......KEWKKW
......KEEKKW
......KKKKKW
......KKKKWW
.......KKKWW
.......KKWWW
.......KWgWW
.......WWWgW
.......gWWKK
.......WgWKK
.......WWWWK
........WWKK
........gWPP
.......KKWPP
......KWWWWP
.....RRRRRRR
.....RRRRRRR
.....rrrrrrY
....WWWWWWWY
...WWWgWWWWW
...WWWWWWgWW
..WWgWWWWWWW
..WWWWWgWWWW
..WWWWWWWWgW
..WgWWWWWWWW
..WWWWgWWWWW
..WWWWWWWWWW
""".split()
def grid():
    G=[list(h+h[::-1]) for h in HALF]
    return G
def icon(size,cells,bg,top,scale=8):
    big=Image.new('RGBA',(cells,cells),bg); G=grid(); x0=(cells-24)//2
    for y,row in enumerate(G):
        for x,c in enumerate(row):
            if c!='.' and 0<=y+top<cells: big.putpixel((x+x0,y+top),C[c]+(255,))
    return big.resize((size,size),Image.NEAREST) if size%cells==0 else big.resize((cells*max(8,size//cells*2),)*2,Image.NEAREST).resize((size,size),Image.LANCZOS)
OUT=__file__.rsplit('/',1)[0]+'/'
BG=(240,192,64,255)
def badge():
    # Android shows only the shape, in one colour: the black of the head, with the blaze and eyes left open
    im=Image.new('RGBA',(24,24),(0,0,0,0)); G=grid()
    for y in range(23):
        for x,c in enumerate(G[y]):
            if c in 'KkP': im.putpixel((x,y),(255,255,255,255))
            elif c in 'WgE' and y>=12 and c!='E' and (x<8 or x>15): im.putpixel((x,y),(255,255,255,255))
    return im.resize((96,96),Image.NEAREST)
if __name__=='__main__':
    for n in (180,192,512): icon(n,32,BG,3).convert('RGB').save(f'{OUT}rosie-{n}.png',optimize=True)
    icon(512,40,BG,8).convert('RGB').save(OUT+'rosie-maskable.png',optimize=True)
    badge().save(OUT+'badge.png',optimize=True)
