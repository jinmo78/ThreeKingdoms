// PC 편성판: 위에 세 부대, 아래에 장수 카드 줄. 카드를 끌어 칸에 놓거나, 칸을 고르고 카드를 눌러 배치한다
import { Lightbulb, Plus, Save, Shield, Trash2, Undo2, Wand2, X } from 'lucide-react';
import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import { GENERAL_MAP } from '../data/generals';
import { FACTION, FACTIONS, SLOT_LABEL, TROOP, UNIT_TINT } from '../data/meta';
import type { FormationId } from '../data/formations';
import type { FieldId } from '../engine/battlefield';
import type { Hint } from '../engine/forecast';
import { unitProfile } from '../engine/profiles';
import type { UnitProfile } from '../engine/unit';
import { useGame } from '../store/gameStore';
import type { Faction, GeneralDef, OwnedGeneral, Slot, Troop } from '../types';
import { FieldBadge, FieldTag } from './Battlefield';
import { EnemyChips, HintCards, WinRate, type ForecastState } from './Forecast';
import { FormationPicker } from './FormationPicker';
import { SynergyList, UnitStats } from './General';
import { MatchupBadge } from './Matchup';
import { PcCard } from './PcCards';
import { Btn, cn, NameSearch } from './ui';

type Spot = { unit: number; slot: Slot };
const ROWS: Slot[][] = [['vice1', 'commander', 'vice2'], ['aide1', 'strategist', 'aide2']];
const DRAG = 'application/x-general';

export function PcFormation({
  lead, counter, enemy, rule, enemyTroops, totalPower, target, setTarget, onDetail, onAuto, autoNote, onPresets, onGear,
  forecast, clue, setClue, onSeek, onUndo, field,
  listed, filter, setFilter, benchOnly, setBenchOnly, query, setQuery,
}: {
  lead?: ReactNode; counter?: ReactNode;
  enemy: UnitProfile[] | null; rule?: FieldId; enemyTroops: Troop[]; totalPower: number;
  target: Spot; setTarget: (t: Spot) => void;
  onDetail: (def: GeneralDef, from?: Spot) => void;
  onAuto: () => void; autoNote: boolean; onPresets: () => void; onGear: () => void;
  forecast: ForecastState; onUndo?: () => void;
  /** 누른 힌트: 아래 줄에 힌트의 후보만 보인다 */
  clue: Hint | null; setClue: (h: Hint | null) => void; onSeek: (h: Hint) => void;
  /** 군영 레벨을 반영한 명단 */
  field: Record<string, OwnedGeneral>;
  listed: { def: GeneralDef; owned: OwnedGeneral }[];
  filter: Faction | 'all'; setFilter: (f: Faction | 'all') => void;
  benchOnly: boolean; setBenchOnly: (v: boolean) => void;
  query: string; setQuery: (v: string) => void;
}) {
  const formation = useGame((s) => s.formation);
  const roster = useGame((s) => s.roster);
  const gear = useGame((s) => s.gear);
  const assign = useGame((s) => s.assign);
  const clearUnit = useGame((s) => s.clearUnit);
  const setUnitFormation = useGame((s) => s.setUnitFormation);
  const [over, setOver] = useState<string | null>(null);
  const [tab, setTab] = useState<'hint' | 'bench'>(enemy ? 'hint' : 'bench');
  const tray = useRef<HTMLDivElement>(null);

  const drag = (id: string) => (e: DragEvent) => {
    e.dataTransfer.setData(DRAG, id);
    e.dataTransfer.effectAllowed = 'move';
  };
  /** 다른 칸에서 끌어 왔고 여기에 이미 장수가 있으면 둘이 자리를 바꾼다 */
  const drop = (to: Spot) => (e: DragEvent) => {
    e.preventDefault();
    setOver(null);
    const id = e.dataTransfer.getData(DRAG);
    const sitting = formation[to.unit]?.[to.slot] ?? null;
    if (!roster[id] || sitting === id) return;
    let from: Spot | null = null;
    formation.forEach((u, unit) => ROWS.flat().forEach((slot) => { if (u[slot] === id) from = { unit, slot }; }));
    assign(to.unit, to.slot, id);
    if (from && sitting) assign((from as Spot).unit, (from as Spot).slot, sitting);
    setTarget(to);
  };

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {lead}
        {enemy && <EnemyChips enemy={enemy} />}
        <FieldBadge id={rule} />
        <span className="ml-auto flex items-baseline gap-5">
          {enemy && <WinRate f={forecast} />}
          <span className="text-sm font-bold text-stone-300">총 전투력</span>
          <b className="pc-num -ml-3">{Math.round(totalPower).toLocaleString()}</b>
        </span>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-3 gap-3">
        {formation.map((u, ui) => {
          const p = unitProfile(u, roster, gear);
          const filled = ROWS.flat().some((s) => u[s]);
          return (
            <section key={ui} className={cn('pc-panel flex min-h-0 min-w-0 flex-col', target.unit === ui && 'outline-2 outline-[#F0CB74]')}>
              <header className="pc-panel-head">
                <span className={cn('flex h-7 w-7 shrink-0 items-center justify-center rounded font-black text-white', UNIT_TINT[ui].bar)}>{ui + 1}</span>
                <h3 className="truncate">{p ? p.name.replace(/ 부대$/, '') : '빈 부대'}</h3>
                {p && <span className="seal" title={TROOP[p.troop].label}>{TROOP[p.troop].seal}</span>}
                <div className="ml-auto flex shrink-0 items-center gap-1.5">
                  {p && <FieldTag p={p} id={rule} />}
                  {p && enemy && <MatchupBadge troop={p.troop} enemyTroops={enemyTroops} />}
                  {filled && (
                    <button type="button" onClick={() => clearUnit(ui)} title="부대 비우기" aria-label={`${ui + 1}부대 비우기`} className="rounded p-1 text-stone-400 hover:text-red-300"><Trash2 size={17} /></button>
                  )}
                </div>
              </header>
              <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-2.5">
                <div className="pc-slots">
                  {ROWS.flat().map((slot) => {
                    const def = u[slot] ? GENERAL_MAP[u[slot]!] : undefined;
                    const key = `${ui}-${slot}`;
                    const spot = { unit: ui, slot };
                    return (
                      <div key={slot} className="pc-slot" data-lead={slot === 'commander'} data-target={target.unit === ui && target.slot === slot} data-over={over === key}
                        onDragOver={(e) => { if (e.dataTransfer.types.includes(DRAG)) { e.preventDefault(); if (over !== key) setOver(key); } }}
                        onDragLeave={() => setOver((k) => (k === key ? null : k))}
                        onDrop={drop(spot)}>
                        <span className="pc-slot-role">{SLOT_LABEL[slot].label}</span>
                        {def ? (
                          <>
                            <PcCard def={def} owned={field[def.id]} raised={field[def.id] !== roster[def.id]} title={SLOT_LABEL[slot].hint} onDragStart={drag(def.id)}
                              onClick={() => { setTarget(spot); onDetail(def, spot); }} />
                            <button type="button" className="pc-slot-out" aria-label={`${def.name} 빼기`} title="빼기" onClick={() => { assign(ui, slot, null); setTarget(spot); }}><X size={14} /></button>
                          </>
                        ) : (
                          <button type="button" className="pc-slot-empty" aria-label={`${ui + 1}부대 ${SLOT_LABEL[slot].label} 빈 칸`} title={SLOT_LABEL[slot].hint} onClick={() => { setTarget(spot); setTab('bench'); }}><Plus size={28} /></button>
                        )}
                      </div>
                    );
                  })}
                </div>
                {p && <UnitStats p={p} />}
                <div className="pc-synergy flex flex-wrap items-center gap-1.5 [&>div]:contents">
                  <FormationPicker value={u.formationId} members={p?.members} synergy={p?.synergy} onChange={(id: FormationId) => setUnitFormation(ui, id)} />
                  {p && <SynergyList synergy={p.synergy} />}
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <section className="pc-panel shrink-0">
        <div className="flex items-center gap-2 px-3 pt-2.5">
          <div className="flex gap-1">
            {enemy && <button type="button" className="pc-chip inline-flex items-center gap-1.5" data-on={tab === 'hint'} onClick={() => { setTab('hint'); setClue(null); }}><Lightbulb size={15} /> 힌트</button>}
            {([[true, '대기'], [false, '전체']] as const).map(([v, label]) => (
              <button key={label} type="button" className="pc-chip" data-on={tab === 'bench' && !clue && benchOnly === v} onClick={() => { setTab('bench'); setBenchOnly(v); setClue(null); }}>{label}</button>
            ))}
          </div>
          {tab === 'bench' && clue && (
            <button type="button" className="pc-chip inline-flex min-w-0 items-center gap-1.5" data-on onClick={() => { setTab('hint'); setClue(null); }} title="힌트로 돌아가기">
              <span className="truncate">{clue.unit + 1}부대 · {clue.label}</span><X size={14} className="shrink-0" />
            </button>
          )}
          {tab === 'bench' && !clue && <div className="flex gap-1">
            {(['all', ...FACTIONS] as const).map((f) => (
              <button key={f} type="button" className="pc-chip" data-on={filter === f} onClick={() => setFilter(f)}>{f === 'all' ? '모든 세력' : FACTION[f].label}</button>
            ))}
          </div>}
          {tab === 'bench' && !clue && <div className="w-36 min-w-0 shrink"><NameSearch value={query} onChange={setQuery} placeholder="장수 이름" /></div>}
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            {autoNote && <span className="animate-slide-in text-sm font-bold text-amber-200">재편성</span>}
            <Btn size="sm" variant="gold" onClick={onAuto}><Wand2 size={15} /> 자동 편성</Btn>
            {counter}
            <Btn size="sm" variant="ghost" disabled={!onUndo} onClick={onUndo} title="되돌리기"><Undo2 size={16} /><span className="hidden xl:inline">되돌리기</span></Btn>
            <Btn size="sm" variant="ghost" onClick={onPresets} title="저장·불러오기"><Save size={16} /><span className="hidden xl:inline">저장</span></Btn>
            <Btn size="sm" variant="ghost" onClick={onGear} title="장비"><Shield size={16} /><span className="hidden xl:inline">장비</span></Btn>
          </div>
        </div>
        {/* 마우스 휠로도 옆으로 넘긴다 */}
        <div ref={tray} onWheel={(e) => { if (tray.current && !e.deltaX) tray.current.scrollLeft += e.deltaY; }}
          className="pc-tray flex items-center gap-2 overflow-x-auto px-3 py-2.5">
          {tab === 'hint' && <HintCards f={forecast} onSeek={(h) => { onSeek(h); if (h.kind !== 'form') setTab('bench'); }} />}
          {tab === 'bench' && listed.map(({ def, owned }) => (
            <div key={def.id} className="pc-tray-card shrink-0">
              <PcCard def={def} owned={owned} raised={field[def.id] !== roster[def.id]} onDragStart={drag(def.id)} onClick={() => onDetail(def)} />
            </div>
          ))}
          {tab === 'bench' && listed.length === 0 && <p className="flex h-24 w-full items-center justify-center text-sm text-stone-400">없음</p>}
        </div>
      </section>
    </>
  );
}
