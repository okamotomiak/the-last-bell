"""Soul Reaper: mesh and skeleton. Uses the shape helpers of art/infernal/build.py."""
import json,math,sys,types
from pathlib import Path
import numpy as np
from math import sin,cos,pi
GAME=Path(__file__).resolve().parents[3]
def helpers():
    """The helpers above the first figure of build.py, without running the figures."""
    src=(GAME/'art/infernal/build.py').read_text().split('\nstart()\n')[0]
    ns={'__file__':str(GAME/'art/infernal/build.py'),'__name__':'host'}
    exec(compile(src,'build.py','exec'),ns); return ns
ROBE=12; ROWS=[1.0,.70,.40]; HEM=.05
W=.293
GRIP=np.array([.381,.76,.16]); LGRIP=np.array([-.381,.76,.16])
def robe(c,k):
    """Name of a joint of the robe: column, and a, b or c going down. Below the knee it counts as a leg in the wound pictures."""
    return 'robe%d'%c if k=='a' else 'thigh%d%s%s'%(c,k,'1' if c<6 else '-1')
def robe_at(y):
    """centre z, half width, half depth of the robe at height y"""
    t=[(.02,-.10,.50,.40),(.30,-.09,.445,.345),(.56,-.07,.387,.297),(.86,-.035,.31,.25),(1.0,-.015,.275,.232),(1.165,0,.245,.214),(1.33,0,.285,.22),(1.491,0,.354,.226)]
    ys=[q[0] for q in t]; return [np.interp(y,ys,[q[k] for q in t]) for k in (1,2,3)]
def build():
    H=helpers(); G=H; H['start'](); J=H['joint']; use=H['use']; rig=H['rig']
    # skeleton: name -> parent, pivot. base and chest exist already.
    rig.clear()
    J('base',(0,.87,0),''); J('spine',(0,1.0,0),'base'); J('chest',(0,1.18,0),'spine'); J('neck',(0,1.5,.01),'chest'); J('head',(0,1.6,.04),'neck')
    for s in (-1,1):
        t=str(s)
        J('hip'+t,(s*.14357,.872,0),'base'); J('knee'+t,(s*.16994,.478,.052),'hip'+t); J('foot'+t,(s*.17,.11,-.0),'knee'+t)
        J('pad'+t,(s*.25,1.42,0),'chest'); J('arm'+t,(s*.26663,1.396,0),'chest'); J('elbow'+t,(s*.36039,1.063,.025),'arm'+t); J('sleeve'+t,(s*.37,.98,.03),'elbow'+t); J('hand'+t,(s*.381,.84,.125),'elbow'+t)
    J('propscythe',tuple(GRIP),'hand1')
    for i in range(3): J('proplink%d'%i,(-.381,.755-.064*i,.16),'hand-1' if i==0 else 'proplink%d'%(i-1))
    J('chapel',(-.381,.60,.16),'proplink2')
    for i in range(6):
        a=pi*i/3; J('light%d'%i,(-.381+.115*cos(a),.335,.16+.115*sin(a)),'chapel')
    for i in range(6):
        x=(i%3-1)*.126
        for k,y in enumerate((1.112,.80,.48)):
            J('strip%d'%i+('' if k==0 else 'bc'[k-1]),(x*(1+.25*k),y,.235+.03*k),'chest' if k==0 else 'strip%d'%i+('' if k==1 else 'b'))
    for c in range(ROBE):
        a=2*pi*c/ROBE
        for k,y in enumerate(ROWS):
            z,w,d=robe_at(y); J(robe(c,'abc'[k]),(w*sin(a),y,z+d*cos(a)),'base' if k==0 else robe(c,'abc'[k-1]))
    names=list(rig); ix={n:i for i,n in enumerate(names)}
    vs,fs=H['vs'],H['fs']; WT={}   # vertex -> {joint:weight}, where one joint is not enough
    def mark(): return len(vs)
    def weigh(a,fn):
        for i in range(a,len(vs)): 
            x,mz,y=vs[i]; WT[i]=fn(x,y,-mz)
    ss=lambda e0,e1,v:(lambda t:t*t*(3-2*t))(min(1,max(0,(v-e0)/(e1-e0))))
    def torso(y):
        """base, spine, chest by height"""
        a=ss(.92,1.08,y); b=ss(1.1,1.28,y); return {'base':1-a,'spine':a*(1-b),'chest':a*b}
    # the body, from the necromancer sculpt
    data=json.loads((GAME/'build/infernal/necromancer.json').read_text())
    src=['T','T']+['arm-1','elbow-1','hip-1','knee-1','arm1','elbow1','hip1','knee1','hand-1','hand1','hand-1','hand1']
    first=mark(); P=np.array(data['p']).reshape(-1,3); U=np.array(data['uv']).reshape(-1,2); B=np.array(data['bones']).reshape(-1,4); BL=np.array(data['blend']).reshape(-1,4)/255
    soft=[]; gone=set(); n0=lambda o:sum(q for n,q in o.items() if n[:3] in('arm','elb','sle','han'))
    for (x,y,z),(u,v),b,l in zip(P,U,B,BL):
        w={}
        for q,k in zip(b,l):
            if k>0: w[src[q]]=w.get(src[q],0)+k
        arm=sum(k for n,k in w.items() if n[:3] in('arm','elb','han'))
        k=min(1,max(0,(.75-y)/.25))*arm
        x=x*(W/.145)*(1-k*.365); y=y*1.87-k*.158; z=z*2.02
        t=min(1,max(0,(y-1.46)/.16)); x*=1-.81*t; z*=1-.78*t; y-=.23*t
        out={}
        for n,q in w.items():
            if n=='T':
                for m,r in torso(y).items(): out[m]=out.get(m,0)+q*r
            elif n[:4] in('elbo','hand'):
                s=n[5:] if n[:4]=='elbo' else n[4:]
                h=ss(.88,.80,y) if False else 1-ss(.80,.88,y)
                # cloth hanging behind and below the forearm swings by itself
                cy=np.interp(y,[.76,1.063],[.16,.025]); f=ss(.05,.17,cy-z)*(1-ss(1.0,1.12,y))
                for m,r in(('hand'+s,h*(1-f)),('elbow'+s,(1-h)*(1-f)),('sleeve'+s,f)): out[m]=out.get(m,0)+q*r
            elif n[:4]=='knee':
                f=1-ss(.09,.17,y); s=n[4:]
                out['foot'+s]=out.get('foot'+s,0)+q*f; out[n]=out.get(n,0)+q*(1-f)
            else: out[n]=out.get(n,0)+q
        # it has no legs to speak of: what the robe hides hangs and swings with the robe
        low=sum(q for n,q in out.items() if n[:3] in('hip','kne','foo'))
        if n0(out)<.3 and y<1.36: q=.68+.32*ss(1.2,1.36,y); x*=q; z*=q   # inside the robe, not through it
        if low>.02:
            if y<.72: gone.add(len(vs))
            out={n:q for n,q in out.items() if n[:3] not in('hip','kne','foo')}; soft.append((len(vs),low,(x,y,z)))
        i=len(vs); vs.append((x,-z,y)); H['uv'].append((.5+u*.25,1-(1+v)*.25)); H['ids'].append(0); H['second'].append(0); H['mix'].append(0); WT[i]=out
    ii=data['idx']; fs.extend(tuple(first+j for j in ii[t:t+3]) for t in range(0,len(ii),3) if not gone&{first+j for j in ii[t:t+3]})
    # the robe: open below, with a torn hem
    a0=mark(); N=36; ys=[1.491,1.40,1.30,1.165,1.08,1.0,.92,.82,.72,.62,.52,.42,.32,.22,.12,HEM]
    H['bone']=0
    rng=np.random.RandomState(5); rag=[(.0 if i%3 else .075)+.05*rng.rand() for i in range(N)]
    for r,y in enumerate(ys):
        for i in range(N+1):
            a=2*pi*i/N; yy=y
            if r==len(ys)-1: yy=y-.02+rag[i%N]
            z,w,d=robe_at(yy); f=1+.028*cos(a*9)*ss(1.0,.3,yy) if False else 1+.03*cos(a*9)*(1-ss(.3,1.05,yy))
            H['vert'](H['cloth'],(w*f*sin(a),yy,z+d*f*cos(a)),1-abs(1-(i/N*4)%2),(r/(len(ys)-1)))
            if r and i: k=len(vs)-1; fs.append((k-N-2,k-N-1,k,k-1))
    def robew(x,y,z):
        cz,w,d=robe_at(y); a=(math.atan2(x/w,(z-cz)/d)/(2*pi)*ROBE)%ROBE; c=int(a)%ROBE; f=a-int(a); f=f*f*(3-2*f)*.5+f*.5
        if y>=ROWS[0]+.06: return torso(y)
        # which segment, blended across its joint
        lev=[1-ss(ROWS[0]-.05,ROWS[0]+.06,y),1-ss(ROWS[1]-.08,ROWS[1]+.08,y),1-ss(ROWS[2]-.08,ROWS[2]+.08,y)]
        seg={'0':(1-lev[0]),'a':lev[0]*(1-lev[1]),'b':lev[1]*(1-lev[2]),'c':lev[2]}
        out={'base':seg['0']*.75,'spine':seg['0']*.25}
        for k in 'abc':
            for cc,ww in((c,1-f),((c+1)%ROBE,f)): out[robe(cc,k)]=ww*seg[k]
        return out
    weigh(a0,robew)
    for i,low,(x,y,z) in soft:
        for n,q in robew(x,y,z).items(): WT[i][n]=WT[i].get(n,0)+q*low
    # collar and pads
    for s in (-1,1):
        use('pad'+str(s)); x=W*1.027*s
        H['ball'](H['plate'],x,1.443,0,.17,.16,.204); H['pole'](H['gold'],(x,1.401,0),(x,1.438,0),.199,.21,10)
    def grasp(tag,x,y,z,r,m):
        use('hand'+str(tag)); H['ball'](m,x,y,z,r,r*1.13,r)
        for k in (-1,0,1): H['ball'](m,x+tag*.02,y+k*r*.49,z+r*.64,r*.84,r*.34,r*.48,n=7)
        H['pole'](H['bronze'],(x,y+r*.89,z-.03),(x,y+r*1.24,z-.057),r*1.12,r*1.22,n=10)
    grasp(1,*GRIP,.077,H['iron']); grasp(-1,*LGRIP,.077,H['iron'])
    # hood
    use('head'); jt=H['joint']; H['joint']=lambda *a,**k:None
    sm=H['skin']; H['skin']=H['cloth']; H['face'](H['cloth'],.246,1.783,.051,.315,False); H['skin']=sm; H['joint']=jt
    H['disc'](H['winter'],0,1.768,.26,.164,.191,.047); H['link'](H['gold'],0,1.768,.262,.177,.2,.013)
    # a cowl closes the neck, whichever way the head goes
    a0=mark(); H['bone']=0; H['sweep'](H['cloth'],[(0,1.40,0,.29,.19),(0,1.47,0,.262,.185),(0,1.54,.012,.20,.17),(0,1.61,.03,.165,.165),(0,1.69,.04,.15,.16)],16)
    weigh(a0,lambda x,y,z:(lambda a,b:{'chest':1-a,'neck':a*(1-b),'head':a*b})(ss(1.44,1.56,y),ss(1.54,1.66,y)))
    # names of the taken, on parchment
    for i in range(6):
        x=(i%3-1)*.126; a0=mark(); use('strip%d'%i)
        end=.143+i*.062; path=[]
        for t in np.linspace(0,1,8): path.append((x*(1+.5*t)+.02*sin(i*2+t*4),1.112+(end-1.112)*t,.232+.09*t+.012*(i//3),.047))
        H['sweep'](H['roll'],path,6,.12)
        n='strip%d'%i
        weigh(a0,lambda X,y,z,n=n:(lambda p,q:{n:(1-p),n+'b':p*(1-q),n+'c':q})(1-ss(.66,.93,y),1-ss(.34,.62,y)))
    use('propscythe')
    H['pole'](H['oak'],(.381,.04,.16),(.381,2.368,.16),.034)
    H['sweep'](H['silver'],[(.395,2.28,.16,.11),(.128,2.39,.16,.113),(-.207,2.371,.16,.096),(-.48,2.181,.16,.064),(-.694,1.837,.16,.003)],9,.32)
    H['pole'](H['gold'],(.381,2.017,.16),(.381,2.316,.16),.055)
    H['link'](H['iron'],.094,2.431,.16,.06,.091,.021); H['box'](H['bronze'],.052,2.447,.165,.048,.047,.055)
    x=-.381
    for i in range(3): use('proplink%d'%i); H['link'](H['gold'],x,.72-i*.064,.16,.034,.053,.011,i%2)
    use('chapel')
    H['pole'](H['plate'],(x,.464,.16),(x,.641,.16),.167,.012,6); H['pole'](H['iron'],(x,.19,.16),(x,.474,.16),.12,n=6)
    for y in (.203,.446): H['pole'](H['gold'],(x,y,.16),(x,y+.024,.16),.152,n=6)
    for i in range(6): use('light%d'%i); p=rig['light%d'%i][1]; H['ball'](H['ice'],p[0],.335,p[2],.052,.106,.052,n=6)
    # neck cloth follows between chest and head
    n=len(vs); bi=np.zeros((n,4),int); bw=np.zeros((n,4))
    for i in range(n):
        w=WT.get(i) or {names[H['ids'][i]]:1}
        o=sorted(((q,k) for k,q in w.items() if q>1e-3),reverse=True)[:4]; t=sum(q for q,_ in o)
        for k,(q,m) in enumerate(o): bi[i,k]=ix[m]; bw[i,k]=q/t
    V=np.array(vs)[:,[0,2,1]]*[1,1,-1]
    tris=[]
    for f in fs:
        for k in range(1,len(f)-1): tris.append((f[0],f[k],f[k+1]))
    tris=np.array(tris); e=V[tris]; area=np.linalg.norm(np.cross(e[:,1]-e[:,0],e[:,2]-e[:,0]),axis=1); tris=tris[area>1e-9]
    uv=np.array(H['uv']); uv[:,1]=1-uv[:,1]
    # normals: smooth, welded by place
    N3=np.zeros_like(V); fn=np.cross(V[tris[:,1]]-V[tris[:,0]],V[tris[:,2]]-V[tris[:,0]])
    for k in range(3): np.add.at(N3,tris[:,k],fn)
    N3/=np.linalg.norm(N3,axis=1,keepdims=True)+1e-12
    return dict(V=V,N=N3,uv=uv,tris=tris,bi=bi,bw=bw,names=names,parent=[ix.get(rig[n][0],-1) for n in names],pivot=np.array([rig[n][1] for n in names],float))
if __name__=='__main__':
    m=build(); print(len(m['V']),len(m['tris']),len(m['names']),m['uv'].min(0),m['uv'].max(0))
    np.savez('mesh.npz',**{k:np.array(v) for k,v in m.items()})
