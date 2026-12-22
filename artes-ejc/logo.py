# Aplica a logo do EJC (círculo branco) nos fundos das artes.
from PIL import Image, ImageDraw
import sys
logo=Image.open(sys.argv[1]).convert('RGBA'); pasta=sys.argv[2]
POS=dict(colagem=(972,1258,82),doodle=(958,1236,92),retro=(96,296,86),noite=(955,1240,88))
S=4
for n,(cx,cy,r) in POS.items():
    im=Image.open(f'{pasta}/{n}.jpg').convert('RGB'); im0=im.size
    d=Image.new('RGBA',(2*r*S,2*r*S),(0,0,0,0)); ImageDraw.Draw(d).ellipse((0,0,2*r*S-1,2*r*S-1),fill='white')
    w=int(2*r*S*.80); l=logo.resize((w,round(w*logo.height/logo.width)),Image.LANCZOS); d.alpha_composite(l,((d.width-w)//2,(d.height-l.height)//2-int(r*S*.03)))
    d=d.resize((2*r,2*r),Image.LANCZOS); im.paste(d,(cx-r,cy-r),d); im.save(f'{pasta}/{n}_logo.jpg',quality=93)
