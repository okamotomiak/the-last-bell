// node scripts/pack-wildlife.mjs /path/to/PoliceDog.glb [legacy-bear.glb]
// Use rig-bear.py and pack-bear.mjs for the current bear.
// Bake the source rigs to absolute-time, seekable poses. No armature or raw textures ship.
import { bake, anchors } from './animal-poses.mjs';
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
  if(!dog&&!process.argv[3])continue;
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
  function pose(clip,t){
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
      // In the source idle the tail hangs lower than all four pads. Use
      // the feet as the support plane and curl the tip clear of the dirt.
      let tail=0;
      if(dog && clip===3){
        for(let j=0;j<4;j++){
          const bone=g.attributes.skinIndex.getComponent(id,j);
          if(bone>=37 && bone<=40)tail+=g.attributes.skinWeight.getComponent(id,j);
        }
        const curl=tail*(1-T.MathUtils.smoothstep(vec.y,.025,.27));
        vec.z-=.1*curl;vec.y+=.063*curl;
      }
      if(tail<.5)ground=Math.min(ground,vec.y);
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
  const targetNames=[],keys={};
  function target(name,p){
    targetNames.push(name);keys[name]=p;
    primitive.targets.push({POSITION:accessor(p.map((v,i)=>v-base[i]),3,true),NORMAL:accessor(normal(p).map((v,i)=>v-normals[i]))});
  }
  bake(species,body,verts,base,pose,target);
  const image=view(map);
  const doc={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[primitive],extras:{targetNames,...anchors(base,keys)}}],buffers:[{byteLength:size}],bufferViews,accessors,
    images:[{bufferView:image,mimeType:'image/jpeg'}],textures:[{source:0}],materials:[{pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.91}}]};
  const json=Buffer.from(JSON.stringify(doc)),header=Buffer.alloc(20),bin=Buffer.alloc(8),padding=Buffer.alloc((4-json.length%4)%4,32);
  header.write('glTF');header.writeUInt32LE(2,4);header.writeUInt32LE(28+json.length+padding.length+size,8);
  header.writeUInt32LE(json.length+padding.length,12);header.write('JSON',16);
  bin.writeUInt32LE(size);bin.write('BIN\0',4);
  fs.writeFileSync(dog?'public/actors/dog.glb':'legacy-bear.glb',Buffer.concat([header,json,padding,bin,...chunks]));
  console.log(species,verts.length,size,accessors[0]);
}
