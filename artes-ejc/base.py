import math,random,glob,base64,sys
from playwright.sync_api import sync_playwright
C=dict(v='#E5383B',a='#1FA8E0',l='#F58220',m='#FFD23F',r='#8E6BBF',g='#3FA34D')
CL=list(C.values()); INK='#1E2440'
def font(p,n,w=400,s='latin'):
    f=glob.glob(f'node_modules/@fontsource/{p}/files/{p}-{s}-{w}-normal.woff2')[0]
    return f"@font-face{{font-family:'{n}';font-weight:{w};src:url(data:font/woff2;base64,{base64.b64encode(open(f,'rb').read()).decode()})}}"
FONTS=''.join([font('bagel-fat-one','Bagel'),font('shrikhand','Shri'),font('caveat-brush','Brush'),font('fredoka','Fredoka',500),font('fredoka','Fredoka',600),font('chango','Chango'),font('itim','Itim')])
T=lambda x,y,s,t,f='Fredoka',c=INK,a='middle',w=400,ex='':f'<text x="{x}" y="{y}" font-size="{s}" font-family="{f}" font-weight="{w}" fill="{c}" text-anchor="{a}" {ex}>{t}</text>'
def star(cx,cy,R,c,rot=0,n=5,k=.45,ex=''):
    p=[]
    for i in range(2*n):
        r=R if i%2==0 else R*k; an=math.radians(rot-90+i*180/n); p.append(f'{cx+r*math.cos(an):.1f},{cy+r*math.sin(an):.1f}')
    return f'<polygon points="{" ".join(p)}" fill="{c}" stroke-linejoin="round" {ex}/>'
def heart(cx,cy,s,c,rot=0,ex=''):
    return f'<path transform="translate({cx},{cy}) rotate({rot}) scale({s/100})" d="M0 38C-70 -10 -46 -58 -20 -52C-8 -50 0 -38 0 -30C0 -38 8 -50 20 -52C46 -58 70 -10 0 38Z" fill="{c}" stroke-linejoin="round" {ex}/>'
def cross(cx,cy,s,c,rot=0,ex=''):
    return f'<path transform="translate({cx},{cy}) rotate({rot}) scale({s/100})" d="M-11 -60h22v32h30v22h-30v66h-22v-66h-30v-22h30z" fill="{c}" stroke-linejoin="round" {ex}/>'
def pessoa(cx,cy,s):  # silhueta neutra no lugar da foto
    return f'<g transform="translate({cx},{cy}) scale({s})"><circle r="95" cy="-70" fill="#fff" opacity=".85"/><path d="M-190 260C-190 90 -100 50 0 50S190 90 190 260Z" fill="#fff" opacity=".85"/></g>'
def torn(x,y,w,h,c,rnd,rot=0,amp=9,edge=True):
    def lado(x0,y0,x1,y1):
        n=int(math.hypot(x1-x0,y1-y0)/16); nx,ny=(y1-y0),-(x1-x0); L=math.hypot(nx,ny); return [(x0+(x1-x0)*i/n+nx/L*rnd.uniform(-amp,amp),y0+(y1-y0)*i/n+ny/L*rnd.uniform(-amp,amp)) for i in range(n)]
    P=lado(x,y,x+w,y)+lado(x+w,y,x+w,y+h)+lado(x+w,y+h,x,y+h)+lado(x,y+h,x,y)
    s=' '.join(f'{a:.1f},{b:.1f}' for a,b in P); cx,cy=x+w/2,y+h/2
    b=f'<polygon points="{s}" fill="#fffdf6" transform="translate(5,7)" stroke="#fffdf6" stroke-width="12" stroke-linejoin="round"/>' if edge else ''
    return f'<g transform="rotate({rot} {cx} {cy})" filter="url(#sm)">{b}<polygon points="{s}" fill="{c}"/></g>'
DEFS='''<defs><filter id="sm" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="5" stdDeviation="6" flood-color="#1E2440" flood-opacity=".22"/></filter>
<filter id="sg" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="14" stdDeviation="16" flood-color="#1E2440" flood-opacity=".32"/></filter>
<filter id="grao" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 .2  0 0 0 0 .15  0 0 0 0 .1  0 0 0 .9 -.35"/></filter>
<filter id="blur"><feGaussianBlur stdDeviation="90"/></filter>
<pattern id="pt" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="6" cy="6" r="3.6" fill="#fff" opacity=".55"/></pattern></defs>'''
def grao(o): return f'<rect width="1080" height="1350" filter="url(#grao)" opacity="{o}"/>'

def colagem(nome):
    q=random.Random(7); s='<rect width="1080" height="1350" fill="#F6EFE0"/>'
    for i in range(0,1350,54): s+=f'<path d="M0 {i}H1080" stroke="#1FA8E0" stroke-opacity=".13" stroke-width="2"/>'
    s+=torn(-60,-60,520,330,C['a'],q,-5)+torn(700,-70,460,430,C['m'],q,7)+torn(-90,830,430,360,C['l'],q,6)+torn(760,760,420,420,C['r'],q,-7)+torn(-40,1215,1160,220,C['v'],q,1)
    s+='<rect x="700" y="-20" width="400" height="330" fill="url(#pt)"/><rect x="-10" y="860" width="290" height="260" fill="url(#pt)"/>'
    x=112; cores=['v','g','m','r','l']; 
    for i,(ch,rot,dy) in enumerate(zip('FELIZ',[-6,4,-3,6,-5],[0,10,-6,8,0])):
        bg=[C['v'],'#fffdf6',C['m'],C['g'],'#fffdf6'][i]; fg=['#fff',C['r'],INK,'#fff',C['v']][i]
        s+=f'<g transform="translate({x+80},{140+dy}) rotate({rot})" filter="url(#sm)"><rect x="-74" y="-84" width="148" height="168" fill="{bg}"/>{T(0,50,142,ch,"Bagel",fg)}</g>'; x+=171
    s+=torn(210,250,680,128,'#fffdf6',q,-2,6,False)+f'<g transform="rotate(-2 550 314)">{T(550,348,118,"aniversário!","Brush",INK)}</g>'
    # polaroid
    s+=f'<g transform="rotate(-4 540 700)" filter="url(#sg)"><rect x="265" y="410" width="550" height="600" fill="#fff"/></g><g transform="rotate(-4 540 700)"><rect x="295" y="440" width="490" height="440" fill="#A9CFE0"/><svg x="295" y="440" width="490" height="440">{pessoa(245,230,.95)}</svg>{T(540,965,66,nome,"Itim",INK)}</g>'
    s+=f'<rect x="455" y="372" width="180" height="54" fill="{C["m"]}" opacity=".88" transform="rotate(-9 545 398)"/><rect x="455" y="372" width="180" height="54" fill="url(#pt)" transform="rotate(-9 545 398)"/>'
    st='stroke="#fff" stroke-width="14" paint-order="stroke" filter="url(#sm)"'; sth='stroke="#fff" stroke-width="18" paint-order="stroke" filter="url(#sm)"'
    s+=star(160,520,66,C['m'],-12,ex=st)+heart(930,520,130,C['v'],12,sth)+star(900,985,54,C['a'],15,ex=st)+cross(165,770,125,C['r'],-8,sth)
    s+=f'<g fill="none" stroke="{INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M105 640q22 -28 44 0t44 0t44 0"/><path d="M870 690l34 -22m-30 60l42 4m-48 32l34 26"/><path d="M60 455l26 18m-6 -52l14 28"/></g>'
    s+=torn(150,1040,780,150,'#fffdf6',q,1,6,False)+T(540,1102,34,'Que Deus continue escrevendo histórias lindas','Fredoka',INK,w=500)+T(540,1150,34,'na sua vida. Conte sempre com a gente!','Fredoka',INK,w=500)
    s+=T(540,1303,56,'com carinho, Equipe EJC','Brush','#fff'); return s+grao(.10)

def doodle(nome):
    q=random.Random(3); s='<rect width="1080" height="1350" fill="#FFF6E3"/>'
    s+=f'<path d="M0 0H470C500 150 380 160 330 250C270 350 130 300 0 390Z" fill="{C["a"]}"/><path d="M1080 0V430C960 420 960 300 850 270C740 240 700 120 740 0Z" fill="{C["m"]}"/><path d="M0 1350V960C120 940 170 1060 280 1090C400 1125 380 1250 470 1350Z" fill="{C["g"]}"/><path d="M1080 1350V930C960 960 960 1070 850 1100C730 1135 700 1240 640 1350Z" fill="{C["l"]}"/><path d="M0 560C90 560 120 690 0 740Z" fill="{C["r"]}"/><path d="M1080 600C980 590 960 730 1080 790Z" fill="{C["v"]}"/>'
    s+=T(540,165,128,'Hoje é o','Bagel',INK,ex='stroke="#FFF6E3" stroke-width="26" paint-order="stroke" stroke-linejoin="round"')+T(540,300,150,'seu dia!','Bagel',C['v'],ex='stroke="#FFF6E3" stroke-width="26" paint-order="stroke" stroke-linejoin="round"')
    for i in range(18):
        an=math.radians(i*20); s+=f'<circle cx="{540+292*math.cos(an):.1f}" cy="{655+292*math.sin(an):.1f}" r="56" fill="{CL[i%6]}"/>'
    s+=f'<circle cx="540" cy="655" r="292" fill="#fff"/><circle cx="540" cy="655" r="268" fill="#A9CFE0"/><clipPath id="cc"><circle cx="540" cy="655" r="268"/></clipPath><g clip-path="url(#cc)">{pessoa(540,690,1.05)}</g>'
    s+=f'<g transform="rotate(-2 540 1032)"><rect x="170" y="968" width="740" height="128" rx="64" fill="{INK}"/><rect x="170" y="968" width="740" height="128" rx="64" fill="none"/>{T(540,1056,74,nome,"Fredoka","#fff",w=600)}</g>'
    s+=T(540,1165,40,'Que Jesus seja sempre','Fredoka',INK,w=500,ex='stroke="#FFF6E3" stroke-width="14" paint-order="stroke" stroke-linejoin="round"')+T(540,1215,40,'a sua melhor companhia.','Fredoka',INK,w=500,ex='stroke="#FFF6E3" stroke-width="14" paint-order="stroke" stroke-linejoin="round"')+T(540,1300,54,'Equipe EJC','Brush',C['r'],ex='stroke="#FFF6E3" stroke-width="14" paint-order="stroke"')
    d='stroke="#1E2440" stroke-width="7" stroke-linejoin="round"'
    s+=star(120,130,58,C['m'],-10,ex=d)+heart(955,140,110,C['v'],14,'stroke="#1E2440" stroke-width="7"')+cross(115,1210,140,'#fff',-10,'stroke="#1E2440" stroke-width="6"')+star(960,1230,60,'#fff',12,ex=d)+heart(130,480,84,C['l'],-14,'stroke="#1E2440" stroke-width="8"')+star(965,515,38,C['a'],8,ex=d)
    s+=f'<g fill="none" stroke="{INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M820 95l22 -26m16 44l34 -4m-46 30l26 22"/><path d="M95 850q24 -34 48 0t48 0"/><path d="M905 860q18 -26 36 0t36 0"/><path d="M225 1240l30 -18m-20 52l36 4"/><path d="M800 1255q18 -26 36 0t36 0"/></g>'
    for _ in range(46):
        x,y=q.uniform(20,1060),q.uniform(330,1000)
        if math.hypot(x-540,y-655)>375 and y<940 and all(math.hypot(x-a,y-b)>75 for a,b in ((130,480),(965,515),(140,850),(940,860),(40,650),(1040,695),(120,130))): s+=f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{q.uniform(5,10):.1f}" fill="{q.choice(CL)}"/>'
    return s

def retro(nome):
    P=['#F4E3C1','#F9C74F','#F58220','#E5383B','#8C2F39']; s='<rect width="1080" height="1350" fill="#17616B"/>'
    for i in range(24):
        a0,a1=math.radians(i*15),math.radians(i*15+7.5); s+=f'<path d="M540 640L{540+1300*math.cos(a0):.0f} {640+1300*math.sin(a0):.0f}L{540+1300*math.cos(a1):.0f} {640+1300*math.sin(a1):.0f}Z" fill="#1E7580"/>'
    arc=lambda r,c:f'<path d="M{540-r} 1130V{620}A{r} {r} 0 0 1 {540+r} 620V1130Z" fill="{c}"/>'
    for r,c in zip([430,384,338,292],[P[4],P[3],P[2],P[1]]): s+=arc(r,c)
    s+=arc(246,P[0])+arc(226,'#A9CFE0')+f'<clipPath id="ca"><path d="M314 1130V620A226 226 0 0 1 766 620V1130Z"/></clipPath><g clip-path="url(#ca)">{pessoa(540,745,1.05)}</g>'
    for k,(c,y) in enumerate(zip([P[1],P[2],P[3],P[0]],[965,999,1033,1067])):
        s+=f'<path d="M0 {y+40}C180 {y-50} 330 {y-30} 540 {y+10}S900 {y+70} 1080 {y-20}V1350H0Z" fill="{c}"/>'
    s+=T(546,176,158,'Parabéns!','Shri','#8C2F39')+T(540,168,158,'Parabéns!','Shri',P[1])
    s+=T(540,1196,84,nome,'Chango','#8C2F39')+T(540,1258,36,'Mais um ano para viver, sonhar e caminhar com Cristo.','Fredoka','#4A2A22',w=500)+T(540,1318,44,'Equipe EJC','Shri',P[3])
    def flor(x,y,e,c): return f'<g transform="translate({x},{y}) scale({e})">'+''.join(f'<circle cx="{34*math.cos(math.radians(72*i-90)):.1f}" cy="{34*math.sin(math.radians(72*i-90)):.1f}" r="25" fill="{c}"/>' for i in range(5))+f'<circle r="18" fill="{P[1]}"/></g>'
    s+=flor(88,300,1.15,P[0])+flor(995,330,1.35,P[0])+flor(56,860,.95,P[2])+flor(1030,900,1,P[2])+star(170,225,26,P[1],8,4,.3)+star(905,235,30,P[1],0,4,.3)+star(65,560,24,P[0],0,4,.3)+star(1015,600,28,P[0],0,4,.3)
    return s+grao(.16)

def noite(nomes):
    q=random.Random(11); s='<rect width="1080" height="1350" fill="#131838"/><g filter="url(#blur)" opacity=".85"><circle cx="80" cy="140" r="300" fill="#7B3FE4"/><circle cx="1020" cy="260" r="280" fill="#1FA8E0"/><circle cx="60" cy="1200" r="280" fill="#E5383B"/><circle cx="1040" cy="1180" r="320" fill="#F58220"/></g>'
    for _ in range(170):
        x,y=q.uniform(0,1080),q.uniform(0,1350)
        if 110<x<970 and 130<y<1310: continue
        c=q.choice(CL+['#fff']); r=q.uniform(0,360); t=q.random()
        s+=(f'<rect x="{x:.0f}" y="{y:.0f}" width="22" height="11" rx="3" fill="{c}" transform="rotate({r:.0f} {x:.0f} {y:.0f})"/>' if t<.5 else f'<circle cx="{x:.0f}" cy="{y:.0f}" r="8" fill="{c}"/>' if t<.8 else f'<path d="M{x:.0f} {y:.0f}q12 -16 24 0t24 0" fill="none" stroke="{c}" stroke-width="6" stroke-linecap="round" transform="rotate({r:.0f} {x:.0f} {y:.0f})"/>')
    s+=T(540,300,196,'FELIZ','Bagel','#fff')+T(540,428,128,'aniversário!','Brush',C['m'])
    s+=f'<rect x="120" y="500" width="840" height="400" rx="56" fill="#fff"/>'
    ls=nomes; t={1:104,2:92,3:80}[len(ls)]; gap=t*1.32; y0=700-gap*(len(ls)-1)/2+t*.35
    for i,n in enumerate(ls): s+=T(540,y0+i*gap,t,n,'Fredoka','#131838',w=600)
    def balao(x,y,e,c,rot): return f'<g transform="translate({x},{y}) rotate({rot}) scale({e})"><path d="M0 92Q14 170 -8 250" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="4"/><path d="M0 -95C62 -95 82 -45 78 0C72 48 28 84 0 92C-28 84 -72 48 -78 0C-82 -45 -62 -95 0 -95Z" fill="{c}"/><path d="M-11 104L0 90L11 104Z" fill="{c}"/><path d="M-46 -30C-42 -56 -28 -68 -14 -72" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="10" stroke-linecap="round"/></g>'
    s+=balao(120,520,1.05,C['v'],-10)+balao(60,690,.85,C['m'],-4)+balao(965,480,1.1,C['a'],10)+balao(1030,660,.85,C['g'],4)
    s+=T(540,1000,46,'Que a alegria de Cristo ilumine','Fredoka','#fff',w=500)+T(540,1058,46,'cada passo do seu novo ano.','Fredoka','#fff',w=500)+cross(540,1140,70,C['m'])+T(540,1262,62,'Equipe EJC','Brush','#fff')
    return s
