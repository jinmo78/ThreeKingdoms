// 전장 규칙 표시: 규칙 배지와 부대별 강화·약화 (토벌전 101층부터)
import { Flag, TrendingDown, TrendingUp } from 'lucide-react';
import { FIELD_MAP, fieldGrade, type FieldId } from '../engine/battlefield';
import type { UnitProfile } from '../engine/unit';
import { cn } from './ui';

export function FieldBadge({ id, className }: { id?: FieldId; className?: string }) {
  if (!id) return null;
  const f = FIELD_MAP[id];
  return (
    <span className={cn('field-badge', className)} aria-label={`전장 ${f.name}, ${f.effect}`} title={`전장 ${f.name} · 양군 적용`}>
      <Flag size={13} className="shrink-0" /><span className="shrink-0 opacity-75 land:hidden">전장</span><b className="shrink-0 font-black">{f.name}</b><span className="min-w-0">{f.effect}</span>
    </span>
  );
}

/** 이 전장에서 강해지거나 약해지는 부대 */
export function FieldTag({ p, id, className }: { p: UnitProfile; id?: FieldId; className?: string }) {
  const g = fieldGrade(p, id);
  if (!id || !g) return null;
  const up = g === 'up';
  return (
    <span title={`전장 ${FIELD_MAP[id].name} · ${FIELD_MAP[id].effect}`}
      className={cn('inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-bold',
        up ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-red-500/50 bg-red-500/10 text-red-300', className)}>
      {up ? <TrendingUp size={11} /> : <TrendingDown size={11} />}{up ? '강화' : '약화'}
    </span>
  );
}
