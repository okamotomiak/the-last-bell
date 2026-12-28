# pair.py <version> <shot>: reference left, <version> right, the eight reference pictures one under the other. Saved as cloud-<shot>.jpg, under 1 MB.
import sys,os
from PIL import Image,ImageDraw
v,s=sys.argv[1:]; W,H=800,450; F=sorted(os.listdir(f'reference/{s}')); T=[-46,-16,-2,0,8,24,48,104]; im=Image.new('RGB',(2*W,H*len(F)))
for r,(f,t) in enumerate(zip(F,T)):
    for c,(d,n) in enumerate((('reference','reference'),(v,'cloud'))):
        p=Image.open(f'{d}/{s}/{f}').convert('RGB').resize((W,H),Image.LANCZOS); q=ImageDraw.Draw(p); q.rectangle((0,0,130,16),fill='black'); q.text((4,3),f'{n}  tick {t:+d}',fill='yellow'); im.paste(p,(c*W,r*H))
for q in range(88,20,-4):
    im.save(f'cloud-{s}.jpg',quality=q,optimize=True)
    if os.path.getsize(f'cloud-{s}.jpg')<950_000: break
print(s,im.size,'quality',q,os.path.getsize(f'cloud-{s}.jpg'))
