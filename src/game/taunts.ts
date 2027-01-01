// What the enemy commanders say. Each of the twelve has a temper and a voice of their own: one line as a raid sets out, and one
// when it is over that gives away what they noticed. Whom they will bring is never said, only what they saw.
// Recordings: public/voice/chief/<army>-<style>-<cue>-<line>.mp3. Who speaks them is in art/feast/commander-voices.json. Pure: tests/taunts.test.ts.
import { LAST_WAVE, type Army } from '../sim/armies.ts';
import { noticed, type Sight, type Style } from '../sim/commander.ts';
import type { SurvivalState } from '../sim/survival.ts';
import { commanderOf, titleOf, type CommandIntel } from './story.ts';

/** Said at the end, about what was seen. */
type Seen = Exclude<Sight, 'bows'> | 'arrows' | 'left' | 'right';
export type TauntCue = Seen | 'start' | /** the first raid of a siege */ 'hello' | /** the last wave of Survival */ 'final' | /** takes over from another */ 'heir' | /** an engine was wrecked */ 'wrecked' | /** a troll fell */ 'troll' | /** the bell is theirs */ 'gloat' | /** the siege was held to the end */ 'beaten';
type Lines = Record<Exclude<TauntCue, 'hello' | 'troll'>, string[]> & { hello?: string[]; troll?: string[] };
type Side = Exclude<Army, 'zombies'>;

export const TAUNTS: Record<`${Side}-${Style}`, Lines> = {
  // Measures everything, admires good work and is insulted by bad work.
  'classic-engineer': {
    hello: ['So this is the castle. I have knocked down better ones before breakfast.'],
    start: ['Every wall has a weak joint. Let us find yours.', 'I have done the sums. You will not like the answer.', 'Hold still, please. This is delicate work.', 'Begin. And mind my engines.'],
    final: ['My last design, and my finest. Do try to appreciate it.'],
    heir: ['My predecessor was careless. I brought a measuring line.'],
    arrows: ['So many archers. I shall need thicker timber on my side.'], crowd: ['Your archers stand like books on a shelf. One good shake should do it.'], blades: ['Plenty of swords on the ground. I prefer to work from a distance.'],
    traps: ['Clever traps. I counted each one, and the steps between them.'], stone: ['Good stone, honestly laid. It will be a pleasure to take it apart.'], wood: ['All that timber! Did nobody tell you that it burns?'],
    high: ['What tall walls. Tall things fall so beautifully.'], gate: ['I measured your gate. Twice.'], engines: ['You build engines too? Then we shall see who studied harder.'], open: ['You call that a wall? I have seen better fences round a pig.'],
    left: ['Your left side is unfinished. I do notice these things.'], right: ['You ran out of ideas on your right, I see.'],
    wrecked: ['You broke my engine! Do you know how long those take?'], gloat: ['Just as I drew it. Somebody fetch me that bell.'], beaten: ['It held. I must know how you built it.'],
  },
  // Quick, proud, and laughs while riding away.
  'classic-rider': {
    hello: ['You built a wall? How sweet. I have never stopped for one yet.'],
    start: ['Ride! They are still looking for their boots!', 'Catch me if you can!', 'Fast in, fast out, and the bell comes with us!', 'The wind is behind us. Go!'],
    final: ['One last ride! Nobody goes home slow!'],
    heir: ['The old captain was too slow. I am not.'],
    arrows: ['Your archers are quick. Ha! Let us see them hit something quicker!'], crowd: ['All your archers in one little nest? That makes one short ride!'], blades: ['So many swords, and all of them on foot. Poor things!'],
    traps: ['Nice holes in the road. Good thing I never use the road!'], stone: ['Stone, stone, stone. Walls that thick make people lazy.'], wood: ['A wooden fort! My horse has kicked down bigger.'],
    high: ['High walls! But how long are they? I can ride around all day.'], gate: ['A gate! You are too kind. Leave it open for me.'], engines: ['Big heavy engines. Can they turn as fast as I do?'], open: ['All that open ground! Did you clear it just for me?'],
    left: ['Who is watching your left? Nobody? I thought so!'], right: ['Your right side looks lonely. I may drop by.'],
    wrecked: ['You smashed the engine? Good! It was slowing us down!'], gloat: ['Too slow! The bell rides with me now!'], beaten: ['Ha! You outlasted my horses. Nobody does that.'],
  },
  // Loud, simple, and enjoys it all far too much.
  'classic-butcher': {
    hello: ['I brought my whole family. They are ALL hungry!'],
    start: ['Everybody! All at once! CHARGE!', 'I lost count of my men. You will too!', 'Less talking! More axes!', 'Knock, knock, little castle!'],
    final: ['Every last one of us is coming! EVERY ONE!'],
    heir: ['The captain is dead? Good! More room in front for ME!'],
    arrows: ['Ow! Arrows, arrows, arrows! Fight me with your hands!'], crowd: ['Your archers huddle like sheep! I like sheep!'], blades: ['Ha! You have real fighters down there! Save me the big one!'],
    traps: ['Who digs holes in a battlefield? Cheats, that is who!'], stone: ['Your stones are hard. My head is harder!'], wood: ['Look at all that firewood! It will be a warm night!'],
    high: ['Come down off that high wall and say it to my face!'], gate: ['I like your gate. I like the sound gates make!'], engines: ['You throw rocks? I throw PEOPLE!'], open: ['No walls! Oh, I like you. I like you a lot!'],
    left: ['There is hardly anything on your left! Even I can see that!'], right: ['Your right side is bare as my head!'],
    wrecked: ['You broke my ram toy! I was USING that!'], gloat: ['HA! Ding dong! Ding dong! It is MINE!'], beaten: ['Enough! I like you! Come and drink with us!'],
  },
  // An old romantic who pairs up soldiers as others arrange weddings.
  'classic-pair': {
    start: ['Two by two, my darlings. Look after each other.', 'I have made the most wonderful match. Do come and meet them.', 'One to shield, one to strike. That is true love.', 'Alone they are nothing. Together, they are your problem.'],
    final: ['The grand finale! Every couple to the floor!'],
    heir: ['The last captain fought alone. How very sad. I never do.'],
    arrows: ['Your archers quite broke my heart. And several of my men.'], crowd: ['Your archers stand so close together. They must be fond of each other.'], blades: ['What fine swords you keep. I shall find somebody to dance with them.'],
    traps: ['Traps, on a first meeting? My dear, have you no manners?'], stone: ['So much cold stone around such a little bell. Were you hurt once?'], wood: ['Timber walls. Charming, and so easily swept off their feet.'],
    high: ['You hide so high up there. Somebody will have to climb to your balcony.'], gate: ['A gate means you are expecting somebody. I am touched.'], engines: ['Your engines have no partners out there. I noticed.'], open: ['So open, so trusting. I almost feel guilty.'],
    left: ['Your left side has nobody to hold its hand.'], right: ['Nobody has asked your right side to dance.'],
    wrecked: ['My poor engine! It leaves behind a grieving crew.'], gloat: ['And so the bell finds its one true owner. I always cry at the end.'], beaten: ['You and that bell truly belong together. I give you my blessing.'],
  },
  // A tired old soldier with one eye who has buried many friends.
  'classic-wary': {
    start: ['Slowly now. I have walked into places like this before.', 'Watch the ground. Watch the walls. Watch each other.', 'I lost an eye to hurrying. Take your time.', 'I remember every name. Remember that when we arrive.'],
    final: ['This is the last time I send anybody up this road. Let us finish it.'],
    heir: ['I buried the last captain this morning. I learned from it.'],
    arrows: ['Your archers. I still hear the arrows when I close my eye.'], crowd: ['Your archers stand in one spot. Bad habit. I have seen how that ends.'], blades: ['Your people fight well up close. I will remember that.'],
    traps: ['I marked where the traps were. We do not fall for a thing twice.'], stone: ['Solid stone. That will take patience. I have patience.'], wood: ['Timber. I have watched many timber walls go. None went quietly.'],
    high: ['It is a long way up that wall. It is a long way down as well.'], gate: ['That gate is either a mistake or bait. I will find out which.'], engines: ['You keep engines up there. I know how long they take to load.'], open: ['No wall at all. That worries me more than a wall would.'],
    left: ['It was quiet on your left. I notice when it is quiet.'], right: ['Not much standing on your right. I wrote that down.'],
    wrecked: ['There goes the engine. I told them it was too close.'], gloat: ['It is done. No cheering. Just take the bell.'], beaten: ['Enough. I am taking my people home. Well fought.'],
  },
  // Smooth, amused, never quite where you are looking.
  'classic-trickster': {
    start: ['Look over there. No, really. Look.', 'I promise to come straight in through the front.', 'Whatever you hear first, do not trust it.', 'Shall we play a little game?'],
    final: ['My last trick. Watch my hands closely.'],
    heir: ['They say I had the last captain killed. What a thing to say. Out loud.'],
    arrows: ['Such sharp archers. What a shame if they were all facing the wrong way.'], crowd: ['All your archers in one place? You do make this easy to plan.'], blades: ['Brave swords. Brave people run toward noise. Good to know.'],
    traps: ['Traps! Oh, we are going to get along so well.'], stone: ['Such a strong front. Nobody builds that unless they are hiding a weak back.'], wood: ['Timber and rope. I have slipped out of tighter boxes.'],
    high: ['You see so far from up there. And so little.'], gate: ['You guard that gate very carefully. Thank you. That tells me where you are not.'], engines: ['Those engines take a long time to turn around. Do they not?'], open: ['No walls. Now what are you up to?'],
    left: ['I did not notice anything wrong with your left. Nothing at all.'], right: ['Your right side is perfectly safe. You have my word.'],
    wrecked: ['You hit the engine. Good. You were meant to look at it.'], gloat: ['Were you looking for your bell? It was behind you.'], beaten: ['Well, well. Somebody was watching the other door.'],
  },

  // An orc smith with a brass eyeglass, in love with things that go bang.
  'fantasy-engineer': {
    hello: ['Little wall! I made something for you! It goes BOOM!'],
    start: ['Light it! Roll it! Stand back!', 'This one I built angry.', 'No wall lives forever. I checked.', 'If it breaks, hit it. If it does not break, hit it harder!'],
    final: ['I used ALL the powder! All of it!'],
    heir: ['Old warlord had no tools. I have many tools.'],
    arrows: ['Pointy sticks! I like your archers. I hope they have armour!'], crowd: ['Your archers stand so close. One boom, many archers!'], blades: ['Swords need to come close. My toys do not.'],
    traps: ['You make traps? Good traps! I took one apart. Now I know.'], stone: ['Nice stone. I have a drill for that.'], wood: ['Wood! You built it out of WOOD! Oh, happy day!'],
    high: ['Big tall wall. Dig at the bottom, and the top comes to me.'], gate: ['I looked at your gate through my glass. I saw a hinge. I love hinges.'], engines: ['You have engines! I want them. I will have them.'], open: ['Where is the wall? I brought all this powder for a wall!'],
    left: ['Your left side is thin. My glass sees everything.'], right: ['The right side is badly made. Shame on you.'],
    wrecked: ['My machine! You killed my beautiful machine!'], troll: ['That troll carried all my tools! You will pay for both!'], gloat: ['Good metal, this bell. I will melt it. I will make a bigger boom.'], beaten: ['It did not fall. Nothing I built made it fall. Teach me.'],
  },
  // A young orc raider, wild and sneering.
  'fantasy-rider': {
    hello: ['Smell that? My wargs smell you too!'],
    start: ['Let them off the chain! RUN!', 'Blood on the wind! Ride, ride!', 'Do not blink, wall people!', 'First one to the bell eats first!'],
    final: ['Every warg! Every wing! Ride them into the ground!'],
    heir: ['The old one got fat and slow. Now you get ME!'],
    arrows: ['Your arrows sting! Next time we run faster than you can aim!'], crowd: ['All your bows in one bunch! My beasts love a full bowl!'], blades: ['Your swords stood their ground. Good! Wargs hate to chase cold meat!'],
    traps: ['You hide teeth in the ground? So do I. Mine can run!'], stone: ['Hide behind your stones! You have to come out to eat!'], wood: ['Sticks! You hide from wolves behind STICKS!'],
    high: ['High walls do not stop wings, little ones!'], gate: ['A gate is a mouth. It has to open some time!'], engines: ['Your big machines are blind up close! I got close!'], open: ['Open grass! Oh, you should not have!'],
    left: ['Your left side stinks of nobody!'], right: ['Nothing guards your right! My wargs laughed!'],
    wrecked: ['Ha! Machines are for old orcs anyway!'], troll: ['You brought down a troll? Fine! Try to bring down the wind!'], gloat: ['Run, wall people, run! We like it when you run!'], beaten: ['My wargs will not go near you any more. What ARE you?'],
  },
  // A huge troll. Few words, big feelings.
  'fantasy-butcher': {
    hello: ['Me hungry. You have bell. You have also meat.'],
    start: ['ALL go. ALL smash.', 'No plan. Plan is for small heads.', 'Big foot coming. Little wall crying.', 'Smash time! Best time!'],
    final: ['Everybody come. Everybody! Last big smash!'],
    heir: ['Old boss dead. Me boss now. Me bigger.'],
    arrows: ['Itchy arrows! Make face itchy! Me come pull arms off!'], crowd: ['Many archers, one spot. Like berries! Me like berries!'], blades: ['Little swords poke toes! Toes very angry!'],
    traps: ['Ground bite me! Bad ground! You teach ground to bite!'], stone: ['Hard wall. Me break tooth. Me have more tooth.'], wood: ['Wood wall go crunch. Me love crunch.'],
    high: ['Wall so tall. Me look up, neck hurt. Me make wall short.'], gate: ['Little door! Me not fit little door. Me make big door.'], engines: ['You throw rock at ME? Me throw rock back!'], open: ['No wall? You forget wall? Ha ha! You forget wall!'],
    left: ['That side empty. Left side! Me know left!'], right: ['Right side empty. Even me see it!'],
    wrecked: ['You break rolling thing! Me was riding next!'], troll: ['You dare to fell my trolls? You will pay dearly for this!'], gloat: ['Bell go BONG! Me do it again! BONG!'], beaten: ['Me tired. You strong little things. Me go sleep now.'],
  },
  // An orc elder who marries warriors in front of the spirits.
  'fantasy-pair': {
    start: ['The bones say two shall walk as one.', 'I tied their hands together. Only death unties them.', 'Blood brother, guard blood brother. Go.', 'What the spirits have joined, no wall will part.'],
    final: ['Tonight the spirits come in person. All of them. In pairs.'],
    heir: ['The old warlord walks with the ancestors. They sent me back to you.'],
    arrows: ['Your arrows made many widows today. The spirits counted each one.'], crowd: ['Your archers gather like crows on one branch. Branches break.'], blades: ['Your swords are brave. I know a spirit who collects brave things.'],
    traps: ['You let the earth fight for you. The earth also listens to me.'], stone: ['You have stacked the bones of the mountain. The mountain wants them back.'], wood: ['These were living trees. They whispered to me where it hurts.'],
    high: ['You climb so near the sky. The sky has teeth too.'], gate: ['Every gate is a promise. Yours will be broken.'], engines: ['Your engines have no souls. I looked. It was easy to look.'], open: ['No wall. Only grass, and the wind, and us.'],
    left: ['The spirits lean to your left. Nothing there holds them back.'], right: ['On your right I heard only silence. Good silence.'],
    wrecked: ['The machine is dead. Its anger is not.'], troll: ['You felled a troll. I heard its brother howl. So will you.'], gloat: ['The bell has changed hands. The ancestors dance.'], beaten: ['The bones will not speak against you any more. Keep your bell.'],
  },
  // An ancient grey troll with one eye. Forgets nothing and forgives nothing.
  'fantasy-wary': {
    start: ['Old trolls are careful trolls. That is how we get old.', 'We go where it did not hurt last time.', 'I have waited a hundred winters. I can wait for you.', 'Step where I step. Not there. There we died.'],
    final: ['I will remember this night longest of all. So will your walls.'],
    heir: ['I watched three warlords die here. I was taking notes.'],
    arrows: ['Arrows. An arrow took my eye once. I still have the arrow.'], crowd: ['They put all their archers on one egg shelf. Hm. Eggs.'], blades: ['Your swords cut deep. I grow back. I also grow angry.'],
    traps: ['There is a trap by your wall. And another. I know them all by name now.'], stone: ['Good old stone. My grandmother was a stone like that.'], wood: ['Young wood. Green wood. It has not learned to be afraid.'],
    high: ['I remember when that wall was shorter. I remember everything.'], gate: ['A gate. We lost good trolls at a gate once. Once.'], engines: ['Your machine creaks before it throws. Old ears hear that.'], open: ['No wall. Hm. I do not like it. What do they know?'],
    left: ['Your left side sleeps. I do not.'], right: ['Little stands upon your right. I shall remember it.'],
    wrecked: ['The engine is broken. Engines forget. I do not.'], troll: ['That troll was my sister\'s youngest. I will not forget your face.'], gloat: ['A hundred winters for one bell. Worth every one.'], beaten: ['Hm. I will tell of you, in the deep places. They will not believe me.'],
  },
  // A goblin. Giggles, lies, giggles again.
  'fantasy-trickster': {
    start: ['Nobody is behind you! Heh! Nobody at all!', 'We surrender! Heh heh. No we do not!', 'Left? Right? Even I forget! Hee hee!', 'Shiny bell, shiny bell, soon it is in my shiny sack!'],
    final: ['Last trick, best trick! Oh, you will HATE it!'],
    heir: ['Old warlord slipped on something. Heh. I wonder who left it there.'],
    arrows: ['Ooh, so many archers! So many quivers to pinch!'], crowd: ['Archers in a bunch, archers for my lunch! Hee hee!'], blades: ['Big strong sword people! Big, strong, and looking the wrong way!'],
    traps: ['You trapped me! ME! Oh, that is rude. Oh, I am stealing that one.'], stone: ['Heavy, heavy stones. All at the front, yes? Silly!'], wood: ['Wooden walls! Full of lovely little cracks for lovely little fingers!'],
    high: ['So high! You cannot even hear me giggle down here, can you?'], gate: ['I tried your gate. Just a little. Just with one finger. Heh.'], engines: ['Nice big engines! Bet they cannot hit a teeny tiny goblin!'], open: ['No walls! Is it a trick? It is a trick! I LOVE tricks!'],
    left: ['Psst! Your left side is undone! Like a button! Hee hee!'], right: ['Who forgot the right side? Was it you? It was you!'],
    wrecked: ['My engine! Well. Not mine. I stole it. But still!'], troll: ['You squashed the troll! He owed me money!'], gloat: ['Got it, got it, got it! Finders keepers!'], beaten: ['No fair! You cheat better than I do!'],
  },
};
export type Chief = keyof typeof TAUNTS;
export interface Taunt { chief: Chief; /** what the player calls them */ name: string; cue: TauntCue; line: number; text: string; /** what the recording is called under public/voice */ file: string }

const say = ({ chief, name }: Speaker, cue: TauntCue, n = 0): Taunt => { const all = TAUNTS[chief][cue]!, line = n % all.length; return { chief, name, cue, line, text: all[line], file: `chief/${chief}-${cue}-${line + 1}` }; };
interface Speaker { chief: Chief; name: string; /** counted from 1 */ n: number }
export const leader = (s: CommandIntel): Speaker | null => { const c = commanderOf(s); return c && { chief: `${c.army as Side}-${c.style}`, name: titleOf(c), n: c.n }; };

/** As a raid sets out. `wave` is the one that comes now. */
export function before(s: CommandIntel, wave: number, last = false): Taunt | null {
  const c = leader(s); if (!c) return null;
  return wave === 1 && TAUNTS[c.chief].hello ? say(c, 'hello') : say(c, last ? 'final' : 'start', wave);
}
/** What they could point at, most telling first: what stopped them, then what struck their scouts, then the side with less on it. */
export function sights(s: CommandIntel): Seen[] {
  const by = s.rival ? s.rival.by : s.intel?.fresh ? undefined : s.intel?.threat, c = s.scouted, out: Seen[] = [];
  if (by) { if (by !== 'walls') out.push(by); else if (c && c.wood + c.stone) out.push(c.stone > c.wood ? 'stone' : 'wood'); }
  for (const k of noticed(c)) out.push(k === 'bows' ? 'arrows' : k);
  if (c?.thin) out.push(c.thin);
  return [...new Set(out)];
}
export interface Outcome { /** the raid that is over */ wave: number; /** the bell held */ held: boolean; /** and that was the last wave */ done?: boolean; wrecked?: number; trolls?: number; /** who led it, if it was somebody else */ led?: number }
/** When it is over. `s` is what they know by now. They go through what they saw, so that the same castle does not get the same remark every time. */
export function after(s: CommandIntel, o: Outcome): Taunt | null {
  const c = leader(s); if (!c) return null;
  if (!o.held) return say(c, 'gloat');
  if (o.done) return say(c, 'beaten');
  if (o.led !== undefined && o.led !== c.n) return say(c, 'heir');
  // Something big that was just lost comes up on every other wave. Otherwise it would drown out the hints.
  const loss: TauntCue | null = o.trolls && TAUNTS[c.chief].troll ? 'troll' : o.wrecked ? 'wrecked' : null, seen = sights(s);
  if (loss && (o.wave % 2 === 0 || !seen.length)) return say(c, loss);
  return seen.length ? say(c, seen[(o.wave >> Number(!!loss)) % seen.length]) : say(c, 'start', o.wave);
}
/** The same two for a siege in Survival. */
export const beforeWave = (sv: SurvivalState) => before(sv, sv.wave, sv.wave === LAST_WAVE);
export function afterWave(sv: SurvivalState, seen: Pick<Outcome, 'trolls' | 'led'> = {}): Taunt | null {
  const h = sv.history.at(-1); return h ? after(sv, { wave: h.wave, held: h.won, done: h.won && h.wave === LAST_WAVE, wrecked: h.wrecked, ...seen }) : null;
}
/** The Long Siege never stops between raids, so they say one thing as each sets out: a boast before one, what they learned before the next. */
export const onTheRoad = (s: CommandIntel, wave: number, led?: number) => wave % 2 && led === undefined || wave < 2 ? before(s, wave) : after(s, { wave: wave - 1, held: true, led });
