// Offline build. See README for packing and condition plate generation.
import { writeFileSync } from 'node:fs';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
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
  const {pivots, bind, center, height, soften} = fit(kind);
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
  const p=[], uv=[], normal=[], bones=[], weights8=[], index=[];
  // Four bytes for indices and four for weights. At the neck and shoulder
  // a hard cutoff at two influences caused the fur to stretch on a leap.
  function influences(w,j) {
    const top=[];
    for(let i=0;i<w.length;i++)if(w[i]>.018)top.push(i);
    top.sort((a,b)=>w[b]-w[a]);
    if(top.length>4)top.length=4;
    const sum=top.reduce((s,j)=>s+w[j],0);
    if(!sum||names.length>256)throw Error(kind+' bad weight palette');
    const q=top.map(j=>Math.round(w[j]*255/sum));
    q[0]+=255-q.reduce((s,n)=>s+n,0);
    for(let i=0;i<4;i++) {
      bones[4*j+i]=top[i]??0;
      weights8[4*j+i]=q[i]??0;
    }
  }
  const region = name => {
    if(!groups.has(name))groups.set(name,{indices:new Map(), nodes:new Map(), passes:9});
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
    const falloff=soften?.(points[3*i],points[3*i+1],points[3*i+2])??0;
    const passes=9+Math.round(12*falloff);
    group.passes=Math.max(group.passes,passes);
    const item={near:new Set(),value,next:value.slice(),passes};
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
    const passes=section==='body'?group.passes:1;
    for(let k=0;k<passes;k++){
      for(const node of group.nodes.values()) {
        if(k>=node.passes)continue;
        for(let b=0;b<names.length;b++){
          let sum=0;
          for(const u of node.near)sum+=u.value[b];
          node.next[b]=.42*node.value[b]+.58*sum/node.near.size;
        }
      }
      for(const u of group.nodes.values()){
        if(k<u.passes)[u.next,u.value]=[u.value,u.next];
      }
    }
    for (const [i,j] of group.indices) {
      const w=group.nodes.get(same[i]).value;
      influences(w,j);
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
        uv.push((tile+.5)/3,48.5/49); bones.push(names.indexOf(bone),0,0,0); weights8.push(255,0,0,0);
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
  // Optimize cache order after UV seams and detachable parts have been
  // split. Apply the same remapping to both geometry and skinning streams.
  const geo=new T.BufferGeometry();
  const triangles=Uint32Array.from(index);
  const [remap,count]=MeshoptEncoder.reorderMesh(triangles,true,false);
  geo.setIndex(Array.from(triangles));
  function attribute(name,data,size,Type=Float32Array,normalized=false) {
    if(data.length!==remap.length*size || !data.every(Number.isFinite))throw Error(kind+': '+name);
    const dst=new Type(count*size);
    for(let i=0;i<remap.length;i++)
      for(let k=0;k<size;k++)dst[remap[i]*size+k]=data[i*size+k];
    geo.setAttribute(name,new T.BufferAttribute(dst,size,normalized));
  }
  attribute('position',p,3); attribute('normal',normal,3); attribute('uv',uv,2);
  attribute('_bones',bones,4,Uint8Array);
  attribute('_blend',weights8,4,Uint8Array,true);
  const mesh=new T.Mesh(geo,new T.MeshStandardMaterial());
  mesh.name=kind;
  mesh.userData.pivots=JSON.stringify(Object.fromEntries(names.map(k=>[k,[pivots[k][0],world(pivots[k][1])]])));
  return mesh;
}

await MeshoptEncoder.ready;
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
