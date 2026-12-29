import * as T from 'three';

// The atlas contains lit arrangements made in Blender. The game's 3D flowers
// still supply individual stems and petals in close-ups.
export interface Planting {
  tile: number;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  yaw: number;
  bend?: number; // sweep in radians around the face of a tower
  tint?: number;
  face?: (x: number, y: number) => number; // project against an uneven ledge
}

function optionalMap(path: string, tiledMask = false, colour = !tiledMask) {
  let pending: Promise<T.Texture | null> | undefined;
  return () => {
    return (pending ??= new T.TextureLoader()
      .loadAsync(path)
      .then((texture) => {
        if (tiledMask) texture.wrapS = texture.wrapT = T.RepeatWrapping;
        if (colour) texture.colorSpace = T.SRGBColorSpace;
        texture.anisotropy = 4;
        return texture;
      })
      .catch(() => {
        pending = undefined;
        return null;
      }));
  };
}

export const foliageMap = optionalMap('/campaign/verges.webp');
export const turfMap = optionalMap('/campaign/turf.webp', true);
/** Bare rock and lying snow, see scripts/make-scenery.py. Both repeat, and have the same mean as the maps of the soil. */
export const cliffMap = optionalMap('/campaign/cliff.webp', true, true);
export const snowMap = optionalMap('/campaign/snow.webp', true, true);
export const canopyMap = optionalMap('/campaign/canopy.webp');

export function plantBeds(parent: T.Group, beds: Planting[], map: T.Texture, shadows = false) {
  // Curved, outward leaning sprays keep their volume from above. Flatten or
  // wrap ivy against the masonry instead. One draw per location and no picks.
  const positions: number[] = [],
    normals: number[] = [],
    uv: number[] = [],
    flex: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  for (const { tile, x, y, z, w, h, yaw, bend = 0, tint, face } of beds) {
    const ivy = tile < 4;
    const color = new T.Color(tint ?? 0xffffff);
    const steps = bend || face ? 8 : ivy ? 4 : 2;
    const rows = face ? 6 : 2;
    for (let side = 0; side < (ivy ? 1 : 3); side++) {
      const angle = yaw + side * ((2 * Math.PI) / 3);
      const first = positions.length / 3;
      for (let j = 0; j <= rows; j++) {
        const v = j / rows;
        for (let k = 0; k <= steps; k++) {
          const u = k / steps,
            a = (u - 0.5) * bend;
          const width = Math.abs(w);
          const across = bend ? (width * Math.sin(a)) / bend : (u - 0.5) * width * (ivy ? 1 : 0.87 + 0.13 * v);
          const arch = 1 - (2 * u - 1) ** 2;
          const depth = bend
            ? (width * (Math.cos(a) - 1)) / bend
            : ivy
              ? 0.022 * arch
              : width * (0.16 * arch + 0.23 * v * v - 0.088);
          const up = ivy ? v : v * (0.88 + arch * 0.12);
          const px = x + across * Math.cos(angle) + depth * Math.sin(angle),
            py = y + up * h;
          positions.push(px, py, face ? face(px, py) : z - across * Math.sin(angle) + depth * Math.cos(angle));
          const out = ivy ? 0.72 : 0.23;
          normals.push(Math.sin(angle + a) * out, ivy ? 0.69 : 0.974, Math.cos(angle + a) * out);
          const light = ivy ? 1.05 : 0.72 + 0.58 * v;
          colors.push(color.r * light, color.g * light, color.b * light);
          uv.push(((tile % 4) + 0.009 + 0.982 * (w < 0 ? 1 - u : u)) / 4, 1 - (Math.floor(tile / 4) + 0.991 - 0.982 * v) / 4);
          flex.push(ivy ? 0.004 * v : h * 0.054 * v * v, x * 1.3 + z * 0.76);
          if (k && j) {
            const d = first + j * (steps + 1) + k;
            indices.push(d - steps - 2, d - steps - 1, d, d - steps - 2, d, d - 1);
          }
        }
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('flex', new T.Float32BufferAttribute(flex, 2));
  const material = new T.MeshLambertMaterial({ map, vertexColors: true, side: T.DoubleSide, alphaTest: 0.34 });
  const clock = { value: 0 };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = clock;
    shader.vertexShader =
      'attribute vec2 flex; uniform float breeze;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
       #include <begin_vertex>
       transformed.x += flex.x * sin(flex.y + breeze*1.84);
       transformed.z += flex.x * .42 * sin(flex.y - breeze*1.24);
    `,
      );
    // Both sides borrow the same upward-facing canopy light.
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''),
    );
  };
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Act I vegetation';
  mesh.raycast = () => {};
  mesh.receiveShadow = true;
  mesh.castShadow = shadows;
  parent.add(mesh);
  return {
    tick(seconds: number, visible = true) {
      clock.value = seconds;
      mesh.visible = visible;
    },
    dispose() {
      mesh.removeFromParent();
      geometry.dispose();
      material.dispose();
    },
  };
}
