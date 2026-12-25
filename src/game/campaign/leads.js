// A failed asset should never take the dialogue or the other actors with it.
const roles = ['Aldwyn', 'Teodor', 'Varen', 'Ilse', 'Brannoc', 'Mardek'];

export function validRig(source, id, extra = false) {
  if (!source?.isMesh || !source.material?.map || !source.geometry.index) return false;
  const { role, lip, eyes, inverseBind, left, right, mouthX, halfMouth } = source.userData;
  const { _bones, _blend, position, normal, uv } = source.geometry.attributes;
  const face =
    role === id &&
    [left, right, mouthX, halfMouth, lip, eyes].every(Number.isFinite) &&
    left < 0 &&
    right > 0 &&
    halfMouth > 0 &&
    lip > 0.8 &&
    eyes > lip &&
    eyes < 1;
  return (
    (extra ? source.name === id : face) &&
    _bones?.itemSize === 4 &&
    _blend?.itemSize === 4 &&
    _blend.normalized &&
    inverseBind?.length === 14 &&
    inverseBind.every((m) => m.length === 16 && m.every(Number.isFinite)) &&
    position?.count > 0 &&
    [normal, uv, _bones, _blend].every((a) => a?.count === position.count)
  );
}

// Include listeners and returning characters in the spring epilogue.
export const roadCast = {
  6: ['Mary', 'Fenn'], 7: ['Wenna'], 9: ['Ungar', 'Kael'], 10: ['Lene', 'Mary'],
  13: ['Kael', 'Lene', 'Mary'], 14: ['Wenna'], 15: ['Osk'],
  16: ['Mary'], 17: ['Wenna', 'Mary'],
};

export async function loadLeads(loader, names = roles) {
  const loaded = {};
  await Promise.all(
    names.map(async (name) => {
      const id = name.toLowerCase();
      try {
        const gltf = await loader.loadAsync('/campaign/cast/' + id + '.glb');
        const source = gltf.scene.children[0];
        if (validRig(source, id)) {
          source.material.map.anisotropy = 4;
          loaded[name] = source;
        }
      } catch {
        // The existing actor is the fallback on offline or partial exports.
      }
    }),
  );
  return loaded;
}
