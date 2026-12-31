// Hand-fitted joint chains in each approved sculpt's own coordinates. The
// longest side is 1000, the origin is the middle of the export, and +Z is
// forward. In pairs, the negative X (weapon hand on most models) comes first.
const sides = [-1,1];
const {abs, max, min} = Math;
const ease = t => { t = max(0,min(1,t)); return t*t*(3-2*t); };
const blend = (a,b,t) => [a,b,ease(t)];
// Parts that detach or cross other surfaces are split at the triangle level
// before smoothing. No vertex on a disappearing attachment can pull a body.
const separate = (section, weight=section) => ({section,weight});

export function fit(kind) {
  const pivots = {};
  let center, height, soften;
  function add(key,parent,p) {
    if (pivots[key] || (parent && !pivots[parent])) throw Error(key+' -> '+parent);
    pivots[key]=[parent,p];
  }
  function spine(h,root,waist,neck) {
    center=root; height=h;
    add('base','',root); add('chest','base',waist); add('head','chest',neck);
  }
  function legs(s,a,b,c,fore=''){
    const i=s+fore;
    add('hip'+i,'base',a); add('knee'+i,'hip'+i,b); add('ankle'+i,'knee'+i,c);
  }
  function arms(s,a,b,c){
    add('arm'+s,'chest',a); add('elbow'+s,'arm'+s,b); add('wrist'+s,'elbow'+s,c);
  }
  function wings(s,a,b){
    add('wing'+s,'chest',a); add('tip'+s,'wing'+s,b);
  }
  function leg(s,y,width=50,fore=''){
    const i=s+fore, hip='hip'+i, knee='knee'+i, ankle='ankle'+i;
    const a=pivots[hip][1][1], b=pivots[knee][1][1], c=pivots[ankle][1][1];
    if(y>(a+b)/2) return blend('base',hip,(a-y)/width+.32);
    if(y>(b+c)/2) return blend(hip,knee,(b-y)/width+.5);
    return blend(knee,ankle,(c-y)/width+.55);
  }
  function arm(s,x,y,z,width=55){
    const a='arm'+s,b='elbow'+s,c='wrist'+s;
    const h=pivots[a][1], e=pivots[b][1], w=pivots[c][1];
    // The arms don't all hang down. Project along the two bones at the
    // shoulder/elbow/wrist so the folds stay across each local hinge.
    const plane=(p,q,r)=>((x-p[0])*(r[0]-q[0])+(y-p[1])*(r[1]-q[1])+(z-p[2])*(r[2]-q[2]))/
      (width*Math.hypot(r[0]-q[0],r[1]-q[1],r[2]-q[2]));
    const edge=plane(h,h,e), joint=plane(e,h,w), hand=plane(w,e,w);
    if (joint<-.5 && edge<.5) return blend('chest',a,edge+.54);
    if (joint<.5) return blend(a,b,joint+.5);
    return blend(b,c,hand+.63);
  }
  function torso(y,band=65) {
    const neck=pivots.head[1][1],waist=pivots.chest[1][1];
    return y>(waist+neck)/2 ? blend('chest','head',(y-neck)/band+.46)
      : blend('base','chest',(y-waist)/band+.4);
  }
  function wing(s,x){
    return separate('wing'+s,blend('wing'+s,'tip'+s,s*(x-pivots['tip'+s][1][0])/84+.5));
  }
  let bind;
  switch(kind) {
    case 'hellhound': {
      spine(1.88,[0,44,-18],[0,50,-62],[0,105,274]);
      for(const s of sides){
        legs(s,[s*78,71,-157],[s*100,-35,-128],[s*118,-185,-254+s*14]);
        legs(s,[s*88,80,136],[s*95,-45,120],[s*116,-185,170+s*16],'F');
        add('ear'+s,'head',[s*47-8,145,365]);
      }
      add('tail','base',[-12,91,-205]); add('tailEnd','tail',[-42,61,-351]);
      // Spread the foreleg pull across the ruff on a pounce. Stop before
      // reaching the paws, ears or jaw so they retain their own movement.
      soften=(_x,y,z)=>max(0,min(1,(y+135)/58,(128-y)/72,(z-22)/52,(282-z)/56));
      add('leash','head',[-6,8,278]); add('jaw','head',[-17,63,374]);
      bind=(x,y,z)=>{
        const s=x>0?1:-1;
        if(z>231 && y<3 && y>-106 && abs(x)<51)return separate('leash');
        if(z>312 && y>147)return blend('head','ear'+s,(y-145)/26);
        if(z>378 && y<38+(z-400)*.105) return blend('head','jaw',(z-381)/46);
        if(y < -75 || y < -23 && z>65 && abs(x)>65)return leg(s,y,60,z>0?'F':'');
        if(z>211 || y>74 && z>175)return blend('chest','head',(z-191)/53);
        if(z<-228 && (y>15 || z<-310)){
          if(z>-288)return blend('base','tail',(-225-z)/53);
          return blend('tail','tailEnd',(-298-z)/98);
        }
        if(y<94 && z>54 && abs(x)>31){
          const f=min((abs(x)-30)/47,(95-y)/77,(207-z)/31,(z-54)/33);
          if(y>-23 || f<.88)return blend('chest','hip'+s+'F',f);
          return leg(s,y,54,'F');
        }
        if(y<80 && z<-73 && abs(x)>33){
          if(y>-4)return blend('base','hip'+s,min((abs(x)-33)/49,(80-y)/80));
          return leg(s,y,54);
        }
        return blend('base','chest',(z+125)/205);
      };
      break;
    }
    case 'cinderborn': {
      spine(2.08,[-15,-169,-15],[-10,-80,-18],[-21,192,33]);
      legs(-1,[-153,-184,-43],[-238,-253,3],[-302,-361,2]);
      legs(1,[130,-181,-24],[217,-247,34],[264,-355,59]);
      arms(-1,[-191,156,-4],[-315,109,36],[-361,118,101]);
      arms(1,[164,182,-70],[268,149,-74],[332,197,-69]);
      add('fuse','head',[9,246,153]);add('wick','fuse',[153,328,229]);
      add('belly','chest',[0,-30,40]);add('bell','belly',[-250,-32,91]);
      soften=(_x,y,z)=>max(0,min(1,(y-43)/105,(312-y)/105,(-30-z)/64));
      bind=(x,y,z)=>{
        const s=x>-12?1:-1, r=abs(x+12);
        if(y>215 && z>152 && x>6)return separate('fuse');
        if(x<-217 && y<-45 && y>-190 && z>82)return separate('bell');
        if((r>266 && y>11 || r>185 && y>72 && z<84) && !(s>0 && z>107))return arm(s,x,y,z,67);
        if(y< -218 && r>128 || y< -173 && r>154 && z> -140 && z<118)return leg(s,y,101);
        if(y>186 && r<190)return torso(y);
        if(y<187 && y>-226 && z>28)return blend('chest','belly',min((194-y)/78,(y+226)/83,(z-28)/92));
        return torso(y);
      };
      break;
    }
    case 'chainFiend': {
      spine(2.04,[-48,47,-40],[-28,98,-37],[37,307,70]);
      legs(-1,[-137,-24,-69],[-246,-217,-57],[-333,-423,-54]);
      legs(1,[54,-31,6],[144,-190,50],[146,-403,3]);
      arms(-1,[-140,280,-27],[-289,218,-31],[-314,26,57]);
      arms(1,[130,245,-57],[210,114,-26],[261,5,114]);
      add('cage','chest',[350,289,-39]);
      add('bell','base',[-106,72,70]);
      add('drum','elbow-1',[-309,145,54]);
      add('feed','elbow-1',[-279,107,69]);
      add('grip','wrist1',[266,-54,139]);
      add('tooth','wrist1',[303,-44,159]);
      for (let i=0;i<=8;i++)add('link'+i,'chest',[0,0,0]);
      // Arc of the loose chain across the front of the kilt. Keep its two
      // ends in the hands while the sleeves move independently of the legs.
      const arc=[[-280,108,67],[-221,49,68],[-221,-72,67],[-176,-157,74],[-98,-226,79],[10,-254,86],[95,-239,92],[186,-146,106],[263,-59,125]];
      function along(x,y,z){
        let d=Infinity,w;
        for(let i=0;i<arc.length-1;i++){
          const [a,b,c]=arc[i], [u,v,r]=arc[i+1];
          const p=u-a,q=v-b,l=r-c;
          const t=max(0,min(1,((x-a)*p+(y-b)*q+(z-c)*l)/(p*p+q*q+l*l)));
          const m=(x-a-t*p)**2+(y-b-t*q)**2+(z-c-t*l)**2;
          if(m<d){d=m;w=['link'+i,'link'+(i+1),t]}
        }
        return d < 31**2 ? separate('chain',w) : null;
      }
      bind=(x,y,z)=>{
        if(x>293 && y>110 && y<304)return separate('cage');
        if(x>-150 && x<-53 && y<28 && y>-143 && z>80)return separate('bell');
        if(z>32 && y<127 && y>-289 && x<271 && x>-295) {
          const w=along(x,y,z); if(w)return w;
        }
        if(z>110 && x>184 && y<-32 && (x>285 || y< -65 && x>231 || y< -173 && z>122))return separate('tooth');
        if(y>341 || (x>190 && y>276) || (x<-208 && y>281))return abs(x-45)<79 && z>28?'head':'chest';
        if(y>283 && z>60 && abs(x-45)<79)return torso(y);
        if(x< -168 && y>-77 && (y>152 || x< -248 && (y>0 || x< -271 || z>17))){
          if(y<186 && y>59) return 'drum';
          return arm(-1,x,y,z,60);
        }
        // Follow the gap between the flared cuff and the belt all the way to
        // the fist. A vertical split here glues the lower cuff to the thigh.
        if(y>-84 && x>max(107,min(201,174-.49*y)))return arm(1,x,y,z,65);
        if(y<6 && (x< -130 || x>58 || y<-348 && z> -42)){
          const s=x< -36?-1:1;
          if(x< -33 && x> -181 && y< -166 && z> -32)return 'base';
          return leg(s,y,73);
        }
        return y>217?'chest':torso(y);
      };
      break;
    }
    case 'gargoyle': {
      spine(2.19,[0,-83,-21],[0,-46,-12],[0,107,67]);
      for(const s of sides){
        legs(s,[s*70,-93,-20],[s*141,-154,57],[s*153,-269,-27]);
        arms(s,[s*111,72,9],[s*220,-15,20],[s*293,-97,53]);
        wings(s,[s*72,137,-65],[s*219,251,-100]);
      }
      add('tail','base',[0,-86,-86]); add('bell','chest',[0,48,107]);
      bind=(x,y,z)=>{
        const s=x>0?1:-1,r=abs(x);
        if((z<-61 && r>95 && y>19 || z<-82 && r>145 || r>255 && y>-47 && z<27 || r>396) && y>-120)
          return wing(s,x);
        if(r<37 && z>79 && y<32 && y>-37)return separate('bell');
        if(r<50 && z<-113 && y<-42)return blend('base','tail',(-108-z)/42);
        if(r>104 && (y> -94 || r>230) && (y>50 || r>125-y*.42))return arm(s,x,y,z,61);
        if(y>76 && r<116 && z>22)return torso(y,50);
        if(y< -43 && r>47)return leg(s,y,49);
        return y>61?'chest':torso(y);
      };
      break;
    }
    case 'succubus': {
      spine(2.19,[22,17,29],[22,71,32],[18,298,76]);
      legs(-1,[-23,-31,57],[-56,-197,108],[-85,-436,99]);
      legs(1,[67,-33,41],[74,-217,69],[84,-428,63]);
      arms(-1,[-72,241,62],[-182,192,78],[-311,277,97]);
      arms(1,[123,227,55],[190,130,101],[268,156,178]);
      for(const s of sides){
        wings(s,[23+s*59,209,-4],[24+s*156,358,-29]);
        add('ribbon'+s,'elbow'+s,s<0?[-232,179,88]:[259,140,129]);
        add('hem'+s,'base',[20+s*66,-36,0]);
      }
      add('glove','wrist-1',[-332,302,101]);
      add('cup','wrist1',[314,179,201]);
      soften=(x,y,z)=>max(0,min(1,(-y-317)/130,(172-abs(x-22))/68,(266-z)/92));
      bind=(x,y,z)=>{
        const s=x>22?1:-1,r=abs(x-22);
        if(y>53 && r>70 && z<-17 && (y>115 || r>128))return wing(s,x);
        if(y<55 && (r<206 || y< -295)){
          if(r<118 && z>46 && y<-134 && r>32)return blend('base','ankle'+s,(-y-268)/212);
          return blend('base','hem'+s,(-y-40)/292);
        }
        if(r>190 && y<(s>0?132:178) && y>-339 && (y>-122 || r>218))
          return separate('ribbon'+s,blend('ribbon'+s,'hem'+s,(-y+53)/370));
        if(x>261 && z>142 && y>183) return separate('cup');
        if(x<-326 && y>288)return 'glove';
        if(r>92 && y>87 && (r>138 || z>6))return arm(s,x,y,z,45);
        return torso(y,48);
      };
      break;
    }
    case 'hellsmith': {
      spine(2.08,[40,-64,-21],[48,-22,-2],[57,216,52]);
      legs(-1,[-95,-126,47],[-186,-272,120],[-218,-407,131]);
      legs(1,[165,-141,-61],[229,-247,-81],[239,-398,-72]);
      arms(-1,[-108,174,45],[-212,65,71],[-269,85,164]);
      arms(1,[241,125,-71],[291,14,-56],[352,-61,-9]);
      add('pack','chest',[306,198,-107]);add('grate','chest',[92,155,132]);
      add('bell','base',[158,-77,128]);
      soften=(x,y,z)=>max(0,min(1,(159-abs(x-37))/76,(-y-87)/83,(y+418)/83,(-z-39)/83),
        min(1,(x-185)/96,(y+328)/94,(-y-58)/96),
        min(1,(190-abs(x-64))/67,(-y-104)/86,(y+410)/86,(z-31)/86));
      bind=(x,y,z)=>{
        if(x<-151 && z>97 && y> -77 && (x<-373 || y>202 || z>192 || y<36 && z>140))
          return separate('hammer','wrist-1');
        if(x>207 && (y>116 || (x>328 && y>10)) && (z<27 || x>330))return separate('pack');
        if(x>120 && x<208 && z>79 && y<-68 && y>-185)return separate('bell');
        if(y>218 && abs(x-56)<220 && (z>8 || y>326))return torso(y,75);
        if(x< -119 && y> -36 && y<253 && z> -81 && (x< -195 || y>55))return arm(-1,x,y,z,88);
        if(x>208 && y> -197 && y<174 && (y>7 || x>280))return arm(1,x,y,z);
        // The corner of the leather apron hangs in front of the far shin.
        // Driving it with the shin bone buried it during the hammer swing.
        if(x>65 && x<225 && y< -137 && y> -396 && z>22)
          return blend('base','hip1',(x-131)/82);
        if(y< -225 && abs(x-44)>36 || y< -134 && abs(x-44)>97 && z>-145)return leg(x<45?-1:1,y,126);
        if(z>89 && y>75 && y<214 && abs(x-92)<97)return 'grate';
        return y>156?'chest':torso(y);
      };
      break;
    }
    case 'infernalGolem': {
      spine(2.65,[20,-163,-29],[27,-95,-10],[57,28,125]);
      legs(-1,[-103,-183,48],[-177,-273,101],[-230,-434,59]);
      legs(1,[133,-194,-65],[187,-286,-87],[211,-424,-150]);
      arms(-1,[-197,62,21],[-320,-78,80],[-360,-160,155]);
      arms(1,[262,8,-41],[366,-153,65],[334,-243,153]);
      add('palm','wrist-1',[-338,-128,211]);
      add('basket','chest',[57,151,86]);
      add('toll','basket',[95,373,42]);
      add('bell','base',[44,-147,151]);
      // Feet of the three actual Imp passengers, starting at the outer
      // bucket. Last occupied seat gets picked up first.
      [[203,159,120],[64,176,119],[-73,197,122]].forEach((p,i)=>add('rider'+i,'basket',p));
      soften=(x,y,z)=>max(0,min(1,(174-abs(x-20))/68,(y+383)/83,(-75-y)/62),min(1,(x-105)/79,(y+325)/91,(170-y)/56));
      bind=(x,y,z)=>{
        if(x>36 && x<149 && y>298 && y<383 && z> -4 && z<97) return separate('tower','toll');
        if(x>-154 && x<323 && z>-18 && y>166-.14*x && (y>290 || z>27 || x> -65))return separate('tower','basket');
        if(abs(x-44)<59 && y<-194 && y>-306 && z>108)return separate('bell');
        if(y> -8 && x> -52 && x<147 && z>78)return blend('chest','head',min((y+14)/67,(z-67)/63));
        if(x< -143 && y<215 && y> -284 && (y> -104 || x< -238 && (y> -225 || z>107))){
          // Follow the slope of the basalt shoulder into the throwing arm.
          const part=arm(-1,x,y,z,105);
          const slope=min((-x-143)/91,(215-y)/148);
          if(y> -60 && slope<1)return ['chest','arm-1',ease(slope)*(part[0]==='chest'?part[2]:1)];
          if(x< -175)return part;
        }
        if(x>195 && z>81 && y< -196)return 'wrist1';
        if(x>228 && y<93 && (y>-198 || z>53 && y>-453 || x>294 && y> -410))
          return arm(1,x,y,z,93);
        // A central strip of rock bridges both thighs. Keep its weight on
        // the pelvis when a knee drops, well clear of the opposite shin.
        if(y< -136 && (abs(x-19)>58 || y< -238 && z<122)){
          if(y> -344 && abs(x-19)<95 && z<57)return blend('base',x<17?'hip-1':'hip1',(abs(x-19)-28)/67);
          return leg(x<17?-1:1,y,109);
        }
        return y> -60?'chest':torso(y);
      };
      break;
    }
    case 'soulReaper': {
      spine(2.42,[72,21,-8],[75,68,9],[73,211,34]);
      legs(-1,[29,-58,58],[20,-234,104],[4,-417,132]);
      legs(1,[113,-69,-62],[85,-269,-88],[61,-436,-143]);
      arms(-1,[-25,191,34],[-118,129,55],[-214,80,96]);
      arms(1,[167,179,-18],[218,129,14],[265,151,88]);
      add('chapel','wrist-1',[-259,15,104]);
      add('mantle','base',[72,-50,-79]);
      add('bell','base',[24,33,109]);
      for(let i=0;i<6;i++){
        const a=(i-2.5)*.88;
        add('light'+i,'chapel',[-274+45*Math.sin(a),-155,99+45*Math.cos(a)]);
        add('strip'+i,'chapel',[-274+39*Math.sin(a),-193,99+39*Math.cos(a)]);
      }
      soften=(x,y,_z)=>max(0,min(1,(-x-27)/68,(y+191)/80,(201-y)/94));
      bind=(x,y,z)=>{
        if(y>415 || (x< -29 && y>259) || (y>290 && x>179) ||
          x>253+(y+13)*.063 && z>57 && y<303 || x>214 && y< -229 && z>21)
          return separate('scythe','wrist1');
        if(x< -215 && y<21 && z>38)return separate('chapel');
        if(x> -3 && x<60 && y<45 && y>-62 && z>93)return separate('bell');
        if(x<-45 && y> -80 && (y>43 || z>6 && x<-85))return arm(-1,x,y,z,70);
        if(x>137 && y>65 && y<248 && z> -94)return arm(1,x,y,z,108);
        if(y< -54 && z>71 && x<80)return leg(-1,y,74);
        if(y< -209 && z< -69 && x>20 && x<140)return blend('mantle','ankle1',(-y-278)/201);
        if(y< -64)return blend('base','mantle',(-y-70)/254);
        return torso(y);
      };
      break;
    }
    case 'pitLord': {
      spine(2.23,[-12,-21,22],[-9,17,39],[-14,185,82]);
      legs(-1,[-97,-86,44],[-134,-201,84],[-157,-359,50]);
      legs(1,[70,-85,17],[109,-199,39],[139,-356,9]);
      arms(-1,[-145,132,45],[-202,55,91],[-264,70,134]);
      arms(1,[119,117,65],[174,34,97],[210,-3,147]);
      for(const s of sides)wings(s,[-7+68*s,164,-48],[-1+271*s,294,-88+s*60]);
      add('mantle','base',[-21,-14,-41]);add('office','chest',[-12,108,129]);
      add('bell','base',[-93,-20,88]);
      soften=(x,y,z)=>max(0,min(1,(155-abs(x+12))/82,(-y-74)/102,(y+389)/89,(65-z)/66));
      bind=(x,y,z)=>{
        const s=x> -12?1:-1,r=abs(x+12);
        if((x<-213 && z>54 || x<-163 && y>151 && z>84) && (x<-240 || y>104))return separate('axe','wrist-1');
        if(r>282 || (z< -60 && r>70 && y> -198 && y<224 || r>170 && z<4+x*.14 && y> -266 ||
            r>214 && y>90 && z<80))return wing(s,x);
        if(y>194 && r<179 && z> -32)return torso(y,55);
        if(r>118 && y> -47 && y<187 && z>15 && (r>160 || y>41))return arm(s,x,y,z,67);
        if(y< -52 && r>70 && z> (y< -300? -89:-37) && (y<-211 || r<175))return leg(s,y,111);
        if(y< -58 && z< -22)return blend('base','mantle',(-y-58)/204);
        if(y>32 && y<158 && r<99 && z>110)return 'office';
        if(y<0 && y> -111 && x<-57 && x> -137 && z>82)return 'bell';
        return y>148?'chest':torso(y);
      };
      break;
    }
    default: throw Error(kind);
  }
  return {bind,pivots,center,height,soften};
}
