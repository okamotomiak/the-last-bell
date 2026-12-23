// Author in metres, facing +Z. Use the source skin to separate the near and
// far legs even where their silhouettes overlap. Only the baked keys ship.
import * as T from 'three';
const {smoothstep:s}=T.MathUtils;
const X=new T.Vector3(1,0,0), Y=new T.Vector3(0,1,0), Z=new T.Vector3(0,0,1);
const joint=new T.Vector3();
function turn(p,x,y,z,axis,r){
  joint.set(x,y,z);
  return p.sub(joint).applyAxisAngle(axis,r).add(joint);
}
export function bake(species,body,verts,base,pose,target){
  const dog=species==='dog', h=dog?.54:1.18;
  const {skinWeight:w,skinIndex:b}=body.geometry.attributes;
  const weights=verts.map((vertex,i)=>{
    const [x,y,z]=base.subarray(3*i,3*i+3);
    let jaw=0, left=0, right=0,tail=0;
    for(let j=0;j<4;j++){
      const id=b.getComponent(vertex,j), k=w.getComponent(vertex,j);
      const bone=body.skeleton.bones[id].name;
      if(/jaw_|teethB|tongue|lipB|chin/.test(bone))jaw+=k;
      if(!dog && id>=125 && id<149)left+=k;
      if(!dog && id>=150 && id<174)right+=k;
      if(dog && id>=37 && id<=40)tail+=k;
    }
    const head=dog?s(y,.53,.73)*s(z,.28,.46):s(y,.78,.98)*s(z,.46,.9);
    const front=z>(dog?.08:.045);
    return {x,y,z,left,right,head,tail,jaw,front,side:x>0?1:-1,
      chest:s(z,dog?-.36:-.7,dog?.36:.48),body:s(y,0,h),leg:(1-tail)*(1-s(y,h*.57,h*1.12))*s(Math.abs(z),.045,dog?.19:.35)};
  });
  const v=new T.Vector3(), paw=new T.Vector3();
  function sculpt(name,move){
    const a=new Float32Array(base.length);
    weights.forEach((entry,i)=>{v.fromArray(base,i*3);move(v,entry);v.toArray(a,i*3)});
    target(name,a);
  }
  // Load the chest over the planted side, open the mouth and release.
  target('breath',pose(dog?3:0,.5));
  for(let j=0;j<12;j++){
    if(dog){target('step'+j,pose(7,j/12));continue}
    const cycle=j*Math.PI/6;
    sculpt('step'+j,(v,{x,y,z,leg,front,side,body,head})=>{
      const phase=cycle+(side>0?Math.PI:0)+(front?0:Math.PI*.74);
      const lift=Math.max(0,Math.cos(phase));
      v.z+=leg*(.326*Math.sin(phase)-.12*lift*s(y,.16,.58));
      v.y+=leg*.194*lift*lift+body*(.044*Math.cos(cycle*2)-.045*side*Math.sin(cycle))+head*.042*Math.sin(2*cycle-.75);
      v.x+=body*.083*Math.sin(cycle)+leg*side*.04*lift;
    });
  }
  sculpt('gape',(v,{jaw})=>turn(v,0,dog?.735:1.06,dog?.51:.88,X,jaw*(dog?.64:.43)));
  sculpt('look',(v,{head,tail})=>{
    turn(v,0,h,dog?.32:.48,Y,head*.35);
    turn(v,0,.5,-.36,Z,tail*.42);
  });
  sculpt('flinch',(v,{body,chest,head})=>{
    const k=body*(.18+.82*chest);
    v.z-=k*(dog?.115:.15); v.x+=k*(dog?.07:.11); v.y-=k*.06;
    turn(v,0,h,dog?.3:.58,X,-.38*head);
  });
  for(const part of ['armL','armR','legL','legR']){
    sculpt(part,(v,{side,front,leg,body})=>{
      if(front!==part.startsWith('arm')||(side>0)!==part.endsWith('L'))return;
      v.y+=leg*(dog?.085:.14)*(1-body);
      v.z-=leg*.07; v.x+=leg*side*.025;
    });
  }
  if(dog){
    sculpt('crouch',(v,{chest,body,head,tail})=>{
      v.y-=body*(.045+.14*chest); v.z-=body*.09;
      turn(v,0,.46,.35,X,head*.34);
      turn(v,0,.45,-.42,X,tail*1.05);
    });
    sculpt('bite',(v,{chest,body,head,front,leg,tail})=>{
      turn(v,0,.6,.31,X,.51*head);
      v.z+=.26*body*(.34+.66*chest)+(front?.16:0)*leg*(1-body);
      v.y+=front?.06*leg*(1-body):0;
      turn(v,0,.47,-.33,X,tail*1.32);
    });
    // The carpus folds under the chest on takeoff. The hocks extend
    // behind the hips; the tail has its own skin weights, not a fifth leg.
    sculpt('spring',(v,{front,leg,tail,side,y})=>{
      if(front){
        turn(v,0,.12,.426,X,leg*(1-s(y,.09,.17))*1.04);
        turn(v,0,.36,.392,X,-leg*(.83+.13*side));
        v.y+=leg*(.067+.017*side);
      }else{
        turn(v,0,.19,-.37,X,leg*(1-s(y,.14,.25))*.43);
        turn(v,0,.5,-.27,X,leg*(.43-.09*side));
        turn(v,0,.45,-.4,X,tail*1.15);
      }
    });
    // Separate front/rear landing beats. These are additive over 'bite'.
    sculpt('catch',(v,{front,leg,side,body,chest})=>{
      if(front){
        v.y-=.06*leg*(1-body);
        v.x+=.038*leg*side;
        v.z+=.04*leg*side;
      }
      v.y-=.032*body*chest;
    });
    sculpt('brace',(v,{front,leg,side,body,tail,y})=>{
      if(!front){
        v.z+=leg*(.087+.05*side+.06*s(y,.12,.34));
        v.x+=leg*.062*side;
        v.y+=leg*.036*(1-side)*s(y,.06,.2);
      }
      v.y-=body*.025;
      v.z-=body*.062;
      turn(v,0,.45,-.4,Y,tail*.31);
    });
    sculpt('dip',(v,{head,body,chest})=>{
      turn(v,0,.62,.3,X,head*.66);
      v.y-=.14*body*chest;
    });
  }else{
    // The rear feet stay planted as the shoulders drive through contact.
    sculpt('gather',(v,{chest,body,head})=>{
      v.y-=.20*chest*body;v.z-=.17*body;
      turn(v,0,1.1,.48,X,.15*head);
    });
    sculpt('drive',(v,{chest,body,left,right,head})=>{
      const k=left+right;
      turn(v,0,1.13,.49,X,-.74*k);
      v.y+=.14*chest*body;v.z+=.16*body;
      turn(v,0,1.1,.5,X,.31*head);
    });
    sculpt('pin',(v,{z,y,side,left,right,body,head})=>{
      const k=(left+right)*(1-body);
      v.x+=.14*k*side;
      v.z+=.36*k+.12*body;
      v.y-=s(z,-.6,.98)*s(y,0,1.1)*.62;
      turn(v,0,.58,.68,X,.34*head);
    });
    sculpt('tug',(v,{head,chest,body})=>{
      v.y+=.135*head+.04*chest*body;
      v.z-=.135*chest*body;
      turn(v,0,.5,.54,Y,.19*head);
    });
    sculpt('withdraw',(v,{head,chest,body,left,right})=>{
      v.y+=.15*body*chest;v.z-=.21*body;
      turn(v,0,1.14,.42,X,-.32*left+.16*right-.2*head);
    });
    for(const side of [-1,1]){
      // A bent elbow during the backswing straightens before the paw
      // sweeps across the chest. The other three feet stay planted.
      for(const [key,shoulder,elbow,out,yaw,shift,rise] of [
        ['wind',-.44,-.88,.71,-.06,-.15,.13],
        ['reach',-1.12,-.58,.51,-.18,-.055,.15],
        ['strike',-1.04,-.26,.04,-.23,.09,.015],
        ['follow',-.54,-.14,-.34,-.29,.14,-.105],
      ]){
        sculpt(key+(side>0?'L':'R'),(v,{left,right,chest,head,body})=>{
          const k=side>0?left:right, kBody=chest*Math.max(body,k);
          paw.copy(v);
          turn(paw,.19*side,.77,.42,X,elbow*(1-s(v.y,.66,.88)));
          turn(paw,.2*side,1.18,.49,Z,side*out);
          turn(paw,.2*side,1.18,.49,X,shoulder);
          turn(paw,.2*side,1.18,.49,Y,side*yaw);
          v.lerp(paw,k);
          v.x-=side*kBody*(key==='wind'?.16:.092);
          v.y+=rise*kBody; v.z+=shift*kBody;
          turn(v,0,1.13,.51,Y,side*(key==='wind'?.24:-.18)*head);
        });
      }
    }
  }
  // Fold the forelegs first, then let the haunches and muzzle settle.
  for(const late of [false,true])sculpt(late?'rest':'fold',(v,{front,leg,head,body,chest,tail,side})=>{
    const amount=front?(late?1.28:.97):(late?.99:.43);
    const rootZ=front?(dog?.39:.46):(dog?-.29:-.54);
    turn(v,0,h*.9,rootZ,X,(front?-1:1)*amount*leg);
    turn(v,0,h*.88,rootZ,Z,.25*side*leg);
    turn(v,0,h,dog?.34:.56,X,(late?.61:.37)*head);
    turn(v,0,.48,-.38,X,tail*1.08);
    v.y-=h*(late?.33:.24)*body*chest;
    v.x+=head*(late?.093:.034);
  });
}

// The mouth follows a real muzzle vertex, even when several keys are blended.
// Keep only the extremal vertices needed to seat a rolling body on the ground.
export function anchors(base,keys){
  const support=new Set();
  let muzzle=0,nearest=Infinity;
  for(let j=0;j<base.length;j+=3){
    const d=Math.hypot(base[j],base[j+1]-.723,base[j+2]-.645);
    if(d<nearest){nearest=d;muzzle=j/3}
  }
  for(const key of [base,keys.fold,keys.rest]){
    for(let i=-19;i<=19;i++){
      let low=Infinity,index=0;
      const c=Math.cos(i*.1),s=Math.sin(i*.1);
      for(let j=0;j<key.length;j+=3){
        const h=key[j]*s+key[j+1]*c;
        if(h<low){low=h;index=j/3}
      }
      support.add(index);
    }
  }
  // A moving paw can become the lowest point before the body rolls.
  for(const key of Object.values(keys)){
    let low=1;
    for(let j=4;j<key.length;j+=3)if(key[j]<key[low])low=j;
    support.add((low-1)/3);
  }
  return {muzzle,support:[...support]};
}
