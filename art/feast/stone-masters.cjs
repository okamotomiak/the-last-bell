// Install before navigation on a private, loopback-only capture page.
// Fulfil exact paths in this browser. Nothing is copied to the static export.
const path = require('node:path');
const fs = require('node:fs');
module.exports = async function stoneMasters(page, directory = process.env.EDRUN_STONES) {
  if (!directory) throw Error('Set EDRUN_STONES to the private film GLB directory');
  const names = ['moss', 'ridge', 'boulder', 'slab', 'rune'];
  for (const name of names) fs.accessSync(path.join(directory, name + '.glb'), fs.constants.R_OK);
  await page.route(/^http:\/\/127\.0\.0\.1:\d+\/_plates\/(moss|ridge|boulder|slab|rune)\.glb$/, (route) =>
    route.fulfill({
      path: path.join(directory, path.basename(route.request().url())),
      contentType: 'model/gltf-binary',
    }),
  );
};
