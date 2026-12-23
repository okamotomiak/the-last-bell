"""/usr/bin/python3 art/gait/blows.py <folders with the .bvh files named in TAKES>   (needs numpy and scipy)

Turns recordings from the CMU Graphics Lab Motion Capture Database into how hips, shoulders and spine move through a blow.
Writes src/game/view/blows-data.ts. Recorded: the turn of the hips, the turn of the shoulders, the lean ahead and the lean to the side,
one second of each, with the hand arriving at 55%. Authored: which moment counts as the arrival, and a light smoothing."""
import glob,os,sys,numpy as np
import retarget as r
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation as R
N=20
TAKES=dict(cut=('02_08',6.83),back=('02_09',2.12),thrust=('02_05',9.85),two=('124_07',2.83),grab=('144_20',9.1))
yaw=lambda q:np.unwrap(np.arctan2(*q.apply([0,0,1])[:,[0,2]].T)); wrap=lambda a:(a+np.pi)%(2*np.pi)-np.pi
rows={}
for name,(take,at) in TAKES.items():
  path=next(p for d in sys.argv[1:] for p in glob.glob(d+'/**/'+take+'.bvh',recursive=True)); m=r.retarget(path,0,None,60); Q=m['Q']; f=int(at*60)
  look=Q['head'].apply([0,0,1])[f-20:f+20].mean(0); face=np.arctan2(look[0],look[2]); up=(R.from_euler('y',-face)*Q['chest']).apply([0,1,0])
  a=np.degrees(np.c_[wrap(yaw(Q['pelvis'])-face),wrap(yaw(Q['chest'])-face),np.arctan2(up[:,2],up[:,1]),-np.arctan2(up[:,0],up[:,1])])
  i=f+(np.arange(N+1)/N-.55)*60; rows[name]=np.c_[[np.interp(i,np.arange(len(a)),gaussian_filter1d(a[:,k],1.5)) for k in range(4)]].T.round().astype(int)
out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../src/game/view/blows-data.ts')
with open(out,'w') as o:
  o.write('// Written by art/gait/blows.py from the CMU motion capture database (mocap.cs.cmu.edu). Do not edit by hand.\n// Degrees: hips turned, shoulders turned, lean ahead, lean to the right. The hand arrives at 55%.\n')
  o.write(f'export const STEPS = {N};\nexport const BLOWS = {{\n')
  for k,v in rows.items(): o.write(f"  {k}: [{', '.join(str(x) for x in v.ravel())}],\n")
  o.write('} as const;\n')
