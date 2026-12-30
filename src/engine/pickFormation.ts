// ============================================================
// 진형 고르기 — 구성에 맞는 진형을 계산으로 고른다 (자동 편성 · 적 군단)
// 점수 = 한 번 행동할 때 주는 피해 × 버티는 힘 × 선공 이득
// ============================================================
import { FORMATION_IDS, type FormationId } from '../data/formations';
import { buildProfile, type UnitMember, type UnitProfile } from './unit';

const CHAIN = [1, 0.75, 0.85, 1.0];

export function combatScore(p: UnitProfile): number {
  const cast = (i: number, step: number) => {
    const m = p.members[i];
    if (!m) return 0;
    const s = m.def.skill;
    const base = s.scaling === 'war' ? p.atk : s.scaling === 'int' ? p.intel * 1.25 : p.def * 1.1;
    // 전체 공격은 평균 두 부대를 맞힌다
    const reach = s.effect === 'sweep' ? 2 : s.effect === 'heal' ? 0.7 : 1;
    return base * s.power * reach * CHAIN[step] * (1 + (m.skillPower ?? 0)) * p.skillPowerMul * (step ? p.chainSkillMul : 1);
  };
  let rate = Math.max(0, Math.min(0.85, p.synergy.chainRate + p.chainBonus));
  let skill = cast(0, 0);
  let odds = 1;
  [1, 2, 3].forEach((i, k) => {
    if (!p.members[i]) return;
    odds *= rate;
    rate *= 0.6;
    skill += odds * cast(i, k + 1);
  });
  const hit = (p.skillRate * skill + (1 - p.skillRate) * p.atk * p.attackMul) * p.synergy.powerMult;
  const hold = p.hp * (1 + (p.def * 0.5 + p.intel * 0.45) / 200);
  return hit * hold * p.speed * (1 + p.gaugeBonus / 800);
}

/** adjust: 전장 규칙처럼 전투 직전에 부대를 바꾸는 것 */
export function rankFormations(members: (UnitMember | null)[], adjust = (p: UnitProfile) => p): { id: FormationId; score: number }[] {
  return FORMATION_IDS
    .map((id) => { const p = buildProfile(members, id); return { id, score: p ? combatScore(adjust(p)) : 0 }; })
    .sort((a, b) => b.score - a.score);
}

export function pickFormation(members: (UnitMember | null)[]): FormationId {
  return rankFormations(members)[0].id;
}
