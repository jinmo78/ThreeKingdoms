// ============================================================
// 천하 토벌전 — 4-3 적벽 클리어 후 열리는 끝없는 도전
// · 층마다 위 → 촉 → 오 → 군웅 군단이 번갈아 등장, 5층마다 정예 혼성군(보스)
// · 층의 적 구성은 고정(시드 = 층 번호)이라 같은 층은 편성을 바꿔 가며 재도전 가능
// · UNIFY_FLOOR(천하통일) 이후는 정예·만돌파 구성. 층마다 전장 규칙이 하나 붙고 적 레벨이 끝없이 오른다
// ============================================================
import type { EnemyUnit } from '../types';
import { generateArmy, type ArmyTheme } from './aiArmy';
import { fieldOrder, FIELDS, onField, type FieldId } from './battlefield';
import { combatScore } from './pickFormation';
import { enemyUnitsToProfiles } from './profiles';

const ROTATION: ArmyTheme[] = ['wei', 'shu', 'wu', 'qun'];

/** 이 층을 깨면 천하통일 */
export const UNIFY_FLOOR = 100;
/** 통일 이후 층마다 오르는 적 레벨 */
export const LEVEL_PER_FLOOR = 1.5;
/** 전장이 있는 층에서 견주는 적 군단 후보 수 */
const ARMY_TRIES = 3;
/** 각인: 층당 +0.4%, 상한 +20% (50층분) */
export const IMPRINT_PER_FLOOR = 0.004;
export const IMPRINT_CAP = 0.2;

export interface ConquestFloor {
  floor: number;
  theme: ArmyTheme;
  boss: boolean;
  level: number;
  stars: number;
  enemies: EnemyUnit[];
  reward: { gold: number; exp: number };
  unified: boolean;
  /** 전장 규칙. 101층부터 */
  field?: FieldId;
}

export function imprintBonus(conquestBest: number): number {
  return Math.min(IMPRINT_CAP, Math.max(0, conquestBest) * IMPRINT_PER_FLOOR);
}

/** 층의 적 레벨 */
export function floorLevel(floor: number): number {
  if (floor > UNIFY_FLOOR) return 18 + UNIFY_FLOOR + Math.round((floor - UNIFY_FLOOR) * LEVEL_PER_FLOOR);
  return 16 + floor + (floor % 5 === 0 ? 2 : 0);
}

/** 진형을 쓰는 적 부대 수: 11층부터 1 · 21층부터 2 · 31층부터 전부 */
export function formedUnits(floor: number): number {
  return Math.min(3, Math.max(0, Math.floor((floor - 1) / 10)));
}

/** 층의 전장 규칙. 100층까지는 없다 */
export function floorField(floor: number): FieldId | undefined {
  const i = floor - UNIFY_FLOOR - 1;
  return i < 0 ? undefined : fieldOrder(Math.floor(i / FIELDS.length))[i % FIELDS.length];
}

/** 층의 겉모습. 적 군단을 만들지 않아 가볍다 (다음 층 목록) */
export function floorInfo(floor: number) {
  const boss = floor % 5 === 0;
  // 100층이 천하통일. 그 뒤로는 늘 정예 혼성
  const elite = boss || floor > UNIFY_FLOOR;
  const theme: ArmyTheme = elite ? 'mixed' : ROTATION[(floor - 1) % ROTATION.length];
  return { floor, boss, elite, theme, unified: floor >= UNIFY_FLOOR, field: floorField(floor) };
}

const built = new Map<number, ConquestFloor>();

/** 적 군단 만들기가 무거워 한 번 만든 층은 기억해 둔다 */
export function conquestFloor(floor: number): ConquestFloor {
  let f = built.get(floor);
  if (!f) built.set(floor, (f = buildFloor(floor)));
  return f;
}

function buildFloor(floor: number): ConquestFloor {
  const { boss, elite, theme, unified, field } = floorInfo(floor);
  const level = floorLevel(floor);
  const stars = floor > UNIFY_FLOOR ? 5 : Math.min(5, Math.floor(floor / 10));
  const opts = { elite, stars, formed: formedUnits(floor), field };
  const seed = floor * 7919 + 17;
  // 규칙에 걸려든 약한 군단도, 유난히 센 군단도 피하려고 후보 가운데 중간 세기를 세운다
  const strength = (units: EnemyUnit[]) => enemyUnitsToProfiles(units).reduce((n, p) => n + combatScore(onField(p, field)), 0);
  const enemies = field
    ? Array.from({ length: ARMY_TRIES }, (_, i) => generateArmy(theme, level, seed + i * 104_729, opts))
      .map((units) => ({ units, score: strength(units) }))
      .sort((x, y) => x.score - y.score)[Math.floor(ARMY_TRIES / 2)].units
    : generateArmy(theme, level, seed, opts);
  return {
    floor,
    theme,
    boss,
    level,
    stars,
    enemies,
    reward: { gold: 40 + floor * 4 + (boss ? 60 : 0), exp: 450 + floor * 15 },
    unified,
    field,
  };
}
