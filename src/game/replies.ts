// What each kind of soldier answers when picked or sent, in a voice of their own. One take of each line, kept as
// public/voice/u-<kind>-<cue>-<line>.mp3. Who speaks them is in art/feast/unit-voices.json. Every line has to hold wherever the
// soldier stands and whatever they are sent to do. Kinds not listed answer with the shared lines in voice.ts.
import type { UnitKind } from '../sim/model.ts';

export type ReplyCue = 'yes' | 'go' | 'no' | 'ready' | 'together';
export const REPLIES: Partial<Record<UnitKind, Record<ReplyCue, string[]>>> = {
  // Keen-eyed, quick, and sure of her aim.
  archer: {
    yes: ['Eyes open.', 'String\'s dry. Aim\'s true.', 'Pick one. I\'ll do the rest.', 'You want something hit?'],
    go: ['Light feet, sharp eyes.', 'I\'ll find a good spot.', 'On my way.', 'Moving. Cover me.'],
    no: ['I can\'t reach that.', 'No path there. Not even for me.'],
    ready: ['Arrows on the string.'], together: ['Stay close, all of you.'],
  },
  // A lifetime on the wall. Nothing surprises him and nothing shifts him.
  guard: {
    yes: ['Shield\'s up.', 'Nobody gets past me.', 'Where do you want me?', 'Still standing.'],
    go: ['Right. Shifting.', 'I\'ll hold it.', 'Mind your toes.', 'Going. Slow and steady.'],
    no: ['Can\'t get through there.', 'No way round. I looked.'],
    ready: ['Shields ready.'], together: ['Shoulder to shoulder, lads.'],
  },
  // Loves good stone, and grumbles about everybody who leans on it.
  mason: {
    yes: ['What\'s broken now?', 'Who built this? Oh. I did.', 'Good stone, this.', 'Hammer\'s in my hand.'],
    go: ['Aye, aye. I\'m going.', 'No rest for a mason.', 'Nobody lean on anything till I\'m back.', 'On my way. Don\'t rush the mortar.'],
    no: ['I\'d need a door there first.', 'There\'s no way through.'],
    ready: ['Tools are packed.'], together: ['Come on, then. Many hands.'],
  },
  // A Welsh bowman who would sooner be singing.
  longbow: {
    yes: ['Six foot of yew and a steady arm.', 'Lovely day for it.', 'How far do you need it?', 'Listening, I am.'],
    go: ['Off we go, then.', 'There in two verses.', 'Right you are.', 'Keep a song going for me.'],
    no: ['Can\'t be done, see.', 'No road there at all.'],
    ready: ['Bows bent.'], together: ['All together now, boys.'],
  },
  // Takes his time, and only needs the one shot.
  crossbow: {
    yes: ['One bolt. That\'s all I need.', 'Don\'t hurry me.', 'Go on. Who is it?', 'She\'s heavy, but she\'s honest.'],
    go: ['All right, all right.', 'Give us a minute.', 'I\'ll be there when I\'m there.', 'Shifting the old girl.'],
    no: ['Nah. Can\'t get there.', 'You find me a way in, then.'],
    ready: ['Loaded. Finally.'], together: ['After you lot.'],
  },
  // Proud, polished, and perfectly serious about honour.
  knight: {
    yes: ['You have my sword.', 'At your service, naturally.', 'Point me at their finest.', 'A knight does not wait long.'],
    go: ['For the bell!', 'It shall be done.', 'Make way, if you please.', 'I go gladly.'],
    no: ['Honour cannot open a wall.', 'There is no way through, I regret to say.'],
    ready: ['Visors down.'], together: ['With me! In good order!'],
  },
  // Cheerful, and nothing without the man beside him.
  pikeman: {
    yes: ['Long pike, short temper.', 'Pointy end\'s that way.', 'What\'s the word?', 'Let them come to me.'],
    go: ['Mind your heads!', 'Pike coming through!', 'On the march.', 'Aye, I\'m away.'],
    no: ['She\'ll not fit through there.', 'I can\'t get to that.'],
    ready: ['Pikes ready.'], together: ['Keep the line, lads.'],
  },
  // Young, reckless, and having the time of his life.
  griffinKnight: {
    yes: ['Tell me it\'s dangerous.', 'She\'s hungry. Let\'s go!', 'Who needs landing on?', 'Best seat in the castle, this.'],
    go: ['Hold on, girl!', 'Ha! Watch this!', 'We\'ll be there before you blink!', 'Wings out!'],
    no: ['Even she won\'t go there.', 'Can\'t do it. And I\'d try anything.'],
    ready: ['We were born ready!'], together: ['Try to keep up!'],
  },
  // Old, slow to speak, and on better terms with stone than with people.
  mountainMage: {
    yes: ['The stone is listening.', 'Speak. The mountain is patient.', 'I felt you coming.', 'Hm? I was talking to a rock.'],
    go: ['Slowly. Stone does not run.', 'The ground knows the way.', 'I go.', 'Tread softly behind me.'],
    no: ['Even the stone says no.', 'There is no path there.'],
    ready: ['The mountain is awake.'], together: ['Walk as one. Like an avalanche.'],
  },
};
