import { routes } from '../../sim/campaign.ts';
import { battleLines } from './calls.ts';
import { after, before } from './script.ts';

// Page indices remain the original save coordinates. Within a page each cut
// has one speaker (or one silent action), with an independent camera clock.
export type Cue = {
  id: string;
  page: number;
  line: number;
  shot: string;
  location: string;
  speaker: string;
  words: string;
  saying: boolean;
  voice: string;
};
export function voiceFile(speaker: string, words: string) {
  if (!speaker || words === '...') return '';
  // If the script changes, never play a previous take under the new line.
  let key = 0;
  for (const letter of words) key = (Math.imul(key, 31) + letter.charCodeAt(0)) >>> 0;
  return speaker.toLowerCase() + '-' + key.toString(36);
}
export const yardLines = [
  ['Brannoc', 'Close those gaps beside the gate. Two posts on each side.'],
  ['Hedda', 'The carts are loaded. Give us time to cross.'],
  ['Brannoc', 'Watch the torch bearers. Keep them clear of the wagons.'],
  ['Brannoc', 'Spread out. One stone can bring down half a wall.'],
  ['Teodor', 'Keep both paths clear. The brothers are still coming.'],
  ...[1,0,0,0].map(i=>battleLines[2][i]),...[0,0,0,6].map(i=>battleLines[3][i]),
  ['Brannoc', "Raise the bridge when they're on it, not before."],
  ['Wenna', 'Stand in pairs. They take whoever stands alone.'],
  ['Maela', 'Pikes in front, bows behind. And hold your line.'],
];
/** The line that greets the builder in a yard. */
export const yardLine = (id: string) => yardLines[routes.indexOf(id)];
export function sequence(stop: number, ending: boolean): Cue[] {
  return (ending ? after : before)[stop].flatMap((part, page) =>
    part.lines.map(([name, words], line) => {
      const saying = part.location === 'Aldwyn’s words';
      const speaker = saying ? 'Aldwyn' : name;
      return {
        id: stop + (ending ? 'e' : 'b') + page + '-' + line,
        page,
        line,
        shot: part.shot,
        location: part.location,
        speaker,
        words,
        saying,
        voice: voiceFile(speaker, words),
      };
    }),
  );
}
export function holdTime(cue: Cue) {
  switch (cue.id) {
    case '1b0-0':
      return 9.4;
    case '1b1-1':
      return 2.35;
    case '1b2-0':
      return 3.45;
    case '1b4-2':
      return 3.5;
    case '3e2-2':
      return 3.55;
  }
  return Math.max(2.5, 1.25 + cue.words.split(/\s+/).length * 0.37);
}

// The render is silent. Keep its cuts on whole frames even when the voice
// track is muted or missing, and retain the live scene for script revisions.
function shot(take: string, first: number, end: number, still: number) {
  return { take, start: first / 24, duration: (end - first) / 24, still: still / 24 };
}
const feast: Record<string, ReturnType<typeof shot>> = {
  '1b0-1': shot('aldwyn-1mekys9', 0, 156, 106),
  '1b0-2': shot('aldwyn-1mc4d81', 156, 334, 264),
  '1b1-0': shot('teodor-1291wrn', 334, 459, 382),
  '1b1-1': shot('Laughter. Varen sets down his cup.', 459, 516, 510),
  '1b1-2': shot('aldwyn-im13d1', 516, 568, 541),
};

export function feastShot(cue?: Cue) {
  const cut = cue && feast[cue.id];
  return cut && cut.take === (cue.voice || cue.words) ? cut : undefined;
}

// Only the first Wolf Road conversation uses the private rock scans.
// Match both spoken and silent cues so a script revision falls back to live 3D.
const wolfRoad: Record<string, ReturnType<typeof shot>> = {
  '6b1-0': shot('Fog between black pines. A carved stone by the road, covered in clan marks.', 0, 155, 77),
  '6b1-1': shot('mary-i61843', 155, 222, 188),
  '6b1-2': shot('brannoc-b66g6u', 222, 412, 317),
  '6b1-3': shot('mary-127hzje', 412, 464, 438),
  '6b1-4': shot('teodor-1tdbp3d', 464, 646, 555),
  '6b1-5': shot('Sound of howling', 646, 706, 676),
  '6b1-6': shot('tam-6ak563', 706, 804, 755),
  '6b1-7': shot('A horn, far off in the fog. Then another, closer.', 804, 923, 863),
  '6b1-8': shot('The column drags the carved stones off the roadside and stacks them into the wall.', 923, 1087, 1005),
  '6b1-9': shot('fenn-uo2xp2', 1087, 1241, 1164),
  '6b1-10': shot('brannoc-wgrbji', 1241, 1368, 1304),
  '6b1-11': shot('fenn-vt3gzv', 1368, 1428, 1398),
};

export function filmShot(cue?: Cue) {
  const cut = cue && wolfRoad[cue.id];
  return cut && cut.take === (cue.voice || cue.words) ? cut : feastShot(cue);
}

// Mount the decoder one cue early on continuous playback. A saved mid-scene
// entry can also start the film directly, without downloading the other film.
export function filmSource(cue?: Cue) {
  if (!cue) return;
  if (cue.id === '1b0-0' || feastShot(cue)) return '/campaign/kingsbell-feast.mp4';
  if (cue.id === '6b0-0' || filmShot(cue)) return '/campaign/wolf-road.mp4';
}
