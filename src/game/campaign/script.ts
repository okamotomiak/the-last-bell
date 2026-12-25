// Dialogue from docs/campaign-act1-script.md, grouped into short exchanges.
// The abbey has a premise in the world outline, but no lines in the script.
export type Line = [speaker: string, words: string];
export type Page = { location: string; shot: string; lines: Line[] };
function scene(location: string, shot: string, ...lines: Line[]): Page {
  return { location, shot, lines };
}
const saying = (shot: string, text: string) => scene('Aldwyn’s words', shot, ['', text]);
export const before: Record<number, Page[]> = {
  6: [
    { location: 'Aldwyn’s words', shot: 'wolf', lines: [['', 'Love sees what the eye cannot.']] },
    {
      location: 'The Wolf Road',
      shot: 'wolf',
      lines: [
        ['', 'Fog between black pines. A carved stone by the road, covered in clan marks.'],
        ['Mary', 'What are all those marks?'],
        ['Brannoc', 'The clans of Thornwild. They are vile creatures, orcs, trolls, cannibals.'],
        ['Mary', 'Mommy!'],
        ['Teodor', "Don't worry child. Tonight we build walls. Every man, woman and child inside them."],
        ['', 'Sound of howling'],
        ['Tam', "They're getting close. Mary stay close!"],
        ['', 'A horn, far off in the fog. Then another, closer.'],
        ['', 'The column drags the carved stones off the roadside and stacks them into the wall.'],
        ['Fenn', "Don't you fret, little one. Wolves don't like little girls. Not enough meat."],
        ['Brannoc', 'Fenn. Firewood for the torches. Stay inside the light.'],
        ['Fenn', 'Aye, captain.'],
      ],
    },
  ],
  7: [
    {
      location: 'Aldwyn’s words',
      shot: 'stair',
      lines: [['', 'Live for yourself and every door will close. Live for others and every door will open.']],
    },
    {
      location: 'Stair Village',
      shot: 'stair',
      lines: [
        ['', 'Houses clinging to a cliff. The last stair is pulled up as the column arrives.'],
        ['', 'On the ridge above, poles hung with bones and painted skulls.'],
        ['Wenna', 'We have heard about you. A prince with a bell and an army behind him. This is no place for you.'],
        ['Teodor', "We have women and children with us. We only need water and a night's rest."],
        ['Wenna', 'Give the wolf the doorstep and it takes the hearth.'],
        ['Brannoc', 'We can set up an ambush, Highness. They have no soldiers.'],
        ['Teodor', 'How can I rule a kingdom with innocent blood on my hands?'],
        ['Brannoc', 'A king must make hard choices...'],
        ['', 'Clan horns on the ridge. The village rings its own small bell.'],
        [
          'Teodor',
          'They are attacking the village. Form up under the cliff. We hold the line. Go to your village, tell them to hide.',
        ],
        ['Wenna', 'We can defend ourselves!'],
        ['Teodor', 'Go!'],
      ],
    },
  ],
  14: [
    {
      location: "Shepherd's Hold",
      shot: 'hut',
      lines: [
        ['', 'A stone hut half buried in snow. A clan woman in the doorway with a spear, three children behind her.'],
        ['Hedda', "Put the spear down, love. We've brought a shovel."],
      ],
    },
  ],
  8: [
    { location: 'Aldwyn’s words', shot: 'moor', lines: [['', 'Give, forget what you gave, and give again.']] },
    {
      location: 'Sodden Moor',
      shot: 'moor',
      lines: [
        ['', 'Rain. Mud to the ankles. A wall slides into the bog as they watch.'],
        ['Brannoc', "Oil won't light. Pitch won't light. Build it, it sinks."],
        ['Hedda', 'Then we build it again.'],
      ],
    },
  ],
  9: [
    {
      location: 'Aldwyn’s words',
      shot: 'bridge',
      lines: [['', 'Judge your enemy and he fights on. Love him and he sees himself.']],
    },
    {
      location: 'The Troll Bridge',
      shot: 'bridge',
      lines: [
        ['', 'A stone bridge over the gorge. Trolls beneath it. Ungar at the far end.'],
        [
          'Ungar',
          "Southerners. You came up the Wolf Road and tore up our dead to build your walls. My grandfather's stone is in your wall.",
        ],
        ['Teodor', "Get back you beasts! We've lost many good men to you."],
        [
          'Ungar',
          'As you deserved! Three nights ago, men from the south burned Harrow Hollow. Women and children in the houses.',
        ],
        ['Teodor', 'Men from the south... Varen?'],
        ['Brannoc', "No, your brother wouldn't. That's Mardek."],
        ['Teodor', '... Those men were not ours.'],
        ['Ungar', 'All of your southerners are the same.'],
      ],
    },
  ],
  10: [
    {
      location: 'Aldwyn’s words',
      shot: 'ash',
      lines: [['', 'Weep for your own and you weep alone. Weep for all and Heaven weeps with you.']],
    },
    {
      location: 'Ashen Village',
      shot: 'ash',
      lines: [
        ['', 'Grey fields under a low mist. Empty carts in the lane. One door bolted from the inside.'],
        ['Tam', 'This was green when I was a boy. Even the crows have gone.'],
        ['Brannoc', 'Not gone. Ungar said they flew north.'],
        ['', 'From the fields, faint singing. No words. Many voices.'],
        ['Mary', "Who's singing?"],
        ['Hedda', 'Nobody good, love. Into the cart.'],
        ['', 'The bolted door opens a crack. Lene, with two children behind her.'],
        ['Lene', "You're the one with the bell. My husband died at the river because of you."],
        ['Teodor', 'Then let me get your children out. You can hate me on the road.'],
      ],
    },
  ],
  15: [
    {
      location: "The Bellfounder's Forge",
      shot: 'forge',
      lines: [
        ['', 'A cold forge. An old man sits by the dead hearth with his hands on a cracked practice bell.'],
        ['Osk', "I know that sound. Cart wheels, and a bell that isn't ringing. You've brought her back."],
        ['Teodor', 'You know this bell?'],
        ['Osk', 'My family cast her. Two ropes. Always two.'],
        ['Teodor', 'Why two?'],
        [
          'Osk',
          "It is said that this bell was created by a magical smith. He said that power should not rest in the hands of one, but be shared. When one tries to ring it alone, you get a noise, not a ring. She doesn't care who's king, boy. She cares who's holding the other rope.",
        ],
      ],
    },
  ],
  11: [
    {
      location: 'Aldwyn’s words',
      shot: 'camp',
      lines: [['', 'If the father shuts the door, where can the lost son go?']],
    },
    {
      location: "Varen's Camp",
      shot: 'camp',
      lines: [
        ['', 'A hill camp under red banners, ringed by the dead. The column on the next rise.'],
        ['Brannoc', "That's his camp. Your brother's banner."],
        ['Teodor', 'How long can they hold?'],
        ['Brannoc', 'Till dark. Maybe.'],
        ['Hedda', 'Ha! Let them be devoured by the dead. This was all their fault.'],
        ['Teodor', 'Are we sinless, Hedda?'],
        ['Teodor', 'Bring the carts. We go in.'],
      ],
    },
    {
      location: 'Varen’s council',
      shot: 'council',
      lines: [
        ['', 'Inside the camp. Mardek watches the bell roll through the gate.'],
        ['Mardek', 'Majesty. The bell is inside our walls. Say the word.'],
        [
          'Varen',
          'We are surrounded by the dead, Mardek. Forget the bell. If the wall falls, we all die. Hold the north wall, Mardek.',
        ],
        ['Mardek', 'We will never get a better chance.'],
        ['Varen', 'I said hold the wall.'],
      ],
    },
  ],
  12: [
    {
      location: 'Aldwyn’s words',
      shot: 'gates',
      lines: [['', 'Two sons who fight can never find the way home to their father.']],
    },
    {
      location: 'The Two Gates',
      shot: 'gates',
      lines: [
        ['', 'Kingsbell on its hill, grey mist up to the walls. Two gates. The bell tower dark.'],
        ['Brannoc', "West gate's ours. East gate's his."],
        ['Teodor', 'And if his falls?'],
        ['Brannoc', "Then ours doesn't matter."],
        ['', 'On the far wall, Varen raises a hand. Not a wave. A signal. Teodor raises his.'],
      ],
    },
  ],
  13: [
    {
      location: 'Aldwyn’s words',
      shot: 'tower',
      lines: [['', 'When brothers ring together, even the dead can rest.']],
    },
    {
      location: 'The Last Bell',
      shot: 'tower',
      lines: [
        [
          '',
          'The bell tower. An empty hook where the Old Bell hung. Below, the tomb door, wide open. Singing everywhere.',
        ],
        ['Varen', "The stairs hold three abreast. I'll take the bottom."],
        ['Teodor', "We'll take it."],
        ['Varen', "... We'll take it."],
        ['Brannoc', 'Still leading with the wrong foot, Highness.'],
        ['Varen', 'You taught me, Brannoc.'],
        ['Brannoc', "I know. I'm sorry for it."],
      ],
    },
  ],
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
    scene('Millford Bridge', 'mill', [
      'Brannoc',
      'Archers up on the mill towers. Whoever holds the bridge holds the morning.',
    ]),
  ],
  3: [
    saying('fields', 'Those who strike first always lose. Those who endure will rise.'),
    scene(
      'The Burning Fields',
      'fields',
      ['Brannoc', 'Mardek has fired the fields to smoke us out of cover. Keep our own oil away from the carts.'],
      [
        'Tam',
        'That was my barley. How will we get through the winter? Your war, Your Highness. It’s taken everything!',
      ],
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
  // The later stops. Their slots follow the two visits, but the road reaches them between the others.
  16: [
    saying('keep', 'When the others sleep, take one more step.'),
    scene(
      'Rook Keep',
      'keep',
      ['Brannoc', 'Your grandfather built this keep to watch the river. Nobody has manned it in thirty years.'],
      ['Mary', 'Who are the birds over the gate?'],
      ['Brannoc', 'Two brothers from one nest. They used to come when a king called.'],
      ['Mary', 'Why did they stop?'],
      ['Brannoc', 'Kings stopped calling.'],
      ['Tam', 'Lights on the road. Hundreds of them. And something tall.'],
      ['Brannoc', 'A ram and a siege tower. Mardek means to have us before we reach the river.'],
      ['Teodor', 'Then the carts have until dawn. Raise the bridge.'],
    ),
  ],
  17: [
    saying('eyrie', 'What one wing cannot lift, two will carry.'),
    scene(
      'The Eyrie',
      'eyrie',
      ['Wenna', 'The moor road runs under the eyrie. Walk softly, and keep the little ones close.'],
      ['Mary', "Is that a nest? It's bigger than our house!"],
      ['Wenna', "Two brothers. In an eagle's nest the elder kills the younger, nearly always. These two never did."],
      ['Teodor', 'Why not?'],
      ['Wenna', 'Nobody knows. But nothing hunts on this ridge.'],
      ['', 'A shadow crosses the snow. One eagle drops to the rocks with a torn wing, and his brother lands beside him.'],
      ['Mary', "That one's hurt!"],
      ['Brannoc', "Wyvern. I haven't seen one since I was a boy."],
      ['Wenna', "The old folk say your bell kept them in the north. They can't bear the sound of it."],
      ['Teodor', "It hasn't rung since my father died."],
      ['Brannoc', "The bird can't fly, and his brother won't leave him. We could be past before it's over."],
      ['Teodor', 'No. We stand here until he can fly.'],
      ['Brannoc', 'For a bird, Highness?'],
      ['Teodor', 'For a brother who stayed.'],
    ),
  ],
  18: [
    saying('harl', 'Walk first into the hard place, and you will not walk alone.'),
    scene(
      'Harl’s Ford',
      'harl',
      ['Brannoc', "Harl's Ford. I never thought I'd see it again."],
      ['Teodor', 'What did my father do here?'],
      ['Brannoc', 'He got down from his horse and stood in the front rank with a pike. So the riders came back.'],
      ['Teodor', 'Whose banners are those?'],
      ['Brannoc', "Mardek's hundred. The men who burned Harrow Hollow. And he's given them the beasts from the king's pens."],
      ['', 'A griffin lands behind the column. A rider climbs down.'],
      ['Maela', 'Captain Brannoc. You got old.'],
      ['Brannoc', "Maela. I heard Varen sent the King's Riders home."],
      ['Maela', 'He did. We swore to a man who got off his horse, not to a chair.'],
      ['Teodor', 'I have nothing to pay you with.'],
      ['Maela', "Neither did your father. Sound this when you need us, and don't sound it from the back."],
      ['Teodor', 'Brannoc. Give me a pike.'],
    ),
  ],
};
export const after: Record<number, Page[]> = {
  6: [
    {
      location: 'The Wolf Road',
      shot: 'wolf',
      lines: [
        ['', 'Dawn. Blood on the snow outside the wall. Drag marks lead into the trees.'],
        ['Brannoc', 'Fenn went out for firewood. They took him the moment he stepped past the torches.'],
        ['Mary', 'Are they going to eat him?'],
        ['Tam', 'Hush, Mary.'],
        ['Teodor', 'Then the wall goes higher. Every carved stone on this road goes into it.'],
        ['', 'Far off in the trees, a horn. Long and low, like mourning.'],
      ],
    },
  ],
  7: [
    {
      location: 'Stair Village',
      shot: 'stair',
      lines: [
        ['Wenna', 'You sacrificed your own people, for us. Why?'],
        ['Teodor', "It's what my father would have done."],
        ['Wenna', 'Come up, then. All of you. Wipe your boots.'],
        ['', 'Halfway up the stairs, Teodor looks back at the ridge.'],
        [
          'Wenna',
          "They come down every winter. Our goats, our grain. Two winters ago, my husband. Whatever you've heard about the clans, it's true.",
        ],
        ['Teodor', "Then I'm glad we came."],
      ],
    },
    {
      location: 'The royal tomb',
      shot: 'tomb2',
      lines: [
        ['', "The royal tomb at night. The stone door stands open a hand's width. Varen pushes it shut."],
        [
          'Mardek',
          'The column has crossed into the Thornwild, Majesty. Give me five hundred men and I will bring the bell back across the river.',
        ],
        [
          'Varen',
          'No. Our people have kept peace with the clans for centuries. My father continued that peace. We do not cross.',
        ],
        ['Mardek', 'Your father is dead, Majesty.'],
        ['Varen', 'Get out now.'],
        ['', 'Mardek bows and goes. Behind Varen, the door creaks open again.'],
        ['', 'Ilse comes down the steps with a lamp and a plate of bread.'],
        ['Ilse', "You haven't eaten."],
        ['Varen', 'The servants say they hear strange noises in the night. Do you hear it?'],
        ['Ilse', "Are you worried about the curse. I know your father believed in it, but I'm sure it's just a story."],
        ['Varen', '... Do you hate me, Mother?'],
        ['Ilse', 'I am your mother. Eat.'],
      ],
    },
    {
      location: 'The royal hall',
      shot: 'orders',
      lines: [
        ['', 'Up in the hall, Mardek speaks to a captain.'],
        ['Mardek', 'Lieutenant, get 100 of our best men. Be discreet.'],
      ],
    },
  ],
  14: [
    {
      location: "Shepherd's Hold",
      shot: 'hut',
      lines: [
        ['', 'Later. Smoke rises from the mended chimney.'],
        [
          '',
          'Inside, the walls are cut with the same marks as the stones on the Wolf Road. The woman touches one and whispers to it.',
        ],
        ['Hedda', "Those marks... I think they're names."],
        ['Brannoc', "Beasts don't write names."],
        ['Hedda', "No. They don't."],
      ],
    },
  ],
  8: [
    {
      location: 'Sodden Moor',
      shot: 'moor',
      lines: [
        ['', 'Night. One small fire under a cart. Brannoc has his pack on.'],
        ['Teodor', "You're going?"],
        [
          'Brannoc',
          "Your Highness, I'm not the soldier I once was. We lost so many, we lost Fenn. An old man who can't protect his people isn't worth his bowl.",
        ],
        ['', "Teodor says nothing. He takes the first bowl from the pot and puts it in Brannoc's hands."],
        ['Brannoc', 'The king eats first.'],
        ['Teodor', "I'm not a king, yet. Eat."],
        ['', 'A long pause. Brannoc sits. The pack comes off.'],
        ['Brannoc', "Your father did that once. At Harl's Ford, before you were born."],
        ['Teodor', 'What happened?'],
        ['Brannoc', 'I stayed then, too.'],
      ],
    },
  ],
  9: [
    {
      location: 'The Troll Bridge',
      shot: 'bridge',
      lines: [
        ['', 'The bridge still stands. Kael kneels in the mud, hands tied.'],
        ['Brannoc', 'Open the bridge. I hear this one is your son.'],
        ['Teodor', 'Untie him.'],
        ['Brannoc', "Highness, he led the wolves on the Wolf Road. Fenn's blood is on him."],
        [
          'Teodor',
          "And our walls are built from his family's graves. Untie him, Brannoc. Go home. Tell your father I'm sorry. For the stones, and for Harrow Hollow.",
        ],
        ['Kael', "You're letting me go?"],
        ['Teodor', "We must do what's right, even if it costs us."],
        ['', 'Kael runs across the bridge. Silence. Then the trolls step aside.'],
        ['Ungar', 'If the south is to be ruled by a southerner, it should be one that is just. Let them through.'],
        [
          'Ungar',
          'Do not think us gentle, prince. Cross into our side of the river again, and your people will pay the price.',
        ],
        [
          'Ungar',
          'And prince... the ravens are flying north out of your country. Too many of them. You may not have much of a kingdom to return to.',
        ],
      ],
    },
    {
      location: 'Beyond the gorge',
      shot: 'ropes',
      lines: [
        ['', "Last light. On the far side of the bridge, Teodor checks the bell's ropes."],
        ['Teodor', 'One rope for the king. One for the one beside him.'],
        ['Brannoc', 'And which one is yours?'],
        ['Teodor', "... I don't know anymore."],
        ['', "Far to the south, in the king's tomb, the door will not stay shut."],
      ],
    },
  ],
  10: [
    {
      location: 'Ashen Village',
      shot: 'ash',
      lines: [
        ['', 'The villagers sit close to the fire in the yard. The singing has stopped. Lene stares at the bell.'],
        ['Lene', "The old king was never rung to his grave. As the old story goes. He can't rest, so nobody can."],
        ['Teodor', "So the curse. It's true!?"],
        ['Lene', "Yes it's true! And it's your fault!"],
        ['', "Teodor touches the bell's ropes. For a while he says nothing."],
        ['Teodor', 'What was his name? Your husband.'],
        ['Lene', 'Aric.'],
        [
          'Teodor',
          'I know there is nothing I can do to bring him back, or to deserve forgiveness. But when this bell rings for my father, it rings for Aric too.',
        ],
        ['Brannoc', 'Still think God chose our side, Highness?'],
        ['Teodor', '... I think He was standing on theirs too.'],
      ],
    },
  ],
  15: [
    {
      location: "The Bellfounder's Forge",
      shot: 'forge',
      lines: [
        ['', 'Osk hums a few notes. Old words that nobody speaks any more.'],
        ['Osk', 'Your father sang that to the pair of you. Your brother knew all the words.'],
      ],
    },
  ],
  11: [
    {
      location: "Varen's Camp",
      shot: 'camp',
      lines: [
        ['', "Dawn. The dead are gone. The north wall is broken, and Mardek's cloak lies in the mud outside it."],
        ['Brannoc', 'Mardek you fool. So many dead...'],
        ['Hedda', "I said let them be devoured. I didn't mean like this."],
        [
          '',
          'Varen walks to the bell. Teodor stands beside it. Soldiers on both sides keep their hands on their swords.',
        ],
        ['Varen', 'Why did you come? You could have let us die.'],
        ['Teodor', 'Your people were dying.'],
        ['Varen', 'My people?'],
        ['Teodor', '... Ours.'],
        ['', 'Silence.'],
        [
          'Teodor',
          "Brother, our kingdom needs us. We've both made mistakes, but this is not the time to be fighting each other.",
        ],
        ['', 'Varen looks at him a long time. His hands are shaking. He turns away.'],
        ['Varen', 'Kingsbell is worse than this. Mother is still there.'],
        ['', 'He rides south. His soldiers follow slowly. Some of them look back at the bell.'],
        ['Brannoc', 'We broke one horde, but the dead will be back. We should go.'],
      ],
    },
    {
      location: 'The royal tomb',
      shot: 'tomb3',
      lines: [
        [
          '',
          "The tomb. Singing from somewhere below. Varen stands over his father's coffin with a cup of wine. He doesn't drink it.",
        ],
        ['Varen', "You said there was a place for me. You didn't know what I..."],
        ['', 'Footsteps on the stairs. Ilse, with a lamp.'],
        ['Ilse', 'Varen! Come up. Your brother is at the gates.'],
        ['Varen', "He came back. He's going to save the city and then claim the throne."],
        ['Ilse', 'Varen, he is your brother. Come up.'],
        ['', 'Varen sets the cup down on the coffin, still full.'],
        ['Varen', "Then I'll hold the east gate. Not for him. I owe Father that much."],
      ],
    },
  ],
  12: [
    {
      location: 'The Two Gates',
      shot: 'gates',
      lines: [
        ['', 'The gates hold. At the postern gate, the small door they fled through, Ilse waits with a lamp.'],
        ['Ilse', 'You came back by the door you left by.'],
        [
          'Teodor',
          "Mother, I've returned. You sent me away with the bell. I know that Varen had the king's guard, but we could have fought them.",
        ],
        [
          'Ilse',
          "I am your mother, but I am also Varen's mother. If you had fought, one of my sons would have died. He has done some terrible things, but he has lived in your shadow since the day you were born.",
        ],
        [
          'Ilse',
          "Your father chose you to be king because you have a heart for the people. But we must find him a way back from what he's done.",
        ],
        ['Teodor', "From what he's done?"],
        ['', 'Ilse says nothing.'],
        ['Teodor', "... Father didn't die of a fever."],
        ['Teodor', 'You knew. And you said nothing?'],
        ['Ilse', 'I had already lost a husband. I would not lose a son too.'],
        ['Ilse', "He's in the tower. He's waiting for you."],
      ],
    },
  ],
  13: [
    {
      location: 'The Last Bell',
      shot: 'tower',
      lines: [
        [
          '',
          'The top of the tower. The Old Bell in its place. Two ropes. Teodor holds one out. Varen does not take it.',
        ],
        ['Varen', "I can't."],
        ['Teodor', 'Varen.'],
        ['Varen', 'I poured his wine that night. I gave him the cup, Teodor. I killed our father. And then I hid it.'],
        ['', 'Silence. Below, the singing.'],
        ['', "Teodor does not answer. He puts the king's rope in Varen's hands and takes the other."],
        [
          'Teodor',
          'I know. And a part of me hates you for it. But as Father always said, there is a place for you in this kingdom too.',
        ],
        ['', "Varen's hands shake. He pulls. Teodor pulls with him. The Old Bell rings."],
        ['', 'Below, the singing stops. Across the Ashen Reach, the dead lie down in the fields.'],
        ['', 'The bell rang for the old king, and he rested. Then it rang again.'],
      ],
    },
    {
      location: 'The coronation',
      shot: 'crown',
      lines: [
        [
          '',
          'The great hall. Ilse sets the crown on Teodor. Varen kneels with the lords. Teodor steps down, takes his brother by the hands, and raises him.',
        ],
        ['Teodor', 'Rise, brother. Your place is beside me.'],
      ],
    },
    {
      location: 'Epilogue',
      shot: 'spring',
      lines: [
        [
          '',
          'Spring on the Wolf Road. Southern men set the carved stones back where they found them. Kael watches from the trees and lets them work.',
        ],
        ['', "Ashen Village. Lene's door stands open."],
        ['', 'A camp fire. Brannoc hands the first bowl to Mary.'],
        ['', 'Green fields. From somewhere, singing.'],
        ['Mary', "Who's singing?"],
        ['Hedda', 'Everyone, love.'],
      ],
    },
  ],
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
  16: [
    scene(
      'Dawn over the river',
      'keep',
      ['', 'Dawn. The siege tower burns under the wall.'],
      ['Hedda', "Eat something, the pair of you. The river's an hour off."],
      ['Brannoc', "That ram was cut from the king's own forest. Mardek has stopped asking for permission."],
      ['Teodor', 'Does my brother know what is done in his name?'],
      ['Brannoc', "He knows what he doesn't ask."],
    ),
  ],
  17: [
    scene(
      'The high shelf',
      'eyrie',
      ['', 'Both eagles lift off the shelf together.'],
      ['Mary', "They're flying! Both of them!"],
      ['Wenna', "The strong one could have left whenever he liked. He'd have been safe."],
      ['Teodor', "He'd have been alone."],
      ['Wenna', 'My husband carved this to call them. They never came for him. Try it.'],
      ['', 'Teodor blows the bone whistle. High over the ridge, both eagles turn.'],
      ['Brannoc', 'Two eagles, over the gate at Rook Keep. I always thought it was only a carving.'],
    ),
    scene(
      'By the bell, that night',
      'vigil',
      ['Teodor', 'When I was six I broke my leg at the river. Varen carried me home. Five miles. I had forgotten that.'],
      ['Brannoc', "He hasn't."],
    ),
  ],
  18: [
    scene(
      'Harl’s Ford',
      'harl',
      ['Lieutenant', 'Do it quickly, then.'],
      ['Teodor', 'Did you burn Harrow Hollow?'],
      ['Lieutenant', 'Lord Mardek gave me the order. I gave it to the men.'],
      ['Teodor', 'Then you will go back there and build it again. Every house.'],
      ['Lieutenant', 'Ungar will kill us.'],
      ['Teodor', 'He may. Go with your hands open.'],
      ['Maela', 'Mardek would have hanged them.'],
      ['Teodor', 'Yes.'],
      ['', "At the water's edge the lieutenant turns round."],
      ['Lieutenant', 'Highness. Stay off the East Road after dark. We sent to six villages for bread. Nobody came back.'],
    ),
  ],
};
