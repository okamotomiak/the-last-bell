// node scripts/pack-wildlife.mjs /path/to/PoliceDog.glb /path/to/Bear.glb
// Bake the source rigs to absolute-time, seekable poses. No armature or raw textures ship.
import fs from 'node:fs';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptSimplifier} from 'meshoptimizer';
import sharp from 'sharp';

globalThis.self=globalThis;
globalThis.createImageBitmap=async blob=>({buf:Buffer.from(await blob.arrayBuffer())});
await MeshoptSimplifier.ready;
for(const [i,species] of ['dog','bear'].entries()){
  const dog=i===0;
  const {scene,animations}=await new GLTFLoader().parseAsync(Uint8Array.from(fs.readFileSync(process.argv[i+2])).buffer,'');
  const mixer=new T.AnimationMixer(scene);
  let body;
  scene.traverse(m=>{if(m.isMesh && m.material.name===(dog?'body':'material'))body=m});
  const g=body.geometry;
  const [ids]=MeshoptSimplifier.simplify(g.index.array,g.attributes.position.array,3,dog?24000:19800,.008);
  const verts=[...new Set(ids)],lookup=new Map(verts.map((v,i)=>[v,i]));
  const indices=Uint16Array.from(ids,v=>lookup.get(v));
  const uv=Float32Array.from(verts.flatMap(v=>[g.attributes.uv.getX(v),g.attributes.uv.getY(v)]));
  const map=await sharp(body.material.map.image.buf).resize(1024,1024).jpeg({quality:88}).toBuffer();
  const vec=new T.Vector3(),axis=new T.Vector3(0,1,0);
  function pose(clip,t,step=0,attack=0){
    mixer.stopAllAction();
    const a=animations[clip];
    mixer.clipAction(a).play();
    mixer.setTime(t*a.duration);
    scene.updateMatrixWorld(true);
    const coords=new Float32Array(verts.length*3);
    let ground=Infinity;
    for(const [j,id] of verts.entries()){
      body.getVertexPosition(id,vec).applyMatrix4(body.matrixWorld);
      if(dog)vec.sub(new T.Vector3(-1.91,0,-5.66)).applyAxisAngle(axis,.979).multiplyScalar(.407);
      else vec.multiplyScalar(.0156);
      const {x,y,z}=vec;
      // Bear source has an idle take. Weight the four paws separately for a diagonal gait.
      if(!dog && step){
        const leg=T.MathUtils.smoothstep(Math.abs(z),.08,.38)*(1-T.MathUtils.smoothstep(y,.32,1.03));
        const phase=step+(x*z>0?Math.PI:0);
        vec.z+=leg*.31*Math.sin(phase);
        vec.y+=leg*.2*Math.max(0,Math.cos(phase))+.045*Math.sin(2*step)*y;
        vec.x+=.046*y*Math.cos(step);
      }
      const chest=T.MathUtils.smoothstep(z,-.6,.5);
      vec.y+=attack*chest*(dog?.14:.26)*y;
      vec.z+=attack*chest*(dog?.14:.2)*y;
      ground=Math.min(ground,vec.y);
      vec.toArray(coords,j*3);
    }
    for(let k=1;k<coords.length;k+=3)coords[k]-=ground;
    return coords;
  }
  const base=pose(dog?3:0,0), geom=new T.BufferGeometry();
  geom.setIndex(new T.BufferAttribute(indices,1));
  const normal=p=>{geom.setAttribute('position',new T.BufferAttribute(p,3));geom.computeVertexNormals();return geom.attributes.normal.array.slice()};
  const normals=normal(base);
  const chunks=[],bufferViews=[],accessors=[];
  let size=0;
  function view(a){
    const buf=Buffer.from(a.buffer,a.byteOffset,a.byteLength),pad=Buffer.alloc((4-buf.length%4)%4);
    chunks.push(buf,pad);
    bufferViews.push({buffer:0,byteOffset:size,byteLength:buf.length});
    size+=buf.length+pad.length;return bufferViews.length-1;
  }
  function accessor(a,n=3,bounds=false){
    const v={bufferView:view(a),componentType:n===1?5123:5126,count:a.length/n,type:n===1?'SCALAR':'VEC'+n};
    if(bounds){const box=new T.Box3().setFromArray(a);v.min=box.min.toArray();v.max=box.max.toArray()}
    return accessors.push(v)-1;
  }
  const primitive={attributes:{POSITION:accessor(base,3,true),NORMAL:accessor(normals),TEXCOORD_0:accessor(uv,2)},indices:accessor(indices,1),material:0,targets:[]};
  function target(p){
    primitive.targets.push({POSITION:accessor(p.map((v,i)=>v-base[i]),3,true),NORMAL:accessor(normal(p).map((v,i)=>v-normals[i]))});
  }
  target(pose(dog?3:0,.5));
  for(let j=0;j<12;j++)target(dog?pose(7,j/12):pose(0,0,2*Math.PI*(j+1)/12));
  target(pose(dog?4:0,.32,0,1));
  const image=view(map);
  const doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[primitive]}],buffers:[{byteLength:size}],bufferViews,accessors,
    images:[{bufferView:image,mimeType:'image/jpeg'}],textures:[{source:0}],materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.91}}]};
  const json=Buffer.from(JSON.stringify(doc)),header=Buffer.alloc(20),bin=Buffer.alloc(8),padding=Buffer.alloc((4-json.length%4)%4,32);
  header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+padding.length+size,8);
  header.writeUInt32LE(json.length+padding.length,12);header.write('JSON',16);
  bin.writeUInt32LE(size);bin.write('BIN\0',4);
  fs.writeFileSync('public/actors/'+species+'.glb',Buffer.concat([header,json,padding,bin,...chunks]));
  console.log(species,verts.length,size,accessors[0]);
}
