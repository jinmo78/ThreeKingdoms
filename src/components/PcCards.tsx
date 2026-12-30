// PC 화면용 장수 카드와 부대 요약 줄 (장수록 · 편성 · 도전 공용)
import type { DragEvent, ReactNode } from 'react';
import { TROOP } from '../data/meta';
import { portraitImageUrl } from '../data/portraitImages';
import type { FieldId } from '../engine/battlefield';
import { shownRarity, type UnitProfile } from '../engine/unit';
import type { GeneralDef, OwnedGeneral, Troop } from '../types';
import { FieldTag } from './Battlefield';
import { GeneralToken, RarityBadge, Stars, SynergyList } from './General';
import { MatchupBadge } from './Matchup';
import { Portrait } from './Portrait';
import { cn } from './ui';

/** 초상 위에 이름 · 레벨 · 별을 얹은 카드 */
export function PcCard({ def, owned, selected, onClick, onDragStart, title, raised }: {
  def: GeneralDef; owned?: OwnedGeneral; selected?: boolean; onClick: () => void;
  onDragStart?: (e: DragEvent<HTMLButtonElement>) => void; title?: string;
  /** 군영 레벨로 올라간 장수 */
  raised?: boolean;
}) {
  const rank = shownRarity(def.rarity, owned?.promote);
  const img = portraitImageUrl(def.id);
  return (
    <button type="button" onClick={onClick} title={title} draggable={!!onDragStart} onDragStart={onDragStart}
      className="pc-card" data-rank={rank} data-sel={!!selected} data-owned={!!owned}>
      <span className="pc-card-art">
        {img ? <img src={img} alt="" loading="lazy" draggable={false} /> : <Portrait def={def} />}
      </span>
      <RarityBadge rarity={rank} className="pc-card-rank" />
      <span className="seal pc-card-troop" aria-label={TROOP[def.troop].label}>{TROOP[def.troop].seal}</span>
      <span className="pc-card-foot">
        <b>{def.name}</b>
        <small>{owned ? <><span className={raised ? 'text-emerald-300' : undefined} title={raised ? '군영 레벨' : undefined}>Lv.{owned.level}</span> <Stars n={owned.stars} /></> : '미등용'}</small>
      </span>
    </button>
  );
}

/** 부대 한 줄: 초상 6개 · 이름 · 큰 전투력 */
export function PcUnitRow({ p, enemyTroops, rule, children }: { p: UnitProfile; enemyTroops?: Troop[]; rule?: FieldId; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-stone-700 bg-stone-950/60 px-3 py-1.5">
      <div className="flex items-center gap-2">
        <span className="seal">{TROOP[p.troop].seal}</span>
        <span className="truncate font-serif text-lg font-black">{p.name.replace(/ 부대$/, '')}</span>
        {enemyTroops && <MatchupBadge troop={p.troop} enemyTroops={enemyTroops} className="shrink-0" />}
        <FieldTag p={p} id={rule} />
        {p.formationId !== 'basic' && <span className="shrink-0 rounded border border-[#E2B866]/50 px-1.5 text-xs font-bold text-amber-200">{p.formationName}</span>}
        <span className="tabular ml-auto text-2xl font-black text-amber-200">{p.power.toLocaleString()}</span>
      </div>
      <div className="pc-row-slots mb-1.5 mt-1 grid grid-cols-6 gap-2">
        {p.members.map((m, i) => m
          ? (
            <div key={i} className="min-w-0 text-center">
              <GeneralToken def={m.def} rarity={shownRarity(m.def.rarity, m.promote)} size="fill" />
              <div className={cn('mt-0.5 truncate text-xs font-bold', i === 0 && 'text-amber-200')}>{m.def.name}</div>
            </div>
          )
          : <div key={i} className="aspect-square rounded-xl border border-dashed border-stone-700" />)}
      </div>
      <div className="pc-synergy"><SynergyList synergy={p.synergy} /></div>
      {children}
    </div>
  );
}
