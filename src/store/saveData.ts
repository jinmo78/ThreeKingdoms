// 저장 본문. 브라우저(localStorage)와 Firestore가 같은 모양을 쓴다.
import { GEAR_MAP } from '../data/gear';
import { GENERAL_MAP } from '../data/generals';
import { GEAR_COPY_MAX, GEAR_MAX_ENHANCE, GEAR_MAX_LEVEL } from '../engine/gear';
import { LEGACY_POINT_GOLD, PRESET_LIMIT } from '../engine/formationBook';
import { DEFAULT_FORMATION_ID, isFormationId } from '../data/formations';
import { emptyUnit } from '../engine/profiles';
import { maxLevel, maxPromote, MAX_STARS, shownRarity } from '../engine/unit';
import { backfillTokens } from '../engine/bondTokens';
import { MAX_MARCHES, pruneWounds, type March, type Wounds } from '../engine/siege';
import { STAGE_MAP } from '../data/stages';
import { TACTIC_LIST } from '../engine/tactics';
import { CASTLE_MAX_LEVEL, type Castle } from '../engine/domain';
import type { LordThreat, ThreatReport } from '../engine/lords';
import { LORDS, THREAT_REPORT_MAX } from '../engine/lords';
import type { GearSlot, OwnedGear, OwnedGeneral, Unit } from '../types';
import { SLOTS } from '../types';

export const SAVE_VERSION = 18;

export interface FormationPreset {
  id: string;
  name: string;
  units: Unit[];
}

export interface SaveData {
  started: boolean;
  gold: number;
  roster: Record<string, OwnedGeneral>;
  formation: Unit[];
  cleared: Record<string, number>;
  /** 스테이지를 싸운 횟수. 승패와 상관없이 오르며, 맞춤 편성 개방에 쓴다. */
  fought: Record<string, number>;
  totalPulls: number;
  /** 천하 토벌전 최고 돌파 층 */
  conquestBest: number;
  /** 가장 최근에 패배한 토벌전 층 */
  conquestFailFloor: number;
  /** 보유 중인 무료 등용 횟수 (일일 지급 · 출석 보상) */
  freePulls: number;
  /** 일일 무료 등용을 지급한 날짜 (YYYY-MM-DD) */
  freeGrantDay: string;
  /** 마지막으로 출석한 날짜 */
  attendDay: string;
  /** 연속 출석 일수 */
  attendStreak: number;
  /** 인연패: 중복 장수로 모아 원하는 장수의 ★을 올린다 */
  bondTokens: number;
  presets: FormationPreset[];
  /** 보유 장비. 장착 위치는 장수 gear에 둔다. */
  gear: Record<string, OwnedGear>;
  /** 공성 부상: 출정 부대와 성 수비대의 남은 병력 (시간이 지나면 회복) */
  wounds: Wounds;
  /** 행군 중인 부대 */
  marches: March[];
  /** 점령한 성의 내정 (레벨 · 수비 부대 · 마지막 징수 시각) */
  castles: Record<string, Castle>;
  /** AI 군주가 쳐들어오는 위협 (8-3 이후) */
  threats: LordThreat[];
  /** 마지막 위협을 만든 시각 */
  lastThreatAt: number;
  /** 주의 군령 보상을 받은 주 키 (YYYY-Www) */
  decreeClaimWeek: string;
  /** AI 군주 공성 전보 (최근 N건, 전투 로그 없음) */
  threatReports: ThreatReport[];
}

const STARTERS = ['liubei', 'zhangfei', 'lusu', 'xuchu', 'mizhu', 'jianyong', 'huaxiong', 'huanggai'];

export function freshSave(): SaveData {
  const roster: Record<string, OwnedGeneral> = {};
  for (const id of STARTERS) roster[id] = { level: 1, exp: 0, stars: 0, promote: 0 };
  return {
    started: true,
    gold: 1500,
    roster,
    // 도원결의(유비·장비)와 촉한의 기틀(유비·미축·간옹)이 바로 보이도록 미리 배치
    formation: [
      { commander: 'liubei', vice1: 'zhangfei', vice2: 'xuchu', strategist: 'lusu', aide1: 'mizhu', aide2: 'jianyong', formationId: DEFAULT_FORMATION_ID },
      emptyUnit(),
      emptyUnit(),
    ],
    cleared: {},
    fought: {},
    totalPulls: 0,
    conquestBest: 0,
    conquestFailFloor: 0,
    freePulls: 0,
    freeGrantDay: '',
    attendDay: '',
    attendStreak: 0,
    bondTokens: 0,
    presets: [],
    gear: {},
    wounds: {},
    marches: [],
    castles: {},
    threats: [],
    lastThreatAt: 0,
    decreeClaimWeek: '',
    threatReports: [],
  };
}

function clampInt(n: unknown, min: number, max: number, fallback: number) {
  const v = typeof n === 'number' && Number.isFinite(n) ? Math.floor(n) : fallback;
  return Math.min(max, Math.max(min, v));
}

const GEAR_SLOTS: GearSlot[] = ['weapon', 'armor', 'tome'];

function maxGearPromote(rarity: string) {
  return rarity === 'R' ? 2 : rarity === 'SR' ? 1 : 0;
}

function sanitizeGear(raw: unknown): Record<string, OwnedGear> {
  if (!raw || typeof raw !== 'object') return {};
  const gear: Record<string, OwnedGear> = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const def = GEAR_MAP[id];
    if (!def || !value || typeof value !== 'object') continue;
    const g = value as Partial<OwnedGear>;
    gear[id] = {
      level: clampInt(g.level, 1, GEAR_MAX_LEVEL, 1),
      enhance: clampInt(g.enhance, 0, GEAR_MAX_ENHANCE, 0),
      promote: clampInt(g.promote, 0, maxGearPromote(def.rarity), 0),
      shards: clampInt(g.shards, 0, 9999, 0),
      count: clampInt(g.count, 1, GEAR_COPY_MAX, 1),
    };
  }
  return gear;
}

function sanitizeRoster(raw: unknown, gear: Record<string, OwnedGear>): Record<string, OwnedGeneral> {
  if (!raw || typeof raw !== 'object') return {};
  const roster: Record<string, OwnedGeneral> = {};
  const used: Record<string, number> = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!GENERAL_MAP[id] || !value || typeof value !== 'object') continue;
    const g = value as Partial<OwnedGeneral> & { gear?: unknown };
    const slots: Partial<Record<GearSlot, string>> = {};
    if (g.gear && typeof g.gear === 'object') {
      for (const slot of GEAR_SLOTS) {
        const gid = (g.gear as Record<string, unknown>)[slot];
        const ownedGear = typeof gid === 'string' ? gear[gid] : undefined;
        const cap = ownedGear?.count ?? 1;
        if (typeof gid !== 'string' || !ownedGear || GEAR_MAP[gid]?.slot !== slot || (used[gid] ?? 0) >= cap) continue;
        used[gid] = (used[gid] ?? 0) + 1;
        slots[slot] = gid;
      }
    }
    const promote = clampInt(g.promote, 0, maxPromote(GENERAL_MAP[id].rarity), 0);
    const cap = maxLevel(shownRarity(GENERAL_MAP[id].rarity, promote));
    roster[id] = {
      level: clampInt(g.level, 1, cap, 1),
      exp: clampInt(g.exp, 0, 1_000_000, 0),
      stars: clampInt(g.stars, 0, MAX_STARS, 0),
      promote,
      ...(Object.keys(slots).length ? { gear: slots } : {}),
    };
  }
  return roster;
}

export function sanitizeFormation(raw: unknown, roster: Record<string, OwnedGeneral>): Unit[] {
  const seen = new Set<string>();
  const take = (id: unknown) => {
    if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(roster, id) || seen.has(id)) return null;
    seen.add(id);
    return id;
  };
  const list = Array.isArray(raw) ? raw : [];
  const units: Unit[] = [];
  for (let i = 0; i < 3; i++) {
    const u = (list[i] && typeof list[i] === 'object' ? list[i] : {}) as Partial<Unit> & { vice?: string | null };
    units.push({
      commander: take(u.commander),
      vice1: take(u.vice1 ?? u.vice),
      vice2: take(u.vice2),
      strategist: take(u.strategist),
      aide1: take(u.aide1),
      aide2: take(u.aide2),
      formationId: isFormationId(u.formationId) ? u.formationId : DEFAULT_FORMATION_ID,
    });
  }
  return units;
}

function sanitizePresets(raw: unknown, roster: Record<string, OwnedGeneral>): FormationPreset[] {
  if (!Array.isArray(raw)) return [];
  const out: FormationPreset[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const preset = item as Partial<FormationPreset>;
    if (typeof preset.id !== 'string' || !/^[\w-]{1,24}$/.test(preset.id)) continue;
    if (out.some((p) => p.id === preset.id)) continue;
    const name = typeof preset.name === 'string' ? preset.name.replace(/\s+/g, ' ').trim().slice(0, 12) : '';
    if (!name) continue;
    const units = sanitizeFormation(preset.units, roster);
    if (!units.some((u) => SLOTS.some((s) => u[s]))) continue;
    out.push({ id: preset.id, name, units });
    if (out.length >= PRESET_LIMIT) break;
  }
  return out;
}

export function sanitizeSave(raw: unknown): SaveData {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<SaveData>;
  const gear = sanitizeGear(src.gear);
  const roster = sanitizeRoster(src.roster, gear);
  const cleared = sanitizeCounts(src.cleared);
  const fought = sanitizeCounts(src.fought);
  for (const [id, n] of Object.entries(cleared)) {
    if (fought[id] == null) fought[id] = n;
  }
  const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
  return {
    started: typeof src.started === 'boolean' ? src.started : Object.keys(roster).length > 0,
    gold: clampInt(src.gold, 0, 1_000_000_000, 0),
    roster,
    formation: sanitizeFormation(src.formation, roster),
    cleared,
    fought,
    totalPulls: clampInt(src.totalPulls, 0, 1_000_000_000, 0),
    conquestBest: clampInt(src.conquestBest, 0, 999, 0),
    conquestFailFloor: clampInt(src.conquestFailFloor, 0, 999, 0),
    freePulls: clampInt(src.freePulls, 0, 1_000_000, 0),
    freeGrantDay: day(src.freeGrantDay),
    attendDay: day(src.attendDay),
    attendStreak: clampInt(src.attendStreak, 0, 9999, 0),
    bondTokens: clampInt(src.bondTokens, 0, 1_000_000, 0),
    presets: sanitizePresets(src.presets, roster),
    gear,
    wounds: sanitizeWounds(src.wounds),
    marches: sanitizeMarches(src.marches, roster),
    castles: sanitizeCastles(src.castles, roster),
    threats: sanitizeThreats(src.threats, cleared),
    lastThreatAt: clampInt(src.lastThreatAt, 0, Number.MAX_SAFE_INTEGER, 0),
    decreeClaimWeek: typeof src.decreeClaimWeek === 'string' && /^[\d]{4}-W[\d]{2}$/.test(src.decreeClaimWeek)
      ? src.decreeClaimWeek
      : '',
    threatReports: sanitizeThreatReports(src.threatReports),
  };
}

function sanitizeThreatReports(raw: unknown): ThreatReport[] {
  if (!Array.isArray(raw)) return [];
  const lordIds = new Set(LORDS.map((l) => l.id));
  const out: ThreatReport[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Partial<ThreatReport>;
    if (typeof r.id !== 'string' || !/^[\w-]{1,40}$/.test(r.id)) continue;
    if (typeof r.stageId !== 'string' || !STAGE_MAP[r.stageId]) continue;
    if (typeof r.lordId !== 'string' || !lordIds.has(r.lordId)) continue;
    if (typeof r.win !== 'boolean') continue;
    if (typeof r.at !== 'number' || !Number.isFinite(r.at)) continue;
    out.push({
      id: r.id,
      stageId: r.stageId,
      lordId: r.lordId,
      win: r.win,
      levelBefore: clampInt(r.levelBefore, 1, CASTLE_MAX_LEVEL, 1),
      levelAfter: clampInt(r.levelAfter, 1, CASTLE_MAX_LEVEL, 1),
      at: Math.floor(r.at),
    });
    if (out.length >= THREAT_REPORT_MAX) break;
  }
  return out;
}

function sanitizeThreats(raw: unknown, cleared: Record<string, number>): LordThreat[] {
  if (!Array.isArray(raw) || (cleared['8-3'] ?? 0) <= 0) return [];
  const lordIds = new Set(LORDS.map((l) => l.id));
  const out: LordThreat[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Partial<LordThreat>;
    if (typeof t.id !== 'string' || !/^[\w-]{1,24}$/.test(t.id)) continue;
    if (typeof t.stageId !== 'string' || !STAGE_MAP[t.stageId] || (cleared[t.stageId] ?? 0) <= 0) continue;
    if (typeof t.lordId !== 'string' || !lordIds.has(t.lordId)) continue;
    if (typeof t.eta !== 'number' || !Number.isFinite(t.eta)) continue;
    out.push({
      id: t.id,
      stageId: t.stageId,
      lordId: t.lordId,
      eta: Math.floor(t.eta),
      level: clampInt(t.level, 1, 160, 80),
    });
    if (out.length >= 3) break;
  }
  return out;
}

function sanitizeCastles(raw: unknown, roster: Record<string, OwnedGeneral>): Record<string, Castle> {
  const out: Record<string, Castle> = {};
  if (!raw || typeof raw !== 'object') return out;
  const now = Date.now();
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!STAGE_MAP[id] || !v || typeof v !== 'object') continue;
    const c = v as Partial<Castle>;
    const garrison = c.garrison ? sanitizeFormation([c.garrison], roster)[0] : null;
    out[id] = {
      level: clampInt(c.level, 1, CASTLE_MAX_LEVEL, 1),
      garrison: garrison?.commander ? garrison : null,
      since: typeof c.since === 'number' && Number.isFinite(c.since) ? Math.min(now, c.since) : now,
    };
  }
  return out;
}

function sanitizeMarches(raw: unknown, roster: Record<string, OwnedGeneral>): March[] {
  if (!Array.isArray(raw)) return [];
  const out: March[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const m = item as Partial<March>;
    if (typeof m.id !== 'string' || !/^[\w-]{1,40}$/.test(m.id) || seen.has(m.id)) continue;
    if (typeof m.stageId !== 'string' || !STAGE_MAP[m.stageId]) continue;
    if (typeof m.from !== 'number' || typeof m.eta !== 'number' || !Number.isFinite(m.from) || !Number.isFinite(m.eta)) continue;
    const units = sanitizeFormation(m.units, roster).filter((u) => u.commander);
    if (units.length === 0) continue;
    seen.add(m.id);
    out.push({ id: m.id, stageId: m.stageId, units, tactic: TACTIC_LIST.includes(m.tactic as never) ? m.tactic! : 'none', from: m.from, eta: m.eta });
    if (out.length >= MAX_MARCHES) break;
  }
  return out;
}

function sanitizeWounds(raw: unknown): Wounds {
  const out: Wounds = {};
  if (!raw || typeof raw !== 'object') return out;
  const now = Date.now();
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!/^[uc]:[\w:-]{1,32}$/.test(k) || !v || typeof v !== 'object') continue;
    const w = v as { r?: unknown; t?: unknown };
    if (typeof w.r !== 'number' || typeof w.t !== 'number' || !Number.isFinite(w.r) || !Number.isFinite(w.t)) continue;
    out[k] = { r: Math.min(1, Math.max(0, w.r)), t: Math.min(now, w.t) };
  }
  return pruneWounds(out, now);
}

function sanitizeCounts(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, n] of Object.entries(raw)) {
    if (!/^[\w-]{1,16}$/.test(id)) continue;
    const count = clampInt(n, 0, 9999, 0);
    if (count > 0) out[id] = count;
  }
  return out;
}

/** v1(3칸) → v2(6칸) → v3(승급) → v4(하루 등용 횟수) → v5(편성 저장) → v6(저장 비용이 금화) → v8(전투 횟수) → v9(무료 등용·출석) → v10(장비) → v11(장비 개수) → v12(공성 부상) → v13(행군) → v14(내정) → … → v18(인연패) */
export function migrateSave(persisted: unknown, version: number): SaveData {
  const src = (persisted && typeof persisted === 'object' ? { ...(persisted as Record<string, unknown>) } : {}) as Record<string, unknown>;
  if (version < 2 && Array.isArray(src.formation)) {
    const old = src.formation as (Partial<Unit> & { vice?: string | null })[];
    src.formation = old.map((u) => ({
      ...emptyUnit(),
      commander: u?.commander ?? null,
      vice1: u?.vice ?? u?.vice1 ?? null,
      strategist: u?.strategist ?? null,
    }));
  }
  if (version < 3 && src.roster && typeof src.roster === 'object') {
    const roster = { ...(src.roster as Record<string, OwnedGeneral>) };
    for (const id of Object.keys(roster)) roster[id] = { ...roster[id], promote: roster[id]?.promote ?? 0 };
    src.roster = roster;
  }
  if (version < 4) {
    if (typeof src.recruitDay !== 'string') src.recruitDay = '';
    if (typeof src.recruitUsed !== 'number') src.recruitUsed = 0;
  }
  if (version < 5) {
    if (typeof src.points !== 'number') src.points = 60;
    if (!Array.isArray(src.presets)) src.presets = [];
  }
  if (version < 6) {
    const leftover = typeof src.points === 'number' && Number.isFinite(src.points) ? Math.max(0, Math.floor(src.points)) : 0;
    const gold = typeof src.gold === 'number' && Number.isFinite(src.gold) ? src.gold : 0;
    src.gold = gold + leftover * LEGACY_POINT_GOLD;
    delete src.points;
  }
  if (version < 8) {
    const fought = src.fought && typeof src.fought === 'object' ? { ...(src.fought as Record<string, unknown>) } : {};
    const cleared = src.cleared && typeof src.cleared === 'object' ? src.cleared as Record<string, unknown> : {};
    for (const [id, n] of Object.entries(cleared)) {
      if (typeof n === 'number' && n > 0 && fought[id] == null) fought[id] = n;
    }
    src.fought = fought;
  }
  if (version < 9) {
    if (typeof src.freePulls !== 'number') src.freePulls = 0;
    if (typeof src.freeGrantDay !== 'string') src.freeGrantDay = '';
    if (typeof src.attendDay !== 'string') src.attendDay = '';
    if (typeof src.attendStreak !== 'number') src.attendStreak = 0;
    delete src.recruitDay;
    delete src.recruitUsed;
  }
  if (version < 10 && (src.gear == null || typeof src.gear !== 'object')) src.gear = {};
  if (version < 11 && src.gear && typeof src.gear === 'object') {
    const gear = { ...(src.gear as Record<string, OwnedGear>) };
    for (const id of Object.keys(gear)) gear[id] = { ...gear[id], count: gear[id]?.count ?? 1 };
    src.gear = gear;
  }
  if (version < 15) {
    if (!Array.isArray(src.threats)) src.threats = [];
    if (typeof src.lastThreatAt !== 'number') src.lastThreatAt = 0;
    if (typeof src.decreeClaimWeek !== 'string') src.decreeClaimWeek = '';
  }
  if (version < 16) {
    if (!Array.isArray(src.threatReports)) src.threatReports = [];
  }
  if (version < 17) {
    // 부대 진형 — sanitizeFormation이 formationId 기본값을 채운다
  }
  const save = sanitizeSave(src);
  // 인연패가 생기기 전에 나온 중복만큼 소급한다
  return version < 18 ? { ...save, bondTokens: backfillTokens(save.roster, GENERAL_MAP) } : save;
}

export function pickSave(s: SaveData): SaveData {
  return {
    started: s.started,
    gold: s.gold,
    roster: s.roster,
    formation: s.formation,
    cleared: s.cleared,
    fought: s.fought,
    totalPulls: s.totalPulls,
    conquestBest: s.conquestBest,
    conquestFailFloor: s.conquestFailFloor,
    freePulls: s.freePulls,
    freeGrantDay: s.freeGrantDay,
    attendDay: s.attendDay,
    attendStreak: s.attendStreak,
    bondTokens: s.bondTokens,
    presets: s.presets,
    gear: s.gear,
    wounds: s.wounds,
    marches: s.marches,
    castles: s.castles,
    threats: s.threats,
    lastThreatAt: s.lastThreatAt,
    decreeClaimWeek: s.decreeClaimWeek,
    threatReports: s.threatReports,
  };
}

export function saveSignature(s: SaveData): string {
  const save = pickSave(s);
  const roster: SaveData['roster'] = {};
  for (const id of Object.keys(save.roster).sort()) {
    const g = save.roster[id];
    roster[id] = {
      level: g.level, exp: g.exp, stars: g.stars, promote: g.promote ?? 0,
      ...(g.gear ? { gear: g.gear } : {}),
    };
  }
  const cleared: SaveData['cleared'] = {};
  for (const id of Object.keys(save.cleared).sort()) cleared[id] = save.cleared[id];
  const fought: SaveData['fought'] = {};
  for (const id of Object.keys(save.fought).sort()) fought[id] = save.fought[id];
  const presets = [...save.presets].sort((a, b) => a.id.localeCompare(b.id));
  const gear: SaveData['gear'] = {};
  for (const id of Object.keys(save.gear).sort()) gear[id] = save.gear[id];
  return JSON.stringify({ ...save, roster, cleared, fought, presets, gear });
}

/** 아직 출사표 전이거나, 시작 배치 그대로인 기록 */
export function isFreshSave(s: SaveData): boolean {
  if (!s.started) return true;
  return saveSignature(s) === saveSignature(freshSave());
}

export function saveSummary(s: SaveData): string {
  const generals = Object.keys(s.roster).length;
  const clears = Object.values(s.cleared).filter((n) => n > 0).length;
  return `금화 ${s.gold.toLocaleString('ko-KR')} · 장수 ${generals} · 클리어 ${clears}`;
}
