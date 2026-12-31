import { label } from '../sim/model.ts';
import { indexOf, type Recording } from './recording.ts';
import { actorName, villagerSeed } from './view/cast.ts';

// These are the ID prefixes, not the engine or equipment types. In particular
// ladder-1 is a piece of wood. The fellow carrying it is ladderman-1.
const roles = ['guard', 'archer', 'mason', 'crossbow', 'knight', 'villager', 'footman',
  'axeman', 'shield', 'ladderman', 'bowman', 'orcbow', 'captain', 'crew', 'torch', 'pikeman', 'griffinKnight', 'vanguard', 'demolitionist', 'sapper', 'stealthGrappler', 'mountedArcher', 'reliefCavalry', 'longbow', 'blackKnight', 'mountainMage'];
const OLD = 15;
const first = [
  'Johnny', 'Alf', 'Wilf', 'Ned', 'Toby', 'Hugh', 'Giles', 'Pip',
  'Robin', 'Wally', 'Bert', 'Martin', 'Edwin', 'Ralph', 'Oswin', 'Tuck',
  'Kit', 'Bran', 'Hob', 'Gus', 'Will', 'Percy', 'Wat', 'Otto',
  'Digby', 'Jasper', 'Cecil', 'Edgar', 'Hubert', 'Silas', 'Barnaby', 'Finn',
];
const women = [
  'Dolly', 'Maud', 'Penny', 'Mabel', 'Agnes', 'Winny', 'Nell', 'Tilly',
  'Bess', 'Ivy', 'Meg', 'Alice', 'Joan', 'Hettie', 'Gwen', 'Poppy',
  'Dot', 'Bridget', 'Sybil', 'Ada', 'Hilda', 'Edith', 'Molly', 'May',
  'Rose', 'Bea', 'Elsie', 'Daisy', 'Matilda', 'Flora', 'Jane', 'Maggie',
];
const family = [
  'Lumberbutt', 'Puddles', 'Halfpint', 'Fumblewick', 'Turnip', 'Stoutboots', 'Gooseberry', 'Crumpet',
  'Bellbottom', 'Bumbles', 'Tanglefoot', 'Biscuit', 'Thistle', 'Muttonchop', 'Stickleback', 'Pickles',
  'Oatcake', 'Butterworth', 'Wrongway', 'Fiddlehead', 'Underhill', 'Copperpot', 'Woolly', 'Porkpie',
  'Wobblechin', 'Goodenough', 'Badger', 'Tuppence', 'Cheddar', 'Hogwash', 'Bramble', 'Bumblebee',
  'McAle', 'Sparrow', 'Stubble', 'Tinwhistle', 'Pumpernickel', 'Cobweb', 'Soggyboots', 'Teakettle',
  'Porridge', 'Longjohns', 'Thimble', 'Woodlouse', 'Haystack', 'Mumbleton', 'Barley', 'Mudpuddle',
  'Nettle', 'Flapjack', 'Duckworth', 'Bucklebelt', 'Snodgrass', 'Quibble', 'Merryweather', 'Ironpants',
  'Bottleneck', 'Widdershins', 'Toadflax', 'Loaf', 'Sourdough', 'Hiccups', 'Buttercup', 'Waffle',
];

export type Identity = { id: string; nameId?: string; career?: {title?: string} };
/** Stateless so a replay, an undo or a saved game always gives back the same
 * name. Two reversible shuffles keep fellow soldiers from sharing full names. */
export function humanName({ id, nameId, career }: Identity) {
  const key = typeof nameId === 'string' && /^(villager|guard|archer|longbow|mason|crossbow|knight|pikeman|griffinKnight|vanguard|demolitionist|mountainMage|captain)-\d+$/.test(nameId) ? nameId : id;
  const m = /^([a-zA-Z]+)-(\d+)$/.exec(key);
  if (!m) return null;
  const role = roles.indexOf(m[1]);
  if (role < 0) return null;
  const n = (Number(m[2]) - 1) * OLD + role + (role < OLD ? 0 : 1000); // later roles start further down the list, so nobody who had a name lost it
  if (n < 0 || !Number.isSafeInteger(n)) return null;
  const names = m[1] === 'villager' && actorName('villager', villagerSeed(key)) === 'goodwife' ? women : first;
  const row = Math.floor(n / first.length), i = (n * 7 + row * 3) % first.length;
  return names[i] + ' ' + (career?.title ?? family[(row + i * 13) % family.length]);
}

export function rosterLabel(person: Identity) {
  const name = humanName(person);
  return name ? name + ' · ' + label(person.id) : label(person.id);
}

const titles = new Map(roles.map(k => [label(k + '-1').slice(0, -3), k]));
const inProse = new RegExp('\\b(' + [...titles.keys()].join('|') + ') (\\d+)\\b', 'g');
/** Translate only actual people in the recording. Leave the underlying event
 * text alone for playback, targeting, speech and older saved runs. */
export function namesIn(text: string, r: Recording, keepRole = false) {
  return text.replace(inProse, (original, role: string, n: string) => {
    const slot = indexOf(r).slot.get(titles.get(role) + '-' + Number(n));
    const b = slot === undefined ? null : r.bodies[slot];
    const name = b?.kind === 'unit' ? humanName(b) : null;
    if (!name) return original;
    return keepRole ? name.split(' ')[0] + ' the ' + role.toLowerCase() : name;
  });
}
