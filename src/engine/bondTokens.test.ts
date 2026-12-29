import { beforeEach, describe, expect, it, vi } from 'vitest';
import { decideSync, progressSignature } from '../cloud/reconcile';
import { GENERAL_MAP, RECRUITABLE } from '../data/generals';
import { useGame } from '../store/gameStore';
import { freshSave, migrateSave, sanitizeSave } from '../store/saveData';
import { STAR_COST, starGoal, tokensFor } from './bondTokens';

const own = (stars: number, promote = 0) => ({ level: 1, exp: 0, stars, promote });
const all = (stars: number) => Object.fromEntries(RECRUITABLE.map((g) => [g.id, own(stars)]));
const byRarity = (r: string) => RECRUITABLE.find((g) => g.rarity === r)!.id;

describe('인연패', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useGame.setState({ ...freshSave(), battle: null, freePulls: 10, freeGrantDay: '2099-01-01' });
  });

  it('새 장수는 인연패를 주지 않는다', () => {
    useGame.setState({ roster: {} });
    const [r] = useGame.getState().recruit(1)!;
    expect(r.isNew).toBe(true);
    expect(r.tokens).toBe(0);
    expect(useGame.getState().bondTokens).toBe(0);
  });

  it('중복은 ★+1과 인연패를, ★5 중복은 두 배와 금화를 준다', () => {
    useGame.setState({ roster: all(4), gold: 0 });
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const id = byRarity('SSR');
    const [a] = useGame.getState().recruit(1)!;
    expect([a.def.id, a.stars, a.tokens, a.refund]).toEqual([id, 5, 10, 0]);
    const [b] = useGame.getState().recruit(1)!;
    expect([b.stars, b.tokens, b.refund]).toEqual([5, 20, 30]);
    expect(useGame.getState().bondTokens).toBe(30);
    expect(useGame.getState().gold).toBe(30);
  });

  it('10연에서 같은 장수가 ★5를 넘으면 그때부터 두 배다', () => {
    useGame.setState({ roster: all(3) });
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const got = useGame.getState().recruit(10)!.map((r) => r.tokens);
    expect(got).toEqual([10, 10, 20, 20, 20, 20, 20, 20, 20, 20]);
    expect(useGame.getState().bondTokens).toBe(180);
  });

  it('태생 등급 비용으로 ★을 올리고, 모자라거나 ★5거나 없는 장수면 거절한다', () => {
    const r = byRarity('R');
    useGame.setState({ roster: { [r]: own(3, 2) }, bondTokens: STAR_COST.R * 2 + 1 });
    const { raiseStar } = useGame.getState();
    expect(raiseStar(r)).toBe(true);
    expect(raiseStar(r)).toBe(true);
    expect(raiseStar(r)).toBe(false);
    expect(useGame.getState().roster[r]).toEqual(own(5, 2));
    expect(useGame.getState().bondTokens).toBe(1);
    useGame.setState({ roster: { [r]: own(0) }, bondTokens: STAR_COST.R - 1 });
    expect(raiseStar(r)).toBe(false);
    expect(raiseStar(byRarity('SSR'))).toBe(false);
    expect(useGame.getState().bondTokens).toBe(STAR_COST.R - 1);
  });

  it('예전 저장은 오른 ★만큼 한 번만 소급한다', () => {
    const old = { ...freshSave(), roster: { [byRarity('SSR')]: own(2), [byRarity('SR')]: own(5), [byRarity('R')]: own(1) } } as Record<string, unknown>;
    delete old.bondTokens;
    const moved = migrateSave(old, 17);
    expect(moved.bondTokens).toBe(20 + 15 + 1);
    expect(migrateSave({ ...moved, bondTokens: 3 }, 18).bondTokens).toBe(3);
    expect(sanitizeSave({ ...moved, bondTokens: -5 }).bondTokens).toBe(0);
    expect(sanitizeSave({ ...moved, bondTokens: 'x' }).bondTokens).toBe(0);
  });

  it('소급분만 생긴 기기는 다른 기기의 새 기록을 묻지 않고 받는다', () => {
    const base = { ...freshSave(), totalPulls: 5, roster: all(2) };
    const local = { ...base, bondTokens: 400 };
    const remote = { ...base, totalPulls: 9, bondTokens: 420 };
    // v17에서 저장해 둔 기준에는 인연패 항목이 없다
    expect(progressSignature(local)).not.toContain('bondTokens');
    expect(decideSync(local, { save: remote, updatedAt: 2 }, { uid: 'u', updatedAt: 1, signature: progressSignature(base) })).toBe('download');
  });

  it('다음에 쓸 곳은 ★이 덜 찬 가장 높은 등급이고, 남은 ★보다 많이 세지 않는다', () => {
    const [ssr, sr] = [byRarity('SSR'), byRarity('SR')];
    const goal = (roster: Record<string, ReturnType<typeof own>>, n: number) => starGoal(roster, GENERAL_MAP, n);
    expect(goal({ [ssr]: own(3), [sr]: own(0) }, 59)).toEqual({ rarity: 'SSR', count: 0, need: 1 });
    expect(goal({ [ssr]: own(3), [sr]: own(0) }, 600)).toEqual({ rarity: 'SSR', count: 2, need: 0 });
    expect(goal({ [ssr]: own(5), [sr]: own(0) }, 45)).toEqual({ rarity: 'SR', count: 2, need: 0 });
    expect(goal({ [ssr]: own(5) }, 999)).toBeNull();
  });

  it('★5 중복만 두 배다', () => {
    expect(GENERAL_MAP[byRarity('SR')].rarity).toBe('SR');
    expect([tokensFor('R', 4), tokensFor('R', 5), tokensFor('SR', 5)]).toEqual([1, 2, 6]);
  });
});
