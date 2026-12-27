# cmp.py <version a> <version b>: how alike two films of the same thing are, shot by shot. Equal pictures prove that filming is repeatable.
import sys,os
from PIL import Image,ImageChops,ImageStat
a,b=sys.argv[1:]
for s in sorted(d for d in os.listdir(b) if d!='sheets' and os.path.isdir(f'{b}/{d}')):
    F=sorted(os.listdir(f'{b}/{s}')); W=[]; same=0
    for f in F:
        if open(f'{a}/{s}/{f}','rb').read()==open(f'{b}/{s}/{f}','rb').read(): same+=1; continue
        d=ImageChops.difference(*[Image.open(f'{v}/{s}/{f}').convert('L') for v in(a,b)]); h=d.histogram(); W.append((round(ImageStat.Stat(d).mean[0],4),round(100*sum(h[20:])/sum(h),4),f))
    print(s,len(F),'equal byte for byte',same,'worst of the rest (mean levels, % of pixels off by 20+)',sorted(W)[-3:])
