import json,struct,numpy as np
class G:
    def __init__(s,f):
        b=open(f,'rb').read();n=struct.unpack('<I',b[12:16])[0];s.j=json.loads(b[20:20+n]);s.b=b[28+n:];s.c={}
        s.up={c:i for i,x in enumerate(s.j['nodes']) for c in x.get('children',[])};s.id={x.get('name'):i for i,x in enumerate(s.j['nodes'])}
    def get(s,i):
        if i in s.c:return s.c[i]
        a=s.j['accessors'][i];v=s.j['bufferViews'][a['bufferView']];t={5121:np.uint8,5122:np.int16,5123:np.uint16,5125:np.uint32,5126:np.float32}[a['componentType']];n={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}[a['type']]
        x=np.frombuffer(s.b,t,a['count']*n,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,n)
        if a.get('normalized') and t!=np.float32:x=x/{5121:255,5122:32767,5123:65535}[a['componentType']]
        s.c[i]=x;return x
    def dur(s,c):a=next(a for a in s.j['animations'] if a['name']==c);return max(s.j['accessors'][x['input']]['max'][0] for x in a['samplers'])
    def pose(s,c,t):
        N=s.j['nodes'];L=[[np.array(n.get('translation',[0,0,0]),float),np.array(n.get('rotation',[0,0,0,1]),float),np.array(n.get('scale',[1,1,1]),float)] for n in N]
        if c:
            a=next(a for a in s.j['animations'] if a['name']==c)
            for ch in a['channels']:
                sm=a['samplers'][ch['sampler']];x=s.get(sm['input'])[:,0];y=s.get(sm['output']);k={'translation':0,'rotation':1,'scale':2}.get(ch['target']['path'])
                if k is None:continue
                i=int(np.clip(np.searchsorted(x,t,'right')-1,0,max(0,len(x)-2)));j=min(i+1,len(x)-1);u=np.clip((t-x[i])/max(1e-9,x[j]-x[i]),0,1);A,B=y[i],y[j]
                if k==1 and A@B<0:B=-B
                v=A*(1-u)+B*u;L[ch['target']['node']][k]=v/np.linalg.norm(v) if k==1 else v
        W={}
        def w(i):
            if i not in W:
                t,q,sc=L[i];x,y,z,ww=q;M=np.eye(4);M[:3,:3]=np.array([[1-2*(y*y+z*z),2*(x*y-z*ww),2*(x*z+y*ww)],[2*(x*y+z*ww),1-2*(x*x+z*z),2*(y*z-x*ww)],[2*(x*z-y*ww),2*(y*z+x*ww),1-2*(x*x+y*y)]])*sc;M[:3,3]=t
                W[i]=w(s.up[i])@M if i in s.up else M
            return W[i]
        return {n:w(i) for n,i in s.id.items()}
