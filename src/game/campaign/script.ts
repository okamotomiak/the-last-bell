// Dialogue from docs/campaign-act1-script.md, grouped into short exchanges.
// The abbey has a premise in the world outline, but no lines in the script.
type Line = [speaker: string, words: string];
export type Page = { location: string; shot: string; lines: Line[] };
function scene(location: string, shot: string, ...lines: Line[]): Page {
  return { location, shot, lines };
}
const saying = (shot: string, text: string) => scene('Aldwyn’s words', shot, ['', text]);
export const before: Record<number, Page[]> = {
  1: [
    scene(
      'The feast at Kingsbell',
      'feast',
      ['', 'The night before Teodor’s coronation.'],
      ['Aldwyn', 'Tomorrow the Old Bell rings for Teodor. Both my sons will hold its ropes.'],
      ['Aldwyn', 'One to be crowned, one to stand beside him. That is how Edrun has always been kept.'],
    ),
    scene(
      'The feast at Kingsbell',
      'brothers',
      ['Teodor', 'Father chose the son who listens. Varen only listens to his sword.'],
      ['', 'Laughter. Varen sets down his cup.'],
      ['Aldwyn', 'Teodor...'],
    ),
    scene(
      'The king’s chamber',
      'wine',
      ['', 'Later, Varen pours his father a cup of wine.'],
      ['Aldwyn', 'You were my first. Do you know what that means?'],
      ['Varen', 'That I came first. And it was not enough.'],
      ['Aldwyn', 'No. It means I have loved you the longest.'],
    ),
    scene(
      'The king’s chamber',
      'wine',
      ['Varen', 'Then why, Father? Why did you choose Teodor?'],
      ['Aldwyn', 'Varen. Who inherits the throne is not about who I love more.'],
      ['Aldwyn', "It's about what kind of ruler the kingdom needs."],
    ),
    scene(
      'The king’s chamber',
      'wine',
      ['Varen', "Father, I have been by your side all my life. I just don't understand."],
      ['Aldwyn', "Don't worry, my son. There is a place for you in this kingdom too."],
      ['', 'Varen leaves. His hands are shaking.'],
    ),
    scene(
      'The next morning',
      'city',
      ['Guard', 'The king is dead!'],
      ['Ilse', "Your father is gone. Varen's men are coming. Quick, take the bell."],
    ),
    scene(
      'Teodor’s room',
      'bell',
      ['Teodor', 'I will not run from my brother.'],
      ['Ilse', "The king's guards have already pledged loyalty to him. You must go. Take whoever will follow you."],
    ),
    saying('gate', "Plant both feet on Heaven's side. A man with one foot on each side falls."),
    scene(
      'The Postern Gate',
      'gate',
      ['Brannoc', 'Carts through the postern, the bell first. They will come up the wall road.'],
      ['Brannoc', 'We hold this gate until the last cart is out.'],
      ['Teodor', 'How can we fight our own men, Brannoc?'],
      ['Brannoc', 'Tonight they are his. Pick up a sword or push a cart, Highness. But pick something.'],
    ),
  ],
  2: [
    saying('valley', 'The one who serves the most becomes the one all others follow.'),
    scene(
      'Millford Bridge',
      'mill',
      ['Hedda', 'Is it true? You have the bell? Then we are coming with you.'],
      ['Teodor', 'I cannot promise you anything.'],
      ['Hedda', 'Nobody asked you to.'],
    ),
    scene('Millford Bridge', 'mill', ['Brannoc', 'Archers up on the mill towers. Whoever holds the bridge holds the morning.']),
  ],
  3: [
    saying('fields', 'Those who strike first always lose. Those who endure will rise.'),
    scene(
      'The Burning Fields',
      'fields',
      ['Brannoc', 'Mardek has fired the fields to smoke us out of cover. Keep our own oil away from the carts.'],
      ['Tam', 'That was my barley. How will we get through the winter? Your war, Your Highness. It’s taken everything!'],
    ),
    scene(
      'The Burning Fields',
      'cart',
      ['Teodor', "This is Varen's war, not mine."],
      ['Tam', "Well, it's our children that are dying in it."],
    ),
  ],
  4: [
    saying('ford', 'Before you weep or ring, ask: for Heaven, for the land, or for yourself?'),
    scene(
      'Greywater Ford',
      'ford',
      ['Brannoc', "They have brought a catapult. We have to cross the river. They won't be able to follow."],
      ['Teodor', 'How do you know?'],
      ['Brannoc', 'I designed those machines. For your brother.'],
    ),
  ],
  5: [
    scene(
      'Hearth Abbey',
      'abbey',
      ['', 'Both princes learned their letters here. Now Mardek’s soldiers are coming up the two paths to the abbey.'],
      ['', 'There is room in the column for three more carts. Keep the road open until the brothers reach it.'],
    ),
  ],
};
export const after: Record<number, Page[]> = {
  1: [
    scene(
      'Behind the city walls',
      'city',
      ['Teodor', 'I should have gone to him.'],
      ['Brannoc', 'And said what?'],
      ['Teodor', '...'],
    ),
  ],
  2: [
    scene(
      'Millford Bridge',
      'valley',
      ['Teodor', 'Two hundred people now.'],
      ['Brannoc', 'Two hundred mouths.'],
      ['Teodor', 'Two hundred people, Brannoc.'],
    ),
  ],
  3: [
    scene(
      'The road north',
      'cart',
      ['', 'Teodor leads his own horse to Tam’s cart.'],
      ['Teodor', 'For your children. They look tired.'],
      ['Tam', '...But this is your horse, Your Highness...'],
      ['Teodor', 'I will walk.'],
    ),
    scene(
      'Varen, alone',
      'throne',
      [
        'Mardek',
        'The fields are burning, Majesty. That brother of yours has nowhere to hide. The bell will be yours within a fortnight.',
      ],
      ['Varen', 'Mardek! What are you doing? I never said to burn down the fields.'],
    ),
    scene(
      'Varen, alone',
      'throne',
      ['Mardek', 'That bell belongs to us... to you, Majesty. You want the bell? I will get you the bell.'],
      ['Mardek', 'And the people are saying the old king died of a fever. Best it stays that way, Majesty.'],
      ['Varen', 'Yes, it was a fever.'],
      ['Varen', 'My father died from a fever...'],
    ),
  ],
  4: [
    scene(
      'The far bank',
      'ford',
      ['Teodor', 'You saw it today. God is with us. God chose our side!'],
      ['Brannoc', "Your brother's men pray too, Highness."],
    ),
    scene(
      'The far bank',
      'north',
      [
        'Brannoc',
        'You know your father never called you the good one. But he said you kept getting back up, and that he was proud of you...',
      ],
      ['', 'Across the Greywater, the Thornwild waits. It does not care whose son you are.'],
    ),
  ],
  5: [
    scene(
      'The brothers join the column',
      'abbey',
      ['', 'The last cart rolls out of Hearth Abbey. The brothers bring the abbey stores with them.'],
      ['', 'One hero point earned. It pays for an extra archer’s worth of supplies at the fields and the ford.'],
    ),
  ],
};
