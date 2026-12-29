import { freshSave, saveSignature, type SaveData } from '../store/saveData';

export type SyncDecision = 'upload' | 'same' | 'download' | 'conflict';

/** 이 기기와 클라우드가 마지막으로 같았던 시점. 그 뒤로 어느 쪽이 바뀌었는지 가린다. */
export interface SyncBase {
  uid: string;
  updatedAt: number;
  /** progressSignature 값 */
  signature: string;
}

export interface RemoteSave {
  save: SaveData;
  updatedAt: number;
}

/**
 * 플레이로 바뀐 것만 비교하는 시그니처. 켜 두기만 해도 바뀌는 항목(부상 회복 · 일일 무료 지급 · 군주 위협)을
 * 빼지 않으면, 접속만 한 기기가 '진행이 있다'고 보여 매번 충돌로 묻게 된다.
 * 이 항목들이 플레이로 바뀔 때는 전투 횟수 · 누적 등용 · 전보처럼 남는 항목이 함께 바뀐다.
 * 인연패도 같은 까닭으로 뺀다(늘면 누적 등용, 줄면 ★이 바뀐다). 넣으면 v18로 올린 기기가 소급분 때문에 '진행이 있다'고 보인다.
 */
export function progressSignature(s: SaveData): string {
  return saveSignature({ ...s, wounds: {}, freePulls: 0, freeGrantDay: '', threats: [], lastThreatAt: 0, bondTokens: undefined as unknown as number });
}

function untouched(s: SaveData): boolean {
  return !s.started || progressSignature(s) === progressSignature(freshSave());
}

/** 클라우드 문서와 이 기기 기록을 어떻게 맞출지. 네트워크와 무관한 판단만 둔다. */
export function decideSync(local: SaveData, remote: RemoteSave | null, base: SyncBase | null): SyncDecision {
  if (!remote) return 'upload';
  if (saveSignature(local) === saveSignature(remote.save)) return 'same';
  // 시작 직후의 기록으로 클라우드의 진행을 덮어쓰지 않는다
  if (untouched(local)) return 'download';
  const mine = progressSignature(local);
  if (base) {
    // 한쪽만 바뀌었으면 묻지 않고 바뀐 쪽을 따른다
    if (remote.updatedAt === base.updatedAt) return 'upload';
    if (mine === base.signature) return 'download';
  }
  if (mine === progressSignature(remote.save)) return 'download';
  // 클라우드가 빈 기록이면 잃을 것이 없다
  if (untouched(remote.save)) return 'upload';
  return 'conflict';
}
