// 예상 승률 · 적 부대 요약 · 힌트 (편성 화면 공용). 계산은 forecast.worker.ts
import { ChevronRight, Swords } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { TROOP, UNIT_TINT } from '../data/meta';
import type { Forecast, ForecastInput, Hint } from '../engine/forecast';
import type { UnitProfile } from '../engine/unit';
import { cn } from './ui';

const pct = (n: number) => Math.round(n * 100);
const enemyKey = (enemy: UnitProfile[] | null) => (enemy ?? []).map((p) => `${p.name}${p.formationId}`).join();

export interface ForecastState {
  now: Forecast | null;
  /** 바로 앞 편성의 결과. 같은 상대일 때만 */
  prev: Forecast | null;
  hints: Hint[];
  /** idle: 상대나 부대가 없음 */
  phase: 'idle' | 'win' | 'hints' | 'done';
}
const IDLE: ForecastState = { now: null, prev: null, hints: [], phase: 'idle' };

/** 편성·상대가 바뀔 때마다 다시 계산한다. 계산 중에 또 바뀌면 앞 계산은 버린다 */
export function useForecast({ formation, roster, gear, enemy, omen, imprint, field }: Omit<ForecastInput, 'enemy'> & { enemy: UnitProfile[] | null }): ForecastState {
  const [state, setState] = useState<ForecastState>(IDLE);
  const worker = useRef<Worker | null>(null);
  const busy = useRef(false);
  const seq = useRef(0);
  const last = useRef<{ key: string; now: Forecast } | null>(null);

  useEffect(() => () => worker.current?.terminate(), []);

  useEffect(() => {
    const id = ++seq.current;
    if (!enemy?.length || !formation.some((u) => u.commander)) {
      last.current = null;
      setState(IDLE);
      return;
    }
    setState((s) => ({ ...s, hints: [], phase: 'win' }));
    const timer = window.setTimeout(() => {
      if (busy.current) {
        worker.current?.terminate();
        worker.current = null;
      }
      worker.current ??= new Worker(new URL('../workers/forecast.worker.ts', import.meta.url), { type: 'module' });
      const w = worker.current;
      busy.current = true;
      w.onmessage = (e: MessageEvent<{ id: number; now?: Forecast; hints?: Hint[] }>) => {
        if (e.data.hints) busy.current = false;
        if (e.data.id !== seq.current) return;
        const { now, hints } = e.data;
        if (now) {
          const key = enemyKey(enemy);
          const prev = last.current?.key === key ? last.current.now : null;
          last.current = { key, now };
          setState({ now, prev, hints: [], phase: 'hints' });
        }
        if (hints) setState((s) => ({ ...s, hints, phase: 'done' }));
      };
      w.onerror = () => {
        busy.current = false;
        w.terminate();
        if (worker.current === w) worker.current = null;
        if (id === seq.current) setState(IDLE);
      };
      w.postMessage({ id, input: { formation, roster, gear, enemy, omen, imprint, field } satisfies ForecastInput });
    }, 100);
    return () => window.clearTimeout(timer);
  }, [formation, roster, gear, enemy, omen, imprint, field]);

  return state;
}

const tone = (n: number) => (n >= 0.7 ? 'text-emerald-300' : n >= 0.4 ? 'text-amber-300' : 'text-red-300');

/** 큰 승률 숫자와 직전 편성과의 차이 */
export function WinRate({ f, size = 'lg', className }: { f: ForecastState; size?: 'lg' | 'sm'; className?: string }) {
  const now = f.now;
  const diff = now && f.prev ? pct(now.win) - pct(f.prev.win) : 0;
  const sm = size === 'sm';
  return (
    <span className={cn('win-rate tabular inline-flex items-baseline whitespace-nowrap', sm ? 'gap-1' : 'gap-2', f.phase === 'win' && 'opacity-60', className)}
      aria-live="polite" title="군령 없이 200번 싸운 승률">
      <span className={cn('font-bold text-stone-300', sm ? 'text-[10px]' : 'text-sm')}>{sm ? '승률' : '예상 승률'}</span>
      <b className={cn('font-black leading-none', sm ? 'text-lg' : 'text-[32px]', now ? tone(now.win) : 'text-stone-400')}>{now ? `${pct(now.win)}%` : '–'}</b>
      {diff !== 0 && <b className={cn('font-black', sm ? 'text-[11px]' : 'text-base', diff > 0 ? 'text-emerald-300' : 'text-red-300')}>{diff > 0 ? `▲${diff}` : `▼${-diff}`}</b>}
      {now && !sm && <span className="text-xs font-bold text-stone-300">{now.win > 0 ? `남는 병력 ${pct(now.left)}%` : `적 병력 ${pct(1 - now.dealt)}% 남음`}</span>}
    </span>
  );
}

/** 적 부대마다 병과 · 주장 · 진형 */
export function EnemyChips({ enemy, className }: { enemy: UnitProfile[]; className?: string }) {
  return (
    <div className={cn('flex min-w-0 flex-wrap items-center gap-1.5', className)} aria-label="적 부대">
      {enemy.map((p, i) => (
        <span key={i} title={`적 ${p.name} · ${TROOP[p.troop].label} · ${p.formationName}`}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-red-500/40 bg-red-500/10 px-2 py-1 text-xs font-bold">
          <span className="seal">{TROOP[p.troop].seal}</span>
          <span>{p.name.replace(/ 부대$/, '')}</span>
          <span className="text-red-300">{p.formationName}</span>
        </span>
      ))}
    </div>
  );
}

const KIND: Record<Hint['kind'], string> = { bond: '인연', faction: '세력', troop: '병과', sage: '참모', form: '진형', matchup: '상성', field: '전장' };
const GAIN = { 1: '작음', 2: '보통', 3: '큼' } as const;

/** 방향만 알려 주는 힌트 카드들. 누르면 살펴볼 장수나 진형을 연다. 감싸는 틀(줄·격자)은 부르는 쪽이 정한다 */
export function HintCards({ f, onSeek }: { f: ForecastState; onSeek: (hint: Hint) => void }) {
  if (f.phase === 'idle' || !f.now) return <p className="hint-note">{f.phase === 'win' ? '승률 계산 중' : '주장 배치 후 힌트'}</p>;
  if (f.phase !== 'done') return <p className="hint-note"><Swords size={15} className="animate-pulse" /> 힌트 찾는 중</p>;
  if (!f.hints.length) return <p className="hint-note">{f.now.win >= 0.95 ? '이 적에게는 지금 조합이 최선' : '한 명 교체로는 최선 · 상성 추천이나 새 조합'}</p>;
  return <>{f.hints.map((h) => (
    <button key={h.key} type="button" className="hint-card" onClick={() => onSeek(h)}>
      <span className="hint-kind" aria-hidden>{KIND[h.kind]}</span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-[11px] font-bold">
          <span className={cn('shrink-0 rounded px-1.5 py-px text-[10px]', UNIT_TINT[h.unit].chip)}>{h.unit + 1}부대</span>
          <span>효과 <b className={cn('font-black', h.gain === 3 ? 'text-emerald-300' : 'text-amber-300')}>{GAIN[h.gain]}</b></span>
        </span>
        <span className="mt-0.5 line-clamp-2 text-sm font-black leading-tight">{h.label}</span>
      </span>
      <ChevronRight size={16} className="shrink-0 opacity-70" />
    </button>
  ))}</>;
}
