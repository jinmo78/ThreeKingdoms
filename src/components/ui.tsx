import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export function cn(...cls: (string | false | null | undefined)[]) {
  return cls.filter(Boolean).join(' ');
}

/** 폰 가로 화면(높이 500px 이하). index.css의 `land:` 변형과 같은 조건 */
const LAND_QUERY = '(orientation: landscape) and (max-height: 500px)';
export function useLandscape() {
  return useMedia(LAND_QUERY);
}

/** PC 화면. index.css의 `pc:` 변형과 같은 조건이고 폰 가로(`land`)와 겹치지 않는다 */
const PC_QUERY = '(min-width: 1024px) and (min-height: 501px)';
export function usePc() {
  return useMedia(PC_QUERY);
}

function useMedia(query: string) {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(query);
      m.addEventListener('change', cb);
      return () => m.removeEventListener('change', cb);
    },
    () => window.matchMedia(query).matches,
  );
}

export function Panel({
  title, icon, action, children, className,
}: {
  title?: ReactNode; icon?: ReactNode; action?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={cn('rounded-2xl border border-[#E2B866]/55 bg-stone-900/80 shadow-[inset_0_1px_0_rgba(255,248,235,0.35)]', className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-2 border-b border-[#E2B866]/35 px-4 py-3">
          <h3 className="flex items-center gap-2 font-serif text-sm font-bold tracking-wide text-stone-200">
            {icon && <span className="text-red-300">{icon}</span>}
            {title}
          </h3>
          {action}
        </header>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

type BtnVariant = 'primary' | 'gold' | 'ghost' | 'outline';
export function Btn({
  children, onClick, variant = 'primary', size = 'md', disabled, className, title,
}: {
  children: ReactNode; onClick?: () => void; variant?: BtnVariant; size?: 'sm' | 'md' | 'lg';
  disabled?: boolean; className?: string; title?: string;
}) {
  const v: Record<BtnVariant, string> = {
    primary: 'bg-[#B8332A] text-[#EFE6D5] hover:bg-[#9C2E26] shadow-sm',
    gold: 'bg-[#E2B866] text-[#241B15] hover:bg-[#E3AB3A] shadow-sm',
    ghost: 'bg-[#DCD0B8] text-[#2C221E] hover:bg-[#8C6D46]/60',
    outline: 'border border-[#8C6D46] text-[#2C221E] hover:border-[#B8332A] hover:text-[#B8332A]',
  };
  const s = { sm: 'min-h-9 px-3 py-1.5 text-xs', md: 'min-h-11 px-4 py-2.5 text-sm', lg: 'min-h-12 px-6 py-3 text-base' }[size];
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      disabled={disabled}
      data-variant={variant}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-xl font-bold transition-colors active:scale-[0.98]',
        'disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none',
        v[variant], s, className,
      )}
    >
      {children}
    </button>
  );
}

export function Bar({ value, max, className, color = 'bg-red-500' }: { value: number; max: number; className?: string; color?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className={cn('h-2 overflow-hidden rounded-full bg-stone-800', className)}>
      <div className={cn('h-full rounded-full transition-[width] duration-500 ease-out', color)} style={{ width: `${pct}%` }} />
    </div>
  );
}

/** 설치한 앱에는 브라우저 새로고침이 없어서, 화면 안에서 다시 불러온다. */
export function ReloadButton({ className }: { className?: string }) {
  return (
    <button
      type="button"
      aria-label="새로고침"
      title="새로고침"
      onClick={() => window.location.reload()}
      className={cn('min-h-11 min-w-11 rounded-lg p-2 text-[#E2B866] hover:bg-[#E2B866]/20 hover:text-[#E2B866]', className)}
    >
      <RefreshCw size={16} />
    </button>
  );
}

let scrollLocks = 0;
let lockedScrollY = 0;

function lockPageScroll() {
  if (scrollLocks === 0) {
    lockedScrollY = window.scrollY;
    const body = document.body;
    body.style.position = 'fixed';
    body.style.top = `-${lockedScrollY}px`;
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.overflow = 'hidden';
  }
  scrollLocks += 1;
}

function unlockPageScroll() {
  scrollLocks = Math.max(0, scrollLocks - 1);
  if (scrollLocks > 0) return;
  const body = document.body;
  body.style.position = '';
  body.style.top = '';
  body.style.left = '';
  body.style.right = '';
  body.style.width = '';
  body.style.overflow = '';
  window.scrollTo(0, lockedScrollY);
}

export function NameSearch({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="min-h-11 w-full min-w-[8rem] flex-1 rounded-lg border border-[#8C6D46] bg-[#EFE6D5] px-3 py-2 text-sm text-[#2C221E] placeholder:text-[#6E5D4F]"
    />
  );
}

/** 기본 화면에서는 숨기고, 눌러야 보이는 짧은 스펙 */
export function Hint({ text }: { text: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-flex align-middle">
      <button type="button" aria-expanded={open} aria-label="설명" onClick={() => setOpen((v) => !v)}
        data-hint
        className="inline-flex h-5 min-w-5 items-center justify-center rounded-full border border-[#8C6D46]/70 px-1 text-[10px] font-black text-[#8C6D46]">
        ?
      </button>
      {open && (
        <span role="note" className="absolute left-0 top-6 z-30 w-52 rounded-lg border border-[#8C6D46] bg-[#EFE6D5] p-2 text-left text-[11px] font-normal leading-snug text-[#2C221E] shadow-sm">
          {text}
        </span>
      )}
    </span>
  );
}

/** 열린 순서. 겹쳐 열렸을 때 Esc는 맨 위 창만 닫는다. */
const openModals: HTMLElement[] = [];
const FOCUSABLE = 'button:not([disabled]), a[href], input, select, textarea';

/** board: PC에서 편성판처럼 넓은 내용을 어두운 게임 판으로 크게 띄운다 (wide와 함께 쓴다) */
export function Modal({ children, onClose, wide, ink, board }: { children: ReactNode; onClose: () => void; wide?: boolean; ink?: boolean; board?: boolean }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const pc = usePc();
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const opener = document.activeElement;
    openModals.push(box);
    lockPageScroll();
    if (!box.contains(opener)) box.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (openModals[openModals.length - 1] !== box) return;
      if (e.key === 'Escape') {
        closeRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      // 창 뒤의 버튼으로 초점이 빠져나가지 않게 끝에서 되돌린다
      const items = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
      const first = items[0];
      const last = items[items.length - 1];
      const at = document.activeElement;
      if (!first) e.preventDefault();
      else if (e.shiftKey && (at === first || at === box)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && at === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      openModals.splice(openModals.indexOf(box), 1);
      unlockPageScroll();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  // sticky·overflow 조상 안에서는 fixed가 뷰포트에 안 붙고 레이아웃이 깨지므로 body로 포털한다
  return createPortal(
    <div className={cn('fixed inset-0 z-50 flex items-end justify-center overscroll-none p-0 sm:items-center sm:p-4 land:p-1.5!', ink ? 'bg-[#241B15]/55' : 'bg-[#241B15]/45')} onClick={onClose}>
      <div
        ref={boxRef}
        role="dialog"
        aria-modal="true"
        tabIndex={-1}
        className={cn(
          'outline-none animate-slide-in flex max-h-[92dvh] w-full flex-col overscroll-contain rounded-t-2xl border border-[#8C6D46] bg-[#EFE6D5] p-5 text-[#2C221E] shadow-sm land:max-h-[calc(100dvh-0.75rem)]! land:p-3 sm:rounded-2xl',
          ink && 'border-2 border-[#8C6D46] bg-[#EFE6D5] text-[#2C221E]',
          wide ? 'h-[92dvh] max-w-4xl overflow-hidden land:h-[calc(100dvh-0.75rem)]! land:max-w-none!' : 'max-w-lg overflow-y-auto',
          pc && 'pc-ui pc-board', pc && board && 'pc-board-full',
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** 가로 슬라이드 목록: 폰은 손가락으로 밀고, PC는 스크롤바 대신 좌우 화살표로 넘긴다 */
export function HSlide({ rows = 1, children }: { rows?: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const update = () => {
    const el = ref.current;
    if (!el) return;
    const next = { start: el.scrollLeft < 4, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 4 };
    setEdge((p) => (p.start === next.start && p.end === next.end ? p : next));
  };
  useEffect(() => {
    update();
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  });
  const go = (dir: 1 | -1) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.9, behavior: 'smooth' });
  return (
    <div className="hslide-wrap">
      <div ref={ref} className="hslide" style={{ '--rows': rows } as CSSProperties} onScroll={update}>{children}</div>
      {!edge.start && (
        <button type="button" aria-label="이전" className="hslide-arrow left-1" onClick={() => go(-1)}><ChevronLeft size={18} /></button>
      )}
      {!edge.end && (
        <button type="button" aria-label="다음" className="hslide-arrow right-1" onClick={() => go(1)}><ChevronRight size={18} /></button>
      )}
    </div>
  );
}
