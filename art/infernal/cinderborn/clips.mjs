// Samples the moves for build.py: node clips.mjs prints clip -> [pictures a second, joint -> q, p, s].
import * as M from './moves.mjs';
import {names} from './rig.mjs';
// name: [move, pictures, seconds, does it go round]
export const CLIPS={Idle:['idle',72,4.8,1],Walk:['walk',30,.6,1],Run:['run',30,.6,1],Fuse:['light',61,1,0],Strike:['bump',49,1,0],Hit:['hit',25,.4,0],Fall:['fall',73,1.2,0],Struggle:['struggle',42,1.4,1],Rise:['rise',43,.7,0],Death:['death',105,2.6,0],Climb:['climb',36,.9,1],Roll:['vault',49,1,0],Crawl:['duck',30,.9,1],Swim:['swim',36,1.4,1]};
const r=x=>+x.toFixed(5);
if(process.argv[1]===new URL(import.meta.url).pathname){const out={};
 for(const [name,[move,n,seconds,round]] of Object.entries(CLIPS)){const f=Array.from({length:round?n+1:n},(_,i)=>M[move](i/(round?n:n-1))),tracks={};
  for(const j of names){const t={},q=f.map(p=>p.q[j]),o=f.map(p=>p.o[j]),s=f.map(p=>p.s[j]??1);
   // A joint a clip leaves alone is still written, so one move never shows through another.
   if(name!=='Hit'||q.some(Boolean))t.q=q.flatMap(x=>x?[x.x,x.y,x.z,x.w].map(r):[0,0,0,1]);if(o.some(Boolean)||name!=='Hit'&&/^(base|belly|flame|cheek)/.test(j))t.p=o.flatMap(x=>x?[x.x,x.y,x.z].map(r):[0,0,0]);if(name!=='Hit'&&/^(belly|flame|cheek|vent|fuse)/.test(j))t.s=s.flatMap(x=>[r(x),r(x),r(x)]);
   // One picture is enough for what stays still.
   for(const k in t){const w=k==='q'?4:3;if(t[k].every((x,i)=>Math.abs(x-t[k][i%w])<1e-4))t[k]=t[k].slice(0,w)}
   if(Object.keys(t).length)tracks[j]=t}
  out[name]=[(round?n:n-1)/seconds,tracks]}
 console.log(JSON.stringify(out))}
