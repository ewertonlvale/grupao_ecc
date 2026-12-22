exec(open('base.py',encoding='utf8').read())
import os
os.makedirs('ejc',exist_ok=True)
W="M0 1005C180 915 330 935 540 975S900 1035 1080 945V1350H0Z"
M={'doodle':'<circle cx="540" cy="655" r="268" fill="#fff"/>',
 'retro':f'<mask id="k"><rect width="1080" height="1350" fill="#fff"/><path d="{W}" fill="#000"/></mask><path mask="url(#k)" d="M314 1130V620A226 226 0 0 1 766 620V1130Z" fill="#fff"/>'}
svg=lambda s:f'<style>{FONTS}body{{margin:0;background:transparent}}</style><svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">{DEFS}{s}</svg>'
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(viewport={'width':1080,'height':1350})
    for n,s in (('colagem',colagem('')),('doodle',doodle('')),('retro',retro('')),('noite',noite(['']))):
        g.set_content(svg(s)); g.evaluate("Promise.all([...document.fonts].map(f=>f.load()))"); g.wait_for_timeout(300); g.screenshot(path=f'ejc/{n}.jpg',type='jpeg',quality=90)
    for n,s in M.items(): g.set_content(svg(s)); g.screenshot(path=f'ejc/{n}_mascara.png',omit_background=True)
    b.close()
