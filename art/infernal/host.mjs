// Offline build. See README for packing and condition plate generation.
import { writeFileSync } from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import sharp from 'sharp';
import { readSource, reduce, sculpts } from './tripo.mjs';
import { fit } from './landmarks.mjs';

globalThis.FileReader = class {
  async readAsArrayBuffer(blob) { this.result=await blob.arrayBuffer(); this.onloadend(); }
};

// Split the boundaries of independently moving attachments. Smooth the
// anatomical weights along the surface, across UV seams but never across
// space (e.g. from a scythe into the hood underneath it).
function skin(kind, {points, tex, faces, normals}) {
  const {pivots, bind, center, height} = fit(kind);
  const names = Object.keys(pivots);
  const n = points.length / 3;
  const same = MeshoptSimplifier.generatePositionRemap(points, 3);
  const labels=[], weights=[], groups=new Map();
  let top=-Infinity, bottom=Infinity;
  for(let i=0; i<n; i++) {
    const x=points[3*i], y=points[3*i+1], z=points[3*i+2];
    top=Math.max(top,y); bottom=Math.min(bottom,y);
    const w=bind(x,y,z);
    labels.push(w.section??'body'); weights.push(w.weight??w);
  }
  const scale=height/(top-bottom);
  const world=([x,y,z])=>[(x-center[0])*scale,(y-bottom)*scale,(z-center[2])*scale];
  const p=[], uv=[], normal=[], joint=[], second=[], mix=[], index=[];
  const region = name => {
    if(!groups.has(name))groups.set(name,{indices:new Map(), nodes:new Map()});
    return groups.get(name);
  };
  function node(group,i,source) {
    const id=same[i];
    if(group.nodes.has(id))return group.nodes.get(id);
    const w=weights[source];
    const [a,b,t]=typeof w==='string'?[w,w,0]:w;
    const value=new Float32Array(names.length);
    if(!pivots[a] || !pivots[b] || !(t>=0 && t<=1))throw Error(kind+' '+w);
    value[names.indexOf(a)]=1-t; value[names.indexOf(b)]+=t;
    const item={near:new Set(),value,next:value.slice()};
    group.nodes.set(id,item);
    return item;
  }
  function add(group,i,source) {
    const item=node(group,i,source);
    if(!group.indices.has(i)){
      group.indices.set(i,p.length/3);
      p.push(...world(points.subarray(3*i,3*i+3)));
      normal.push(...normals.subarray(3*i,3*i+3));
      uv.push(tex[2*i],tex[2*i+1]);
    }
    index.push(group.indices.get(i));
    return item;
  }
  for(let i=0;i<faces.length;i+=3) {
    const a=faces[i], b=faces[i+1], c=faces[i+2];
    const ref=labels[b]===labels[c]?b:a;
    const section=labels[ref], group=region(section);
    const nodes=[a,b,c].map(k=>add(group,k,labels[k]===section?k:ref));
    for(let k=0;k<3;k++){
      const u=nodes[k],v=nodes[(k+1)%3];
      u.near.add(v);v.near.add(u);
    }
  }
  for(const [section,group] of groups){
    // Preserve the hinge locations on small hardware and the cable.
    const passes=section==='body'?4:1;
    for(let k=0;k<passes;k++){
      for(const node of group.nodes.values()) {
        for(let b=0;b<names.length;b++){
          let sum=0;
          for(const u of node.near)sum+=u.value[b];
          node.next[b]=.42*node.value[b]+.58*sum/node.near.size;
        }
      }
      for(const u of group.nodes.values())[u.next,u.value]=[u.value,u.next];
    }
    for (const [i,j] of group.indices) {
      const w=group.nodes.get(same[i]).value;
      let a=0, b=1;
      if(w[b]>w[a]) [a,b]=[b,a];
      for(let k=2;k<w.length;k++){
        if(w[k]>w[a]){b=a;a=k}
        else if(w[k]>w[b])b=k;
      }
      joint[j]=a;
      second[j]=w[b]>.002?b:a;
      mix[j]=w[b]>.002?Math.round(255*w[b]/(w[a]+w[b]))/255:0;
      mix[j]=Math.min(.5,mix[j]);
    }
  }
  // A soul restores one lantern jewel and one individually fluttering tally.
  // The marks sample a small reserved strip in the Reaper's own texture.
  if(kind==='soulReaper'){
    for(let i=1;i<uv.length;i+=2)uv[i]*=48/49;
    const shape=(geo,bone,tile)=>{
      const first=p.length/3;
      for(let i=0;i<geo.attributes.position.count;i++){
        p.push(...world(new T.Vector3().fromBufferAttribute(geo.attributes.position,i).toArray()));
        normal.push(...new T.Vector3().fromBufferAttribute(geo.attributes.normal,i).toArray());
        uv.push((tile+.5)/3,48.5/49); joint.push(names.indexOf(bone));second.push(names.indexOf(bone));mix.push(0);
      }
      for(const f of geo.index.array)index.push(first+f);
      geo.dispose();
    };
    for(let i=0;i<6;i++){
      const len=58+12*(i%3),angle=(i-2.5)*.88;
      const jewel=pivots['light'+i][1], tag=pivots['strip'+i][1];
      shape(new T.SphereGeometry(13,7,5).scale(.78,2.28,.8).translate(...jewel),'light'+i,0);
      const slip=(w,h,y,t)=>shape(new T.BoxGeometry(w,h,2).translate(0,y,t===2?1.3:0).rotateY(angle)
        .translate(...tag),'strip'+i,t);
      slip(16,len,-len*.5,1);
      for(let row=0;row<3;row++)slip(11-row*2,3,-len+12+row*7,2);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(index);
  for(const [key,data,size] of [['position',p,3],['normal',normal,3],['uv',uv,2],['_joint',joint,1],['_second',second,1],['_mix',mix,1]]){
    if(!Float32Array.from(data).every(Number.isFinite)||data.length/size!==p.length/3)throw Error(kind+': '+key);
    geo.setAttribute(key,new T.Float32BufferAttribute(data,size));
  }
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial());
  mesh.name=kind;
  mesh.userData.pivots=JSON.stringify(Object.fromEntries(names.map(k=>[k,[pivots[k][0],world(pivots[k][1])]])));
  return mesh;
}

const [folder,...requested]=process.argv.slice(2);
if(!folder)throw Error('Pass the folder of original Tripo GLBs, then optional unit ids.');
for(const kind of requested.length?requested:Object.keys(sculpts)){
  const source=await readSource(folder,kind);
  const mesh=skin(kind,await reduce(kind,source));
  const resolution=sculpts[kind][3];
  let image=sharp(source.image).resize({width:resolution,kernel:'lanczos3'});
  if(kind==='soulReaper'){
    const h=resolution/48;
    image=image.extend({bottom:h}).composite(['#70ffff','#f2c586','#512e25'].map((background,i)=>({
      input:{create:{width:resolution/3,height:h,channels:3,background}},top:resolution,left:i*resolution/3
    })));
  }
  await image.webp({quality:91}).toFile('public/actors/infernal/'+kind+'.webp');
  const glb=await new GLTFExporter().parseAsync(mesh,{binary:true});
  writeFileSync('public/actors/'+kind+'.glb',Buffer.from(glb));
}
