// One half-size picture with everything about the light in the yard's air and corners: how far away each spot is, how shut in it is, how much cloud lies over it and how
// much sunlit air is in front of it. The last pass reads it with the depth of the full picture beside it, so nothing bleeds over an edge.
import * as T from 'three';
import { graphics } from '../graphics.ts';
import { cloudCover } from './skylight.js';

const U = (value) => ({ value });
const vertex = 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}';
/** How many pixels away the slope of a surface is measured. The grid that mixes two levels (bayer in material.ts, lod.ts) gives these to the same level, but for one step in sixteen. */
export const BESIDE = 2;
/** Looks around each spot, and steps along each line of sight, for each step of graphics.now.occlusion and .volumetrics. */
export const TAPS = [6, 8, 12, 18], STEPS = [6, 8, 12, 20];
/* Half the looks search close by, for the dark line under a boot, a wheel or a course of stone, and half an arm's length around, for the foot of a wall or two men side by side. */
const airF = /* glsl */ `
varying vec2 st; uniform sampler2D depth; uniform vec2 grain; uniform vec4 slope; uniform vec2 range;
float farAt(vec2 uv){ return range.x*range.y/(range.y-texture2D(depth,uv).r*(range.y-range.x)); }
// from the middle of a pixel of the full picture: a half-size one lies between four, and a place from one with the depth of the next would shade a slanting shield in stripes
vec3 at(vec2 uv){ uv=(floor(uv/grain+.01)+.5)*grain; float f=farAt(uv); return vec3((uv*2.-1.+slope.zw)*slope.xy*f,-f); }
#ifdef SUN
uniform highp sampler2DShadow lightDepth; uniform mat4 toWorld, lightMatrix; uniform vec3 eye; uniform float shadowDensity, shaftAmount, altitude;
${cloudCover}
#endif
void main(){
  vec3 p=at(st); float far=-p.z, open=1., mask=0., light=0.;
  float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  if(far<70.){
    // two pixels to each side and not one: where two levels of a model are mixed, the pixel beside this one is the other level's, a little nearer or further off, and the slope between them is nobody's
    vec2 dx=vec2(grain.x*BESIDE,0.), dy=vec2(0.,grain.y*BESIDE);
    vec3 a=p-at(st-dx), b=at(st+dx)-p, c=p-at(st-dy), d=at(st+dy)-p;
    vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b, abs(c.z)<abs(d.z)?c:d));
    float turn=j*6.2832, near=0., wide=0.;
    vec2 metre=.5/(slope.xy*far);
    for(int i=0;i<TAPS;i++){
      bool close=i*2<TAPS; float k=(float(close?i:i-TAPS/2)+.5)/float(TAPS/2), g=turn+float(i)*2.39996, R=close?.3:.95;
      vec3 v=at(st+vec2(cos(g),sin(g))*min(R*k*metre,vec2(.12)))-p;
      float q=dot(v,v), f=max(0.,1.-q/(R*R)); f*=f*max(0.,dot(v,n)-(close?.006:.014)-far*.001)/(sqrt(q)+.02);
      if(close) near+=f; else wide+=f;
    }
    open=mix(clamp(1.-(near*NEAR+wide*WIDE)/float(TAPS/2),0.,1.),1.,smoothstep(38.,70.,far));
  }
  #ifdef SUN
  vec3 dir=mat3(toWorld)*p; float span=length(dir); dir/=span; vec3 w=eye+dir*span;
  if(shadowDensity>.001 && far<range.y*.99) mask=cover(w)*shadowDensity*(1.-smoothstep(72.,145.,span));
  if(shaftAmount>0.){
    // The nearest tree or wall stops the march. Sample the sun's depth map at each point and dim the light by the cloud deck.
    float reach=min(span,altitude); vec3 beam=(lightMatrix*vec4(eye,1.)).xyz, delta=(lightMatrix*vec4(dir*reach,0.)).xyz;
    for(int i=0;i<STEPS;i++){
      float t=(float(i)+j)/float(STEPS); vec3 a=beam+t*delta, bound=abs(a-.5);
      light+=exp(-max(eye.y+dir.y*reach*t-1.7,0.)*.119-reach*t*.041)*mix(texture(lightDepth,a+vec3(0.,0.,.00028)),1.,smoothstep(.47,.5,max(bound.x,max(bound.y,bound.z))));
    }
    light*=reach/float(STEPS)*shaftAmount*(.22+1.5*pow(max(0.,dot(dir,solarVector)),6.))*(1.-.54*cover(eye+dir*reach*.43));
  }
  #endif
  gl_FragColor=vec4(far,open,mask,light);
}`;
/** For the last pass. far: how far away the spot is in the full picture. */
export const airTaps = /* glsl */ `
uniform sampler2D air; uniform vec2 airSize;
vec3 airAt(vec2 uv,float far){
  vec2 g=uv*airSize-.5, base=floor(g+.5); vec3 sum=vec3(0.); float all=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 q=base+vec2(x,y), o=q-g; vec4 s=texture2D(air,(q+.5)/airSize);
    float w=exp(-dot(o,o)*.42-abs(s.r-far)*9./(1.+far*.14))+1e-5;
    sum+=s.gba*w; all+=w;
  }
  return sum/all;
}`;
export function airPass(render) {
  const u = { depth: U(null), grain: U(new T.Vector2()), slope: U(new T.Vector4()), range: U(new T.Vector2()), toWorld: U(new T.Matrix4()), eye: U(new T.Vector3()) }, made = new Map();
  let out;
  const look = (taps, steps, sky) => {
    const key = taps + ':' + (sky ? steps : 0); let m = made.get(key);
    if (!m) made.set(key, m = new T.ShaderMaterial({ vertexShader: vertex, fragmentShader: airF, uniforms: sky ? { ...sky, ...u } : u, defines: { BESIDE: `${BESIDE}.`, TAPS: taps, STEPS: steps, NEAR: '4.6', WIDE: '3.', ...(sky ? { SUN: 1 } : {}) }, depthTest: false, depthWrite: false }));
    return m;
  };
  return {
    /** sky: the sun's uniforms, or null at night */
    run(target, camera, tier, sky) {
      const { width: w, height: h } = target, k = Math.min(0.5, 1100 / w), p = camera.projectionMatrix.elements, most = tier > 1 ? 3 : 1;
      out ??= new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
      out.setSize(Math.round(w * k), Math.round(h * k));
      u.depth.value = target.depthTexture; u.grain.value.set(1 / w, 1 / h); u.slope.value.set(1 / p[0], 1 / p[5], p[8], p[9]); u.range.value.set(camera.near, camera.far); u.toWorld.value.copy(camera.matrixWorld); u.eye.value.setFromMatrixPosition(camera.matrixWorld);
      render(look(TAPS[Math.min(most, graphics.now.occlusion)], STEPS[Math.min(most, graphics.now.volumetrics)], sky), out);
      return out;
    },
    release() { out?.dispose(); out = undefined; },
    dispose() { out?.dispose(); out = undefined; for (const m of made.values()) m.dispose(); made.clear(); },
  };
}
