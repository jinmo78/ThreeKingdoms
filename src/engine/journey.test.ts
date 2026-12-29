import { describe, expect, it } from 'vitest';
import { BOSSES, EVENTS, RELIC_MAP, START_PACKS } from '../data/journey';
import { GENERAL_MAP } from '../data/generals';
import {
  answerEvent, BOSS_STEP, choosePack, draft, newRun, PARTY_MAX, partyProfile, reroll, setCommander, skipDraft, takeRelic, takeRoad, validRun, type Run,
} from './journey';
import { mulberry32 } from './rng';

/** 아무거나 골라 끝까지 간다. 지나온 상태를 모두 돌려준다 */
function wander(seed: number): Run[] {
  const rnd = mulberry32(seed);
  const pick = (n: number) => Math.floor(rnd() * n);
  let run = newRun(seed);
  const trail = [run];
  run = choosePack(run, run.packs[pick(3)]);
  trail.push(run);
  for (let i = 0; i < 80 && run.phase !== 'over'; i++) {
    if (run.phase === 'road') run = takeRoad(run, pick(run.roads.length)).run;
    else if (run.phase === 'draft') run = rnd() < 0.15 ? skipDraft(run) : rnd() < 0.15 && run.rerolls ? reroll(run) : draft(run, run.options[pick(3)], run.party.length >= PARTY_MAX ? run.party[pick(6)] : undefined);
    else if (run.phase === 'relic') run = takeRelic(run, run.options[pick(run.options.length)]);
    else run = answerEvent(run, pick(2));
    trail.push(run);
  }
  return trail;
}

describe('천하 유람', () => {
  it('자료의 장수·보물 id가 모두 있다', () => {
    for (const p of START_PACKS) { expect(p.members.every((m) => GENERAL_MAP[m])).toBe(true); expect(RELIC_MAP[p.relic]).toBeTruthy(); }
    for (const b of BOSSES) expect(b.members.every((m) => GENERAL_MAP[m])).toBe(true);
    for (const e of EVENTS) expect(e.choices).toHaveLength(2);
  });

  it('어떤 길로 가도 끝이 나고, 부대와 병력이 정상 범위다', () => {
    for (let s = 1; s <= 60; s++) {
      const trail = wander(s * 7919);
      const end = trail[trail.length - 1];
      expect(end.phase).toBe('over');
      if (end.won) expect(end.step).toBe(BOSS_STEP);
      for (const r of trail) {
        expect(validRun(JSON.parse(JSON.stringify(r)))).toBe(true);
        expect(new Set(r.party).size).toBe(r.party.length);
        expect(new Set(r.relics).size).toBe(r.relics.length);
        expect(r.hp).toBeGreaterThanOrEqual(0);
        expect(r.hp).toBeLessThanOrEqual(1);
        if (r.phase === 'draft') expect(r.options.some((o) => r.party.includes(o))).toBe(false);
      }
    }
  });

  it('같은 시드와 같은 선택이면 같은 판이다 (새로고침으로 다시 뽑을 수 없다)', () => {
    expect(wander(4242)).toEqual(wander(4242));
    const run = choosePack(newRun(5), newRun(5).packs[0]);
    expect(takeRoad(JSON.parse(JSON.stringify(run)), 1)).toEqual(takeRoad(run, 1));
  });

  it('주장을 바꾸면 부대 병과가 바뀐다', () => {
    const run = { ...choosePack(newRun(1), newRun(1).packs[0]), party: ['guanyu', 'zhangfei', 'huangzhong'] };
    expect(partyProfile(run).troop).toBe('cavalry');
    expect(partyProfile(setCommander(run, 'huangzhong')).troop).toBe('archer');
  });

  it('보물은 조건이 맞을 때만 힘이 된다', () => {
    const run = { ...choosePack(newRun(1), newRun(1).packs[0]), party: ['guanyu', 'zhangfei', 'liubei'], relics: [] as string[] };
    const power = (relics: string[], party = run.party) => partyProfile({ ...run, relics, party }).power;
    expect(power(['twin'])).toBeGreaterThan(power([]));
    expect(power(['seal'])).toBe(power([]));
    const four = ['guanyu', 'zhangliao', 'ganning', 'gaoshun'];
    expect(power(['seal'], four)).toBeGreaterThan(power([], four) * 1.2);
  });

  it('규칙에 없는 행동은 무시하고, 깨진 저장은 버린다', () => {
    const run = choosePack(newRun(9), newRun(9).packs[0]);
    expect(draft(run, 'guanyu')).toBe(run);
    expect(takeRelic(run, 'seal')).toBe(run);
    expect(takeRoad(run, 99).run).toBe(run);
    for (const bad of [null, 3, {}, { ...run, party: ['nobody'] }, { ...run, step: 99 }, { ...run, hp: NaN }, { ...run, relics: ['x'] }, { ...run, roads: [{ kind: 'battle', foe: { members: ['x'], level: 1 } }] }]) {
      expect(validRun(bad)).toBe(false);
    }
  });
});
