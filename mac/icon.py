"""Draws the app icon: a bronze bell on dusk. python3 mac/icon.py writes icon.png and icon.icns."""
import io, os, struct
from PIL import Image, ImageDraw, ImageFilter
S, HERE = 2048, os.path.dirname(os.path.abspath(__file__))

def blend(top, bottom, h=S):
    g = Image.new('RGB', (1, h))
    for y in range(h): g.putpixel((0, y), tuple(int(a + (b - a) * y / h) for a, b in zip(top, bottom)))
    return g.resize((S, h))
def side(t):  # half the bell's width from crown (0) to lip (1)
    return 150 + 150 * min(1, t * 3.2) ** .5 + 70 * t + 190 * t ** 5
box = Image.new('L', (S, S)); ImageDraw.Draw(box).rounded_rectangle((200, 200, S - 200, S - 200), 370, fill=255)
art = blend((44, 58, 84), (226, 142, 74)).convert('RGBA'); d = ImageDraw.Draw(art)
glow = Image.new('RGBA', (S, S)); ImageDraw.Draw(glow).ellipse((474, 620, 1574, 1720), fill=(255, 214, 140, 150)); art.alpha_composite(glow.filter(ImageFilter.GaussianBlur(170)))
d = ImageDraw.Draw(art); wall = 1560
d.rectangle((0, wall, S, S), fill=(32, 30, 36))
for x in range(200, S, 236): d.rectangle((x, wall - 110, x + 130, wall), fill=(32, 30, 36))
d.rectangle((430, 470, S - 430, 560), fill=(58, 40, 28)); d.rectangle((430, 470, S - 430, 492), fill=(104, 74, 48))  # the beam
for x in (500, S - 580): d.rectangle((x, 470, x + 80, wall), fill=(46, 32, 24)); d.rectangle((x, 470, x + 16, wall), fill=(92, 64, 42))
top, low, m = 640, 1330, S // 2
d.rounded_rectangle((m - 62, 545, m + 62, 690), 40, outline=(120, 80, 34), width=34)
d.ellipse((m - 88, low - 30, m + 88, low + 146), fill=(92, 58, 24))
shape = Image.new('L', (S, S)); pts = [(side(i / 80), top + (low - top) * i / 80) for i in range(81)]
sd = ImageDraw.Draw(shape); sd.polygon([(m - w, y) for w, y in pts] + [(m + w, y) for w, y in reversed(pts)], fill=255); sd.ellipse((m - 200, top - 52, m + 200, top + 110), fill=255); w = pts[-1][0]; sd.rounded_rectangle((m - w - 14, low - 44, m + w + 14, low + 34), 38, fill=255)
bronze = Image.new('RGB', (S, 1))
for x in range(S):
    t = max(0, min(1, (x - m + 560) / 1120)); k = max(0, 1 - abs(t - .34) / .34) ** 1.6; bronze.putpixel((x, 0), tuple(int(a + (b - a) * k) for a, b in zip((112, 66, 24), (255, 216, 128))))
art.paste(bronze.resize((S, S)), (0, 0), shape)
line = Image.new('RGBA', (S, S)); ld = ImageDraw.Draw(line)
for y in (800, 836, 1200): ld.rectangle((0, y, S, y + 14), fill=(70, 38, 12, 150)); ld.rectangle((0, y + 14, S, y + 22), fill=(255, 232, 170, 90))
art.paste(Image.alpha_composite(art, line), (0, 0), shape)
icon = Image.new('RGBA', (S, S)); icon.paste(art, (0, 0), box)
png = lambda n: (lambda b: (icon.resize((n, n), Image.LANCZOS).save(b, 'PNG', optimize=True), b.getvalue())[1])(io.BytesIO())
open(os.path.join(HERE, 'icon.png'), 'wb').write(png(256))
parts = b''.join(k + struct.pack('>I', len(p) + 8) + p for k, p in ((k, png(n)) for k, n in ((b'icp4', 16), (b'icp5', 32), (b'ic07', 128), (b'ic08', 256), (b'ic09', 512), (b'ic10', 1024), (b'ic11', 32), (b'ic12', 64), (b'ic13', 256), (b'ic14', 512))))
open(os.path.join(HERE, 'icon.icns'), 'wb').write(b'icns' + struct.pack('>I', len(parts) + 8) + parts)
