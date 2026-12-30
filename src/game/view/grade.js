// The yard's last pass: soft shadow where things meet, glow from anything burning, and air that bends over heat and hard landings.
// It reads the finished picture and its depth, so nothing in the scene has to know about it.
import * as T from 'three';
import { glow } from './airGlow.ts';
import { graphics } from '../graphics.ts';

const U = (value) => ({ value });
const vertex = 'varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}';
const TAPS = { 1: 8, 2: 12 };
export const HEAT = 6,
  RINGS = 3;

/* Scalable ambient obscurance: view-space points around each pixel, weighed by how far they rise above its own surface. */
const shadeF = (taps) => /* glsl */ `
varying vec2 st; uniform sampler2D depth; uniform mat4 lens, unlens; uniform vec2 texel;
vec3 at(vec2 uv){ vec4 p=unlens*vec4(vec3(uv,texture2D(depth,uv).r)*2.-1.,1.); return p.xyz/p.w; }
void main(){
  vec3 p=at(st); float far=-p.z;
  if(far>70.){ gl_FragColor=vec4(1.,far,0.,1.); return; }
  vec2 dx=vec2(texel.x,0.), dy=vec2(0.,texel.y);
  vec3 a=p-at(st-dx), b=at(st+dx)-p, c=p-at(st-dy), d=at(st+dy)-p;
  vec3 n=normalize(cross(abs(a.z)<abs(b.z)?a:b, abs(c.z)<abs(d.z)?c:d));
  float R=.85, turn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832, sum=0.;
  vec2 reach=min(R*.5*vec2(lens[0][0],lens[1][1])/far, vec2(.12));
  for(int i=0;i<${taps};i++){
    float k=(float(i)+.5)/${taps}., g=turn+float(i)*2.39996;
    vec3 v=at(st+vec2(cos(g),sin(g))*reach*k)-p;
    float q=dot(v,v), f=max(0.,1.-q/(R*R));
    sum+=f*f*max(0.,dot(v,n)-.012-far*.0011)/(sqrt(q)+.02);
  }
  gl_FragColor=vec4(mix(clamp(1.-sum*5.2/${taps}.,0.,1.),1.,smoothstep(38.,70.,far)),far,0.,1.);
}`;
/* Job 0 keeps only fire, 1 shrinks, 2 grows back. */
const blurF = /* glsl */ `
varying vec2 st; uniform sampler2D src; uniform vec2 texel; uniform int job;
vec3 tap(float x,float y){
  vec4 s=texture2D(src,st+texel*vec2(x,y)); vec3 c=min(s.rgb,vec3(6.));
  if(job>0) return c;
  // Only particles and what is lit from inside lift alpha over 1, so a white tunic by the fire stays a tunic. Colour then parts flame from dust.
  // Runes burn green, and nothing else that lifts alpha does.
  float hot=smoothstep(.015,.07,s.a-1.)*max(smoothstep(1.9,3.4,c.r/max(c.b,.02))*smoothstep(.3,.8,c.r),smoothstep(1.8,2.8,c.g/max(c.r,.02))*smoothstep(.3,.8,c.g)*.13);
  return c*hot;
}
void main(){
  vec3 c=tap(-1.,-1.)+tap(1.,-1.)+tap(-1.,1.)+tap(1.,1.);
  c=c*.125+(tap(-2.,0.)+tap(2.,0.)+tap(0.,-2.)+tap(0.,2.))*.0625+tap(0.,0.)*.25;
  gl_FragColor=vec4(c*(job==2?1.1:1.),1.);
}`;
export const grading = /* glsl */ `
uniform sampler2D shade, glow, depth; uniform vec2 shadeTexel; uniform float aspect, clock, shadeAmount, glowAmount, focus, soft, bars; uniform vec2 range;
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
float contact(vec2 uv){
  float far=texture2D(shade,uv).g, sum=0., all=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 s=texture2D(shade,uv+vec2(x,y)*shadeTexel*1.35).rg; float w=exp(-abs(s.g-far)*7./(1.+far*.12));
    sum+=s.r*w; all+=w;
  }
  return sum/max(all,.001);
}
// clear: how much smoke and dust let through, see soft in particles.ts. The ground behind them casts no shade on them.
vec3 graded(vec3 c,vec2 uv,float clear){
  float dark=1.-contact(uv);
  // Light that a thing gives off itself is never shaded.
  dark*=min(1.,clear)*shadeAmount*(1.-smoothstep(.9,1.8,max(c.r,max(c.g,c.b))));
  return c*(vec3(1.)-dark*vec3(.82,.8,.74));
}
/* A lens: whatever is far from the subject goes soft. Nothing sharp may bleed into the softness behind it. */
float away(vec2 uv){ return range.x*range.y/(range.y-texture2D(depth,uv).r*(range.y-range.x)); }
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
float barred(vec2 uv){ return bars>0. ? step(abs(uv.y-.5),aspect/bars*.5) : 1.; }
// Small torches need the push, a burning wall must not wash out.
vec3 bloomed(vec3 c,vec2 uv){
  if(glowAmount<=0.) return c;
  vec3 g=texture2D(glow,uv).rgb*glowAmount; g*=g.g>g.r?vec3(.5,.8,.62):vec3(1.,.74,.46);
  return c+g/(1.+max(g.r,g.g)*1.3)*(1.-.75*smoothstep(.4,1.3,max(c.r,c.g*.8)));
}
`;
/** How far the light spreads: how often the picture is halved, for each step of graphics.now.bloom. */
const LEVELS = [2, 3, 4, 5];
const at = new T.Vector3();
export function grade(render, clear) {
  const uniforms = {
    shade: U(null), glow: U(null), depth: U(null), shadeTexel: U(new T.Vector2()), aspect: U(1), clock: U(0), shadeAmount: U(1), glowAmount: U(4), focus: U(10), soft: U(0), bars: U(0), range: U(new T.Vector2(0.15, 900)),
    heat: U(Array.from({ length: HEAT }, () => new T.Vector4())), heatDepth: U(new Array(HEAT).fill(0)), ring: U(Array.from({ length: RINGS }, () => new T.Vector4())),
  };
  const pass = (fragmentShader, extra, more) => new T.ShaderMaterial({ vertexShader: vertex, fragmentShader, uniforms: extra, depthTest: false, depthWrite: false, ...more });
  const u = { depth: U(null), lens: U(new T.Matrix4()), unlens: U(new T.Matrix4()), texel: U(new T.Vector2()) },
    b = { src: U(null), texel: U(new T.Vector2()), job: U(0) };
  const occlude = { 1: pass(shadeF(TAPS[1]), u), 2: pass(shadeF(TAPS[2]), u) },
    down = pass(blurF, b), up = pass(blurF, b, { transparent: true, blending: T.AdditiveBlending });
  let shade, steps = [];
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
    run(target, camera, tier, time, air) {
      const { width: w, height: h } = target;
      shade ??= buffer();
      const k = Math.min(0.5, 1100 / w);
      shade.setSize(Math.round(w * k), Math.round(h * k));
      u.depth.value = uniforms.depth.value = target.depthTexture; u.lens.value.copy(camera.projectionMatrix); u.unlens.value.copy(camera.projectionMatrixInverse); u.texel.value.set(1 / shade.width, 1 / shade.height);
      render(occlude[tier], shade);
      uniforms.glowAmount.value = 4 * spread(target, camera, w, h, air);
      uniforms.shade.value = shade.texture; uniforms.shadeTexel.value.copy(u.texel.value); uniforms.aspect.value = w / h; uniforms.clock.value = time % 1000;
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
    dispose() { shade?.dispose(); steps.forEach((s) => s.dispose()); steps = []; shade = undefined; for (const m of [occlude[1], occlude[2], down, up]) m.dispose(); },
    release() { shade?.dispose(); steps.forEach((s) => s.dispose()); steps = []; shade = undefined; },
  };
}
