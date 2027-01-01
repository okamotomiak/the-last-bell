"""How deep anything goes into the ground, how far planted feet slide, how fast joints turn, and whether loops close."""
import json,struct,sys,numpy as np
from scipy.spatial.transform import Rotation as R, Slerp
d=open(sys.argv[1] if len(sys.argv)>1 and sys.argv[1][-3:]=='glb' else __import__('pathlib').Path(__file__).resolve().parents[3]/'public/actors/infernalGolem.glb','rb').read();n=struct.unpack('<I',d[12:16])[0];g=json.loads(d[20:20+n]);b=d[28+n:]
def acc(i):
    a=g['accessors'][i];v=g['bufferViews'][a['bufferView']];t={5126:'f4',5123:'u2',5125:'u4',5122:'i2'}[a['componentType']];k={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']];x=np.frombuffer(b,t,a['count']*k,v['byteOffset']);x=x/{'i2':32767,'u2':65535}[t] if a.get('normalized') else x;return x.reshape(-1,k) if k>1 else x
N=g['nodes'];J=len(N)-1;par=[-1]*J
for i,x in enumerate(N[:J]):
    for c in x.get('children',[]):par[c]=i
name=[x['name'] for x in N[:J]];ix={k:i for i,k in enumerate(name)};P=g['meshes'][0]['primitives'][0]['attributes'];X=acc(P['POSITION']);Jn=acc(P['JOINTS_0']).astype(int);W=acc(P['WEIGHTS_0']);ib=acc(g['skins'][0]['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
def pose(an,f):
    q=np.tile([0,0,0,1.],(J,1));t=np.array([x['translation'] for x in N[:J]],float)
    for c in an['channels']:
        v=acc(an['samplers'][c['sampler']]['output']);v=v[min(f,len(v)-1)]
        if c['target']['path']=='rotation':q[c['target']['node']]=v
        else:t[c['target']['node']]=v
    M=np.zeros((J,4,4));r=R.from_quat(q).as_matrix()
    for i in range(J):
        m=np.eye(4);m[:3,:3]=r[i];m[:3,3]=t[i];M[i]=m if par[i]<0 else M[par[i]]@m
    return M,q
main=[i for i,k in enumerate(name) if not k.startswith(('rider','link','toll','charm'))]
sub=np.arange(0,len(X),3);Xh=np.c_[X[sub],np.ones(len(sub))];Dom=Jn[sub,0]
if __name__=='__main__':
    for an in g['animations']:
        T=max((acc(x['input']) for x in an['samplers']),key=len);nF=len(T);low=(9,'',0);by={};sp=(0,'',0);last=None;F=[]
        for f in range(nF):
            M,q=pose(an,f);S=M@ib;y=np.einsum('vk,vkj,vj->v',W[sub],S[Jn[sub],1],Xh);k=y.argmin()
            for j in np.unique(Dom[y<-.03]):by[name[j]]=min(by.get(name[j],0),round(float(y[Dom==j].min()*235)))
            if y[k]<low[0]:low=(y[k],name[Dom[k]],f)
            F.append([M[ix['foot'+s]][:3,3] for s in('1','-1')]+[M[ix['toe'+s]][:3,3] for s in('1','-1')])
            if last is not None:
                a=np.degrees(2*np.arccos(np.clip(np.abs((q*last).sum(1)),0,1)))*30;k=main[a[main].argmax()]
                if a[k]>sp[0]:sp=(a[k],name[k],f)
            last=q
        print(f"{an['name']:14s} {T[-1]:.2f}s lowest {low[0]*2.35*100:6.1f} cm {low[1]:8s} f{low[2]:<3d} fastest {sp[0]:5.0f} deg/s {sp[1]} f{sp[2]}",by)
