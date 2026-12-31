// The Cinderborn's skeleton in numbers, and a solver: put hips, feet and hands somewhere and get every joint's turn.
import fs from 'node:fs';import * as T from 'three';
export {T};export const V=(x,y,z)=>new T.Vector3(x,y,z),Q=()=>new T.Quaternion(),E=(x=0,y=0,z=0,o='YXZ')=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,o));
const {joints:pivots,palm}=JSON.parse(fs.readFileSync(new URL('../../../build/infernal/cinderborn-rig.json',import.meta.url),'utf8'));
export const names=Object.keys(pivots),org=Object.fromEntries(names.map(n=>[n,V(...pivots[n].slice(1))])),par=Object.fromEntries(names.map(n=>[n,pivots[n][0]]));
/** A pose: q[name] local turns, o[name] local offsets, s[name] scales. Rest is identity. */
export const pose=()=>({q:{},o:{},s:{}});
export function mats(p){const M={},out=[];for(const n of names){const m=new T.Matrix4().compose(org[n].clone().add(p.o[n]??V(0,0,0)),p.q[n]??Q(),V(1,1,1).multiplyScalar(p.s[n]??1)).multiply(new T.Matrix4().makeTranslation(-org[n].x,-org[n].y,-org[n].z));if(par[n])m.premultiply(M[par[n]]);M[n]=m;out.push(...m.elements)}return{M,out}}
const YZ=(a,b)=>{const y=a.clone().normalize(),z=b.clone().addScaledVector(y,-b.dot(y)).normalize(),x=y.clone().cross(z);return new T.Matrix4().makeBasis(x,y,z)};
/** the turn that takes direction a with front f to direction b with front g */
export const turn=(a,f,b,g)=>new T.Quaternion().setFromRotationMatrix(YZ(b,g).multiply(YZ(a,f).transpose()));
/** two bones from a (fixed) to target t, bending toward pole; returns global turns of both */
export function two(A,B,C,a,t,pole){const l1=B.distanceTo(A),l2=C.distanceTo(B),d=t.clone().sub(a);let L=d.length();const over=L-(l1+l2)*.998;L=Math.min(L,(l1+l2)*.998);L=Math.max(L,Math.abs(l1-l2)+.02);d.normalize();const c=(l1*l1+L*L-l2*l2)/(2*l1*L),s=Math.sqrt(Math.max(0,1-c*c)),w=pole.clone().addScaledVector(d,-pole.dot(d)).normalize(),k=a.clone().addScaledVector(d,c*l1).addScaledVector(w,s*l1),e=a.clone().addScaledVector(d,L);
 // both bones turn about one hinge, square to the pole and the reach
 const hinge=w.clone().cross(d),rest=f=>f.clone().cross(C.clone().sub(A).normalize());return{k,e,over,g1:(f)=>turn(B.clone().sub(A),rest(f),k.clone().sub(a),hinge),g2:(f)=>turn(C.clone().sub(B),rest(f),e.clone().sub(k),hinge)}}
export const SIDES=[-1,1];
// The sculpt rests in the middle of a stride, arms spread, each side in its own way. The moves are written for a plain
// figure: toes forward, arms hanging, palms in, fingers down. These turn one into the other.
const TOE={'-1':-.524,1:.426},line=(a,b)=>org[b].clone().sub(org[a]).normalize(),arr=a=>V(...a);
const bent=(a,b,c)=>{const d=line(a,c),v=org[b].clone().sub(org[a]);return v.addScaledVector(d,-v.dot(d)).normalize()};
const kneecap=Object.fromEntries(SIDES.map(s=>[s,V(Math.sin(TOE[s]),0,Math.cos(TOE[s]))])),elbow=Object.fromEntries(SIDES.map(s=>[s,bent('arm'+s,'elbow'+s,'wrist'+s)]));
const plain=Object.fromEntries(SIDES.map(s=>{const hang=V(0,-1,0),[d,n]=palm[s].map(arr),u=line('arm'+s,'elbow'+s);return[s,{hand:turn(hang,V(-s,0,0),d,n),arm:turn(hang,V(0,0,-1),u,elbow[s])}]}));
/** a small turn of the plain figure's hand or arm, for this one */
export const like=(q,s,what='hand')=>plain[s][what].clone().multiply(q).multiply(plain[s][what].clone().invert());
/** curls the fingers of one hand */
export const curl=(q,s)=>like(q,s,'hand');
// The plain figure's arm, and this one's. A hand the moves want by his side has to go round the furnace.
const OLD={y:1.396,x:.443,reach:.573},BELLY=V(0,1,.02),ROUND=V(.74,.62,.72),reach=Object.fromEntries(SIDES.map(s=>[s,org['arm'+s].distanceTo(org['elbow'+s])+org['elbow'+s].distanceTo(org['wrist'+s])]));
export function hand(p,s,near=1.2){const t=p.clone().sub(V(s*OLD.x,OLD.y,0)).multiplyScalar(reach[s]/OLD.reach).add(V(s*.44,1.455,-.04)),q=t.clone().sub(BELLY).divide(ROUND),l=q.length();if(l<near){t.copy(q.multiplyScalar(near/l).multiply(ROUND).add(BELLY))}return t}
/** Solves a figure from: base{p,q}, chest q(global), head q(global), feet[s]{p(ankle),q(global)}, knee poles, arms[s]{p,pole,h,g,near}. Returns the pose. */
export function solve(S){const P=pose(),G={};const set=(n,q)=>{G[n]=q;P.q[n]=par[n]?G[par[n]].clone().invert().multiply(q):q.clone()};
 P.o.base=S.p.clone().sub(org.base);set('base',S.q);set('chest',S.chest);set('head',S.head);
 const M0=mats(P).M;let over=0;
 for(const s of SIDES){const F=S.feet[s],a=org['hip'+s].clone().applyMatrix4(M0.base),r=two(org['hip'+s],org['knee'+s],org['ankle'+s],a,F.p,F.pole??V(s*.22,0,1).applyQuaternion(S.q)),f=kneecap[s];set('hip'+s,r.g1(f));set('knee'+s,r.g2(f));set('ankle'+s,F.q.clone().multiply(E(0,-TOE[s],0)));over=Math.max(over,r.over);
  const A=S.arms[s],b=org['arm'+s].clone().applyMatrix4(M0.chest),t=A.local===false?A.p.clone():hand(A.p,s,A.near).applyMatrix4(M0.chest),R=two(org['arm'+s],org['elbow'+s],org['wrist'+s],b,t,A.pole.clone().applyQuaternion(S.chest));set('arm'+s,R.g1(elbow[s]));set('elbow'+s,R.g2(elbow[s]));
  P.q['wrist'+s]=like(A.h??Q(),s);P.q['fingers'+s]=curl(A.g??Q(),s)}
 // The leather swings out where a thigh pushes it.
 P.over=over;return P}
