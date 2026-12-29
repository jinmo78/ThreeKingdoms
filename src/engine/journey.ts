// ============================================================
// 천하 유람 — 장수 셋으로 시작해 갈림길마다 고르며 부대를 키우는 한 판짜리 모험 (시험판)
// ------------------------------------------------------------
// · 9걸음. 5번째는 강적만, 마지막은 처음부터 정해진 적장
// · 병력은 전투가 끝나도 이어진다. 지면 그 판은 끝
// · 모든 결과는 판의 시드와 걸음으로 정해진다 (새로고침해도 다시 뽑히지 않는다)
// · 순수 함수: 저장소·화면과 무관. 본게임의 금화·장수와 섞이지 않는다
// ============================================================
import { BOSSES, EVENT_MAP, EVENTS, RELIC_MAP, RELICS, START_PACKS, type EventEffect, type RewardTag } from '../data/journey';
import { GENERAL_MAP, RECRUITABLE } from '../data/generals';
import type { Faction, GeneralDef, Troop } from '../types';
import { STRATEGIST_INDEX } from '../types';
import { simulateBattle, type BattleResult } from './battle';
import { mulberry32 } from './rng';
import { BASE_CHAIN } from './synergy';
import { buildProfile, makeMember, type UnitProfile } from './unit';

export const STEPS = 9;
export const ELITE_STEP = 4;
export const BOSS_STEP = STEPS - 1;
export const PARTY_MAX = 6;
/** 유람에서는 시너지가 이만큼 세게 듣는다 (내 부대만) */
export const SYNERGY_BOOST = 2;
// 난이도는 9걸음 판을 끝까지 돌리는 시뮬레이션으로 맞췄다: 아무거나 고르면 약 4%, 잘 고르면 약 66% 완주
const START_LEVEL = 13;
const WIN_HEAL = 0.3;

export interface Foe { members: (string | null)[]; level: number }
export interface Road {
  kind: 'battle' | 'elite' | 'boss' | 'rest' | 'event';
  reward?: RewardTag;
  foe?: Foe;
  event?: string;
}
export type Phase = 'start' | 'road' | 'draft' | 'relic' | 'event' | 'over';

export interface Run {
  v: 1;
  seed: number;
  tier: number;
  step: number;
  phase: Phase;
  /** 0번이 주장 */
  party: string[];
  level: number;
  /** 남은 병력 비율 */
  hp: number;
  relics: string[];
  rerolls: number;
  /** 다음 전투 적의 시작 병력 비율 */
  nextFoe: number;
  boss: string;
  packs: string[];
  roads: Road[];
  options: string[];
  /** 지금 장수를 뽑는 기준 (다시 뽑기용) */
  tag: string;
  event: string;
  /** 직전에 일어난 일 */
  note: string;
  wins: number;
  won: boolean;
  /** 같은 걸음에서 여러 번 뽑을 때 겹치지 않게 */
  rolls: number;
}

const hash = (...n: number[]) => n.reduce((h, x) => Math.imul(h ^ x, 16777619) >>> 0, 2166136261);
const dice = (run: Run, salt: number) => mulberry32(hash(run.seed, run.step + 1, salt));
function shuffle<T>(list: T[], rng: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));

// ── 부대 ────────────────────────────────────────────────────

/** 보물 효과를 부대에 얹는다. hp는 전투 시작 병력 비율 */
export function applyRelics(p: UnitProfile, relics: string[], hp: number): UnitProfile {
  const defs = p.members.flatMap((m) => (m ? [m.def] : []));
  const has = (id: string) => relics.includes(id);
  const count = (f: (g: GeneralDef) => boolean) => defs.filter(f).length;
  let { atk, intel, def, hp: maxHp, speed, skillRate, attackMul, skillPowerMul, gaugeBonus, chainBonus } = p;
  let mult = 1 + (p.synergy.powerMult - 1) * SYNERGY_BOOST;
  chainBonus += (p.synergy.chainRate - BASE_CHAIN) * (SYNERGY_BOOST - 1);

  if (has('twin')) { const m = 1 + 0.12 * p.synergy.list.filter((s) => s.kind === 'bond').length; atk *= m; intel *= m; }
  if (has('redhare')) speed *= 1 + 0.06 * count((g) => g.troop === 'cavalry');
  if (has('fan')) skillRate = Math.min(0.9, skillRate + 0.07 * count((g) => g.stats.int >= 85));
  if (has('chain')) chainBonus += 0.3;
  if (has('militia')) mult *= 1 + 0.09 * count((g) => g.rarity === 'R');
  if (has('halberd')) attackMul *= 1.6;
  if (has('bitter') && hp <= 0.7) { atk *= 1.5; intel *= 1.5; }
  if (has('formation')) { const m = 1 + 0.06 * count((g) => g.troop === p.troop); maxHp *= m; def *= m; }
  if (has('seal') && new Set(defs.map((g) => g.faction)).size === 4) mult *= 1.45;
  if (has('star')) { gaugeBonus += 100; atk *= 1.1; }
  if (has('rattan')) { maxHp *= 1.4; speed *= 0.92; }
  if (has('poison')) skillPowerMul *= 1.6;
  if (has('manual') && (p.members[STRATEGIST_INDEX]?.def.stats.int ?? 0) >= 90) skillPowerMul *= 1.45;
  if (has('lone')) mult *= 1 + 0.22 * (PARTY_MAX - defs.length);

  const synergy = { ...p.synergy, powerMult: mult };
  const power = Math.round((atk * (0.6 + 0.4 * attackMul) + intel * 0.8 + def * 0.8) * mult * 2 * (0.7 + 0.3 * skillPowerMul) * (speed / p.speed) + maxHp * 0.2);
  return { ...p, atk, intel, def, hp: Math.round(maxHp), speed, skillRate, attackMul, skillPowerMul, gaugeBonus, chainBonus, synergy, power };
}

const profileOf = (slots: (string | null)[], level: number) => buildProfile(slots.map((id) => (id && GENERAL_MAP[id] ? makeMember(GENERAL_MAP[id], level, 0) : null)));

/** 화면·자리 배치에서 쓰는 종합 점수 */
const worth = (p: UnitProfile) => p.power * (1 + Math.min(0.85, p.synergy.chainRate + p.chainBonus) * 0.5) * (1 + p.skillRate * 0.3);

/** 주장은 그대로 두고 나머지 자리를 가장 센 순서로 맞춘다 */
export function partyProfile(run: Pick<Run, 'party' | 'level' | 'relics' | 'hp'>): UnitProfile {
  const [commander, ...rest] = run.party;
  const spots = [...rest, ...Array<null>(Math.max(0, PARTY_MAX - 1 - rest.length)).fill(null)];
  let best: UnitProfile | null = null;
  let bestWorth = -1;
  const seen = new Set<string>();
  const place = (left: (string | null)[], done: (string | null)[]) => {
    if (left.length === 0) {
      // 부장끼리, 보좌끼리는 순서가 결과에 거의 영향이 없어 한 번만 본다
      const key = [[done[0], done[1]].sort().join(), done[2], [done[3], done[4]].sort().join()].join('|');
      if (seen.has(key)) return;
      seen.add(key);
      const raw = profileOf([commander, ...done], run.level);
      if (!raw) return;
      const p = applyRelics(raw, run.relics, run.hp);
      const w = worth(p);
      if (w > bestWorth) { best = p; bestWorth = w; }
      return;
    }
    left.forEach((x, i) => {
      if (left.indexOf(x) === i) place([...left.slice(0, i), ...left.slice(i + 1)], [...done, x]);
    });
  };
  place(spots, []);
  return best!;
}

export function foeProfile(foe: Foe): UnitProfile {
  return profileOf(foe.members, foe.level)!;
}

/** 가장 약한 자리: 빼도 전력이 가장 덜 줄어드는 장수 (주장 제외) */
export function weakest(run: Run): string {
  return run.party.slice(1)
    .map((id) => ({ id, w: worth(partyProfile({ ...run, party: run.party.filter((x) => x !== id) })) }))
    .sort((a, b) => b.w - a.w)[0]?.id ?? run.party[0];
}

/** 장수를 넣었을 때의 변화 — 새로 생기거나 커지는 시너지와 전투력 */
export function previewJoin(run: Run, id: string, out?: string) {
  const party = joined(run.party, id, out);
  const now = partyProfile(run);
  const next = partyProfile({ ...run, party });
  const had = new Map(now.synergy.list.map((s) => [s.key, s.power + s.chain]));
  const gained = next.synergy.list.filter((s) => s.kind !== 'sage' && s.power + s.chain > (had.get(s.key) ?? 0) + 1e-9);
  const lost = now.synergy.list.filter((s) => s.kind !== 'sage' && !next.synergy.list.some((n) => n.key === s.key));
  return { gain: next.power / now.power - 1, gained: gained.map((s) => s.label), lost: lost.map((s) => s.label) };
}
function joined(party: string[], id: string, out?: string): string[] {
  if (out) return party.map((x) => (x === out ? id : x));
  return party.length < PARTY_MAX ? [...party, id] : party;
}

// ── 길 · 뽑기 ───────────────────────────────────────────────

function pickGenerals(run: Run, filter: (g: GeneralDef) => boolean, great: boolean, rng: () => number, n = 3): string[] {
  // 뒤로 갈수록 좋은 장수가 자주 나온다
  const w = great ? { R: 0, SR: 1, SSR: 0.6 } : { R: 1, SR: 0.35 + run.step * 0.12, SSR: 0.04 + run.step * 0.045 };
  const base = RECRUITABLE.filter((g) => !run.party.includes(g.id) && w[g.rarity] > 0);
  const pool = base.filter(filter);
  const out: string[] = [];
  while (out.length < n) {
    let left = pool.filter((g) => !out.includes(g.id));
    if (left.length === 0) left = base.filter((g) => !out.includes(g.id));
    let r = rng() * left.reduce((s, g) => s + w[g.rarity], 0);
    out.push((left.find((g) => (r -= w[g.rarity]) <= 0) ?? left[left.length - 1]).id);
  }
  return out;
}

const partyBonds = (run: Run) => new Set(run.party.flatMap((id) => GENERAL_MAP[id].bonds));

export function matches(run: Run, tag: string): (g: GeneralDef) => boolean {
  if (tag.startsWith('f:')) return (g) => g.faction === (tag.slice(2) as Faction);
  if (tag.startsWith('t:')) return (g) => g.troop === (tag.slice(2) as Troop);
  if (tag === 'bond') { const mine = partyBonds(run); return (g) => g.bonds.some((b) => mine.has(b)); }
  if (tag === 'wise') return (g) => g.stats.int >= 85;
  return () => true;
}

function toDraft(run: Run, tag: string, great = false): Run {
  const rng = dice(run, 100 + run.rolls);
  return { ...run, phase: 'draft', tag: great ? `great|${tag}` : tag, options: pickGenerals(run, matches(run, tag), great, rng), rolls: run.rolls + 1 };
}
function toRelics(run: Run): Run {
  const rng = dice(run, 300 + run.rolls);
  const left = shuffle(RELICS.filter((r) => !run.relics.includes(r.id)), rng).slice(0, 3).map((r) => r.id);
  return left.length ? { ...run, phase: 'relic', options: left, rolls: run.rolls + 1 } : advance({ ...run, level: run.level + 1 });
}

const FOE_SIZE = [3, 3, 4, 4, 5, 5, 6, 6];
/** 적 레벨. 판이 갈수록 오르고, 천명 단계마다 더 오른다 */
const foeLevel = (step: number, tier: number) => 4 + step * 3 + tier * 2;
const BOSS_BONUS = 5;

/** 한 세력에서 뽑아 인연이 많이 겹치는 순서로 채운 적 부대 */
function makeFoe(run: Run, rng: () => number, elite: boolean): Foe {
  const faction = shuffle<Faction>(['wei', 'shu', 'wu', 'qun'], rng)[0];
  const great = run.step >= 5 || (elite && run.step >= 3);
  const pool = shuffle(RECRUITABLE.filter((g) => g.faction === faction && (great ? g.rarity !== 'R' : elite || g.rarity !== 'SSR')), rng);
  const lead = pool.find((g) => Math.max(g.stats.war, g.stats.int) >= 80) ?? pool[0];
  const rest = pool.filter((g) => g !== lead).sort((a, b) => b.bonds.filter((x) => lead.bonds.includes(x)).length - a.bonds.filter((x) => lead.bonds.includes(x)).length);
  const team = rest.slice(0, FOE_SIZE[run.step] - 1);
  const sage = [...team].sort((a, b) => b.stats.int - a.stats.int)[0];
  const others = team.filter((g) => g !== sage);
  const at = (i: number) => others[i]?.id ?? null;
  return { members: [lead.id, at(0), at(1), sage?.id ?? null, at(2), at(3)], level: foeLevel(run.step, run.tier) };
}

function makeRoads(run: Run): Road[] {
  const rng = dice(run, 1);
  if (run.step === BOSS_STEP) {
    const boss = BOSSES.find((b) => b.id === run.boss)!;
    return [{ kind: 'boss', foe: { members: boss.members, level: foeLevel(run.step, run.tier) + BOSS_BONUS } }];
  }
  // 보상: 지금 부대와 이어지는 것 하나는 꼭 보여 준다
  const mine = run.party.map((id) => GENERAL_MAP[id]);
  const own: RewardTag[] = ['bond', ...new Set(mine.flatMap((g): RewardTag[] => [`f:${g.faction}`, `t:${g.troop}`]))];
  const all: RewardTag[] = ['f:wei', 'f:shu', 'f:wu', 'f:qun', 't:cavalry', 't:infantry', 't:archer', 'train'];
  const first = shuffle(own, rng)[0];
  const others = shuffle(all.filter((t) => t !== first), rng);
  if (run.step === ELITE_STEP) {
    return [
      { kind: 'elite', reward: 'relic', foe: makeFoe(run, rng, true) },
      { kind: 'elite', reward: first, foe: makeFoe(run, rng, true) },
      { kind: 'elite', reward: others[0], foe: makeFoe(run, rng, true) },
    ];
  }
  const roads: Road[] = [{ kind: 'battle', reward: first, foe: makeFoe(run, rng, false) }];
  if (run.step === 0) return [...roads, { kind: 'battle', reward: others[0], foe: makeFoe(run, rng, false) }, { kind: 'battle', reward: others[1], foe: makeFoe(run, rng, false) }];
  roads.push(rng() < 0.55
    ? { kind: 'elite', reward: rng() < 0.6 ? 'relic' : others[0], foe: makeFoe(run, rng, true) }
    : { kind: 'battle', reward: others[0], foe: makeFoe(run, rng, false) });
  roads.push(run.step === BOSS_STEP - 1 || rng() < 0.3 ? { kind: 'rest' } : { kind: 'event', event: shuffle(EVENTS, rng)[0].id });
  return roads;
}

function advance(run: Run): Run {
  const next = { ...run, step: run.step + 1, phase: 'road' as const, options: [], event: '', tag: '', rolls: 0 };
  return { ...next, roads: makeRoads(next) };
}

// ── 진행 ────────────────────────────────────────────────────

export function newRun(seed: number, tier = 0): Run {
  const rng = mulberry32(hash(seed, 77));
  return {
    v: 1, seed, tier, step: 0, phase: 'start', party: [], level: START_LEVEL, hp: 1, relics: [], rerolls: 2, nextFoe: 1,
    boss: BOSSES[Math.floor(rng() * BOSSES.length)].id, packs: shuffle(START_PACKS, rng).slice(0, 3).map((p) => p.id),
    roads: [], options: [], tag: '', event: '', note: '', wins: 0, won: false, rolls: 0,
  };
}

export function choosePack(run: Run, id: string): Run {
  const pack = START_PACKS.find((p) => p.id === id);
  if (run.phase !== 'start' || !pack || !run.packs.includes(id)) return run;
  const next: Run = { ...run, phase: 'road', party: [...pack.members], relics: [pack.relic], note: '초상을 누르면 주장 교체' };
  return { ...next, roads: makeRoads(next) };
}

export function setCommander(run: Run, id: string): Run {
  if (!run.party.includes(id) || run.phase === 'over') return run;
  return { ...run, party: [id, ...run.party.filter((x) => x !== id)] };
}

/** 길을 고른다. 싸움이면 전투 결과도 함께 돌려준다 (결과는 이미 판에 반영돼 있다) */
export function takeRoad(run: Run, index: number): { run: Run; battle?: BattleResult; road?: Road } {
  const road = run.roads[index];
  if (run.phase !== 'road' || !road) return { run };
  const base = { ...run, note: '' };
  if (road.kind === 'rest') return { run: advance({ ...base, hp: clamp(run.hp + 0.4), level: run.level + 1, note: '병력 +40% · 전원 Lv +1' }), road };
  if (road.kind === 'event') return { run: { ...base, phase: 'event', event: road.event! }, road };

  const start = clamp(run.hp - (run.relics.includes('poison') ? 0.08 : 0), 0.05);
  const mine = partyProfile({ ...run, hp: start });
  const battle = simulateBattle([mine], [foeProfile(road.foe!)], hash(run.seed, run.step + 1, 9), [[start], [run.nextFoe]]);
  const left = battle.events[battle.events.length - 1].hp[0][0] / mine.hp;
  if (!battle.win) return { run: { ...base, hp: 0, phase: 'over', won: false }, battle, road };
  const healed = clamp(Math.max(left, 0.02) + WIN_HEAL + (run.relics.includes('medicine') ? 0.15 : 0));
  const after: Run = { ...base, hp: healed, level: run.level + 2, wins: run.wins + 1, nextFoe: 1 };
  if (road.kind === 'boss') return { run: { ...after, phase: 'over', won: true }, battle, road };
  if (road.reward === 'relic') return { run: toRelics(after), battle, road };
  if (road.reward === 'train') return { run: advance({ ...after, level: after.level + (road.kind === 'elite' ? 5 : 3), note: `수련: 전원 Lv +${road.kind === 'elite' ? 5 : 3}` }), battle, road };
  return { run: toDraft(after, road.reward!, road.kind === 'elite'), battle, road };
}

/** 장수를 얻는다. 자리가 없으면 out과 바꾼다 */
export function draft(run: Run, id: string, out?: string): Run {
  if (run.phase !== 'draft' || !run.options.includes(id)) return run;
  if (run.party.length >= PARTY_MAX && (!out || !run.party.includes(out))) return run;
  const hp = clamp(run.hp + (run.relics.includes('rice') ? 0.2 : 0));
  return advance({ ...run, party: joined(run.party, id, out), hp, note: `${GENERAL_MAP[id].name} 합류` });
}
export const SKIP_HEAL = 0.12;
export function skipDraft(run: Run): Run {
  return run.phase === 'draft' ? advance({ ...run, hp: clamp(run.hp + SKIP_HEAL), note: `병력 +${SKIP_HEAL * 100}%` }) : run;
}
export function reroll(run: Run): Run {
  if (run.phase !== 'draft' || run.rerolls < 1) return run;
  const great = run.tag.startsWith('great|');
  return { ...toDraft(run, great ? run.tag.slice(6) : run.tag, great), rerolls: run.rerolls - 1 };
}
export function takeRelic(run: Run, id: string): Run {
  return run.phase === 'relic' && run.options.includes(id) ? advance({ ...run, relics: [...run.relics, id], note: `${RELIC_MAP[id].name} 획득` }) : run;
}

export function answerEvent(run: Run, index: number): Run {
  const c = EVENT_MAP[run.event]?.choices[index];
  if (run.phase !== 'event' || !c) return run;
  if (!c.gamble) return settle(run, c.effect ?? {}, c.note);
  const lucky = dice(run, 500)() < c.gamble.chance;
  return settle(run, lucky ? c.gamble.win : c.gamble.lose, lucky ? '성공!' : `실패… 병력 ${Math.round((c.gamble.lose.hp ?? 0) * 100)}%`);
}
function settle(run: Run, e: EventEffect, note: string): Run {
  let next: Run = {
    ...run, note, hp: clamp(run.hp + (e.hp ?? 0), 0.05), level: run.level + (e.level ?? 0),
    nextFoe: e.nextFoe ?? run.nextFoe, rerolls: run.rerolls + (e.reroll ?? 0),
  };
  if (e.lose && next.party.length > 1) { const gone = weakest(next); next = { ...next, party: next.party.filter((x) => x !== gone), note: `${GENERAL_MAP[gone].name} 이별 · 전원 Lv +${e.level ?? 0}` }; }
  if (e.relic) return toRelics(next);
  if (e.draft) return toDraft(next, e.draft === 'wise' ? 'wise' : 'any', e.draft === 'great');
  return advance(next);
}

/** 저장본 확인. 모르는 장수·보물이 섞였거나 모양이 다르면 버린다 */
export function validRun(x: unknown): x is Run {
  if (!x || typeof x !== 'object') return false;
  const r = x as Run;
  const ids = (l: unknown, ok: (id: string) => boolean) => Array.isArray(l) && l.every((i) => typeof i === 'string' && ok(i));
  const nums = [r.seed, r.tier, r.step, r.level, r.hp, r.rerolls, r.nextFoe, r.wins, r.rolls];
  return r.v === 1 && nums.every((n) => Number.isFinite(n)) && r.step >= 0 && r.step < STEPS
    && ['start', 'road', 'draft', 'relic', 'event', 'over'].includes(r.phase)
    && ids(r.party, (i) => !!GENERAL_MAP[i]) && r.party.length <= PARTY_MAX && (r.phase === 'start' || r.party.length > 0)
    && ids(r.relics, (i) => !!RELIC_MAP[i]) && ids(r.packs, (i) => START_PACKS.some((p) => p.id === i))
    && ids(r.options, (i) => (r.phase === 'relic' ? !!RELIC_MAP[i] : !!GENERAL_MAP[i]))
    && BOSSES.some((b) => b.id === r.boss) && (r.phase !== 'event' || !!EVENT_MAP[r.event])
    && Array.isArray(r.roads) && r.roads.every((d) => !!d && typeof d === 'object'
      && (d.foe ? Array.isArray(d.foe.members) && !!GENERAL_MAP[d.foe.members[0] ?? ''] && d.foe.members.every((m) => m === null || !!GENERAL_MAP[m]) && Number.isFinite(d.foe.level) : d.kind === 'rest' || !!EVENT_MAP[d.event ?? '']));
}
