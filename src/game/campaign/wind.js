// One travelling gust for the campaign cast, fields and road. x is distance
// along the wind from the performance. The still pose samples a fixed clock.
export function sample(x, t) {
  return (
    0.48 +
    0.39 * Math.sin(2.76 * t - 0.86 * x - 0.67) +
    0.09 * Math.cos(5.03 * t - 1.31 * x) +
    0.04 * Math.sin(8.63 * t - 3.56 * x)
  );
}

export const windGLSL = `float filmGust(float x,float t){
 return .48+.39*sin(2.76*t-.86*x-.67)+.09*cos(5.03*t-1.31*x)+.04*sin(8.63*t-3.56*x);
}
`;
