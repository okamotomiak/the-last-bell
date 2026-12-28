import * as T from 'three';
import { ACT, story } from '../../sim/campaign.ts';
import { defended, ford, noise, ss } from './land.js';

const mistNoise = `
    float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
    float cloud(vec2 p){
      vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
      return mix(mix(hash(a),hash(a+vec2(1.,0.)),b.x),mix(hash(a+vec2(0.,1.)),hash(a+vec2(1.)),b.x),b.y);
    }
`;

// A translucent survey of the frontier, fitted to the relief. The narrow
// contour is gold on Teodor's road and red where Mardek has caught up.
export function frontier(h: (x: number, z: number) => number, wins: number) {
  const geometry = new T.PlaneGeometry(170, 146, 340, 292).rotateX(-Math.PI / 2);
  const p = geometry.attributes.position;
  const last = story.length - 1,
    abroad = (wins * 4) / ACT;
  const land = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    const grain = noise(x * 0.19, z * 0.19) + noise(x * 0.44, z * 0.44) * 0.39;
    const river = z - ford(x);
    const city = Math.hypot(x * 0.93, (z - 16) * 1.24) - 13.5 + grain * 0.76;
    const west = Math.max(2.7 - river, x - 3 + grain, -city, z - 35, -x - 54);
    const border = Math.abs(river) - 2.6;
    const provinces = [city, west, west, west, border];
    const [cx, cz] = defended[Math.min(wins, last)];
    const front = wins < ACT ? provinces[wins] : Math.hypot(x - cx, z - cz) - 8 + grain;
    let known = Math.min(city, wins >= 1 ? west : 99, wins >= ACT - 1 ? border : 99);
    for (let n = ACT; n <= Math.min(last, wins); n++)
      known = Math.min(known, Math.hypot(x - defended[n][0], z - defended[n][1]) - 13);
    if (wins > last) known = -99;
    const lost =
      wins === 0 || wins > last
        ? 99
        : wins < 3
          ? city
          : wins < ACT
            ? Math.min(city, west)
            : city + 12 - 7 * (4 - Math.abs(8 - abroad));
    p.setY(i, Math.max(0, h(x, z)) + 0.24);
    land[3 * i] = front;
    land[3 * i + 1] = ss(-1.5, 5.9, known + grain);
    land[3 * i + 2] = lost;
  }
  geometry.setAttribute('region', new T.BufferAttribute(land, 3));
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    uniforms: { seconds: { value: 0 }, opacity: { value: 1 } },
    vertexShader: `attribute vec3 region; varying vec3 distances;varying vec2 ground;
   void main(){distances=region;ground=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float seconds,opacity; varying vec3 distances;varying vec2 ground;
    ${mistNoise}
    void main(){
      // Ragged edges of the fog drift independently of the fixed border.
      vec2 q=ground*.105+seconds*vec2(.019,.007);
      float haze=.53*cloud(q)+.28*cloud(q*2.85)+.14*cloud(q*7.4)+.05*cloud(q*18.);
      float unseen=distances.y,front=distances.x;
      float north=1.-smoothstep(-31.,-1.,ground.y);
      float rolls=smoothstep(.48,.82,haze+.08*north);
      vec3 col=mix(vec3(.012,.026,.045),vec3(.52,.63,.69),rolls*rolls);
      float alpha=unseen*(.105+.075*north+rolls*(.11+.19*north));
      float conquered=1.-smoothstep(-3.,.02,distances.z);
      col=mix(col,vec3(.29,.031,.011),conquered*.94);
      alpha+=conquered*.26;
      // Two widths of gold leaf with a hairline of dark ink underneath.
      float ft=max(.018,fwidth(front));
      float edge=1.-smoothstep(.012,min(.053,ft*.69)+ft*.72,abs(front));
      float thread=1.-smoothstep(.008,.02+ft*.58,abs(front+.23));
      float band=exp(-abs(front)*2.4);
      float gilt=max(edge,thread*.62)*(1.-smoothstep(51.,66.,abs(ground.x)));
      col=mix(col,vec3(.084,.034,.006),band*.93);
      col=mix(col,vec3(1.4,.78,.215),gilt);
      alpha+=.32*band+.71*gilt;
      gl_FragColor=vec4(col,opacity*min(alpha,.96));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.renderOrder = 8;
  return mesh;
}

// Suspended banks of mist keep the passes and the Ashen Reach partly
// concealed. Peaks, roofs and trees emerge through the same depth buffer.
export function valleyMist(h: (x: number, z: number) => number, veil: ReturnType<typeof frontier>) {
  const geometry = new T.PlaneGeometry(148, 108, 148, 108).rotateX(-Math.PI / 2);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    const bed = (h(x - 3, z) + h(x + 3, z) + h(x, z - 3) + h(x, z + 3) + h(x, z) * 2) / 6;
    p.setY(i, Math.max(1, bed) + 2.55 + noise(x * 0.11, z * 0.13));
  }
  const material = new T.ShaderMaterial({
    uniforms: veil.material.uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec3 under;
      void main(){under=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 under; uniform float seconds,opacity;
      ${mistNoise}
      void main() {
        vec2 p=under.xz;
        float north=1.-smoothstep(-34.,-3.,p.y);
        float east=smoothstep(9.,34.,p.x)*smoothstep(-9.,5.,p.y);
        float valley=smoothstep(4.,13.,under.y)*(1.-smoothstep(14.,25.,under.y));
        float strength=max(max(north*.63,east*.95),valley*.86);
        if(strength<.01) discard;
        vec2 q=p*vec2(.071,.132)+vec2(-.021,.012)*seconds;
        float wind=cloud(q*.54+9.);
        q.y+=wind*.86;
        float mist=cloud(q)*.52+cloud(q*2.03)*.27+cloud(q*4.7-vec2(seconds*.027,0.))*.14+cloud(q*11.)*.07;
        float fade=1.-smoothstep(.79,1.,max(abs(p.x)/74.,abs(p.y)/54.));
        float alpha=strength*fade*opacity*(.085+.52*smoothstep(.37,.82,mist));
        gl_FragColor=vec4(mix(vec3(.27,.35,.42),vec3(.84,.84,.78),wind),alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mist = new T.Mesh(geometry, material);
  mist.renderOrder = 11;
  mist.raycast = () => {};
  veil.add(mist);
}
