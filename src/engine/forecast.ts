// ============================================================
// 예상 승률과 힌트 — 편성 화면용
// ------------------------------------------------------------
// · 같은 시드 묶음으로 실제 전투를 돌려 승률을 낸다 (편성끼리 같은 운으로 비교)
// · 힌트: 한 수씩 바꿔 싸워 보고 나아지는 것을 찾되, 누구를 어디에 넣는지는 알려 주지 않는다
//   (대기 장수로 인연·세력·병과·명참모 올리기, 더 맞는 진형, 상성이 유리한 주장)
// 순수 함수: 저장소와 무관 (Web Worker에서 실행)
// ============================================================
import type { FormationId } from '../data/formations';
import { GENERAL_MAP } from '../data/generals';
import { TROOP, troopMatchup } from '../data/meta';
import type { OwnedGeneral, Slot, Unit } from '../types';
import { SLOTS } from '../types';
import { simulateBattle } from './battle';
import { FIELD_MAP, onField, type FieldId } from './battlefield';
import { fieldRoster } from './camp';
import type { GearBag } from './gear';
import { matchupVs } from './matchup';
import { combatScore, rankFormations } from './pickFormation';
import { playerProfiles, unitProfile } from './profiles';
import type { SynergyKind } from './synergy';
import type { UnitProfile } from './unit';

export interface ForecastInput {
  formation: Unit[];
  roster: Record<string, OwnedGeneral>;
  gear: GearBag;
  enemy: UnitProfile[];
  /** 토벌 각인 */
  imprint?: number;
  /** 토벌전: 적장이 큰 전법을 예고한다. 군령 없이 싸운 승률 */
  omen?: boolean;
  /** 전장 규칙 */
  field?: FieldId;
}

export interface Forecast {
  /** 승률 0~1 */
  win: number;
  /** 싸움이 끝났을 때 아군 병력 비율 평균 (진 판은 0) */
  left: number;
  /** 적 병력을 깎은 비율 평균. 승률이 같을 때, 특히 계속 질 때 어느 편성이 나은지 가른다 */
  dealt: number;
}

export interface Hint {
  key: string;
  kind: SynergyKind | 'form' | 'matchup' | 'field';
  unit: number;
  /** 자리가 뻔한 것만: 명참모는 참모, 상성·병과 교체는 주장 */
  slot?: Slot;
  /** 무엇이 좋아지는가: "오호대장군 4 → 5" */
  label: string;
  /** 살펴볼 장수 최대 6명. 답이 섞여 있고 순서에는 뜻이 없다. 진형 힌트는 비어 있다 */
  pool: string[];
  /** 효과 크기: 1 작음 · 2 보통 · 3 큼 */
  gain: 1 | 2 | 3;
  /** 찾아낸 답. 화면에는 보이지 않는다 */
  formation: Unit[];
  forecast: Forecast;
}

/** 진형 이름 대신 성격만 */
const FORM_CLUE: Record<FormationId, string> = {
  basic: '치우침 없는 진형',
  fengshi: '공격을 살릴 진형',
  fangyuan: '오래 버틸 진형',
  yanxing: '전법을 살릴 진형',
  youjie: '인연을 살릴 진형',
};

const NOW_BATTLES = 200;
const HINT_BATTLES = 100;
const SEEDS = Array.from({ length: NOW_BATTLES }, (_, i) => 17 + i * 7919);
/** 부대마다 살펴볼 인연 한 수 */
const PER_UNIT = 5;
export const HINT_LIMIT = 4;
/** 힌트 하나가 보여 주는 장수 */
export const POOL_LIMIT = 6;

export function forecast(input: ForecastInput, battles = NOW_BATTLES): Forecast {
  const mine = playerProfiles(input.formation, input.roster, input.gear, input.imprint).map((p) => onField(p, input.field));
  const enemy = input.enemy.map((p) => onField(p, input.field));
  if (!mine.length || !input.enemy.length) return { win: 0, left: 0, dealt: 0 };
  const total = (list: number[]) => list.reduce((n, h) => n + h, 0);
  const full = total(mine.map((p) => p.hp));
  const foeFull = total(enemy.map((p) => p.hp));
  let win = 0;
  let left = 0;
  let dealt = 0;
  for (const seed of SEEDS.slice(0, battles)) {
    const r = simulateBattle(mine, enemy, seed, undefined, input.omen ? { orders: [] } : undefined);
    const [ours, theirs] = r.events[r.events.length - 1].hp;
    dealt += 1 - total(theirs) / foeFull;
    if (!r.win) continue;
    win++;
    left += total(ours) / full;
  }
  return { win: win / battles, left: left / battles, dealt: dealt / battles };
}

type Draft = Omit<Hint, 'forecast' | 'gain'>;

/** 시너지 이름과 인원: "오호대장군", 5 */
function synergyCount(key: string, p: UnitProfile): number {
  const defs = p.members.flatMap((m) => (m ? [m.def] : []));
  const [kind, ...rest] = key.split('-');
  const id = rest.join('-');
  if (kind === 'bond') return new Set(defs.filter((g) => g.bonds.includes(id)).map((g) => g.id)).size;
  if (kind === 'faction') return defs.filter((g) => g.faction === id).length;
  return defs.filter((g) => g.troop === id).length;
}

/** 살펴볼 만한 한 수 후보 (승률 계산 전) */
export function draftHints({ formation, roster, gear, enemy, field: rule }: ForecastInput): Draft[] {
  const field = fieldRoster(roster);
  const view = (u: Unit) => { const p = unitProfile(u, field, gear); return p && onField(p, rule); };
  const used = new Set(formation.flatMap((u) => SLOTS.map((s) => u[s]).filter(Boolean)));
  const bench = Object.keys(field).filter((id) => GENERAL_MAP[id] && !used.has(id));
  const troops = enemy.map((e) => e.troop);
  const out: Draft[] = [];
  const swap = (unit: number, next: Unit) => formation.map((u, i) => (i === unit ? next : u));

  formation.forEach((u, unit) => {
    const now = view(u);
    if (!now) return;
    const nowPower = new Map(now.synergy.list.map((s) => [s.key, s.power + s.chain]));

    // 인연·세력·병과·명참모: 켜지거나 오르는 것마다 가장 좋은 자리 하나
    const best = new Map<string, { score: number; move: string; draft: Draft; scores: Map<string, number> }>();
    for (const inId of bench) for (const slot of SLOTS) {
      const next = { ...u, [slot]: inId };
      const p = view(next)!;
      const score = combatScore(p);
      for (const s of p.synergy.list) {
        if (s.power + s.chain <= (nowPower.get(s.key) ?? 0) + 1e-9) continue;
        const scores = best.get(s.key)?.scores ?? new Map<string, number>();
        scores.set(inId, Math.max(scores.get(inId) ?? 0, score));
        if ((best.get(s.key)?.score ?? 0) >= score) continue;
        const name = s.kind === 'sage' ? '명참모' : s.kind === 'bond' ? s.key.slice(5) : s.label.replace(/ ×\d+$/, '').replace(/^[^가-힣]+/, '');
        // 주장이 바뀌어야 켜지는 병과 통일은 그렇다고 밝힌다
        const lead = s.kind === 'troop' && p.troop !== now.troop;
        const label = s.kind === 'sage' ? name : `${lead ? '주장 교체 · ' : ''}${name} ${synergyCount(s.key, now)}\u00a0→\u00a0${synergyCount(s.key, p)}`;
        best.set(s.key, {
          score, move: `${slot}-${inId}`, scores,
          draft: { key: `${unit}-${s.key}`, kind: s.kind, unit, slot: s.kind === 'sage' ? 'strategist' : lead ? 'commander' : undefined, label, pool: [], formation: swap(unit, next) },
        });
      }
    }
    // 한 장수가 같은 자리에서 여러 인연을 켜면 하나로 묶는다
    const top = (scores: Map<string, number>) => [...scores].sort((a, b) => b[1] - a[1]).slice(0, POOL_LIMIT).map(([id]) => id);
    const merged = new Map<string, Draft>();
    for (const b of [...best.values()].sort((x, y) => y.score - x.score)) {
      const same = merged.get(b.move);
      merged.set(b.move, same
        ? { ...same, slot: same.slot ?? b.draft.slot, label: `${same.label} · ${b.draft.label}` }
        : { ...b.draft, pool: top(b.scores) });
    }
    out.push(...[...merged.values()].slice(0, PER_UNIT));

    // 진형: 구성에 맞는 순서로 둘
    const members = now.members;
    out.push(...rankFormations(members, (p) => onField(p, rule)).filter((f) => f.id !== now.formationId).slice(0, 2).map((f): Draft => ({
      key: `${unit}-form-${f.id}`, kind: 'form', unit, label: FORM_CLUE[f.id], pool: [],
      formation: swap(unit, { ...u, formationId: f.id }),
    })));

    // 상성: 같은 부대 안에서 주장을 바꿔 유리해지는 경우
    const edge = (t: UnitProfile['troop']) => { const m = matchupVs(t, troops); return m.adv - m.dis; };
    const heirs = SLOTS.slice(1).flatMap((slot) => {
      const id = u[slot];
      if (!id || edge(GENERAL_MAP[id].troop) <= edge(now.troop)) return [];
      const next = { ...u, commander: id, [slot]: u.commander };
      return [{ id, next, score: combatScore(view(next)!) }];
    }).sort((a, b) => b.score - a.score);
    if (heirs[0]) {
      const beaten = troops.find((t) => troopMatchup(GENERAL_MAP[heirs[0].id].troop, t) === 'adv');
      out.push({
        key: `${unit}-matchup`, kind: 'matchup', unit, slot: 'commander',
        label: `부대원 중 ${beaten ? `${TROOP[beaten].label}에 강한` : '덜 밀리는'} 주장`,
        pool: heirs.map((h) => h.id),
        formation: swap(unit, heirs[0].next),
      });
    }

    // 전장 규칙이 지금 주장의 병과를 누르면 다른 병과를 세운다
    const weak = rule && FIELD_MAP[rule].weak;
    if (weak && now.troop === weak) {
      const others = SLOTS.slice(1).flatMap((slot) => {
        const id = u[slot];
        if (!id || GENERAL_MAP[id].troop === weak) return [];
        const next = { ...u, commander: id, [slot]: u.commander };
        return [{ id, next, score: combatScore(view(next)!) }];
      }).sort((a, b) => b.score - a.score);
      if (others[0]) out.push({
        key: `${unit}-field`, kind: 'field', unit, slot: 'commander',
        label: `부대원 중 ${TROOP[weak].label} 아닌 주장`, pool: others.map((h) => h.id), formation: swap(unit, others[0].next),
      });
    }
  });
  return out;
}

/** 승률이 같으면 남는 병력과 준 피해로 가른다 */
const worth = (f: Forecast) => f.left + f.dealt;
const better = (a: Forecast, b: Forecast) => b.win - a.win || worth(b) - worth(a);

/** 승률이 오른 만큼. 승률이 그대로면 병력과 피해로 잰다 */
function gainOf(now: Forecast, next: Forecast): Hint['gain'] {
  const d = next.win - now.win || worth(next) - worth(now);
  return d >= 0.15 ? 3 : d >= 0.05 ? 2 : 1;
}

/** 지금보다 나아지는 한 수만, 좋은 순서로. 진형은 하나만 두어 장수 조합이 앞에 오게 한다 */
export function findHints(input: ForecastInput): Hint[] {
  const now = forecast(input, HINT_BATTLES);
  let form = false;
  const seen = new Set<string>();
  return draftHints(input)
    // 상성과 전장이 같은 교대를 가리키면 하나만
    .filter((d) => { const k = JSON.stringify(d.formation); return !seen.has(k) && !!seen.add(k); })
    .map((d): Hint => {
      const next = forecast({ ...input, formation: d.formation }, HINT_BATTLES);
      return { ...d, forecast: next, gain: gainOf(now, next) };
    })
    .filter((h) => h.forecast.win > now.win || (h.forecast.win === now.win && worth(h.forecast) > worth(now) + 0.01))
    .sort((a, b) => better(a.forecast, b.forecast))
    .filter((h) => h.kind !== 'form' || (!form && (form = true)))
    .slice(0, HINT_LIMIT);
}
