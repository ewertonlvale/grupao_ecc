from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np, cv2
R='/home/claude/grupao_ecc/'
a=np.array(Image.open('/tmp/conv/azul_orig.png').convert('RGB'));b=np.array(Image.open('/tmp/conv/laranja_orig.png').convert('RGB'))
H,W=a.shape[:2];BG=np.array([250,246,245],np.uint8)
logo=Image.open(R+'artes-ejc/logo_ejc.png').convert('RGBA');logo=logo.crop(logo.getbbox())
claro=np.maximum(a,b)
def fundo(img):
    o=img.copy()
    # cantos arredondados do celular
    m=np.zeros((H,W),np.uint8)
    for x0,y0 in((0,0),(W-26,0),(0,H-26),(W-26,H-26)):
        cx=26 if x0==0 else W-27;cy=26 if y0==0 else H-27
        yy,xx=np.mgrid[y0:y0+26,x0:x0+26];m[y0:y0+26,x0:x0+26]=(((xx-cx)**2+(yy-cy)**2)>22**2)*255
    m[:2]=255;m[-2:]=255
    o=cv2.inpaint(o,m,5,cv2.INPAINT_TELEA)
    # nome: limpa a faixa e devolve só a perna do "p"
    y0,y1=1137,1248;x0,x1=186,880
    o[y0:y1,x0:x1]=BG
    # perna do "p" redesenhada (mesma cor e inclinação)
    S=8;p=Image.new('L',(80*S,80*S),0);q=ImageDraw.Draw(p);ox,oy=270,1120
    P0,P1,P2=(327,1131),(305,1156),(291,1185)
    for k in range(400):
        t=k/399;x=(1-t)**2*P0[0]+2*t*(1-t)*P1[0]+t*t*P2[0];y=(1-t)**2*P0[1]+2*t*(1-t)*P1[1]+t*t*P2[1]
        r=1.7+2.3*max(0,(t-.35)/.65)
        q.ellipse([(x-ox-r)*S,(y-oy-r)*S,(x-ox+r)*S,(y-oy+r)*S],fill=255)
    p=np.array(p.resize((80,80),Image.LANCZOS)).astype(float)[...,None]/255
    z=o[oy:oy+80,ox:ox+80];z[:]=(z*(1-p)+np.array([201,160,62])*p).astype(np.uint8)
    o[1553:1690,466:616]=BG
    im=Image.fromarray(o)
    l=logo.resize((230,round(230*logo.height/logo.width)),Image.LANCZOS);im.paste(l,(541-115,1604-l.height//2),l)
    # janela da foto
    w,h=492,681;j=Image.new('RGB',(w*2,h*2),'#CFE0EC');q=ImageDraw.Draw(j);s=2
    q.ellipse([(w/2-95)*s,190*s,(w/2+95)*s,380*s],fill='#F3F7FA');q.ellipse([(w/2-190)*s,420*s,(w/2+190)*s,900*s],fill='#F3F7FA')
    im.paste(j.resize((w,h),Image.LANCZOS),(296,293))
    return im
F='/tmp/conv/glacial.ttf'
def demo(im,nome):
    im=im.copy();d=ImageDraw.Draw(im);lin=nome.split('|');t=84
    while True:
        f=ImageFont.truetype(F,t)
        if max(d.textlength(l,font=f) for l in lin)<=690 and t*1.05*len(lin)<=116:break
        t-=1
    lh=t*1.05;y=1212-lh*(len(lin)-1)/2
    for i,l in enumerate(lin):d.text((541,y+i*lh),l,font=f,fill='#A98F4B',anchor='mm')
    return im
A,B=fundo(a),fundo(b)
A.save('/tmp/conv/ejc_baloes_azul.png');B.save('/tmp/conv/ejc_baloes_laranja.png')
v=Image.new('RGB',(W*2+40,H),'#888');v.paste(demo(A,'Maria Clara'),(0,0));v.paste(demo(B,'João Pedro|da Silva Oliveira'),(W+40,0));v.resize((1100,round(1100*H/(W*2+40))),Image.LANCZOS).save('/tmp/conv/previa_baloes.png')
A.crop((180,1000,900,1260)).resize((1440,520)).save('/tmp/conv/z.png')
