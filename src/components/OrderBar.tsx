// 전투 중 군령 (토벌전 시험판) — 집중 · 방어 · 전법 버튼과 남은 군령
import { cn } from './ui';
import { FOCUS_MULT, GUARD_MULT, ORDER_HOLD, type OrderKind } from '../engine/battle';

const pct = (n: number) => `${Math.round(Math.abs(n) * 100)}%`;
const ORDERS: { kind: OrderKind; name: string; emoji: string; note: string }[] = [
  { kind: 'focus', name: '집중', emoji: '🎯', note: `화력 +${pct(FOCUS_MULT - 1)}` },
  { kind: 'guard', name: '방어', emoji: '🛡️', note: `큰 전법 -${pct(1 - GUARD_MULT)}` },
  { kind: 'rally', name: '전법', emoji: '⚡', note: '즉시 발동' },
];

/** layout — bottom: 전장 아래(폰 세로) · side: 전장 왼쪽(폰 가로) · panel: 기록 아래(PC) */
export function OrderBar({ layout, points, can, pick, holding, onOrder, onPass }: {
  layout: 'bottom' | 'side' | 'panel';
  points: number;
  can: Record<OrderKind, boolean>;
  /** 대상을 고르는 중인 군령 */
  pick: OrderKind | null;
  /** 적장 전법 예고로 전투가 멈춰 있는지 */
  holding: boolean;
  onOrder: (kind: OrderKind) => void;
  /** 지켜보기 · 대상 선택 취소 */
  onPass: () => void;
}) {
  const side = layout === 'side';
  const panel = layout === 'panel';
  return (
    <div
      role="group"
      aria-label="군령"
      className={cn(
        'z-20 grid shrink-0 gap-1.5 border-[#E2B866]/35 bg-[#EFE6D5]/95 p-1.5 text-[#2C221E]',
        layout === 'bottom' && 'grid-cols-[2.75rem_repeat(3,minmax(0,1fr))_3.25rem] border-t',
        side && 'w-[calc(4.5rem+env(safe-area-inset-left))] grid-rows-[auto_repeat(3,minmax(0,1fr))_auto] gap-1 border-r p-1 pl-[calc(0.25rem+env(safe-area-inset-left))]',
        panel && 'grid-cols-3 border-l border-t p-3',
      )}
    >
      <div className={cn('flex items-center justify-center gap-1', panel ? 'col-span-3 justify-between' : !side && 'flex-col')}>
        <span className="text-xs font-bold">{panel ? (pick ? '대상 선택' : holding ? '적장 전법 예고' : '군령') : '군령'}</span>
        <span className="flex gap-0.5" aria-label={`남은 군령 ${points}`}>
          {Array.from({ length: ORDER_HOLD }, (_, i) => (
            <i key={i} className={cn('h-2.5 w-2.5 rounded-full border border-[#8C6D46]', i < points ? 'bg-[#B8332A]' : 'bg-transparent')} />
          ))}
        </span>
      </div>
      {ORDERS.map((o) => (
        <button
          key={o.kind}
          type="button"
          disabled={!can[o.kind]}
          aria-pressed={pick === o.kind}
          onClick={() => onOrder(o.kind)}
          className={cn(
            'flex min-h-11 min-w-0 flex-col items-center justify-center rounded-lg border-2 px-0.5 font-bold leading-tight transition-colors active:scale-[0.97] disabled:opacity-40',
            side && 'min-h-0', panel && 'min-h-16 gap-0.5',
            pick === o.kind ? 'border-[#fff0c4] bg-[#B8332A] text-[#FFF6E4]'
              : holding && can[o.kind] ? 'border-[#E2B866] bg-[#8e2a22] text-[#FFF6E4]' : 'border-[#8C6D46] bg-[#3A2C22] text-[#FFF6E4]',
          )}
        >
          <span className="whitespace-nowrap text-sm">{o.emoji} {o.name}</span>
          <span className="max-w-full truncate text-[10px] font-semibold text-[#F0DDB8]">{panel ? o.note : o.note.replace('큰 ', '')}</span>
        </button>
      ))}
      <button
        type="button"
        onClick={onPass}
        disabled={!pick && !holding}
        className={cn(
          'min-h-11 rounded-lg border border-[#8C6D46] text-xs font-bold leading-tight disabled:invisible',
          side && 'min-h-8', panel && 'col-span-3 min-h-9',
        )}
      >
        {pick ? '취소' : '지켜보기'}
      </button>
    </div>
  );
}
