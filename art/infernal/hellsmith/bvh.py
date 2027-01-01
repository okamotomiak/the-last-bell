import numpy as np
from pathlib import Path
def rot(ax,a):
    c,s=np.cos(a),np.sin(a);o=np.zeros_like(a);i=np.ones_like(a)
    m={'X':[[i,o,o],[o,c,-s],[o,s,c]],'Y':[[c,o,s],[o,i,o],[-s,o,c]],'Z':[[c,-s,o],[s,c,o],[o,o,i]]}[ax]
    return np.moveaxis(np.array(m),(0,1),(-2,-1))
S=.0254/.45*1.0   # cmu units to metres (approx)
class Bvh:
    """world positions p[name][frame,3] in metres and rotations R[name][frame,3,3]"""
    def __init__(s,n,fps=60):
        t=(Path(__file__).parent/'bvh'/(n+'.bvh')).read_text().split('\n');st=[];J=[];i=0
        while not t[i].startswith('MOTION'):
            w=t[i].split();i+=1
            if not w:continue
            if w[0] in('ROOT','JOINT'):J.append([w[1],st[-1] if st else None,None,[]]);cur=w[1]
            elif w[0]=='End':cur=None
            elif w[0]=='{':st.append(cur)
            elif w[0]=='}':st.pop()
            elif w[0]=='OFFSET' and st[-1]:next(j for j in J if j[0]==st[-1])[2]=np.array(list(map(float,w[1:])))
            elif w[0]=='CHANNELS':next(j for j in J if j[0]==st[-1])[3]=w[2:]
        n=int(t[i+1].split()[1]);D=np.array([list(map(float,l.split())) for l in t[i+3:i+3+n]]);D=D[1:]
        D=D[::round(120/fps)];k=0;s.p={};s.R={};s.n=len(D);s.J=J;s.off={j[0]:j[2]*S for j in J};s.par={j[0]:j[1] for j in J}
        for name,par,off,ch in J:
            c=D[:,k:k+len(ch)];k+=len(ch);R=np.broadcast_to(np.eye(3),(len(D),3,3));P=np.zeros((len(D),3))+off
            for q,h in enumerate(ch):
                if h.endswith('position'):P=P.copy();P[:,'XYZ'.index(h[0])]=c[:,q] if par is None else P[:,'XYZ'.index(h[0])]
                else:R=R@rot(h[0],np.radians(c[:,q]))
            if par is None:s.p[name]=P*S;s.R[name]=R
            else:s.p[name]=s.p[par]+np.einsum('nij,nj->ni',s.R[par],P*S);s.R[name]=s.R[par]@R
BONES=[('Hips','LowerBack'),('LowerBack','Spine'),('Spine','Spine1'),('Spine1','Neck'),('Neck','Head'),('Spine1','LeftArm'),('LeftArm','LeftForeArm'),('LeftForeArm','LeftHand'),('LeftHand','LeftHandIndex1'),('Spine1','RightArm'),('RightArm','RightForeArm'),('RightForeArm','RightHand'),('RightHand','RightHandIndex1'),('Hips','LeftUpLeg'),('LeftUpLeg','LeftLeg'),('LeftLeg','LeftFoot'),('LeftFoot','LeftToeBase'),('Hips','RightUpLeg'),('RightUpLeg','RightLeg'),('RightLeg','RightFoot'),('RightFoot','RightToeBase')]
