# sheet.py <version dir> <shot>: up to 20 frames of a shot on one page, each marked with its tick from the cut. The cut is framed in yellow.
import sys, json, os; from PIL import Image, ImageDraw
out, shot = sys.argv[1:]; T = json.load(open(f'{out}/{shot}.json'))['ticks']; W, H, N = 640, 360, 4
want = [-46, -30, -16, -8, -4, -2, 0, 2, 4, 6, 10, 16, 24, 32, 42, 54, 70, 86, 104, 120] if T[-1] > 60 else [-24, -16, -12, -8, -5, -3, -2, -1.5, -1, -.5, 0, .5, 1, 2, 3, 5, 9, 16, 28, 48]
F = [(T.index(t), t) for t in want if t in T]; im = Image.new('RGB', (W * N, H * -(-len(F) // N)))
for n, (i, t) in enumerate(F):
    p = Image.open(f'{out}/{shot}/{i:04d}.jpg').convert('RGB').resize((W, H)); d = ImageDraw.Draw(p); d.rectangle((0, 0, 74, 16), fill='black'); d.text((4, 3), f'tick {t:+g}', fill='yellow')
    if t == 0: d.rectangle((0, 0, W - 1, H - 1), outline='yellow', width=4)
    im.paste(p, (n % N * W, n // N * H))
os.makedirs(f'{out}/sheets', exist_ok=True); im.save(f'{out}/sheets/{shot}.jpg', quality=82)
