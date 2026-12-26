# python3 tiles.py sheet.png : cuts the squares of a sheet of textures, 1024 pixels wide, into tiles/
import os, sys
from PIL import Image
os.makedirs('tiles', exist_ok=True); im = Image.open(sys.argv[1]).convert('RGB')
def cut(n, x0, y0, x1, y1, k=4): im.crop((x0, y0, x1, y1)).resize(((x1-x0)*k, (y1-y0)*k), 1).save(f'tiles/{n}.png')
# planks one over the other without their gaps
def planks(n, x, rows):
    h = min(b-a for a, b in rows); out = Image.new('RGB', (236*4, h*4*len(rows)))
    for i, (a, b) in enumerate(rows): out.paste(im.crop((x, a, x+236, a+h)).resize((236*4, h*4), 1), (0, i*h*4))
    out.save(f'tiles/{n}.png')
planks('oak', 15, [(60, 110), (123, 173), (184, 232), (243, 293)]); planks('spoke', 773, [(60, 110), (121, 171), (184, 232), (242, 292)])
cut('end', 588, 62, 690, 168); cut('iron', 15, 326, 251, 562); cut('ash', 15, 861, 251, 996); cut('grime', 773, 861, 1009, 996); cut('steel', 780, 680, 845, 696); cut('feather', 560, 872, 740, 898); cut('rope', 20, 690, 240, 700)
import numpy as np
for n in ('oak','spoke','iron','rope','steel','grime'): print(n, np.asarray(Image.open(f'tiles/{n}.png')).reshape(-1,3).mean(0).round())
