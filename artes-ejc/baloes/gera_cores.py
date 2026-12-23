import sys;sys.path.insert(0,'/tmp/conv')
from baloes import *
# cor: (base, matiz-centro da base, matiz-alvo, abertura, saturação, gama do valor)
C={'amarelo':(B,18,47,.35,.98,.62,(1.75,.62)),'verde':(A,218,138,.5,.92,1.0),'vermelho':(B,18,357,.4,1.12,1.12),
   'rosa':(B,18,334,.45,.80,.72,(1.6,.62)),'roxo':(A,218,274,.5,.88,.95)}
def recolore(im,h0,h1,k,s,g,e=None):
    a=np.array(im).astype(np.float32)/255
    hsv=cv2.cvtColor(a,cv2.COLOR_RGB2HSV)
    d=(hsv[...,0]-h0+180)%360-180
    hsv0=hsv;sat=np.clip(hsv[...,1]*s,0,1);val=hsv[...,2]**g
    if e:sat[:480]=np.clip(sat[:480]*e[0],0,1);val[:480]=val[:480]**e[1]
    n=np.stack([(h1+np.clip(d,-40,40)*k)%360,sat,val],-1).astype(np.float32)
    n=cv2.cvtColor(n,cv2.COLOR_HSV2RGB)
    w=np.clip((hsv[...,1]-.035)/.06,0,1)
    w[985:1470,250:880]=0;w[1484:1724,424:658]=0;w[274:1010,276:806]=0
    # sombras claras do fundo ficam; só o que é cor muda
    w=w[...,None];return Image.fromarray(np.clip((a*(1-w)+n*w)*255,0,255).astype(np.uint8))
T={'azul':A,'laranja':B};T.update({c:recolore(*p) for c,p in C.items()})
ordem=['amarelo','azul','verde','vermelho','laranja','rosa','roxo']
for c in ordem:T[c].save(f'/tmp/conv/ejc_baloes_{c}.jpg',quality=93,subsampling=0)
w,h=540,960;f=ImageFont.truetype(F,44)
v=Image.new('RGB',(4*w+100,2*(h+80)+20),'#777');d=ImageDraw.Draw(v)
for i,c in enumerate(ordem):
    x=20+(i%4)*(w+20);y=70+(i//4)*(h+80)
    v.paste(demo(T[c],'Maria Clara').resize((w,h),Image.LANCZOS),(x,y));d.text((x+w/2,y-32),c.capitalize(),font=f,fill='white',anchor='mm')
v.save('/tmp/conv/previa_cores.jpg',quality=90)
