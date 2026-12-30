// ============================================================
// 군영 레벨 — 덜 키운 장수도 이 레벨로 싸운다
// ------------------------------------------------------------
// · 군영 레벨 = 12번째로 레벨이 높은 장수의 레벨 (두 부대 몫). 장수가 12명이 안 되면 없다
// · 등급 상한은 지킨다. 실제 레벨(훈련·경험치·승급 조건)은 바꾸지 않는다
// · 조합을 바꿀 때마다 새로 키우지 않아도 되게 하려는 규칙
// 순수 함수: 저장소와 무관
// ============================================================
import { GENERAL_MAP } from '../data/generals';
import type { GeneralDef, OwnedGeneral } from '../types';
import { maxLevel, shownRarity } from './unit';

export const CAMP_RANK = 12;

type Roster = Record<string, OwnedGeneral>;

export function campLevel(roster: Roster): number {
  const levels = Object.entries(roster).filter(([id]) => GENERAL_MAP[id]).map(([, o]) => o.level).sort((a, b) => b - a);
  return levels[CAMP_RANK - 1] ?? 1;
}

/** 전투에서 쓰는 레벨 */
export function fieldLevel(def: GeneralDef, owned: OwnedGeneral, camp: number): number {
  return Math.max(owned.level, Math.min(camp, maxLevel(shownRarity(def.rarity, owned.promote))));
}

const cache = new WeakMap<Roster, Roster>();

/** 군영 레벨을 반영한 명단. 여러 번 거쳐도 결과가 같다 */
export function fieldRoster(roster: Roster): Roster {
  const hit = cache.get(roster);
  if (hit) return hit;
  const camp = campLevel(roster);
  let raised = false;
  const next: Roster = {};
  for (const [id, o] of Object.entries(roster)) {
    const def = GENERAL_MAP[id];
    const level = def ? fieldLevel(def, o, camp) : o.level;
    if (level > o.level) raised = true;
    next[id] = level > o.level ? { ...o, level } : o;
  }
  const out = raised ? next : roster;
  cache.set(roster, out);
  cache.set(out, out);
  return out;
}
