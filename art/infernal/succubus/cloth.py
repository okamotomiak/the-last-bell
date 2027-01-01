"""What hangs from her swings by itself: gown, hair, ribbons, bell and the wing tips. Worked out once here, then stored with the clip."""
import numpy as np
from scipy.spatial.transform import Rotation as R
from kin import RIG,rest,FPS,unit
import body
NC,NR=body.NC,body.NR;NG=NC*NR
def lines():
    L=[]
    for c in range(NC):L.append(('gown',[f'gown{c}_{r}' for r in range(NR-1)],list(body.GOWN[c])))
    L.append(('panel',[f'panel{i}' for i in range(3)],list(body.LINE['panel'])))
    for k,m in(('mane',4),('tail',3),('braid',4)):L.append((k,[f'{k}{i}' for i in range(m)],list(body.LINE[k])))
    for s in(-1,1):L.append(('ribbon',[f'propRibbon{i}{s}' for i in range(6)],list(body.RIBBON[s])))
    return L
FOLD=-.17 # the cosine of the furthest it may turn up
SPEC=dict(gown=dict(stiff=110,drag=2.6),panel=dict(stiff=55,drag=6.),mane=dict(stiff=34,drag=2.2,with_=6.),tail=dict(stiff=40,drag=2.2,with_=6.),braid=dict(stiff=48,drag=2.4,with_=7.),ribbon=dict(stiff=.6,drag=2.5,with_=2.5))
def drape(T,travel=None,floor=.02,wind=(0,0,0),low=None,stiff=None,limp=None):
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
    hoop=np.array([(NR*c+r,NR*(c+1)+r) for c in range(NC-1) for r in range(1,NR)]);hl=np.linalg.norm(base[hoop[:,0]]-base[hoop[:,1]],axis=1)
    caps=[] # bones the cloth may not enter: two joints, a radius, and whom it holds off
    for s in('-1','1'):caps+=[('hip'+s,'knee'+s,.111,.120),('knee'+s,'foot'+s,.114,.095),('foot'+s,'toe'+s,.085,.078),('arm'+s,'elbow'+s,.085,.070)]
    caps+=[('hip-1','hip1',.10,.10),('spine','chest',.150,.150),('chest','neck',.155,.11),('neck','head',.10,.12)]
    CA=np.stack([P[a]+travel for a,_,_,_ in caps],1);CB=np.stack([P[b]+travel for _,b,_,_ in caps],1);r0=np.array([c[2] for c in caps]);r1=np.array([c[3] for c in caps])
    gown=np.arange(NG);isg=np.zeros(at[-1],bool);isg[gown]=True;soft=np.arange(at[-1])<NG+4
    who=np.array([[True]*(NG+4)+[False]*(at[-1]-NG-4) if a[:3] in('hip','kne','foo') else [False]*(NG+4)+[True]*(at[-1]-NG-4) for a,_,_,_ in caps]) # legs push the gown, the body the hair
    
    x=X[0].copy();v=np.zeros_like(x);out=np.zeros((n,at[-1],3));g=np.array([0,-9.81,0.]);wind=np.asarray(wind,float)
    seq=[(l,i) for l in range(laps) for i in range(lap)] if T.loop else [(0,0)]*pre+[(0,i) for i in range(n)]
    quads=np.array([[NR*c+r,NR*c+r+1,NR*c+r+NR,NR*c+r+NR+1] for c in range(NC-1) for r in range(NR-1)]) # and between the lines
    half=np.array([(NR*c+r,NR*c+r+1) for c in range(NC) for r in range(NR-1)])
    bend=np.array([(a+i,a+i+1,a+i+2) for a,c in zip(at,cnt) for i in range(c-2)]);bl=np.linalg.norm(base[bend[:,0]]-base[bend[:,2]],axis=1)*np.where(bend[:,0]<NG,.80,.93)
    lie=np.clip(1-G['base'].apply([0,1.,0])[:,1],0,1);fat=np.concatenate([np.minimum(body.thickness(),.13)*.8,np.full(at[-1]-NG,.02)])
    def collide(q,mask,A,B):
        ab=B-A;w=q[:,None]-A[None];t=np.clip(np.einsum('pcj,cj->pc',w,ab)/np.sum(ab*ab,1),0,1);d=w-ab[None]*t[...,None];l=np.linalg.norm(d,axis=2)+1e-9;r=r0+(r1-r0)*t
        push=np.where(mask.T&(l<r),(r-l),0);k=push.argmax(1);i=np.arange(len(q));return d[i,k]/l[i,k,None]*push[i,k,None]
    fold=at[:-1][:-2]
    pan=np.arange(NG,NG+4);pw=who[:,pan].copy();wide=G['base'].apply([1.,0,0])
    qw=who[:,quads[:,0]];hw=who[:,half[:,0]];last=None
    for l,i in seq:
        nx=(i+1) if i+1<n else i;va=((X[nx]-X[i])*FPS)[line];same=not T.loop and (l,i)==last;last=(l,i)
        for u in range(sub):
            f=0 if (not T.loop and pre and same) else u/sub
            tar=X[i]*(1-f)+X[nx]*f+step*l;A=CA[i]*(1-f)+CA[nx]*f+step*l;B=CB[i]*(1-f)+CB[nx]*f+step*l
            # the anchors carry the whole line only as far as the constraints pull it
            lk=1. if limp is None else np.where(soft,limp[i],1.)[:,None]
            a=g*np.where(isg,.9,1.)[:,None]+lk*st[:,None]*(tar-x)-dr[:,None]*(v-wind)-wi*(v-va);y=x+v*dt+a*dt*dt;y[first]=tar[first]
            e_=wide[i];no=lambda p:p-(p@e_*.9999)[:,None]*e_;A_,B_=no(A),no(B)
            ground=floor+fat*lie[i]
            for it in range(7):
                for dd in range(6):
                    k=depth==dd;p,q=seg[k,0],seg[k,1];d=y[q]-y[p];m=np.linalg.norm(d,axis=1)+1e-9;d*=((m-sl[k])/m)[:,None];f_=first[p][:,None];y[q]-=d*np.where(f_,1,.5);y[p]+=d*np.where(f_,0,.5) # shared by both ends, or the line whips itself up
                d=y[hoop[:,1]]-y[hoop[:,0]];m=np.linalg.norm(d,axis=1)+1e-9;e=np.where(m>hl*1.04,m-hl*1.04,np.where(m<hl*.55,m-hl*.55,0))*.35;d=d*(e/m)[:,None]
                np.add.at(y,hoop[:,0],d*(~first[hoop[:,0]])[:,None]);np.add.at(y,hoop[:,1],-d*(~first[hoop[:,1]])[:,None])
                y+=collide(y,who,A,B)*(~first)[:,None]
                pq=no(y[pan]);y[pan[1:]]+=collide(pq,pw,A_,B_)[1:] # the panel hangs before both legs, however wide it is
                pm=(pq[1:]+pq[:-1])/2;pp=collide(pm,pw[:,1:],A_,B_)*.9;y[pan[1:]]+=pp;y[pan[1:-1]]+=pp[1:]
                c=collide(y[quads].mean(1),qw,A,B)
                for k in range(4):np.add.at(y,quads[:,k],c*.9*(~first[quads[:,k]])[:,None])
                c=collide(y[half].mean(1),hw,A,B)
                for k in range(2):np.add.at(y,half[:,k],c*.9*(~first[half[:,k]])[:,None])
                d=y[bend[:,2]]-y[bend[:,0]];m=np.linalg.norm(d,axis=1)+1e-9;e=np.maximum(0,bl-m)*.4;d=d*(e/m)[:,None];np.add.at(y,bend[:,2],d);np.add.at(y,bend[:,0],-d*(~first[bend[:,0]])[:,None]);np.add.at(y,bend[:,1],-d*0)
                y[:,1]=np.maximum(y[:,1],ground)
                if low is not None:y[NG:,1]=np.minimum(y[NG:,1],np.maximum(y[line,1]+low,floor)[NG:])
            # nothing folds right back over its own fastening
            t_=tar[fold+1]-tar[fold];t_/=np.linalg.norm(t_,axis=1,keepdims=True);d=y[fold+1]-tar[fold];m=np.linalg.norm(d,axis=1,keepdims=True)+1e-9;d/=m;k=np.sum(d*t_,1,keepdims=True);p_=d-t_*k;p_/=np.linalg.norm(p_,axis=1,keepdims=True)+1e-9;y[fold+1]=np.where(k<FOLD,tar[fold]+(t_*FOLD+p_*np.sqrt(1-FOLD**2))*m,y[fold+1])
            y[first]=tar[first];v=(y-x)/dt;v[pan]*=.985;fl=y[:,1]<=ground+1e-4;v[fl]*=np.array([.90,1,.90]);x=y
            sp=np.linalg.norm(v,axis=1,keepdims=True);v*=np.minimum(1,(9-5*min(1,lie[i]*3))/(sp+1e-9))
            if u==0 and (not T.loop or l==laps-1):out[i]=x-step*l
    if T.loop:out[-1]=out[0]+step
    # points to turns, each joint seen from the one before it
    for (kind,j,p),a in zip(L,at):
        g=G[RIG[j[0]][0]];pts=out[:,a:a+len(p)]
        for k,name in enumerate(j):
            d=unit(g.inv().apply(pts[:,k+1]-pts[:,k]));d0=unit(p[k+1]-p[k]);ax=np.cross(np.broadcast_to(d0,d.shape),d);sn=np.linalg.norm(ax,axis=1);cs=d@d0
            r=R.from_rotvec(ax/(sn[:,None]+1e-12)*np.arctan2(sn,cs)[:,None]);T.rot[name]=r;g=g*r
    return out-travel[:,None]
LOOSE=[k for _,j,_ in lines() for k in j]
def join(T,start=None,end=None,over=.12,last=.35):
    """Hands what hangs over from the clip before and to the clip after: start and end are (clip, picture)."""
    t=T.t/T.t[-1]*(T.n-1)/FPS;z=t[-1];s=lambda x:np.clip(x,0,1)**2*(3-2*np.clip(x,0,1))
    for other,w in((start,1-s(t/over)),(end,s((t-z+last)/last))):
        if other is None:continue
        O,i=other
        for k in LOOSE:
            r=O.rot[k][i];d=(T.rot[k].inv()*r).as_rotvec();T.rot[k]=T.rot[k]*R.from_rotvec(d*w[:,None])
    return T
