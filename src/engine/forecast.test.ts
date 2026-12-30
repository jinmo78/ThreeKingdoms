import { describe, expect, it } from 'vitest';
import { FORMATIONS } from '../data/formations';
import { GENERAL_MAP, RECRUITABLE } from '../data/generals';
import type { OwnedGeneral, Unit } from '../types';
import { SLOTS } from '../types';
import { autoFormation } from './autoFormation';
import { campLevel, fieldRoster } from './camp';
import { useGame } from '../store/gameStore';
import { freshSave } from '../store/saveData';
import { conquestFloor, formedUnits, imprintBonus } from './conquest';
import { findHints, forecast, HINT_LIMIT, POOL_LIMIT } from './forecast';
import { enemyUnitsToProfiles, playerProfiles, unitProfile } from './profiles';

const rosterAt = (level: number, top = 0, topLevel = level): Record<string, OwnedGeneral> =>
  Object.fromEntries(RECRUITABLE.map((g, i) => [g.id, { level: i < top ? topLevel : level, exp: 0, stars: 5, promote: 0 }]));

describe('군영 레벨', () => {
  it('12번째 레벨까지 올리고 등급 상한과 원래 명단을 지킨다', () => {
    const roster = rosterAt(20, 12, 70);
    const copy = structuredClone(roster);
    expect(campLevel(roster)).toBe(70);
    const field = fieldRoster(roster);
    for (const [id, o] of Object.entries(field)) {
      if (roster[id].level === 70) expect(o.level).toBe(70);
      else expect(o.level).toBe(GENERAL_MAP[id].rarity === 'R' ? 50 : 70);
    }
    expect(roster).toEqual(copy);
    expect(fieldRoster(field)).toEqual(field);
  });

  it('장수가 12명보다 적거나 11명만 키웠으면 오르지 않는다', () => {
    const few = Object.fromEntries(Object.entries(rosterAt(5, 3, 40)).slice(0, 11));
    expect(fieldRoster(few)).toBe(few);
    expect(campLevel(rosterAt(20, 11, 70))).toBe(20);
  });

  it('전투 프로필이 군영 레벨을 쓴다', () => {
    const roster = rosterAt(20, 12, 70);
    const low = Object.keys(roster).find((id) => roster[id].level === 20 && GENERAL_MAP[id].rarity === 'SSR')!;
    const unit: Unit = { commander: low, vice1: null, vice2: null, strategist: null, aide1: null, aide2: null };
    expect(unitProfile(unit, roster)!.members[0]!.level).toBe(70);
  });
});

describe('진형', () => {
  it('자동 편성은 기본진 대신 구성에 맞는 진형을 고른다', () => {
    for (const u of autoFormation(rosterAt(40))) expect(u.formationId).not.toBe('basic');
  });

  it('토벌전 적은 11층부터 한 부대씩 진형을 쓰고, 같은 층은 늘 같다', () => {
    const used = (f: number) => conquestFloor(f).enemies.filter((e) => e.formationId).length;
    expect([1, 10, 11, 21, 31, 100].map(used)).toEqual([0, 0, 1, 2, 3, 3]);
    expect([1, 10, 11, 21, 31, 100].map(formedUnits)).toEqual([0, 0, 1, 2, 3, 3]);
    expect(conquestFloor(69)).toEqual(conquestFloor(69));
    expect(new Set(Array.from({ length: 20 }, (_, i) => conquestFloor(40 + i).enemies.map((e) => e.formationId)).flat()).size).toBeGreaterThan(2);
  });
});

describe('힌트', () => {
  const roster = rosterAt(50);
  const formation = autoFormation(roster).map((u) => ({ ...u, formationId: 'basic' }));
  const input = { formation, roster, gear: {}, enemy: enemyUnitsToProfiles(conquestFloor(57).enemies) };

  it('지금보다 나아지는 수만, 약속한 승률 그대로 내놓는다', () => {
    const now = forecast(input, 100);
    const hints = findHints(input);
    expect(hints.length).toBeGreaterThan(0);
    expect(hints.length).toBeLessThanOrEqual(HINT_LIMIT);
    for (const h of hints) {
      expect(h.forecast).toEqual(forecast({ ...input, formation: h.formation }, 100));
      expect(h.forecast.win).toBeGreaterThanOrEqual(now.win);
      const ids = h.formation.flatMap((u) => SLOTS.map((s) => u[s])).filter(Boolean);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.length).toBe(18);
    }
  });

  it('힌트의 후보 안에 답이 있고, 문구는 장수나 진형 이름을 밝히지 않는다', () => {
    const names = [...RECRUITABLE.map((g) => g.name), ...FORMATIONS.map((f) => f.name)];
    let general = 0;
    for (const floor of [45, 57, 66, 75]) {
      for (const h of findHints({ ...input, enemy: enemyUnitsToProfiles(conquestFloor(floor).enemies) })) {
        const label = h.label.replace('반동탁 연합', '');
        expect(names.filter((n) => label.includes(n))).toEqual([]);
        const before = formation[h.unit];
        const after = h.formation[h.unit];
        if (h.kind === 'form') {
          expect(h.pool).toEqual([]);
          continue;
        }
        general++;
        // 상성은 부대 안에서 주장이 바뀌고, 나머지는 새 장수 한 명이 들어온다
        const id = h.kind === 'matchup' ? after.commander! : SLOTS.map((s) => after[s]!).find((x) => !SLOTS.some((s) => before[s] === x))!;
        expect(h.pool).toContain(id);
        expect(h.pool.length).toBeLessThanOrEqual(POOL_LIMIT);
        if (h.slot) expect(after[h.slot]).toBe(id);
      }
    }
    expect(general).toBeGreaterThan(0);
  });

  it('계속 지는 상대에게도 피해를 늘리는 수를 내놓는다', () => {
    const hard = { ...input, enemy: enemyUnitsToProfiles(conquestFloor(75).enemies) };
    expect(forecast(hard).win).toBe(0);
    const hints = findHints(hard);
    expect(hints.length).toBeGreaterThan(0);
    expect(hints[0].forecast.dealt).toBeGreaterThan(forecast(hard, 100).dealt);
  });

  it('토벌전은 예상 승률과 같은 부대·적으로 싸운다', () => {
    useGame.setState({ ...freshSave(), roster, formation, cleared: { '4-3': 1 }, conquestBest: 56, battle: null });
    expect(useGame.getState().startConquest()).toBe(true);
    const live = useGame.getState().battle!.live!;
    expect(live.mine).toEqual(playerProfiles(formation, roster, {}, imprintBonus(56)));
    expect(live.foes).toEqual(input.enemy);
  });

  it('부대가 비었거나 상대가 없으면 승률 0', () => {
    expect(forecast({ ...input, formation: [] })).toEqual({ win: 0, left: 0, dealt: 0 });
    expect(forecast({ ...input, enemy: [] })).toEqual({ win: 0, left: 0, dealt: 0 });
  });
});
