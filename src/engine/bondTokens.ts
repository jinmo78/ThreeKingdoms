// ============================================================
// 인연패 — 중복 장수가 나올 때 모여, 원하는 장수의 ★을 직접 올린다
// ------------------------------------------------------------
// · 중복이면 ★+1과 함께 태생 등급만큼 받는다. 이미 ★5면 두 배 (금화 환급은 따로)
// · 비용도 태생 등급 기준. 품계로 등급이 올라도 비용은 그대로다
// 수치를 바꾸면 전원 ★5까지의 등용 수를 다시 잰다 (docs/GAME_DESIGN_SPEC.md 8.1)
// ============================================================
import type { GeneralDef, OwnedGeneral, Rarity } from '../types';
import { MAX_STARS } from './unit';

export const TOKEN_GAIN: Record<Rarity, number> = { SSR: 10, SR: 3, R: 1 };
export const TOKEN_FULL_MULT = 2;
export const STAR_COST: Record<Rarity, number> = { SSR: 60, SR: 20, R: 8 };

/** 중복 1장으로 받는 인연패. stars는 뽑기 전의 ★ */
export const tokensFor = (rarity: Rarity, stars: number) => TOKEN_GAIN[rarity] * (stars >= MAX_STARS ? TOKEN_FULL_MULT : 1);

/** 인연패가 없던 때의 저장: 지금까지 오른 ★만큼 소급한다 */
export function backfillTokens(roster: Record<string, OwnedGeneral>, defs: Record<string, GeneralDef>): number {
  return Object.entries(roster).reduce((n, [id, o]) => n + (defs[id] ? TOKEN_GAIN[defs[id].rarity] * o.stars : 0), 0);
}

/** 다음에 인연패를 쓸 곳: ★이 덜 찬 가장 높은 등급과, 지금 올릴 수 있는 ★ 수. 0이면 need만큼 더 모아야 한다 */
export interface StarGoal { rarity: Rarity; count: number; need: number }
export function starGoal(roster: Record<string, OwnedGeneral>, defs: Record<string, GeneralDef>, tokens: number): StarGoal | null {
  for (const rarity of ['SSR', 'SR', 'R'] as const) {
    const missing = Object.entries(roster).reduce((n, [id, o]) => n + (defs[id]?.rarity === rarity ? MAX_STARS - o.stars : 0), 0);
    if (missing <= 0) continue;
    const count = Math.min(missing, Math.floor(tokens / STAR_COST[rarity]));
    return { rarity, count, need: count ? 0 : STAR_COST[rarity] - tokens };
  }
  return null;
}
