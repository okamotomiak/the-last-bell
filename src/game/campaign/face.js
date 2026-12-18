import * as T from 'three';

// The eye sockets are already shaded in the portrait textures. A second
// deep shadow in the chamber can erase them. Use the same measurements as
// the film, in bind space, so the highlights stay put through head turns.
export function fitFace(material, marks) {
  const eyes = new T.Vector3(marks.left, marks.right, marks.eyes);
  const lips = new T.Vector3(marks.mouthX, marks.halfMouth, marks.lip);
  const expression = new T.Vector3();
  material.customProgramCacheKey = () => 'edrun-dialogue';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.eyes = { value: eyes };
    shader.uniforms.lips = { value: lips };
    shader.uniforms.expression = { value: expression };
    shader.vertexShader =
      'varying vec3 rest;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrest = position;');
    shader.fragmentShader =
      `
      varying vec3 rest;
      uniform vec3 eyes, lips, expression;
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      if (rest.y > lips.z - .03 && rest.z > .036 && abs(rest.x) < .06) {
        float eyeX = rest.x < 0. ? eyes.x : eyes.y;
        vec2 uv = (rest.xy - vec2(eyeX, eyes.z)) / vec2(.0084, .0026);
        float socket = 1. - smoothstep(.3, 1.7, length(uv * vec2(.63,.23)));
        outgoingLight += socket * (diffuseColor.rgb * .29 + vec3(.009,.006,.004));
        if (abs(uv.x) < 1. && abs(uv.y) < 1.3) {
          float lid = 1. - smoothstep(.63,1., uv.x*uv.x + uv.y*uv.y);
          uv.x -= expression.x;
          vec2 iris = uv * vec2(2.12, .77);
          float sclera = smoothstep(.75, 1.1, length(iris));
          float glint = 1. - smoothstep(.07,.39,length(iris - vec2(-.24,.24)));
          vec3 sheen = vec3(.087,.066,.048)*sclera + vec3(.22,.18,.14)*glint;
          outgoingLight = mix(outgoingLight, outgoingLight*.36 + sheen, .75*lid);
          float blink = smoothstep(1.-expression.y*2.3,1.25-expression.y*2.3,uv.y);
          outgoingLight = mix(outgoingLight,vec3(.21,.088,.049), blink*lid);
        }
        // Reveal a narrow mouth opening in step with the skinned jaw.
        vec2 lip = (rest.xy - lips.xz) / vec2(lips.y,.004);
        float gap = expression.z * max(0., 1. - lip.x*lip.x);
        float open = 1. - smoothstep(.0,.24,abs(lip.y + .15*gap) - .48*gap + .14);
        outgoingLight = mix(outgoingLight, vec3(.021,.005,.003), open * min(1.,gap*5.));
      }
      #include <opaque_fragment>
    `,
      );
  };
  return expression;
}
