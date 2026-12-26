// The detailed models, for when somebody stands alone and is looked at from very near. A battle never loads them.
import type { Group } from 'three';
import { loader } from './gltf.ts';

/** Set while the field guide shows a full model. */
export const closeup = { on: false };
/** Who has one, in public/campaign/detail/. People come from art/actors.mjs --cinematic, animals from scripts/pack-clips.mjs and scripts/pack-beasts.mjs
 * with --detail: the same sculpts as the light models, on the same joints. */
export const DETAILED: ReadonlySet<string> = new Set(['archer', 'axeman', 'bowman', 'captain', 'crew', 'crossbow', 'footman', 'goodwife', 'guard', 'knight', 'ladder', 'mason', 'orc', 'shield', 'torch', 'troll', 'villager',
  'griffinKnight', 'mountedArcher', 'pikeman', 'powderGoblin', 'reliefCavalry', 'siegeGiant', 'stealthGrappler', 'vanguard', 'demolitionist', 'warg',
  'bayHorse', 'dog', 'dornak', 'giantEagle', 'warhorse', 'wyvern', 'zombear']);
/** Weapons, shields and parts of engines that have one, in public/campaign/detail/kit/. Made by art/field-kit.mjs --detail. */
export const DETAILED_KIT: ReadonlySet<string> = new Set([
  'body_ladder',
  'engine_mangonel', 'engine_stand',
  'part_arm', 'part_limb', 'part_rock', 'part_tray',
  'person_axe', 'person_banner', 'person_bannerPole', 'person_boltCase', 'person_bow', 'person_brand', 'person_cape', 'person_club', 'person_hammer', 'person_heater', 'person_longsword', 'person_oilGear', 'person_quarrel', 'person_quiver', 'person_round', 'person_spear', 'person_sword', 'person_tower']);
/** Somebody who asked their browser to save data keeps the light ones. */
export const affordable = () => typeof navigator === 'undefined' || !(navigator as { connection?: { saveData?: boolean } }).connection?.saveData;

/** Swaps one model for its detailed one while it is drawn in a closeup, and back again afterwards. */
export class Closeup<M> {
  private light?: M; private asked = 0; private turn = 0; /** put on since the last picture, so nothing can have been drawn from it yet */ private fresh = false;
  private file: string; private o: { /** the model in use, once there is one */ now: () => M | undefined; make: (scene: Group) => M; wear: (m: M) => void; free: (m: M) => void };
  constructor(file: string, o: Closeup<M>['o']) { this.file = file; this.o = o; }
  /** Before every picture. drawn: whether it was in the last one. */
  tick(drawn: boolean) {
    drawn ||= this.fresh; this.fresh = false;
    if (closeup.on && drawn) { if (!this.asked && this.o.now() && affordable()) void this.fetch(this.asked = ++this.turn); }
    else if (this.asked) this.end();
  }
  private async fetch(mine: number) {
    try {
      const { scene } = await loader.loadAsync('/campaign/detail/' + this.file + '.glb'), fine = this.o.make(scene);
      if (this.asked !== mine) return this.o.free(fine);
      this.light = this.o.now(); this.o.wear(fine); this.fresh = true;
    } catch (error) { console.warn('Keeping the light model of ' + this.file, error); }
  }
  /** Back to the light one. The detailed one is let go. */
  end() {
    this.asked = 0; if (!this.light) return;
    const fine = this.o.now()!; this.o.wear(this.light); this.light = undefined; this.o.free(fine);
  }
}
