// What the benchmark looks at. play: a recording from battles.ts. from: first tick, step: ticks between pictures. cam: eye x y z, then the point looked at.
export const SCENES = {
  empty:    { play: 'empty', from: 30, step: 1, cam: [3.6, 9.4, 14.2, 0, 0, 0] },
  castle:   { play: 'castle', from: 900, step: 2, cam: [14, 16, 20, 0, 2, -8] },
  men50:    { play: 'men50', from: 330, step: 2, cam: [6, 9, 17, 0, .5, 3] },
  men100:   { play: 'men100', from: 330, step: 2, cam: [8, 12, 21, 0, .5, 3] },
  men200:   { play: 'men200', from: 330, step: 2, cam: [10, 16, 27, 0, .5, 3] },
  towers:   { play: 'towers', from: 600, step: 2, cam: [15, 11, 20, 0, 2.5, 3] },
  giants:   { play: 'giants', from: 420, step: 2, cam: [6, 5, 14, 0, 1.6, 4] },
  beasts:   { play: 'beasts', from: 300, step: 2, cam: [7, 6, 19, 0, 1.4, 6] },
  collapse: { play: 'collapse', from: 180, step: 2, cam: [7, 6, 14, 0, 1.6, -1] },
  fire:     { play: 'fire', from: 700, step: 2, cam: [8, 8, 15, 0, 1, 0] },
  water:    { play: 'water', from: 480, step: 2, cam: [7, 7, 13, 0, 0, 1] },
  closeup:  { play: 'men100', from: 420, step: 1, near: 1.9 },
  giantface:{ play: 'giants', from: 420, step: 1, near: 3.4, who: 'siegeGiant' },
  long:     { play: 'long', from: 900, step: 2, cam: [16, 18, 26, 0, 0, 0] },
};
