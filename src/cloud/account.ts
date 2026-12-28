import { create } from 'zustand';
import type { SaveData } from '../store/saveData';

export interface CloudUser {
  uid: string;
  anonymous: boolean;
  email: string | null;
  name: string | null;
}

export interface SaveConflict {
  local: SaveData;
  remote: SaveData;
  remoteAt: number;
}

export type CloudPhase = 'off' | 'booting' | 'signed-out' | 'syncing' | 'ready' | 'error';

interface CloudAccount {
  configured: boolean;
  phase: CloudPhase;
  user: CloudUser | null;
  notice: string;
  /** notice가 실패 알림인지 (첫 화면에는 실패만 보여 준다) */
  failed: boolean;
  conflict: SaveConflict | null;
  busy: boolean;
}

export const useCloud = create<CloudAccount>(() => ({
  configured: false,
  phase: 'off',
  user: null,
  notice: '',
  failed: false,
  conflict: null,
  busy: false,
}));
