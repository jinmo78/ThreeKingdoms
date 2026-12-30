import { describe, expect, it } from 'vitest';
import { RECRUITABLE } from '../data/generals';
import { freshSave } from '../store/saveData';
import { useGame } from '../store/gameStore';
import type { OwnedGeneral } from '../types';
import { autoFormation } from './autoFormation';
import { simulateBattle } from './battle';
import { FIELDS, fieldGrade, FIELD_MAP, onField, TROOP_CUT, type FieldId } from './battlefield';
import { conquestFloor, imprintBonus } from './conquest';
import { draftHints, findHints, forecast } from './forecast';
import { enemyUnitsToProfiles, playerProfiles } from './profiles';

const roster: Record<string, OwnedGeneral> = Object.fromEntries(RECRUITABLE.map((g) => [g.id, { level: 110, exp: 0, stars: 5, promote: 0 }]));
const formation = autoFormation(roster);
const mine = playerProfiles(formation, roster);
const foes = enemyUnitsToProfiles(conquestFloor(108).enemies);
const seeds = Array.from({ length: 30 }, (_, i) => i + 1);
const fight = (id: FieldId, extra?: Parameters<typeof simulateBattle>[4]) =>
  seeds.map((s) => simulateBattle(mine.map((p) => onField(p, id)), foes.map((p) => onField(p, id)), s, undefined, extra));

describe('전장 규칙', () => {
  it('규칙이 없으면 부대를 그대로 두고, 있어도 원래 부대는 바꾸지 않는다', () => {
    const before = structuredClone(mine);
    expect(onField(mine[0])).toBe(mine[0]);
    for (const f of FIELDS) mine.forEach((p) => onField(p, f.id));
    expect(mine).toEqual(before);
  });

  it('병과 규칙은 그 병과 주장 부대만 약하게 한다', () => {
    for (const id of ['mud', 'gale', 'ravine'] as const) for (const p of [...mine, ...foes]) {
      const hit = p.troop === FIELD_MAP[id].weak;
      expect(onField(p, id).synergy.powerMult).toBeCloseTo(p.synergy.powerMult * (hit ? TROOP_CUT : 1));
      expect(fieldGrade(p, id)).toBe(hit ? 'down' : null);
    }
  });

  it('안개에서는 전법 군령을 내려도 연쇄가 없다', () => {
    const rally = { orders: [{ kind: 'rally' as const, at: 0, target: 0 }] };
    for (const r of [...fight('fog'), ...fight('fog', rally)]) expect(r.stats.chains).toBe(0);
    expect(fight('mud').some((r) => r.stats.chains > 0)).toBe(true);
  });

  it('이간계는 인연을 없애고 결의는 두 배, 군기는 세력 결속만 세 배로 한다', () => {
    const p = mine.find((x) => x.synergy.list.some((s) => s.kind === 'bond') && x.synergy.list.some((s) => s.kind === 'faction'))!;
    const sum = (x: typeof p, kind: string) => x.synergy.list.filter((s) => s.kind === kind).reduce((n, s) => n + s.power, 0);
    expect(sum(onField(p, 'discord'), 'bond')).toBe(0);
    expect(sum(onField(p, 'discord'), 'faction')).toBeCloseTo(sum(p, 'faction'));
    expect(sum(onField(p, 'oath'), 'bond')).toBeCloseTo(sum(p, 'bond') * 2);
    expect(sum(onField(p, 'banner'), 'faction')).toBeCloseTo(sum(p, 'faction') * 3);
    expect(sum(onField(p, 'banner'), 'bond')).toBeCloseTo(sum(p, 'bond'));
  });

  it('힌트가 전장에 맞춰 바뀐다: 이간계에는 인연이 없고, 병과가 눌리면 다른 주장을 권한다', () => {
    const base = { formation, roster, gear: {}, enemy: foes };
    expect(draftHints({ ...base, field: 'discord' }).some((h) => h.kind === 'bond')).toBe(false);
    const weak = FIELDS.find((f) => f.weak === mine[0].troop)!;
    const h = draftHints({ ...base, field: weak.id }).find((x) => x.kind === 'field' && x.unit === 0);
    if (formation[0] && mine[0].members.some((m) => m && m.def.troop !== weak.weak)) expect(h?.pool.length).toBeGreaterThan(0);
    for (const x of findHints({ ...base, field: weak.id })) {
      expect(x.forecast).toEqual(forecast({ ...base, formation: x.formation, field: weak.id }, 100));
    }
  });

  it('실제 출진이 예상 승률과 같은 부대·적·전장으로 싸운다', () => {
    useGame.setState({ ...freshSave(), roster, formation, cleared: { '4-3': 1 }, conquestBest: 107, battle: null });
    expect(useGame.getState().startConquest()).toBe(true);
    const { battle } = useGame.getState();
    const f = conquestFloor(108);
    expect(battle!.live!.mine).toEqual(playerProfiles(formation, roster, {}, imprintBonus(107)).map((p) => onField(p, f.field)));
    expect(battle!.live!.foes).toEqual(foes.map((p) => onField(p, f.field)));
    expect(battle!.subtitle).toContain(FIELD_MAP[f.field!].name);
  });
});
