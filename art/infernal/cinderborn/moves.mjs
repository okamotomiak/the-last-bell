// Every move of the Cinderborn as a function of how far it is, 0 to 1. In place, in the model's own size.
import {T,V,Q,E,org,par,solve,like,SIDES,mats,turn} from './rig.mjs';import fs from 'node:fs';
const {sin,cos,PI,max,min,abs}=Math,TAU=2*PI,mix=(a,b,t)=>a+(b-a)*t;
export const smooth=(x,a=0,b=1)=>{x=max(0,min(1,(x-a)/(b-a)));return x*x*(3-2*x)};
/** gait.json holds one stride of two people as smooth loops, both halves alike: a run and a heavy man's walk. See README.md. */
const curve=v=>t=>{const x=(((t%1)+1)%1)*v.length,i=Math.floor(x),f=x-i,n=v.length,[a,b,c,d]=[-1,0,1,2].map(k=>v[(i+k+n)%n]);return .5*(2*b+(c-a)*f+(2*a-5*b+4*c-d)*f*f+(3*b-a-3*c+d)*f*f*f)};
const wake=o=>Array.isArray(o)?curve(o):typeof o==='object'?Object.fromEntries(Object.entries(o).map(([k,v])=>[k,wake(v)])):o;
const {run:RUN,walk:WALK}=wake(JSON.parse(fs.readFileSync(new URL('./gait.json',import.meta.url),'utf8')));
/** Where his hips are, from the height the moves are written in. */
const up=y=>.73+(y-.835)*.75,AY=.155;
const HEEL=[V(0,-AY,-.09),V(0,-AY,.25)];
/** keeps the whole boot out of the ground */
export function boot(p,q,floor=0){let low=9;for(const h of HEEL)low=min(low,h.clone().applyQuaternion(q).y+p.y);if(low<floor)p.y+=floor-low;return p}
export const STRIDE=2.2;
/** The match in his mouth as a whip of three lengths, and the sparks at its tip. burnt is how much of it is gone. */
export function fuse(P,bend,burnt=0){const left=k=>max(.03,min(1,(1-burnt)*3-k));for(let k=0;k<3;k++){P.q['stem'+k]=E(...bend(k*1.6));P.s['stem'+k]=k?left(k)/left(k-1):left(0)}
 const {M}=mats(P),n=min(2,max(0,Math.ceil((1-burnt)*3)-1)),tip=(n<2?org['stem'+(n+1)]:org.fuse).clone().applyMatrix4(M['stem'+n]).applyMatrix4(M.head.clone().invert());P.o.fuse=tip.sub(org.fuse);return P}
/** The leather round his hips: it trails, and a lifted thigh pushes it out. lean is how far his hips are tipped. */
export function leaves(P,front=0,back=front,side=0){const lift=s=>{const q=P.q['hip'+s];return q?max(0,V(0,-1,0).applyQuaternion(q).z-.35):0};P.q.hemF=E(-front-.55*max(lift(1),lift(-1)),0,0);P.q.hemB=E(-back,0,0);for(const s of SIDES)P.q['hem'+s]=E(0,0,side+s*.12*lift(s));return P}
function stride(G,t,o){const S={feet:{},arms:{}},k=o.stride/G.go,b=(f,a=1)=>f(t)*a;
 S.p=V(b(G.p.x,o.sway)+0,up(.87+(G.p.y(t)-o.tall)*o.bob)-(o.sink??0),b(G.p.z));
 S.q=E(o.hips+b(G.q.x,.6),b(G.q.y,o.twist),b(G.q.z,o.roll)+o.waddle*cos(TAU*(t-.12)));
 S.chest=E(o.lean+(G.chest.x(t)-G.chest.x0)*1.2+o.nod*sin(2*TAU*(t-.05)),b(G.chest.y,o.twist*1.2)+o.shoulder*-cos(TAU*t),b(G.chest.z,.5)+o.tilt*cos(TAU*(t-.12)));
 S.head=E(o.look+o.nod*.7*sin(2*TAU*(t-.16)),-o.shoulder*.25*-cos(TAU*t),o.tilt*-.5*cos(TAU*(t-.2)));
 for(const s of SIDES){const u=(((s>0?t:t+.5)%1)+1)%1,on=o.on,down=u<on,a=max(o.toe0,min(o.toe1,G.foot.pitch(u)))*(down?smooth(abs(u/on-.36),.1,.45):1),q=E(a,s*o.out,0),front=on*o.stride/2+o.under;
  // On the ground the boot goes back exactly as fast as he goes forward, over its toe or its heel. In the air it swings through.
  let z;const mz=x=>G.foot.z(x)*o.stride/G.go;if(down)z=front-u*o.stride;else{const v=(u-on)/(1-on),e=v*v*(3-2*v);z=mz(u)+(front-on*o.stride-mz(on))*(1-e)+(front-mz(1))*e}
  const piv=HEEL[a>0?1:0],r=piv.clone().applyQuaternion(E(a,0,0)),air=down?0:sin(PI*(u-on)/(1-on)),p=V(s*o.wide,-r.y+max(0,(G.foot.y(u)-.068)*o.lift)*smooth(air,0,.75)+.03*air,z+piv.z-r.z);S.feet[s]={p:boot(p,q),q,pole:V(s*.32,.1,1)};
  S.arms[s]=o.arm(s,u,t)}
 return S}
for(const G of [RUN,WALK]){let x=0;for(let i=0;i<24;i++)x+=G.chest.x(i/24)/24;G.chest.x0=x}
export function run(t){
 const S=stride(RUN,t,{stride:STRIDE,sway:1,tall:.86,bob:1.35,hips:.05,twist:1.3,roll:.9,waddle:.05,lean:.3,nod:.045,shoulder:.16,tilt:.09,look:-.02,toe0:-.4,toe1:1.15,lift:.66,on:.31,wide:.42,under:-.02,out:.16,
  arm:(s,u)=>{const c=cos(TAU*(u-.02)),fwd=-c;return{p:V(s*(.83-.05*fwd),1.05+.15*fwd*fwd+.09*fwd,.09+.33*fwd),pole:V(s*1,-.1,-.7),h:E(-.35+.25*sin(TAU*u),0,s*.15),g:E(0,0,-s*1.05)}}});
 const P=solve(S);
 // the furnace rides a beat behind the hips, the bell a beat behind the furnace
 const y=RUN.p.y,late=y(t-.09)-.81;P.o.belly=V(.012*cos(TAU*(t-.3)),(late)*-.55,0);P.q.belly=E(-late*.8,0,.05*cos(TAU*(t-.27)));
 P.q.bell=E(.5*sin(2*TAU*(t-.2)),0,.42*cos(TAU*(t-.35)));
 for(const s of SIDES){P.o['cheek'+s]=V(0,-(y(t-.13)-.81)*.55,0);P.s['cheek'+s]=1+.05*sin(2*TAU*(t-.1))}
 fuse(P,k=>[-.1+.13*sin(2*TAU*(t-.1-.05*k)),.04-.09*cos(TAU*(t-.1-.04*k)),.05*sin(2*TAU*(t-.12*k))]);P.s.fuse=1+.1*sin(6*TAU*t);leaves(P,.12+.16*sin(2*TAU*(t-.16)),.10+.16*sin(2*TAU*(t-.10)),.10*cos(TAU*(t-.3)));return P}
export function walk(t){
 const S=stride(WALK,t,{stride:STRIDE/2,sway:1.2,tall:.87,bob:1.2,hips:-.02,twist:1.1,roll:1,waddle:.075,lean:-.05,nod:.02,shoulder:.12,tilt:.11,look:.02,sink:.035,toe0:-.35,toe1:.8,lift:1.15,on:.60,wide:.45,under:-.01,out:.24,
  arm:(s,u)=>{const c=-cos(TAU*(u-.04));return{p:V(s*(.79+.02*c),.92+.04*c*c,.1+.17*c),pole:V(s*1,0,-.8),h:E(-.1+.15*sin(TAU*(u-.1)),0,s*.2),g:E(0,0,-s*.45)}}});
 const P=solve(S),y=WALK.p.y,late=y(t-.1)-.82;P.o.belly=V(.016*cos(TAU*(t-.3)),-late*.5,0);P.q.belly=E(0,0,.05*cos(TAU*(t-.25)));P.q.bell=E(.18*sin(2*TAU*(t-.2)),0,.3*cos(TAU*(t-.33)));
 for(const s of SIDES)P.o['cheek'+s]=V(0,-(y(t-.13)-.82)*.4,0);
 fuse(P,k=>[.05*sin(2*TAU*(t-.1-.05*k)),-.07*cos(TAU*(t-.1-.05*k)),0]);P.s.fuse=1+.08*sin(4*TAU*t);leaves(P,.05+.09*sin(2*TAU*(t-.16)),.05+.09*sin(2*TAU*(t-.1)),.10*cos(TAU*(t-.3)));return P}
/** a smooth line through [when, value] points, flat where it turns round */
export function line(k){const n=k.length,d=[],m=[];for(let i=0;i<n-1;i++)d[i]=(k[i+1][1]-k[i][1])/(k[i+1][0]-k[i][0]);for(let i=0;i<n;i++){const a=d[i-1],b=d[i];m[i]=i===0||i===n-1?0:a*b<=0?0:3*((k[i+1][0]-k[i-1][0]))/((2*k[i+1][0]-k[i][0]-k[i-1][0])/a+(k[i+1][0]+k[i][0]-2*k[i-1][0])/b)}
 return t=>{if(t<=k[0][0])return k[0][1];if(t>=k[n-1][0])return k[n-1][1];let i=0;while(t>k[i+1][0])i++;const h=k[i+1][0]-k[i][0],u=(t-k[i][0])/h,u2=u*u,u3=u2*u;return(2*u3-3*u2+1)*k[i][1]+(u3-2*u2+u)*h*m[i]+(3*u2-2*u3)*k[i+1][1]+(u3-u2)*h*m[i+1]}}
const lines=o=>{const f=Object.fromEntries(Object.entries(o).map(([k,v])=>[k,line(v)]));return t=>Object.fromEntries(Object.entries(f).map(([k,g])=>[k,g(t)]))};
const L=lines({
 y:[[0,.80],[.07,.735],[.17,.80],[.24,.79],[.36,.815],[.45,.60],[.485,.575],[.54,.95],[.62,1.2],[.74,1.33],[.86,1.27],[1,1.06]],
 z:[[0,0],[.07,-.13],[.18,-.04],[.36,-.05],[.46,-.06],[.54,.12],[.65,.16],[1,.1]],
 hip:[[0,.05],[.07,-.22],[.18,-.05],[.36,-.12],[.46,.36],[.54,.36],[.64,.62],[.8,.9],[1,1.16]],
 lean:[[0,.28],[.075,-.30],[.18,-.08],[.36,-.30],[.46,.62],[.54,.16],[.64,.22],[.8,.55],[1,.92]],
 head:[[0,0],[.08,.22],[.2,.0],[.36,-.42],[.46,-.1],[.55,-.32],[.66,-.3],[.8,-.38],[1,-.42]],
 air:[[0,0],[.52,0],[.6,1],[1,1]],
 hx:[[0,.82],[.08,.86],[.2,.80],[.28,.72],[.38,.74],[.46,.80],[.56,.86],[.68,.96],[1,.99]],
 hy:[[0,1.0],[.08,1.36],[.2,1.12],[.28,1.0],[.38,.98],[.47,1.12],[.56,1.62],[.66,1.72],[.8,1.62],[1,1.56]],
 hz:[[0,.1],[.08,.42],[.2,.36],[.28,.42],[.38,.40],[.465,-.24],[.575,.34],[.66,.36],[.8,.16],[1,.02]],
 fz:[[0,.14],[.07,.285],[.17,.05],[1,.05]],wide:[[0,.25],[.1,.31],[.3,.33],[.5,.33],[1,.33]],
 belly:[[0,1],[.12,1],[.25,1.045],[.4,1.10],[.475,1.01],[.55,1.07],[.7,1.12],[.85,1.2],[.95,1.25],[1,1.32]],
 cheek:[[0,1],[.14,.92],[.36,1.42],[.46,1.36],[.54,1.12],[.8,1.4],[1,1.62]],
 burn:[[0,0],[.08,.06],[.5,.52],[.8,.86],[.9,.97],[1,.99]],shake:[[0,0],[.14,.1],[.42,1],[.47,.3],[.56,.2],[.8,.7],[1,1.3]]});
/** Eases joints that a reach swings round too fast: a mean over a few neighbours. */
const eased=(f,js,h)=>t=>{const P=f(t);for(const j of js){const a=P.q[j].clone(),sum=[0,0,0,0];for(let k=-3;k<=3;k++){const q=f(max(0,min(1,t+k*h))).q[j],w=Math.exp(-k*k/4)*(q.dot(a)<0?-1:1);['x','y','z','w'].forEach((c,i)=>{sum[i]+=q[c]*w})}P.q[j]=new T.Quaternion(...sum).normalize()}return P};
const ARMS=['arm-1','arm1','elbow-1','elbow1'];
export const light=t=>eased(leap,ARMS,.021)(t);
/** The fuse: he skids to a stop, swells, sinks and throws himself belly first. t is the 60 ticks from 0 to 1, off the ground from half way. */
function leap(t){const k=L(t),S={feet:{},arms:{}},w=t*60/60*TAU,rat=sin(w*17)*k.shake,rat2=sin(w*21+1)*k.shake,on=1-k.air;
 S.p=V(.006*rat+.02*sin(w*6)*smooth(t,.16,.24)*(1-smooth(t,.38,.44)),up(k.y)+.004*rat2,k.z);S.q=E(k.hip,.05*sin(w*6)*smooth(t,.16,.24)*(1-smooth(t,.38,.44)),.10*sin(w*2)*k.air);
 S.chest=E(k.lean+.012*rat,.02*rat2,.06*sin(w*6)*smooth(t,.16,.24)*(1-smooth(t,.38,.44))+.12*sin(w*2-.3)*k.air);S.head=E(k.head+.02*rat2,.09*rat*.4,.05*rat);
 const stamp=smooth(t,.17,.2)*(1-smooth(t,.35,.39));
 for(const s of SIDES){const pump=max(0,sin(w*6)*s)*stamp;const grd=V(s*(k.wide+.17),AY+.09*pump,k.fz+(s>0?.1:-.06)*(1-smooth(t,.08,.2))),gq=E((t<.17?-.3*smooth(t,.0,.05)*(1-smooth(t,.09,.16)):0)+.25*pump+1.0*smooth(t,.49,.55),s*.26,0);boot(grd,gq);
  const kick=sin(w*3.4+(s>0?0:PI)),loc=V(s*(.46+.05*k.air),-.50+.07*kick,-.10-.16*kick-.10*smooth(t,.6,.8)),aq=S.q.clone().multiply(E(.75+.25*kick,s*.3,0)),ap=loc.applyQuaternion(S.q).add(S.p);
  S.feet[s]={p:grd.lerp(ap,k.air),q:gq.slerp(aq,k.air),pole:V(s*.42,.1,1).applyQuaternion(S.q)};
  const flap=k.air*(.05*sin(w*4+(s>0?0:1.3)));S.arms[s]={p:V(s*(k.hx+.01*rat),k.hy+flap+.01*rat2,k.hz+flap*.6),pole:V(s*mix(1,.6,smooth(t,.38,.44)),mix(-.1,-1,smooth(t,.38,.44)),mix(-.7,-.15,smooth(t,.38,.44))),h:E(mix(-.2,-.5,k.air),0,s*mix(.1,-.35,k.air)),g:E(0,0,-s*mix(.35,-.3,k.air)*(1+.2*rat))}}
 const P=solve(S);P.s.belly=k.belly*(1+.022*rat*(t>.5?1.4:1));P.q.belly=E(.015*rat2,0,.02*rat);P.o.belly=V(0,.0,.02*k.shake);P.q.bell=E(.5*rat2*.5-k.lean*.7,0,.5*rat);
 for(const s of SIDES){P.s['cheek'+s]=k.cheek*(1+.02*rat);}
 fuse(P,i=>[.09*sin(w*8-i*.9)*(.4+k.shake)-.05*k.air,.10*sin(w*7-i*.8)*(.4+k.shake),0],k.burn);P.s.fuse=mix(1.05,1.75,smooth(t,.05,1))*(1+.16*sin(w*23));
 leaves(P,-.10*smooth(t,.05,.3)+.5*k.air+.06*rat,.10+.55*k.air-.08*rat2-.25*smooth(t,.46,.55)*(1-k.air),.25*k.air);return P}
/** Standing about: he breathes, shifts his weight, pats the furnace and puffs. 4.8 s round. */
export function idle(t){const S={feet:{},arms:{}},b=sin(TAU*2*t),sway=sin(TAU*t),pat=x=>{const u=t-x;return u<0||u>.1?0:sin(PI*u/.1)},tap=max(pat(.52),pat(.6),pat(.68)),puff=smooth(t,.74,.84)*(1-smooth(t,.86,.9)),turnh=smooth(t,.08,.16)*(1-smooth(t,.36,.46));
 S.p=V(.045*sway,.73+.008*b-.012*abs(sway),-.01);S.q=E(-.03,.03*sway,.035*sway);S.chest=E(-.09-.02*b-.05*puff,.05*sway+.10*turnh,-.035*sway);S.head=E(.05-.02*b+.08*tap-.10*puff,.46*turnh-.05,.05*sway-.06*turnh);
 for(const s of SIDES){const q=E(0,s*.32,0),p=V(s*.48,AY,s*.02);S.feet[s]={p,q,pole:V(s*.42,0,1)};const up=s<0?tap:0,on=s<0?smooth(t,.40,.52)*(1-smooth(t,.71,.86)):0;
  S.arms[s]={p:V(s*mix(.775+.01*b,.56,on)+s*.07*up,mix(.86+.012*b,1.18,on),mix(.12+.02*sway,.66,on)+.07*up),near:mix(1.2,1.08+.14*up,on),pole:V(s*1,mix(0,-.5,on),-.6),h:E(mix(-.05,-.2,on),0,-s*mix(-.05,1.1,on)),g:E(0,0,-s*(.22+.06*b*s+.25*on-.5*up))}}
 const P=solve(S);P.s.belly=1+.012*b+.02*puff;P.q.belly=E(-.012*tap,0,-.02*sin(TAU*(t-.08)));P.q.bell=E(.10*sin(TAU*(3*t-.1))*.5+.12*tap,0,.10*sin(TAU*(t-.12)));for(const s of SIDES)P.s['cheek'+s]=1+.02*b+.34*puff;
 fuse(P,k=>[.035*sin(TAU*(2*t-.06*k)),-.05*sin(TAU*(t-.05*k))-.10*turnh*sin(PI*smooth(t,.08,.3))*.5,.02*sin(TAU*(3*t-.1*k))]);P.s.fuse=1+.07*sin(TAU*9*t)+.35*puff;leaves(P,.02*b,.02*b,.05*sin(TAU*(t-.1)));return P}

const stance=(S,w=.3,out=.3,z=0)=>{for(const s of SIDES){const q=E(0,s*out,0);S.feet[s]={p:V(s*w,.17,z*s),q,pole:V(s*.42,0,1)}}};
const B=lines({y:[[0,.83],[.3,.73],[.5,.86],[.62,.84],[1,.83]],z:[[0,0],[.3,-.13],[.52,.24],[.66,.18],[1,0]],hip:[[0,-.02],[.3,.22],[.52,-.30],[.7,-.12],[1,-.02]],lean:[[0,-.08],[.3,.30],[.52,-.42],[.7,-.12],[1,-.08]],head:[[0,.04],[.3,-.24],[.5,.36],[.6,.02],[1,.04]],hz:[[0,.1],[.3,.28],[.52,-.42],[.7,-.2],[1,.1]],hy:[[0,.88],[.3,1.06],[.52,1.12],[1,.88]],step:[[0,0],[.3,0],[.5,1],[.72,1],[.95,0]],jar:[[0,0],[.54,0],[.56,1],[.8,.15],[1,0]]});
/** A shove with the whole furnace. It lands at 55%. */
export function bump(t){const k=B(t),S={feet:{},arms:{}},r=k.jar*sin(t*95);S.p=V(0,up(k.y),k.z);S.q=E(k.hip,0,0);S.chest=E(k.lean,0,.02*r);S.head=E(k.head,.05*r,0);
 for(const s of SIDES){const go=s>0?k.step:0,q=E(s<0?.55*k.step:0,s*.26,0),p=V(s*.47,AY+.12*sin(PI*min(1,go))*(s>0?1:0),go*.34-.02);S.feet[s]={p:boot(p,q),q,pole:V(s*.4,0,1)};S.arms[s]={p:V(s*.8,k.hy,k.hz),pole:V(s,-.1,-.6),h:E(-.2,0,s*.2),g:E(0,0,-s*.9)}}
 const P=solve(S);P.q.belly=E(-.10*k.jar*cos(t*60),0,.03*r);P.o.belly=V(0,0,-.05*k.jar);P.q.bell=E(.9*r,0,.7*k.jar*cos(t*70));for(const s of SIDES)P.s['cheek'+s]=1+.12*smooth(t,.1,.3)*(1-smooth(t,.5,.56))+.05*r;
 fuse(P,i=>[.35*k.jar*cos(t*42-i*.7)-.4*(k.lean+.08)*.25,.1*r,0]);P.s.fuse=1+.5*k.jar;leaves(P,-.5*k.hip+.25*r,.5*k.hip+.25*r,0);return P}
const free=(P,n,q)=>{P.q[n]=q};
function pose0(){return{q:{},o:{},s:{}}}
/** A figure off its feet: the furnace's middle at c, tipped forward by tip, rolled by roll. on is how firmly the boots still stand. */
const MID=V(0,1,.02);
function tumble(k,limbs){const S={feet:{},arms:{}};S.q=E(k.tip,k.yaw??0,0).multiply(E(0,0,k.roll));S.chest=S.q.clone().multiply(E(k.bend??0,0,0));
 const hang=org.chest.clone().sub(org.base),mid=MID.clone().sub(org.chest);S.p=V(k.cx??0,k.cy,k.cz).sub(mid.applyQuaternion(S.chest)).sub(hang.applyQuaternion(S.q));S.head=E(k.nod,k.look??0,0);
 for(const s of SIDES){const L=limbs(s),loc=L.foot.clone().multiply(V(1,.82,1)).add(V(s*.16,0,0)).applyQuaternion(S.q).add(S.p),q=S.q.clone().multiply(E(L.toe,s*.3,0)),g=V(s*.47,AY,L.gz??0),gq=E(L.gt??0,s*.28,0);boot(g,gq);boot(loc,q);S.feet[s]={p:g.lerp(loc,1-k.on),q:gq.slerp(q,1-k.on),pole:V(s*.5,.1,1).applyQuaternion(S.q)};S.arms[s]={p:L.hand,pole:L.elbow??V(s*.8,-.5,-.5),h:L.wrist??E(-.2,0,0),g:E(0,0,-s*L.curl)}}
 return solve(S)}
/** Lying on the furnace, rocking. a turns once round. The first and last picture of this one is where the falls end. */
function sprawl(a,go=1){const k={cy:.735,cz:.80+.03*sin(a)*go,tip:1.46+.13*sin(a)*go,roll:.13*sin(a+.0)*go,bend:.04*sin(a)*go,nod:-.52+.14*sin(2*a)*go,look:.3*sin(a)*go,on:0};
 return{k,limbs:s=>{const w=2*a+(s>0?0:PI),c=go*sin(w),d=go*(cos(w)-cos(s>0?0:PI));return{foot:V(s*(.34+.03*c),-.60+.07*c,-.10-.15*c),toe:.75+.35*c,hand:V(s*(.90+.03*c),1.55+.13*c,.24+.05*d),curl:.35+.35*c}}}}
const dress=(P,a,j=0)=>{P.q.bell=E(-.75+.25*sin(2*a),0,.35*sin(a));for(const s of SIDES)P.s['cheek'+s]=1.06+.07*sin(2*a);fuse(P,k=>[-.10+.13*sin(2*a-k*.7)-j*.25,.10*sin(a-k*.6),0]);P.s.fuse=1.05+.12*sin(5*a);leaves(P,.1+.05*sin(2*a),.55+.10*sin(2*a-.7)+.4*j,.10*sin(a));return P};
export function struggle(t){const {k,limbs}=sprawl(TAU*t);return dress(tumble(k,limbs),TAU*t)}
const F=lines({cy:[[0,1.10],[.10,1.12],[.2,1.08],[.36,.74],[.42,.735],[.54,.90],[.66,.735],[.76,.77],[.86,.735],[1.2,.735]],cz:[[0,.12],[.12,.24],[.36,.66],[.54,.74],[.66,.78],[1.2,.80]],
 tip:[[0,.12],[.12,.42],[.36,1.36],[.52,1.16],[.68,1.62],[.86,1.40],[1.04,1.49],[1.2,1.46]],roll:[[0,0],[.2,-.12],[.4,-.05],[.56,.22],[.78,-.16],[1,.05],[1.2,0]],bend:[[0,.05],[.2,.2],[.4,-.12],[.6,.05],[1.2,0]],nod:[[0,0],[.14,-.35],[.38,-.1],[.5,-.75],[.7,-.35],[.9,-.6],[1.2,-.52]],
 on:[[0,1],[.12,1],[.27,0],[1.2,0]],hx:[[0,.82],[.14,1.0],[.4,.86],[.6,.98],[1.2,.90]],hy:[[0,1.02],[.13,1.62],[.34,1.50],[.52,1.78],[.7,1.5],[1.2,1.55]],hz:[[0,.12],[.13,.30],[.34,.38],[.52,.10],[.7,.30],[1.2,.24]],
 fy:[[0,-.70],[.3,-.60],[.5,-.52],[.66,-.64],[.86,-.56],[1.2,-.60]],fz:[[0,-.1],[.34,-.28],[.5,-.36],[.68,-.04],[.9,-.18],[1.2,-.10]],jar:[[0,0],[.35,0],[.38,1],[.56,.1],[.66,.1],[.68,.5],[.9,0],[1.2,0]],go:[[0,0],[1.2,1]]});
/** Seconds. He trips, comes down on the furnace, bounces once and lies there kicking. */
function drop(t,cool=0,slack=0){const k=F(t),a=TAU*(t/1.2);const f=t<1.2?1:0,l=smooth(t,1.2,2);k.look=.0;k.on=max(0,min(1,k.on));
 if(slack){k.roll+=.20*slack;k.nod=mix(k.nod,.30,slack);k.look=.55*slack;k.tip+=.05*slack}
 const P=tumble(k,s=>{const w=t*TAU*2.1+(s>0?0:PI),live=f*(1-slack)*smooth(t,.1,.3)*(1-smooth(t,.8,1.2)),c=sin(w)*live;const x={foot:V(s*.34,k.fy+.05*c,k.fz-.10*c),toe:mix(.4,.75,smooth(t,.1,.4))+.2*c,gz:s>0?.16:-.14,gt:s>0?0:.55*smooth(t,0,.12),hand:V(s*k.hx,k.hy+.08*c,k.hz-.06*c),curl:.35+.3*c-.5*smooth(t,.05,.15)*(1-smooth(t,.4,.6))};
  if(slack){x.foot.lerp(V(s*(s>0?.44:.36),s>0?-.60:-.66,s>0?.06:-.02),slack);x.toe=mix(x.toe,.95,slack);x.hand.lerp(s>0?V(.93,1.30,.36):V(-.86,1.62,.34),slack);x.curl=mix(x.curl,.55,slack)}return x});
 const r=k.jar*sin(t*70);dress(P,t<1.2?a:0,k.jar*.5);P.q.belly=E(.03*r,0,.04*r);P.q.bell=E(-.75*smooth(k.tip,.2,1.4)+.6*r,0,.6*k.jar*cos(t*50));
 if(cool||slack){P.s.belly=1-.04*cool;for(const s of SIDES)P.s['cheek'+s]=mix(P.s['cheek'+s],.86,cool);fuse(P,i=>[mix(-.10,.12,cool),.06*cool,0]);P.s.fuse=max(.001,(1-smooth(cool,0,.45))*(1.05+.35*sin(cool*70)));}
 return P}
export const fall=t=>drop(t*1.2);
/** 2.6 s. The same fall, but the limbs give up on the way down and the fire goes out, one vent after another. */
export const death=t=>drop(min(1.2,t*2.6),smooth(t*2.6,.55,2.5),smooth(t*2.6,.28,.95));
const U=lines({cy:[[0,.735],[.22,.83],[.42,.83],[.62,.88],[.85,1.13],[1,1.08]],cz:[[0,.80],[.2,.92],[.45,.42],[.65,.14],[.85,.07],[1,.09]],tip:[[0,1.46],[.2,1.62],[.45,.95],[.65,.62],[.85,-.06],[1,-.10]],roll:[[0,0],[.25,.16],[.5,-.16],[.75,.08],[1,0]],nod:[[0,-.52],[.2,-.3],[.45,-.7],[.7,-.5],[.88,.12],[1,.04]],on:[[0,0],[.2,0],[.44,1],[1,1]],
 hx:[[0,.90],[.2,.84],[.45,.80],[.7,.78],[1,.78]],hy:[[0,1.55],[.2,1.35],[.45,1.12],[.65,.90],[1,.86]],hz:[[0,.24],[.2,.42],[.45,.44],[.65,.42],[.85,.0],[1,.12]],gz:[[0,-.1],[.44,-.02],[1,0]]});
/** From the furnace back onto his feet: rocks forward, throws his rump under him, shoves off. */
export function rise(t){const k=U(t);const P=tumble(k,s=>({foot:V(s*.34,mix(-.60,-.50,smooth(t,0,.3)),mix(-.10,.12,smooth(t,.05,.35))),toe:mix(.75,.3,smooth(t,0,.35)),gz:s*.02,gt:.5*(1-smooth(t,.5,.7)),hand:V(s*k.hx,k.hy,k.hz),curl:mix(.35,.22,t)}));
 dress(P,0);P.q.bell=E(-.75*(1-smooth(t,.4,.85))+.25*sin(t*20)*(1-t),0,.3*sin(t*14)*(1-t));P.o.belly=V(0,-.03*sin(PI*smooth(t,.75,1)),0);fuse(P,i=>[-.10*(1-t)+.22*sin(t*TAU*1.5-i*.6)*(1-t),.08*sin(t*9-i)*(1-t),0]);return P}
/** What a hit adds, from nothing and back to nothing in .4 s: the furnace rings and he reels off it. */
export function hit(t){const P=pose0(),j=smooth(t,0,.26)*(1-smooth(t,.3,1)),r=Math.exp(-t*3.2)*sin(t*24)*(1-smooth(t,.7,1));P.q.base=E(-.10*j,.10*j,0);P.q.chest=E(-.42*j,.26*j,.06*r);P.q.head=E(.44*j,-.32*j,.08*r);P.q.belly=E(.05*r,0,.06*r);P.q.bell=E(.9*r,0,.7*r);
 for(const s of SIDES){P.q['arm'+s]=like(E(-.65*j,0,s*.45*j),s,'arm');P.q['elbow'+s]=like(E(-.35*j,0,0),s,'arm');P.q['fingers'+s]=like(E(0,0,s*.4*j),s)}for(let i=0;i<3;i++)P.q['stem'+i]=E(.16*Math.exp(-t*2.5)*sin(t*16-i*.7)*smooth(t,0,.15)*(1-smooth(t,.75,1)),0,0);return P}

/** Up a ladder: two holds to a round. */
export function climb(t){const S={feet:{},arms:{}},a=TAU*t;S.p=V(.05*sin(a),.74+.012*cos(2*a),-.16);S.q=E(-.06,.08*sin(a),.09*sin(a));S.chest=E(-.12,-.12*sin(a),.07*sin(a+.4));S.head=E(-.34,.10*sin(a),0);
 for(const s of SIDES){const u=((t+(s>0?0:.5))%1+1)%1,hold=.62,y=u<hold?mix(.27,-.27,u/hold):mix(-.27,.27,smooth(u,hold,1)),off=u<hold?0:sin(PI*(u-hold)/(1-hold)),v=((t+(s>0?.5:0))%1+1)%1,fy=v<hold?mix(.17,-.17,v/hold):mix(-.17,.17,smooth(v,hold,1)),fo=v<hold?0:sin(PI*(v-hold)/(1-hold));
  S.arms[s]={local:false,p:V(s*(.60+.05*off),1.60+y,.62-.12*off),pole:V(s,-.35,-.3),h:E(-.5-.35*off,0,0),g:E(0,0,-s*(1.05-.9*off))};const q=E(.06+.3*fo,s*.42,0);S.feet[s]={p:V(s*.52,.38+fy*.8,.30-.16*fo),q,pole:V(s*.9,.1,.8)}}
 const P=solve(S);P.o.belly=V(0,.012*cos(2*a-.8),0);P.q.belly=E(0,0,-.05*sin(a-.7));P.q.bell=E(.2*sin(2*a),0,.4*sin(a-1));for(const s of SIDES)P.s['cheek'+s]=1.06+.06*sin(2*a);fuse(P,k=>[.07*sin(2*a-k*.6),.06*sin(a-k*.5),0]);P.s.fuse=1+.08*sin(5*a);leaves(P,.05+.05*sin(2*a),.05,.12*sin(a-.6));return P}
const K=lines({y:[[0,.80],[.16,.64],[.36,.90],[.6,.92],[.84,.68],[1,.82]],hip:[[0,.05],[.16,.36],[.4,.62],[.64,.30],[.86,.32],[1,0]],lean:[[0,.05],[.16,.55],[.4,.70],[.64,.22],[.86,.36],[1,-.05]],head:[[0,0],[.3,-.4],[.7,-.1],[1,.04]],tuck:[[0,0],[.2,0],[.42,1],[.66,1],[.86,0],[1,0]],plant:[[0,0],[.18,1],[.5,1],[.68,0],[1,0]]});
/** Over a wall or a fallen beam: hands down, knees round the furnace, and a heavy landing. */
export function vault(t){const k=K(t),S={feet:{},arms:{}};S.p=V(0,up(k.y),.05*k.tuck);S.q=E(k.hip,0,.10*k.tuck*sin(t*7));S.chest=E(k.lean,0,.06*k.tuck);S.head=E(k.head,0,0);
 for(const s of SIDES){const g=V(s*.47,AY,s*.05*(1-k.tuck)),l=V(s*.60,-.36,(s>0?.30:.02)*sin(PI*smooth(t,.2,.9))-.08).applyQuaternion(S.q).add(S.p),q=E(0,s*.28,0).slerp(S.q.clone().multiply(E(.35,s*.6,0)),k.tuck);S.feet[s]={p:g.lerp(l,k.tuck),q,pole:V(s*mix(.4,1.4,k.tuck),0,1).applyQuaternion(S.q)};if(k.tuck<.02)boot(S.feet[s].p,q);
  S.arms[s]={p:V(s*mix(.86,.66,k.plant),mix(1.12,.90,k.plant),mix(.0,.46,k.plant)),pole:V(s,.2,-.6),h:E(-.75*k.plant,0,0),g:E(0,0,-s*(.3-.4*k.plant))}}
 const land=smooth(t,.8,.86)*(1-smooth(t,.88,1)),P=solve(S);P.o.belly=V(0,-.05*land+.03*k.tuck,0);P.q.bell=E(-k.lean*.7+.5*land*sin(t*70),0,.4*sin(t*14));for(const s of SIDES)P.o['cheek'+s]=V(0,-.03*land,0);fuse(P,i=>[.22*sin(t*TAU*1.5-i*.6)*k.tuck-.2*land,.08*sin(t*9-i),0]);P.s.fuse=1;leaves(P,.4*k.tuck-.2*land,.35*k.tuck,.1*k.tuck);return P}
/** Bent right down under a low beam, still waddling. */
export function duck(t){const S=stride(WALK,t,{stride:STRIDE/2,sway:1.4,tall:.85,bob:.7,sink:.13,hips:.42,twist:1.1,roll:1.1,waddle:.12,lean:.78,nod:.02,shoulder:.14,tilt:.13,look:-.62,toe0:-.2,toe1:.6,lift:.8,on:.62,wide:.52,under:0,out:.42,arm:(s,u)=>{const c=-cos(TAU*(u-.04));return{p:V(s*.76,.94,.42+.16*c),pole:V(s,.35,-.5),h:E(-.6,0,0),g:E(0,0,-s*.8)}}});for(const s of SIDES)S.feet[s].pole=V(s*1.0,.1,1);
 const P=solve(S);P.q.bell=E(-.75,0,.3*cos(TAU*(t-.33)));P.q.belly=E(0,0,.05*cos(TAU*(t-.25)));fuse(P,k=>[-.12+.05*sin(2*TAU*(t-.1-.05*k)),-.07*cos(TAU*(t-.1-.05*k)),0]);P.s.fuse=1;leaves(P,-.1+.07*sin(2*TAU*(t-.16)),.35,.10*cos(TAU*(t-.3)));return P}
/** Out of his depth: the furnace floats and he paddles. */
export function swim(t){const a=TAU*t,S={feet:{},arms:{}};S.p=V(0,.70+.03*sin(a),0);S.q=E(-.22+.05*sin(a),.06*sin(a),.10*sin(a));S.chest=S.q.clone().multiply(E(.05,0,.05*sin(a+.5)));S.head=E(-.25,.12*sin(a),0);
 for(const s of SIDES){const w=a+(s>0?0:PI),k=2*w;S.feet[s]={p:V(s*.5,-.47+.07*cos(k),.12+.17*sin(k)).applyQuaternion(S.q).add(S.p),q:S.q.clone().multiply(E(.5-.35*cos(k),s*.3,0)),pole:V(s*.5,.1,1).applyQuaternion(S.q)};S.arms[s]={p:V(s*(.92+.06*cos(w)),1.25+.22*sin(w),.30+.16*cos(w)),pole:V(s,-.4,-.6),h:E(-.3,0,s*.2*sin(w+.6)),g:E(0,0,-s*.1)}}
 const P=solve(S);for(const s of SIDES)P.s['cheek'+s]=1.3+.08*sin(2*a);P.q.bell=E(.3*sin(a),0,.3*sin(a));fuse(P,k=>[-.14+.05*sin(a-k*.6),.05*sin(a-k*.5),0]);P.s.fuse=.8;leaves(P,.5+.15*sin(a),-.45+.15*sin(a+1),.1*sin(a));return P}
