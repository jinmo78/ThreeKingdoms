// ============================================================
// AI 군단 생성 — 모의전 · 천하 토벌전용
// 세력별 장수 풀에서 무작위로 18명을 뽑아 "자동 편성"으로 3부대를 구성
// (플레이어와 같은 알고리즘이라 시너지를 제대로 맞춘 상대가 나옴)
// ============================================================
import { GENERAL_MAP, RECRUITABLE } from '../data/generals';
import { FACTION } from '../data/meta';
import type { EnemyUnit, Faction, GeneralDef, OwnedGeneral } from '../types';
import { SLOTS } from '../types';
import { autoFormation } from './autoFormation';
import { onField, type FieldId } from './battlefield';
import { rankFormations } from './pickFormation';
import { mulberry32 } from './rng';
import { makeMember } from './unit';

export type ArmyTheme = Faction | 'mixed';
export const ARMY_THEMES: ArmyTheme[] = ['wei', 'shu', 'wu', 'qun', 'mixed'];

export function themeLabel(t: ArmyTheme) {
  return t === 'mixed' ? '혼성군' : `${FACTION[t].full}군`;
}

/** 가장 어울리는 진형 점수의 이 비율 안이면 쓸 수 있다 */
const FORM_FIT = 0.85;

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface ArmyOptions {
  /** 정예: SSR·SR 장수만 사용 */
  elite?: boolean;
  /** 장수 돌파 단계 (능력치 +4%/단계) */
  stars?: number;
  /** 앞에서부터 이만큼의 부대가 진형을 쓴다 (기본 0 = 모두 기본진) */
  formed?: number;
  /** 전장 규칙. 진형을 이 규칙에 맞춰 고른다 */
  field?: FieldId;
}

/** 모의전 상대: 테마 · 강도(평균 레벨 대비 ±) · 시드 */
export function practiceOpponent(theme: ArmyTheme, diff: number, seed: number, avgLevel: number) {
  const level = Math.max(1, avgLevel + diff);
  return {
    level,
    enemies: generateArmy(theme, level, seed, { formed: 3 }),
    label: `${themeLabel(theme)} Lv.${level} #${(seed % 1000).toString().padStart(3, '0')}`,
  };
}

export function generateArmy(theme: ArmyTheme, level: number, seed: number, opts: ArmyOptions = {}): EnemyUnit[] {
  const rng = mulberry32(seed);
  let pool: GeneralDef[] = RECRUITABLE.filter((g) => theme === 'mixed' || g.faction === theme);
  if (opts.elite) pool = pool.filter((g) => g.rarity !== 'R');
  const picked = shuffle(pool, rng).slice(0, 18);
  const roster: Record<string, OwnedGeneral> = {};
  for (const g of picked) roster[g.id] = { level, exp: 0, stars: opts.stars ?? 0 };
  return autoFormation(roster)
    .filter((u) => u.commander)
    .map((u, i) => {
      const members = SLOTS.map((s) => u[s]);
      const unit: EnemyUnit = { members, level, stars: opts.stars ?? 0 };
      if (i >= (opts.formed ?? 0)) return unit;
      // 늘 같은 진형만 만나지 않도록, 구성에 어울리는 진형 가운데 시드로 고른다
      const ranked = rankFormations(members.map((id) => (id ? makeMember(GENERAL_MAP[id], level, opts.stars ?? 0) : null)), (p) => onField(p, opts.field));
      const fit = ranked.filter((f) => f.score >= ranked[0].score * FORM_FIT);
      return { ...unit, formationId: fit[Math.floor(rng() * fit.length)].id };
    });
}
