// The Soul Reaper holds the lantern throughout, so only the right arm is
// free to carry the scythe. Each row is a pose fitted to the actual blade,
// in local XYZ radians: trunk, shoulder, elbow, hand. Impact is row 3.
import { MathUtils } from 'three';
import { ANIM, QS, STRIDE, type Frame } from '../../sim/tune.ts';
import type { HostRig } from './infernal.ts';

type Joints = HostRig['joints'];
const rest = [0,0,0, 0,0,0, 0,0,0, .1,0,0];
const cuts = [
  // Draw low, lift across the ribs and let the point climb past the hood.
  [rest,
    [.25,.231,-.185,  .219,-.02,.138,  .647,.198,-.036,  .359,2.308,.029],
    [.503,.036,-.115,  .029,-.252,.077,  .764,.127,-.144,  .103,2.33,-.018],
    [.458,-.552,.043,  .053,.051,.108,  .701,.213,-.282,  -.155,1.651,-.202],
    [.079,-.842,.218,  .013,.206,.195,  .605,.264,-.334,  -.11,1.052,-.333],
    [-.189,-.595,.117,  -.225,.07,.464,  .413,.238,-.339,  .28,.252,-.644],
    rest],
  // Return from above, braking after the tip passes the knee.
  [rest,
    [-.259,.4,.051,  -.423,-.039,.046,  -.098,.184,-.146,  -.245,2.105,.008],
    [-.108,.133,.108,  -.278,.02,.027,  .015,.192,-.158,  -.008,1.738,.17],
    [.378,-.438,-.001,  -.148,.107,.054,  .082,.223,-.113,  .184,1.622,.314],
    [.663,-.706,-.142,  -.13,-.144,.016,  .354,.137,-.133,  .197,2.013,.168],
    [.54,-.346,-.011,  -.159,-.344,.02,  .571,.075,-.159,  .16,1.941,-.018],
    rest],
  // Heel of the shaft clears the hip on a wide horizontal sweep.
  [rest,
    [.176,.616,-.129,  .036,.121,.05,  .308,.312,-.025,  .184,2.436,.156],
    [.242,.268,-.133,  .012,-.014,.126,  .329,.206,.021,  .147,1.954,.02],
    [.407,-.502,.006,  -.024,.076,.066,  .226,.234,-.039,  .119,1.73,.052],
    [.338,-.957,-.079,  .109,-.126,.09,  .308,-.102,-.025,  .074,1.871,.06],
    [.156,-.902,.008,  .046,-.041,.234,  .18,-.188,-.025,  -.022,1.688,.015],
    rest],
];
const marks = [0,.305,.433,.55,.665,.762,1];
const reach = [0,.025,.075,.097,.085,.023,0];
const blade = ['chest','arm1','elbow1','wrist1'];
const ease = MathUtils.smoothstep;

// Limit tangents at reversals. Keep angular velocity across the contact
// key, instead of easing to a stop at the very instant of the cut.
function slope(a:number,b:number) {
  return a*b>0 ? 2*a*b/(a+b) : 0;
}
function sample(i:number,u:number,a:number,b:number,c:number,d:number) {
  const dt=marks[i+1]-marks[i], speed=(c-b)/dt;
  const left=i===0?0:dt*slope((b-a)/(marks[i]-marks[i-1]),speed);
  const right=i===marks.length-2?0:dt*slope(speed,(d-c)/(marks[i+2]-marks[i+1]));
  return b+(c-b)*u*u*(3-2*u)+u*(1-u)*(left*(1-u)-right*u);
}

export function reap(j:Joints,k:number,power:number,which:number) {
  if(power<=0)return;
  const rows=cuts[which%cuts.length];
  let i=0;
  while(i<marks.length-2 && k>marks[i+1])i++;
  const u=MathUtils.clamp((k-marks[i])/(marks[i+1]-marks[i]),0,1);
  const curve=(n:number)=>sample(i,u,(rows[i-1]??rest)[n],rows[i][n],rows[i+1][n],(rows[i+2]??rest)[n]);
  const forward=sample(i,u,reach[i-1]??0,reach[i],reach[i+1],reach[i+2]??0);
  const act=power*(ease(k,0,.26)-ease(k,.79,1));
  for(let p=0;p<blade.length;p++){
    const rot=j[blade[p]].rotation,l=p*3;
    // Fade the carriage out while the measured pose takes over.
    rot.set(rot.x*(1-act)+power*(curve(l)-rest[l])+rest[l]*act,
      rot.y*(1-act)+curve(l+1)*power,rot.z*(1-act)+power*curve(l+2));
  }
  j.base.offset.z+=power*forward;
  j.base.offset.y-=power*(which===0?.11:which===1?-.075:.032)*Math.sin(Math.PI*k*2)*(ease(k,0,.28)-ease(k,.78,1));
  j.head.rotation.y-=j.chest.rotation.y*.63*act;
  j.head.rotation.x-=j.chest.rotation.x*.5*act;
  j['arm-1'].rotation.z-=.109*act;
  j['arm-1'].rotation.x+=.101*act*Math.sin(k*6.28);
  j.mantle.rotation.y-=.37*act*Math.sin((k-.12)*6.28);
}

// Count committed blows, never the number of times the renderer sees a
// strike. An interrupted feint doesn't advance the sequence. Keep a small
// per-Reaper index so a seek never requires walking the entire siege again.
export class ReaperCuts {
  private first?:Frame;
  private through=0;
  private last=-1;
  private current=0;
  private next=0;
  private order:number[]=[];
  at(frames:Frame[],slot:number,fi:number) {
    if(this.first!==frames[0]||this.through>frames.length){
      this.first=frames[0];this.through=this.current=this.next=this.order.length=0;this.last=-1;
    }
    const key=slot*STRIDE+8;
    while(this.through<=fi && this.through<frames.length){
      const f=frames[this.through++];
      const phase=slot<f.n?f.xf[key]*2/QS-ANIM.strike:-1;
      if(phase>=0 && phase<1){
        if(this.last<0 || this.last>phase+.2)this.current=this.next;
        if(phase>=.50)this.next=(this.current+1)%cuts.length;
        this.last=phase;
      }else this.last=-1;
      this.order.push(this.current);
    }
    return this.order[fi]??0;
  }
}
