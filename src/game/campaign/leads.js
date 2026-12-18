// Optional named leads share the fourteen-bone dialogue rig with the battle
// extras. Ignore a failed or malformed asset so every line can still play.
const roles = ['Aldwyn', 'Teodor', 'Varen', 'Ilse', 'Brannoc', 'Mardek'];

export async function loadLeads(loader) {
  const loaded = {};
  await Promise.all(
    roles.map(async (name) => {
      const id = name.toLowerCase();
      try {
        const gltf = await loader.loadAsync('/campaign/cast/' + id + '.glb');
        const source = gltf.scene.children[0];
        const { role, lip, eyes, inverseBind, left, right, mouthX, halfMouth } = source.userData;
        const { _bones, _blend, position } = source.geometry.attributes;
        if (
          role === id &&
          source.isMesh &&
          source.material.map &&
          [left, right, mouthX, halfMouth, lip, eyes].every(Number.isFinite) &&
          left < 0 &&
          right > 0 &&
          halfMouth > 0 &&
          lip > 0.8 &&
          eyes > lip &&
          eyes < 1 &&
          _bones?.itemSize === 4 &&
          _blend?.itemSize === 4 &&
          _blend.normalized &&
          inverseBind?.length === 14 &&
          inverseBind.every((m) => m.length === 16 && m.every(Number.isFinite)) &&
          _bones?.count === position.count &&
          _blend?.count === position.count
        ) {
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
