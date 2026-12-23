// Offline only. Run with Node, Playwright and Chrome after pack-beasts.mjs. With `dog` or `bear`, only that one.
// Render once for colour and once for visible surface IDs. The nearest surface
// wins even where the near leg hides the far leg. Cell order matches PARTS.
const {chromium}=require('playwright');
const sharp=require('sharp');
const path=require('node:path');
async function render(page, key){
  const [colour, parts]=await page.evaluate(async k=>{
    const T=await import('three');
    const {GLTFLoader}=await import('/examples/jsm/loaders/GLTFLoader.js');
    const {MeshoptDecoder}=await import('/examples/jsm/libs/meshopt_decoder.module.js');
    const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync('/'+k+'.glb');
    const dog=k==='dog', mesh=scene.children[0];
    const r=new T.WebGLRenderer({alpha:true});
    r.setSize(768,768);
    const light=new T.DirectionalLight(0xffe0bd,3);
    light.position.set(5,6,2);
    scene.add(light,new T.HemisphereLight(0xfff4dc,0xcda27e,1.8));
    const rim=new T.DirectionalLight(0xffcd83,3);
    rim.position.set(-3,4,-2);
    scene.add(rim);
    const h=dog?.68:1.24, y=dog?.36:.72;
    const c=new T.OrthographicCamera(-h,h,h,-h,.01,50);
    c.position.set(3,y+.72,3.65);
    c.lookAt(0,y,dog?-.05:0);
    function png(){
      r.render(scene,c);
      return r.domElement.toDataURL().split(',')[1];
    }
    const colour=png();
    mesh.material=new T.ShaderMaterial({
      uniforms:{cut:{value:dog?new T.Vector3(.45,.32,.05):new T.Vector3(.68,.65,-.28)}},
      vertexShader:`varying vec3 p;
        void main(){p=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader:`varying vec3 p;
        uniform vec3 cut;
        void main(){
          float slot=2.;
          if(p.y<cut.y${dog?' && p.z>-.46':''}) slot=(p.z>cut.z?3.:5.)+float(p.x<0.);
          else if(p.z>cut.x && p.y>cut.y*${dog?'1.3':'1.45'}) slot=1.;
          gl_FragColor=vec4(slot/255.,0.,0.,1.);
        }`
    });
    const ids=png();
    r.dispose();
    return [colour,ids];
  },key);
  await sharp(Buffer.from(colour,'base64')).trim({threshold:6}).resize(146,146,{fit:'contain',background:'#0000'})
      .extend({top:7,left:7,bottom:7,right:7,background:'#0000'}).webp({quality:93}).toFile('public/ui/icons/shop-'+key+'.webp');
  const rgba=await sharp(Buffer.from(parts,'base64')).ensureAlpha().raw().toBuffer();
  const size=320;
  const layers=[{input:await sharp(Buffer.from(colour,'base64')).resize(size).png().toBuffer(),left:0,top:0}];
  for(let slot=1;slot<=6;slot++){
    const mask=Buffer.alloc(rgba.length,255);
    for(let j=0;j<rgba.length;j+=4)mask[j+3]=rgba[j]===slot?255:0;
    const input=await sharp(mask,{raw:{width:768,height:768,channels:4}}).resize(size).png().toBuffer();
    layers.push({input,left:slot*size,top:0});
  }
  await sharp({create:{width:size*7,height:size,channels:4,background:'#0000'}})
    .composite(layers).webp({quality:91}).toFile('public/condition/'+key+'.webp');
}
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const p=await browser.newPage();
    await p.route('http://assets.local/**',async route=>{
      const file=new URL(route.request().url()).pathname;
      if(file==='/')return route.fulfill({contentType:'text/html',body:'<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>'});
      const glb=file.endsWith('.glb');
      return route.fulfill({path:path.join(process.cwd(),glb?'public/actors':'node_modules/three',file),
        contentType:glb?'model/gltf-binary':'application/javascript'});
    });
    await p.goto('http://assets.local/');
    for(const key of ['dog','bear'])if(!process.argv[2]||process.argv[2]===key)await render(p,key);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
