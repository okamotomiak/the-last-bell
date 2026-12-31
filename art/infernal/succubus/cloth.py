"""What hangs from her swings by itself: gown, hair, ribbons, bell and the wing tips. Worked out once here, then stored with the clip."""
import numpy as np
from scipy.spatial.transform import Rotation as R
from kin import RIG,rest,FPS,unit
import body
def lines():
    L=[]
    for c in range(8):L.append(('gown',[f'gown{c}_{r}' for r in range(3)],[body.GOWN(c,r) for r in range(4)]))
    L.append(('mane',[f'mane{i}' for i in range(4)],body.MANE))
    for s in(-1,1):L.append(('lock',[f'lock{i}{s}' for i in range(3)],body.LOCK(s)));L.append(('ribbon',[f'propRibbon{i}{s}' for i in range(4)],body.RIBBON(s)))
    return L
SPEC=dict(gown=dict(stiff=95,drag=2.6),mane=dict(stiff=34,drag=2.2,with_=6.),lock=dict(stiff=26,drag=2.2,with_=6.),ribbon=dict(stiff=.6,drag=2.5,with_=2.5))
def drape(T,travel=None,floor=.02,wind=(0,0,0),low=None,stiff=None):
    """travel: where she really is each picture, so that a walk pulls the cloth back. Loops run until they repeat."""
    n=T.n;G,P=T.fk();lap=n-1 if T.loop else n
    travel=np.zeros((n,3)) if travel is None else travel;step=travel[-1]-travel[0]
    L=lines();sub=10;dt=1/FPS/sub;laps=4 if T.loop else 1;pre=0 if T.loop else 25
    roots=[];targets=[] # each line's anchor and the way it would hang, turned with its parent
    for kind,j,p in L:
        par=RIG[j[0]][0];g=G[par];o=P[par]
        targets.append(np.stack([o+g.apply(np.tile(q-rest(par),(n,1))) for q in p],1)+travel[:,None])
    X=np.concatenate(targets,1);cnt=[len(p) for _,_,p in L];at=np.cumsum([0]+cnt)
    first=np.zeros(at[-1],bool);first[at[:-1]]=True
    st=np.concatenate([np.full(c,SPEC[k]['stiff']*(stiff or {}).get(k,1)) for (k,_,_),c in zip(L,cnt)]);dr=np.concatenate([np.full(c,SPEC[k]['drag']) for (k,_,_),c in zip(L,cnt)])
    wi=np.concatenate([np.full(c,SPEC[k].get('with_',0.)) for (k,_,_),c in zip(L,cnt)])[:,None];line=np.repeat(at[:-1],cnt) # air her own hair carries along with her
    deep=np.concatenate([np.arange(c)/(c-1) for c in cnt]);st=st*(1.25-deep*.8)
    seg=np.array([(a+i,a+i+1) for a,c in zip(at,cnt) for i in range(c-1)]);base=np.concatenate([np.array(p) for _,_,p in L]);sl=np.linalg.norm(base[seg[:,0]]-base[seg[:,1]],axis=1)
    depth=np.array([i for c in cnt for i in range(c-1)]);
    hoop=np.array([(4*c+r,4*((c+1)%8)+r) for c in range(1,7) for r in range(1,4)]);hl=np.linalg.norm(base[hoop[:,0]]-base[hoop[:,1]],axis=1)
    caps=[] # bones the cloth may not enter: two joints, a radius, and whom it holds off
    for s in('-1','1'):caps+=[('hip'+s,'knee'+s,.092,.112),('knee'+s,'foot'+s,.108,.080),('foot'+s,'toe'+s,.070,.055),('arm'+s,'elbow'+s,.062,.056)]
    caps+=[('base','spine',.165,.150),('spine','chest',.140,.155),('chest','neck',.170,.10),('neck','head',.075,.105)]
    CA=np.stack([P[a]+travel for a,_,_,_ in caps],1);CB=np.stack([P[b]+travel for _,b,_,_ in caps],1);r0=np.array([c[2] for c in caps]);r1=np.array([c[3] for c in caps])
    gown=np.arange(32);hair=np.arange(32,at[-1]);isg=np.zeros(at[-1],bool);isg[gown]=True
    who=np.array([[True]*32+[False]*(at[-1]-32) if a[:3] in('hip','kne','foo','bas') else [False]*32+[True]*(at[-1]-32) for a,_,_,_ in caps]) # legs push the gown, the body the hair
    who[[i for i,c in enumerate(caps) if c[0]=='base'][0]]=True
    x=X[0].copy();v=np.zeros_like(x);out=np.zeros((n,at[-1],3));g=np.array([0,-9.81,0.]);wind=np.asarray(wind,float)
    seq=[(l,i) for l in range(laps) for i in range(lap)] if T.loop else [(0,0)]*pre+[(0,i) for i in range(n)]
    quads=np.array([[4*c+r,4*c+r+1,4*c+r+4,4*c+r+5] for c in range(1,7) for r in range(3)]) # and between the lines
    half=np.array([(4*c+r,4*c+r+1) for c in range(8) for r in range(3)])
    bend=np.array([(a+i,a+i+1,a+i+2) for a,c in zip(at,cnt) for i in range(c-2)]);bl=np.linalg.norm(base[bend[:,0]]-base[bend[:,2]],axis=1)*np.where(bend[:,0]<32,.80,.93)
    def collide(q,mask,A,B):
        ab=B-A;w=q[:,None]-A[None];t=np.clip(np.einsum('pcj,cj->pc',w,ab)/np.sum(ab*ab,1),0,1);d=w-ab[None]*t[...,None];l=np.linalg.norm(d,axis=2)+1e-9;r=r0+(r1-r0)*t
        push=np.where(mask.T&(l<r),(r-l),0);k=push.argmax(1);i=np.arange(len(q));return d[i,k]/l[i,k,None]*push[i,k,None]
    qw=who[:,quads[:,0]];hw=who[:,half[:,0]];last=None
    for l,i in seq:
        nx=(i+1) if i+1<n else i;va=((X[nx]-X[i])*FPS)[line];same=not T.loop and (l,i)==last;last=(l,i)
        for u in range(sub):
            f=0 if (not T.loop and pre and same) else u/sub
            tar=X[i]*(1-f)+X[nx]*f+step*l;A=CA[i]*(1-f)+CA[nx]*f+step*l;B=CB[i]*(1-f)+CB[nx]*f+step*l
            # the anchors carry the whole line only as far as the constraints pull it
            a=g*np.where(isg,.9,1.)[:,None]+st[:,None]*(tar-x)-dr[:,None]*(v-wind)-wi*(v-va);y=x+v*dt+a*dt*dt;y[first]=tar[first]
            for it in range(7):
                for dd in range(4):
                    k=depth==dd;p,q=seg[k,0],seg[k,1];d=y[q]-y[p];m=np.linalg.norm(d,axis=1)+1e-9;d*=((m-sl[k])/m)[:,None];f_=first[p][:,None];y[q]-=d*np.where(f_,1,.5);y[p]+=d*np.where(f_,0,.5) # shared by both ends, or the line whips itself up
                d=y[hoop[:,1]]-y[hoop[:,0]];m=np.linalg.norm(d,axis=1)+1e-9;e=np.where(m>hl*1.04,m-hl*1.04,np.where(m<hl*.55,m-hl*.55,0))*.35;d=d*(e/m)[:,None]
                np.add.at(y,hoop[:,0],d*(~first[hoop[:,0]])[:,None]);np.add.at(y,hoop[:,1],-d*(~first[hoop[:,1]])[:,None])
                y+=collide(y,who,A,B)*(~first)[:,None]
                c=collide(y[quads].mean(1),qw,A,B)
                for k in range(4):np.add.at(y,quads[:,k],c*.9*(~first[quads[:,k]])[:,None])
                c=collide(y[half].mean(1),hw,A,B)
                for k in range(2):np.add.at(y,half[:,k],c*.9*(~first[half[:,k]])[:,None])
                d=y[bend[:,2]]-y[bend[:,0]];m=np.linalg.norm(d,axis=1)+1e-9;e=np.maximum(0,bl-m)*.4;d=d*(e/m)[:,None];np.add.at(y,bend[:,2],d);np.add.at(y,bend[:,0],-d*(~first[bend[:,0]])[:,None]);np.add.at(y,bend[:,1],-d*0)
                y[:,1]=np.maximum(y[:,1],floor)
                if low is not None:y[32:,1]=np.minimum(y[32:,1],np.maximum(y[line,1]+low,floor)[32:])
            y[first]=tar[first];v=(y-x)/dt;fl=y[:,1]<=floor+1e-4;v[fl]*=np.array([.90,1,.90]);x=y
            sp=np.linalg.norm(v,axis=1,keepdims=True);v*=np.minimum(1,9/(sp+1e-9))
            if u==0 and (not T.loop or l==laps-1):out[i]=x-step*l
    if T.loop:out[-1]=out[0]+step
    # points to turns, each joint seen from the one before it
    for (kind,j,p),a in zip(L,at):
        g=G[RIG[j[0]][0]];pts=out[:,a:a+len(p)]
        for k,name in enumerate(j):
            d=unit(g.inv().apply(pts[:,k+1]-pts[:,k]));d0=unit(p[k+1]-p[k]);ax=np.cross(np.broadcast_to(d0,d.shape),d);sn=np.linalg.norm(ax,axis=1);cs=d@d0
            r=R.from_rotvec(ax/(sn[:,None]+1e-12)*np.arctan2(sn,cs)[:,None]);T.rot[name]=r;g=g*r
    return out-travel[:,None]
LOOSE=[k for _,j,_ in lines() for k in j]+['propBell','propClapper']
def join(T,start=None,end=None,over=.12,last=.35):
    """Hands what hangs over from the clip before and to the clip after: start and end are (clip, picture)."""
    t=T.t/T.t[-1]*(T.n-1)/FPS;z=t[-1];s=lambda x:np.clip(x,0,1)**2*(3-2*np.clip(x,0,1))
    for other,w in((start,1-s(t/over)),(end,s((t-z+last)/last))):
        if other is None:continue
        O,i=other
        for k in LOOSE:
            r=O.rot[k][i];d=(T.rot[k].inv()*r).as_rotvec();T.rot[k]=T.rot[k]*R.from_rotvec(d*w[:,None])
    return T
def swing(T,travel=None,length=.13,damp=1.6,limit=75,grip=0.):
    """The bell hangs from her fist by its ring and rings: a heavy pendulum with a lighter one inside."""
    n=T.n;G,P=T.fk();lap=n-1 if T.loop else n;travel=np.zeros((n,3)) if travel is None else travel;step=travel[-1]-travel[0]
    for name,L,dm in(('propBell',length,damp),('propClapper',.075,.9)):
        G,P=T.fk();o=P[name]+travel;par=G[RIG[name][0]];hang=par.apply([0,-1,0]);x=o[0]+hang[0]*L;v=np.zeros(3);sub=20;dt=1/FPS/sub;res=np.zeros((n,3))
        seq=[(l,i) for l in range(4 if T.loop else 1) for i in range(lap)] if T.loop else [(0,0)]*20+[(0,i) for i in range(n)]
        for z,(l,i) in enumerate(seq):
            nx=min(i+1,n-1);hold=not T.loop and z<20
            if not T.loop or l==3:res[i]=x-o[i]-step*l
            for u in range(sub):
                f=0 if hold else u/sub;a=o[i]*(1-f)+o[nx]*f+step*l;h=hang[i]*(1-f)+hang[nx]*f
                y=x+v*dt+(np.array([0,-9.81,0])-dm*v+grip*(a+h*L-x))*dt*dt;d=unit(y-a);c=d@h;cm=np.cos(np.radians(limit if name=='propBell' else 27))
                if c<cm:p=unit(d-h*c);d=h*cm+p*np.sqrt(1-cm*cm)
                y=a+d*L;v=(y-x)/dt;x=y
        if T.loop:res[-1]=res[0]
        d=unit(par.inv().apply(res));ax=np.cross(np.tile([0,-1.,0],(n,1)),d);sn=np.linalg.norm(ax,axis=1);T.rot[name]=R.from_rotvec(ax/(sn[:,None]+1e-12)*np.arctan2(sn,-d[:,1])[:,None])
