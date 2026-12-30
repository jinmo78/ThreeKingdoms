// ============================================================
// 예상 승률과 다음 한 수 — 편성 화면용
// ------------------------------------------------------------
// · 같은 시드 묶음으로 실제 전투를 돌려 승률을 낸다 (편성끼리 같은 운으로 비교)
// · 한 수: 대기 장수 한 명을 넣어 인연·세력·병과·명참모가 켜지거나 오르는 자리, 더 맞는 진형, 상성이 유리한 주장
// 순수 함수: 저장소와 무관 (Web Worker에서 실행)
// ============================================================
import { FORMATION_MAP } from '../data/formations';
import { GENERAL_MAP } from '../data/generals';
import { TROOP } from '../data/meta';
import type { OwnedGeneral, Slot, Unit } from '../types';
import { SLOTS } from '../types';
import { simulateBattle } from './battle';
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
  kind: SynergyKind | 'form' | 'matchup';
  unit: number;
  slot?: Slot;
  /** 들어오는 장수와 나가는 장수 */
  inId?: string;
  outId?: string | null;
  /** 무엇이 좋아지는가: "오호대장군 3 → 5" */
  label: string;
  formation: Unit[];
  forecast: Forecast;
}

const NOW_BATTLES = 200;
const HINT_BATTLES = 100;
const SEEDS = Array.from({ length: NOW_BATTLES }, (_, i) => 17 + i * 7919);
/** 부대마다 살펴볼 인연 한 수 */
const PER_UNIT = 5;
export const HINT_LIMIT = 8;

export function forecast(input: ForecastInput, battles = NOW_BATTLES): Forecast {
  const mine = playerProfiles(input.formation, input.roster, input.gear, input.imprint);
  if (!mine.length || !input.enemy.length) return { win: 0, left: 0, dealt: 0 };
  const total = (list: number[]) => list.reduce((n, h) => n + h, 0);
  const full = total(mine.map((p) => p.hp));
  const foeFull = total(input.enemy.map((p) => p.hp));
  let win = 0;
  let left = 0;
  let dealt = 0;
  for (const seed of SEEDS.slice(0, battles)) {
    const r = simulateBattle(mine, input.enemy, seed, undefined, input.omen ? { orders: [] } : undefined);
    const [ours, theirs] = r.events[r.events.length - 1].hp;
    dealt += 1 - total(theirs) / foeFull;
    if (!r.win) continue;
    win++;
    left += total(ours) / full;
  }
  return { win: win / battles, left: left / battles, dealt: dealt / battles };
}

type Draft = Omit<Hint, 'forecast'>;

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
export function draftHints({ formation, roster, gear, enemy }: ForecastInput): Draft[] {
  const field = fieldRoster(roster);
  const used = new Set(formation.flatMap((u) => SLOTS.map((s) => u[s]).filter(Boolean)));
  const bench = Object.keys(field).filter((id) => GENERAL_MAP[id] && !used.has(id));
  const troops = enemy.map((e) => e.troop);
  const out: Draft[] = [];
  const swap = (unit: number, next: Unit) => formation.map((u, i) => (i === unit ? next : u));

  formation.forEach((u, unit) => {
    const now = unitProfile(u, field, gear);
    if (!now) return;
    const nowPower = new Map(now.synergy.list.map((s) => [s.key, s.power + s.chain]));

    // 인연·세력·병과·명참모: 켜지거나 오르는 것마다 가장 좋은 자리 하나
    const best = new Map<string, { score: number; draft: Draft }>();
    for (const inId of bench) for (const slot of SLOTS) {
      const next = { ...u, [slot]: inId };
      const p = unitProfile(next, field, gear)!;
      const score = combatScore(p);
      for (const s of p.synergy.list) {
        if (s.power + s.chain <= (nowPower.get(s.key) ?? 0) + 1e-9 || (best.get(s.key)?.score ?? 0) >= score) continue;
        const name = s.kind === 'sage' ? '명참모' : s.kind === 'bond' ? s.key.slice(5) : s.label.replace(/ ×\d+$/, '').replace(/^[^가-힣]+/, '');
        const label = s.kind === 'sage' ? name : `${name} ${synergyCount(s.key, now)} → ${synergyCount(s.key, p)}`;
        best.set(s.key, { score, draft: { key: `${unit}-${s.key}`, kind: s.kind, unit, slot, inId, outId: u[slot], label, formation: swap(unit, next) } });
      }
    }
    // 한 장수가 같은 자리에서 여러 인연을 켜면 하나로 묶는다
    const merged = new Map<string, { score: number; draft: Draft }>();
    for (const b of [...best.values()].sort((x, y) => y.score - x.score)) {
      const id = `${b.draft.slot}-${b.draft.inId}`;
      const same = merged.get(id);
      if (same) same.draft = { ...same.draft, label: `${same.draft.label} · ${b.draft.label}` };
      else merged.set(id, b);
    }
    out.push(...[...merged.values()].slice(0, PER_UNIT).map((b) => b.draft));

    // 진형: 구성에 맞는 순서로 둘
    const members = now.members;
    out.push(...rankFormations(members).filter((f) => f.id !== now.formationId).slice(0, 2).map((f): Draft => ({
      key: `${unit}-form-${f.id}`, kind: 'form', unit, label: `${now.formationName} → ${FORMATION_MAP[f.id].name}`,
      formation: swap(unit, { ...u, formationId: f.id }),
    })));

    // 상성: 같은 부대 안에서 주장을 바꿔 유리해지는 경우
    const edge = (t: UnitProfile['troop']) => { const m = matchupVs(t, troops); return m.adv - m.dis; };
    const heirs = SLOTS.slice(1).flatMap((slot) => {
      const id = u[slot];
      if (!id || edge(GENERAL_MAP[id].troop) <= edge(now.troop)) return [];
      const next = { ...u, commander: id, [slot]: u.commander };
      return [{ slot, id, next, score: combatScore(unitProfile(next, field, gear)!) }];
    }).sort((a, b) => b.score - a.score);
    if (heirs[0]) {
      const h = heirs[0];
      out.push({
        key: `${unit}-matchup`, kind: 'matchup', unit, slot: 'commander', inId: h.id, outId: u.commander,
        label: `${TROOP[GENERAL_MAP[h.id].troop].label} 주장 · 상성 유리`, formation: swap(unit, h.next),
      });
    }
  });
  return out;
}

/** 승률이 같으면 남는 병력과 준 피해로 가른다 */
const worth = (f: Forecast) => f.left + f.dealt;
const better = (a: Forecast, b: Forecast) => b.win - a.win || worth(b) - worth(a);

/** 지금보다 나아지는 한 수만, 좋은 순서로. 진형과 상성은 부대마다 하나씩 */
export function findHints(input: ForecastInput): Hint[] {
  const now = forecast(input, HINT_BATTLES);
  const seen = new Set<string>();
  return draftHints(input)
    .map((d): Hint => ({ ...d, forecast: forecast({ ...input, formation: d.formation }, HINT_BATTLES) }))
    .filter((h) => h.forecast.win > now.win || (h.forecast.win === now.win && worth(h.forecast) > worth(now) + 0.01))
    .sort((a, b) => better(a.forecast, b.forecast))
    .filter((h) => {
      if (h.kind !== 'form') return true;
      const k = `${h.unit}-form`;
      return !seen.has(k) && !!seen.add(k);
    })
    .slice(0, HINT_LIMIT);
}
