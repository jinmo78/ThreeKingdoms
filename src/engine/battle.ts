// ============================================================
// 자동 전투 — 행동 게이지 방식
// ------------------------------------------------------------
// · 모든 부대의 게이지가 속도만큼 차오르고, 100에 닿은 부대가 행동
// · 행동: 주장 전법 발동(skillRate) 또는 일반 공격
// · 전법 발동 시 chainRate 확률로 부장1 전법 "연쇄 발동!",
//   이후 확률이 ×0.6씩 줄며 부장2 → 참모 전법으로 최대 3단 연쇄
// · 병과 상성 ×1.25 / ×0.8, 시너지 전투력 배율 적용
// · 결과는 시작 시점에 전부 계산되고 UI는 이벤트를 순서대로 재생
// ============================================================
import { troopMatchup } from '../data/meta';
import type { GeneralDef } from '../types';
import { CHAIN_SLOTS, SLOTS } from '../types';
import { mulberry32 } from './rng';
import type { UnitProfile } from './unit';

export type Side = 0 | 1;
export interface Ref {
  side: Side;
  idx: number;
}

export interface Hit extends Ref {
  amount: number;
  kind: 'dmg' | 'heal';
  matchup?: 'adv' | 'dis' | 'even';
}

/** order·omen·break는 군령 전투에만 나온다 (군령 하달 · 적장 전법 예고 · 예고 저지) */
export type EventKind = 'start' | 'attack' | 'skill' | 'chain' | 'rout' | 'end' | 'order' | 'omen' | 'break';

// ── 전투 중 군령 (토벌전 시험판) ──────────────────────────────
// 군령을 내리면 같은 시드로 처음부터 다시 계산한다. 군령 이전 기록은 똑같이 나오므로 화면은 보던 곳에서 이어진다.
export type OrderKind = 'focus' | 'guard' | 'rally';
export interface BattleOrder {
  kind: OrderKind;
  /** 이 번호의 기록까지 본 뒤 내린 군령. 그 행동이 끝난 다음부터 적용 */
  at: number;
  /** focus: 적 부대 번호 · rally: 아군 부대 번호 */
  target?: number;
}
/** 군령은 1개로 시작해 양쪽 부대가 이만큼 행동할 때마다 1개씩 차오르고, 2개까지 모아 둔다 */
export const ORDER_START = 1;
export const ORDER_EVERY = 12;
export const ORDER_HOLD = 2;
/** 집중: 아군이 이 횟수만큼 행동하는 동안 한 적만 노린다 */
export const FOCUS_ACTIONS = 4;
export const FOCUS_MULT = 1.25;
/** 방어: 예고된 큰 전법의 피해를 크게 줄인다. 예고 중에만 내릴 수 있다 */
export const GUARD_MULT = 0.3;
/** 전법: 고른 부대가 바로 주장 전법을 쓰고 연쇄 확률이 오른다. 대신 지친 만큼 다음 차례가 늦다 */
export const RALLY_TIRED = -100;
export const RALLY_CHAIN = 0.2;
/** 적장은 두 번째 행동에, 그 뒤로는 세 번마다 큰 전법을 예고하고 다음 행동에 쓴다 */
export const OMEN_FIRST = 2;
export const OMEN_EVERY = 3;
/** 예고 중에 적장 최대 병력의 이만큼을 깎으면 전법이 끊긴다 */
export const OMEN_BREAK = 0.25;
export const OMEN_POWER = 4.0;

/** 기록 직후의 군령 전투 상태 (화면 표시용) */
export interface LiveState {
  omen?: { idx: number; got: number; need: number };
  focus?: { idx: number; left: number };
  guard: boolean;
  /** 지금 쓸 수 있는 군령 수 */
  points: number;
}

export interface BattleEvent {
  id: number;
  kind: EventKind;
  actor?: Ref;
  caster?: string;
  skill?: string;
  /** 1~3 = 연쇄 단계 */
  chainStep?: number;
  hits: Hit[];
  text: string;
  /** 이벤트 직후 병력 [side][idx] */
  hp: number[][];
  /** 군령 전투에서만 */
  live?: LiveState;
  order?: OrderKind;
}

export interface BattleResult {
  win: boolean;
  reason: 'rout' | 'timeout';
  units: UnitProfile[][];
  events: BattleEvent[];
  stats: { skills: number; chains: number; maxChain: number };
}

interface Fighter extends Ref {
  p: UnitProfile;
  hp: number;
  gauge: number;
  routed: boolean;
}

const MAX_ACTIONS = 160;
const DMG_K = 3.2;
const HEAL_K = 2.2;
const CHAIN_MULT = [1, 0.75, 0.85, 1.0];
const CHAIN_INDEX = CHAIN_SLOTS.map((s) => SLOTS.indexOf(s));
const MATCHUP_MULT = { adv: 1.25, dis: 0.8, even: 1 } as const;

/** 예고되는 큰 전법의 이름 */
export const omenName = (g: GeneralDef) => (g.skill.effect === 'heal' ? '총공세' : g.skill.name);

/** startHp: 부대별 시작 병력 비율 [아군[], 적군[]] — 부상 부대·공격받은 수비대. 없으면 전원 100% */
export function simulateBattle(
  player: UnitProfile[], enemy: UnitProfile[], seed: number, startHp?: [number[], number[]],
  /** gauge: 시작 행동 게이지 보너스 [아군, 적군] · note: 전투 개시 기록에 덧붙일 문구 (전술·지원군) */
  /** orders: 있으면 군령 전투 — 적장이 큰 전법을 예고하고, 플레이어 군령을 적용한다 */
  extra?: { gauge?: [number, number]; note?: string; orders?: BattleOrder[] },
): BattleResult {
  const rng = mulberry32(seed);
  const rand = (a: number, b: number) => a + (b - a) * rng();

  const fighters: Fighter[][] = [player, enemy].map((list, side) =>
    list.map((p, idx) => ({
      side: side as Side, idx, p, hp: Math.round(p.hp * (startHp?.[side]?.[idx] ?? 1)),
      gauge: rng() * 30 + (extra?.gauge?.[side] ?? 0) + (p.gaugeBonus ?? 0), routed: false,
    })),
  );
  const events: BattleEvent[] = [];
  const stats = { skills: 0, chains: 0, maxChain: 0 };

  const snapshot = () => fighters.map((s) => s.map((f) => Math.max(0, Math.round(f.hp))));
  const orders = extra?.orders;
  let nextOrder = 0;
  let focus: LiveState['focus'];
  let guard = false;
  let omen: LiveState['omen'];
  let bossActs = 0;
  let points = ORDER_START;

  const push = (e: Omit<BattleEvent, 'id' | 'hp'>) => events.push({
    ...e, id: events.length, hp: snapshot(),
    ...(orders && { live: { guard, points, focus: focus && { ...focus }, omen: omen && { ...omen } } }),
  });
  const alive = (side: Side) => fighters[side].filter((f) => f.hp > 0);
  const ref = (f: Fighter): Ref => ({ side: f.side, idx: f.idx });

  /** 상성이 유리한 적을 조금 더 노림 */
  function pickTarget(f: Fighter): Fighter {
    const foes = alive((1 - f.side) as Side);
    const marked = f.side === 0 && focus ? foes.find((t) => t.idx === focus!.idx) : undefined;
    if (marked) return marked;
    const weights = foes.map((t) => (troopMatchup(f.p.troop, t.p.troop) === 'adv' ? 2 : 1));
    let r = rng() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < foes.length; i++) {
      r -= weights[i];
      if (r <= 0) return foes[i];
    }
    return foes[foes.length - 1];
  }

  function damage(f: Fighter, t: Fighter, raw: number, magical: boolean, big = false): Hit {
    const mitig = magical ? 100 / (100 + t.p.intel * 0.45) : 100 / (100 + t.p.def * 0.5);
    const matchup = troopMatchup(f.p.troop, t.p.troop);
    const order = t.side === 0 ? (guard && big ? GUARD_MULT : 1) : focus?.idx === t.idx ? FOCUS_MULT : 1;
    const amount = Math.max(1, Math.round(raw * mitig * MATCHUP_MULT[matchup] * rand(0.9, 1.1) * order));
    t.hp -= amount;
    if (omen && t.side === 1 && t.idx === omen.idx) omen.got += amount;
    return { ...ref(t), amount, kind: 'dmg', matchup };
  }

  function reportRouts(hits: Hit[]) {
    for (const h of hits) {
      const t = fighters[h.side][h.idx];
      if (h.kind === 'dmg' && t.hp <= 0 && !t.routed) {
        t.routed = true;
        if (t.side === 1 && omen?.idx === t.idx) omen = undefined;
        if (t.side === 1 && focus?.idx === t.idx) focus = undefined;
        push({ kind: 'rout', actor: ref(t), hits: [], text: `${t.p.name} 궤멸!` });
      }
    }
    if (omen && omen.got >= omen.need) {
      const boss = fighters[1][omen.idx];
      omen = undefined;
      boss.gauge = 0;
      push({ kind: 'break', actor: ref(boss), hits: [], text: `${boss.p.name}의 전법을 끊었다!` });
    }
  }

  function castSkill(f: Fighter, g: GeneralDef, step: number) {
    const s = g.skill;
    const p = f.p;
    const base = s.scaling === 'war' ? p.atk : s.scaling === 'int' ? p.intel * 1.25 : p.def * 1.1;
    const caster = p.members.find((m) => m?.def.id === g.id);
    const formSkill = (p.skillPowerMul ?? 1) * (step > 0 ? (p.chainSkillMul ?? 1) : 1);
    const mult = s.power * p.synergy.powerMult * CHAIN_MULT[step] * (1 + (caster?.skillPower ?? 0)) * formSkill;
    const magical = s.scaling === 'int';
    const hits: Hit[] = [];

    if (s.effect === 'heal') {
      const allies = alive(f.side).sort((a, b) => a.hp / a.p.hp - b.hp / b.p.hp);
      const t = allies[0];
      const amount = Math.round(Math.min(t.p.hp - t.hp, base * HEAL_K * mult * rand(0.95, 1.05)));
      t.hp += amount;
      hits.push({ ...ref(t), amount, kind: 'heal' });
    } else if (s.effect === 'sweep') {
      for (const t of alive((1 - f.side) as Side)) hits.push(damage(f, t, base * DMG_K * mult, magical));
    } else {
      const t = pickTarget(f);
      hits.push(damage(f, t, base * DMG_K * mult, magical));
      if (s.effect === 'disrupt') t.gauge = Math.max(0, t.gauge - 60);
    }

    const prefix = step === 0 ? '' : step === 1 ? '⚡연쇄 발동! ' : `${'⚡'.repeat(step)}연쇄 ${step}단! `;
    const summary = hits
      .map((h) => `${fighters[h.side][h.idx].p.name} ${h.kind === 'heal' ? '+' : '-'}${h.amount}`)
      .join(', ');
    push({
      kind: step === 0 ? 'skill' : 'chain',
      actor: ref(f),
      caster: g.name,
      skill: s.name,
      chainStep: step || undefined,
      hits,
      text: `${prefix}${g.name}의 전법 【${s.name}】 → ${summary}`,
    });
    reportRouts(hits);
  }

  /** 적장의 예고된 큰 전법. 치유 전법을 가진 적장은 총공세로 친다 */
  function unleash(f: Fighter) {
    omen = undefined;
    const g = f.p.members[0]!.def;
    const s = g.skill;
    const base = s.scaling === 'war' ? f.p.atk : s.scaling === 'int' ? f.p.intel * 1.25 : f.p.def * 1.1;
    const hits = alive(0).map((t) => damage(f, t, base * DMG_K * OMEN_POWER * f.p.synergy.powerMult, s.scaling === 'int', true));
    const name = omenName(g);
    stats.skills++;
    push({
      kind: 'skill', actor: ref(f), caster: g.name, skill: name, hits,
      text: `${g.name}의 큰 전법 【${name}】 → ${hits.map((h) => `${fighters[0][h.idx].p.name} -${h.amount}`).join(', ')}`,
    });
    reportRouts(hits);
  }

  /** 군령 전투에서 적장의 차례: 예고하거나, 예고한 전법을 쓴다. 처리했으면 true */
  function bossTurn(f: Fighter): boolean {
    if (omen) {
      unleash(f);
      return true;
    }
    bossActs++;
    if (bossActs < OMEN_FIRST || (bossActs - OMEN_FIRST) % OMEN_EVERY !== 0) return false;
    const g = f.p.members[0]!.def;
    omen = { idx: f.idx, got: 0, need: Math.round(f.p.hp * OMEN_BREAK) };
    push({ kind: 'omen', actor: ref(f), caster: g.name, skill: omenName(g), hits: [], text: `${g.name}, 큰 전법 【${omenName(g)}】 준비!` });
    return true;
  }

  function applyOrder(o: BattleOrder) {
    if (points < 1 || (o.kind === 'guard' && (!omen || guard))) return;
    points--;
    const side = alive(o.kind === 'focus' ? 1 : 0);
    const t = side.find((x) => x.idx === o.target) ?? side[0];
    if (o.kind === 'focus') focus = { idx: t.idx, left: FOCUS_ACTIONS };
    if (o.kind === 'guard') guard = true;
    push({
      kind: 'order', order: o.kind, hits: [], actor: o.kind === 'guard' ? undefined : ref(t),
      text: o.kind === 'focus' ? `군령: ${t.p.name}에 집중 공격!` : o.kind === 'guard' ? '군령: 전군 방어!' : `군령: ${t.p.name}, 전법 발동!`,
    });
    if (o.kind !== 'rally') return;
    // 예고 중이면 적장을 노려 전법을 끊을 기회를 준다
    const kept = focus;
    if (!focus && omen) focus = { idx: omen.idx, left: 1 };
    act(t, RALLY_CHAIN);
    t.gauge = RALLY_TIRED;
    if (!kept) focus = undefined;
  }

  function act(f: Fighter, rally?: number) {
    const p = f.p;
    if (rally !== undefined || rng() < p.skillRate) {
      stats.skills++;
      castSkill(f, p.members[0]!.def, 0);
      // 연쇄: 부장1 → 부장2 → 참모 (빈 칸은 건너뜀)
      let rate = Math.min(0.85, (p.synergy.chainRate ?? 0) + (p.chainBonus ?? 0) + (rally ?? 0));
      let step = 0;
      for (const ci of CHAIN_INDEX) {
        const m = p.members[ci];
        if (!m) continue;
        if (alive((1 - f.side) as Side).length === 0) break;
        if (rng() >= rate) break;
        step++;
        stats.chains++;
        castSkill(f, m.def, step);
        rate *= 0.6;
      }
      stats.maxChain = Math.max(stats.maxChain, step);
    } else {
      const t = pickTarget(f);
      const hit = damage(f, t, p.atk * DMG_K * p.synergy.powerMult * (p.attackMul ?? 1), false);
      const tag = hit.matchup === 'adv' ? ' (상성 우위)' : hit.matchup === 'dis' ? ' (상성 열세)' : '';
      push({ kind: 'attack', actor: ref(f), hits: [hit], text: `${p.name}의 공격 → ${t.p.name} -${hit.amount}${tag}` });
      reportRouts([hit]);
    }
  }

  const lineup = (side: Side) => fighters[side]
    .map((f) => {
      const form = f.p.formationName ?? '기본진';
      const hook = f.p.formationCondActive && f.p.formationCondLabel
        ? ` · ${f.p.formationCondLabel} 발동`
        : '';
      return `${f.p.name.replace(/ 부대$/, '')} [${form}${hook}]`;
    })
    .join(', ');
  push({
    kind: 'start',
    hits: [],
    text: `전투 개시! 아군 ${player.length}개 부대 vs 적군 ${enemy.length}개 부대`
      + `${extra?.note ? ` — ${extra.note}` : ''}`
      + ` · ${lineup(0)} 출전!`,
  });

  let actions = 0;
  while (actions < MAX_ACTIONS && alive(0).length > 0 && alive(1).length > 0) {
    // 군령은 진행 중이던 행동이 끝난 뒤에 듣는다
    if (orders && nextOrder < orders.length && orders[nextOrder].at < events.length) {
      applyOrder(orders[nextOrder++]);
      continue;
    }
    const all = [...alive(0), ...alive(1)];
    let next = all[0];
    let best = Infinity;
    for (const f of all) {
      const need = (100 - f.gauge) / f.p.speed;
      if (need < best) {
        best = need;
        next = f;
      }
    }
    for (const f of all) f.gauge += Math.max(0, best) * f.p.speed;
    next.gauge = Math.max(0, next.gauge - 100);
    if (!(orders && next.side === 1 && next.idx === 0 && bossTurn(next))) act(next);
    if (!omen) guard = false;
    if (next.side === 0 && focus && --focus.left <= 0) focus = undefined;
    actions++;
    if (actions % ORDER_EVERY === 0) points = Math.min(ORDER_HOLD, points + 1);
  }

  let win: boolean;
  let reason: BattleResult['reason'] = 'rout';
  if (alive(1).length === 0) win = true;
  else if (alive(0).length === 0) win = false;
  else {
    // 시간 초과: 남은 병력 비율로 판정
    reason = 'timeout';
    const ratio = (side: Side) =>
      fighters[side].reduce((s, f) => s + Math.max(0, f.hp), 0) / fighters[side].reduce((s, f) => s + f.p.hp, 0);
    win = ratio(0) > ratio(1);
  }
  push({
    kind: 'end',
    hits: [],
    text: win
      ? reason === 'rout' ? '승리! 적군을 모두 격파했다.' : '시간 초과 — 남은 병력 우세로 승리!'
      : reason === 'rout' ? '패배… 아군이 모두 궤멸했다.' : '시간 초과 — 남은 병력 열세로 퇴각…',
  });

  return { win, reason, units: [player, enemy], events, stats };
}
