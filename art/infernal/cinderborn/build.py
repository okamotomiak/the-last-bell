"""The Cinderborn: his mesh from the shapes in ../build.py, a finer skeleton, and the clips that clips.mjs makes. See README.md."""
import json, subprocess, sys
from pathlib import Path
import numpy as np
here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent))
from kit import Model, ROOT

# Only the shapes: everything before the first unit. They look for their files beside build.py.
__file__ = str(here.parent / 'build.py')
shapes = (here.parent / 'build.py').read_text()
exec(compile(shapes[:shapes.index("start()\nsculpt('powderGoblin'")], 'build.py', 'exec'), globals())

start()
sculpt('troll',0,.487)
# The finer joints this one needs to run, dive and burst: hips apart from the
# chest, feet, hands and fingers. Each vertex keeps its two strongest.
def loosen(name,w):
    data=json.loads((out.parents[2]/'build/infernal'/(name+'.json')).read_text())
    for s in sides:
        tag=str(s)
        joint('foot'+tag,(s*w*.572,.17,.03),'knee'+tag)
        joint('hand'+tag,(s*w*1.262,.86,.09),'elbow'+tag)
        joint('fingers'+tag,(s*w*1.262,.74,.16),'hand'+tag)
    names=['chest','chest','arm-1','elbow-1','hip-1','knee-1','arm1','elbow1','hip1','knee1','hand-1','hand1','fingers-1','fingers1']
    keys=list(rig)
    ramp=lambda a,b,t:max(0,min(1,(t-a)/(b-a)))
    for i in range(len(data['p'])//3):
        y=vs[i][2]
        weights={}
        def add(key,n):weights[key]=weights.get(key,0)+n
        for k in range(i*4,i*4+4):
            key,n=names[data['bones'][k]],data['blend'][k]
            if key=='chest':
                t=ramp(.86,1.08,y)
                add('chest',n*t);add('base',n-n*t)
            elif key.startswith('knee'):
                t=ramp(.13,.24,y)
                add(key,n*t);add('foot'+key[4:],n-n*t)
            else:add(key,n)
        order=sorted(weights,key=weights.get,reverse=True)[:2]
        a,b=order[0],order[-1]
        ids[i],second[i]=keys.index(a),keys.index(b)
        mix[i]=weights[b]/(weights[a]+weights[b]) if a!=b else 0
        # The bare toes stay inside the iron boots.
        if a.startswith('foot') and y<.17:
            x,z=vs[i][0],-vs[i][1]
            c=.275*(1 if x>0 else -1)
            vs[i]=(c+(x-c)*.62,-(.07+(z-.07)*.62),.05+max(0,y)*.6)
        # Nor may the calf come through the greaves, or the trunk through the kettle.
        elif a.startswith(('knee','foot')) and y<.44:
            x,z=vs[i][0],-vs[i][1]
            c=.28*(1 if x>0 else -1)
            vs[i]=(c+(x-c)*.74,-(.03+(z-.03)*.74),y)
        elif a in ('chest','base') and .8<y<1.42:
            t=.3*ramp(.8,.92,y)*ramp(1.42,1.3,y)
            vs[i]=(vs[i][0]*(1-t),vs[i][1]*(1-t),y)
loosen('troll',.487)
first=len(vs)
greaves(.28,.163,iron,iron)
for i in range(first,len(vs)):
    y=vs[i][2]
    if y<.24:
        second[i]=ids[i]
        ids[i]=list(rig).index('foot'+('1' if vs[i][0]>0 else '-1'))
        mix[i]=max(0,min(.5,(y-.12)/.24))
for side in sides:
    use('foot'+str(side))
    ball(iron,.275*side,.096,.093,.2,.114,.262)
    pole(iron,(.275*side,.096,.026),(.275*side,.244,.026),.162,.139)
use('chest')
joint('belly',(0,1.14,.092))
ball(rock,0,1.09,.1,.582,.555,.56,14)
for i in range(4):
    y=.8+i*.174
    r=(.59**2-(y-1.1)**2)**.5
    pole(bronze,(0,y,.1),(0,y+.041,.1),r,r+.008,16)
for s in sides:
    use('belly')
    sweep(bronze,[(.165*s,.63,.395,.043),(.32*s,.94,.566,.044),(.33*s,1.25,.571,.046),(.21*s,1.55,.37,.041)])
    for k in range(3):
        joint('vent'+str(2*k+(1+s)//2),(s*.155,.91+k*.17,.64),'belly')
        ball(fire,s*.155,.91+k*.17,.62 if k==1 else .605,.065,.048,.066,n=7)
joint('bell',(-.5,1.135,.43),'belly')
bell(-.5,1.03,.43,.114)
face(cinder,.268,1.702,.133,.217,False)
for s in sides:
    joint('cheek'+str(s),(s*.15,1.655,.235),'head')
    ball(skin,s*.181,1.65,.29,.137,.118,.119)
use('head')
horns(1.8,.07,.225,.295)
# A fuse in five lengths, so it can whip about and burn down to the mouth.
curl=[(0,1.625,.34),(.14,1.58,.57),(.34,1.77,.684),(.53,1.85,.687)]
def along(t):
    k=min(2,int(t*3))
    u=t*3-k
    p=[V(curl[max(0,min(3,k+n))]) for n in (-1,0,1,2)]
    return .5*(2*p[1]+(p[2]-p[0])*u+(2*p[0]-5*p[1]+4*p[2]-p[3])*u*u+(3*p[1]-p[0]-3*p[2]+p[3])*u*u*u)
for k in range(5):joint('fuse'+str(k),along(k/5),'fuse'+str(k-1) if k else 'head')
first=len(vs)
sweep(hide,[(*along(i/15),.041-.008*i/15) for i in range(16)],7)
for i in range(first,len(vs)):
    # vertices come ring by ring
    t=(i-first)//8/3
    k=min(4,int(t))
    u=t-k
    ids[i]=list(rig).index('fuse'+str(k))
    second[i]=list(rig).index('fuse'+str(max(0,k-1)))
    mix[i]=.5*max(0,1-u*1.5)
joint('flame',along(1),'head')
ball(fire,.53,1.85,.687,.071)

# As one skinned mesh, with normals shared by corners in the same place and patch.
p=np.array([(x,z,-y) for x,y,z in vs])
tris=np.array([(f[0],f[k],f[k+1]) for f in fs for k in range(1,len(f)-1)])
face=np.cross(p[tris[:,1]]-p[tris[:,0]],p[tris[:,2]]-p[tris[:,0]])
keep=np.linalg.norm(face,axis=1)>1e-9
tris,face=tris[keep],face[keep]
n=np.zeros_like(p)
for k in range(3):np.add.at(n,tris[:,k],face)
n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
m=Model('cinderborn',p,n,np.array([(u,1-v) for u,v in uv]),tris.ravel())
for key,(up,at) in rig.items():m.joint(key,up or None,at)
rows=np.arange(len(p))
w=np.zeros((len(p),len(rig)))
np.add.at(w,(rows,ids),1-np.array(mix))
np.add.at(w,(rows,second),np.array(mix))
m.w=w
rig_file=ROOT/'build/infernal/cinderborn-rig.json'
rig_file.write_text(json.dumps(rig))
baked=json.loads(subprocess.run(['node',str(here/'clips.mjs')],check=True,capture_output=True,text=True).stdout)
for name,(fps,tracks) in baked.items():
    m.clip(name,fps,{key:{what:np.reshape(v,(-1,4 if what=='q' else 3)) for what,v in t.items()} for key,t in tracks.items()})
m.save(ROOT/'public/actors/cinderborn.glb')
