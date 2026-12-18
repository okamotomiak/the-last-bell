import * as T from 'three';

// A single colour/depth pass for close dialogue. Distances are camera-space
// metres, so a cut between the hall and the miniature world keeps eyes sharp.
export function lens(renderer, low) {
  if (low || !renderer.extensions.has('EXT_color_buffer_float')) return null;
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1),
    samples: Math.min(2, renderer.capabilities.maxSamples),
  });
  const u = {
    image: { value: target.texture },
    depth: { value: target.depthTexture },
    focal: { value: new T.Vector3() },
    pixel: { value: new T.Vector2() },
    dusk: { value: 0 },
  };
  const screen = new T.Scene(),
    ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2);
  const quad = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: u,
      vertexShader: `varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader: `
    varying vec2 v;
    uniform sampler2D image,depth;
    uniform vec3 focal;
    uniform vec2 pixel;
    uniform float dusk;
    void main(){
      float z=texture2D(depth,v).x;
      float d=focal.x*focal.y/(focal.y-z*(focal.y-focal.x));
      float blur=smoothstep(.075,.68,abs(1.-focal.z/d));
      vec3 c=texture2D(image,v).rgb;
      if(blur>.015){
        vec2 unit=vec2(1.,0.);
        for(int i=0;i<14;i++){
          unit=mat2(-.73737,-.67549,.67549,-.73737)*unit;
          vec2 delta=unit*sqrt(float(i)+.5)*pixel*blur;
          c+=texture2D(image,v+delta).rgb;
        }
        c/=15.;
      }
      // Warm lamplight and blue stone stay distinct even in the shadows.
      c=mix(c,c*vec3(.28,.385,.66)+vec3(.001,.002,.006),dusk);
      if(z>.99985)c*=mix(vec3(1.),vec3(.025,.055,.16),min(1.,dusk*1.47));
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
    }),
  );
  quad.frustumCulled = false;
  screen.add(quad);
  return {
    shoot(scene, camera, focus, dusk) {
      const { width, height } = renderer.domElement;
      target.setSize(width, height);
      u.pixel.value.set(1.4 / width, 1.4 / height).multiplyScalar(height / 830);
      u.focal.value.set(camera.near, camera.far, focus);
      u.dusk.value = dusk;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(screen, ortho);
    },
    dispose() {
      target.dispose();
      quad.geometry.dispose();
      quad.material.dispose();
    },
  };
}
