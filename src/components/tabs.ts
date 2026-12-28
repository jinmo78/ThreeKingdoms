import { BookOpen, Flag, Swords, Target, Users, type LucideIcon } from 'lucide-react';
import type { View } from '../store/gameStore';

/** 메뉴 순서. 세로 아래 탭 · 가로 오른쪽 열 · PC 아래 메뉴가 같이 쓴다 */
export const TABS: { id: View; label: string; icon: LucideIcon }[] = [
  { id: 'campaign', label: '출진', icon: Swords },
  { id: 'formation', label: '편성', icon: Users },
  { id: 'challenge', label: '도전', icon: Target },
  { id: 'recruit', label: '등용', icon: Flag },
  { id: 'roster', label: '장수록', icon: BookOpen },
];
