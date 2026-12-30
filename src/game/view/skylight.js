// Sky Lab's upper-hemisphere projection. The JPEG holds log2(1+4*radiance)/8,
// with no sRGB conversion. Its first scanline is the zenith.
export const clouds = /* glsl */ `
uniform sampler2D airDome;
uniform vec3 solarVector, skyBias, hazeTint;
uniform vec2 draft;
uniform float azimuth, skyClock, climb, powerScale, verticalOffset, skyMix;
vec3 radianceAt(vec3 x){return (exp2(x*8.)-1.)*.25;}
vec3 daySky(vec3 ray){
  vec3 d=normalize(ray);
  float horizon=smoothstep(-.11,.045,d.y);
  vec3 p=normalize(d+vec3(draft.x,0.,draft.y)*skyClock*(.034+.89*max(.0,d.y)));
  float lat=asin(clamp(p.y,-1.,1.));
  float v=clamp(verticalOffset+max(0.,lat)*climb/1.5707963,.005,.995);
  vec2 uv=vec2(atan(p.z,p.x)*.15915494309+azimuth,1.-v);
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  dx.x-=round(dx.x);dy.x-=round(dy.x);
  vec3 radiance=radianceAt(textureGrad(airDome,uv,dx,dy).rgb);
  radiance=min(vec3(14.),radiance*skyBias*powerScale);
  float scatter=max(0.,dot(d,solarVector));
  radiance+=vec3(1.,.715,.41)*(.094*pow(scatter,9.)+.26*pow(scatter,120.));
  return mix(hazeTint,radiance,horizon*(.71+.29*smoothstep(.0,.14,d.y)));
}
`;

/** How much light the cloud deck lets down to a point. */
export const cloudCover =
  clouds +
  /* glsl */ `
uniform float patchScale, coverMid, cloudLod;
float cover(vec3 world){
  vec2 pt=(world.xz-solarVector.xz*world.y/max(.15,solarVector.y))*patchScale;
  vec3 dir=normalize(vec3(pt.x+.62,1.,pt.y-.35));
  dir=normalize(dir+vec3(draft.x,0.,draft.y)*skyClock*1.38);
  vec2 uv=vec2(atan(dir.z,dir.x)*.15915494309+azimuth,.96-asin(clamp(dir.y,-1.,1.))*.613);
  vec3 q=radianceAt(textureLod(airDome,uv,cloudLod).rgb);
  float bright=dot(q,vec3(.275,.615,.11));
  return smoothstep(-.32,.41,(q.r-q.b)*.93+.48*(bright-coverMid));
}
`;

// Compute only the low-frequency lighting at reduced resolution. Keep water,
// actors, typography and the film's focus/colour treatment at native resolution.
export const lighting =
  cloudCover +
  /* glsl */ `
varying vec2 st;
uniform sampler2D distTex;
uniform highp sampler2DShadow lightDepth;
uniform mat4 fromEye, lightMatrix;
uniform vec3 eye;
uniform float shadowDensity, shaftAmount, altitude;
uniform int steps;
float dither(vec2 uv){
  return fract(52.9829189*fract(dot(uv,vec2(.06711056,.00583715))));
}
void main(){
  float depth=texture2D(distTex,st).r;
  vec4 wp=fromEye*vec4(st*2.-1.,2.*depth-1.,1.);
  vec3 p=wp.xyz/wp.w;
  float span=length(p-eye);
  vec3 dir=normalize(p-eye);
  float mask=0., weight=0.;
  if(shadowDensity>.001 && depth<.999999){
    weight=1.-smoothstep(72.,145.,span);
    mask=cover(p)*shadowDensity*weight;
  }
  float light=0.,extinct=0.;
  if(shaftAmount>.0){
    float reach=min(span,altitude);
    vec3 beam=(lightMatrix*vec4(eye,1.)).xyz;
    vec3 delta=(lightMatrix*vec4(dir*reach,0.)).xyz;
    float j=dither(gl_FragCoord.xy);
    // The nearest tree or wall stops the march. Sample the sun's PCF depth
    // map at each point and modulate the incident light by the cloud deck.
    float sunlit=1.-.54*cover(eye+dir*reach*.43);
    for(int it=0;it<steps;it++){
      float t=(float(it)+j)/float(steps);
      vec3 a=beam+t*delta;
      vec3 w=eye+dir*(reach*t);
      float f=texture(lightDepth,a+vec3(0.,0.,.00028));
      vec3 bound=abs(a-.5);
      f=mix(f,1.,smoothstep(.47,.5,max(bound.x,max(bound.y,bound.z))));
      float density=exp(-max(w.y-1.7,0.)*.119-reach*t*.041);
      light+=density*f;
      extinct+=density;
    }
    float phase=.22+1.5*pow(max(0.,dot(dir,solarVector)),6.);
    float amp=reach/float(steps)*shaftAmount;
    light*=amp*phase*sunlit;
    extinct*=amp;
  }
  gl_FragColor=vec4(mask,light,extinct,weight);
}
`;
export const composite = /* glsl */ `
uniform sampler2D airLight;
uniform vec3 solarTint;
uniform bool hasAir;
vec3 illuminate(vec3 c, vec2 uv) {
  if(!hasAir)return c;
  vec4 m=texture2D(airLight,uv);
  c*=vec3(1.)+vec3(.055,.045,.028)*m.a-vec3(.665,.575,.448)*m.r;
  return c*exp(-m.b*.12)+solarTint*m.g+vec3(.21,.305,.48)*m.b*.055;
}`;
