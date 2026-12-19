// Cinematic set dressing only. Geometry is in metres at placement time. The
// private capture browser supplies original scans, live scenes use their atlas.
import * as T from 'three';
import { reliefMesh, stoneFinish } from './outcrops.ts';

export async function filmStones(loader) {
  if (
    typeof location === 'undefined' ||
    location.hostname !== '127.0.0.1' ||
    !new URLSearchParams(location.search).has('stoneMaster')
  )
    return;
  const parts = new Map();
  // Sequential decode bounds peak memory for the 8K images.
  for (const name of ['moss', 'ridge', 'rune', 'boulder', 'slab']) {
    const { scene } = await loader.loadAsync('/_plates/' + name + '.glb');
    for (const child of scene.children) {
      const faces = [];
      child.traverse((m) => {
        if (!m.isMesh) return;
        const geo = m.geometry;
        if (name === 'rune') {
          // Same recessed crown and forward rake as the filmed Wolf Road.
          const p = geo.attributes.position;
          for (let i = 0; i < p.count; i++) {
            const y = p.getY(i);
            p.setX(i, p.getX(i) + 0.33 - y * 0.32);
            if (y > 1.002) {
              const k = (y - 1.002) / 0.198;
              p.setY(i, 1.002 + 0.084 * (1 - (1 - k) ** 3) - 0.058 * k * Math.abs(p.getZ(i)));
            }
          }
          geo.computeVertexNormals();
          geo.computeBoundingSphere();
        }
        geo.computeBoundingBox();
        for (const tex of [m.material.map, m.material.normalMap]) if (tex) tex.anisotropy = 8;
        faces.push({ geo, mat: m.material });
      });
      if (faces.length) parts.set(child.name, faces);
    }
  }
  for (const name of ['rune', 'boulder', 'slab', 'moss_07', 'ridge_big_1'])
    if (!parts.has(name)) throw Error('Incomplete stone master: ' + name);
  return parts;
}

// Three family marks. The split tip and double cut distinguish the two
// companions from the unadorned thorn Teodor pulls from the snow.
const cuts = [
  '',
  'd=min(d,lineCut(g,vec2(.17,.83),vec2(.32,.67)));d=min(d,lineCut(g,vec2(.26,.43),vec2(-.084,.30)));',
  'd=min(d,lineCut(g,vec2(.18,.82),vec2(.07,.95)));d=min(d,lineCut(g,vec2(.125,.435),vec2(-.15,.365)));d=min(d,lineCut(g,vec2(.135,.49),vec2(-.15,.425)));',
];
function finish(mat, surface, variant, scanned) {
  // The face atlas already contains the common thorn. Only incise the
  // additional strokes there. The private mesh needs the entire carving.
  const baked = !scanned && !!mat.map;
  const carved = variant >= 0 && (scanned ? mat.name === 'rune_1' : !baked || variant > 0);
  if (!mat.map) mat.color.setHex(0x82786a);
  const season =
    {
      snow: 'base=mix(base,vec3(.59,.68,.77)*(.8+.37*n),smoothstep(.63,1.07,up+.85*(n-.44))*.94);',
      bank: 'base*=mix(vec3(.36,.46,.46),vec3(1.),smoothstep(-.06,.23,world.y+.14*(n-.5)));',
      peat: 'base*=mix(vec3(.28,.21,.14),vec3(.81,.75,.62),smoothstep(.04,.45,world.y+.3*(n-.4)));',
      soot: 'base*=mix(vec3(.09,.074,.07),vec3(.66,.57,.51),smoothstep(.21,.78,n+.06*up));',
      lichen: 'base=mix(base,vec3(.12,.18,.044)*(.34+n),smoothstep(.46,.82,n+.23*up+.43*max(.0,.59-world.y))*.8);',
      fault: 'base*=vec3(.76,.72,.69)*(.7+.45*smoothstep(-.91,-.44,sin(18.*world.y+world.x*2.1+n*3.)));',
      vein: 'base=mix(base*vec3(.61,.61,.69),vec3(.59,.46,.32),.52*(1.-smoothstep(.01,.15,abs(sin(3.7*world.y+world.x*2.3+n*2.3)))));',
    }[surface] || '';
  mat.roughness = ['bank', 'peat'].includes(surface) ? 0.51 : 0.9;
  mat.customProgramCacheKey = () => ['edrun-stone', surface, carved ? variant : '-', scanned, baked].join('/');
  mat.onBeforeCompile = (s) => {
    const header = 'varying vec3 stoneLocal,stoneWorld,stoneN;\n';
    s.vertexShader =
      header +
      s.vertexShader.replace(
        '#include <worldpos_vertex>',
        `
      #include <worldpos_vertex>
      vec4 rock=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        rock=instanceMatrix*rock;
      #endif
      stoneLocal=position;
      stoneWorld=(modelMatrix*rock).xyz;
      stoneN=inverseTransformDirection(transformedNormal,viewMatrix);`,
      );
    s.fragmentShader =
      header +
      `
      float lineCut(vec2 p,vec2 a,vec2 b){vec2 v=b-a;return length(p-a-v*clamp(dot(p-a,v)/dot(v,v),0.,1.));}
      float speck(vec2 a){vec3 b=fract(a.xyx*vec3(.123,.117,.111));b+=dot(b,b.yzx+33.33);return fract((b.x+b.y)*b.z);}
      float patina(vec2 a){vec2 p=floor(a),u=fract(a);u=u*u*(3.-2.*u);return mix(mix(speck(p),speck(p+vec2(1,0)),u.x),mix(speck(p+vec2(0,1)),speck(p+1.),u.x),u.y);}
    ` +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      {
        vec3 world=stoneWorld;
        vec2 p=world.xz+world.y*vec2(.39,.53);
        float n=patina(p*4.)*.41+patina(p*14.)*.26+patina(p*47.)*.21+patina(p*182.)*.12;
        vec3 base=diffuseColor.rgb;
        float up=normalize(stoneN).y;
        ${season}
        ${
          carved
            ? `
          vec2 g=${scanned ? 'stoneLocal.zy' : 'vec2(-stoneLocal.x*.92,stoneLocal.y*1.12+.56)'};
          float d=min(lineCut(g,vec2(.19,.946),vec2(.096,.29)),min(lineCut(g,vec2(.17,.822),vec2(-.245,.622)),lineCut(g,vec2(-.245,.622),vec2(.126,.427))));
          ${baked ? 'd=1.;' : ''}
          ${cuts[variant]}
          float etch=d+.038*(patina(g*26.)-.5)+.012*(patina(g*210.)-.5);
          float mark=(1.-smoothstep(.009,.026,etch))*${scanned ? '1.' : 'step(.18,stoneLocal.z)'};
          base*=.78+.38*n;
          base=mix(base,vec3(.037,.021,.013)*(.62+n),mark*.93);
          base+=vec3(.084,.071,.045)*(1.-smoothstep(.002,.009,abs(etch-.031)))*n;
        `
            : ''
        }
        diffuseColor.rgb=base;
      }`,
      );
  };
  return mat;
}

export function stoneKit(kit, own, contacts, low) {
  const cached = new Map(),
    batches = new Map();
  function shape(name, surface, variant) {
    const source = kit.filmStones?.get(name);
    if (kit.filmStones && !source) throw Error('Missing master mesh: ' + name);
    const type = name.split('_')[0];
    const key = [source ? name : type, surface, variant].join('/');
    if (cached.has(key)) return cached.get(key);
    const box = new T.Box3();
    const meshes = source || [{ geo: own(reliefMesh(type, low && type !== 'rune')), mat: stoneFinish(kit.outcrops ?? null) }];
    const parts = meshes.map(({ geo, mat }) => {
      if (!geo.boundingBox) geo.computeBoundingBox();
      box.union(geo.boundingBox);
      return { geo, mat: own(finish(source ? mat.clone() : mat, surface, variant, !!source)) };
    });
    const size = box.getSize(new T.Vector3()),
      center = box.getCenter(new T.Vector3());
    const fit = new T.Matrix4()
      .makeScale(1 / size.x, 1 / size.y, 1 / size.z)
      .multiply(new T.Matrix4().makeTranslation(-center.x, -center.y, -center.z));
    if (type === 'rune' && source) fit.premultiply(new T.Matrix4().makeRotationY(-Math.PI / 2));
    const item = { parts, fit };
    cached.set(key, item);
    return item;
  }
  const pose = new T.Object3D();
  function place(parent, name, surface, x, bottom, z, w, h, d, yaw = 0, lean = 0, variant = -1, grounded = true) {
    const model = shape(name, surface, variant);
    pose.position.set(x, bottom + h * 0.5, z);
    pose.rotation.set(0, yaw, lean, 'YXZ');
    pose.scale.set(w, h, d);
    pose.updateMatrix();
    const matrix = pose.matrix.clone().multiply(model.fit);
    if (grounded) contacts.stamp(x, z, w, d, yaw, 0.57);
    if (!batches.has(parent)) batches.set(parent, new Map());
    const objects = batches.get(parent);
    if (!objects.has(model)) objects.set(model, []);
    objects.get(model).push(matrix);
  }
  function flush() {
    for (const [parent, items] of batches)
      for (const [model, transforms] of items) {
        for (const { geo, mat } of model.parts) {
          const group = own(new T.InstancedMesh(geo, mat, transforms.length));
          transforms.forEach((matrix, i) => group.setMatrixAt(i, matrix));
          group.castShadow = group.receiveShadow = true;
          parent.add(group);
        }
      }
    batches.clear();
  }
  return { place, flush };
}
