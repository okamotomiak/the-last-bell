const fs = require('fs'),
  sharp = require('sharp');
const path = require('node:path');
const size = 448;
(async () => {
  const cells = Array.from({ length: 16 }, (_, i) => String(i).padStart(2, '0') + '.png');
  const fill = await Promise.all(
    cells.map(async (f) => ({
      input: await sharp('tiles/' + f)
        .resize(size - 8, size - 8)
        .png()
        .toBuffer(),
      left: (+f.slice(0, 2) % 4) * size + 4,
      top: Math.floor(+f.slice(0, 2) / 4) * size + 4,
    })),
  );
  const img = sharp({ create: { width: size * 4, height: size * 4, channels: 4, background: '#00000000' } }).composite(fill);
  let tmp = await img.png().toBuffer();
  await sharp(tmp)
    .flatten({ background: '#ab9b85' })
    .resize(912)
    .extract({ top: 0, left: 0, width: 912, height: Math.ceil(cells.length / 4) * 228 })
    .jpeg({ quality: 95 })
    .toFile('contact-sheet.jpg');
  if (!process.env.CHECK)
    await sharp(tmp)
      .webp({ quality: 91, alphaQuality: 94, effort: 5 })
      .toFile(path.resolve(__dirname, '../../../public/campaign/verges.webp'));
})();
