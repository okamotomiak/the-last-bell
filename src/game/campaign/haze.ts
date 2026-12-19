// Use one falloff for rock and water so tributaries recede into the
// mountain air instead of drawing a dark stripe out to the map edge.
export function aerialPerspective(position: string) {
  return `
    vec2 extent = abs(${position}.xz);
    float edgeDistance = max(extent.x, extent.y);
    float haze = smoothstep(45.,94.,max(extent.x,extent.y+8.));
    vec3 air = mix(vec3(.49,.58,.65),vec3(.91,.778,.556),smoothstep(84.,104.,edgeDistance));
    outgoingLight = mix(outgoingLight,air,haze*atlasView);
  `;
}
