// PC 게임 화면 틀: 스크롤 없는 한 화면. 위 자원 표시줄 · 아래 메뉴 · 배경은 화면별 장면 그림
import { Coins } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { GAME_SUBTITLE, GAME_TITLE } from '../config';
import { attendancePreview } from '../engine/attendance';
import { arrivedThreats } from '../engine/lords';
import { useGame, type View } from '../store/gameStore';
import { AudioSettingsButton } from './AudioGate';
import { BannerEmblem } from './BannerEmblem';
import { AccountButton, GameConflict } from './CloudAccount';
import { DomainHud } from './DomainPanel';
import { sceneUrl } from './PageHero';
import { TABS } from './tabs';
import { cn, ReloadButton } from './ui';

/** 원정은 지도가 바탕이라 그림이 없다 */
const SCENE: Partial<Record<View, string>> = {
  formation: 'scene-formation.webp',
  challenge: 'scene-challenge.webp',
  recruit: 'scene-recruit.webp',
  roster: 'scene-roster.webp',
  battle: 'scene-campaign.webp',
};

export function PcShell({ children }: { children: ReactNode }) {
  const view = useGame((s) => s.view);
  const setView = useGame((s) => s.setView);
  const goTitle = useGame((s) => s.goTitle);
  const gold = useGame((s) => s.gold);
  const threats = useGame((s) => s.threats);
  const freePulls = useGame((s) => s.freePulls);
  const attendDay = useGame((s) => s.attendDay);
  const attendStreak = useGame((s) => s.attendStreak);
  const [now, setNow] = useState(() => Date.now());
  const inBattle = view === 'battle';
  const scene = SCENE[view];

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 4000);
    return () => clearInterval(t);
  }, []);

  // 숫자 1~5로 화면 이동. 글자를 입력하거나 창이 떠 있을 때는 쉰다
  useEffect(() => {
    if (inBattle) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, select')) return;
      if (document.querySelector('[role="dialog"], [data-overlay]')) return;
      const tab = TABS[Number(e.key) - 1];
      if (tab) setView(tab.id);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [inBattle, setView]);

  const badge: Partial<Record<View, number | '!'>> = {
    campaign: arrivedThreats(threats ?? [], now).length,
    recruit: freePulls || (attendancePreview(attendDay, attendStreak).canClaim ? '!' : 0),
  };

  return (
    <div className="pc-ui fixed inset-0 flex flex-col overflow-hidden">
      {scene && <img src={sceneUrl(scene)} alt="" className="pointer-events-none absolute inset-0 h-full w-full object-cover" />}
      {scene && !inBattle && <div className={cn('pointer-events-none absolute inset-0', view === 'recruit' ? 'pc-veil-light' : 'pc-veil')} />}

      {!inBattle && (
        <header className="pc-hud">
          <button type="button" onClick={goTitle} title="첫 화면" aria-label="첫 화면으로" className="flex shrink-0 items-center gap-2.5">
            <BannerEmblem className="h-9 w-9" />
            <span className="text-left leading-tight">
              <span className="block whitespace-nowrap font-serif text-lg font-black tracking-wide text-[#F3D078]">{GAME_TITLE}</span>
              <span className="pc-hud-sub hidden text-[10px] tracking-[0.35em] text-[#C8B69E] xl:block">{GAME_SUBTITLE}</span>
            </span>
          </button>
          <div className="ml-auto flex items-center gap-2">
            <DomainHud now={now} />
            <div className="pc-res pc-res-gold" title="금화"><Coins size={20} /><b className="tabular">{gold.toLocaleString()}</b></div>
          </div>
          <div className="flex items-center">
            <AccountButton />
            <ReloadButton />
            <AudioSettingsButton />
          </div>
        </header>
      )}

      <main className="relative z-0 flex min-h-0 flex-1 flex-col">{children}</main>

      {!inBattle && (
        <nav className="pc-dock">
          {TABS.map((t, i) => {
            const Icon = t.icon;
            const mark = badge[t.id];
            return (
              <button key={t.id} type="button" onClick={() => setView(t.id)} data-on={view === t.id} aria-current={view === t.id ? 'page' : undefined} className="pc-dock-btn">
                <Icon size={24} />
                <span>{t.label}</span>
                <kbd>{i + 1}</kbd>
                {!!mark && <em>{mark}</em>}
              </button>
            );
          })}
        </nav>
      )}
      <GameConflict />
    </div>
  );
}

/** PC 화면 안의 판. 어두운 옻칠 바탕 + 금박 테두리 */
export function PcPanel({ title, aside, children, className, bodyClass }: {
  title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; bodyClass?: string;
}) {
  return (
    <section className={cn('pc-panel flex min-h-0 min-w-0 flex-col', className)}>
      {title && (
        <header className="pc-panel-head">
          <h3>{title}</h3>
          {aside && <div className="ml-auto flex items-center gap-2">{aside}</div>}
        </header>
      )}
      <div className={cn('min-h-0 flex-1 overflow-y-auto', !bodyClass?.includes('p-2.5') && 'p-4', bodyClass)}>{children}</div>
    </section>
  );
}

/** PC 화면 위쪽의 전환 단추 (토벌 · 군령 · 모의 / 장수 · 장비 · 인연) */
export function PcTabs({ slips }: { slips: { id: string; han: string; label: string; on: boolean; onClick: () => void }[] }) {
  return (
    <div className="pc-tabs">
      {slips.map((s) => (
        <button key={s.id} type="button" onClick={s.onClick} data-on={s.on} aria-pressed={s.on}><b>{s.han}</b>{s.label}</button>
      ))}
    </div>
  );
}
