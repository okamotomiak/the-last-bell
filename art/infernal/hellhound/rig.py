"""Skeleton. Lengths are in units of K of the Host's own, so that nose to tail tip is about 1.
The sculpt stands almost square: only the head looks a little to its right and the tail hangs to that side. J holds every joint
where it sits in the sculpt; TURN and the middle line below put them straight, and hmesh.py takes the skin along."""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np
A=np.array; D2=np.pi/180; K=4.2
ss=lambda x:(lambda u:u*u*(3-2*u))(np.clip(x,0,1))
def Ry(a): c,s=np.cos(a*D2),np.sin(a*D2); return A([[c,0,s],[0,1,0],[-s,0,c]])
def Rx(a): c,s=np.cos(a*D2),np.sin(a*D2); return A([[1,0,0],[0,c,-s],[0,s,c]])
# name, parent, place in the sculpt, in the Host's units
J=[('root',None,(0,0,0)),('body','root',(.05,1.36,.12)),('ribs','body',(.07,1.18,.22)),('loin','body',(.01,1.37,-.20)),('hips','loin',(-.01,1.36,-.50)),
('chest','body',(.06,1.40,.50)),('neck1','chest',(.07,1.43,.84)),('neck2','neck1',(.08,1.42,1.08)),('head','neck2',(.05,1.41,1.36)),
('jaw','head',(-.03,1.19,1.60)),('muzzle','head',(-.05,1.24,1.78)),('leash','neck2',(.03,.985,1.16))] # leash: the bell, from the ring it hangs on
TB=A([(-.02,1.36,-.80),(-.10,1.28,-1.02),(-.18,1.21,-1.24),(-.25,1.15,-1.46),(-.32,1.09,-1.68),(-.39,1.01,-1.88)])
for k in range(5): J.append((f'tail{k+1}',f'tail{k}' if k else 'hips',tuple(TB[k])))
J.append(('tailEnd','tail3',(-.165,1.18,-1.307))) # carries no skin: the game draws the mark on the ground behind it from here
for s in 'LR':
    l=s=='L'; J+=[(f'ear_{s}','head',(.15,1.53,1.55) if l else (-.20,1.53,1.46)),(f'eartip_{s}',f'ear_{s}',(.17,1.67,1.63) if l else (-.25,1.65,1.51))]
    for n,k,b in zip(('scapula','shoulder','elbow','wrist','paw'),(None,'scapula','shoulder','elbow','wrist'),
        ((.27,1.58,.50),(.38,1.12,.74),(.41,.83,.57),(.45,.36,.74),(.47,.11,.89)) if l else ((-.15,1.58,.43),(-.27,1.12,.65),(-.33,.83,.47),(-.41,.36,.62),(-.465,.11,.78))): J.append((f'{n}_{s}',f'{k}_{s}' if k else 'chest',b))
    for n,k,b in zip(('hip','stifle','hock','hindpaw'),(None,'hip','stifle','hock'),
        ((.22,1.28,-.55),(.31,.93,-.44),(.39,.52,-.90),(.50,.12,-.80)) if l else ((-.25,1.28,-.55),(-.33,.93,-.44),(-.41,.52,-.95),(-.50,.12,-.84))): J.append((f'{n}_{s}',f'{k}_{s}' if k else 'hips',b))
names=[j[0] for j in J]; IX={n:i for i,n in enumerate(names)}; B=A([j[2] for j in J],float)/K; Up=np.zeros_like(B); C=np.tile(np.eye(3),(len(J),1,1))
TURN={'neck2':4,'head':11,'jaw':11,'muzzle':11,'ear_L':11,'ear_R':11,'eartip_L':11,'eartip_R':11,'tail1':-9,'tail2':-18,'tail3':-18,'tail4':-18,'tail5':-18,'tailEnd':-18}
MID=('body','loin','hips','chest','neck1','neck2','head','tail1')
for i,(n,par,b) in enumerate(J):
    C[i]=Ry(TURN.get(n,0))
    if par: k=IX[par]; Up[i]=Up[k]+C[k]@(B[i]-B[k])
    if n in MID: Up[i,0]=0
TU=[Up[IX[f'tail{k+1}']] for k in range(5)]; TU.append(TU[4]+C[IX['tail5']]@((TB[5]-TB[4])/K))
class Rig:
    def __init__(s,names,par,pos): s.names=names; s.ix={n:i for i,n in enumerate(names)}; s.par=[-1 if q is None else s.ix[q] for q in par]; s.pos=pos; s.off=A([q-(pos[k] if k>=0 else 0) for q,k in zip(pos,s.par)])
U=Rig(names,[j[1] for j in J],Up)
