// 내정: 점령한 성의 수입 징수 · 투자 · 수비 부대, 그리고 지도 위쪽의 영지 요약줄
import { Coins, ScrollText, Swords } from 'lucide-react';
import { useState } from 'react';
import { STAGE_MAP, stageIndex } from '../data/stages';
import {
  CASTLE_MAX_LEVEL, STORE_CAP_HOURS, accrued, incomePerHour, upgradeCost, type Castle,
} from '../engine/domain';
import { arrivedThreats, lordById } from '../engine/lords';
import { useGame } from '../store/gameStore';
import type { SquadRow } from './SiegePanel';
import { Btn, Modal, cn } from './ui';

const fmt = (n: number) => Math.floor(n).toLocaleString('ko-KR');

/** PC 위쪽 자원 표시줄: 점령한 성 · 시간당 수입 · 징수 */
export function DomainHud({ now }: { now: number }) {
  const castles = useGame((s) => s.castles) ?? {};
  const collectGold = useGame((s) => s.collectGold);
  const reports = useGame((s) => s.threatReports) ?? [];
  const [logOpen, setLogOpen] = useState(false);
  const list = Object.entries(castles);
  if (list.length === 0) return null;
  const income = list.reduce((n, [id, c]) => n + incomePerHour(stageIndex(id), c), 0);
  const stored = list.reduce((n, [id, c]) => n + accrued(stageIndex(id), c, now), 0);
  return (
    <>
      <div className="pc-res"><i>영지</i><b className="tabular">{list.length}<small>성</small></b></div>
      <div className="pc-res"><i>수입</i><b className="tabular">+{fmt(income)}<small>/시</small></b></div>
      <button type="button" disabled={stored < 1} onClick={() => collectGold()} className="pc-collect tabular">
        <Coins size={16} /> 징수 {fmt(stored)}
      </button>
      {reports.length > 0 && (
        <button type="button" onClick={() => setLogOpen(true)} title="공성 전보" aria-label="공성 전보" className="pc-icon"><ScrollText size={17} /></button>
      )}
      {logOpen && <ThreatLogModal onClose={() => setLogOpen(false)} />}
    </>
  );
}

/** 지도 위 영지 요약: 전체 시간당 수입과 지금 징수할 수 있는 금화 */
export function DomainBar({ castles, now, compact }: { castles: Record<string, Castle>; now: number; compact?: boolean }) {
  const collectGold = useGame((s) => s.collectGold);
  const threats = useGame((s) => s.threats) ?? [];
  const reports = useGame((s) => s.threatReports) ?? [];
  const [msg, setMsg] = useState('');
  const [logOpen, setLogOpen] = useState(false);
  const list = Object.entries(castles ?? {});
  if (list.length === 0) return null;
  const income = list.reduce((n, [id, c]) => n + incomePerHour(stageIndex(id), c), 0);
  const stored = list.reduce((n, [id, c]) => n + accrued(stageIndex(id), c, now), 0);
  const threatN = threats.filter((t) => castles[t.stageId]).length;
  const dueN = arrivedThreats(threats, now).length;
  if (compact) {
    // 가로 화면 위 바용 한 줄
    return (
      <>
        <div className="flex h-8 items-center gap-2 rounded-full border border-[#E2B866]/50 bg-[#1b1713] py-0.5 pl-3 pr-0.5 text-[11px] text-[#E7DCC8]">
          <span>🏯 {list.length}성 · <b className="tabular text-amber-300">{fmt(income)}</b>/시{threatN > 0 && <b className="ml-1 text-red-300">⚔{threatN}{dueN > 0 ? `·대기${dueN}` : ''}</b>}</span>
          {reports.length > 0 && (
            <button type="button" onClick={() => setLogOpen(true)} className="rounded-full px-1.5 text-amber-200/90" aria-label="공성 전보">
              <ScrollText size={12} />
            </button>
          )}
          <button
            type="button"
            disabled={stored < 1}
            onClick={() => { const got = collectGold(); setMsg(got ? `+${fmt(got)}` : ''); setTimeout(() => setMsg(''), 2000); }}
            className="tabular flex h-full items-center gap-1 rounded-full bg-[#8e2a22] px-2.5 font-bold text-[#fff4d6] disabled:opacity-40"
          >
            <Coins size={11} /> {msg ? <b className="text-emerald-200">{msg}</b> : `징수 ${fmt(stored)}`}
          </button>
        </div>
        {logOpen && <ThreatLogModal onClose={() => setLogOpen(false)} />}
      </>
    );
  }
  return (
    <>
      <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-[#1b1713]/85 px-3 py-1.5 text-xs text-[#E7DCC8]">
        <span className="min-w-0 font-bold">
          🏯 {list.length}성 · <b className="tabular text-amber-300">{fmt(income)}</b>/시
          {threatN > 0 && <b className="ml-2 text-red-300">위협 {threatN}{dueN > 0 ? ` · 대기 ${dueN}` : ''}</b>}
          {msg && <b className="ml-2 text-emerald-300">{msg}</b>}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          {reports.length > 0 && (
            <button type="button" onClick={() => setLogOpen(true)} className="rounded-md border border-[#E2B866]/40 px-2 py-1 font-bold text-amber-200/90">
              전보 {reports.length}
            </button>
          )}
          <button
            type="button"
            disabled={stored < 1}
            onClick={() => { const got = collectGold(); setMsg(got ? `+${fmt(got)}금 징수` : ''); setTimeout(() => setMsg(''), 2500); }}
            className="tabular flex items-center gap-1 rounded-md bg-[#8e2a22] px-2.5 py-1 font-bold text-[#fff4d6] disabled:opacity-40"
          >
            <Coins size={12} /> 징수 {fmt(stored)}
          </button>
        </div>
      </div>
      {logOpen && <ThreatLogModal onClose={() => setLogOpen(false)} />}
    </>
  );
}

/** 도착한 군주 공성 — 수락(전투) / 자동 처리(전보) */
export function ThreatBanner({ now }: { now: number }) {
  const threats = useGame((s) => s.threats) ?? [];
  const acceptThreat = useGame((s) => s.acceptThreat);
  const autoResolveThreat = useGame((s) => s.autoResolveThreat);
  const due = arrivedThreats(threats, now)[0];
  if (!due) return null;
  const lord = lordById(due.lordId);
  const title = STAGE_MAP[due.stageId]?.title ?? due.stageId;
  const rest = arrivedThreats(threats, now).length - 1;
  return (
    <div className="threat-card mb-2 rounded-xl border border-[#B8332A]/50 bg-[#EFE6D5] px-3 py-2 text-xs text-[#2C221E] shadow-sm">
      <div className="font-bold text-[#B8332A]">
        {lord?.name ?? '군주'} · {title} 공격
        {rest > 0 && <span className="ml-1 font-normal text-[#6E5D4F]">외 {rest}건</span>}
      </div>
      <div className="mt-2 flex gap-2">
        <Btn size="sm" className="flex-1" onClick={() => acceptThreat(due.id)}>
          <Swords size={13} /> 전투
        </Btn>
        <Btn size="sm" variant="ghost" className="flex-1" onClick={() => autoResolveThreat(due.id)}>
          자동
        </Btn>
      </div>
    </div>
  );
}

function ThreatLogModal({ onClose }: { onClose: () => void }) {
  const reports = useGame((s) => s.threatReports) ?? [];
  return (
    <Modal onClose={onClose} ink>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="font-serif text-lg font-black">공성 전보</h3>
        <button type="button" onClick={onClose} className="text-sm text-stone-400">닫기</button>
      </div>
      {reports.length === 0 ? (
        <p className="text-sm text-stone-400">전보 없음</p>
      ) : (
        <ul className="max-h-[60vh] space-y-2 overflow-y-auto text-sm">
          {reports.map((r) => {
            const lord = lordById(r.lordId);
            const title = STAGE_MAP[r.stageId]?.title ?? r.stageId;
            const when = new Date(r.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' });
            return (
              <li key={r.id} className={cn('rounded-lg border px-3 py-2', r.win ? 'border-emerald-700/50 bg-emerald-950/30' : 'border-red-800/50 bg-red-950/30')}>
                <div className="font-bold">{r.win ? '수비 성공' : '성 피해'} · {lord?.name ?? r.lordId}</div>
                <div className="mt-0.5 text-xs text-stone-400">
                  {title} · Lv.{r.levelBefore}{r.levelBefore !== r.levelAfter ? `→${r.levelAfter}` : ''} · {when}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}

/** 점령한 성의 내정 */
export function DomainPanel({ stageId, castle, now, gold, squads }: {
  stageId: string; castle: Castle; now: number; gold: number; squads: SquadRow[];
}) {
  const collectGold = useGame((s) => s.collectGold);
  const upgradeCastle = useGame((s) => s.upgradeCastle);
  const setGarrison = useGame((s) => s.setGarrison);
  const idx = stageIndex(stageId);
  const income = incomePerHour(idx, castle);
  const stored = accrued(idx, castle, now);
  const cap = Math.floor(income * STORE_CAP_HOURS);
  const max = castle.level >= CASTLE_MAX_LEVEL;
  const cost = upgradeCost(idx, castle.level);
  const guard = castle.garrison?.commander;
  const free = squads.filter((s) => !s.busy);

  return (
    <div className="mt-3 text-xs">
      <div className="mb-1 flex items-baseline justify-between">
        <b className="font-serif text-[13px]">內政 내정</b>
        <span className="tabular font-bold text-red-300">Lv.{castle.level} / {CASTLE_MAX_LEVEL}</span>
      </div>
      <div className="rounded-md bg-[#8a6230]/10 p-2 ring-1 ring-[#8a6230]/30">
        <div className="flex items-center justify-between gap-2">
          <span>수입 <b className="tabular">+{fmt(income)}</b>금/시{castle.garrison && <span className="ml-1 text-[10px] text-[#276347]">수비 +25%</span>}</span>
          <button
            type="button"
            disabled={stored < 1}
            onClick={() => collectGold(stageId)}
            className="tabular flex items-center gap-1 rounded-md bg-[#8e2a22] px-2 py-1 font-bold text-[#fff4d6] disabled:opacity-40"
          >
            <Coins size={12} /> 징수 {fmt(stored)}
          </button>
        </div>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#1b1713]/70">
          <div className="h-full rounded-full bg-[#c4a15a]" style={{ width: `${cap ? Math.min(100, (stored / cap) * 100) : 0}%` }} />
        </div>
        <div className="mt-0.5 text-[10px] opacity-60">상한 {fmt(cap)} · {STORE_CAP_HOURS}시간</div>

        <button
          type="button"
          disabled={max || gold + stored < cost}
          onClick={() => upgradeCastle(stageId)}
          className="mt-2 w-full rounded-md bg-[#8a6230]/20 py-1.5 font-bold ring-1 ring-[#8a6230]/40 disabled:opacity-40"
        >
          {max ? '내정 최대' : `투자 Lv.${castle.level + 1} · ${fmt(cost)}`}
        </button>
      </div>

      <div className="mt-2">
        <div className="mb-1 font-bold">수비 <span className="text-[10px] font-normal opacity-60">+25% · 출정 잠금</span></div>
        <div className="flex flex-wrap gap-1">
          {castle.garrison && (
            <button type="button" onClick={() => setGarrison(stageId, null)} className="rounded-md bg-[#8e2a22]/15 px-2 py-1 font-bold ring-1 ring-[#8e2a22]/50">
              {`${squads.find((s) => s.p.members[0]?.def.id === guard)?.p.name.replace(' 부대', '') ?? '수비'} 해제`}
            </button>
          )}
          {!castle.garrison && free.length === 0 && <span className="opacity-60">부대 없음</span>}
          {!castle.garrison && free.map((s) => (
            <button key={s.idx} type="button" onClick={() => setGarrison(stageId, s.idx)}
              className={cn('rounded-md bg-[#8a6230]/10 px-2 py-1 font-bold ring-1 ring-[#8a6230]/40')}>
              {s.idx + 1}부대 · {s.p.name.replace(' 부대', '')} 배치
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
