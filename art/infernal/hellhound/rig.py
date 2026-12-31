"""Skeleton. Skin weights come with the game's own warg.
The warg was sculpted mid-prowl: body bowed, forepaws thrown out, head turned. So every joint has two places:
B = where it sits in the sculpt, U = where it sits on a warg standing square. C turns (and slightly lengthens) the sculpted
piece round each bone to the square stance; it goes into the inverse bind matrices, so clips are written on the square warg only.
Model units (nose to tail tip = 1); S turns them into metres."""
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np
A=np.array; S=2.6; HY=12.; D2=np.pi/180
ss=lambda x:(lambda u:u*u*(3-2*u))(np.clip(x,0,1))
def Ry(a): c,s=np.cos(a*D2),np.sin(a*D2); return A([[c,0,s],[0,1,0],[-s,0,c]])
def Rx(a): c,s=np.cos(a*D2),np.sin(a*D2); return A([[1,0,0],[0,c,-s],[0,s,c]])
HO=A((-.043,0,.33)); hf=lambda q:(A(q,float)-HO)@Ry(-HY).T+[0,0,.33]     # sculpt -> head's own frame (face straight ahead)
fh=lambda q:(A(q,float)-[0,0,.33])@Ry(HY).T+HO                            # and back
# name, parent, sculpt position, square position or None (= follows from its parent), (heading, pitch) of the piece in the sculpt
J=[('root',None,(0,0,0),(0,0,0),(0,0)),('body','root',(-.060,.285,.005),(0,.330,.055),(-5,2)),('ribs','body',(-.061,.245,.040),None,(-5,2)),
('loin','body',(-.040,.302,-.095),(0,.350,-.045),(-8,2)),('hips','loin',(-.020,.302,-.172),(0,.350,-.125),(-10,1)),
('chest','body',(-.063,.292,.105),(0,.342,.155),(0,-3)),('neck1','chest',(-.062,.300,.185),(0,.362,.232),(2,-13)),('neck2','neck1',(-.056,.288,.245),(0,.378,.293),(7,-20)),('head','neck2',tuple(fh((.004,.268,.300))),(0,.392,.348),(HY,-20)),
('jaw','head',tuple(fh((.004,.222,.328))),None,(HY,-20)),('muzzle','head',tuple(fh((.004,.232,.392))),None,(HY,-20)),
('tongue1','jaw',tuple(fh((.003,.197,.374))),None,(HY,-20)),('tongue2','tongue1',tuple(fh((.003,.179,.3875))),None,(HY,-20)),('tongue3','tongue2',tuple(fh((.003,.165,.398))),None,(HY,-20)),('bite','head',tuple(fh((.004,.183,.408))),None,(HY,-20))]
TB=A([(.008,.315,-.262),(.022,.268,-.316),(.053,.215,-.362),(.083,.163,-.410),(.112,.112,-.448),(.150,.060,-.468)]); TA=(-36,-44,-47,-44,-38)
p=A((0,.362,-.218)); TU=[p]
for k in range(5): p=p+np.linalg.norm(TB[k+1]-TB[k])*A((0,np.sin(TA[k]*D2),-np.cos(TA[k]*D2))); TU.append(p)
for k in range(5): J.append((f'tail{k+1}',f'tail{k}' if k else 'hips',tuple(TB[k]),tuple(TU[k]),None))
for s,x in(('L',1),('R',-1)):
    e={'L':((.012,.325,.303),(.021,.355,.301)),'R':((-.098,.322,.344),(-.105,.353,.352))}[s]
    J+=[(f'ear_{s}','head',e[0],None,(HY,-20)),(f'eartip_{s}',f'ear_{s}',e[1],None,(HY,-20))]
    b={'L':((.035,.350,.130),(.058,.238,.190),(.047,.158,.147),(.034,.057,.262),(.046,.024,.305)),'R':((-.132,.350,.145),(-.125,.240,.210),(-.122,.152,.222),(-.072,.058,.383),(-.064,.026,.432))}[s]
    u=((.055,.392,.205),(.082,.286,.260),(.092,.209,.212),(.086,.072,.314),(.084,.024,.343))
    for n,k,bb,uu in zip(('scapula','shoulder','elbow','wrist','paw'),(None,'scapula','shoulder','elbow','wrist'),b,u): J.append((f'{n}_{s}',f'{k}_{s}' if k else 'chest',bb,(uu[0]*x,uu[1],uu[2]),None))
    J.append((f'tuft_{s}',f'shoulder_{s}',b[2],(u[2][0]*x,u[2][1],u[2][2]),None)) # the long fur behind the elbow hangs on its own joint
    b={'L':((.042,.275,-.195),(.062,.165,-.145),(.073,.118,-.279),(.112,.022,-.250)),'R':((-.068,.275,-.195),(-.090,.175,-.140),(-.082,.118,-.264),(-.100,.022,-.216))}[s]
    u=((.055,.330,-.155),(.080,.218,-.115),(.086,.125,-.220),(.092,.022,-.190))
    for n,k,bb,uu in zip(('hip','stifle','hock','hindpaw'),(None,'hip','stifle','hock'),b,u): J.append((f'{n}_{s}',f'{k}_{s}' if k else 'hips',bb,(uu[0]*x,uu[1],uu[2]),None))
class Rig:
    def __init__(s,names,par,pos): s.names=names; s.ix={n:i for i,n in enumerate(names)}; s.par=[-1 if q is None else s.ix[q] for q in par]; s.pos=pos; s.off=A([q-(pos[k] if k>=0 else 0) for q,k in zip(pos,s.par)])
names=[j[0] for j in J]; IX={n:i for i,n in enumerate(names)}; B=A([j[2] for j in J],float); Up=np.zeros_like(B); C=np.zeros((len(J),3,3))
def fr(d,th): # frame along a bone, hinge axis square to the way the piece faces
    d=d/np.linalg.norm(d); x=A((np.cos(th*D2),0,-np.sin(th*D2))); x=x-(x@d)*d; x/=np.linalg.norm(x); return np.stack([d,x,np.cross(d,x)],1)
NEXT={'scapula':'shoulder','shoulder':'elbow','elbow':'wrist','wrist':'paw','hip':'stifle','stifle':'hock','hock':'hindpaw'}
FACE={'scapula_R':0,'shoulder_R':8,'elbow_R':12,'wrist_R':8,'paw_R':6,'scapula_L':0,'shoulder_L':0,'elbow_L':4,'wrist_L':10,'paw_L':14,'hip_R':-12,'stifle_R':-14,'hock_R':-18,'hindpaw_R':-20,'hip_L':6,'stifle_L':14,'hock_L':34,'hindpaw_L':44}
TOE={'paw_R':3,'paw_L':-5,'hindpaw_R':-4,'hindpaw_L':12} # how far each paw still turns out when square
for i,(n,par,b,u,hp) in enumerate(J):
    if hp is not None: C[i]=Rx(hp[1])@Ry(-hp[0])
    if u is not None: Up[i]=u
    else: k=IX[par]; Up[i]=Up[k]+C[k]@(B[i]-B[k])
for i,(n,par,b,u,hp) in enumerate(J):
    if hp is not None: continue
    if n[:4]=='tail':
        k=int(n[4])-1; db=TB[k+1]-TB[k]; du=TU[k+1]-TU[k]; C[i]=fr(du,0)@fr(db,-np.degrees(np.arctan2(db[0],-db[2])) if k else -10).T; continue
    b_,sd=n.split('_')
    if b_=='tuft': C[i]=C[IX['shoulder_'+sd]]; continue
    if b_ in NEXT:
        m=IX[f'{NEXT[b_]}_{sd}']; db=B[m]-B[i]; du=Up[m]-Up[i]; st=np.linalg.norm(du)/np.linalg.norm(db); C[i]=fr(du,0)@np.diag([st,1,1])@fr(db,FACE[n]).T
    else: C[i]=Ry(TOE[n])@Rx(-7 if n=='paw_R' else 0)@Ry(-FACE[n])
U=Rig(names,[j[1] for j in J],Up); G=Rig(names,[j[1] for j in J],Up*S)
