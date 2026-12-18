import * as T from 'three';
import { ford, noise, ss } from './land.js';

// A translucent survey of the frontier, fitted to the relief. The narrow
// contour is gold on Teodor's road and red where Mardek has caught up.
export function frontier(h: (x: number, z: number) => number, wins: number) {
  const geometry = new T.PlaneGeometry(170, 146, 340, 292).rotateX(-Math.PI / 2);
  const p = geometry.attributes.position;
  const land = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    const grain = noise(x * 0.19, z * 0.19) + noise(x * 0.44, z * 0.44) * 0.39;
    const river = z - ford(x);
    const city = Math.hypot(x * 0.93, (z - 16) * 1.24) - 13.5 + grain * 0.76;
    const west = Math.max(2.7 - river, x - 3 + grain, -city, z - 35, -x - 54);
    const border = Math.abs(river) - 2.6;
    const provinces = [city, west, west, border, border];
    const front = provinces[wins];
    const known = Math.min(city, wins >= 1 ? west : 99, wins >= 3 ? border : 99);
    const lost = wins === 0 ? 99 : wins < 3 ? city : Math.min(city, west);
    p.setY(i, Math.max(0, h(x, z)) + 0.52);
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
    float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
    float cloud(vec2 p){
      vec2 a=floor(p),b=fract(p);b=b*b*(3.-2.*b);
      return mix(mix(hash(a),hash(a+vec2(1.,0.)),b.x),mix(hash(a+vec2(0.,1.)),hash(a+vec2(1.)),b.x),b.y);
    }
    void main(){
      vec2 q=ground*.13+vec2(seconds*.026,seconds*.009);
      float haze=.58*cloud(q)+.28*cloud(q*2.85)+.14*cloud(q*7.4);
      float unseen=distances.y,front=distances.x;
      vec3 cold=mix(vec3(.016,.04,.066),vec3(.46,.53,.59),haze*haze);
      vec3 col=mix(vec3(.051,.055,.037),cold,unseen);
      float alpha=.06+unseen*(.32+.3*haze);
      float conquered=1.-smoothstep(-3.,.02,distances.z);
      col=mix(col,vec3(.35,.042,.017),conquered*.96);
      alpha+=conquered*.21;
      float ft=max(.05,fwidth(front));
      float edge=1.-smoothstep(.06,.12+ft*.78,abs(front));
      float band=exp(-abs(front)*1.18);
      col=mix(col,vec3(.98,.54,.12),band*.42+edge*.57);
      alpha+=.18*band+.62*edge;
      gl_FragColor=vec4(col,opacity*min(alpha,.93));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.renderOrder = 8;
  return mesh;
}
