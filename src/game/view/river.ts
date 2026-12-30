// Lake River Water. Keep the tested Standard lighting model so that the
// cast, banks and water share the director's shadows and exposure.
import { aerialPerspective } from '../campaign/haze.ts';
import { ShaderLib } from 'three';
import { SHORE_HEAD } from './shore.ts';

const varyings = /* glsl */ `
  varying vec3 riverPosition;
  varying float bankDepth;
  #ifdef ATLAS
    varying vec3 tributary;
  #elif defined(MIRROR)
    varying vec4 riverProjection;
  #endif
`;

const vertex = /* glsl */ `
  #include <begin_vertex>
  riverPosition = (modelMatrix * vec4(position,1.)).xyz;
  bankDepth = bank;
  #ifdef ATLAS
    tributary = channel;
  #elif defined(MIRROR)
    riverProjection = textureMatrix * vec4(position,1.);
  #endif
`;

const header = /* glsl */ `
  uniform sampler2D surfMap;
  uniform float baked, uTime;
  #ifdef ATLAS
    uniform float atlasView, rise;
    uniform vec2 riseOffset;
    #ifdef SKY_REFLECTION
      uniform float mirror; uniform vec4 pane;
      uniform sampler2D tDiffuse;
      uniform mat4 textureMatrix;
    #endif
  #else
    uniform float uWet, mirror; uniform vec4 pane;
    uniform vec3 uWind;
    uniform vec2 reach;
    uniform sampler2D tDiffuse;
    uniform int hitCount;
    uniform vec4 hits[4];
  #endif

  // Two counter-skewed samples of the Cycles height field. Translate in
  // stream coordinates so the ripples follow bends without stretching.
  vec3 currentField(vec2 st, float speed, float tile) {
    st.y += .09*sin(st.x*2.55+st.y*2.);
    vec2 q = st-vec2(speed*uTime,0.);
    if (baked < .5) {
      return vec3(.19*sin(4.*q.x+q.y), .22*cos(q.x+12.*q.y), .42);
    }
    vec3 a = texture2D(surfMap,q*vec2(.86,1.24)/tile).rgb;
    #ifdef SIMPLE
      vec2 slope = a.rg-.5;
      float h = a.b;
    #else
      vec3 b = texture2D(surfMap,vec2(q.y-.16*q.x,q.x+.2*q.y-.12*uTime)*1.65/tile).rgb;
      vec2 slope = (a.rg-.5)+.52*(b.gr-.5);
      float h = .67*a.b+.33*b.b;
    #endif
    slope.y += .10*sin(q.x*6.+st.y*13.+a.b*2.);
    return vec3(slope,h);
  }
`;

const color = /* glsl */ `
  vec2 p = riverPosition.xz;
  vec3 V = normalize(cameraPosition-riverPosition);
  float detailFade = 1.-smoothstep(21.,85.,length(cameraPosition-riverPosition));
  float amp = .125, density = 1.4;
  vec3 deep = vec3(.007,.041,.030), tint = vec3(.397,.744,.8);
  #ifdef ATLAS
    float flow = -4.+sin(p.x*.18)*1.56+cos(.29*p.x+.91)*1.28;
    float d = max(0.,bankDepth);
    vec3 field = currentField(vec2(p.x,p.y-flow),.11,8.5);
    // The western mill race runs north and the mountain gorge runs south.
    // Blend independent patterns at their mouths to avoid a moving seam.
    if (tributary.x > .0) {
      float signZ = p.y > flow ? -1. : 1.;
      vec3 branch = currentField(vec2(signZ*p.y,tributary.y),signZ < 0. ? .28 : .36,6.3);
      branch.xy = vec2(branch.y,branch.x*signZ);
      field = mix(field,branch,tributary.x);
    }
    float contact = tributary.z;
    // Broader highlights hold the current together in the overhead atlas.
    detailFade = max(detailFade, atlasView*.85);
    deep = mix(deep,vec3(.008,.079,.104),atlasView);
  #else
    // The gameplay surface stays at the simulation plane. Here the bank
    // attribute is distance from the nearest real edge of the crossing.
    vec3 field = currentField(vec2(p.x,p.y),reach.x,8.5);
    #ifdef SHORE
      // the real depth over the drawn bank, with the current lapping at it
      vec2 brink = shoreline(p);
      deep = vec3(.010,.027,.018); tint = vec3(.60,.70,.58);
      float fathom = shoreLevel-brink.y+.030*(field.z-.45)+.010*sin(2.1*uTime+p.x*1.7);
      float d = max(0.,fathom)*reach.y;
      float contact = 1.-smoothstep(.0,.10,abs(fathom-.035));
    #else
      float d = .055 + reach.y*smoothstep(.0,1.67,bankDepth);
      float contact = 1.-smoothstep(.0,.20,bankDepth);
    #endif
    amp *= 1.+.28*uWet+.09*length(uWind.xz);
  #endif
  vec2 slope = field.xy * (.23+.77*detailFade);
  float h = field.z;
  float riffle = 0.;
  #ifdef FORD
    // quick, broken water over the stones, trailing off downstream
    for (int i=0; i<4; i++) {
      vec4 f = shoreFords[i];
      if (f.y > f.x) riffle = max(riffle,smoothstep(f.x-.7,f.x+.3,p.x)*(1.-smoothstep(f.y-.2,f.y+2.4,p.x)));
    }
    slope *= 1.+1.3*riffle;
  #endif
  vec2 sn = amp*slope;
  float foam = .065*contact*smoothstep(.25,.72,h);
  #ifdef SHORE
    foam += .30*contact*smoothstep(.42,.62,h);
    #ifdef FORD
      vec3 chop = currentField(p*vec2(.8,1.7)+3.7,reach.x*1.5,3.1);
      foam += riffle*.72*smoothstep(.42,.66,.55*h+.45*chop.z+.25*chop.x)*(1.-smoothstep(.25,.95,fathom));
      // long threads of froth carried by the current
      foam += .26*smoothstep(.50,.70,currentField(p*vec2(.35,1.5),reach.x*.35,5.).z)*(1.-contact);
    #endif
  #endif
  #ifdef ATLAS
    // Curl a short broken line of froth around the mill stones. Use
    // the existing flow field, which already follows the weather clock.
    float race = (1.-smoothstep(2.3,3.6,length(p-vec2(-21.4,16.2))))*(1.-atlasView);
    float lip = smoothstep(.1,.55,contact)*(1.-smoothstep(.65,1.,contact));
    foam += race*lip*(.11+.53*smoothstep(.29,.68,h));
    sn *= 1.+race*lip*.8;
  #else
    #include <river_impacts>
    if (uWet > 0.) {
      vec2 cell = p*2.3;
      float age = fract(uTime*1.65+fract(sin(dot(floor(cell),vec2(11.3,37.9)))*1234.));
      float ring = abs(length(fract(cell)-.5)-age*.32);
      foam += uWet*.18*(1.-age)*(1.-smoothstep(.01,.055,ring))*detailFade;
    }
  #endif
  #ifdef ATLAS
   if(rise>0.){
     for(int i=0;i<3;i++){
       vec2 center=i==0?vec2(-38.29,-5.23):i==1?vec2(-37.47,-5.30):vec2(-38.09,-5.51);
       float age=rise-(i==0?1.82:i==1?2.36:.76);
       if(age<0. || age>2.57)continue;
       vec2 r=p-center-riseOffset-vec2(.068*age,0.);
       float rad=length(r)+.003*sin(19.*r.x+17.*r.y+age)+.001*sin(41.*r.x-13.*r.y);
       float f=rad-(.02+.48*age);
       float w=(1.-smoothstep(0.02,.11+.06*age,abs(f)))*(1.-smoothstep(0.,2.57,age))*(i==2?.19:i==0?.7:1.);
       sn+=r/max(.01,rad)*sin(89.*f)*.197*w;
       foam+=.124*w*pow(.5+.5*sin(f*112.),5.)+.28*w*exp(-age*6.);
     }
   }
  #endif
  vec3 N = normalize(vec3(-sn.x,1.,-sn.y));
  float nv = clamp(dot(N,V),0.,1.);
  vec3 R = reflect(-V,N);
  float fres = .02+.98*pow(1.-nv,5.);
  vec3 sky = mix(vec3(.82,.89,.92),vec3(.21,.43,.64),smoothstep(.08,.88,R.y));
  float bend = sin(60.*R.z+9.*p.x)*.024+.025*sin(R.x*87.);
  sky = mix(vec3(.045,.099,.049),sky,smoothstep(.11,.32,R.y+bend));
  #if defined(MIRROR) && !defined(SKY_REFLECTION)
    vec2 uv = riverProjection.xy/max(riverProjection.w,.001)+N.xz*vec2(.08,.18)*pane.xy;
    sky = mix(sky,texture2D(tDiffuse,clamp(uv,vec2(.003),pane.zw-.003)).rgb,mirror*.64);
  #endif
  float shallow = exp(-d*density*3.8);
  #ifdef SIMPLE
    float pebble = h;
  #else
    float pebble = baked > .5 ? texture2D(surfMap,p*.38+.032*slope).b : .46;
  #endif
  vec3 stone = mix(vec3(.16,.135,.084),vec3(.37,.33,.21),pebble);
  vec3 bedCol = mix(deep,stone*tint*vec3(.98,1.,.89),shallow);
  float sun = max(dot(R,normalize(vec3(.34,.74,-.54))),0.);
  vec3 glint = vec3(1.,.9,.70)*pow(sun,185.-.01*440.)*.27;
  vec3 water = mix(bedCol,sky,.055+fres*.88)+glint;
  #ifdef SKY_REFLECTION
    water = mix(water, bedCol+.028*sky+glint*.57,skyMix);
  #endif
  #ifdef SHORE
    water += vec3(.020,.027,.022)*(h-.32)*smoothstep(.0,.13,d);
  #else
    water += vec3(.045,.068,.062)*(h-.32)*smoothstep(.0,.13,d);
  #endif
  #ifdef ATLAS
    float streak = smoothstep(.51,.79,h+field.x*.29);
    water += atlasView * (vec3(.125,.20,.18)*streak + vec3(.026,.10,.088)*exp(-3.*d));
    foam += atlasView*(1.-smoothstep(.0,.18,d))*(.16+streak*.32);
  #endif
  diffuseColor.rgb = max(vec3(.002),mix(water,vec3(.59,.69,.64),min(foam,.65)));
  #ifdef SHORE
    float clear = exp(-5.*max(0.,fathom));
    diffuseColor.a = max(min(foam,.65),1.-clear*(1.-.055-.88*fres))*smoothstep(.0,.035,fathom);
    diffuseColor.rgb += vec3(.62,.58,.45)*sunNet(p,V,fathom,uWet,uTime)*(1.-fres)*(1.-min(1.,1.6*foam));
    if (diffuseColor.a < .004) discard;
  #endif
`;

export function riverShader(impacts: string) {
  const standard = ShaderLib.standard;
  return {
    vertexShader: varyings + `
      attribute float bank;
      #ifdef ATLAS
        attribute vec3 channel;
      #elif defined(MIRROR)
        uniform mat4 textureMatrix;
      #endif
    ` + standard.vertexShader.replace('#include <begin_vertex>', vertex),
    fragmentShader: varyings + `
      #ifdef SHORE
        ${SHORE_HEAD}
      #endif
    ` + header + standard.fragmentShader
      .replace('#include <color_fragment>', color.replace('#include <river_impacts>', impacts))
      .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix)*N);')
      .replace('#include <opaque_fragment>', `
        #ifdef SKY_REFLECTION
          vec3 environment = daySky(R);
          #if defined(ATLAS) || defined(MIRROR)
            #ifdef ATLAS
              vec4 pr = textureMatrix*vec4(riverPosition.x,-riverPosition.z,0.,1.);
            #else
              vec4 pr = riverProjection;
            #endif
            vec2 coord = pr.xy/max(.001,pr.w)+N.xz*vec2(.066,.25)*pane.xy;
            float edge = 1.-smoothstep(.472,.524,max(abs(coord.x/pane.z-.5),abs(coord.y/pane.w-.5)));
            if(mirror>0.) environment = mix(environment,texture2D(tDiffuse,clamp(coord,vec2(.002),pane.zw-.002)).rgb,mirror*edge);
          #endif
          float amount = clamp(.075+.79*fres+.18*pow(1.-nv,2.),.06,.87);
          outgoingLight=mix(outgoingLight,environment,amount*skyMix*(1.-min(.72,foam))*(.4+.60*smoothstep(.0,.18,d)));
          outgoingLight+=.41*skyMix*pow(max(dot(R,solarVector),0.),148.)*vec3(1.,.7,.3);
        #endif
        #ifdef ATLAS
          ${aerialPerspective('riverPosition')}
        #endif
        #include <opaque_fragment>
      `)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = .01;'),
  };
}
