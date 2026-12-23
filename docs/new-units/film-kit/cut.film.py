import json,subprocess,sys,os,numpy as np
from PIL import Image,ImageDraw,ImageFont
# cut.film.py gore|move <film dir> <game's public dir> <out.mp4>
KIND,F,G,OUT=sys.argv[1:5]; SP=F.rstrip('/')+'/'; SR=48000; FPS=30
order={'gore':['s0','s1','s2','s3','s4','s6','s5','s7','s8','s9','r6','r7','r8','r3','r1','r0'],'units':'dwalk dram dkneel ddeath zrun zclimb zmaul zdeath garm gleg gcrawl'.split()}.get(KIND,'march spear knight shields archer orcbow crossbow shamble maul orcs brawl troll ladder wallside wallin dogrun dogbite bearrun bearhit'.split())
def card(name,a,b,src):
    im=Image.open(src).convert('RGB').crop((0,0,1024,576)).resize((1280,720)); im=Image.blend(im,Image.new('RGB',im.size,(12,8,8)),.72); d=ImageDraw.Draw(im)
    f=lambda s:ImageFont.truetype(os.environ.get('FONT','DejaVuSerif.ttf'),s)
    d.text((640,320),a,font=f(58),fill='#f6ead0',anchor='mm'); d.text((640,392),b,font=f(26),fill='#e3cfa8',anchor='mm'); im.save(SP+name,quality=95)
if KIND=='gore': card('t1.jpg','Gore effects','Only when blood is turned on',SP+'s5/0100.jpg'); card('t2.jpg','In real sieges','The same traps players can build',SP+'r0/0100.jpg')
elif KIND=='units': card('t1.jpg','The great beasts','Dornak, zombie bear and golem',SP+'dwalk/0040.jpg')
else: card('t1.jpg','How everyone moves','Real battles, every kind of fighter',SP+'march/0040.jpg')
lst=[];t=0;ev=[]
def add(p,n=1):
    global t
    lst.extend([p]*n); t+=n
add(SP+'t1.jpg',54)
for s in order:
    if s=='r6': add(SP+'t2.jpg',45)
    d=json.load(open(SP+f'{s}.json'))
    for x in d['log']: ev.append((t+x['f'],x))
    for i in range(d['n']): add(SP+f'{s}/{i:04d}.jpg')
    add(lst[-1],14)
buf=np.zeros((t*SR//FPS+SR,2),np.float32); cache={}
for f,x in ev:
    if x['u'] not in cache: cache[x['u']]=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f"{G}/sfx/{x['u']}",'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,np.float32)
    a=cache[x['u']]; a=np.interp(np.arange(0,len(a)-1,x['r']),np.arange(len(a)),a)*x['g']; o=int(f*SR/FPS); a=a[:len(buf)-o]; p=(x['p']+1)*np.pi/4
    buf[o:o+len(a),0]+=a*np.cos(p)*1.2; buf[o:o+len(a),1]+=a*np.sin(p)*1.2
buf=np.tanh(buf*1.3); buf[:t*SR//FPS].astype(np.float32).tofile(SP+'mix.f32')
ff=subprocess.Popen(['ffmpeg','-v','error','-y','-f','image2pipe','-c:v','mjpeg','-r','30','-i','-','-f','f32le','-ar',str(SR),'-ac','2','-i',SP+'mix.f32','-c:v','libx264','-vf','scale=in_range=full:out_range=tv,format=yuv420p','-profile:v','main','-color_range','tv','-b:v','3300k','-maxrate','5200k','-bufsize','12000k','-preset','medium','-c:a','aac','-b:a','192k','-shortest','-movflags','+faststart',OUT],stdin=subprocess.PIPE)
for p in lst: ff.stdin.write(open(p,'rb').read())
ff.stdin.close(); ff.wait(); print(t/FPS,'s',len(ev),'sounds','peak',float(abs(buf).max()))
