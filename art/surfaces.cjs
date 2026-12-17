// Repack the Poly Haven 1K JPG maps from the directory passed as argv[2].
// Two vertically stacked sheets become mipmapped texture arrays in the renderer.
const sharp = require('sharp');
const names = [
  'rough_wood', 'rock_boulder_dry', 'rusty_metal_04', 'brown_leather',
  'rough_linen', 'rock_boulder_cracked', 'sparse_grass', 'stony_dirt_path',
  'reed_roof_03', 'white_plaster_rough_01', 'pine_bark', 'poly_wool_herringbone',
];
const size = 512, pixels = size * size;
async function bake() {
  const colors = Buffer.alloc(names.length * pixels * 3);
  const detail = Buffer.alloc(colors.length);
  for (const [i, name] of names.entries()) {
    const read = kind => sharp(process.argv[2]+'/'+name+'_'+kind+'.jpg')
      .resize(size, size, {fit:'fill'}).toColourspace('srgb').removeAlpha().raw().toBuffer();
    const [color, normal, rough] = await Promise.all(['Diffuse','nor_gl','Rough'].map(read));
    // Preserve the light/dark pattern and a little of each source's local hue.
    // Vertex colours supply the dye, species and faction.
    const average = color.reduce((a,b)=>a+b,0) / color.length;
    for (let j=0; j<color.length; j+=3) {
      const at = i*pixels*3+j;
      const mean = (color[j]+color[j+1]+color[j+2])/3;
      for (let c=0; c<3; c++)
        colors[at+c] = Math.max(6,Math.min(248,128+(mean-average)*1.55+(color[j+c]-mean)*.38));
      detail[at]=normal[j]; detail[at+1]=normal[j+1]; detail[at+2]=rough[j];
    }
  }
  for (const [key, data] of Object.entries({colors,detail}))
    await sharp(data,{raw:{width:size,height:size*names.length,channels:3}})
      .jpeg({quality:89,chromaSubsampling:'4:4:4'}).toFile('public/field-'+key+'.jpg');
}
if (require.main===module) bake();
module.exports=names;
