// Cue IDs are authored cuts. Keep the ash lane silent and the sheltered,
// snowy and firelit scenes on their own atmosphere and sound beds.
const wildlife = {
  '1b0-0': ['toll'],
  '1b0-1': ['candle'],
  '1b0-2': ['candle'],
  '2b0-0': ['bridge', 'millFish'],
  '5b0-0': ['pageBlue'],
  '5b0-1': ['abbeyBee'],
  '5e0-0': ['woodland'],
  '6e0-0': ['winter', 'snowHare'],
  '14b0-0': ['shelter'],
  '14e0-0': ['shelter'],
  '3e0-0': ['cart'],
  '4b0-0': ['water'],
  '4e1-1': ['lights'],
  '7b1-0': ['stair'],
  '9e0-10': ['shade', 'flock'],
  '13e2-0': ['honey', 'wings'],
};
const rain = {
  '8b1-0': 'bog',
  '8b1-1': 'brannoc',
  '8b1-2': 'hedda',
  '10b1-0': 'house',
  '10b1-1': 'tam',
  '13b1-0': 'keep',
  '13b1-1': 'varen',
  '13b1-2': 'brothers',
  '13e0-7': 'toll',
};
// Water stays in the same depressions after the rain stops. No new
// thunder, roof runoff or wind poses during these quieter conversations.
export const retained = { track: 0.93, camp: 0.78, lane: 0.68, apron: 0.62 };
const byPage = {
  '8b1': 'moor',
  '8e0': 'nightMoor',
  '10b1': 'ash',
  '10e0': 'lane',
  '11b1': 'camp',
  '11e0': 'track',
  '12b1': 'gates',
  '12e0': 'apron',
  '13b1': 'tower',
  '13e0': 'tower',
};
export function layers(id) {
  const [page, line] = id.split('-');
  const weather = rain[id] ?? byPage[page] ?? null;
  const lamp = (page === '11e1' && Number(line) >= 2) || page === '12e0' || (page === '7e1' && Number(line) >= 6);
  const candles = page === '1b2' || page === '1b3';
  return { animals: wildlife[id] ?? (lamp ? ['lantern'] : candles ? ['candle'] : []), weather };
}
export const lightning = {
  bog: [1.32, 0.39, 0.92, 453],
  brannoc: [3.63, 0.22, 0.15, 681],
  house: [1.3, 0.11, 0.74, 1120],
  keep: [1.62, 0.79, 0.628, 356],
  varen: [1.93, 0.76, 0.28, 747],
  toll: [0.52, 0.44, 0.64, 490],
};
export function sounds(id) {
  const { animals, weather } = layers(id),
    events = [];
  const call = animals[0];
  if (call === 'bridge') events.push(['water', 0, 0.57]);
  else if (call === 'abbeyBee') events.push(['honey', 0, 0.46]);
  else if (call === 'winter') events.push(['shade', 0, 0.26]);
  else if (['cart', 'water', 'lights', 'stair', 'shade', 'toll', 'honey'].includes(call))
    events.push([call, 0, 0.84]);
  if (weather && !retained[weather])
    events.push(['rain', 0, weather === 'ash' || weather === 'tam' || weather === 'house' ? 0.07 : 0.145]);
  const strike = lightning[weather];
  if (strike) events.push(['thunder', strike[0] + strike[3] / 343, strike[1]]);
  return events;
}
