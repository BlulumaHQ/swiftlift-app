"""Open pages/<id>/A.html and B.html in the local browser, with pictures and fonts served from this machine.
usage: python3 preview-desk/look.py <projectId> [A|B]   pictures: /home/claude/desk/img/<file name as in storage>"""
import asyncio, glob, os, re, subprocess, sys
from playwright.async_api import async_playwright
PID, ONLY = sys.argv[1], sys.argv[2:]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG, OUT, FONT = '/home/claude/desk/img', '/home/claude/desk/shots', '/home/claude/desk/fonts'
for d in (IMG, OUT, FONT): os.makedirs(d, exist_ok=True)

def font_css(url):
    """Google Fonts are not reachable here; the same families come from npm (@fontsource)."""
    css = []
    for fam in re.findall(r'family=([^:&]+)', url):
        name = fam.replace('+', ' '); slug = name.lower().replace(' ', '-')
        d = f'{FONT}/node_modules/@fontsource/{slug}'
        if not os.path.isdir(d):
            subprocess.run(['npm', 'i', '--silent', '--ignore-scripts', '--prefix', FONT, f'@fontsource/{slug}'], capture_output=True)
        for f in sorted(glob.glob(f'{d}/files/{slug}-latin-*-*.woff2')):
            m = re.search(r'latin-(\d+)-(normal|italic)\.woff2$', f)
            if m: css.append(f"@font-face{{font-family:'{name}';font-weight:{m[1]};font-style:{m[2]};src:url(https://fonts.gstatic.com/local{f}) format('woff2')}}")
        if not css: print('FONT not found locally:', name)
    return '\n'.join(css)

CHECK = """()=>{const o=[],vw=document.documentElement.clientWidth;
if(document.documentElement.scrollWidth>vw+1)o.push('page is wider than the screen: '+document.documentElement.scrollWidth);
document.querySelectorAll('img').forEach(i=>{const r=i.getBoundingClientRect();if(r.width<2)return;if(!i.naturalWidth)o.push('broken picture '+i.currentSrc.split('/').pop());else if(getComputedStyle(i).objectFit!='cover'&&r.width>i.naturalWidth*1.25)o.push('picture stretched '+i.currentSrc.split('/').pop()+' '+i.naturalWidth+'px shown at '+Math.round(r.width));if(getComputedStyle(i).objectFit=='fill'&&Math.abs(r.width/r.height-i.naturalWidth/i.naturalHeight)>.06*i.naturalWidth/i.naturalHeight)o.push('picture squashed '+i.currentSrc.split('/').pop())});
document.querySelectorAll('h1,h2,h3,p,a,button,li,span,td').forEach(e=>{if(!e.offsetParent||!e.textContent.trim())return;const r=e.getBoundingClientRect(),s=getComputedStyle(e);if(r.width&&r.right>vw+2&&s.position!='absolute'&&!e.closest('[class*=slide],[class*=track]'))o.push('runs off the right edge: '+e.textContent.trim().slice(0,40));if([...e.childNodes].some(n=>n.nodeType==3&&n.textContent.trim())&&parseFloat(s.fontSize)<13)o.push('text '+s.fontSize+': '+e.textContent.trim().slice(0,40));if(e.scrollWidth>e.clientWidth+3&&s.overflow=='hidden')o.push('cut off: '+e.textContent.trim().slice(0,40))});
if(document.querySelectorAll('h1').length!=1)o.push('h1 count '+document.querySelectorAll('h1').length);
return [...new Set(o)].slice(0,25)}"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome' if os.path.exists('/usr/bin/google-chrome') else None)
        async def one(v, w, h):
            c = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1)
            pg = await c.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append('script error: ' + str(e)[:120]))
            async def route(r):
                u = r.request.url
                if u.startswith('file:'): return await r.continue_()
                if 'fonts.googleapis.com' in u: return await r.fulfill(content_type='text/css', body=await asyncio.to_thread(font_css, u), headers={'access-control-allow-origin': '*'})
                if 'fonts.gstatic.com/local' in u: return await r.fulfill(path=u.split('/local', 1)[1], headers={'access-control-allow-origin': '*'})
                f = f"{IMG}/{u.split('?')[0].split('/')[-1]}"
                if os.path.exists(f): return await r.fulfill(path=f)
                errs.append('not downloaded or not allowed: ' + u[:120]); await r.abort()
            await pg.route('**/*', route)
            await pg.goto(f'file://{ROOT}/pages/{PID}/{v}.html?still=1', wait_until='load'); await pg.wait_for_timeout(900)
            n = f"{OUT}/{v}-{'desktop' if w > 600 else 'phone'}"
            await pg.screenshot(path=n + '-first.jpg', type='jpeg', quality=80)
            await pg.screenshot(path=n + '-full.jpg', type='jpeg', quality=70, full_page=True)
            print(f'== {v} {w}px', *(errs + await pg.evaluate(CHECK) or ['no measurable faults']), n + '-first.jpg, -full.jpg', sep='\n  '); await c.close()
        vs = ONLY or [v for v in 'AB' if os.path.exists(f'{ROOT}/pages/{PID}/{v}.html')]
        for v in vs: font_css(''.join(re.findall(r'https://fonts.googleapis.com/[^"\']+', open(f'{ROOT}/pages/{PID}/{v}.html').read())))
        await asyncio.gather(*[one(v, w, h) for v in vs for w, h in ((1440, 900), (390, 844))]); await b.close()
asyncio.run(main())
