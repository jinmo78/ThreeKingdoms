// ============================================================
// 전장 규칙 — 토벌전 101층부터 층마다 하나
// ------------------------------------------------------------
// · 아군과 적군에 똑같이 적용한다. 적은 규칙을 받은 뒤의 세기가 중간인 군단으로 나온다 (conquest.ts)
// · 잘 되던 편성 하나로 계속 이기지 못하게 하려는 규칙. 전투·예상 승률·힌트·상성 추천이 모두 `onField`를 거친다
// 순수 함수: 저장소와 무관
// ============================================================
import { TROOP } from '../data/meta';
import type { Troop } from '../types';
import { combatScore } from './pickFormation';
import { mulberry32 } from './rng';
import { BASE_CHAIN, MAX_CHAIN, type SynergyKind } from './synergy';
import type { UnitProfile } from './unit';

export type FieldId = 'mud' | 'gale' | 'ravine' | 'fog' | 'discord' | 'oath' | 'banner' | 'silence' | 'wits';

export interface FieldRule {
  id: FieldId;
  name: string;
  /** 화면에 그대로 보이는 효과 */
  effect: string;
  /** 이 병과가 주장인 부대가 약해진다 */
  weak?: Troop;
}

export const TROOP_CUT = 0.6;
export const SILENCE_CUT = 0.4;
export const OATH_MUL = 2;
export const BANNER_MUL = 3;
export const WITS = { intel: 1.4, atk: 0.75 };

const cut = (t: Troop) => `${TROOP[t].label} 주장 부대 피해 −${Math.round((1 - TROOP_CUT) * 100)}%`;

export const FIELDS: FieldRule[] = [
  { id: 'mud', name: '진창', effect: cut('cavalry'), weak: 'cavalry' },
  { id: 'gale', name: '강풍', effect: cut('archer'), weak: 'archer' },
  { id: 'ravine', name: '협곡', effect: cut('infantry'), weak: 'infantry' },
  { id: 'fog', name: '안개', effect: '연쇄 불가' },
  { id: 'discord', name: '이간계', effect: '인연 무효' },
  { id: 'oath', name: '결의', effect: `인연 효과 ×${OATH_MUL}` },
  { id: 'banner', name: '군기', effect: `세력 결속 효과 ×${BANNER_MUL}` },
  { id: 'silence', name: '봉인', effect: `전법 발동 −${Math.round((1 - SILENCE_CUT) * 100)}%` },
  { id: 'wits', name: '지략전', effect: `지력 +${Math.round((WITS.intel - 1) * 100)}% · 공격 −${Math.round((1 - WITS.atk) * 100)}%` },
];
export const FIELD_MAP = Object.fromEntries(FIELDS.map((f) => [f.id, f])) as Record<FieldId, FieldRule>;

/** 한 종류의 시너지 효과를 mul배로 (0이면 없앤다) */
function scaleSynergy(p: UnitProfile, kind: SynergyKind, mul: number): UnitProfile {
  const list = p.synergy.list
    .filter((s) => s.kind !== kind || mul > 0)
    .map((s) => (s.kind === kind ? { ...s, power: s.power * mul, chain: s.chain * mul } : s));
  const sum = (k: 'power' | 'chain') => list.reduce((n, s) => n + s[k], 0);
  return { ...p, synergy: { list, powerMult: 1 + sum('power'), chainRate: Math.min(MAX_CHAIN, BASE_CHAIN + sum('chain')) } };
}

/** 전장 규칙을 받은 부대. 규칙이 없으면 그대로 */
export function onField(p: UnitProfile, id?: FieldId): UnitProfile {
  switch (id) {
    case undefined: return p;
    case 'mud': case 'gale': case 'ravine':
      return p.troop === FIELD_MAP[id].weak ? { ...p, synergy: { ...p.synergy, powerMult: p.synergy.powerMult * TROOP_CUT } } : p;
    // 전법 군령이 더하는 연쇄 확률까지 막는다
    case 'fog': return { ...p, synergy: { ...p.synergy, chainRate: 0 }, chainBonus: -1 };
    case 'discord': return { ...scaleSynergy(p, 'bond', 0), chainBonus: 0, chainSkillMul: 1 };
    case 'oath': return scaleSynergy(p, 'bond', OATH_MUL);
    case 'banner': return scaleSynergy(p, 'faction', BANNER_MUL);
    case 'silence': return { ...p, skillRate: p.skillRate * SILENCE_CUT };
    case 'wits': return { ...p, intel: p.intel * WITS.intel, atk: p.atk * WITS.atk };
  }
}

/** 규칙이 이 부대를 얼마나 바꾸는가: 1보다 크면 강해지고 작으면 약해진다 */
export function fieldRatio(p: UnitProfile, id?: FieldId): number {
  return id ? combatScore(onField(p, id)) / combatScore(p) : 1;
}

export function fieldGrade(p: UnitProfile, id?: FieldId): 'up' | 'down' | null {
  const r = fieldRatio(p, id);
  return r >= 1.05 ? 'up' : r <= 0.95 ? 'down' : null;
}

/** 규칙 아홉 가지를 섞어 한 바퀴씩 돈다. 같은 규칙이 이어서 나오지 않는다 */
export function fieldOrder(round: number): FieldId[] {
  const shuffled = (n: number) => {
    const rng = mulberry32(0xf1e1d + n * 7919);
    const a = FIELDS.map((f) => f.id);
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  const a = shuffled(round);
  if (round > 0 && shuffled(round - 1)[a.length - 1] === a[0]) [a[0], a[1]] = [a[1], a[0]];
  return a;
}
