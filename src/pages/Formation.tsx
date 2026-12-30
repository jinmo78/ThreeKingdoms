// 부대 편성 — 상대(원정 스테이지 · 천하 토벌전 · 모의전)를 골라 상성 힌트를 보며 편성
import { useMemo, useState } from 'react';
import { FieldBadge } from '../components/Battlefield';
import { Desk } from '../components/Desk';
import { FormationEditor } from '../components/FormationEditor';
import { TroopAdviceBox } from '../components/Matchup';
import { useLandscape, usePc } from '../components/ui';
import { isUnlocked, STAGES, STAGE_MAP } from '../data/stages';
import { practiceOpponent } from '../engine/aiArmy';
import { conquestFloor } from '../engine/conquest';
import { deployedAvgLevel, enemyUnitsToProfiles } from '../engine/profiles';
import { playerProfiles, useGame } from '../store/gameStore';

export default function Formation() {
  const roster = useGame((s) => s.roster);
  const gear = useGame((s) => s.gear);
  const formation = useGame((s) => s.formation);
  const cleared = useGame((s) => s.cleared);
  const fought = useGame((s) => s.fought);
  const focusStage = useGame((s) => s.focusStage);
  const setFocusStage = useGame((s) => s.setFocusStage);
  const conquestBest = useGame((s) => s.conquestBest);
  const conquestFailFloor = useGame((s) => s.conquestFailFloor);
  const practice = useGame((s) => s.practice);
  const conquestOpen = (cleared['4-3'] ?? 0) > 0;

  // 상대: 여기서 고른 상대 → 마지막으로 본 상대 → 다음에 싸울 상대. 이미 깬 성은 직접 고를 때만 쓴다
  const [picked, setPicked] = useState(false);
  const unlockedStages = STAGES.filter((st) => isUnlocked(st.id, cleared));
  const nextStage = unlockedStages.find((st) => !cleared[st.id]);
  const fallback = nextStage?.id ?? (conquestOpen ? 'conquest' : (unlockedStages[unlockedStages.length - 1] ?? STAGES[0]).id);
  const key =
    focusStage === 'practice' ? 'practice'
      : focusStage === 'conquest' && conquestOpen ? 'conquest'
        : focusStage && STAGE_MAP[focusStage] && isUnlocked(focusStage, cleared) && (picked || !cleared[focusStage]) ? focusStage
          : fallback;

  const avgLevel = useMemo(() => deployedAvgLevel(formation, roster), [formation, roster]);
  const practiceOpp = useMemo(
    () => (key === 'practice' ? practiceOpponent(practice.theme, practice.diff, practice.seed, avgLevel) : null),
    [key, practice, avgLevel],
  );
  const floor = useMemo(() => (key === 'conquest' ? conquestFloor(conquestBest + 1) : null), [key, conquestBest]);
  const enemyUnits = floor?.enemies ?? (key === 'practice' ? practiceOpp!.enemies : STAGE_MAP[key].enemies);
  const rule = floor?.field;
  const enemy = useMemo(() => enemyUnitsToProfiles(enemyUnits), [enemyUnits]);
  const land = useLandscape();
  const pc = usePc();

  const opponent = (
    <label className="flex items-center gap-2 text-xs text-stone-400">
      상대
      <select value={key} onChange={(e) => { setPicked(true); setFocusStage(e.target.value); }}
        className="min-w-0 flex-1 rounded-lg border border-stone-700 bg-stone-900 px-2 py-1.5 text-xs text-stone-200">
        {conquestOpen && <option value="conquest">🏔 천하 토벌전 {conquestBest + 1}층</option>}
        <option value="practice">🎯 모의전 상대 ({practiceOpp?.label ?? '도전 탭 설정'})</option>
        <optgroup label="천하 원정">
          {unlockedStages.map((st) => <option key={st.id} value={st.id}>{st.id} {st.title}{cleared[st.id] ? ' ✓' : ''}</option>)}
        </optgroup>
      </select>
    </label>
  );

  const editor = (
    <FormationEditor
        lead={pc && <div className="w-56">{opponent}</div>}
        enemy={enemy}
        omen={key === 'conquest'}
        rule={rule}
        counter={{
          enemies: enemyUnits,
          unlocked: key === 'practice' || (key === 'conquest' ? conquestFailFloor === conquestBest + 1 : (fought[key] ?? 0) > 0),
          lockedNote: key === 'conquest' ? '이 층에서 1회 패배 후 개방' : key === 'practice' ? undefined : '첫 전투 후 개방',
        }}
      />
  );

  if (pc) return <div className="pc-page">{editor}</div>;

  if (land) {
    return (
      <div className="flex h-full min-h-0 flex-col gap-1 overflow-hidden">
        <div className="flex items-center gap-1.5"><div className="min-w-0 flex-1">{opponent}</div><FieldBadge id={rule} /></div>
        <div className="min-h-0 flex-1 overflow-hidden">{editor}</div>
      </div>
    );
  }

  return (
    <>
      <Desk title="부대 편성" hanja="部隊編成" seal="編制">
        <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="w-full max-w-xs">{opponent}</div>
          <TroopAdviceBox enemy={enemy} mine={playerProfiles(formation, roster, gear)} compact />
        </div>
        {editor}
      </Desk>
    </>
  );
}
