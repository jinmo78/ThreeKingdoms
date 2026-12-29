// ============================================================
// 훈련 — 금화로 장수 레벨을 올린다
// ------------------------------------------------------------
// · 다음 레벨까지 남은 경험치를 금화로 산다 (금화 1 = 경험치 10)
// · 한도는 지금까지 이긴 가장 강한 적의 레벨. 금화만으로 앞 장면을 건너뛰지 못하게 한다
// · 천하통일(100층) 뒤에는 한도가 없다. 등급 상한은 늘 지킨다
// 순수 함수: 저장소와 무관
// ============================================================
import { STAGES } from '../data/stages';
import type { OwnedGeneral, Rarity } from '../types';
import { floorLevel, UNIFY_FLOOR } from './conquest';
import { expToNext, LEVEL_CAP, maxLevel } from './unit';

export const TRAIN_EXP_PER_GOLD = 10;

/** 이긴 가장 강한 적의 레벨 (점령한 성 · 돌파한 토벌 층) */
export function trainCeiling(cleared: Record<string, number>, conquestBest: number): number {
  if (conquestBest >= UNIFY_FLOOR) return LEVEL_CAP.SSR;
  let top = 1;
  for (const s of STAGES) if ((cleared[s.id] ?? 0) > 0) for (const e of s.enemies) top = Math.max(top, e.level);
  // 5층마다 나오는 정예는 바로 다음 층보다 강하므로 마지막 정예 층도 본다
  for (const f of [conquestBest, conquestBest - (conquestBest % 5)]) if (f > 0) top = Math.max(top, floorLevel(f));
  return top;
}

/** 한도를 올려 줄 가장 가까운 승리. 성을 다 따기 전에는 성, 그 뒤에는 토벌 층. 더 오를 한도가 없으면 null */
export function nextCeiling(cleared: Record<string, number>, conquestBest: number): { stage?: string; floor?: number; level: number } | null {
  const now = trainCeiling(cleared, conquestBest);
  if (now >= LEVEL_CAP.SSR) return null;
  for (const s of STAGES) {
    if ((cleared[s.id] ?? 0) > 0) continue;
    const level = trainCeiling({ ...cleared, [s.id]: 1 }, conquestBest);
    if (level > now) return { stage: s.id, level };
  }
  for (let floor = conquestBest + 1; floor <= UNIFY_FLOOR; floor++) {
    const level = trainCeiling(cleared, floor);
    if (level > now) return { floor, level };
  }
  return null;
}

export interface TrainPlan { to: number; gold: number }

/** steps만큼(한도·등급 상한까지) 올리는 비용. 더 올릴 수 없으면 null */
export function trainPlan(owned: Pick<OwnedGeneral, 'level' | 'exp'>, rank: Rarity, ceiling: number, steps: number): TrainPlan | null {
  const to = Math.min(owned.level + steps, maxLevel(rank), ceiling);
  if (to <= owned.level) return null;
  let exp = -owned.exp;
  for (let l = owned.level; l < to; l++) exp += expToNext(l);
  return { to, gold: Math.max(1, Math.ceil(exp / TRAIN_EXP_PER_GOLD)) };
}
