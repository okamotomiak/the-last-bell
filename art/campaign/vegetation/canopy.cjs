const sharp = require('sharp'),
  path = require('node:path');
(async () => {
  const layers = await Promise.all(
    [0, 1, 2, 3].map(async (i) => {
      const img = sharp('tiles/' + (16 + i) + '.png').resize(604, 604);
      return { input: await img.png().toBuffer(), top: 4 + 608 * (i >> 1), left: 4 + 608 * (i % 2) };
    }),
  );
  const comp = await sharp({ create: { width: 1216, height: 1216, channels: 4, background: '#00000000' } })
    .composite(layers)
    .png()
    .toBuffer();
  await sharp(comp).flatten({ background: '#bbbea8' }).resize(680).jpeg({ quality: 95 }).toFile('canopy.jpg');
  if (!process.env.CHECK)
    await sharp(comp)
      .webp({ quality: 90, alphaQuality: 95, effort: 5 })
      .toFile(path.resolve(__dirname, '../../../public/campaign/canopy.webp'));
})();
