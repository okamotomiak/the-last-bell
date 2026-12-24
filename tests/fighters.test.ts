// The seven fighters whose moves come from recorded clips.
import test from 'node:test';
import assert from 'node:assert/strict';
import { indexOf } from '../src/game/recording.ts';
import { fighterScene } from '../src/game/view/fighterScene.ts';
import { cues } from '../src/game/view/folkCues.ts';
import { POSES } from '../src/game/view/folk-data.ts';
import { act } from '../src/game/view/folkPoses.ts';
import { Show } from '../src/game/view/show.ts';

const cueOf = (only: string, tick: number) => { const r = fighterScene(new Show({}), only).make(), b = r.bodies.find(b => b.kind === 'unit' && b.type === only.split('-')[0])!; cues(r, indexOf(r), b, tick); return act.cue; };
test('the fire raider bends down to what he sets alight, and swings his torch at people', () => {
  assert.equal(cueOf('torch-light', 100), 'light');
  assert.notEqual(cueOf('torch-work', 100), 'light');
});
test('each of the seven has his own stand or guard, walk, run and blow, but the bowmen, whose shot follows the mark', () => {
  for (const who of ['axeman', 'troll', 'footman', 'archer', 'bowman', 'torch', 'knight']) for (const what of ['Walk', 'Run']) assert.ok(POSES[`${who}.${what}`], `${who}.${what}`);
  for (const blow of ['axeman.Diagonal_Strike', 'axeman.Overhead_Chop', 'troll.Heavy_Chop', 'troll.Overhead_Split', 'footman.Cut', 'torch.Torch_Swing', 'torch.Set_Fire', 'knight.Cut']) assert.ok(POSES[blow], blow);
});
