"""Shares the sculpt out among the joints and writes mesh.npz. Only for a new sculpt: once imp.glb has clips, unpack.mjs no longer reads it.
Take the old one first (git show f318564a:public/actors/imp.glb > public/actors/imp.glb && node art/infernal/unpack.mjs imp)."""
import sys,json;from pathlib import Path;H=Path(__file__).resolve().parent;sys.path[:0]=[str(H),str(H.parent)]
import numpy as np;from kit import Model,ROOT;from rig import *
def skirt(P,W,d):
    from PIL import Image
    im=np.asarray(Image.open(ROOT/'public/actors/infernal/imp.webp').convert('RGB')).astype(int);uv=np.reshape(d['uv'],(-1,2));H,Q=im.shape[:2]
    c=im[np.clip((uv[:,1]*H).astype(int),0,H-1),np.clip((uv[:,0]*Q).astype(int),0,Q-1)];x,y,z=P.T;brown=(c[:,0]<130)&d['body']
    u,inv,E=graph(P,np.reshape(d['idx'],(-1,3)));f=np.zeros(len(u));n=np.bincount(inv);np.add.at(f,inv,brown);f/=n
    for _ in range(3):f=.4*f+.6*spread(E,f[:,None])[:,0]
    f=np.clip((f[inv]-.3)/.35,0,1)*sm(y,.97,.90)*sm(y,.50,.58)*(np.hypot(x,z)<.62);clap=W[:,[I[f'clap{i}'] for i in range(3)]].sum(1);f=f*(1-clap)*(W[:,I['tail']]+W[:,I['tail2']]<.05)*(W[:,[I['hand1'],I['hand-1'],I['elbow1'],I['elbow-1'],I['fing1'],I['fing-1'],I['tip1'],I['tip-1'],I['thumb1'],I['thumb-1'],I['tail1']]].sum(1)<.05)
    h=sm(y,.95,.72)*np.where(z>0,.72,.42)*(.5+.5*sm(abs(x),0,.15));l=sm(x,-.16,.16);S=np.zeros_like(W);S[:,I['hip1']]=h*l;S[:,I['hip-1']]=h*(1-l);S[:,I['base']]=1-h
    return W*(1-f[:,None])+S*f[:,None]
def trinkets(P,d):
    """bone and brass on the belt, by their colour: every clapper keeps its shape"""
    from PIL import Image
    im=np.asarray(Image.open(ROOT/'public/actors/infernal/imp.webp').convert('RGB')).astype(int);uv=np.reshape(d['uv'],(-1,2));H,Q=im.shape[:2];x,y,z=P.T
    c=im[np.clip((uv[:,1]*H).astype(int),0,H-1),np.clip((uv[:,0]*Q).astype(int),0,Q-1)].astype(float);l=c.max(1)
    hit=(l>125)&(c[:,1]>.58*c[:,0])&d['body']&(y>.56)&(y<.86)&(z>.17)&(x<-.03)&(x>-.45)
    u,inv,E=graph(P,np.reshape(d['idx'],(-1,3)));f=np.zeros(len(u));n=np.bincount(inv);np.add.at(f,inv,hit);f/=n;f=.45*f+.55*spread(E,f[:,None])[:,0];f=(f>.42)[inv].astype(float)
    K=np.zeros((len(P),len(J)));m=np.array([(-.325,.70,.300),(-.212,.68,.345),(-.10,.69,.36)]);a=((P[:,None,[0,2]]-m[None][:,:,[0,2]])**2).sum(2).argmin(1);K[np.arange(len(P)),[I[f'clap{i}'] for i in a]]=1;return f,K
def graph(P,T):
    u,inv=np.unique(P.round(5),axis=0,return_inverse=True);E=np.unique(np.sort(inv[np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]])],1),axis=0);return u,inv,E[E[:,0]!=E[:,1]]
def spread(E,V):
    s=np.zeros_like(V);n=np.zeros(len(V));np.add.at(s,E[:,0],V[E[:,1]]);np.add.at(s,E[:,1],V[E[:,0]]);np.add.at(n,E.ravel(),1);return s/np.maximum(n,1)[:,None]
def smooth(P,T,W,body):
    """no seams between neighbours: most where the weights jump, least where they already run softly"""
    u,inv,E=graph(P,T);g=np.zeros((len(u),W.shape[1]));np.add.at(g,inv,W);g/=np.bincount(inv)[:,None];b=np.zeros(len(u),bool);b[inv]=body;fing=[I[k+str(s)] for k in('fing','tip','thumb','toe') for s in(-1,1)]
    for i in range(12):
        j=np.abs(g[E[:,0]]-g[E[:,1]]).max(1);m=np.zeros(len(u));np.maximum.at(m,E[:,0],j);np.maximum.at(m,E[:,1],j);m=np.maximum(m,spread(E,m[:,None])[:,0])
        a=np.clip((m-.12)/.3,0,1)*.7*b*np.where(g[:,fing].sum(1)>.3,.25,1);s=spread(E,g);g=g*(1-a[:,None])+s*a[:,None]
    g[g<.004]=0;return (g/g.sum(1,keepdims=True))[inv]
def build():
    """the model as it came, with weights for the new joints"""
    raw=json.loads((ROOT/'build/infernal/imp.json').read_text());m=Model.old('imp');names=[j[0] for j in raw['joints']];assert list(m.names)==names
    loose={tuple(v) for v in np.reshape(raw['p'],(-1,3))[13320:].astype('f4').round(5).tolist()};m.mend();P=m.p.astype(float);n=len(P);O=m.w.copy();T3=m.idx.reshape(-1,3).astype(int)
    d=dict(uv=m.uv,idx=T3,n=m.n,body=np.array([tuple(v) not in loose for v in m.p.round(5).tolist()]))
    O/=O.sum(1,keepdims=True);o={k:O[:,i] for i,k in enumerate(names)};x,y,z=P.T;r=abs(x);W=np.zeros((n,len(J)));body=d['body']
    def put(k,w):W[:,I[k]]+=np.where(body,w,0)
    W[~body,I['pick']]=1
    # the chin was tied to the breast and the thumb side of the forearms to the belly
    chin=sm(z,.23,.33)*sm(y,1.33,1.42)*(r<.3)*(o['base']+o['chest']);far=((r>.41)&(z>-.05)&(y<1.3)&(y>.6))*(o['base']+o['chest'])*(o['tail']<.01)
    o['head']=o['head']+chin;o['base']=o['base']*(1-(far>0));o['chest']=o['chest']*(1-(far>0))
    k=np.where(o['base']+o['chest']>0,1-chin/np.maximum(o['base']+o['chest'],1e-9),1);o['base']=o['base']*k;o['chest']=o['chest']*k
    for s in(-1,1):o[f'elbow{s}']=o[f'elbow{s}']+far*(s*x>0)
    # hair down his back hangs from between his shoulders, up to the crown it goes with the head
    core=o['base']+o['chest'];hair=sm(-z,.07,.19)*sm(y,1.0,1.08)*sm(r,.62,.5);top=sm(y,1.45,1.86)
    all3=core+o['head'];put('mane',all3*hair*(1-top));put('head',all3*hair*top);core=core*(1-hair);hd=o['head']*(1-hair)
    c1=sm(y,.95,1.10);c2=sm(y,1.10,1.30);c3=sm(y,1.40,1.47)*sm(r,.24,.12)
    put('base',core*(1-c1));put('spine',core*c1*(1-c2));up=core*c1*c2;cl=sm(r,.09,.26)*sm(y,1.22,1.38)*.7
    put('neck',up*(1-cl)*c3);put('chest',up*(1-cl)*(1-c3))
    for s in(-1,1):put(f'clav{s}',up*cl*(s*x>0))
    nk=sm(y,1.56,1.47)*sm(z,.27,.16);put('neck',hd*nk);hd=hd*(1-nk)
    j=sm(y,1.60,1.50)*sm(z,.16,.36);put('jaw',hd*j);put('head',hd*(1-j))
    e=sm(np.linalg.norm(P-at('ear'),axis=1),.10,.24);put('ear',o['ear']*(1-e));put('eartip',o['ear']*e)
    for s in(-1,1):
        A=o[f'arm{s}']+o[f'elbow{s}'];q=P-at(f'arm{s}');u=unit(at(f'hand{s}')-at(f'arm{s}'));t=q@u;L=np.linalg.norm(at(f'hand{s}')-at(f'arm{s}'));f0=np.linalg.norm(at(f'elbow{s}')-at(f'arm{s}'))
        el=sm(t,f0-.12,f0+.12);h=sm(t,L-.05,L+.05);v=unit((s*.35,-1,.1));k=(P-at(f'fing{s}'))@v
        th=((s*x<(.775 if s>0 else .785))&(z>(.255 if s>0 else .195))&(y<.90))*sm(y,.90,.83)
        fi=sm(k,-.03,.045)*(1-(th>0));ti=sm((P-at(f'tip{s}'))@unit((s*.05,-1,0)),-.03,.03)
        put(f'arm{s}',A*(1-el));put(f'elbow{s}',A*el*(1-h));H=A*el*h;put(f'thumb{s}',H*th);put(f'hand{s}',H*(1-th)*(1-fi));put(f'fing{s}',H*fi*(1-ti));put(f'tip{s}',H*fi*ti)
        put(f'hip{s}',o[f'hip{s}'])
        S=o[f'knee{s}']+o[f'ankle{s}'];a=sm(y,.24,.13);qz=(P-at(f'toe{s}'))@unit((s*.36,0,1));t=sm(qz,-.05,.06)*sm(y,.17,.11)
        put(f'knee{s}',S*(1-a));put(f'foot{s}',S*a*(1-t));put(f'toe{s}',S*a*t)
    c=o['clappers'];ks=np.stack([np.exp(-((x-m)/.03)**2) for m in(-.32,-.215,-.115)],1)+1e-9;ks/=ks.sum(1,keepdims=True)
    for i in range(3):put(f'clap{i}',c*ks[:,i])
    T=o['tail']+o['tailEnd'];V=TAIL-REST[I['base']]+BIND[I['base']];best=np.full(n,9.);par=np.zeros(n)
    for i in range(7):
        a,b=V[i],V[i+1];f=((P-a)@(b-a)/((b-a)@(b-a)));f=np.clip(f,0,1);D=np.linalg.norm(P-a-f[:,None]*(b-a),axis=1);m=D<best;best[m]=D[m];par[m]=i+f[m]
    q=np.clip(par-.5,0,6);l=np.floor(q).astype(int);fr=q-l;fr=fr*fr*(3-2*fr)
    for i in range(7):put('tail'+(str(i) if i else ''),T*((l==i)*(1-fr)+(l+1==i)*fr))
    # the skirt hangs from the belt and rides on the thighs; it goes over into the legs without a seam
    W/=W.sum(1,keepdims=True);W=skirt(P,W,d);f,K=trinkets(P,d);W=W*(1-f[:,None])+K*f[:,None];W=smooth(P,np.reshape(d['idx'],(-1,3)),W,body&(f<.5))
    k=np.argsort(-W,axis=1)[:,:4];w=np.take_along_axis(W,k,1);w[w<.01]=0;w/=w.sum(1,keepdims=True)
    return dict(P=P.astype('f4'),N=np.reshape(d['n'],(-1,3)).astype('f4'),uv=np.reshape(d['uv'],(-1,2)).astype('f4'),T=np.reshape(d['idx'],(-1,3)).astype('u4'),B=k.astype('u2'),W=w.astype('f4'),pick=~body)
if __name__=='__main__':np.savez_compressed(H/'mesh.npz',**build())
