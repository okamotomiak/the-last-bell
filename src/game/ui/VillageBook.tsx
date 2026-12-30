'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BASE, type Ledger } from '../../sim/village.ts';
import { label } from '../../sim/model.ts';
import { JOBS, levelOf, paceOf, RESERVE, SKILLS, TRAINING, type Job, type Memory,
  type Skill, type Trait, type Villager, type WorkRow } from '../../sim/villagers.ts';
import { humanName } from '../names.ts';
import { order, useGame } from '../store.ts';
import { villagerIndex, villagerSeed } from '../view/cast.ts';
import { B } from './bits.tsx';
import { BuildIcon, Icon } from './icons.tsx';
import { WorkArea } from './WorkArea.tsx';
import './villageBook.css';

const trades: Record<Job, string> = {
  farm: 'Farming', lumber: 'Woodcutting', quarry: 'Stonecutting', study: 'Research',
  healer: 'Healing', repair: 'Repairs', rescue: 'Rescue', militia: 'Militia',
};
const traits: Record<Trait, [string, string]> = {
  brave: ['Brave', 'Steps forward to defend the bell.'],
  handy: ['Handy', 'Mends damage 5% faster.'],
  curious: ['Curious', 'Works out ideas 5% faster.'],
  kind: ['Kind', 'Restores 5% more health at the healer.'],
  diligent: ['Diligent', 'Produces 5% more food, wood or stone.'],
};
const statuses: Record<NonNullable<WorkRow['job']>, string> = {
  ...trades, clear: 'Clearing a gate', hide: 'Taking shelter', train: 'Joining the guard',
  carry: 'Carrying goods', fire: 'Fighting fire', rest: 'Receiving first aid',
  rescue: 'Giving first aid', militia: 'Defending the bell',
};
const names = (key: string) => humanName({ id: key }) ?? label(key);
const activity = (row: WorkRow) => row.job ? statuses[row.job] : 'Waiting for work';

function Portrait({ who }: { who: string }) {
  // The two halves of the sheet follow the eight outfits on the field.
  // Use the original name key so a veteran always keeps the same face.
  const seed = villagerSeed(who);
  const index = villagerIndex(seed) + (seed >= .5 ? 8 : 0);
  return <i aria-hidden className="vb-face" style={{
    backgroundPosition: (index % 4 * 100 / 3) + '% ' + Math.floor(index / 4) * 100 / 3 + '%',
    transform: Math.floor(seed * 8) % 2 ? 'scaleX(-1)' : undefined,
  }} />;
}
function JobIcon({ job }: { job: Job }) {
  if (job === 'militia' || job === 'rescue') return <Icon n={job === 'militia' ? 'hold' : 'people'} size={24} />;
  return <BuildIcon n={job} size={26} />;
}
function story(m: Memory) {
  const skill = m.skill && trades[m.skill].toLowerCase();
  return ({
    settled: 'Helped found the village.', joined: 'Joined the village.',
    refugee: 'Found shelter here, already skilled in ' + skill + '.',
    learned: 'Gained a rank in ' + skill + '.', trained: 'Took up arms at the barracks.',
    returned: 'Returned to village work.', militia: 'Answered the call to defend the bell.',
    rescued: m.other ? names(m.other) + ' came to give first aid.' : 'Received first aid from a neighbour.',
    helped: m.other ? 'Gave first aid to ' + names(m.other) + '.' : 'Helped a wounded neighbour.',
    mended: m.other ? 'Mended ' + label(m.other) + '.' : 'Finished a repair.',
    hurt: 'Suffered a wound.', fell: 'Fell in the defence of the village.',
    fire: m.other ? 'Fought the fire at ' + label(m.other) + '.' : 'Joined the bucket line.',
  })[m.kind];
}
function Story({ person }: { person: Villager }) {
  const skills = SKILLS.filter(skill => person.experience[skill]);
  return <div className="vb-story">
    <h3>Skills</h3>
    {skills.length ? skills.map(skill => {
      const n = levelOf(person, skill), seconds = person.experience[skill]!;
      const bonus = Math.round((paceOf(person, skill) - 1) * 100);
      const next = TRAINING[n], last = TRAINING[n - 1] ?? 0;
      const progress = next ? Math.ceil(next - seconds) + ' s to rank ' + (n + 1) : 'Fully trained';
      return <div className="vb-skill" key={skill}>
        <JobIcon job={skill} /><b>{trades[skill]}</b>
        <span>{n ? 'Rank ' + n : 'Learning'}{bonus > 0 && ' · +' + bonus + '%'}</span>
        <progress aria-label={trades[skill]} aria-valuetext={progress} title={progress}
          value={next ? seconds - last : 1} max={next ? next - last : 1} />
      </div>;
    }) : <p>Skills grow with time spent working.</p>}
    <p className="vb-note">Three ranks, each worth 4% more work. The first comes after {TRAINING[0]} seconds on the job.</p>
    <h3>Village history</h3>
    <ol>{person.history.slice().reverse().map((m, i) => <li key={i}>
      <b>{m.wave ? 'Wave ' + m.wave : 'Founding'}</b>{story(m)}
    </li>)}</ol>
  </div>;
}
function Priorities({ row, person }: { row: WorkRow; person: Villager }) {
  return <>
    <div className="vb-head">
      <h3>Work priorities</h3>
      <button type="button" className="vb-reset" disabled={!Object.keys(person.priority).length}
        onClick={() => order({ type: 'autoWork', id: row.id })}>Reset to Auto</button>
    </div>
    <p className="vb-hint">Auto follows need and skill. Prefer puts this job first when there’s work.</p>
    {JOBS.map(job => {
      const skilled = (SKILLS as readonly Job[]).includes(job);
      const rank = skilled ? levelOf(person, job as Skill) : 0;
      return <div className="vb-job" key={job} data-doing={row.job === job}>
        <JobIcon job={job} /><b>{trades[job]}</b>
        {skilled && <div className="vb-rank" title={'Skill rank ' + rank + ' of 3'} role="img" aria-label={'Rank ' + rank + ' of 3'}>
          {[1, 2, 3].map(n => <i key={n} data-earned={n <= rank} />)}
        </div>}
        <div className="vb-options" role="group" aria-label={trades[job]}>
          {(['prefer', 'auto', 'never'] as const).map(value =>
            <button type="button" key={value} data-value={value} aria-pressed={(person.priority[job] ?? 'auto') === value}
              onClick={() => order({ type: 'priority', id: row.id, job, value })}>
              {value === 'prefer' ? 'Prefer' : value === 'auto' ? 'Auto' : 'Never'}
            </button>)}
        </div>
      </div>;
    })}
  </>;
}

interface Profile { selected?: string; history: boolean }
function People({ L, profile, show }: { L: Ledger; profile: Profile; show: (profile: Profile) => void }) {
  const { selected, history } = profile;
  const rows = L.roster, lost = (L.fallen ?? []).slice().reverse();
  const choose = (id: string) => show({ selected: id, history: false });
  const row = rows.find(r => r.id === selected) ?? (selected && lost.includes(selected) ? undefined : rows[0]);
  const key = row?.key ?? selected ?? lost[0];
  const person = L.folk?.[key];
  if (!person) return <p>No villagers are here yet. Keep food and a free bed for the next arrival.</p>;
  const [trait, text] = traits[person.trait];
  const list = [...rows.map(r => ({ id: r.id, key: r.key, status: activity(r) })),
    ...lost.map(id => ({ id, key: id, status: 'Fallen' }))];
  return <div className="vb-people">
    <div className="vb-roster" aria-label="Villagers">
      <h3>{L.villagers} {L.villagers === 1 ? 'villager' : 'villagers'} · {L.idle} idle</h3>
      {list.map(r => <button type="button" key={r.id} data-fallen={r.status === 'Fallen'}
        aria-pressed={key === r.key} onClick={() => choose(r.id)}>
        <Portrait who={r.key}/><span><b>{names(r.key)}</b><small>{r.status}</small></span>
      </button>)}
    </div>
    <section className="vb-person">
      <div className="vb-profile">
        <Portrait who={key}/>
        <div>
          <h2>{names(key)}</h2>
          <select aria-label="Choose a villager" value={row?.id ?? key} onChange={e => choose(e.target.value)}>
            {list.map(r => <option key={r.id} value={r.id}>{names(r.key)} · {r.status}</option>)}
          </select>
          <p><b>{trait}</b> · {text}</p>
          <small>{row ? row.site ? label(row.site) : activity(row) : 'Fallen'}</small>
        </div>
        {row && <button type="button" className="btn" aria-pressed={history} onClick={() => show({ selected: row.id, history: !history })}>
          <Icon n={history ? 'hammer' : 'scroll'} size={19}/>{history ? 'Work' : 'History'}
        </button>}
      </div>
      {history || !row ? <Story person={person}/> : <Priorities row={row} person={person}/>}
    </section>
  </div>;
}

function Rule({ icon, title, children, hint }: { icon: string; title: string; children: ReactNode; hint: string }) {
  return <section className="vb-rule">
    <Icon n={icon} size={40} />
    <div><h3>{title}</h3><p>{hint}</p></div>
    <div role="group" aria-label={title} className="vb-choices">{children}</div>
  </section>;
}
function Orders({ L, meet }: { L: Ledger; meet: (id: string) => void }) {
  const [offered] = useState(L.guest);
  const newcomer = offered && !L.guest && L.roster.find(r => {
    const first = L.folk?.[r.key]?.history[0];
    return first?.kind === 'refugee' && first.wave === L.wave;
  });
  const alarm = L.alarm ?? 'auto', refugees = L.refugees ?? 'auto';
  const away = L.roster.filter(r => r.job === 'militia').length;
  const guest = L.guest && (L.hiding || L.fighting ? 'Wait for the all clear' :
    L.people >= L.room ? 'A bed is needed' : L.stock.food < BASE.grow ? 'More food needed' : '');
  return <div className="vb-rules">
    {offered && newcomer && <div className="vb-guest">
      <Portrait who={newcomer.key} />
      <div role="status"><b>{names(newcomer.key)} joined the village.</b>
        <p>{trades[offered]} · Rank 1 · {BASE.grow} food spent</p></div>
      <button type="button" className="btn" onClick={() => meet(newcomer.id)}>View history</button>
    </div>}
    {L.guest && <div className="vb-guest">
      <BuildIcon n={L.guest} size={42} />
      <div><b>A refugee skilled in {trades[L.guest].toLowerCase()} seeks shelter.</b>
        <p>{guest || 'One bed and ' + BASE.grow + ' food'} · Waits until the next wave.</p></div>
      <button type="button" className="btn go" disabled={!!guest} onClick={() => order({ type: 'admit', accept: true })}>Welcome</button>
      <button type="button" className="btn" onClick={() => order({ type: 'admit', accept: false })}>Decline</button>
    </div>}
    <Rule icon="bell" title="Village alarm" hint={alarm === 'shelter'
      ? 'Everybody takes cover. Work and training pause until you lift the alarm.'
      : (alarm === 'rally' ? 'Up to three volunteers guard the bell until you stand them down.' :
        'Take cover when raiders get in. One or two volunteers defend the bell if raiders reach it.') +
        (away ? ' On watch · ' + away : '')}>
      {(['auto', 'shelter', 'rally'] as const).map(mode =>
        <button type="button" className="btn" key={mode} aria-pressed={alarm === mode}
          onClick={() => order({ type: 'alarm', mode })}>
          {mode === 'auto' ? 'Auto' : mode === 'shelter' ? 'Shelter' : 'Rally'}
        </button>)}
    </Rule>
    <Rule icon="repair" title="Maintenance" hint={L.upkeep === false
      ? 'Only repairs you order are started. Paid repairs will be finished.'
      : 'Between raids, spare hands mend one structure at a time at the usual cost. They leave at least ' +
        RESERVE.wood + ' wood and ' + RESERVE.stone + ' stone in store.'}>
      {[true, false].map(on => <button type="button" key={String(on)} className="btn"
        aria-pressed={(L.upkeep !== false) === on}
        onClick={() => order({ type: 'upkeep', on })}>{on ? 'Auto' : 'Manual'}</button>)}
    </Rule>
    <Rule icon="house" title="Refugees" hint={refugees === 'auto'
      ? 'Welcome a skilled refugee when there’s a free bed and ' + BASE.grow + ' food to spare. Keep ' + RESERVE.food + ' food in reserve.'
      : refugees === 'ask' ? 'Decide here when someone arrives. Hold a bed and ' + BASE.grow + ' food for them until the next wave.'
        : 'Turn away refugees. Ordinary villagers can still move in.'}>
      {(['auto', 'ask', 'closed'] as const).map(mode =>
        <button type="button" className="btn" key={mode} aria-pressed={refugees === mode}
          onClick={() => order({ type: 'refugees', mode })}>
          {mode === 'auto' ? 'Auto' : mode === 'ask' ? 'Ask' : 'Closed'}
        </button>)}
    </Rule>
  </div>;
}

const pages = ['People', 'Orders', 'Work area'] as const;
function Book({ initial, L, close }: { initial?: string; L: Ledger; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [profile, show] = useState<Profile>({ selected: initial, history: false });
  const [page, turn] = useState<typeof pages[number]>(!initial && L.guest ? 'Orders' : 'People');
  const meet = (id: string) => { show({ selected: id, history: true }); turn('People'); };
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return createPortal(<dialog ref={ref} className="village-book panel vellum" aria-label="Village"
    onKeyDown={e => e.stopPropagation()} onCancel={e => { e.preventDefault(); close(); }}>
    <header>
      <img alt="" src="/woodcuts/long-siege.webp" width={46} height={46}/>
      <h2>Village</h2>
      <nav aria-label="Village pages">
        {pages.map((name, i) => <button type="button" className="btn" key={name} aria-pressed={page === name}
          onClick={() => turn(name)}><Icon n={['people', 'bell', 'target'][i]} size={19} />{name}{i === 1 && L.guest && <span aria-hidden> •</span>}</button>)}
      </nav>
      <B n="close" label="Close village" go={close}/>
    </header>
    <div className="vb-sheet" key={page}>
      {page === 'People' ? <People L={L} profile={profile} show={show}/> :
        page === 'Orders' ? <Orders L={L} meet={meet}/> : <WorkArea L={L}/>}
    </div>
  </dialog>, document.body);
}

/** Open either at the population counter or on a particular person's card. */
export function VillageButton({ L, initial }: { L: Ledger; initial?: string }) {
  const [open, show] = useState(false);
  const resume = useRef(false);
  const launch = () => {
    const g = useGame.getState();
    resume.current = g.playing;
    if (g.playing) g.set({ playing: false });
    show(true);
  };
  const close = () => {
    show(false);
    if (resume.current) useGame.getState().set({ playing: true });
  };
  const status = L.guest ? 'Refugee' : L.alarm === 'rally' ? 'Rally' : L.hiding ? 'Sheltering' :
    L.idle ? L.idle + ' idle' : '';
  const title = L.villagers + ' villagers, ' + L.people + ' of ' + L.room + ' places. ' +
    (status ? status + '. ' : '') + 'Work priorities, orders and work area.';
  return <>
    {initial ? <button type="button" className="btn vb-open" onClick={launch}><Icon n="hammer" size={20}/>Work priorities</button>
    : <button type="button" className="btn vb-open" data-guest={!!L.guest} onClick={launch} aria-label={'Village · ' + title} title={title}>
      <Icon n="villager" size={21}/><span className="vb-word">Village</span>
      <b className={'num' + (L.people >= L.room ? ' warm' : '')}>{L.people}/{L.room}</b>
      {status && <small className="warm">{status}</small>}
    </button>}
    {open && <Book initial={initial} L={L} close={close}/>}
  </>;
}
