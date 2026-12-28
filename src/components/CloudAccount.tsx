import { LogIn, LogOut, RefreshCw, UserRound, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { keepCloudSave, keepLocalSave, recheckCloud, signInGoogle, signInGuest, signOutCloud } from '../cloud/sync';
import { useCloud } from '../cloud/account';
import { saveSummary } from '../store/saveData';
import { Btn, cn, Hint, Modal } from './ui';

const TITLE_BTN = 'inline-flex w-56 items-center justify-center gap-1.5 rounded-xl px-6 py-3 text-base font-bold transition-colors active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none';
const TITLE_COLOR = {
  red: 'bg-[#B8332A] text-[#F5E6C8] hover:bg-[#9C2E26] shadow-sm',
  white: 'bg-[#1C1613]/80 text-[#F5E6C8] hover:bg-[#1C1613] shadow-sm border border-[#C89D54]/50 backdrop-blur-sm',
  sky: 'bg-[#241B15]/85 text-[#E2B866] hover:bg-[#241B15] shadow-sm border border-[#C89D54]/40 backdrop-blur-sm',
  stone: 'bg-[#1C1613]/80 text-[#F5E6C8] hover:bg-[#1C1613] shadow-sm border border-[#C89D54]/40 backdrop-blur-sm',
  ink: 'bg-[#241B15]/90 text-[#E2B866] hover:bg-[#241B15] shadow-sm',
} as const;

export function TitleButton({
  color, children, onClick, disabled, icon: Icon, className,
}: {
  color: keyof typeof TITLE_COLOR;
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  icon?: LucideIcon;
  className?: string;
}) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} className={cn(TITLE_BTN, TITLE_COLOR[color], className)}>
      {Icon && <Icon size={18} />}
      {children}
    </button>
  );
}

/** 첫 화면의 보조 동작. 긴 문장 대신 아이콘과 짧은 단어. */
export function TitleIcon({
  label, title, onClick, disabled, children,
}: {
  label: string;
  title?: string;
  onClick?: () => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <button type="button" title={title ?? label} aria-label={title ?? label} disabled={disabled} onClick={onClick}
      className="inline-flex h-14 min-w-14 flex-col items-center justify-center gap-0.5 rounded-xl border border-[#C89D54]/50 bg-[#1C1613]/80 px-2 text-[11px] font-bold text-[#F5E6C8] shadow-sm backdrop-blur-sm hover:bg-[#1C1613]/90 disabled:opacity-40">
      {children}
      <span className="whitespace-nowrap">{label}</span>
    </button>
  );
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3.1l5.7-5.7C34.2 6.1 29.4 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.7-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 16 19 12 24 12c3.1 0 5.8 1.2 8 3.1l5.7-5.7C34.2 6.1 29.4 4 24 4 16.3 4 9.6 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 10-2 13.6-5.2l-6.3-5.3C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-1.1 3.2-3.5 5.7-6.7 7.2l6.3 5.3C37.4 38.3 44 33 44 24c0-1.3-.1-2.7-.4-3.5z" />
    </svg>
  );
}

function when(ts: number) {
  if (!ts) return '';
  return new Date(ts).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

/** 실패했을 때만 보이는 알림 */
function FailNotice({ className }: { className?: string }) {
  const text = useCloud((s) => (s.failed ? s.notice : ''));
  return text ? <p role="alert" className={cn('text-xs leading-snug text-[#F5E6C8]', className)}>{text}</p> : null;
}

export function ConflictBody() {
  const conflict = useCloud((s) => s.conflict);
  const busy = useCloud((s) => s.busy);
  if (!conflict) return null;
  const remoteWhen = when(conflict.remoteAt);
  return (
    <div className="mx-auto w-full max-w-md rounded-2xl bg-[#181310]/55 p-3 text-left backdrop-blur-sm">
      <p className="font-serif text-base font-bold text-[#F5E6C8] drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">저장 데이터 선택</p>
      <div className="mt-3 grid gap-2">
        <button type="button" disabled={busy} onClick={() => { void keepLocalSave(); }}
          className="rounded-xl border border-[#C89D54]/50 bg-[#1C1613]/80 px-3 py-3 text-left shadow-sm backdrop-blur-sm hover:border-[#E2B866] disabled:opacity-40">
          <div className="text-xs font-bold text-[#E2B866]">로컬 저장</div>
          <div className="mt-1 text-sm text-[#F5E6C8]">{saveSummary(conflict.local)}</div>
        </button>
        <button type="button" disabled={busy} onClick={keepCloudSave}
          className="rounded-xl border border-[#C89D54]/50 bg-[#1C1613]/80 px-3 py-3 text-left shadow-sm backdrop-blur-sm hover:border-[#E2B866] disabled:opacity-40">
          <div className="text-xs font-bold text-[#E2B866]">클라우드 저장{remoteWhen ? ` · ${remoteWhen}` : ''}</div>
          <div className="mt-1 text-sm text-[#F5E6C8]">{saveSummary(conflict.remote)}</div>
        </button>
      </div>
      <FailNotice className="mt-2" />
    </div>
  );
}

export function CloudPanel() {
  const configured = useCloud((s) => s.configured);
  const phase = useCloud((s) => s.phase);
  const user = useCloud((s) => s.user);
  const conflict = useCloud((s) => s.conflict);
  const busy = useCloud((s) => s.busy);

  if (!configured || phase === 'booting') return null;
  if (conflict) return <ConflictBody />;

  return (
    <>
      {!user && (
        <>
          <TitleIcon label="구글" title="구글 계정으로 로그인" disabled={busy} onClick={() => { void signInGoogle(); }}><GoogleMark /></TitleIcon>
          <TitleIcon label="익명" title="이 브라우저에만 저장" disabled={busy} onClick={() => { void signInGuest(); }}><UserRound size={16} /></TitleIcon>
        </>
      )}
      {user?.anonymous && (
        <TitleIcon label="연결" title="구글 계정에 연결" disabled={busy} onClick={() => { void signInGoogle(); }}><GoogleMark /></TitleIcon>
      )}
      {user && (
        <TitleIcon label="로그아웃" disabled={busy} onClick={() => { void signOutCloud(); }}><LogOut size={16} /></TitleIcon>
      )}
      <FailNotice className="order-last mx-auto max-w-xs basis-full rounded-lg bg-[#181310]/80 px-3 py-1.5" />
    </>
  );
}

export function AccountButton() {
  const configured = useCloud((s) => s.configured);
  const user = useCloud((s) => s.user);
  const notice = useCloud((s) => s.notice);
  const busy = useCloud((s) => s.busy);
  const failed = useCloud((s) => s.phase === 'error');
  const [open, setOpen] = useState(false);
  if (!configured) return null;
  const label = failed ? '클라우드 저장 실패' : user ? (user.anonymous ? '클라우드 계정' : (user.email ?? '구글 계정')) : '로그인';
  return (
    <>
      <button type="button" aria-label={label} title={label} onClick={() => setOpen(true)}
        className="relative min-h-11 min-w-11 rounded-full p-2 text-[#E2B866] hover:bg-[#E2B866]/20">
        <UserRound size={16} />
        {failed && <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#B8332A] ring-1 ring-[#F5E6C8]" />}
      </button>
      {open && (
        <Modal onClose={() => setOpen(false)}>
          <h3 className="flex items-center gap-1 font-serif text-lg font-black text-[#2C221E]">
            계정
            <Hint text={user
              ? (user.anonymous ? '익명 · 이 기기' : (user.email ?? user.name ?? '구글'))
              : '구글 · 익명'} />
          </h3>
          {notice && <p className="mt-2 text-xs text-stone-400">{notice}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {!user && (
              <button type="button" disabled={busy} onClick={() => { void signInGoogle(); }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#8C6D46] bg-[#EFE6D5] px-4 py-2 text-sm font-bold text-[#2C221E] hover:bg-[#E6DBC6] disabled:opacity-40">
                <LogIn size={16} /> 구글
              </button>
            )}
            {!user && (
              <button type="button" disabled={busy} onClick={() => { void signInGuest(); }}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-700 px-4 py-2 text-sm font-bold text-white hover:bg-sky-600 disabled:opacity-40">
                익명
              </button>
            )}
            {failed && <Btn variant="outline" disabled={busy} onClick={() => { void recheckCloud(); }}><RefreshCw size={15} /> 다시 시도</Btn>}
            {user?.anonymous && <Btn disabled={busy} onClick={() => { void signInGoogle(); }}>구글 계정에 연결</Btn>}
            {user && (
              <Btn variant="ghost" disabled={busy} onClick={() => { void signOutCloud(); }}>
                <LogOut size={16} /> 로그아웃
              </Btn>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}

export function GameConflict() {
  const conflict = useCloud((s) => s.conflict);
  if (!conflict) return null;
  return (
    <Modal onClose={() => {}}>
      <ConflictBody />
    </Modal>
  );
}
