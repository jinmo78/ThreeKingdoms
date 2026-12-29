// 천하 유람 기록 — 본게임 세이브·클라우드와 섞지 않고 이 브라우저에만 따로 둔다 (시험판)
import { create } from 'zustand';
import { newRun, STEPS, validRun, type Run } from '../engine/journey';
import { randomSeed } from '../engine/rng';
import { safeStorage } from './storage';

const KEY = 'oath-banner-journey';
export const MAX_TIER = 10;

interface Best {
  /** 가장 멀리 간 걸음 (1~9) */
  step: number;
  clears: number;
  /** 고를 수 있는 가장 높은 천명 단계 */
  tier: number;
}
interface JourneyState {
  run: Run;
  best: Best;
  play: (run: Run) => void;
  restart: (tier?: number) => void;
}

const whole = (x: unknown, max: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.min(max, Math.max(0, Math.floor(x))) : 0);

function load(): { run: Run; best: Best } {
  let raw: { run?: unknown; best?: Partial<Record<keyof Best, unknown>> } = {};
  try {
    const parsed: unknown = JSON.parse(safeStorage.getItem(KEY) ?? '{}');
    if (parsed && typeof parsed === 'object') raw = parsed;
  } catch { /* 깨진 기록은 새 판으로 */ }
  const best = { step: whole(raw.best?.step, STEPS), clears: whole(raw.best?.clears, 99_999), tier: whole(raw.best?.tier, MAX_TIER) };
  return { run: validRun(raw.run) ? raw.run : newRun(randomSeed(), best.tier), best };
}
const save = (s: { run: Run; best: Best }) => safeStorage.setItem(KEY, JSON.stringify({ run: s.run, best: s.best }));

export const useJourney = create<JourneyState>()((set, get) => ({
  ...load(),
  play: (run) => {
    const { run: old, best } = get();
    if (run === old) return;
    const ended = run.phase === 'over' && old.phase !== 'over';
    const next = {
      run,
      best: !ended ? best : {
        step: Math.max(best.step, run.step + 1),
        clears: best.clears + (run.won ? 1 : 0),
        tier: run.won ? Math.max(best.tier, Math.min(MAX_TIER, run.tier + 1)) : best.tier,
      },
    };
    save(next);
    set(next);
  },
  restart: (tier) => {
    const { best } = get();
    const next = { run: newRun(randomSeed(), Math.min(best.tier, Math.max(0, tier ?? best.tier))), best };
    save(next);
    set(next);
  },
}));
