import { beforeEach, describe, expect, it } from 'vitest';
import { STAGES } from '../data/stages';
import { useGame } from '../store/gameStore';
import { freshSave } from '../store/saveData';
import { conquestFloor, floorLevel } from './conquest';
import { nextCeiling, trainCeiling, trainPlan } from './training';

const all = Object.fromEntries(STAGES.map((s) => [s.id, 1]));

describe('훈련', () => {
  beforeEach(() => useGame.setState({ ...freshSave(), battle: null }));

  it('한도는 이긴 가장 강한 적의 레벨이고 통일 뒤에는 풀린다', () => {
    expect(trainCeiling({}, 0)).toBe(1);
    expect(trainCeiling({ '1-1': 1, '1-2': 1 }, 0)).toBe(4);
    expect(trainCeiling(all, 0)).toBe(40);
    // 55층 정예(73)가 56층(72)보다 강하다
    expect(trainCeiling(all, 56)).toBe(73);
    expect(trainCeiling(all, 99)).toBeLessThan(150);
    expect(trainCeiling(all, 100)).toBe(150);
    for (const f of [1, 5, 57, 100, 101]) expect(floorLevel(f)).toBe(conquestFloor(f).level);
  });

  it('다음 한도는 실제로 한도가 오르는 가장 가까운 승리를 가리킨다', () => {
    // 57층(73)은 지금 한도와 같아 오르지 않고 58층에서 오른다
    expect(nextCeiling(all, 56)).toEqual({ floor: 58, level: 74 });
    expect(nextCeiling(all, 99)).toEqual({ floor: 100, level: 150 });
    expect(nextCeiling(all, 100)).toBeNull();
    // 1-1의 적은 Lv.1이라 이겨도 오르지 않는다
    expect(nextCeiling({}, 0)?.stage).toBe('1-2');
    for (let best = 0; best < 100; best++) {
      const next = nextCeiling(all, best)!;
      expect(trainCeiling(all, next.floor! - 1)).toBe(trainCeiling(all, best));
      expect(trainCeiling(all, next.floor!)).toBe(next.level);
    }
  });

  it('남은 경험치만큼만 받고 등급 상한과 한도에서 멈춘다', () => {
    expect(trainPlan({ level: 40, exp: 0 }, 'SSR', 73, 1)).toEqual({ to: 41, gold: 83 });
    expect(trainPlan({ level: 40, exp: 392 }, 'SSR', 73, 1)).toEqual({ to: 41, gold: 44 });
    expect(trainPlan({ level: 40, exp: 0 }, 'SSR', 73, 10)).toEqual({ to: 50, gold: 920 });
    expect(trainPlan({ level: 45, exp: 0 }, 'R', 73, 10)?.to).toBe(50);
    expect(trainPlan({ level: 70, exp: 0 }, 'SSR', 73, 10)?.to).toBe(73);
    expect(trainPlan({ level: 73, exp: 0 }, 'SSR', 73, 1)).toBeNull();
    expect(trainPlan({ level: 80, exp: 0 }, 'SSR', 73, 1)).toBeNull();
    expect(trainPlan({ level: 40, exp: 829 }, 'SSR', 73, 1)?.gold).toBe(1);
  });

  it('나눠 훈련해도 한 번에 할 때보다 싸지지 않는다', () => {
    let gold = 0;
    for (let level = 1; level < 40; level++) gold += trainPlan({ level, exp: 0 }, 'SSR', 73, 1)!.gold;
    expect(gold).toBe(trainPlan({ level: 1, exp: 0 }, 'SSR', 73, 39)!.gold);
  });

  it('금화를 쓰고 레벨만 올리며, 모자라거나 없는 장수면 그대로다', () => {
    const { train } = useGame.getState();
    useGame.setState({ cleared: all, conquestBest: 56, gold: 1000, roster: { caocao: { level: 40, exp: 0, stars: 5, promote: 0 } } });
    expect(train('caocao', 10)).toBe(true);
    expect(useGame.getState().gold).toBe(80);
    expect(useGame.getState().roster.caocao).toEqual({ level: 50, exp: 0, stars: 5, promote: 0 });
    expect(train('caocao', 1)).toBe(false);
    expect(train('guanyu', 1)).toBe(false);
    expect(useGame.getState().gold).toBe(80);
  });
});
