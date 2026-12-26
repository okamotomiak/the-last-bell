# python3 tiles.py sheet.png : cuts the squares of the sheet of textures (1024 pixels wide) into tiles/
import os, sys, numpy as np
from PIL import Image
os.makedirs('tiles', exist_ok=True); im = Image.open(sys.argv[1]).convert('RGB'); K = 4
def cut(n, x0, y0, x1, y1, k=K): im.crop((x0, y0, x1, y1)).resize(((x1-x0)*k, (y1-y0)*k), 1).save(f'tiles/{n}.png')
def planks(n, x, w, rows): # planks one over the other without the gaps between them
    h = min(b-a for a, b in rows); out = Image.new('RGB', (w*K, h*K*len(rows)))
    for i, (a, b) in enumerate(rows): out.paste(im.crop((x, a, x+w, a+h)).resize((w*K, h*K), 1), (0, i*h*K))
    out.save(f'tiles/{n}.png')
# sixteen stones, each on its own
A, B, C = (26, 52), (521, 52), (768, 52)
S = [(A, 75,1,134,32), (A, 138,1,195,32), (A, 38,38,104,68), (A, 109,38,178,69), (A, 16,74,80,106), (A, 84,74,146,105), (A, 150,74,218,106), (A, 41,111,110,143), (A, 115,111,185,143), (A, 7,147,77,179), (A, 81,147,150,179), (A, 155,147,222,179), (A, 38,183,112,215), (B, 97,148,152,180), (B, 60,1,134,33), (C, 92,3,161,50)]
o = Image.new('RGB', (4*280, 4*140)); mean = np.mean([np.asarray(im.crop((x+a, y+b, x+c, y+d))).reshape(-1, 3).mean(0) for (x, y), a, b, c, d in S], 0)
for i, ((x, y), a, b, c, d) in enumerate(S):
    q = np.asarray(im.crop((x+a+1, y+b+1, x+c-1, y+d-1)).resize((280, 140), 1), np.float32); q *= (mean / q.reshape(-1, 3).mean(0)) ** .6; o.paste(Image.fromarray(np.uint8(np.clip(q, 0, 255))), ((i % 4)*280, (i//4)*140))
o.save('tiles/stone.png')
planks('oak', 28, 226, [(300, 346), (352, 398), (404, 450), (457, 503)]); planks('black', 275, 226, [(300, 346), (353, 399), (405, 451), (458, 504)]); planks('wheel', 770, 226, [(300, 346), (352, 398), (405, 451), (458, 504)])
cut('iron', 90, 552, 190, 638); cut('iron2', 34, 656, 78, 744); cut('hide', 30, 786, 254, 994); cut('hide1', 150, 790, 250, 860); cut('coal', 332, 810, 455, 965); cut('grime', 772, 785, 995, 994); cut('mortar', 590, 118, 625, 200)
for n in ('stone','oak','black','wheel','iron','hide','coal','grime','mortar'): print(n, np.asarray(Image.open(f'tiles/{n}.png')).reshape(-1,3).mean(0).round())
