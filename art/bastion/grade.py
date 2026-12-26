# python3 grade.py out/hi_color.png : the wood a shade darker and greyer, the way the old oak in the picture looks. Keeps the first version beside it.
import sys, os, numpy as np; from PIL import Image
f = sys.argv[1]; raw = f[:-4] + '_raw.png'
if not os.path.exists(raw): os.rename(f, raw)
im = np.asarray(Image.open(raw).convert('RGB')); out = np.empty_like(im)
for a in range(0, len(im), 512):
    c = im[a:a+512].astype(np.float32)/255; hi = c.max(2); lo = c.min(2); s = (hi - lo)/np.maximum(hi, .02); w = np.clip((s - .22)/.18, 0, 1)*(c[..., 0] >= c[..., 1])*(c[..., 1] >= c[..., 2])*np.clip((c[..., 1]/np.maximum(c[..., 0], .02) - .55)/.12, 0, 1); w = w[..., None]
    g = c.mean(2, keepdims=True); d = (g + (c - g)*.70)*.80; c = c*(1-w) + d*w
    q = ((c[..., 1] >= c[..., 0]*.985)*(c[..., 1] >= c[..., 2]))[..., None]; g = c.mean(2, keepdims=True); c = np.where(q, (g + (c - g)*.35)*(.90, .87, .84), c)   # stone: grey, not green
    f_ = ((c[..., 1] < c[..., 0]*.48)*(c[..., 0] < .75))[..., None]; c = np.where(f_, c*(.68, .8, .8), c)   # banners: dark cloth
    out[a:a+512] = np.uint8(np.clip(c, 0, 1)*255 + .5)
Image.fromarray(out).save(f, compress_level=1)
