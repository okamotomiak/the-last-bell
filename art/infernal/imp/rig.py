"""The Imp's skeleton and weights. The model's own units (2.22 tall with horns), +Z forward, +Y up, -1 is his right.

He is modelled with his arms out and his legs apart. The moves are keyed from another rest, with arms and legs hanging
straight and the pick upright: TURN and REST lead from the one to the other, and `own` in fk.py leads back."""
import numpy as np
from scipy.spatial.transform import Rotation as R
def unit(v):v=np.asarray(v,float);return v/np.linalg.norm(v)
def over(a,b):
    """the shortest turn from a to b"""
    a,b=unit(a),unit(b);return R.from_quat(np.r_[np.cross(a,b),1+a@b]).as_matrix()
J=[('base','',(0,.945,0)),('spine','base',(0,1.05,-.01)),('chest','spine',(0,1.17,-.015)),('neck','chest',(0,1.42,0)),('head','neck',(0,1.53,.06)),
 ('jaw','head',(0,1.68,.2)),('ear','head',(-.27,1.69,.13)),('eartip','ear',(-.39,1.76,.12)),('mane','chest',(0,1.5,-.12))]
for s in(-1,1):
    J+=[(f'clav{s}','chest',(s*.09,1.42,-.01)),(f'arm{s}',f'clav{s}',(s*.271,1.412,.02)),(f'elbow{s}',f'arm{s}',(s*.48,1.205,.07)),(f'hand{s}',f'elbow{s}',(s*.72,.93,.185)),
        (f'fing{s}',f'hand{s}',(s*.845,.835,.21)),(f'tip{s}',f'fing{s}',(s*.87,.735,.22)),(f'thumb{s}',f'hand{s}',(s*.72,.87,.28)),
        (f'hip{s}','base',(s*.151,.90,.02)),(f'knee{s}',f'hip{s}',(s*.285,.515,.11)),(f'foot{s}',f'knee{s}',(s*.35,.15,.055)),(f'toe{s}',f'foot{s}',(s*.43,.05,.22))]
J+=[('pick','hand-1',(-.795,.830,.171))]
TAIL=np.array([(.13,.985,-.20),(.24,.925,-.35),(.40,.92,-.43),(.55,1.00,-.48),(.64,1.16,-.49),(.665,1.35,-.50),(.70,1.53,-.52),(.80,1.61,-.52)])
for i in range(7):J+=[(f'tail{i or ""}',f'tail{i-1 or ""}' if i else 'base',tuple(TAIL[i]))]
CLAP=np.array([(-.29,.90,.285),(-.205,.93,.30),(-.105,.96,.30)]);CL=.31
for k,x in enumerate(CLAP):J+=[(f'clap{k}','base',tuple(x))]
N=[j[0] for j in J];I={n:i for i,n in enumerate(N)};PAR=np.array([I.get(j[1],-1) for j in J]);BIND=np.array([j[2] for j in J],float)
at=lambda k:BIND[I[k]]
HAFT=unit((.19,.53,.848))                      # from the grip up to the head of the pick
def _turns():
    T=np.tile(np.eye(3),(len(J),1,1))
    for s in(-1,1):
        T[I[f'arm{s}']]=over(at(f'elbow{s}')-at(f'arm{s}'),(s*.12,-1,.06));e=over(at(f'hand{s}')-at(f'elbow{s}'),(s*.10,-1,.40))
        for k in('elbow','hand','fing','tip','thumb'):T[I[k+str(s)]]=e
        T[I[f'hip{s}']]=over(at(f'knee{s}')-at(f'hip{s}'),(s*.12,-1,.02));T[I[f'knee{s}']]=over(at(f'foot{s}')-at(f'knee{s}'),(s*.05,-1,-.02))
        for k in('foot','toe'):T[I[k+str(s)]]=R.from_euler('y',-s*.36).as_matrix()
    bar=unit(np.cross((1,0,0),HAFT));bar=unit(bar-HAFT*(bar@HAFT));T[I['pick']]=np.stack([np.cross(HAFT,bar),HAFT,bar])
    return T
TURN=_turns();REST=np.zeros_like(BIND)
for i,p in enumerate(PAR):REST[i]=BIND[i] if p<0 else REST[p]+TURN[p]@(BIND[i]-BIND[p])
REST[:,1]+=.15-REST[I['foot1'],1]              # with his legs straight he stands a little taller
TAIL=TAIL+REST[I['base']]-BIND[I['base']]
def sm(x,a,b):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
