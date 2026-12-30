import { describe, expect, it } from 'vitest';
import { conquestFloor, floorField, floorInfo, floorLevel, imprintBonus, IMPRINT_CAP, UNIFY_FLOOR } from './conquest';

describe('conquestFloor', () => {
  it('적 레벨은 100층까지 층마다 1, 그 뒤로는 1.5씩 멈추지 않고 오른다', () => {
    expect([1, 5, 99, 100].map(floorLevel)).toEqual([17, 23, 115, 118]);
    expect([101, 108, 120, 200].map(floorLevel)).toEqual([120, 130, 148, 268]);
  });

  it('전장 규칙은 101층부터 층마다 하나, 이어서 같은 규칙은 없고 아홉 층마다 모두 나온다', () => {
    expect([1, 69, 100].map(floorField)).toEqual([undefined, undefined, undefined]);
    const rules = Array.from({ length: 180 }, (_, i) => floorField(101 + i));
    rules.forEach((r, i) => { expect(r).toBeDefined(); expect(r).not.toBe(rules[i + 1]); });
    for (let i = 0; i < 180; i += 9) expect(new Set(rules.slice(i, i + 9)).size).toBe(9);
    const f = conquestFloor(108);
    expect([f.field, f.boss, f.theme, f.unified]).toEqual([floorInfo(108).field, false, 'mixed', true]);
  });

  it('통일 이후는 정예 혼성·★5다', () => {
    const f = conquestFloor(UNIFY_FLOOR + 1);
    expect(f.theme).toBe('mixed');
    expect(f.stars).toBe(5);
    expect(f.unified).toBe(true);
  });

  it('각인은 층당 0.4% · 상한 20%', () => {
    expect(imprintBonus(0)).toBe(0);
    expect(imprintBonus(10)).toBeCloseTo(0.04);
    expect(imprintBonus(100)).toBe(IMPRINT_CAP);
  });
});
