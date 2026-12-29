// 천하 유람 자료 — 시작 부대 · 보물 · 사건 · 마지막 적
import type { Faction, Troop } from '../types';

export interface StartPack { id: string; name: string; members: [string, string, string]; relic: string }

/** 셋 중 하나를 골라 시작한다. 첫 장수가 주장 */
export const START_PACKS: StartPack[] = [
  { id: 'heirs', name: '선대의 뜻', members: ['guanxing', 'zhangbao_s', 'wangping'], relic: 'twin' },
  { id: 'cavalry', name: '서량의 말발굽', members: ['madeng', 'madai', 'hansui'], relic: 'redhare' },
  { id: 'brains', name: '붓과 칼', members: ['xunyou', 'chengyu', 'yuejin'], relic: 'fan' },
  { id: 'river', name: '장강의 사내들', members: ['taishici', 'lingtong', 'dingfeng'], relic: 'chain' },
  { id: 'yellow', name: '누런 하늘', members: ['zhangjiao', 'zhangbao', 'zhangliang'], relic: 'militia' },
  { id: 'guards', name: '맨주먹 호위', members: ['xuchu', 'zhoutai', 'huaxiong'], relic: 'halberd' },
  { id: 'veterans', name: '백발의 창', members: ['huanggai', 'chengpu', 'yanyan'], relic: 'bitter' },
  { id: 'hebei', name: '하북의 칼날', members: ['yanliang', 'wenchou', 'jushou'], relic: 'formation' },
];

export interface RelicDef { id: string; name: string; emoji: string; desc: string }

/** 효과 계산은 engine/journey.ts의 applyRelics */
export const RELICS: RelicDef[] = [
  { id: 'twin', name: '쌍고검', emoji: '⚔️', desc: '발동한 인연 1개마다 공격·지력 +12%' },
  { id: 'redhare', name: '적토마', emoji: '🐎', desc: '기병 1명마다 속도 +6%' },
  { id: 'fan', name: '백우선', emoji: '🪶', desc: '지력 85 이상 1명마다 전법 발동 +7%' },
  { id: 'chain', name: '연환선', emoji: '⛓️', desc: '연쇄 확률 +30%' },
  { id: 'militia', name: '의병 깃발', emoji: '🚩', desc: 'R 장수 1명마다 전투력 +9%' },
  { id: 'halberd', name: '방천화극', emoji: '🔱', desc: '일반 공격 피해 +60%' },
  { id: 'bitter', name: '고육계', emoji: '🩸', desc: '병력 70% 이하로 싸우면 공격·지력 +50%' },
  { id: 'formation', name: '팔진도', emoji: '🧭', desc: '주장과 같은 병과 1명마다 병력·방어 +6%' },
  { id: 'seal', name: '전국옥새', emoji: '🟡', desc: '네 세력이 모두 있으면 전투력 +45%' },
  { id: 'medicine', name: '청낭서', emoji: '🌿', desc: '이길 때마다 병력 +15%' },
  { id: 'star', name: '칠성검', emoji: '🗡️', desc: '항상 먼저 행동 · 공격 +10%' },
  { id: 'rattan', name: '등갑', emoji: '🛡️', desc: '병력 +40% · 속도 -8%' },
  { id: 'poison', name: '독주', emoji: '🍶', desc: '전법 위력 +60% · 싸울 때마다 병력 -8%' },
  { id: 'rice', name: '오두미', emoji: '🍚', desc: '장수를 얻을 때마다 병력 +20%' },
  { id: 'manual', name: '맹덕신서', emoji: '📜', desc: '참모 지력 90 이상이면 전법 위력 +45%' },
  { id: 'lone', name: '단기필마', emoji: '🌙', desc: '빈자리 1칸마다 전투력 +22%' },
];
export const RELIC_MAP: Record<string, RelicDef> = Object.fromEntries(RELICS.map((r) => [r.id, r]));

/** 사건 선택의 결과. 값은 병력 비율(0~1) 기준 */
export interface EventEffect {
  hp?: number;
  level?: number;
  /** 보물 3개 중 하나 고르기 */
  relic?: boolean;
  /** 장수 3명 중 하나 고르기 */
  draft?: 'any' | 'great' | 'wise';
  /** 주장이 아닌 장수 중 가장 약한 한 명이 떠난다 */
  lose?: boolean;
  /** 다음 전투의 적 시작 병력 비율 */
  nextFoe?: number;
  reroll?: number;
}
export interface EventChoice { label: string; note: string; effect?: EventEffect; gamble?: { chance: number; win: EventEffect; lose: EventEffect } }
export interface EventDef { id: string; title: string; emoji: string; text: string; choices: EventChoice[] }

export const EVENTS: EventDef[] = [
  { id: 'huatuo', title: '떠돌이 의원', emoji: '🌿', text: '약초 냄새가 나는 노인이 부상병을 살핀다.', choices: [
    { label: '치료를 맡긴다', note: '병력 +45%', effect: { hp: 0.45 } },
    { label: '비방을 청한다', note: '보물 1개 · 병력 -10%', effect: { relic: true, hp: -0.1 } } ] },
  { id: 'dice', title: '주막의 노름판', emoji: '🎲', text: '애꾸눈 사내가 보따리를 걸고 주사위를 흔든다.', choices: [
    { label: '크게 건다', note: '절반: 보물 1개 / 절반: 병력 -25%', gamble: { chance: 0.5, win: { relic: true }, lose: { hp: -0.25 } } },
    { label: '구경만 한다', note: '병력 +10%', effect: { hp: 0.1 } } ] },
  { id: 'merchant', title: '피 묻은 상인', emoji: '🐪', text: '“군량을 나눠 주면 귀한 걸 드리지.”', choices: [
    { label: '군량을 내준다', note: '보물 1개 · 병력 -20%', effect: { relic: true, hp: -0.2 } },
    { label: '돌려보낸다', note: '변화 없음', effect: {} } ] },
  { id: 'oath', title: '낡은 사당', emoji: '🕯️', text: '한 사람이 남아 불씨를 지켜야 한다.', choices: [
    { label: '한 명을 남긴다', note: '장수 1명 이별 · 전원 Lv +4', effect: { lose: true, level: 4 } },
    { label: '향만 피운다', note: '전원 Lv +1', effect: { level: 1 } } ] },
  { id: 'hermit', title: '초가집의 선비', emoji: '🛖', text: '문밖에 눈이 쌓이도록 기척이 없다.', choices: [
    { label: '세 번 찾아간다', note: '지략가 영입 · 병력 -12%', effect: { draft: 'wise', hp: -0.12 } },
    { label: '글만 얻어 온다', note: '전원 Lv +2', effect: { level: 2 } } ] },
  { id: 'night', title: '잠든 적진', emoji: '🌘', text: '횃불이 꺼졌다. 보초는 둘뿐.', choices: [
    { label: '야습한다', note: '다음 적 병력 -35% · 병력 -10%', effect: { nextFoe: 0.65, hp: -0.1 } },
    { label: '우리도 잔다', note: '병력 +20%', effect: { hp: 0.2 } } ] },
  { id: 'duel', title: '다리 위의 무장', emoji: '🌉', text: '“나를 꺾으면 따르겠다!”', choices: [
    { label: '일기토를 받는다', note: '60%: 뛰어난 장수 영입 / 40%: 병력 -25%', gamble: { chance: 0.6, win: { draft: 'great' }, lose: { hp: -0.25 } } },
    { label: '돌아서 간다', note: '병력 -5%', effect: { hp: -0.05 } } ] },
  { id: 'refugees', title: '피난민 행렬', emoji: '👣', text: '젊은이 몇이 창을 달라고 한다.', choices: [
    { label: '받아들인다', note: '장수 영입', effect: { draft: 'any' } },
    { label: '길을 묻는다', note: '다시 뽑기 +2', effect: { reroll: 2 } } ] },
];
export const EVENT_MAP: Record<string, EventDef> = Object.fromEntries(EVENTS.map((e) => [e.id, e]));

/** 마지막 적. 시작할 때 정해져 처음부터 보인다 */
export const BOSSES: { id: string; name: string; members: string[] }[] = [
  { id: 'lubu', name: '비장 여포', members: ['lubu', 'gaoshun', 'zhangliao', 'chengong', 'dongzhuo', 'diaochan'] },
  { id: 'caocao', name: '위왕 조조', members: ['caocao', 'xiahoudun', 'xiahouyuan', 'guojia', 'caoren', 'caohong'] },
  { id: 'luxun', name: '대도독 육손', members: ['luxun', 'lumeng', 'ganning', 'zhouyu', 'lusu', 'xusheng'] },
  { id: 'dengai', name: '음평의 등애', members: ['dengai', 'zhonghui', 'xuhuang', 'simayi', 'yujin', 'lidian'] },
];

export type RewardTag = `f:${Faction}` | `t:${Troop}` | 'bond' | 'relic' | 'train';
