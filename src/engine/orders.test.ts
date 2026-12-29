import { describe, expect, it } from 'vitest';
import { GENERAL_MAP } from '../data/generals';
import { ORDER_HOLD, simulateBattle, type BattleOrder } from './battle';
import { buildProfile, makeMember, type UnitProfile } from './unit';

function squad(ids: (string | null)[], level = 30): UnitProfile {
  const profile = buildProfile(ids.map((id) => (id ? makeMember(GENERAL_MAP[id], level, 0) : null)));
  if (!profile) throw new Error('주장이 없습니다');
  return profile;
}
const mine = [squad(['guanyu', 'zhangfei', null, 'zhugeliang', 'liubei', null]), squad(['zhaoyun', 'machao', null, 'pangtong', null, null]), squad(['sunce', 'zhouyu', null, 'lusu', null, null])];
const foes = [squad(['caocao', 'xuchu', 'zhangliao', 'xunyu', null, null]), squad(['xiahoudun', 'caoren', null, 'chengyu', null, null]), squad(['zhanghe', 'yujin', null, 'jiaxu', null, null])];
const fight = (seed: number, orders: BattleOrder[]) => simulateBattle(mine, foes, seed, undefined, { orders });
const SEEDS = Array.from({ length: 40 }, (_, i) => 11 + i * 7919);

describe('전투 중 군령', () => {
  it('군령을 내려도 그 이전 기록은 그대로다 (화면이 보던 곳에서 이어진다)', () => {
    for (const seed of SEEDS) {
      const plain = fight(seed, []);
      const at = plain.events.findIndex((e) => e.kind === 'omen');
      if (at < 0) continue;
      for (const kind of ['focus', 'guard', 'rally'] as const) {
        const next = fight(seed, [{ kind, at, target: 0 }]);
        expect(next.events.slice(0, at + 1)).toEqual(plain.events.slice(0, at + 1));
        expect(next.events[at + 1].order).toBe(kind);
        expect(fight(seed, [{ kind, at, target: 0 }])).toEqual(next);
      }
    }
  });

  it('행동 도중에 내린 군령도 이미 보여 준 연쇄를 바꾸지 않는다', () => {
    for (const seed of SEEDS) {
      const plain = fight(seed, []);
      for (const at of [1, 4, 7]) {
        const next = fight(seed, [{ kind: 'focus', at, target: 1 }]);
        const heard = next.events.findIndex((e) => e.kind === 'order');
        expect(heard).toBeGreaterThan(at);
        expect(next.events.slice(0, heard)).toEqual(plain.events.slice(0, heard));
      }
    }
  });

  it('모자란 군령과 예고 없는 방어는 듣지 않는다', () => {
    const orders = (list: BattleOrder[]) => fight(SEEDS[0], list).events.filter((e) => e.kind === 'order').length;
    expect(orders([{ kind: 'guard', at: 0 }])).toBe(0);
    expect(orders([{ kind: 'focus', at: 0, target: 0 }, { kind: 'focus', at: 0, target: 0 }])).toBe(1);
    for (const seed of SEEDS) for (const e of fight(seed, []).events) {
      expect(e.live!.points).toBeGreaterThanOrEqual(0);
      expect(e.live!.points).toBeLessThanOrEqual(ORDER_HOLD);
    }
  });

  it('방어하면 큰 전법의 피해가 크게 준다', () => {
    let checked = 0;
    for (const seed of SEEDS) {
      const at = fight(seed, []).events.findIndex((e) => e.kind === 'omen');
      if (at < 0) continue;
      const blow = (list: BattleOrder[]) => {
        const ev = fight(seed, list).events;
        const i = ev.findIndex((e, n) => n > at && e.kind === 'skill' && e.actor?.side === 1 && e.actor.idx === 0);
        return ev[i]?.hits.reduce((n, h) => n + h.amount, 0);
      };
      if (fight(seed, []).events.slice(at).some((e) => e.kind === 'break' || (e.kind === 'rout' && e.actor?.side === 1 && e.actor.idx === 0))) continue;
      expect(blow([{ kind: 'guard', at }])).toBeLessThan(blow([])! * 0.4);
      checked++;
    }
    expect(checked).toBeGreaterThan(3);
  });

  it('예고에 맞춰 적장을 집중하면 손 놓고 볼 때보다 많이 이긴다', () => {
    const wins = (play: boolean) => SEEDS.filter((seed) => {
      const orders: BattleOrder[] = [];
      let r = fight(seed, orders);
      for (let i = 0; play && i < r.events.length; i++) {
        const e = r.events[i];
        if (e.kind !== 'omen' || e.live!.points < 1) continue;
        orders.push({ kind: 'focus', at: e.id, target: 0 });
        r = fight(seed, orders);
      }
      return r.win;
    }).length;
    expect(wins(true)).toBeGreaterThan(wins(false));
  });

  it('군령 전투가 아니면 예고도 없다', () => {
    for (const seed of SEEDS) {
      const r = simulateBattle(mine, foes, seed);
      expect(r.events.some((e) => e.live || ['omen', 'order', 'break'].includes(e.kind))).toBe(false);
    }
  });
});
