// 장수록(도감) + 인연 목록
import { BookOpen, Link2, Shield } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Desk, type Slip } from '../components/Desk';
import { GearBag } from '../components/GearPanel';
import { GeneralCard, GeneralDetail, GeneralToken, RarityBadge, StarChip } from '../components/General';
import { PcCard } from '../components/PcCards';
import { PcPanel, PcTabs } from '../components/PcShell';
import { Btn, cn, Hint, Modal, NameSearch, useLandscape, usePc } from '../components/ui';
import { BONDS, bondMembers, type BondDef } from '../data/bonds';
import { RECRUITABLE } from '../data/generals';
import { FACTION, FACTIONS } from '../data/meta';
import { portraitFullImageUrl } from '../data/portraitImages';
import { bonusText } from '../engine/synergy';
import { MAX_STARS, shownRarity } from '../engine/unit';
import { useGame } from '../store/gameStore';
import type { Faction, GeneralDef, OwnedGeneral, Rarity } from '../types';

type OwnFilter = 'all' | 'owned' | 'missing' | 'stars';
const OWN_FILTERS: [OwnFilter, string][] = [['all', '전체'], ['owned', '등용'], ['missing', '미등용'], ['stars', '★ 부족']];
const lacking = (roster: Record<string, OwnedGeneral>) =>
  new Set(Object.keys(roster).filter((id) => roster[id].stars < MAX_STARS));

export default function Roster() {
  const roster = useGame((s) => s.roster);
  const tokens = useGame((s) => s.bondTokens);
  const [tab, setTab] = useState<'generals' | 'gear' | 'bonds'>('generals');
  // 등용 결과에서 넘어오면 ★ 부족 목록부터
  const starFocus = useGame((s) => s.starFocus);
  const [ownFilter, setOwnFilterState] = useState<OwnFilter>(starFocus ? 'stars' : 'all');
  // ★ 부족 목록은 필터를 누른 때의 명단이다. 보면서 ★5로 올린 장수가 눈앞에서 사라지지 않게 한다
  const [lackIds, setLackIds] = useState(() => lacking(roster));
  const setOwnFilter = (f: OwnFilter) => {
    if (f === 'stars') setLackIds(lacking(roster));
    setOwnFilterState(f);
  };
  const passOwn = (id: string) =>
    ownFilter === 'all' || (ownFilter === 'missing' ? !roster[id] : ownFilter === 'owned' ? !!roster[id] : !!roster[id] && lackIds.has(id));
  const [rarity, setRarity] = useState<'all' | Rarity>(starFocus ?? 'all');
  useEffect(() => { useGame.setState({ starFocus: null }); }, []);
  const [query, setQuery] = useState('');
  const [detail, setDetail] = useState<GeneralDef | null>(null);
  const [bondId, setBondId] = useState<string | null>(null);
  const [rules, setRules] = useState(false);
  const [fac, setFac] = useState<'all' | Faction>('all');
  const land = useLandscape();
  const pc = usePc();
  const openBond = BONDS.find((b) => b.id === bondId);
  const ownedCount = RECRUITABLE.filter((g) => roster[g.id]).length;
  const slips: Slip[] = [
    { id: 'generals', han: '將', label: '장수', on: tab === 'generals', onClick: () => setTab('generals') },
    { id: 'gear', han: '裝', label: '장비', on: tab === 'gear', onClick: () => setTab('gear') },
    { id: 'bonds', han: '緣', label: '인연', on: tab === 'bonds', onClick: () => setTab('bonds') },
  ];

  const pcList = () => RECRUITABLE.filter((g) => {
    if (fac !== 'all' && g.faction !== fac) return false;
    if (!passOwn(g.id)) return false;
    if (rarity !== 'all' && shownRarity(g.rarity, roster[g.id]?.promote) !== rarity) return false;
    return !query.trim() || g.name.includes(query.trim());
  }).sort((a, b) => FACTIONS.indexOf(a.faction) - FACTIONS.indexOf(b.faction));
  // 직접 고르기 전에 보여 줄 장수. 필터가 바뀔 때만 다시 고른다 — ★·품계를 올렸다고 다음 장수로 넘어가면
  // 같은 자리의 단추를 이어 누르다 엉뚱한 장수에게 쓰게 된다
  const firstShown = useMemo(() => {
    const l = pcList();
    return l.find((g) => roster[g.id]) ?? l[0] ?? null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fac, ownFilter, rarity, query, lackIds]);

  // PC: 왼쪽 카드 목록, 오른쪽에 고른 장수의 전신과 능력치를 늘 펼쳐 둔다
  if (pc) {
    const list = pcList();
    const shown = detail ?? firstShown;
    const full = shown && portraitFullImageUrl(shown.id);
    return (
      <div className="pc-page">
        <div className="flex shrink-0 flex-wrap items-center gap-3">
          <PcTabs slips={slips} />
          <div className="ml-auto w-56">{tab === 'generals' && <NameSearch value={query} onChange={setQuery} placeholder="장수 이름" />}</div>
          <div className="pc-res"><i>🎴 인연패</i><b className="tabular">{tokens.toLocaleString()}</b></div>
          <div className="pc-res"><i>도감</i><b className="tabular">{ownedCount}/{RECRUITABLE.length}</b></div>
        </div>
        {tab === 'generals' && (
          <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_22rem] gap-3 xl:grid-cols-[minmax(0,1fr)_26rem]">
            <section className="pc-panel flex min-h-0 flex-col">
              <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[#8C6D46]/50 p-3">
                {(['all', ...FACTIONS] as const).map((id) => (
                  <button key={id} type="button" className="pc-chip" data-on={fac === id} onClick={() => setFac(id)}>{id === 'all' ? '모든 세력' : FACTION[id].full}</button>
                ))}
                <span className="w-0" />
                {(['all', 'SSR', 'SR', 'R'] as const).map((id) => (
                  <button key={id} type="button" className="pc-chip" data-on={rarity === id} onClick={() => setRarity(id)}>{id === 'all' ? '모든 등급' : id}</button>
                ))}
                <span className="w-0" />
                {OWN_FILTERS.map(([id, label]) => (
                  <button key={id} type="button" className="pc-chip" data-on={ownFilter === id} onClick={() => setOwnFilter(id)}>{label}</button>
                ))}
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                <div className="grid grid-cols-[repeat(auto-fill,minmax(6.75rem,1fr))] gap-2.5">
                  {list.map((g) => <PcCard key={g.id} def={g} owned={roster[g.id]} selected={shown?.id === g.id} onClick={() => setDetail(g)} />)}
                </div>
                {list.length === 0 && <p className="py-10 text-center text-stone-400">해당 없음</p>}
              </div>
            </section>
            {shown && (
              <section className="pc-panel min-h-0 overflow-y-auto">
                {full && (
                  <div className="relative h-72 overflow-hidden rounded-t-[9px] [@media(max-height:800px)]:h-28">
                    <img src={full} alt={`${shown.name} 전신`} className="h-full w-full object-cover object-top brightness-125" />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#18110d] via-transparent to-transparent" />
                  </div>
                )}
                <div className="p-4"><GeneralDetail key={shown.id} def={shown} owned={roster[shown.id]} /></div>
              </section>
            )}
          </div>
        )}
        {tab === 'gear' && <PcPanel className="flex-1"><GearBag /></PcPanel>}
        {tab === 'bonds' && (
          <PcPanel className="flex-1" title={<span className="inline-flex items-center gap-1.5">인연 <Hint text={<RulesBody />} /></span>}>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
              {BONDS.map((b) => <BondCard key={b.id} bond={b} roster={roster} onPick={(g) => { setDetail(g); setTab('generals'); }} />)}
            </div>
          </PcPanel>
        )}
      </div>
    );
  }

  const page = (
    <>
      {land && (
        <div className="flex gap-1 rounded-xl bg-stone-950/80 p-1">
          <TabBtn active={tab === 'generals'} onClick={() => setTab('generals')}><BookOpen size={14} /> 장수</TabBtn>
          <TabBtn active={tab === 'gear'} onClick={() => setTab('gear')}><Shield size={14} /> 장비</TabBtn>
          <TabBtn active={tab === 'bonds'} onClick={() => setTab('bonds')}><Link2 size={14} /> 인연</TabBtn>
          <span className="tabular ml-auto self-center whitespace-nowrap pr-2 text-xs font-bold text-stone-200">🎴 인연패 {tokens.toLocaleString()}</span>
        </div>
      )}

      {tab === 'generals' && (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-1 land:flex-nowrap land:overflow-x-auto">
            <NameSearch value={query} onChange={setQuery} placeholder="장수 이름" />
            {OWN_FILTERS.map(([id, label]) => (
              <button key={id} type="button" onClick={() => setOwnFilter(id)}
                className={cn('shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold', ownFilter === id ? 'bg-stone-700 text-stone-100' : 'bg-stone-800 text-stone-200')}>
                {label}
              </button>
            ))}
            {(['all', 'SSR', 'SR', 'R'] as const).map((id) => (
              <button key={id} type="button" onClick={() => setRarity(id)}
                className={cn('shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold', rarity === id ? 'bg-amber-400 text-[#1c1612]' : 'bg-stone-800 text-stone-200')}>
                {id === 'all' ? '모든 등급' : id}
              </button>
            ))}
            {land && (['all', ...FACTIONS] as const).map((id) => (
              <button key={id} type="button" onClick={() => setFac(id)}
                className={cn('shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-bold', fac === id ? 'bg-amber-400 text-[#1c1612]' : 'bg-stone-800 text-stone-200')}>
                {id === 'all' ? '모든 세력' : FACTION[id].full}
              </button>
            ))}
          </div>
          {land && (
            <div className="grid auto-cols-[4.25rem] grid-flow-col grid-rows-2 gap-1.5 overflow-x-auto pb-1">
              {RECRUITABLE.filter((g) => {
                if (fac !== 'all' && g.faction !== fac) return false;
                if (!passOwn(g.id)) return false;
                if (rarity !== 'all' && g.rarity !== rarity) return false;
                return !query.trim() || g.name.includes(query.trim());
              }).sort((a, b) => FACTIONS.indexOf(a.faction) - FACTIONS.indexOf(b.faction)).map((g) => {
                const owned = roster[g.id];
                const rank = shownRarity(g.rarity, owned?.promote);
                return (
                  <button key={g.id} type="button" onClick={() => setDetail(g)}
                    className={cn('flex min-w-0 flex-col items-center gap-0.5 rounded-xl border p-1', owned ? 'border-stone-800 bg-stone-900' : 'border-stone-600 bg-stone-700')}>
                    <span className="relative block w-full">
                      <GeneralToken def={g} rarity={rank} size="fill" className="w-full" />
                      {owned && <StarChip n={owned.stars} />}
                    </span>
                    <span className="w-full truncate text-[11px] font-bold text-stone-200">{g.name}</span>
                  </button>
                );
              })}
            </div>
          )}
          {!land && FACTIONS.map((f) => {
            const all = RECRUITABLE.filter((g) => g.faction === f);
            const needle = query.trim();
            const list = all.filter((g) => {
              if (!passOwn(g.id)) return false;
              if (rarity !== 'all' && g.rarity !== rarity) return false;
              return !needle || g.name.includes(needle);
            });
            if (list.length === 0) return null;
            return (
              <section key={f}>
                <h3 className={cn('mb-2 font-serif text-lg font-black', FACTION[f].text)}>
                  {FACTION[f].full} <span className="text-xs font-normal text-stone-500">{all.filter((g) => roster[g.id]).length}/{all.length}</span>
                </h3>
                <div className="grid grid-cols-4 gap-2 sm:hidden">
                  {list.map((g) => {
                    const owned = roster[g.id];
                    const rank = shownRarity(g.rarity, owned?.promote);
                    return (
                      <button key={g.id} type="button" onClick={() => setDetail(g)}
                        className={cn('flex min-w-0 flex-col items-center gap-0.5 rounded-xl border p-1', owned ? 'border-stone-800 bg-stone-900' : 'border-stone-600 bg-stone-700')}>
                        <span className="relative block w-full">
                      <GeneralToken def={g} rarity={rank} size="fill" className="w-full" />
                      {owned && <StarChip n={owned.stars} />}
                    </span>
                        <RarityBadge rarity={rank} />
                        <span className="w-full truncate text-[11px] font-bold text-stone-200">{g.name}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="hidden gap-2 sm:grid sm:grid-cols-5 lg:grid-cols-7">
                  {list.map((g) => <GeneralCard key={g.id} def={g} owned={roster[g.id]} onClick={() => setDetail(g)} />)}
                </div>
              </section>
            );
          })}
          {!land && !RECRUITABLE.some((g) => {
            if (!passOwn(g.id)) return false;
            if (rarity !== 'all' && g.rarity !== rarity) return false;
            return !query.trim() || g.name.includes(query.trim());
          }) && <p className="text-center text-xs text-stone-500">해당 없음</p>}
        </>
      )}

      {tab === 'gear' && <GearBag />}

      {tab === 'bonds' && (
        <>
          <div className="space-y-2 overflow-x-auto sm:hidden land:flex! land:flex-nowrap land:gap-2 land:space-y-0">
            {BONDS.map((b) => {
              const members = bondMembers(b.id);
              const ownedN = members.filter((g) => roster[g.id]).length;
              return (
                <button key={b.id} type="button" onClick={() => setBondId(b.id)}
                  className="flex w-full shrink-0 items-center justify-between gap-3 rounded-xl border border-stone-800 bg-stone-900/60 px-3 py-2.5 text-left land:w-44">
                  <span className="min-w-0">
                    <span className="block truncate font-serif font-black text-amber-200">{b.id}</span>
                    <span className="block truncate text-[11px] text-stone-500">{b.desc}</span>
                  </span>
                  <span className="shrink-0 text-xs font-bold text-stone-300">{ownedN}/{members.length}</span>
                </button>
              );
            })}
            {land && (
              <button type="button" onClick={() => setRules(true)}
                className="w-full rounded-xl border border-dashed border-stone-700 py-2.5 text-xs font-bold text-stone-300">
                기본 시너지 규칙
              </button>
            )}
          </div>
          <div className="hidden gap-3 sm:grid land:hidden! md:grid-cols-2">
            {BONDS.map((b) => <BondCard key={b.id} bond={b} roster={roster} onPick={setDetail} />)}
            {land && (
              <div className="rounded-2xl border border-dashed border-stone-700 p-3 text-xs text-stone-400 md:col-span-2">
                <RulesBody />
              </div>
            )}
          </div>
        </>
      )}

      {openBond && (
        <Modal onClose={() => setBondId(null)}>
          <BondCard bond={openBond} roster={roster} onPick={setDetail} />
          <Btn variant="ghost" className="mt-4 w-full" onClick={() => setBondId(null)}>닫기</Btn>
        </Modal>
      )}

      {rules && (
        <Modal onClose={() => setRules(false)}>
          <RulesBody />
          <Btn variant="ghost" className="mt-4 w-full" onClick={() => setRules(false)}>닫기</Btn>
        </Modal>
      )}

      {detail && (
        <Modal ink onClose={() => setDetail(null)}>
          <GeneralDetail def={detail} owned={roster[detail.id]} onClose={() => setDetail(null)} />
          {!roster[detail.id] && <p className="mt-3 text-center text-xs text-stone-500">미등용</p>}
        </Modal>
      )}
    </>
  );

  if (land) return <div className="flex h-full min-h-0 flex-col gap-1 overflow-hidden">{page}</div>;

  return (
    <Desk
      title="장수록"
      hanja="將帥錄"
      slips={slips}
      seal="圖鑑"
      scrollTitle={tab === 'generals' ? '장수' : tab === 'gear' ? '장비' : '인연'}
      meta={<>🎴 {tokens.toLocaleString()} · {ownedCount}/{RECRUITABLE.length}</>}
      scroll={tab === 'bonds'
        ? <span className="inline-flex items-center gap-1 text-xs font-bold">인연 <Hint text={<RulesBody />} /></span>
        : <p className="text-xs font-bold">{ownedCount}/{RECRUITABLE.length}</p>}
    >
      {page}
    </Desk>
  );
}

function BondCard({ bond, roster, onPick }: {
  bond: BondDef; roster: Record<string, OwnedGeneral>; onPick: (g: GeneralDef) => void;
}) {
  const members = bondMembers(bond.id);
  return (
    <div className="rounded-2xl border border-stone-800 bg-stone-900/60 p-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="font-serif text-base font-black text-amber-200">{bond.id}</span>
        <span className="text-right text-[11px] text-stone-500">{bond.desc}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {members.map((g) => (
          <button key={g.id} type="button" onClick={() => onPick(g)} className="flex flex-col items-center gap-0.5">
            <GeneralToken def={g} rarity={shownRarity(g.rarity, roster[g.id]?.promote)} size="sm" />
            <span className={cn('rounded px-1 text-[10px]', roster[g.id] ? 'text-stone-300' : 'bg-stone-700 text-stone-200')}>{g.name}</span>
          </button>
        ))}
      </div>
      <div className="mt-2 space-y-0.5 text-[11px]">
        {bond.tiers.map((t) => (
          <div key={t.count} className="flex gap-2 text-stone-400">
            <span className="w-10 font-bold text-stone-300">{t.count}명</span>
            {bonusText(t.power, t.chain)}
          </div>
        ))}
      </div>
    </div>
  );
}

function RulesBody() {
  return (
    <>
      <div className="mb-1 font-bold text-stone-300">기본 시너지</div>
      <ul className="list-inside list-disc space-y-0.5 text-xs text-stone-400">
        <li>부대 6칸 — 주장 · 부장×2 · 참모 · 보좌×2. 보좌는 전법이 없지만 능력 일부와 시너지 인원수에 포함</li>
        <li>세력 결속 — 같은 세력 3명: 전투력 +5% · 연쇄 +4% / 4명: +10% · +8% / 6명: +18% · +15%</li>
        <li>병과 통일 — 주장과 같은 병과 3명: 전투력 +5% / 4명: +9% · 연쇄 +5% / 6명: +15% · +10%</li>
        <li>명참모 — 참모의 기본 지력 90 이상: 연쇄 +10%</li>
        <li>연쇄 — 주장 전법 발동 후 부장1 → 부장2 → 참모 순으로 최대 3단. 기본 15%(최대 85%), 단계마다 확률 ×0.6</li>
        <li>병과 상성 — 🐎기병 &gt; 🏹궁병 &gt; 🛡️보병 &gt; 🐎기병 (우위 ×1.25, 열세 ×0.8)</li>
      </ul>
    </>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className={cn('flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold', active ? 'bg-stone-700 text-stone-100' : 'text-stone-200')}>
      {children}
    </button>
  );
}
