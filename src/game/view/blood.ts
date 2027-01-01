import * as T from 'three';
import type { Index, Recording } from '../recording.ts';
import { PARTS, type Wound } from '../../sim/wounds.ts';

// The same two masks serve the floor, animated rigs and their equipment.
// Load only when the preference is enabled. Never block scene startup.
const uniform = () => ({ value: null as T.Texture | null });
export const bloodMaps = {
  tLarge: uniform(),
  tBase: uniform(),
  tNormal: uniform(),
  tFine: uniform(),
  tInk: uniform(),
  tRough: uniform(),
};
let pending: Promise<boolean> | undefined;
export function loadBlood() {
  if (typeof document === 'undefined') return;
  return (pending ??= (async () => {
    const loader = new T.TextureLoader();
    const names = ['opacity.jpg', 'basecolor.jpg', 'normal.jpg', 'mask.webp', 'color.webp', 'rough.webp'];
    const results = await Promise.allSettled(names.map((name) => loader.loadAsync('/fx/blood/' + name)));
    if (results.some((result) => result.status === 'rejected')) {
      for (const result of results) if (result.status === 'fulfilled') result.value.dispose();
      console.warn('Blood textures unavailable. Using the original wound effects.');
      return false;
    }
    const maps = Object.values(bloodMaps);
    results.forEach((result, i) => {
      if (result.status !== 'fulfilled') return;
      const t = result.value;
      if (i === 1) t.colorSpace = T.SRGBColorSpace;
      t.wrapS = t.wrapT = T.RepeatWrapping;
      t.anisotropy = 4;
      maps[i].value = t;
    });
    return true;
  })());
}

// Append once per wound, never once per visible unit. The simulation can
// extend a recording while we play. A backwards seek rebuilds the same slots.
type Spot = { part: number; tick: number };
const dealt = 7;
export class BloodHistory {
  private list?: readonly Wound[];
  private until = -1;
  private next = 0;
  private marks = new Map<string, Spot[]>();
  readonly stamp = new T.Vector4(0, 0, 0, 0);
  private add(id: string, part: number, tick: number) {
    let row = this.marks.get(id);
    if (!row) this.marks.set(id, (row = []));
    if (row.length < 6) row.push({ part, tick });
    else {
      // Keep the existing pattern and refresh the oldest matching stain.
      // A first weapon hit must still register on a heavily wounded fighter.
      let slot: Spot | undefined;
      for (const s of row) if (s.part === part && (!slot || s.tick < slot.tick)) slot = s;
      if (!slot) {
        const keepWeapon = row.some((s) => s.part !== dealt);
        for (const s of row) if ((!keepWeapon || s.part !== dealt) && (!slot || s.tick < slot.tick)) slot = s;
      }
      if (slot) {
        slot.part = part;
        slot.tick = tick;
      }
    }
  }
  update(
    list: readonly Wound[] | undefined,
    tick: number,
    actors?: Pick<Index, 'slot'>,
    bodies?: Recording['bodies'],
  ) {
    this.stamp.set(0, 0, 0, 0);
    if (list !== this.list || tick < this.until || (list?.length ?? 0) < this.next) {
      this.marks.clear();
      this.next = 0;
      this.list = list;
    }
    this.until = tick;
    if (!list) return;
    while (this.next < list.length && list[this.next].tick <= tick) {
      const w = list[this.next++];
      if (w.old || w.part === 'shield' || w.how === 'burn') continue;
      this.add(w.id, PARTS.indexOf(w.part) + 1, w.tick);
      if (!w.by || w.by === w.id || (w.how !== 'cut' && w.how !== 'blow')) continue;
      // A blunt wound can also come from a projectile or collapsing wall.
      if (actors && bodies && bodies[actors.slot.get(w.by) ?? -1]?.kind !== 'unit') continue;
      this.add(w.by, dealt, w.tick);
    }
  }
  select(id: string, seed: number) {
    const row = this.marks.get(id),
      out = this.stamp.set(0, 0, 0, 0);
    if (!row) return;
    out.w = seed;
    // Six independent drying clocks fit in one vec4 attribute. Each pair
    // occupies an exact 24-bit integer, even on 16-attribute WebGL devices.
    for (let i = 0; i < row.length; i++) {
      const { part, tick } = row[i],
        age = this.until - tick;
      const state = age < 3 ? 511 - Math.floor(age) : Math.max(0, 508 - Math.floor(((age - 3) * 508) / 630));
      const j = i >> 1;
      out.setComponent(j, out.getComponent(j) + (part * 512 + state) * (i % 2 ? 4096 : 1));
    }
  }
}

export const groundShader = /* glsl */ `
uniform sampler2D tLarge,tBase,tNormal,tFine,tInk,tRough;
vec4 spatter(vec2 p,float seed,vec3 tint,float wet,float grain,bool large){
  vec2 uv=p*.5+.5;
  float r=length(p);
  float ink,pattern,gleam;
  vec3 albedo;
  if(large){
    ink=texture2D(tLarge,uv).r;
    albedo=texture2D(tBase,uv).rgb*1.3;
    pattern=smoothstep(.02,.56,ink);
    gleam=smoothstep(.025,.23,texture2D(tNormal,uv).g-.5);
  } else {
    ink=texture2D(tFine,uv).r;
    albedo=texture2D(tInk,uv).rgb*3.1;
    pattern=max(ink,texture2D(tFine,uv*.54+vec2(.26,.23)+seed*.18).r);
    gleam=(1.-texture2D(tRough,uv).r)*smoothstep(.20,.72,abs(dFdx(pattern))+abs(dFdy(pattern)));
  }
  float core=1.-smoothstep(.16,.34,r+.24*(grain-.5));
  float opacity=max(core,pattern)*(1.-smoothstep(.87,1.,r));
  vec3 c=mix(tint*vec3(.51,.65,.7),albedo,.6*ink*wet)+vec3(.12,.09,.066)*gleam*wet;
  return vec4(c,opacity);
}
`;

const shields = new Set(['round', 'heater', 'tower']);
const weapons: Record<string, number> = {
  sword: 0.56,
  longsword: 0.64,
  spear: 0.255,
  axe: 0.21,
  hammer: 0.17,
  club: 0.4,
};
const attire = new Set(
  'barrel wolf jaw brush haunch hock paw orcHead trollHead deadHead torso rags smock tabard skirt apron quilt surcoat pauldron spaulder mantle helm greatHelm hood cap kettle plume straw head hair upper fore thigh shin hideSleeve cuisse greave rerebrace vambrace'.split(
    ' ',
  ),
);
export const receivesBlood = (key: string) =>
  shields.has(key) || Object.hasOwn(weapons, key) || attire.has(key) || key === 'bow' || key === 'crossbow';

// Use positions before palette skinning, with a separate projection along
// the weapon's shaft. Stamps follow their owner, never the camera or slot.
function coat(source: T.Material, key: string, tip: number) {
  const mat = source.clone();
  if (mat instanceof T.MeshStandardMaterial && source instanceof T.MeshStandardMaterial)
    mat.defines = { ...source.defines };
  const person = key === 'actor',
    shield = shields.has(key),
    reach = weapons[key];
  // One program for all that is carried. What it is, and how long a blade, are uniforms.
  const what = { uStain: { value: shield ? 1 : reach ? 2 : 0 }, uReach: { value: new T.Vector2(tip, reach ?? 0) } };
  mat.customProgramCacheKey = () => source.customProgramCacheKey() + '-stain-' + (person ? 'body' : 'kit');
  mat.onBeforeCompile = (s, r) => {
    source.onBeforeCompile.call(source, s, r);
    s.uniforms.tLarge = bloodMaps.tLarge;
    s.uniforms.tFine = bloodMaps.tFine;
    if (!person) Object.assign(s.uniforms, what);
    s.vertexShader =
      'attribute vec4 iStain; varying vec4 spl; varying vec3 bindP;\n' +
      s.vertexShader.replace('void main() {', 'void main() { spl=iStain; bindP=position;');
    s.fragmentShader =
      'uniform sampler2D tLarge,tFine; uniform int uStain; uniform vec2 uReach; varying vec4 spl; varying vec3 bindP;\n' +
      s.fragmentShader.replace(
        '#include <lights_physical_fragment>',
        `
    if(spl.x>0.){
      vec3 q=bindP;
      vec2 pt=${person ? 'vec2(q.x+.31*q.z,q.y-.67+.14*q.z)*1.82' : 'uStain==1?q.xy:uStain==2?vec2(q.y+.55*q.x,q.z)*3.2:vec2(q.x+.46*q.z,q.y-.31*q.z)*1.4'};
      float face=${person ? 'smoothstep(-.073,.048,q.z)' : 'uStain==1?smoothstep(-.064,.012,q.z):1.'};
      float coverage=0., wet=0., count=0.;
      for(int i=0;i<6;i++){
        float code=mod(floor(spl[i/2]/(i%2==0?1.:4096.)),4096.);
        if(code<.5)break;
        float part=floor(code/512.), clock=mod(code,512.);
        bool dealt=part>6.5;
        float show=clamp(1.-.25*(clock-508.),0.,1.);
        float damp=max(.12,min(1.,clock/508.));
        ${person ? '' : 'if(uStain==2&&!dealt)continue;'}
        float weight=show*${person ? '(dealt?.44:.53)' : '(uStain==1?(dealt?.54:.38):uStain==2?1.:.42)'};
        count+=weight;
        float v=spl.w*21.53+float(i)*3.89, cs=cos(v), sn=sin(v);
        vec2 st=mat2(cs,sn,-sn,cs)*pt+vec2(sin(v*4.),cos(v*7.))*.22;
        float mask=texture2D(tLarge,st*.93+.5).r;
        float dots=texture2D(tFine,st*1.11+.41).r;
        float k=max(smoothstep(.14,.78,mask),dots);
        ${
          person
            ? `
        float band=part<1.5?.91:part<2.5?.66:part<4.5?.56:part<6.5?.24:.69;
        float proximity=1.-smoothstep(.06,.42,abs(q.y-band));
        weight*=.62+.8*proximity;
        `
            : ''
        }
        float amount=k*weight;
        coverage+=amount*(1.-coverage);
        wet=max(wet,min(1.,3.*amount)*damp);
      }
      float amount=coverage*mix(.084,1.,face);
      ${
        person
          ? `amount*=.33+.67*smoothstep(.1,.49,q.y);
        amount*=1.-.38*smoothstep(.84,.96,q.y);
        amount=min(amount,.69);`
          : `
      if(uStain==2){
        float edge=texture2D(tFine,pt*.39).r;
        float zone=smoothstep(.0,.13,q.z-uReach.x+uReach.y*(.48+.12*min(4.,count))+.075*edge+.085*sin(pt.y*13.+pt.x*9.));
        amount=zone*max(coverage,.51+.25*sin(pt.y*12.+pt.x*29.))*min(count,1.);
      } else amount*=uStain==1?.82:.78;`
      }
      vec3 stain=mix(vec3(.039,.003,.002),vec3(.192,.005,.003),wet)*(.68+.48*diffuseColor.g);
      diffuseColor.rgb=mix(diffuseColor.rgb,stain,amount*.95);
      roughnessFactor=mix(roughnessFactor,.63-.32*wet,amount);
      metalnessFactor*=1.-amount*.97;
    }
    #include <lights_physical_fragment>`,
      );
  };
  return mat;
}

// Each equipped batch owns its variants. Never patch the shared model or
// the preview materials, which can be in use by another view at the same time.
export class StainLayer {
  private attr?: T.InstancedBufferAttribute;
  private variants: T.Material[] = [];
  private geo?: T.BufferGeometry;
  private key: string;
  private stamp: T.Vector4;
  constructor(key: string, stamp: T.Vector4) {
    this.key = key;
    this.stamp = stamp;
  }
  put(mesh: T.InstancedMesh, i: number) {
    if (!this.attr && !bloodMaps.tLarge.value) return; // clean bodies too: their shader is then ready before the first wound
    const g = mesh.geometry;
    if (g !== this.geo) {
      this.dispose();
      this.geo = g;
      if (weapons[this.key]) g.computeBoundingBox();
      const tip = g.boundingBox?.max.z ?? 0;
      const src = mesh.material;
      this.variants = (Array.isArray(src) ? src : [src]).map((m) => coat(m, this.key, tip));
      mesh.material = Array.isArray(src) ? this.variants : this.variants[0];
    }
    if (!this.attr || this.attr.count !== mesh.instanceMatrix.count) {
      const a = new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count * 4), 4);
      if (this.attr) a.array.set(this.attr.array);
      this.attr = a.setUsage(T.DynamicDrawUsage);
      g.setAttribute('iStain', a);
    }
    this.stamp.toArray(this.attr.array, i * 4);
  }
  end(n: number) {
    if (!this.attr) return;
    this.attr.clearUpdateRanges();
    this.attr.addUpdateRange(0, n * 4);
    this.attr.needsUpdate = true;
  }
  dispose() {
    this.variants.forEach((m) => m.dispose());
    this.variants = [];
    this.geo = undefined;
    this.attr = undefined;
  }
}
