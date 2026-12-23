"""/usr/bin/python3 art/gait/gait.py <folders with the .bvh files named in TAKES>   (needs numpy and scipy)

Turns recordings from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu, free for commercial use, credit asked)
into the strides that people play. Writes src/game/view/gait-data.ts.
Recorded: hips, legs, trunk, head, arms. Authored: feet held on the ground, toe bend, collarbones, posture reset, and left and right
evened out (averaged with the clip's own mirror image half a stride later, which also closes the loop). The uneven clips, where one
side is meant to differ, keep their sides and only have the loop closed."""
import base64,os,sys,numpy as np
from scipy.spatial.transform import Rotation as R
import retarget as r
N,HARM=32,9
NAMES=['pelvis','spine1','spine2','chest','neck','head','clavR','clavL','uaR','uaL','faR','faL','haR','haL','thR','thL','ftR','ftL','toR','toL']
other=lambda s:s[:-1]+dict(R='L',L='R')[s[-1]] if s[-1] in 'RL' else s
flip=lambda q:R.from_quat(q.as_quat()*[1,-1,-1,1])
def periodic(x):                               # keep the slow parts of the cycle, so nothing jumps where it repeats
  f=np.fft.rfft(x,axis=0); f[HARM+1:]=0; return np.fft.irfft(f,len(x),axis=0)
def smooth(q):
  a=q.as_quat(); s=np.where((a[1:]*a[:-1]).sum(1)<0,-1,1); a[1:]*=np.cumprod(s)[:,None]
  if a[0]@a[-1]<0: raise ValueError('joint turns right round in one stride')
  return R.from_quat(periodic(a))
def cycle(m):
  """One stride from the moment the right boot passes the left, with no net sideways drift."""
  F=r.fk(m['root'],m['Q']); z=(F['ftR']-F['ftL'])[:,2]; up=np.flatnonzero((z[:-1]<0)&(z[1:]>=0)); assert len(up)>1,'no full stride'
  a,b=min(zip(up[:-1],up[1:]),key=lambda ab:sum(np.degrees((m['Q'][s][int(ab[0])].inv()*m['Q'][s][int(ab[1])]).magnitude()) for s in m['Q']))
  n=b-a; w=np.arange(n)/n; root=m['root']; adv=root[b,2]-root[a,2]; gap=(root[b]-root[a])*[1,1,0]
  ro=root[a:b]-gap*w[:,None]; ro[:,2]-=ro[0,2]+adv*w; ro[:,[0,2]]-=ro[:,[0,2]].mean(0)
  Q={s:R.from_quat(r._mix(x[a:b],R.from_quat((x[a:b]*(x[b].inv()*x[a])).as_quat()),w)) for s,x in m['Q'].items()}
  con={s:[c[a:b] for c in m['con'][s]] for s in 'RL'}; return n,adv,ro,Q,con
def even(n,adv,ro,Q,con,both=True):
  t=np.arange(n)/n; h=(np.arange(n)+n/2)%n; i=h.astype(int); f=h-i; j=(i+1)%n
  at=lambda x:x[i]*(1-f)[:,None]+x[j]*f[:,None]; q={}
  if not both: at=lambda x:x*[-1,1,1]           # its own other half: the averages below then change nothing
  for s in Q: o=Q[other(s)]; late=flip(R.from_quat(r._mix(o[i],o[j],f))); q[s]=smooth(R.from_quat(r._mix(Q[s],late,np.full(n,.5 if both else 0.))))
  root=periodic((ro+at(ro)*[-1,1,1])/2); C={s:[con[s][k]&con[other(s)][k][i] for k in(0,1)] for s in 'RL'} if both else con
  # hold each boot on one spot over three strides and keep the middle one
  z=np.concatenate([[0,0,adv]*(t[:,None]+k) for k in range(3)]); r3=np.tile(root,(3,1))+z; q3={s:R.from_quat(np.tile(x.as_quat(),(3,1))) for s,x in q.items()}; F=r.fk(r3,q3); goal={}
  for s in 'RL':
    ball,heel=[np.tile(c,3) for c in C[s]]; g=F['ft'+s]+r._fill(r.plant(F['ft'+s],q3['ft'+s],ball,heel,np.array([0.]),n*adv and 60)); goal[s]=(g-z)[n:2*n]
  if both: goal['R'],goal['L']=[(goal[s]+(goal[o][i]*(1-f)[:,None]+goal[o][j]*f[:,None])*[-1,1,1])/2 for s,o in ('RL','LR')]
  # the lowest point of each boot may not go through the floor
  for s in 'RL':
    low=np.min([(goal[s]+q['ft'+s].apply(p))[:,1] for p in (r.HEEL,r.BALL)],0); goal[s][:,1]+=np.maximum(0,-low)
  return dict(n=n,adv=adv,root=root,foot=goal,Q=q,con=C)
def table(c):                                  # N even steps of root, right ankle, left ankle, then every joint
  t=np.arange(N)*c['n']/N; i=t.astype(int); f=t-i; j=(i+1)%c['n']; lin=lambda x:x[i]*(1-f)[:,None]+x[j]*f[:,None]
  q=[R.from_quat(r._mix(c['Q'][s][i],c['Q'][s][j],f)).as_quat() for s in NAMES]
  return np.concatenate([np.round(np.hstack([lin(c['root']),lin(c['foot']['R']),lin(c['foot']['L'])])*8192),*[np.round(x*32767) for x in q]],1).astype('<i2')
# name: recording, whether left and right should match, and where in it. stand: when the performer stood straight, to take
# out how the markers sat. A stoop that belongs to the walk is measured from there, so it stays.
TAKES=dict(
  walk=('07_01',True,dict(t0=.02,t1=2.6,stand='all')),
  jog=('16_35',True,dict(t0=.02,contact=(.07,1.),stand='all')),
  march=('20_06',True,dict(t0=.02,stand='all')),
  heavy=('17_08',True,dict(t0=1.,t1=4.7,stand='all')),
  shamble=('104_41',False,dict(t0=2.9,t1=5.3,stand=(.3,.8))),
  limp=('91_24',False,dict(t0=26.,t1=28.2,stand=(.5,1.5))),
  hurt=('91_26',False,dict(t0=11.6,t1=14.,stand=(.4,1.2))))
if __name__=='__main__':
  out=[]; path=lambda f:next(q for q in (os.path.join(d,f+'.bvh') for d in sys.argv[1:]) if os.path.exists(q))
  for name,(file,both,k) in TAKES.items():
    c=even(*cycle(r.retarget(path(file),**k)),both); a=table(c); v=c['adv']/c['n']*60
    x=np.concatenate([c['Q'][s].as_quat() for s in NAMES],1); d=np.linalg.norm(np.diff(np.vstack([x,x[:3]]),2,axis=0),axis=1); assert d[-3:].max()<1.2*d[:-3].max(),'the loop jumps'
    for s in 'RL':                             # a planted ankle must run straight back under the body at walking speed
      g=c['foot'][s]; ball=c['con'][s][0]&c['con'][s][1]; vz=np.gradient(np.unwrap(g[:,2]))[ball]; print(name,s,'flat on the ground %d%%, drift %.2f cm'%(100*ball.mean(),100*abs((vz+c['adv']/c['n'])).sum()))
    print(name,'stride %.3f m, %.2f m/s, %d bytes'%(c['adv'],v,a.nbytes)); out.append(f"export const {name.upper()} = {{ stride: {c['adv']:.4f}, speed: {v:.3f}, data: '{base64.b64encode(a.tobytes()).decode()}' }};")
  to=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../src/game/view/gait-data.ts')
  open(to,'w').write('// Generated by art/gait/gait.py from CMU Graphics Lab motion capture (mocap.cs.cmu.edu), takes '+', '.join(t[0] for t in TAKES.values())+'.\n// 32 steps of one stride. Int16: root, right and left ankle (metres x 8192), then 20 joint turns (x 32767).\n'+'\n'.join(out)+'\n'); print('wrote',os.path.getsize(to),'bytes')
