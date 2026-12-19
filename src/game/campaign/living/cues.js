// Cue IDs are authored cuts. Keep the ash lane silent and the sheltered,
// snowy and firelit scenes on their own atmosphere and sound beds.
const wildlife = {
  '1b0-0': ['toll'],
  '1b0-1': ['candle'],
  '1b2-0': ['candle'],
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
  '11e0-12': 'track',
  '13b1-0': 'keep',
  '13b1-1': 'varen',
  '13b1-2': 'brothers',
  '13e0-7': 'toll',
};
export function layers(id) {
  const weather =
    rain[id] ??
    (id.startsWith('8b1-')
      ? 'moor'
      : id.startsWith('10b1-')
        ? 'ash'
        : id.startsWith('12b1-')
          ? 'gates'
          : /^13(b1|e0)-/.test(id)
            ? 'tower'
            : null);
  return { animals: wildlife[id] ?? [], weather };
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
  if (call && call !== 'candle') events.push([call, 0, 0.84]);
  if (weather && weather !== 'track')
    events.push(['rain', 0, weather === 'ash' || weather === 'tam' || weather === 'house' ? 0.07 : 0.145]);
  const strike = lightning[weather];
  if (strike) events.push(['thunder', strike[0] + strike[3] / 343, strike[1]]);
  return events;
}
