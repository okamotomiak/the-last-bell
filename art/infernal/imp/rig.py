"""The Imp's skeleton and weights. Metres are the model's own units (2.25 tall with horns), +Z forward, +Y up, -1 is his right."""
import numpy as np
J=[('base','',(0,.90,-.01)),('spine','base',(0,1.0,-.02)),('chest','spine',(0,1.17,-.025)),('neck','chest',(0,1.45,-.01)),('head','neck',(0,1.56,.05)),
 ('jaw','head',(0,1.665,.1)),('ear','head',(-.2,1.71,.1)),('eartip','ear',(-.36,1.79,.075))]
for s in(-1,1):
    J+=[(f'clav{s}','chest',(s*.09,1.41,-.03)),(f'arm{s}',f'clav{s}',(s*.262,1.385,-.045)),(f'elbow{s}',f'arm{s}',(s*.302,1.055,-.02)),(f'hand{s}',f'elbow{s}',(s*.343,.80,.10)),
        (f'fing{s}',f'hand{s}',(s*.36,.715,.155)),
        (f'hip{s}','base',(s*.125,.86,-.005)),(f'knee{s}',f'hip{s}',(s*.185,.49,-.01)),(f'foot{s}',f'knee{s}',(s*.213,.15,-.01)),(f'toe{s}',f'foot{s}',(s*.215,.045,.105))]
J+=[('pick','hand-1',(-.354,.72,.16))]
TAIL=np.array([(0,.90,-.12),(.07,.75,-.33),(.2,.645,-.51),(.38,.70,-.62),(.55,.86,-.655),(.68,1.08,-.63),(.76,1.30,-.565),(.80,1.45,-.51)])
for i in range(7):J+=[(f'tail{i or ""}',f'tail{i-1 or ""}' if i else 'base',tuple(TAIL[i]))]
CX=[.085*(k-2) for k in range(5)]
for k,x in enumerate(CX):J+=[(f'clap{k}','base',(x,.965,.24-x*x*2))]
N=[j[0] for j in J];I={n:i for i,n in enumerate(N)};PAR=np.array([I.get(j[1],-1) for j in J]);REST=np.array([j[2] for j in J],float)
def sm(x,a,b):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
