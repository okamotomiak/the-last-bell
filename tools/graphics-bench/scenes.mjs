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
  frost:    { play: 'frost', from: 600, step: 2, cam: [15, 14, 22, 0, 3, -8] },
  narrows:  { play: 'narrows', from: 900, step: 2, cam: [13, 12, 21, 0, 2, -5] },
  keep:     { play: 'keep', from: 600, step: 2, cam: [12, 10, 18, 0, 1.5, -2] },
  eyrie:    { play: 'eyrie', from: 600, step: 2, cam: [12, 10, 18, 0, 1.5, -2] },
  harl:     { play: 'harl', from: 600, step: 2, cam: [12, 10, 18, 0, 1, 0] },
  // the yard before the battle, with four stones and an archer in hand
  build:    { play: 'castle', from: 0, step: 1, build: true, cam: [14, 16, 20, 0, 2, -8] },
  long:     { play: 'long', from: 900, step: 2, cam: [16, 18, 26, 0, 0, 0] },
  // water, weather and fire, see the end of MAKE in battles.ts
  river:    { play: 'river', from: 720, step: 2, cam: [9, 6, 20, 0, 0, 8] },
  mill:     { play: 'mill', from: 480, step: 2, cam: [9, 7, 13, 0, 0, 0] },
  sea:      { play: 'sea', from: 600, step: 2, cam: [22, 9, 20, 4, 0, -2] },
  dawn:     { play: 'dawn', from: 330, step: 2, cam: [6, 5, 17, 0, .8, 0] },
  dusk:     { play: 'dusk', from: 330, step: 2, cam: [6, 5, 17, 0, .8, 0] },
  rain:     { play: 'rain', from: 330, step: 2, cam: [6, 5, 17, 0, .8, 0] },
  snow:     { play: 'snow', from: 330, step: 2, cam: [6, 5, 17, 0, .8, 0] },
  night:    { play: 'night', from: 330, step: 2, cam: [6, 5, 17, 0, .8, 0] },
  golem:    { play: 'golem', from: 640, step: 2, cam: [-3, 3.4, 4, -7.6, 2, 13] },
  blaze:    { play: 'blaze', from: 700, step: 2, cam: [8, 8, 15, 0, 1, 0] },
};
/** Run in the page for a scene marked build: back to the workshop, holding a few pieces over the yard. */
export const BUILD = () => { const { useGame, live } = window.lb; useGame.setState({ phase: 'build', rec: null, playing: false }); live.ghosts = [-1.5, -.5, .5, 1.5].map((x, i) => ({ piece: { id: `held-${i}`, kind: 'stone', x: x * 1.2, y: .4, z: -1, yaw: 0 }, error: i === 3 ? 'in the way' : null })); };
