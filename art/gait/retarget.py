"""Recorded human motion (BVH) -> the game's proportions, with planted feet. Units: metres at character scale 1.
World: y up, +z forward, +x the character's left. Same joints as rig.ts."""
import numpy as np
from scipy.spatial.transform import Rotation as R, Slerp
from scipy.ndimage import gaussian_filter1d, median_filter
UA, FA, TH, SHIN = .27, .255, .41, .333
REST = dict(pelvis=(None,(0,0,0)), spine1=('pelvis',(0,.10,0)), spine2=('spine1',(0,.24,0)), chest=('spine2',(0,.37,0)),
  neck=('chest',(0,.50,0)), head=('neck',(0,.58,.01)))
def _limbs():
  for s,x in (('R',-1),('L',1)):
    REST['clav'+s]=('chest',(x*.035,.45,.01)); REST['ua'+s]=('clav'+s,(x*.25,.48,0)); REST['fa'+s]=('ua'+s,(x*.25,.48-UA,0)); REST['ha'+s]=('fa'+s,(x*.25,.48-UA-FA,0))
    REST['th'+s]=('pelvis',(x*.105,.01,0)); REST['sh'+s]=('th'+s,(x*.105,.01-TH,0)); REST['ft'+s]=('sh'+s,(x*.105,.01-TH-SHIN,0)); REST['to'+s]=('ft'+s,(x*.105,.01-TH-SHIN-.085,.125))
_limbs()
SEGS=list(REST); POS={k:np.array(v[1],float) for k,v in REST.items()}
ANKLE=.107                                   # ankle joint above the sole
BALL,HEEL=np.array([0,-ANKLE,.125]),np.array([0,-ANKLE,-.055])
JOINT,UNDER,TIP=np.array([0,-.085,.125]),ANKLE-.085,np.array([0,-(ANKLE-.085),.08])   # boots bend here
SRC=dict(pelvis='Hips',spine1='LowerBack',spine2='Spine',chest='Spine1',neck='Neck1',head='Head')
for s,n in (('R','Right'),('L','Left')):
  SRC.update({'clav'+s:n+'Shoulder','ua'+s:n+'Arm','fa'+s:n+'ForeArm','ha'+s:n+'Hand','th'+s:n+'UpLeg','sh'+s:n+'Leg','ft'+s:n+'Foot'})

def read(path):
  names,parent,off,chan,stack=[],[],[],[],[]; it=iter(open(path)); end=False
  for line in it:
    w=line.split()
    if not w: continue
    if w[0] in('ROOT','JOINT'): names.append(w[1].split(':')[-1]); parent.append(stack[-1] if stack else -1); off.append(None); chan.append([]); cur=len(names)-1
    elif w[0]=='End': end=True
    elif w[0]=='{': stack.append(stack[-1] if end else cur)
    elif w[0]=='}':
      stack.pop(); end=False
    elif w[0]=='OFFSET' and not end: off[cur]=np.array(w[1:4],float)
    elif w[0]=='CHANNELS': chan[cur]=w[2:]
    elif w[0]=='Frames:': n=int(w[1])
    elif w[0]=='Frame' and w[1]=='Time:': dt=float(w[2]); break
  D=np.array([l.split() for l in it if l.strip()],float)[:n]; T=len(D); G,P=[],[]; c=0
  for j in range(len(names)):
    loc=np.repeat(off[j][None],T,0); rot=[]; ang=[]
    for ch in chan[j]:
      if ch.endswith('position'): loc[:,'XYZ'.index(ch[0])]=(0 if parent[j]>=0 else 0)+D[:,c]
      else: rot.append(ch[0]); ang.append(D[:,c])
      c+=1
    q=R.from_euler(''.join(rot),np.stack(ang,1),degrees=True) if rot else R.identity(T)
    if parent[j]<0: G.append(q); P.append(loc)
    else: G.append(G[parent[j]]*q); P.append(P[parent[j]]+G[parent[j]].apply(loc))
  # The files all claim 120 fps. CMU's own pages list these subjects at 60, and at 120 their bodies would drop as fast as free fall.
  fps=60. if path.split('/')[-1][:2] in ('77','79','80') else 1/dt
  return dict(names=names,parent=parent,off=off,G=G,P=P,fps=fps)

def swing(a,b):
  a,b=a/np.linalg.norm(a),b/np.linalg.norm(b); v=np.cross(a,b); n=np.linalg.norm(v)
  return R.identity() if n<1e-8 else R.from_rotvec(v/n*np.arctan2(n,a@b))
def swings(a,b):
  a=a/np.linalg.norm(a,axis=1)[:,None]; b=b/np.linalg.norm(b,axis=1)[:,None]; v=np.cross(a,b); n=np.linalg.norm(v,axis=1); d=(a*b).sum(1)
  return R.from_rotvec(v/np.maximum(n,1e-9)[:,None]*np.arctan2(n,d)[:,None])

def fk(root,Q):
  P={}
  for s in SEGS:
    p,o=REST[s]; P[s]=root.copy() if p is None else P[p]+Q[p].apply(POS[s]-POS[p])
  return P
def ik(Q,P,a,b,la,lb,goal,sign,w=None):
  """Two-bone solve that keeps the bend plane of the performance. sign: which way the joint folds about local x."""
  h=P[a]; d=goal-h; D=np.clip(np.linalg.norm(d,axis=1),.12 if sign>0 else .21,(la+lb)*.9998)   # an elbow folds to about 135 degrees
 
  bend=np.pi-np.arccos(np.clip((la*la+lb*lb-D*D)/(2*la*lb),-1,1))
  rel=Q[a].inv()*Q[b]; now=rel.as_rotvec(); axis=np.repeat([[sign,0,0]],len(h),0)*1.
  lower=Q[a]*R.from_rotvec(axis*bend[:,None]) ; twist=lower.inv()*Q[b]           # keep the forearm's own roll
  tw=np.zeros((len(h),4)); q=twist.as_quat(); tw[:,1]=q[:,1]; tw[:,3]=q[:,3]; tw[np.abs(tw).sum(1)<1e-6,3]=1
  end=Q[a].apply(np.repeat([[0,-la,0]],len(h),0))+lower.apply(np.repeat([[0,-lb,0]],len(h),0))
  fix=swings(end,d); Q[a]=fix*Q[a]; Q[b]=fix*lower*R.from_quat(tw)

def despike(q,most=3.5):
  """Old recordings flick a joint out and back within a frame or two. Replace those frames with the turn between their neighbours."""
  a=q.as_quat()
  for w in (1,2):
    q=R.from_quat(a); n=len(a); i=np.arange(w,n-w); mid=q[i-w]*R.from_rotvec((q[i-w].inv()*q[i+w]).as_rotvec()/2); off=np.degrees((mid.inv()*q[i]).magnitude()); base=median_filter(off,15)
    for k in np.flatnonzero((off>most)&(off>5*base)&(off==np.array([off[max(0,j-w):j+w+1].max() for j in range(len(off))]))): a[i[k]]=mid[k].as_quat()
  return R.from_quat(a)
def runs(m):
  e=np.flatnonzero(np.diff(np.r_[0,m.astype(int),0])); return list(zip(e[::2],e[1::2]))
def yaw(q):
  f=q.apply([0,0,1.]); return np.arctan2(f[...,0],f[...,2])

def retarget(path,t0=0,t1=None,fps=60,ground=True,levels=None,mirror=False,stand=None,gaze=0,smooth=0,feet=True,facing=None,contact=(.055,.42)):
  b=read(path); flat_y=ground or levels is not None; lv=np.array(levels if levels is not None else [0.]); n=b['names']; at=lambda s:n.index(s); f0=int(t0*b['fps']); f1=int((t1 or 1e9)*b['fps']); T=len(b['P'][0]); f1=min(f1,T)
  tk=np.arange(f0,f1-1,b['fps']/fps); i=np.clip(np.round(tk).astype(int),0,T-1)
  child={p:j for j,p in reversed(list(enumerate(b['parent'])))}
  leg=np.linalg.norm(b['off'][at('LeftLeg')])+np.linalg.norm(b['off'][at('LeftFoot')]); k=(TH+SHIN)/leg
  if 'Neck1' not in n: SRC['neck']='Neck'
  P={s:b['P'][at(j)][i]*k for s,j in SRC.items()}; G={s:b['G'][at(j)][i] for s,j in SRC.items()}
  if fps==60: G={s:g if s[:2] in('th','sh','ft') else despike(g) for s,g in G.items()}
  toe={s:b['P'][at(nm+'ToeBase')][i]*k for s,nm in (('R','Right'),('L','Left'))}
  if mirror:                                   # left-handed performer, right-handed soldier
    o_='RL'; sx=lambda p:p*[-1,1,1]; fq=lambda g:R.from_quat(g.as_quat()*[1,-1,-1,1]); sq=lambda s:s[:-1]+o_[1-o_.index(s[-1])] if s[-1] in o_ else s
    P={sq(s):sx(p) for s,p in P.items()}; G={sq(s):fq(g) for s,g in G.items()}; toe={o_[1-o_.index(s)]:sx(p) for s,p in toe.items()}
  # face +z, start at the origin
  hd=yaw(G['pelvis'].mean()) if facing is None else facing
  if facing is None:
    go=P['pelvis'][-1]-P['pelvis'][0]
    if np.hypot(go[0],go[2])>.6: hd=np.arctan2(go[0],go[2])
  turn=R.from_euler('y',-hd); o=P['pelvis'][0]*[1,0,1]
  P={s:turn.apply(p-o) for s,p in P.items()}; toe={s:turn.apply(p-o) for s,p in toe.items()}; G={s:turn*g for s,g in G.items()}
  A={s:R.identity() for s in SEGS}
  for s in 'RL':
    N={'R':'Right','L':'Left'}[s]
    for seg,c in (('ua',N+'ForeArm'),('fa',N+'Hand'),('th',N+'Leg'),('sh',N+'Foot')): A[seg+s]=swing(np.array([0,-1.,0]),b['off'][at(c)] if not mirror else b['off'][at(c.replace('Right','#').replace('Left','Right').replace('#','Left'))]*[-1,1,1])
    A['ha'+s]=A['fa'+s]
  Q={s:G[s]*A[s] for s in SRC}; Q['toR'],Q['toL']=Q['ftR'],Q['ftL']
  # floor and contact, measured on the performer
  low=np.percentile(np.r_[toe['R'][:,1],toe['L'][:,1]],4); con={}
  sp=lambda p:np.linalg.norm(np.gradient(gaussian_filter1d(p,fps/60*1.5,axis=0),1/fps,axis=0),axis=1)
  ankl=np.percentile(np.r_[P['ftR'][:,1],P['ftL'][:,1]],6)
  for s in 'RL':
    ball=(sp(toe[s])<contact[1]) & ((toe[s][:,1]<low+contact[0]) | (not ground)); heel=(sp(P['ft'+s])<contact[1])&((P['ft'+s][:,1]<ankl+contact[0]) | (not ground))
    if levels is not None:                     # on steps, a slow foot only counts as planted when it is at the height of a step
      near=lambda y,z:np.min(np.abs(y[:,None]-z-lv[None]),1)<contact[0]; ball&=near(toe[s][:,1],low); heel&=near(P['ft'+s][:,1],ankl)
    con[s]=[median_filter(x.astype(int),max(3,int(fps/12)|1)).astype(bool) for x in (ball,heel)]
    flat=con[s][0]&con[s][1]; flat=flat if flat.sum()>3 else (P['ft'+s][:,1]<ankl+.03)
    want=R.from_euler('y',yaw(R.from_quat(swings(np.repeat([[0,0,1.]],len(i),0),(toe[s]-P['ft'+s])*[1,0,1]).as_quat())))
    A['ft'+s]=(G['ft'+s][flat].inv()*want[flat]).mean(); Q['ft'+s]=G['ft'+s]*A['ft'+s]
  # Old recordings lose foot markers now and then. Bridge any ankle pose a person cannot reach, or that spins too fast.
  for s in 'RL':
    rel=Q['sh'+s].inv()*Q['ft'+s]; bad=np.degrees(rel.magnitude())>68; bad|=np.r_[False,np.degrees((rel[:-1].inv()*rel[1:]).magnitude())>22*60/fps]
    if bad.any() and not bad.all():
      bad=np.convolve(bad,np.ones(9),'same')>0; ok=np.flatnonzero(~bad); Q['ft'+s]=Q['sh'+s]*Slerp(ok,rel[ok])(np.clip(np.arange(len(rel)),ok[0],ok[-1])); print('  bridged',int(bad.sum()),'bad foot frames on side',s,path[-9:])
  Q['toR'],Q['toL']=Q['ftR'],Q['ftL']
  root=P['pelvis'].copy()
  # Markers sit differently on every performer. Take that fixed tilt out, using a moment of upright standing or the average of a walk.
  if stand is not None:
    if stand=='all': U={s:Q[s] for s in SEGS}
    else:
      j=np.clip(np.arange(int(stand[0]*b['fps']),int(stand[1]*b['fps'])),0,T-1); U={s:turn*b['G'][at(SRC[s])][j] for s in ('pelvis','spine1','spine2','chest','neck','head')}
    for s_,aim in dict(pelvis=3,spine1=3,spine2=3,chest=3,neck=9,head=3).items():
      u=U[s_]; f=u.apply([0,0,1.]); tilt=np.degrees(np.median(np.arctan2(-f[:,1],np.hypot(f[:,0],f[:,2])))); Q[s_]=Q[s_]*R.from_euler('x',aim-tilt,degrees=True)
  if gaze: Q['head']=Q['head']*R.from_euler('x',-gaze,degrees=True); Q['neck']=Q['neck']*R.from_euler('x',-gaze*.4,degrees=True)
  # CMU has no collarbone channel. Add the share of arm lift and reach that a shoulder girdle normally takes.
  for s,x in (('R',-1),('L',1)):
    d=Q['chest'].inv().apply(Q['ua'+s].apply([0,-1.,0])); lift=np.degrees(np.arccos(np.clip(-d[:,1],-1,1))); out=np.clip((lift-30)/120,0,1)
    up=np.radians(16)*out; fwd=np.radians(12)*d[:,2]*np.clip(lift/90,0,1); back=np.radians(9)*np.clip(d[:,0]*-x,0,1)
    Q['clav'+s]=Q['chest']*R.from_euler('zy',np.c_[x*gaussian_filter1d(up,2),-x*gaussian_filter1d(fwd+back,2)])
  F=fk(root,Q)
  if ground:                                   # one height for the whole take, from the planted feet
    h=[(F['ft'+s]+Q['ft'+s].apply(BALL))[con[s][0],1] for s in 'RL']; root[:,1]-=np.median(np.concatenate(h))
  elif levels is not None:                     # the flat part before the steps sets the floor
    h=[(F['ft'+s]+Q['ft'+s].apply(BALL))[(con[s][0])&(toe[s][:,1]<np.percentile(toe[s][:,1],5)+.05),1] for s in 'RL']; root[:,1]-=np.median(np.concatenate(h))
  if smooth: root=gaussian_filter1d(root,smooth,axis=0)
  F=fk(root,Q); goal={}
  if feet:
    for s in 'RL':
      q=Q['ft'+s]; ball,heel=con[s]
      flat=gaussian_filter1d((ball&heel).astype(float),fps/40)
      if flat_y: q=R.from_quat(_mix(q,R.from_euler('y',yaw(q)),flat)); Q['ft'+s]=q
      fix=plant(F['ft'+s],q,ball,heel,lv if flat_y else None,fps)
      down=np.arcsin(np.clip(-q.apply([0,0,1.])[:,1],-1,1)); on=np.maximum(gaussian_filter1d(ball.astype(float),fps/45),np.clip((low+.11-toe[s][:,1])/.07,0,1)); Q['to'+s]=q*R.from_euler('x',-np.clip(down,0,.95)*on)
      goal[s]=F['ft'+s]+_fill(fix)
      if ground:                               # nothing below the floor
        lowest=np.minimum(np.minimum(q.apply(JOINT)[:,1]-UNDER,q.apply(HEEL)[:,1]),q.apply(JOINT)[:,1]+Q['to'+s].apply(TIP)[:,1])+goal[s][:,1]; goal[s][:,1]+=np.maximum(0,-lowest)
    hip={s:root+Q['pelvis'].apply(POS['th'+s]) for s in 'RL'}; L=(TH+SHIN)*.9992
    drop=np.zeros(len(i))
    for s in 'RL':
      d=goal[s]-hip[s]; drop=np.minimum(drop,np.sqrt(np.maximum(.01,L*L-d[:,0]**2-d[:,2]**2))+d[:,1]) if False else np.minimum(drop,goal[s][:,1]+np.sqrt(np.maximum(.01,L*L-d[:,0]**2-d[:,2]**2))-hip[s][:,1])
    root[:,1]+=np.minimum(drop,gaussian_filter1d(drop,fps/25)); F=fk(root,Q)
    for s in 'RL': ik(Q,F,'th'+s,'sh'+s,TH,SHIN,goal[s],1)
  return dict(root=root,Q=Q,con=con,goal=goal,fps=fps,scale=k,src=dict(P=P,toe=toe))

def plant(P,q,ball,heel,lv,fps):
  """Correction per frame that holds the touching part of a boot on one spot. NaN where the foot is in the air."""
  fix=np.full((len(P),3),np.nan)
  for x,y in runs(ball|heel):
    if y-x<fps*.06: continue
    off=[HEEL if heel[t] and not ball[t] else JOINT if ball[t] and not heel[t] else None for t in range(x,y)]
    c=np.zeros((y-x,3)); piv=None; anchor=None
    for m,t in enumerate(range(x,y)):
      use=off[m] if off[m] is not None else (piv if piv is not None else BALL)
      raw=P[t]+q[t].apply(use)
      if piv is None: anchor=raw.copy()
      elif use is not piv: anchor=P[t]+c[m-1]+q[t].apply(use)
      piv=use; c[m]=anchor-raw
    c-=c.mean(0)
    if lv is not None:
      hy=np.array([(P[t]+q[t].apply(off[m] if off[m] is not None else BALL))[1] for m,t in enumerate(range(x,y))]); hy-=[UNDER if o is JOINT else 0 for o in off]; c[:,1]=lv[np.argmin(np.abs(lv-np.median(hy)))]-hy
    fix[x:y]=c
  return fix

def _mix(a,b,w):
  d=(a.inv()*b).as_rotvec(); return (a*R.from_rotvec(d*w[:,None])).as_quat()
def _fill(c):
  t=np.arange(len(c)); ok=~np.isnan(c[:,0])
  if not ok.any(): return np.zeros_like(c)
  e=[(x,y) for x,y in runs(~ok)]; out=c.copy()
  for x,y in e:
    a=c[x-1] if x else c[y]; b=c[y] if y<len(c) else c[x-1]; u=(np.arange(x,y)-x+1)/(y-x+1); u=u*u*(3-2*u); out[x:y]=a+(b-a)*u[:,None]
  return out

def grab(m,s,goal,w):
  """Bring a hand to a point (weight per frame), keeping the elbow where the performer had it."""
  F=fk(m['root'],m['Q']); g=F['ha'+s]+(goal-F['ha'+s])*np.asarray(w)[:,None]; ik(m['Q'],F,'ua'+s,'fa'+s,UA,FA,g,-1)
def pack(m,step=1):
  return [dict(root=[round(float(x),4) for x in m['root'][t]],q={s:[round(float(x),5) for x in m['Q'][s][t].as_quat()] for s in SEGS}) for t in range(0,len(m['root']),step)]

if __name__=='__main__':                       # self-check: the solvers reach their goals and keep bone lengths
  z=np.linspace(0,60,60); g=z.copy(); g[30]+=9; out=despike(R.from_euler('y',g,degrees=True)); assert np.degrees((R.from_euler('y',z,degrees=True).inv()*out).magnitude()).max()<.01,'glitch left in'
  n=50; rng=np.random.default_rng(1); Q={s:R.from_rotvec(rng.normal(0,.25,(n,3))) for s in SEGS}; root=np.repeat([[0,.84,0.]],n,0)
  for a,b,la,lb,sg,e in (('thL','shL',TH,SHIN,1,'ftL'),('uaR','faR',UA,FA,-1,'haR')):
    F=fk(root,Q); g=F[a]+R.from_rotvec(rng.normal(0,.4,(n,3))).apply([0,-(la+lb)*.8,0]); ik(Q,F,a,b,la,lb,g,sg); F=fk(root,Q)
    assert np.abs(F[e]-g).max()<1e-6,(a,np.abs(F[e]-g).max()); assert abs(np.linalg.norm(F[b]-F[a],axis=1)-la).max()<1e-9
    bend=(Q[a].inv()*Q[b]).apply([0,-1.,0]); assert ((bend[:,2]*-sg)>-1e-6).all(),'joint folds the wrong way'
  print('retarget self-check ok')
