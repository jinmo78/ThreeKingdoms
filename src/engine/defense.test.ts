import { beforeEach, describe, expect, it } from 'vitest';
import { useGame } from '../store/gameStore';
import { freshSave } from '../store/saveData';
import type { Unit } from '../types';
import { fieldDefenders } from './lords';
import { emptyUnit } from './profiles';
import { squadKey } from './siege';

const own = (ids: string[], level = 60) => Object.fromEntries(ids.map((id) => [id, { level, exp: 0, stars: 3, promote: 0 }]));
const unit = (commander: string, vice1: string | null = null): Unit => ({ ...emptyUnit(), commander, vice1 });
const A = unit('liubei', 'jianyong');
const B = unit('zhangfei');
const C = unit('xuchu');

function setup(formation: Unit[], garrison: Unit | null) {
  useGame.setState({
    ...freshSave(), battle: null, view: 'campaign', formation,
    roster: own(['liubei', 'jianyong', 'zhangfei', 'xuchu', 'huanggai']),
    cleared: { '1-1': 1, '8-3': 1 },
    castles: { '1-1': { level: 3, garrison, since: Date.now() } },
    threats: [{ id: 't1', stageId: '1-1', lordId: 'caocao', eta: 1, level: 80 }],
  });
}
const fighters = () => useGame.getState().battle!.result.units[0].length;

describe('방어전 부대', () => {
  beforeEach(() => setup([A, B, C], null));

  it('수비 부대가 없어도 편성한 세 부대가 나가고, 다친 병력이 남는다', () => {
    expect(useGame.getState().acceptThreat('t1')).toBe(true);
    const s = useGame.getState();
    expect(fighters()).toBe(3);
    expect(s.battle!.mode).toBe('defense');
    expect(Object.keys(s.wounds).length).toBeGreaterThan(0);
    expect(s.threats).toHaveLength(0);
    s.closeBattle();
    expect(useGame.getState().view).toBe('campaign');
  });

  it('고른 부대만 나간다', () => {
    useGame.getState().acceptThreat('t1', [1]);
    expect(fighters()).toBe(1);
  });

  it('수비 부대는 늘 함께 나가고 같은 주장이 두 번 나가지 않으며, 부상은 편성 부대에만 남는다', () => {
    setup([A, B, C], A);
    useGame.getState().acceptThreat('t1');
    expect(fighters()).toBe(3);
    expect(useGame.getState().wounds[squadKey('liubei')]).toBeUndefined();
  });

  it('모두 세 부대까지, 장수가 겹치는 부대는 빠진다', () => {
    const ready = [unit('huanggai'), B, C].map((u, idx) => ({ idx, unit: u }));
    expect(fieldDefenders(A, ready)).toEqual([0, 1]);
    expect(fieldDefenders(A, [{ idx: 0, unit: unit('jianyong') }, { idx: 1, unit: B }])).toEqual([1]);
  });

  it('막을 부대가 없으면 전투는 열리지 않고, 맡기면 성 레벨만 내려간다', () => {
    setup([emptyUnit(), emptyUnit(), emptyUnit()], null);
    expect(useGame.getState().acceptThreat('t1')).toBe(false);
    expect(useGame.getState().threats).toHaveLength(1);
    expect(useGame.getState().autoResolveThreat('t1')).toBe(true);
    const s = useGame.getState();
    expect(s.castles['1-1'].level).toBe(2);
    expect(s.battle).toBeNull();
    expect(s.threatReports).toHaveLength(1);
  });

  it('전투를 보지 않고 맡기면 편성 부대는 나가지도 다치지도 않는다', () => {
    useGame.getState().autoResolveThreat('t1');
    expect(useGame.getState().wounds).toEqual({});
    expect(useGame.getState().threatReports[0].win).toBe(false);
  });
});
