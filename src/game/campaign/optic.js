import * as T from 'three';

const u = (v) => ({ value: v });
const V = (...x) => new T.Vector4(...x);
export function optic(rig, lids, images) {
  const { mesh } = rig,
    g = mesh.geometry,
    m = mesh.material,
    id = m.customProgramCacheKey();
  const [l, r] = lids;
  const f = {
    socketL: u(V(...l.slice(0, 4))),
    socketR: u(V(...r.slice(0, 4))),
    lidTilt: u(new T.Vector2(l[4], r[4])),
    trackEyes: u(V()),
    lidPose: u(V()),
    creases: u(V()),
    actPhase: u(V()),
    irisSmall: u(images[2]),
    irisMid: u(images[1]),
    irisDark: u(images[0]),
  };
  const position = g.attributes.position;
  const bind = new T.Int16BufferAttribute(new Int16Array(position.count * 3), 3, true);
  for (let i = 0; i < position.count; i++) bind.setXYZ(i, position.getX(i), position.getY(i), position.getZ(i));
  g.setAttribute('faceNeutral', bind);
  m.customProgramCacheKey = () => id + '-portrait';
  rig.expression.portrait = f;
  m.needsUpdate = true;
  return f;
}
export const eyeUniforms = `
   uniform vec4 socketL,socketR,trackEyes,lidPose,creases,actPhase;
   uniform vec2 lidTilt;
   uniform sampler2D irisSmall,irisMid,irisDark;
   float eyeRidge(float d,float scale){
    return exp(-pow(abs(d)/scale,2.));
   }
  `;
export const eyeSurface = `float splitEye=(socketL.x+socketR.x)*.5;

   vec4 eye=rest.x<splitEye ? socketL:socketR;
   float way=rest.x<splitEye ? -1.:1.;
   float slope=rest.x<splitEye ? lidTilt.x:lidTilt.y;
   vec2 d=rest.xy-eye.xy;
   vec2 uv=vec2(d.x/eye.z,(d.y-slope*d.x)/eye.w);
   float sq=lidPose.z;
   float wide=lidPose.w;
   float closure=rest.x<splitEye?lidPose.x:lidPose.y;
   float gx=trackEyes.x-way*trackEyes.z;
   float gy=trackEyes.y;
   // Rebuild the aperture over the baked eye, with an arced upper rim.
   if((way<0.||features.y>.5)&&abs(uv.x)<1.45 && abs(uv.y)<2.26){
    float a=uv.x;
    float arc=max(0.,1.-1.16*a*a);
    float high=pow(arc,.74)*(.835+.214*wide-.204*sq+.225*gy) + .026;
    float low=-pow(arc,.8)*(.716-.23*sq+.045*wide-.13*gy);
    float seam=-.26*arc-.052;
    high=mix(high,seam,closure);
    low=mix(low,seam,closure);
    float window=(smoothstep(-.078,.095,high-uv.y)*smoothstep(-.078,.095,uv.y-low))*(1.-smoothstep(.77,.947,abs(a)))*(1.-smoothstep(.76,.964,closure));
    float socket=1.-smoothstep(.79,1.365,length(uv*vec2(.985,.795)));
    float inner=1.-smoothstep(.86,1.21,abs(a));
    float rim=eyeRidge(uv.y-high,.16)*inner;
    float crease=eyeRidge(uv.y-high-.48,.116)*inner;
    float fold=eyeRidge(uv.y-low+.14,.092)*inner;
    float wet=(1.-closure)*pow(max(0.,1.-abs(a)),.81);
    float eventShade=actPhase.x;
    float source=clamp(length(outgoingLight)*1.37,.06,.72);
    vec3 flesh=vec3(.284,.11,.049)*eventShade;
    vec3 cover=mix(outgoingLight,flesh*(.35+min(.87,source*1.55)),socket*(.67+.307*closure));
    cover*=1.-.65*rim-.24*crease;
    cover+=fold*vec3(.067,.034,.025)*eventShade*(.54+.31*wet);
    cover+=eyeRidge(uv.y-high-.204,.15)*inner*flesh*.09;
    // Eye material sampled from three Blender pupil poses in linear space.
    vec2 ray=vec2((a-gx)*eye.z,(uv.y-gy-.08)*eye.w)/.01112;
    ray.x*=1.0+.19*abs(gx);
    vec2 p=ray+vec2(.5);
    vec3 a0=texture2D(irisSmall,p).rgb;
    vec3 a1=texture2D(irisMid,p).rgb;
    vec3 a2=texture2D(irisDark,p).rgb;
    vec3 shade=mix(mix(a0,a1,min(1.,2.*trackEyes.w)),a2,max(0.,trackEyes.w*2.-1.));
    float pupil=length(ray);
    vec3 white=vec3(.206,.177,.146)*(.79-.47*a*a);
    vec3 pigment=mix(vec3(.109,.073,.046),vec3(.094,.127,.11),actPhase.z);
    float irisRad=.371;
    vec3 iris=mix(pigment*(.17+clamp(length(shade)*2.04,0.,.83)),shade*.162,.32);
    iris=mix(iris,vec3(.009,.005,.003),1.-smoothstep(.107+.10*trackEyes.w,.127+.102*trackEyes.w,pupil));
    iris*=.33+.67*(1.-smoothstep(irisRad-.082,irisRad,pupil));
    vec3 orb=mix(iris,white,smoothstep(irisRad-.018,irisRad+.037,pupil));
    orb*=eventShade*(.187+.71*smoothstep(.0,.97,high-uv.y))*(1.-.25*pow(abs(a),1.8));
    orb+=vec3(.023,.016,.013)*pow(abs(a),4.);
    vec2 shine=ray-vec2(actPhase.y+.045*gx,.086+.014*gy);
    orb+=vec3(.66,.57,.441)*exp(-dot(shine,shine)*413.)*min(eventShade*1.74,1.);
    shine-=vec2(.107,-.019);
    orb+=vec3(.13,.14,.16)*exp(-dot(shine,shine)*800.)*eventShade;
    // The smith's clouded eye is part of his likeness.
    if(actPhase.z<0.)orb=mix(orb,vec3(.37,.43,.46)*eventShade,.78);
    outgoingLight=mix(cover,orb,window);
   }
   // Fine crease pairs diminish at distance. They follow each separate brow and the raised cheek.
   float gate=1.-smoothstep(.00045,.00195,fwidth(rest.y));
   float forehead=d.y-.0156-.0032*cos(rest.x*75.);
   float side=rest.x>splitEye?creases.x:creases.y;
   float lines=eyeRidge(forehead-.0012*sin(366.*rest.x),.00053)+.67*eyeRidge(forehead-.0038-.0005*sin(410.*rest.x),.00042);
   float frown=eyeRidge(abs(rest.x-lips.x)-.0024-(rest.y-eye.y)*.087,.00073)*eyeRidge(rest.y-eye.y-.009,.006);
   float whisk=d.x*way-.009;
   float crow=(eyeRidge(d.y+whisk*.43,.00055)+eyeRidge(d.y+.0018+whisk*.72,.00043))*eyeRidge(whisk-.005,.0041);
   outgoingLight*=1.-gate*clamp((side*.33*lines)*(1.-smoothstep(.019,.035,abs(rest.x)))+creases.z*frown*.29+creases.w*crow*.37,.0,.4);
  `;
