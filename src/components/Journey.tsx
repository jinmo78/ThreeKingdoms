// 천하 유람 — 갈림길을 고르며 부대를 키우는 한 판짜리 모험 (시험판)
import { Crown, Flag, RotateCcw, Swords } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { GENERAL_MAP } from '../data/generals';
import { BOSSES, EVENT_MAP, RELIC_MAP, START_PACKS, type RewardTag } from '../data/journey';
import { EFFECT_LABEL, FACTION, TROOP, troopMatchup } from '../data/meta';
import {
  answerEvent, BOSS_STEP, choosePack, draft, ELITE_STEP, foeProfile, PARTY_MAX, partyProfile, previewJoin, reroll, setCommander,
  SKIP_HEAL, skipDraft, STEPS, takeRelic, takeRoad, type Road, type Run,
} from '../engine/journey';
import type { UnitProfile } from '../engine/unit';
import { useGame } from '../store/gameStore';
import { useJourney } from '../store/journeyStore';
import type { Faction, GeneralDef, Troop } from '../types';
import { Desk, type Slip } from './Desk';
import { GeneralToken, RarityBadge } from './General';
import { PcTabs } from './PcShell';
import { Bar, Btn, cn, Modal, useLandscape, usePc } from './ui';

const HOT = 'bg-[#8e2a22] text-[#FFF6E4]';
const signed = (n: number) => `${n >= 0 ? '+' : ''}${Math.round(n * 100)}%`;
const bossOf = (run: Run) => BOSSES.find((b) => b.id === run.boss)!;

function rewardText(tag: RewardTag): { emoji: ReactNode; label: string } {
  if (tag === 'relic') return { emoji: '🎁', label: '보물' };
  if (tag === 'train') return { emoji: '💪', label: '수련' };
  if (tag === 'bond') return { emoji: '🤝', label: '인연 장수' };
  if (tag.startsWith('f:')) {
    const f = FACTION[tag.slice(2) as Faction];
    return { emoji: <span className={cn('inline-flex h-7 w-7 items-center justify-center rounded text-base text-white pc:h-11 pc:w-11 pc:text-2xl', f.bg)}>{f.label}</span>, label: `${f.full} 장수` };
  }
  const t = TROOP[tag.slice(2) as Troop];
  return { emoji: t.emoji, label: `${t.label} 장수` };
}
const ROAD: Record<Road['kind'], { name: string; tone: string }> = {
  battle: { name: '전투', tone: 'bg-stone-800 text-stone-200' },
  elite: { name: '강적', tone: HOT },
  boss: { name: '결전', tone: HOT },
  rest: { name: '주둔', tone: 'bg-emerald-950 text-emerald-300' },
  event: { name: '사건', tone: 'bg-stone-800 text-violet-300' },
};

/** 고를 수 있는 카드. 폰 세로는 한 줄씩, 넓은 화면은 세 장이 나란히 */
function Card({ onClick, children, hot, label }: { onClick: () => void; children: ReactNode; hot?: boolean; label: string }) {
  return (
    <button
      type="button" onClick={onClick} aria-label={label}
      className={cn(
        'flex w-full min-w-0 flex-col gap-1.5 rounded-xl border-2 bg-stone-900 p-2.5 text-left transition-transform hover:-translate-y-0.5 active:scale-[0.98] land:gap-1 land:p-2 pc:min-h-72 pc:gap-3 pc:p-5',
        hot ? 'border-red-700' : 'border-stone-700 hover:border-amber-400',
      )}
    >
      {children}
    </button>
  );
}
const Chip = ({ children, tone = 'bg-stone-800 text-stone-200' }: { children: ReactNode; tone?: string }) => (
  <span className={cn('whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-bold', tone)}>{children}</span>
);

export function Journey({ slips }: { slips?: Slip[] }) {
  const run = useJourney((s) => s.run);
  const best = useJourney((s) => s.best);
  const play = useJourney((s) => s.play);
  const restart = useJourney((s) => s.restart);
  const showBattle = useGame((s) => s.showBattle);
  const land = useLandscape();
  const pc = usePc();
  /** 자리가 꽉 찼을 때 새로 들일 장수 */
  const [swap, setSwap] = useState<string | null>(null);
  const [bag, setBag] = useState(false);
  const [quit, setQuit] = useState(false);
  const me = useMemo(() => (run.party.length ? partyProfile(run) : null), [run]);

  const go = (index: number) => {
    const r = takeRoad(run, index);
    play(r.run);
    if (!r.battle || !r.road?.foe) return;
    const { road } = r;
    showBattle({
      mode: 'journey',
      title: road.kind === 'boss' ? `결전 · ${bossOf(run).name}` : `유람 ${run.step + 1}/${STEPS} · ${ROAD[road.kind].name}`,
      subtitle: road.reward ? `보상 ${rewardText(road.reward).label}` : '',
      enemies: [road.foe!], result: r.battle, reward: null, journeyHp: r.run.hp,
    });
  };
  const take = (id: string) => {
    if (run.party.length >= PARTY_MAX) setSwap(id);
    else play(draft(run, id));
  };

  const status = me && run.phase !== 'over' && (
    <div className="rounded-xl border border-stone-700 bg-stone-900/80 p-2.5 land:p-1.5 pc:p-4">
      <div className="flex items-center gap-2 text-xs font-bold pc:text-base">
        <span className="shrink-0">병력</span>
        <Bar value={run.hp} max={1} className="h-2.5 min-w-8 flex-1" color={run.hp > 0.5 ? 'bg-emerald-500' : run.hp > 0.25 ? 'bg-amber-500' : 'bg-red-500'} />
        <span className="tabular shrink-0">{Math.round(run.hp * 100)}%</span>
        <span className="shrink-0 text-stone-300">Lv.{run.level}</span>
      </div>
      <div className="mt-2 grid grid-cols-6 gap-1.5 land:mt-1 land:grid-cols-3 land:gap-1 pc:mt-4 pc:grid-cols-3 pc:gap-3">
        {Array.from({ length: PARTY_MAX }, (_, i) => {
          const id = run.party[i];
          if (!id) return <div key={i} className="aspect-square rounded-xl border-2 border-dashed border-stone-700" />;
          const g = GENERAL_MAP[id];
          return (
            <button
              key={i} type="button" disabled={i === 0} onClick={() => play(setCommander(run, id))}
              aria-label={i === 0 ? `${g.name} 주장` : `${g.name} 주장으로`} className="relative min-w-0"
            >
              <GeneralToken def={g} size="fill" />
              {i === 0 && <Crown size={16} className="absolute -left-1 -top-1.5 rounded-full bg-[#241B15] p-0.5 text-[#E2B866]" />}
              <span className="absolute inset-x-0 bottom-0 truncate rounded-b-xl bg-black/70 px-0.5 text-center text-[10px] font-bold leading-4 text-[#FFF6E4]">{TROOP[g.troop].emoji}{g.name}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1 land:mt-1">
        <Chip tone="bg-amber-500/20 text-amber-200">전투력 {me.power.toLocaleString()}</Chip>
        {run.relics.length > 0 && (
          <button type="button" onClick={() => setBag(true)} aria-label="보물 보기" className="min-h-7 rounded bg-stone-800 px-2 text-sm leading-none">
            {run.relics.map((r) => RELIC_MAP[r].emoji).join(' ')}
          </button>
        )}
        {!land && me.synergy.list.map((s) => <Chip key={s.key} tone="bg-emerald-950 text-emerald-300">{s.label}</Chip>)}
      </div>
    </div>
  );

  const track = (
    <div className="flex items-center gap-1 land:gap-0.5" aria-label={`${run.step + 1}/${STEPS} 걸음`}>
      {Array.from({ length: STEPS }, (_, i) => (
        <span key={i} className={cn(
          'flex h-6 min-w-0 flex-1 items-center justify-center rounded text-[11px] font-black land:h-5 pc:h-9 pc:text-sm',
          i < run.step ? 'bg-stone-700 text-stone-100' : i === run.step && run.phase !== 'start' ? 'bg-amber-400 text-[#241B15]' : 'bg-stone-800 text-stone-400',
        )}>
          {i === BOSS_STEP ? '👑' : i === ELITE_STEP ? '👹' : i + 1}
        </span>
      ))}
    </div>
  );

  let title: ReactNode;
  let body: ReactNode;
  let foot: ReactNode = null;
  const boss = bossOf(run);
  const grid = 'grid gap-2 land:grid-cols-3 land:gap-1.5 pc:grid-cols-3 pc:gap-4';
  const lone = 'mx-auto grid w-full land:max-w-xs pc:max-w-md';

  if (run.phase === 'start') {
    title = '함께 떠날 부대';
    body = (
      <div className={grid}>
        {run.packs.map((pid) => {
          const p = START_PACKS.find((x) => x.id === pid)!;
          const relic = RELIC_MAP[p.relic];
          return (
            <Card key={pid} label={`${p.name} 고르기`} onClick={() => play(choosePack(run, pid))}>
              <span className="font-serif text-lg font-black land:text-base pc:text-2xl">{p.name}</span>
              <span className="flex gap-1.5">
                {p.members.map((m) => (
                  <span key={m} className="w-12 text-center land:w-11 pc:w-20">
                    <GeneralToken def={GENERAL_MAP[m]} size="fill" />
                    <span className="block truncate text-[11px] font-bold">{TROOP[GENERAL_MAP[m].troop].emoji}{GENERAL_MAP[m].name}</span>
                  </span>
                ))}
              </span>
              <span className="text-xs font-bold text-amber-200">{relic.emoji} {relic.name} <span className="font-semibold text-stone-300">{relic.desc}</span></span>
            </Card>
          );
        })}
      </div>
    );
    foot = best.tier > 0 && (
      <div className="flex items-center justify-center gap-2 text-sm font-bold">
        <Btn size="sm" variant="ghost" disabled={run.tier <= 0} onClick={() => restart(run.tier - 1)}>−</Btn>
        천명 {run.tier}단계
        <Btn size="sm" variant="ghost" disabled={run.tier >= best.tier} onClick={() => restart(run.tier + 1)}>+</Btn>
      </div>
    );
  } else if (run.phase === 'road') {
    title = run.step === BOSS_STEP ? '마지막 싸움' : run.step === ELITE_STEP ? '강적의 길목' : '갈림길';
    body = (
      <div className={run.roads.length === 1 ? lone : grid}>
        {run.roads.map((r, i) => <RoadCard key={i} road={r} run={run} me={me!} onClick={() => go(i)} />)}
      </div>
    );
  } else if (run.phase === 'draft') {
    title = swap ? `${GENERAL_MAP[swap].name} 대신 떠날 장수` : '장수 영입';
    body = swap ? (
      <div className="grid grid-cols-3 gap-2 land:grid-cols-6 pc:grid-cols-6 pc:gap-4">
        {run.party.map((out) => {
          const pv = previewJoin(run, swap, out);
          return (
            <button key={out} type="button" onClick={() => { setSwap(null); play(draft(run, swap, out)); }}
              className="min-w-0 rounded-xl border-2 border-stone-700 bg-stone-900 p-2 text-center hover:border-amber-400">
              <GeneralToken def={GENERAL_MAP[out]} size="fill" />
              <span className="mt-1 block truncate text-xs font-bold">{GENERAL_MAP[out].name}</span>
              <span className={cn('tabular text-sm font-black', pv.gain >= 0 ? 'text-emerald-300' : 'text-red-300')}>{signed(pv.gain)}</span>
            </button>
          );
        })}
      </div>
    ) : (
      <div className={grid}>{run.options.map((id) => <DraftCard key={id} run={run} def={GENERAL_MAP[id]} onClick={() => take(id)} />)}</div>
    );
    foot = (
      <div className="flex flex-wrap justify-center gap-2">
        {swap ? <Btn size="sm" variant="ghost" onClick={() => setSwap(null)}>다른 장수 보기</Btn> : (
          <>
            <Btn size="sm" variant="ghost" disabled={run.rerolls < 1} onClick={() => play(reroll(run))}><RotateCcw size={13} /> 다시 뽑기 {run.rerolls}</Btn>
            <Btn size="sm" variant="ghost" onClick={() => play(skipDraft(run))}>보내고 휴식 · 병력 +{Math.round(SKIP_HEAL * 100)}%</Btn>
          </>
        )}
      </div>
    );
  } else if (run.phase === 'relic') {
    title = '보물 하나';
    body = (
      <div className={grid}>
        {run.options.map((id) => {
          const r = RELIC_MAP[id];
          const gain = partyProfile({ ...run, relics: [...run.relics, id] }).power / me!.power - 1;
          return (
            <Card key={id} label={`${r.name} 고르기`} onClick={() => play(takeRelic(run, id))}>
              <span className="flex items-center gap-2 font-serif text-lg font-black pc:flex-col pc:items-start pc:text-2xl"><span className="text-2xl pc:text-5xl">{r.emoji}</span>{r.name}</span>
              <span className="text-sm font-semibold text-stone-200 land:text-xs pc:text-base">{r.desc}</span>
              {Math.abs(gain) >= 0.005 && <span className="mt-auto text-xs font-black text-emerald-300 pc:text-base">지금 전투력 {signed(gain)}</span>}
            </Card>
          );
        })}
      </div>
    );
  } else if (run.phase === 'event') {
    const e = EVENT_MAP[run.event];
    title = <>{e.emoji} {e.title}</>;
    body = (
      <div className="space-y-3 land:space-y-1.5">
        <p className="font-serif text-base font-bold text-stone-200 land:text-sm pc:text-xl">{e.text}</p>
        <div className="grid gap-2 land:grid-cols-2 pc:grid-cols-2 pc:gap-4">
          {e.choices.map((c, i) => (
            <Card key={c.label} label={c.label} onClick={() => play(answerEvent(run, i))}>
              <span className="font-serif text-lg font-black pc:text-2xl">{c.label}</span>
              <span className="text-sm font-bold text-amber-200 pc:text-base">{c.note}</span>
            </Card>
          ))}
        </div>
      </div>
    );
  } else {
    title = run.won ? '천하에 이름을 떨치다' : '여정의 끝';
    body = (
      <div className="space-y-3 text-center land:space-y-1.5">
        <div className={cn('font-serif text-3xl font-black land:text-xl pc:text-5xl', run.won ? 'text-amber-200' : 'text-stone-300')}>{run.won ? `${boss.name} 격파` : `${run.step + 1}번째 걸음`}</div>
        <div className="flex flex-wrap justify-center gap-1.5">{run.party.map((id) => <span key={id} className="w-12 land:w-10 pc:w-20"><GeneralToken def={GENERAL_MAP[id]} size="fill" /><span className="block truncate text-[11px] font-bold">{GENERAL_MAP[id].name}</span></span>)}</div>
        <div className="text-xl">{run.relics.map((r) => RELIC_MAP[r].emoji).join(' ')}</div>
        <div className="flex flex-wrap justify-center gap-1.5">{me?.synergy.list.map((s) => <Chip key={s.key} tone="bg-emerald-950 text-emerald-300">{s.label}</Chip>)}</div>
        <Btn size="lg" onClick={() => restart(run.won ? undefined : run.tier)}><Flag size={16} /> {run.won ? `천명 ${best.tier}단계로` : '다시 떠나기'}</Btn>
      </div>
    );
  }

  const main = (
    <div className="min-w-0 space-y-2.5 land:space-y-1.5 pc:space-y-4">
      <div className="flex min-h-8 items-center justify-between gap-2 land:min-h-6">
        <h3 className="shrink-0 font-serif text-xl font-black land:text-base pc:text-3xl">{title}</h3>
        {run.note && run.phase !== 'over' && <span key={run.step + run.phase} role="status" className={cn('animate-pop-in min-w-0 truncate rounded-full px-2.5 py-1 text-xs font-black land:py-0.5 pc:text-base', run.note.startsWith('실패') ? HOT : 'bg-emerald-950 text-emerald-300')}>{run.note}</span>}
      </div>
      {body}
      {foot}
    </div>
  );
  const goal = (
    <div className="flex items-center gap-2 text-xs font-bold pc:text-base">
      <GeneralToken def={GENERAL_MAP[boss.members[0]]} size="xs" />
      <span className="min-w-0 flex-1 truncate">마지막 적 {boss.name} {TROOP[GENERAL_MAP[boss.members[0]].troop].emoji}{run.tier > 0 && ` · 천명 ${run.tier}`}</span>
      <span className="shrink-0 text-stone-300">{best.clears > 0 ? `완주 ${best.clears}회` : best.step > 0 ? `최고 ${best.step}걸음` : '첫 유람'}</span>
      {run.phase !== 'start' && run.phase !== 'over' && <button type="button" onClick={() => setQuit(true)} className="min-h-8 shrink-0 rounded px-1.5 text-stone-300 underline underline-offset-2">포기</button>}
    </div>
  );
  const dialogs = (
    <>
      {bag && (
        <Modal onClose={() => setBag(false)}>
          <h3 className="mb-3 font-serif text-xl font-black">보물</h3>
          <ul className="space-y-2">{run.relics.map((r) => <li key={r} className="flex gap-2 text-sm"><span className="text-xl">{RELIC_MAP[r].emoji}</span><span><b>{RELIC_MAP[r].name}</b><br />{RELIC_MAP[r].desc}</span></li>)}</ul>
        </Modal>
      )}
      {quit && (
        <Modal onClose={() => setQuit(false)}>
          <h3 className="mb-3 font-serif text-xl font-black">이번 유람 포기</h3>
          <div className="flex gap-2"><Btn onClick={() => { setQuit(false); setSwap(null); restart(run.tier); }}>포기</Btn><Btn variant="ghost" onClick={() => setQuit(false)}>계속</Btn></div>
        </Modal>
      )}
    </>
  );

  if (land) {
    return (
      <div className="grid h-full min-h-0 grid-cols-[10.5rem_minmax(0,1fr)] gap-2 overflow-hidden">
        <div className="min-h-0 space-y-1.5 overflow-y-auto">{track}{status || <p className="rounded-xl bg-stone-900/80 p-2 text-xs font-bold">9걸음 · 한 번 지면 끝</p>}</div>
        <div className="min-h-0 space-y-1.5 overflow-y-auto">{goal}{main}</div>
        {dialogs}
      </div>
    );
  }
  if (pc) {
    return (
      <div className="pc-page">
        {slips && <PcTabs slips={slips} />}
        <div className="grid min-h-0 flex-1 grid-cols-[21rem_minmax(0,1fr)] gap-4">
          <div className="pc-panel min-h-0 space-y-4 overflow-y-auto p-4">{goal}{status || <p className="text-base font-bold text-stone-300">9걸음 · 한 번 지면 끝<br />길마다 보상이 보임</p>}</div>
          <div className="pc-panel flex min-h-0 flex-col gap-5 overflow-y-auto p-6">{track}<div className="my-auto">{main}</div></div>
        </div>
        {dialogs}
      </div>
    );
  }
  return (
    <Desk title="천하 유람" hanja="天下遊覽" slips={slips} seal="遊覽">
      <div className="space-y-2.5">{goal}{track}{status}{main}</div>
      {dialogs}
    </Desk>
  );
}

function RoadCard({ road, run, me, onClick }: { road: Road; run: Run; me: UnitProfile; onClick: () => void }) {
  const kind = ROAD[road.kind];
  if (!road.foe) {
    const rest = road.kind === 'rest';
    return (
      <Card label={rest ? '주둔' : '사건'} onClick={onClick}>
        <span className="flex items-center gap-2 font-serif text-lg font-black pc:text-2xl"><span className="text-2xl pc:text-4xl">{rest ? '🏕️' : '❓'}</span>{rest ? '주둔' : '낯선 기척'}</span>
        <span><Chip tone={kind.tone}>싸움 없음</Chip></span>
        <span className="text-sm font-bold text-stone-300 land:text-xs">{rest ? '병력 +40% · 전원 Lv +1' : '무엇이 기다릴지 모름'}</span>
      </Card>
    );
  }
  const foe = foeProfile(road.foe);
  const ratio = (me.power * (0.35 + 0.65 * run.hp)) / (foe.power * (0.35 + 0.65 * run.nextFoe));
  const verdict = ratio >= 1.3 ? ['우세', 'bg-emerald-950 text-emerald-300'] : ratio >= 0.95 ? ['접전', 'bg-amber-500/20 text-amber-200'] : ['위험', HOT];
  const match = troopMatchup(me.troop, foe.troop);
  const reward = road.reward && rewardText(road.reward);
  return (
    <Card label={`${kind.name} ${reward?.label ?? ''}`} onClick={onClick} hot={road.kind !== 'battle'}>
      <span className="flex items-center gap-2 font-serif text-lg font-black land:text-base pc:text-2xl">
        <span className="text-2xl leading-none land:text-xl pc:text-4xl">{reward?.emoji ?? '👑'}</span>
        <span className="min-w-0 flex-1 truncate">{reward ? `${reward.label}${road.kind === 'elite' && road.reward !== 'relic' ? ' ★' : ''}` : bossOf(run).name}</span>
      </span>
      {/* 폰 세로는 적과 딱지를 한 줄에 놓아 세 길이 한눈에 들어오게 한다 */}
      <span className="flex min-w-0 items-center gap-2 land:flex-col land:items-stretch land:gap-1 pc:flex-col pc:items-stretch pc:gap-3">
      <span className="flex min-w-0 flex-1 items-center gap-2">
        <span className="w-7 shrink-0 land:w-9 pc:w-20"><GeneralToken def={foe.members[0]!.def} size="fill" /></span>
        <span className="min-w-0 truncate text-sm font-bold land:text-xs pc:text-lg">{TROOP[foe.troop].emoji} {foe.name.replace(/ 부대$/, '')}</span>
      </span>
      <span className="flex flex-wrap justify-end gap-1 land:justify-start pc:justify-start">
        <Chip tone={kind.tone}>{kind.name}</Chip>
        <Chip tone={verdict[1]}>{verdict[0]}</Chip>
        {match !== 'even' && <Chip tone={match === 'adv' ? 'bg-emerald-950 text-emerald-300' : 'bg-red-950 text-red-300'}>상성 {match === 'adv' ? '유리' : '불리'}</Chip>}
        {run.nextFoe < 1 && <Chip tone="bg-emerald-950 text-emerald-300">적 병력 {Math.round(run.nextFoe * 100)}%</Chip>}
      </span>
      </span>
      {!reward && <span className="mt-1 flex items-center gap-1 text-sm font-black text-red-300"><Swords size={15} /> 결전 시작</span>}
    </Card>
  );
}

function DraftCard({ run, def, onClick }: { run: Run; def: GeneralDef; onClick: () => void }) {
  const full = run.party.length >= PARTY_MAX;
  // 자리가 없으면 가장 이득인 교체를 보여 준다
  const pv = useMemo(() => (full
    ? run.party.map((out) => previewJoin(run, def.id, out)).sort((a, b) => b.gain - a.gain)[0]
    : previewJoin(run, def.id)), [run, def, full]);
  // 아직 발동하지 않았지만 우리 부대와 이어진 인연
  const mates = def.bonds.map((b) => ({ b, n: run.party.filter((id) => GENERAL_MAP[id].bonds.includes(b)).length })).filter((x) => x.n > 0 && !pv.gained.some((g) => g.startsWith(x.b)));
  return (
    <Card label={`${def.name} 영입`} onClick={onClick}>
      <span className="flex min-w-0 items-center gap-2.5 pc:flex-col pc:items-start">
        <span className="w-14 shrink-0 land:w-11 pc:w-28"><GeneralToken def={def} size="fill" /></span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5 font-serif text-lg font-black land:text-base pc:text-2xl"><span className="truncate">{def.name}</span><RarityBadge rarity={def.rarity} /></span>
          <span className="block truncate text-xs font-semibold text-stone-300 pc:text-sm">{FACTION[def.faction].label} · {TROOP[def.troop].emoji}{TROOP[def.troop].label} · {EFFECT_LABEL[def.skill.effect]}</span>
        </span>
        <span className={cn('tabular shrink-0 text-lg font-black land:text-sm pc:text-2xl', pv.gain >= 0 ? 'text-emerald-300' : 'text-red-300')}>{signed(pv.gain)}</span>
      </span>
      <span className="flex flex-wrap gap-1">
        {pv.gained.map((g) => <Chip key={g} tone="bg-emerald-950 text-emerald-300">▲ {g}</Chip>)}
        {mates.map((m) => <Chip key={m.b}>{m.b} {m.n + 1}명</Chip>)}
        {pv.lost.map((g) => <Chip key={g} tone="bg-red-950 text-red-300">▼ {g}</Chip>)}
      </span>
    </Card>
  );
}
