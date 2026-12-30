import {eyeUniforms,eyeSurface} from './optic.js';
import * as T from 'three';

// The eye sockets are already shaded in the portrait textures. A second
// deep shadow in the chamber can erase them. Use the same measurements as
// the film, in bind space, so the highlights stay put through head turns.
export function fitFace(material, marks) {
  const eyes = new T.Vector3(marks.left, marks.right, marks.eyes);
  const lips = new T.Vector3(marks.mouthX, marks.halfMouth, marks.lip);
  const features = new T.Vector3(marks.rightEye ?? marks.eyes, marks.blindRight ? 0 : 1, marks.slope ?? 0);
  const expression = new T.Vector3();
  expression.articulation = new T.Vector4();
  expression.brow = { value: 0 };
  // inner brow (up is grief, down is anger), lower lid, mouth corners, eyes down
  expression.mood = new T.Vector4();
  material.customProgramCacheKey = () => 'edrun-dialogue';
  material.onBeforeCompile = (shader) => {
    const portrait=expression.portrait;
    if(portrait) Object.assign(shader.uniforms,portrait);
    shader.uniforms.features = { value: features };
    shader.uniforms.eyes = { value: eyes };
    shader.uniforms.lips = { value: lips };
    shader.uniforms.expression = { value: expression };
    shader.uniforms.articulation = { value: expression.articulation };
    shader.uniforms.brow = expression.brow;
    shader.uniforms.mood = { value: expression.mood };
    shader.vertexShader =
      `${portrait ? 'attribute vec3 faceNeutral;' : ''}
       varying vec3 rest;
       uniform vec3 features, eyes, lips;
       uniform vec4 articulation, mood;
       uniform float brow;
      ` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        rest = ${portrait?'faceNeutral':'position'};
        if (rest.z > .02 && rest.y > lips.z - .03) {
          // Bind-space deformations precede the existing jaw morph and skinning.
          vec2 mouth = vec2(rest.x - lips.x, rest.y - lips.z - features.z*(rest.x-lips.x)) / vec2(lips.y, .009);
          float falloff = (1. - smoothstep(.42, 1.8, length(mouth))) * smoothstep(.02,.038,rest.z);
          transformed.x += mouth.x * (.0026*articulation.y - .003*articulation.x) * falloff;
          transformed.z += .0027*articulation.x*falloff;
          float eye = rest.x < 0. ? eyes.x : eyes.y;
          float eyeY = rest.x < 0. ? eyes.z : features.x;
          vec2 ridge = (rest.xy - vec2(eye,eyeY+.008)) / vec2(.018,.009);
          // The brow tilts about its middle: the end by the nose leads.
          float inner = clamp((rest.x - eye) * (eye < 0. ? 1. : -1.) / .014, -1., 1.);
          transformed.y += .0022*(brow + mood.x*(.35 + inner))*(1.-smoothstep(.16,1.25,length(ridge*vec2(.8,.7))));
          float corner = smoothstep(.35,1.05,abs(mouth.x)) * (1.-smoothstep(1.3,2.6,abs(mouth.x))) * (1.-smoothstep(.6,2.6,abs(mouth.y)));
          transformed.y += .0034*mood.z*corner*smoothstep(.02,.038,rest.z);
        }
      `,
      );
    shader.fragmentShader =
      `
      ${portrait ? eyeUniforms : ''}
      varying vec3 rest;
      uniform vec3 features, eyes, lips, expression;
      uniform vec4 articulation, mood;
    ` +
      shader.fragmentShader
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        // Pick out gilt thread and steel highlights without polishing skin or wool.
        vec3 dye = diffuseColor.rgb;
        float silver = smoothstep(.08,.34,dye.b) * (1.-smoothstep(.03,.13,abs(dye.r-dye.b)));
        float gold = smoothstep(.20,.54,dye.r) * smoothstep(.06,.19,dye.g-dye.b);
        float trim = max(silver,gold) * (1. - smoothstep(.73,.84,rest.y) + smoothstep(.945,.97,rest.y));
        roughnessFactor = mix(mix(.83,.63,smoothstep(.82,.89,rest.y)),.37,trim);
      `,
        )
        .replace(
          '#include <metalnessmap_fragment>',
          `
        #include <metalnessmap_fragment>
        metalnessFactor = .49 * trim;
      `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
      if (rest.y > lips.z - .03 && rest.z > .036 && abs(rest.x) < .06) {
        ${portrait ? portraitEye : oldEye}
        // Reveal a narrow mouth opening in step with the skinned jaw.
        vec2 lip = vec2(rest.x - lips.x, rest.y - lips.z - features.z*(rest.x-lips.x)) / vec2(lips.y,.004);
        lip.x *= 1. + .38*articulation.x - .12*articulation.y;
        float gap = expression.z * max(0., 1. - lip.x*lip.x);
        float open = 1. - smoothstep(.0,.24,abs(lip.y + .15*gap) - .48*gap + .14);
        float teeth = smoothstep(.055,.18,gap) * smoothstep(.0,.16,lip.y+.1) * articulation.z;
        float tongue = (1.-smoothstep(-.30,-.06,lip.y))*articulation.w;
        vec3 inside = mix(vec3(.021,.005,.003),vec3(.22,.047,.037),tongue);
        inside = mix(inside, min(vec3(.38,.27,.16),outgoingLight*.65 + .09), teeth);
        outgoingLight = mix(outgoingLight, inside, open * min(1.,gap*5.));
      }
      #include <opaque_fragment>
    `,
        );
  };
  return expression;
}

const portraitEye = eyeSurface
  .replace('float sq=lidPose.z;', 'float sq=max(lidPose.z, mood.y);')
  .replace('float gy=trackEyes.y;', 'float gy=trackEyes.y - .7*mood.w;');

const oldEye = `        float eyeX = rest.x < 0. ? eyes.x : eyes.y;
        float eyeY = rest.x < 0. ? eyes.z : features.x;
        vec2 uv = (rest.xy - vec2(eyeX, eyeY)) / vec2(.0084, .0026);
        float socket = 1. - smoothstep(.3, 1.7, length(uv * vec2(.63,.23)));
        outgoingLight += socket * (diffuseColor.rgb * .29 + vec3(.009,.006,.004));
        if ((rest.x < 0. || features.y > .5) && abs(uv.x) < 1. && abs(uv.y) < 1.3) {
          float lid = 1. - smoothstep(.63,1., uv.x*uv.x + uv.y*uv.y);
          uv.x -= expression.x;
          uv.y += .7*mood.w;
          vec2 iris = uv * vec2(2.12, .77);
          float sclera = smoothstep(.75, 1.1, length(iris));
          float glint = 1. - smoothstep(.07,.39,length(iris - vec2(-.24,.24)));
          vec3 sheen = vec3(.087,.066,.048)*sclera + vec3(.54,.44,.32)*glint;
          outgoingLight = mix(outgoingLight, outgoingLight*.36 + sheen, .75*lid);
          float blink = smoothstep(1.-expression.y*2.3,1.25-expression.y*2.3,uv.y);
          blink = max(blink, 1. - smoothstep(-1.15 + mood.y, -.9 + mood.y, uv.y - .7*mood.w));
          outgoingLight = mix(outgoingLight,vec3(.21,.088,.049), blink*lid);
        }
`;
