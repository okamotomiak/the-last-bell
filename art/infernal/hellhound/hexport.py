"""hexport.py [clip..] -> public/actors/hellhound.glb, in the units and with the clip names the game asks for"""
import sys,subprocess; from hclips import *; sys.path.insert(0,str(hmesh.REPO/'art/infernal')); from kit import Model
NAME={'Stand':'Idle','Bite':'Strike','Sit':'Crouch','Howl':'Ring'}; RATE={'Stand':20,'Scent':24,'Howl':20,'Bite':60,'Maul':60,'Leap':40,'Land':40,'Hit':40}
def bake(n):
    a=CL[n](); f=max(2,round(a.T*RATE.get(n,30))); at=np.linspace(0,a.F-1,f+1); i=np.minimum(at.astype(int),a.F-2); u=(at-i)[:,None]; out={}
    for j,q in enumerate(U.names):
        if n=='Hit' and q.startswith('link'): continue
        x=X.from_matrix(a.R[q]).as_quat(); x*=np.cumprod(np.r_[1,np.where((x[1:]*x[:-1]).sum(1)<0,-1,1)])[:,None]; x=x[i]*(1-u)+x[i+1]*u; d=(a.d[q][i]*(1-u)+a.d[q][i+1]*u)*hmesh.K
        x/=np.linalg.norm(x,axis=1,keepdims=True); t={'q':x[:1] if np.ptp(x,0).max()<2e-4 else x}
        if np.abs(d).max()>1e-5 or q in MOVES: t['p']=d[:1] if np.ptp(d,0).max()<2e-4 else d
        out[q]=t
    if 'ribs' in a.sc: r=a.sc['ribs']; out['ribs']['s']=r[i]*(1-u)+r[i+1]*u
    return n,f/a.T,out
MOVES={LEG[L][1] for L in FEET}|{'body'}
if __name__=='__main__':
    from multiprocessing import Pool
    m=np.load(hmesh.OUT); K_=hmesh.K; w=np.zeros((len(m['P']),len(U.names)+1))
    m={k:m[k] for k in m.files}; tmp=hmesh.OUT.with_suffix('.order'); m['T'].astype('<u4').tofile(tmp); subprocess.run(['node',hmesh.HERE/'order.mjs',tmp],cwd=hmesh.REPO,check=True); o=np.fromfile(tmp,'<u4'); tmp.unlink()
    m['T'],to=o[:m['T'].size].reshape(-1,3),o[m['T'].size:]; back=np.argsort(to)[:(to<2**32-1).sum()]
    for k in 'P N UV J W'.split(): m[k]=m[k][back]
    for k in range(4): np.add.at(w,(np.arange(len(w)),m['J'][:,k]),m['W'][:,k]/255.)
    M=Model('hellhound',m['P']*K_,m['N'],m['UV'],m['T'].ravel())
    for i,q in enumerate(U.names): M.joint(q,U.names[U.par[i]] if U.par[i]>=0 else None,U.pos[i]*K_)
    END=np.array([-.83,.1,-.64]); last=f'link{NL-1}'; M.joint('leash',last,END) # carries no skin: the game draws the drag mark where its resting place goes
    M.w=w
    with Pool(4) as p: done=p.map(bake,list(CL),chunksize=1)
    for n,fps,t in done:
        if n!='Hit': t['leash']={'p':np.array([U.pos[IX[last]]*K_-END])}
        s='ribs' in t and t['ribs'].get('s'); 
        if s is None or s is False: t['ribs']['s']=np.ones((1,3))
        M.clip(NAME.get(n,n),fps,t)
    M.save(hmesh.REPO/'public/actors/hellhound.glb')
