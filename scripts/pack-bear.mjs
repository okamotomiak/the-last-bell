// node scripts/pack-bear.mjs /path/to/bear-poses.glb (from rig-bear.py)
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import sharp from 'sharp';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {anchors} from './animal-poses.mjs';

const file=fs.readFileSync(process.argv[2]), end=20+file.readUInt32LE(12);
const doc=JSON.parse(file.toString('utf8',20,end));
const {targetNames}=doc.meshes[0].extras;
// Start in the rest pose. Blender may export the evaluation weights from the bake.
doc.meshes[0].weights=targetNames.map(()=>0);
if(targetNames.length!==35 || !targetNames.includes('pin'))throw Error('Expected baked bear poses');
// Expand sparse pose data for the ground samples, without decoding textures in Node.
const raw=Buffer.from(file);
raw.write(JSON.stringify({...doc,materials:[{}]}).padEnd(end-20),20,end-20);
const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(raw).buffer,'');
const geo=scene.children[0].geometry, base=geo.attributes.position.array;
const keys=Object.fromEntries(targetNames.map((name,i)=>{
  const delta=geo.morphAttributes.position[i].array;
  return [name,base.map((v,j)=>v+delta[j])];
}));
const {support}=anchors(base,keys);
let muzzle=0;
for(let i=1;i<base.length/3;i++)if(base[3*i+2]>base[3*muzzle+2])muzzle=i;
Object.assign(doc.meshes[0].extras,{support,muzzle});
const mat=doc.materials[0];
mat.doubleSided=false;
mat.name='Brown bear';
const packed=doc.images[doc.textures[mat.pbrMetallicRoughness.metallicRoughnessTexture.index].source];
// Keep the 2K coat and normal map. The low-contrast material channels
// can use a smaller shared texture instead of a separate pair of 2K images.
const chunks=[];
let size=0;
for(const [i,v] of doc.bufferViews.entries()){
  const start=end+8+(v.byteOffset??0);
  let data=file.subarray(start,start+v.byteLength);
  if(i===packed.bufferView){
    data=await sharp(data).resize(768).jpeg({quality:88,chromaSubsampling:'4:4:4'}).toBuffer();
    packed.mimeType='image/jpeg';
  }
  v.byteOffset=size;
  v.byteLength=data.length;
  const pad=Buffer.alloc(-data.length&3);
  chunks.push(data,pad);
  size+=data.length+pad.length;
}
doc.buffers[0].byteLength=size;
const json=Buffer.from(JSON.stringify(doc)), pad=Buffer.alloc(-json.length&3,32);
const header=Buffer.from(file.subarray(0,20)), bin=Buffer.from(file.subarray(end,end+8));
header.writeUInt32LE(28+json.length+pad.length+size,8);
header.writeUInt32LE(json.length+pad.length,12);
bin.writeUInt32LE(size);
const dest='public/actors/bear.glb';
fs.writeFileSync(dest,Buffer.concat([header,json,pad,bin,...chunks]));
execFileSync(process.execPath,['scripts/pack-models.mjs',dest],{stdio:'inherit'});
