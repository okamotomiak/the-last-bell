// Offline conversion of the original Tripo export. Run from the game root.
import fs from 'node:fs';
import sharp from 'sharp';
import * as T from 'three';
import {MeshoptSimplifier as opt} from 'meshoptimizer';

const file=fs.readFileSync(process.argv[2]);
const n=file.readUInt32LE(12), gltf=JSON.parse(file.toString('utf8',20,20+n));
const prim=gltf.meshes[0].primitives[0];
function data(i) {
  const v=gltf.bufferViews[i], offset=28+n+(v.byteOffset??0);
  return file.subarray(offset,offset+v.byteLength);
}
function stream(i,Type=Float32Array) {
  const a=gltf.accessors[i], b=data(a.bufferView);
  if (a.byteOffset || gltf.bufferViews[a.bufferView].byteStride) throw Error('Expected tightly packed Tripo streams');
  return new Type(b.buffer,b.byteOffset,b.length/Type.BYTES_PER_ELEMENT);
}
const pos=stream(prim.attributes.POSITION), normals=stream(prim.attributes.NORMAL), uv=stream(prim.attributes.TEXCOORD_0);
const indices=stream(prim.indices,Uint32Array);
if(indices.length!==4991406||pos.length!==914764*3) throw Error('Expected the original 1,663,802 triangle demon GLB');
await opt.ready;
const attrs=new Float32Array(pos.length/3*5);
for(let i=0;i<pos.length/3;i++) {
  attrs.set(normals.subarray(3*i,3*i+3),5*i);
  attrs.set(uv.subarray(2*i,2*i+2),5*i+3);
}
const [faces,error]=opt.simplifyWithAttributes(indices,pos,3,attrs,5,[.003,.003,.003,.025,.025],null,18000*3,1,['Permissive','Prune']);
const [mapping,count]=opt.compactMesh(faces);
console.log(count,faces.length/3,error);
const source=data(gltf.images[gltf.textures[gltf.materials[0].pbrMetallicRoughness.baseColorTexture.index].source].bufferView);
console.log((await sharp(source).metadata()).width);
// Bind in Tripo's Y-up metre space, then scale the horn tips to the old silhouette.
const scale=2.22, origin=-.014;
const world=([x,y,z])=>[(x-origin)*scale,y*scale,z*scale];
const pivots={}, bone={};
function joint(key,parent,...p){
  bone[key]=Object.keys(pivots).length;
  pivots[key]=[parent,world(p)];
}
joint('base','',origin,.444,0);
joint('chest','base',origin,.49,0);
joint('head','chest',origin,.675,.025);
joint('ear','head',-.12,.754,.065);
joint('clappers','base',-.111,.485,.103);
joint('tail','base',.055,.452,-.089);
joint('tailEnd','tail',.266,.469,-.21);
for(const s of [-1,1]){
  joint('arm'+s,'chest',origin+s*.122,.636,.014);
  joint('elbow'+s,'arm'+s,origin+s*.216,.546,.012);
  joint('hip'+s,'base',origin+s*.068,.415,.01);
  joint('knee'+s,'hip'+s,origin+s*.127,.236,.063);
  joint('ankle'+s,'knee'+s,origin+s*.157,.094,-.003);
}
const geometry=new T.BufferGeometry(), P=[],N=[],U=[],J=[],S=[],W=[],F=[...faces];
const ease=(x)=>{const t=T.MathUtils.clamp(x,0,1);return t*t*(3-2*t)};
function bind(i,a,b=a,t=0){
  J[i]=bone[t>.5?b:a];S[i]=bone[t>.5?a:b];W[i]=Math.min(t,1-t);
}
for(let k=0;k<mapping.length;k++){
  const i=mapping[k];if(i>=count)continue;
  let [x,y,z]=pos.subarray(3*k,3*k+3);
  const dx=x-origin,s=dx<0?-1:1,r=Math.abs(dx);
  // Separate the tail behind the forearm, the mane behind the shoulders,
  // and the pendants in front of the right thigh.
  if(x>.025 && z<-.064 && (x>.21 || y<.50) && y>.36){
    if(x<.16)bind(i,'base','tail',ease((x-.05)/.08));
    else bind(i,'tail','tailEnd',ease((x-.208)/.093));
  }else if(y>.66 || (z<-.053 && y>.464 && r<.208)){
    if(x<-.114 && y>.705 && y<.839 && z>.012)bind(i,'head','ear',ease((-x-.114)/.055));
    else bind(i,'chest','head',ease((y-.632)/.08));
  }else if(r>.12 && y>.277 && (r>.225 || y>.50) && r>.12+Math.max(0,.6-y)*.55){
    if(r<.18)bind(i,'chest','arm'+s,ease((r-.101)/.059));
    else bind(i,'arm'+s,'elbow'+s,ease((r-.18+(.55-y)*.35)/.087));
    // Curl the weapon fingers about the haft, leaving the wrist in place.
    if(s<0&&y<.424){
      const curl=ease((.424-y)/.105);
      x+=(-.372-x)*curl*.67; z+=(.067-z)*curl*.7;
    }
  }else if(x<-.046 && y<.49 && y>.261 && z>.124){
    bind(i,'base','clappers',ease((.49-y)/.067));
  }else if(y>.475)bind(i,'base','chest',ease((y-.475)/.081));
  else if(y>.291)bind(i,'base','hip'+s,ease((.442-y)/.105)*ease((r-.018)/.055));
  else if(y>.15)bind(i,'hip'+s,'knee'+s,ease((.285-y)/.097));
  else bind(i,'knee'+s,'ankle'+s,ease((.131-y)/.072));
  const w=world([x,y,z]);
  for(let j=0;j<3;j++){P[3*i+j]=w[j];N[3*i+j]=normals[3*k+j]}
  U[2*i]=uv[2*k]; U[2*i+1]=uv[2*k+1]*16/17;
}
// Give the pick its own narrow row of timber, leather, brass and steel.
const colors=['#744422','#371f16','#e8ac50','#656473','#beb7a4'];
const tiles=colors.map((background,i)=>({input:{create:{width:200,height:64,channels:3,background}},top:1024,left:i*200}));
await sharp(source).resize(1024).extend({bottom:64}).composite(tiles).webp({quality:91}).toFile('public/actors/infernal/imp.webp');
function rod(a,b,r,R,t) {
  const start=P.length/3, u=new T.Vector3(...a),v=new T.Vector3(...b),axis=v.clone().sub(u).normalize();
  const g=new T.CylinderGeometry(R,r,u.distanceTo(v),10);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis));
  g.translate(...u.lerp(v,.5).toArray());
  for(let i=0;i<g.attributes.position.count;i++){
    P.push(...world(new T.Vector3().fromBufferAttribute(g.attributes.position,i).toArray()));
    N.push(...new T.Vector3().fromBufferAttribute(g.attributes.normal,i).toArray());
    U.push((t*200+100)/1024,16.5/17);bind(start+i,'elbow-1');
  }
  for(const i of g.index.array)F.push(start+i);
}
// Rake the haft forward so the pick clears the cuff on the backswing.
const handle=(y,z=.077)=>[-.372+.19*(y-.374),.374+.53*(y-.374)-.848*(z-.077),.077+.848*(y-.374)+.53*(z-.077)];
rod(handle(.286),handle(.585),.014,.016,0);
rod(handle(.316),handle(.429),.017,.017,1);
for(const y of [.286,.313,.428,.542,.581])rod(handle(y),handle(y+.012),.02,.02,2);
for(const s of [-1,1]){
  rod(handle(.561),handle(.549,.077+s*.087),.031,.019,3);
  rod(handle(.549,.077+s*.087),handle(.507,.077+s*.143),.019,.001,4);
}
geometry.setIndex(F);
for(const [key,data,size] of [['position',P,3],['normal',N,3],['uv',U,2],['_joint',J,1],['_second',S,1],['_mix',W,1]]){
  if(!Float32Array.from(data).every(Number.isFinite))throw Error(key);
  geometry.setAttribute(key,new T.Float32BufferAttribute(data,size));
}
const actor=new T.Mesh(geometry,new T.MeshStandardMaterial());
actor.name='imp';actor.userData.pivots=JSON.stringify(pivots);
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js';
globalThis.FileReader=class {
  async readAsArrayBuffer(blob){this.result=await blob.arrayBuffer();this.onloadend()}
};
const glb=await new GLTFExporter().parseAsync(actor,{binary:true});
fs.writeFileSync('public/actors/imp.glb',Buffer.from(glb));
console.log('Final triangles',F.length/3,Object.keys(bone).map(k=>[k,J.filter(j=>j===bone[k]).length]));
