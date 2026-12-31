import * as T from 'three';
import { Kit, COL, type Put } from './shapes.ts';

// Use the same weathered iron, bronze and hide shaders as the standard kit.
const steel = { c:'#80868a', s:'forged' } as const;
const dark = { c:'#414347', s:'forged' } as const;
const edge = { c:'#a0a19b', s:'forged' } as const;
const trim = { c:'#ac8047', s:'bronze' } as const;
const hide = { c:'#63432f', s:'hide' } as const;
const across = Math.PI/2;
type Finish = Pick<Put, 'c'|'s'>;
const make = (build:(k:Kit)=>void) => () => {
  const k = new Kit();
  build(k);
  return k.done();
};

// Turn a stepped profile about local Z. Each change of finish is a bevel or seam.
function turn(k:Kit, sides:number, rings:[number,number,Finish][], x=0, y=0) {
  for(let i=1;i<rings.length;i++) {
    const [z,r] = rings[i-1], [end,rim,finish] = rings[i];
    const body = new T.CylinderGeometry(rim,r,end-z,sides,1,true);
    k.geo(body.rotateX(across), {...finish,at:[x,y,(z+end)/2]});
  }
}

function rivet(k:Kit,x:number,y:number,z:number,r:number,metal:Finish) {
  k.geo(new T.SphereGeometry(r,7,3,0,Math.PI*2,0,across).scale(1,.62,1),
    {...metal,at:[x,y,z],r:[across,0,0]});
}

// The heater crowns at 66 mm and falls away toward the edges. Fit the flange
// to the painted boards, leaving the original arms and binding visible.
function shieldBoss(k:Kit) {
  turn(k,24,[
    [.037,.111,dark],[.068,.111,dark],[.072,.106,steel],[.073,.102,trim],
    [.0735,.081,dark],[.077,.077,steel],[.079,.074,edge],[.08,.071,dark],
    [.098,.063,steel],[.112,.051,steel],[.119,.036,steel],[.12,.032,dark],
    [.124,.032,trim],[.126,.028,edge],[.127,.018,dark],
  ]);
  for(let i=0;i<8;i++) {
    const a=(i+.5)*Math.PI/4;
    rivet(k,.092*Math.cos(a),.092*Math.sin(a),.073,.0085,edge);
  }
  // A square-section bodkin with four ground ridges and a stout socket.
  turn(k,4,[[.117,.028,dark],[.132,.034,dark],[.146,.029,steel],[.247,0,edge]]);
}

export const fittings = {
  boss: make(k=>k.group(0,.078,0,0,()=>shieldBoss(k))),
  // Small pinned leather shoulder strap. Keep the knight's own spaulders.
  clasp: make(k=>{
    k.bar([-.185,.445,.095],[-.158,.493,.076],.025,hide);
    turn(k,12,[[.082,.049,dark],[.126,.049,dark],[.131,.044,trim],[.132,.037,edge],
      [.134,.034,dark],[.14,.026,steel],[.144,.014,steel],[.145,0,trim]],-.177,.46);
    rivet(k,-.177,.46,.145,.011,trim);
  }),
  breastplate: make(k=>{
    // Rolled neck, ridged chest and overlapping waist lames. The centre dips
    // at the throat and at the hem, while the armholes clear the bow arm.
    const contours:[number,number,number,number,Finish][]=[
      [.525,.166,.158,.04,dark],[.52,.173,.174,.04,edge],[.51,.175,.176,.039,trim],
      [.505,.177,.171,.038,dark],[.433,.191,.184,.018,steel],[.36,.207,.197,0,steel],
      [.29,.197,.187,.012,steel],[.218,.176,.167,.031,steel],
      [.211,.181,.171,.032,edge],[.203,.181,.171,.032,trim],
      [.202,.174,.162,.032,dark],[.153,.18,.17,.026,steel],
      [.147,.182,.171,.026,edge],[.143,.179,.165,.026,dark],
      [.092,.19,.174,.02,steel],[.084,.191,.174,.02,trim],[.078,.188,.168,.02,dark]
    ];
    let last:number[][]=[];
    for(const [height,width,depth,dip,finish] of contours) {
      const row=Array.from({length:21},(_,i)=>{
        const a=(i-10)*Math.PI/17, z=Math.cos(a);
        return [width*Math.sin(a),height-dip*z*z,depth*z+(i===10?.006:0)];
      });
      if(last.length) for(let i=0;i<20;i++)
        k.raw([last[i],row[i],row[i+1],last[i],row[i+1],last[i+1]],finish);
      last=row;
    }
    for(const s of [-1,1]) {
      k.box(.048,.048,.255,{...hide,at:[s*.144,.525,0],r:[.22,0,0]},.009);
      k.box(.043,.082,.017,{...hide,at:[s*.144,.49,.12],r:[.37,0,0]},.006);
      rivet(k,s*.144,.47,.139,.011,trim);
      for(const y of [.111,.17,.238]) rivet(k,s*.102,y,.144,.009,trim);
    }
  }),
  hammerFaces: make(k=>{
    for(const s of [-1,1]) {
      k.box(.081,.044,.086,{...dark,at:[.008,s*.08+.024,.369]},.007);
      k.box(.078,.013,.081,{...steel,at:[.008,s*.105+.024,.369]},.004);
    }
    k.pole(.035,.026,.08,10,{...trim,at:[0,0,.288],r:[across,0,0]});
    for(const z of [.252,.275]) k.pole(.031,.031,.009,10,{...dark,at:[0,0,z],r:[across,0,0]});
  }),
  wingedPoint: make(k=>{
    turn(k,10,[[2.52,.023,dark],[2.53,.03,trim],[2.54,.025,dark],[2.64,.03,steel],
      [2.65,.033,trim],[2.66,.03,edge],[2.7,.021,dark]]);
    for(const s of [-1,1]) {
      const a=[0,.015,2.596],b=[0,-.015,2.596],c=[0,0,2.654],d=[0,0,2.568],e=[s*.114,0,2.665];
      k.raw(s>0?[a,c,e,b,e,c]:[a,e,c,b,c,e],edge);
      k.raw(s>0?[a,e,d,b,d,e]:[a,d,e,b,e,d],steel);
    }
  }),
  gears: make(k=>{
    for(const s of [-1,1]){
      const x=s*.074;
      k.pole(.058,.058,.017,16,{...dark,at:[x,0,0],r:[0,0,across]});
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6;
        k.box(.015,.013,.014,{...steel,at:[x,.059*Math.cos(a),.059*Math.sin(a)],r:[a,0,0]});
      }
      k.pole(.047,.047,.02,16,{...trim,at:[x,0,0],r:[0,0,across]});
      k.pole(.032,.032,.023,12,{...dark,at:[x,0,0],r:[0,0,across]});
    }
  }),
  horn: make(k=>turn(k,8,[[-.052,.013,hide],[-.035,.019,dark],[-.026,.019,trim],
    [-.018,.017,hide],[.014,.014,{c:'#b3a17f',s:'hide'}],[.023,.016,dark],[.044,.006,hide],[.045,0,hide]])),
  packFrame: make(k=>{
    const oak={c:'#795437',s:'wood'} as const;
    for(const x of [-.148,.148]) {
      k.bar([x,-.03,-.173],[x,.566,-.173],.019,oak);
      k.box(.048,.04,.295,{...hide,at:[x,.53,-.018]},.009);
      for(const y of [.024,.25,.47]) k.pole(.026,.026,.045,8,{s:'rope',c:COL.rope,at:[x,y,-.173]});
    }
    for(const y of [.024,.25,.47]) k.box(.369,.056,.029,{...oak,ax:0,at:[0,y,-.196]},.006);
    k.box(.376,.041,.163,{...oak,ax:0,at:[0,0,-.237]},.008);
    for(const x of [-.115,.115]) k.box(.031,.55,.016,{...hide,at:[x,.246,-.216]},.004);
  }),
  saddle: make(k=>{
    k.box(.584,.104,.495,{...hide,at:[0,-.075,0]},.045);
    for(const s of [-1,1]) {
      const x=s*.283;
      k.box(.062,.31,.5,{c:COL.verdD,s:'wool',at:[x,-.211,0]},.023);
      for(const y of [-.333,-.12]) k.box(.069,.025,.492,{...hide,at:[x,y,0]},.008);
      k.box(.024,.315,.073,{...hide,at:[s*.318,-.22,0],r:[.24,0,0]},.005);
      k.geo(new T.TorusGeometry(.041,.008,5,12),{...trim,at:[s*.337,-.256,0],r:[0,across,0]});
    }
  }),
  shards: make(k=>{
    for(const x of [-.106,.106]){
      k.pole(.182,.182,.052,20,{...dark,at:[x,0,0],r:[0,0,across]});
      for(const s of [-1,1]) k.pole(.184,.184,.007,20,{...trim,at:[x+.023*s,0,0],r:[0,0,across]});
      for(let i=0;i<12;i++) {
        const a=i*Math.PI/6;
        k.pole(.009,.022,.027,5,{...steel,at:[x,.19*Math.cos(a),.19*Math.sin(a)],r:[a,0,0]});
      }
    }
  }),
  runes: make(k=>{
    for(const x of [-.29,.29]) {
      k.geo(new T.DodecahedronGeometry(.145),{...dark,at:[x,.12,0]});
      turn(k,8,[[.078,.097,dark],[.137,.097,steel],[.148,.084,trim],[.151,.072,dark],
        [.161,.059,{c:'#226666',s:'rock'}],[.187,.024,{c:'#539e96',s:'rock'}],[.188,0,steel]],x,.137);
      k.pole(.138,.14,.023,8,{...trim,at:[x,.079,0]});
    }
  }),
  axeSteel: make(k=>{
    // A forged cutting edge with a heavier toe and a narrow bevel.
    const a=[0,-.18,.04], b=[0,-.205,.21], c=[0,-.166,.323];
    for(const s of [-1,1]) {
      const l=[s*.031,-.094,.08],m=[s*.038,-.127,.209],r=[s*.028,-.087,.29];
      const faces=[a,b,l,l,b,m,m,b,c,m,c,r];
      k.raw(s<0?faces:faces.reverse(),steel);
      const centre=[0,-.077,.186];
      k.raw(s>0?[l,m,centre,m,r,centre]:[l,centre,m,m,centre,r],dark);
    }
    k.pole(.05,.047,.077,8,{...dark,at:[0,0,.17],r:[across,0,0]});
    for(const z of [.134,.206]) k.pole(.052,.052,.01,8,{...trim,at:[0,0,z],r:[across,0,0]});
  }),
};
