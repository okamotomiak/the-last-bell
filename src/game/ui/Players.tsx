'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { addPlayer, dropPlayer, load, me, playAs, players, renamePlayer, type Player } from '../storage.ts';
import { CHALLENGES } from '../../sim/scenarios.ts';
import { useGame, type State } from '../store.ts';
import { B, Dialog } from './bits.tsx';

/** Who is playing. Each player has their own castles, trap plans, campaign, stars, scores and settings. */
export function Players({ close }: { close: () => void }) {
  const [list, setList] = useState<(Player & { stars: number })[]>([]), [sure, setSure] = useState(''), [naming, setNaming] = useState<string | null>(null), [busy, setBusy] = useState(false), ok = useGame(s => s.storageOk);
  const read = async () => setList(await Promise.all((await players()).map(async p => { const got = await load<State['progress']>('progress', p.id); return { ...p, stars: CHALLENGES.reduce((n, id) => n + (got?.[id]?.stars ?? 0), 0) }; })));
  useEffect(() => { void read(); }, []);
  const name = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); return String(new FormData(e.currentTarget).get('name')).trim().slice(0, 24); };
  const during = (f: Promise<unknown>) => { setBusy(true); void f.then(read).finally(() => { setBusy(false); setSure(''); setNaming(null); }); };
  return (
    <Dialog title="Who is playing?" close={close}><p className="dim">Each player has their own castles, trap plans, campaign, stars, scores and settings.</p>
      {!ok && <p className="warn">The game is not saving, so players cannot be kept.</p>}
      <ol className="slots">{list.map(p => <li key={p.id}>
        {naming === p.id ? <form className="save-map" onSubmit={e => { const n = name(e); if (n) during(renamePlayer(p.id, n)); }}><input name="name" defaultValue={p.name} maxLength={24} autoFocus aria-label={`New name for ${p.name}`} /><button className="btn go" disabled={busy}>Rename</button><button type="button" className="btn" onClick={() => setNaming(null)}>Cancel</button></form>
          : <div className="about"><b>{p.name}</b><small>{p.id === me ? 'Playing now · ' : ''}{p.stars} of {CHALLENGES.length * 3} challenge stars</small></div>}
        {sure && sure === p.id ? <div role="alert"><small>Delete {p.name} and all their saves? It cannot be undone.</small><button type="button" className="btn danger" disabled={busy} onClick={() => during(dropPlayer(p.id))}>Delete</button><button type="button" className="btn" autoFocus onClick={() => setSure('')}>Cancel</button></div>
          : naming !== p.id && <div>{p.id !== me && <button type="button" className="btn go" disabled={busy} aria-label={`Play as ${p.name}`} onClick={() => { setBusy(true); void playAs(p.id); }}>Play</button>}<button type="button" className="btn" disabled={busy} aria-label={`Rename ${p.name}`} onClick={() => setNaming(p.id)}>Rename</button>{p.id && p.id !== me && <B n="erase" className="delete-draft" label={`Delete ${p.name}`} go={() => setSure(p.id)} />}</div>}
      </li>)}</ol>
      <form className="save-map" onSubmit={e => { const n = name(e); if (n) during(addPlayer(n)); }}><input name="name" placeholder="Name" maxLength={24} required aria-label="Name for a new player" /><button className="btn go" disabled={busy || !ok}>Add and play</button></form>
    </Dialog>
  );
}
