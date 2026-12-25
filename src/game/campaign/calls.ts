import type { Line } from './script.ts';
export const battleLines: Record<number, Line[]> = {
  '2': [
    ['Brannoc', 'Eyes on the trees.'],
    ['Teodor', 'Keep the torches lit!'],
    ['Hedda', 'Wolves! Children in the carts!'],
    ['Brannoc', 'Troll! Bring it down at the knees!'],
    ['Teodor', 'They are at the bell!'],
    ['Brannoc', 'Breach! Fill it!'],
    ['Brannoc', "It's going under! Build it again!"],
    ['Brannoc', 'That is one.'],
    ['Teodor', 'Move the carts. We go on.'],
    ['Brannoc', 'The bell is taken. Back to the last camp.'],
  ],
  '3': [
    ['Brannoc', 'Here they come. The quiet ones.'],
    ['Hedda', "Don't listen to it! Keep working!"],
    ['Teodor', 'Got them. Next house!'],
    ['Teodor', 'No... Keep moving.'],
    ['Brannoc', "His wall's going! Help them!"],
    ['Hedda', 'Wolves! On our side, this time!'],
    ['Varen', 'Behind you, brother.'],
    ['Teodor', 'They are at the bell!'],
    ['Brannoc', 'Breach! Fill it!'],
    ['Brannoc', 'That is one.'],
    ['Teodor', 'Light the fires. We go on.'],
    ['Brannoc', 'The bell is taken. Back to the last camp.'],
  ],
};
export const turningPoints: Record<number, Line[]> = {
  '7': [['Wenna', 'Lower the stairs! Let them up!']],
  '11': [['Brannoc', "Mardek's left his wall! They're coming through!"]],
  '12': [
    ['Hedda', 'Wargs! ... Wait. Why would they be here in Kingsbell?'],
    ['Kael', 'My father says your dead will not stop at rivers. For today we fight together.'],
    ['Brannoc', "Well. Now I've seen everything."],
  ],
};

/**
 * What somebody shouts the first time a new danger or a new friend is seen, by stop.
 * `sight` is the first of its kind in the yard, a siege engine, or the bell call that was answered.
 * `after` waits some seconds, until it is doing what the line is about.
 */
export type Sight = { sight: string; line: Line; after?: number };
export const sights: Record<number, Sight[]> = {
  4: [
    { sight: 'sapper-1', line: ['Brannoc', 'Sappers. They want the posts under your feet.'] },
    { sight: 'captain-1', line: ['Brannoc', "That one's in plate. Give him a bolt."], after: 1 },
  ],
  7: [{ sight: 'powderGoblin-1', line: ['Brannoc', 'Goblin with a keg! Drop it before it gets here!'] }],
  8: [{ sight: 'siegeGiant-1', line: ['Brannoc', "Giant. Don't leave him anything to throw."] }],
  9: [{ sight: 'golem-1', line: ['Ungar', 'You built with our dead. Now they walk.'] }],
  11: [
    { sight: 'zombear-1', line: ['Brannoc', 'That was a bear once.'] },
    { sight: 'necromancer-1', line: ['Hedda', "That's another bell. A cracked one. It's getting them up again!"] },
    { sight: 'necromancer-1', line: ['Brannoc', "One bell, one rope. Get the man who's pulling it."], after: 11 },
  ],
  13: [{ sight: 'wyvern-1', line: ['Teodor', 'Wyvern over the tower! Call them, now!'] }],
  16: [
    { sight: 'ladderman-1', line: ['Brannoc', "Ladders! Push them off before they're over!"] },
    { sight: 'ram-1', line: ['Brannoc', 'Ram at the gate! Rocks, now!'] },
    { sight: 'stealthGrappler-1', line: ['Hedda', "There's somebody on the wall! On a rope!"], after: 4 },
    { sight: 'tower-1', line: ['Brannoc', "That tower's as tall as our wall. Burn it!"] },
  ],
  17: [
    { sight: 'batSwarm-1', line: ['Hedda', 'Bats! Spread out, they go for a crowd!'] },
    { sight: 'harpy-1', line: ['Wenna', 'Harpies! Nobody stands alone!'] },
    { sight: 'wyvern-1', line: ['Brannoc', "There's the wyvern. Call the birds!"] },
    { sight: 'eagle', line: ['Mary', 'The eagles! Both of them!'] },
  ],
  18: [
    { sight: 'trebuchet-1', line: ['Brannoc', "Trebuchet. Heads down, and don't bunch up."] },
    { sight: 'mountedArcher-1', line: ['Maela', "Horse archers. Don't chase them."], after: 2 },
    { sight: 'dornak-1', line: ['Brannoc', 'Dornak! Bolts, and stay out of its way!'] },
    { sight: 'horn', line: ['Maela', "The King's Riders! Ride!"] },
  ],
};
