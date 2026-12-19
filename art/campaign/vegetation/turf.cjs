const path = require('node:path');
const sharp = require('sharp');

// Keep only the light and shade of the mixed planting. The game supplies
// the color so the same grass blends into the wet bank and the dry hills.
sharp('turf.png')
  .resize(768)
  .removeAlpha()
  .grayscale()
  .webp({ quality: 88 })
  .toFile(process.env.CHECK ? 'turf.webp' : path.resolve(__dirname, '../../../public/campaign/turf.webp'));
