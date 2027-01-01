// The yard's last pass: soft shadow where things meet, glow from anything burning, and air that bends over heat and hard landings.
// It reads the finished picture and its depth, so nothing in the scene has to know about it.
import * as T from 'three';
import { glow } from './airGlow.ts';
import { airPass, airTaps } from './airPass.js';
import { banks } from './murk.ts';
import { moodOf, tints } from './mood.ts';
import { graphics } from '../graphics.ts';

const U = (value) => ({ value });
const vertex = 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}';
export const HEAT = 6,
  RINGS = 3;

/* Job 0 keeps only fire, 1 shrinks, 2 grows back. */
const blurF = /* glsl */ `
varying vec2 st; uniform sampler2D src; uniform vec2 texel; uniform int job;
vec4 tap(float x,float y){
  vec4 s=texture2D(src,st+texel*vec2(x,y)); vec3 c=min(s.rgb,vec3(6.));
  if(job>0) return vec4(c,s.a);
  // Only particles and what is lit from inside lift alpha over 1, so a white tunic by the fire stays a tunic. Colour then parts flame from dust.
  // Runes burn green, and nothing else that lifts alpha does.
  float hot=smoothstep(.015,.07,s.a-1.)*max(smoothstep(1.9,3.4,c.r/max(c.b,.02))*smoothstep(.3,.8,c.r),smoothstep(1.8,2.8,c.g/max(c.r,.02))*smoothstep(.3,.8,c.g)*.085);
  // Lamps and lit windows lift alpha a third as far as fire. How much of the light is theirs goes along in alpha, so that bloomed can hold it down.
  return vec4(c,c.r*(1.-smoothstep(.035,.055,s.a-1.)))*hot;
}
void main(){
  vec4 c=tap(-1.,-1.)+tap(1.,-1.)+tap(-1.,1.)+tap(1.,1.);
  c=c*.125+(tap(-2.,0.)+tap(2.,0.)+tap(0.,-2.)+tap(0.,2.))*.0625+tap(0.,0.)*.25;
  // What shines out of the picture gives no light, so a lamp that comes over the edge brings its light in bit by bit.
  if(job==0){ vec2 e=min(st,1.-st); c*=smoothstep(0.,.07,min(e.x,e.y)); }
  gl_FragColor=c*(job==2?1.1:1.);
}`;
export const grading = airTaps + /* glsl */ `
uniform sampler2D glow, depth, murk, bank; uniform vec3 sunTint, sunWay, eyeAt, mistTint, dustTint, smokeTint, tone; uniform mat4 toWorld; uniform vec4 slope, drift; uniform vec2 mist; uniform float murkAmount; uniform float aspect, clock, shadeAmount, glowAmount, focus, soft, bars; uniform vec2 range;
uniform vec4 heat[${HEAT}]; uniform float heatDepth[${HEAT}]; uniform vec4 ring[${RINGS}];
vec2 bend(vec2 uv){
  vec2 off=vec2(0.); float deep=texture2D(depth,uv).r;
  for(int i=0;i<${HEAT};i++){
    if(heat[i].w<=0.) continue;
    vec2 d=(uv-heat[i].xy)*vec2(aspect,1.)/heat[i].z; d.y=d.y>0.?d.y*.42:d.y*1.6;
    float k=exp(-dot(d,d)*2.2)*heat[i].w*step(heatDepth[i],deep);
    if(k<.01) continue;
    float y=uv.y/heat[i].z;
    off+=k*heat[i].z*vec2(sin(y*21.-clock*9.+sin(uv.x/heat[i].z*7.+clock*2.)*1.6),cos(y*17.-clock*7.)*.5)*.04;
  }
  for(int i=0;i<${RINGS};i++){
    if(ring[i].w<=0.) continue;
    vec2 d=(uv-ring[i].xy)*vec2(aspect,1.); float r=length(d), w=(r-ring[i].z)/(ring[i].z*.3+.004);
    off-=d/max(r,.001)*exp(-w*w)*w*ring[i].w*vec2(1./aspect,1.);
  }
  return clamp(uv+off,vec2(.001),vec2(.999));
}
float away(vec2 uv){ return range.x*range.y/(range.y-texture2D(depth,uv).r*(range.y-range.x)); }
// clear: how much smoke and dust let through, see soft in particles.ts. The ground behind them casts no shade on them.
vec3 graded(vec3 c,vec2 uv,float clear){
  float far=away(uv); vec3 a=airAt(uv,far); float dark=1.-a.x;
  // Light that a thing gives off itself is never shaded.
  dark*=min(1.,clear)*shadeAmount*(1.-smoothstep(.9,1.8,max(c.r,max(c.g,c.b))));
  c*=vec3(1.)-dark*vec3(.82,.8,.74);
  // what the clouds take from the ground, and what the sunlit air adds in front of it
  return c*(1.+vec3(.055,.045,.028)*(1.-step(sunTint.r,0.))*(1.-smoothstep(72.,145.,far))-vec3(.665,.575,.448)*a.y)+sunTint*a.z;
}
/* Mist that lies in the hollows, and the dust and smoke of the battle, from the map of them seen from above. Both are layers on the ground, so what a line of sight goes through is worked out and not searched for. */
vec3 murky(vec3 c,vec2 uv){
  if(mist.x<=0.&&murkAmount<=0.) return c;
  float far=min(away(uv),190.); vec3 ray=mat3(toWorld)*vec3((uv*2.-1.+slope.zw)*slope.xy,-1.), p=eyeAt+ray*far; float len=length(ray);
  if(mist.x>0.){
    float a=max(p.y,-.6), d=eyeAt.y-a, thick=exp(-a/mist.y), through=abs(d)<.05?thick:mist.y*(thick-exp(-eyeAt.y/mist.y))/d; vec2 half_=mix(eyeAt.xz,p.xz,.72);
    float b=smoothstep(.28,.74,texture2D(bank,p.xz*.024+drift.xy).r*.6+texture2D(bank,half_*.015+drift.zw).r*.4);
    // thinner where the fighting is
    float amount=mist.x*len*far*through*(.1+1.7*b)*mix(.34,1.,smoothstep(11.,34.,length(p.xz)));
    c=mix(c,mistTint*(1.+.8*pow(max(0.,dot(ray/len,sunWay)),5.)),(1.-exp(-amount))*.86);
  }
  if(murkAmount>0.){
    float top=3.6, from=eyeAt.y>top?(ray.y<-.0001?(eyeAt.y-top)/-ray.y:far):0.; from=max(from,far-16.);
    if(from<far){
      vec2 sum=vec2(0.);
      for(int i=0;i<4;i++){ vec3 q=eyeAt+ray*mix(from,far,(float(i)+.5)/4.); sum+=texture2D(murk,q.xz/80.+.5).rg*clamp(1.-q.y/vec2(1.9,top),0.,1.); }
      sum=1.-exp(-sum*len*(far-from)*.25*vec2(1.1,.8)*smoothstep(1.,9.,far)); // what is held up to the eye stays clear
      c=mix(c,smokeTint,sum.g*.6); c=mix(c,dustTint,sum.r*.5);
    }
  }
  return c;
}
/* A lens: whatever is far from the subject goes soft. Nothing sharp may bleed into the softness behind it. */
vec3 lensed(sampler2D image,vec2 uv){
  vec3 c=texture2D(image,uv).rgb; if(soft<=0.) return c;
  float far=away(uv), r=clamp(abs(far-focus)/max(far,.3)*1.25-.18,0.,1.)*soft*.0065; if(r<.0004) return c;
  float turn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832, all=1.; vec3 sum=min(c,vec3(5.));
  for(int i=0;i<18;i++){
    float k=sqrt((float(i)+.5)/18.), g=turn+float(i)*2.39996; vec2 at=uv+vec2(cos(g)/aspect,sin(g))*r*k;
    float d=away(at), q=clamp(abs(d-focus)/max(d,.3)*1.25-.18,0.,1.)*soft*.0065, w=d>far-.4?max(.02,smoothstep(0.,1.,q/r*1.5)):smoothstep(0.,1.,q/(r*k+.0001));
    sum+=min(texture2D(image,at).rgb,vec3(5.))*w; all+=w;
  }
  return sum/all;
}
// How light the picture is, contrast around middle grey, and how strong the colours are, before the curve of film goes over it.
vec3 toned(vec3 c){ float l=max(1e-4,dot(c,vec3(.2126,.7152,.0722))); return max(vec3(0.),mix(vec3(l),c,tone.z))*tone.x*clamp(pow(l/.18,tone.y-1.),.7,1.4); }
float barred(vec2 uv){ return bars>0. ? step(abs(uv.y-.5),aspect/bars*.5) : 1.; }
// Small torches need the push, a burning wall must not wash out.
const float LAMPS=.14, RUNES=.05;
vec3 bloomed(vec3 c,vec2 uv){
  if(glowAmount<=0.) return c;
  vec4 all=texture2D(glow,uv)*glowAmount; vec3 g=all.rgb;
  // However many windows are lit, together they add no more than a soft halo, and the stone round them stays stone.
  float lamps=min(all.a,g.r); g*=1.-lamps*lamps/(lamps+LAMPS)/max(g.r,1e-4);
  // Runes seen from close by fill much of the picture. They too keep a thin halo, or the carved stone between them drowns in green.
  g*=g.g>g.r?vec3(.5,.8,.62)*(RUNES/(RUNES+g.g)):vec3(1.,.74,.46);
  return c+g/(1.+max(g.r,g.g)*1.3)*(1.-.75*smoothstep(.4,1.3,max(c.r,c.g*.8)));
}
`;
/** How far the light spreads: how often the picture is halved, for each step of graphics.now.bloom. */
const LEVELS = [2, 3, 4, 5];
const at = new T.Vector3();
export function grade(render, clear) {
  const uniforms = {
    air: U(null), airSize: U(new T.Vector2(1, 1)), sunTint: U(new T.Vector3()), glow: U(null), depth: U(null), murk: U(null), bank: U(null), sunWay: U(new T.Vector3()), eyeAt: U(new T.Vector3()), mistTint: U(new T.Vector3()), dustTint: U(new T.Vector3()), smokeTint: U(new T.Vector3()), tone: U(new T.Vector3(1, 1, 1)), toWorld: U(new T.Matrix4()), slope: U(new T.Vector4()), drift: U(new T.Vector4()), mist: U(new T.Vector2()), murkAmount: U(0), aspect: U(1), clock: U(0), shadeAmount: U(1), glowAmount: U(4), focus: U(10), soft: U(0), bars: U(0), range: U(new T.Vector2(0.15, 900)),
    heat: U(Array.from({ length: HEAT }, () => new T.Vector4())), heatDepth: U(new Array(HEAT).fill(0)), ring: U(Array.from({ length: RINGS }, () => new T.Vector4())),
  };
  const pass = (fragmentShader, extra, more) => new T.ShaderMaterial({ vertexShader: vertex, fragmentShader, uniforms: extra, depthTest: false, depthWrite: false, ...more });
  const b = { src: U(null), texel: U(new T.Vector2()), job: U(0) };
  const thin = airPass(render), down = pass(blurF, b), up = pass(blurF, b, { transparent: true, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor });
  let steps = [];
  const buffer = () => new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false });
  const blur = (from, to, material, job) => {
    b.src.value = from.texture; b.job.value = job; b.texel.value.set(1 / from.width, 1 / from.height); render(material, to);
  };
  /** Light spreads only around what glows, and the rest of these pictures stays black without being drawn. Returns how much of it to show. */
  const spread = (target, camera, w, h, air) => {
    glow.begin(camera); air?.shine?.shine(glow); for (let i = 0; i < (air?.nRunes ?? 0); i++) { const r = air.runes[i]; glow.at(r.x, r.y, r.z, 2.2, r.k); }
    const power = glow.strength; if (power <= 0) return 0;
    const n = LEVELS[graphics.now.bloom] + (h > 1000 ? 1 : 0), reach = 4 << n; while (steps.length < n) steps.push(buffer());
    for (let i = 0; i < n; i++) {
      const s = steps[i]; s.setSize(Math.max(2, Math.round(w / (4 << i))), Math.max(2, Math.round(h / (4 << i))));
      const x = Math.max(0, Math.floor((glow.x0 - reach / w) * s.width)), y = Math.max(0, Math.floor((glow.y0 - reach / h) * s.height));
      clear(s); s.scissorTest = true; s.scissor.set(x, y, Math.min(s.width, Math.ceil((glow.x1 + reach / w) * s.width)) - x, Math.min(s.height, Math.ceil((glow.y1 + reach / h) * s.height)) - y);
    }
    blur(target, steps[0], down, 0); for (let i = 1; i < n; i++) blur(steps[i - 1], steps[i], down, 1);
    for (let i = n - 1; i > 0; i--) blur(steps[i], steps[i - 1], up, 2);
    uniforms.glow.value = steps[0].texture; return power * 4 / n;
  };
  /** Where a point in the yard is on screen, and how big a metre is there. */
  const spot = (camera, x, y, z) => {
    at.set(x, y, z).applyMatrix4(camera.matrixWorldInverse); const deep = -at.z; at.applyMatrix4(camera.projectionMatrix);
    return deep > 0.5 && Math.abs(at.x) < 1.3 && Math.abs(at.y) < 1.3 ? { x: at.x / 2 + 0.5, y: at.y / 2 + 0.5, z: at.z / 2 + 0.5, m: camera.projectionMatrix.elements[5] / 2 / deep } : null;
  };
  return {
    uniforms,
    /** air: { flames, n, hits: [{ p, age, power }], still } in yard metres and seconds */
    run(target, camera, tier, time, air, sky, tint, world) {
      const { width: w, height: h } = target;
      uniforms.depth.value = target.depthTexture;
      const seen = thin.run(target, camera, tier, sky); uniforms.air.value = seen.texture; uniforms.airSize.value.set(seen.width, seen.height); if (sky) uniforms.sunTint.value.copy(tint); else uniforms.sunTint.value.set(0, 0, 0);
      uniforms.glowAmount.value = 4 * spread(target, camera, w, h, air);
      uniforms.aspect.value = w / h; uniforms.clock.value = time % 1000;
      const m = moodOf(world), v = uniforms, p = camera.projectionMatrix.elements, rich = graphics.now.volumetrics > 0, w0 = world.w?.wind ?? [1, .3];
      v.eyeAt.value.setFromMatrixPosition(camera.matrixWorld); v.toWorld.value.copy(camera.matrixWorld); v.slope.value.set(1 / p[0], 1 / p[5], p[8], p[9]); v.sunWay.value.subVectors(world.sun.position, world.sun.target.position).normalize();
      tints(world.sun, world.hemi, !!world.s?.snow || world.s?.land === 'ice', { dust: v.dustTint.value, smoke: v.smokeTint.value, mist: v.mistTint.value });
      v.tone.value.set(m.lift, m.contrast, m.colour);
      v.mist.value.set(rich ? m.mist : 0, m.deep); v.murk.value = air?.murk?.map ?? null; v.murkAmount.value = rich ? air?.murk?.most ?? 0 : 0;
      if (m.mist > 0) { v.bank.value ??= banks(); v.drift.value.set(-w0[0] * time * .024, -w0[1] * time * .024, -w0[0] * time * .011, -w0[1] * time * .011).multiplyScalar(.45); for (const k of ['x', 'y', 'z', 'w']) v.drift.value[k] %= 1; }
      const { flames = [], n = 0, hits = [], still = false, focus = 10, soft = 0, bars = 0 } = air ?? {};
      uniforms.range.value.set(camera.near, camera.far); uniforms.focus.value = focus; uniforms.soft.value = soft; uniforms.bars.value = bars;
      let i = 0;
      if (!still) for (let j = 0; j < n && i < HEAT; j += Math.max(1, Math.floor(n / HEAT))) {
        const f = flames[j]; if (!f.r || f.k < 0.2) continue;
        const s = spot(camera, f.x, f.y + 0.7, f.z); if (!s) continue;
        uniforms.heat.value[i].set(s.x, s.y, s.m * (0.5 + f.r * 0.5), Math.min(1, f.k)); uniforms.heatDepth.value[i++] = s.z - 0.0002;
      }
      while (i < HEAT) uniforms.heat.value[i++].w = 0;
      i = 0;
      if (!still) for (const hit of hits) {
        const s = i < RINGS && spot(camera, hit.p[0], hit.p[1], hit.p[2]); if (!s) continue;
        const a = hit.age / 0.45;
        uniforms.ring.value[i++].set(s.x, s.y, s.m * (0.3 + hit.power * 1.5 * Math.sqrt(a)), Math.min(0.02, s.m * 0.2) * (1 - a) ** 2 * Math.min(1, hit.power / 2));
      }
      while (i < RINGS) uniforms.ring.value[i++].w = 0;
    },
    dispose() { thin.dispose(); uniforms.bank.value?.dispose(); uniforms.bank.value = null; steps.forEach((s) => s.dispose()); steps = []; for (const m of [down, up]) m.dispose(); },
    release() { thin.release(); steps.forEach((s) => s.dispose()); steps = []; },
  };
}
