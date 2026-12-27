# same.py <a> <b>: where two records of the axeman's scene differ: the two men, everything drawn, blood and dust, sounds, knocks
import json,sys,glob,os,struct
D=os.path.dirname(os.path.abspath(__file__)); a,b=sys.argv[1:3]; fs=sorted(os.path.basename(f) for f in glob.glob(f'{D}/{a}/*.json')); n=bad=0; tot={}
for f in fs:
    p=f'{D}/{b}/{f}'
    if not os.path.exists(p): print('missing',f); bad+=1; continue
    A,B=json.load(open(f'{D}/{a}/{f}')),json.load(open(p)); n+=1; out=[]
    for c in ('men','all','fx','cues'):
        d=[x['t'] for x,y in zip(A['rows'],B['rows']) if x[c]!=y[c]]
        if d: out.append(f'{c}: {len(d)} ticks from {d[0]} to {d[-1]}'); tot[c]=tot.get(c,0)+1
        if d and c=='men':
            ra,rb=[open(f'{D}/{x}/{f[:-5]}.bin','rb').read() for x in (a,b)]; k=len(ra)//291; i=(d[0]+20)*k; q=struct.unpack(f'{k//4}f',ra[i:i+k]),struct.unpack(f'{k//4}f',rb[i:i+k]); m=max(range(k//4),key=lambda j:abs(q[0][j]-q[1][j])); out.append(f'worst there {q[0][m]:.4f} against {q[1][m]:.4f} at number {m}')
    if A.get('knocks')!=B.get('knocks'): out.append('knocks differ')
    if out: bad+=1; print(f[:-5],'|',' | '.join(out))
print(n,'kills compared,',bad,'differ',tot)
