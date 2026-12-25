"""python3 preview-desk/unpack.py <saved execute_sql answer of a "files" call> → pictures in /home/claude/desk/img + one contact sheet"""
import base64, json, os, re, sys
from PIL import Image, ImageDraw
OUT = '/home/claude/desk/img'; os.makedirs(OUT, exist_ok=True)
raw = open(sys.argv[1]).read()
names = []
for u, b in re.findall(r'\\*"url\\*":\\*"([^"\\]+)\\*",\\*"b64\\*":\\*"([A-Za-z0-9+/=]+)\\*"', raw):
    p = u.split('/')
    n = p[-1] if p[-2] != 'x' and 'shots/' not in u else p[-2][:8] + '-' + p[-1]
    open(f'{OUT}/{n}', 'wb').write(base64.b64decode(b)); names.append(n)
w, cells = 460, []
for n in names:
    im = Image.open(f'{OUT}/{n}'); s = im.size; im = im.convert('RGBA'); bg = Image.new('RGBA', im.size, '#bbb'); bg.alpha_composite(im); im = bg.convert('RGB'); im.thumbnail((w, 460)); cells.append((n, s, im))
if cells:
    rows = (len(cells) + 2) // 3; sh = Image.new('RGB', (3 * (w + 10), rows * 500), '#fff'); d = ImageDraw.Draw(sh)
    for i, (n, s, im) in enumerate(cells):
        x, y = i % 3 * (w + 10), i // 3 * 500; d.text((x + 4, y + 4), f'{n} {s[0]}x{s[1]}', fill='#000'); sh.paste(im, (x, y + 22))
    sh.save('/home/claude/desk/sheet.jpg', quality=82)
print(names)
