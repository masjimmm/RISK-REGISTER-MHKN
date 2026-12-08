import React from 'react';
import { RiskLevel } from '../types/riskRegister';

interface RiskLevelFilterPillsProps {
  value: RiskLevel | 'ALL';
  onChange: (level: RiskLevel | 'ALL') => void;
  counts?: {
    all: number;
    high: number;
    medium: number;
    low: number;
  };
}

export function RiskLevelFilterPills({
  value,
  onChange,
  counts,
}: RiskLevelFilterPillsProps) {
  const buttons: Array<{
    id: RiskLevel | 'ALL';
    label: string;
    count?: number;
    activeClass: string;
    inactiveClass: string;
    badgeActive: string;
    badgeInactive: string;
  }> = [
    {
      id: 'ALL',
      label: 'Semua',
      count: counts?.all,
      activeClass: 'bg-[#005A9C] text-white border-[#005A9C] shadow-sm shadow-[#005A9C]/25',
      inactiveClass:
        'bg-white/85 text-[#003B63] border-[#C6DCEB] hover:bg-white hover:border-[#005A9C]',
      badgeActive: 'bg-white/20 text-white',
      badgeInactive: 'bg-[#E6F1F8] text-[#005A9C]',
    },
    {
      id: 'High',
      label: 'High',
      count: counts?.high,
      activeClass: 'bg-[#DC2626] text-white border-[#DC2626] shadow-sm shadow-[#DC2626]/30',
      inactiveClass:
        'bg-[#FEE2E2]/80 text-[#B91C1C] border-[#FCA5A5] hover:bg-[#FEE2E2] hover:border-[#DC2626]',
      badgeActive: 'bg-white/25 text-white',
      badgeInactive: 'bg-white/80 text-[#B91C1C]',
    },
    {
      id: 'Moderate',
      label: 'Moderate',
      count: counts?.medium,
      activeClass: 'bg-[#F59E0B] text-slate-950 border-[#D97706] shadow-sm shadow-[#F59E0B]/30',
      inactiveClass:
        'bg-[#FEF3C7]/85 text-[#B45309] border-[#FCD34D] hover:bg-[#FEF3C7] hover:border-[#F59E0B]',
      badgeActive: 'bg-slate-950/15 text-slate-950',
      badgeInactive: 'bg-white/85 text-[#B45309]',
    },
    {
      id: 'Low',
      label: 'Low',
      count: counts?.low,
      activeClass: 'bg-[#009E49] text-white border-[#009E49] shadow-sm shadow-[#009E49]/30',
      inactiveClass:
        'bg-[#DCFCE7]/85 text-[#15803D] border-[#86EFAC] hover:bg-[#DCFCE7] hover:border-[#009E49]',
      badgeActive: 'bg-white/25 text-white',
      badgeInactive: 'bg-white/85 text-[#15803D]',
    },
  ];

  return (
    <div
      role="group"
      aria-label="Filter Tingkat Risiko"
      className="inline-flex flex-wrap items-center gap-1.5"
    >
      {buttons.map((btn) => {
        const active = value === btn.id;
        return (
          <button
            key={btn.id}
            type="button"
            onClick={() => onChange(btn.id)}
            aria-pressed={active}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-bold transition-all duration-200 whitespace-nowrap cursor-pointer ${
              active ? btn.activeClass : btn.inactiveClass
            }`}
          >
            <span>{btn.label}</span>
            {typeof btn.count === 'number' && (
              <span
                className={`px-1.5 py-0.5 rounded-full font-mono text-[10.5px] leading-none tabular-nums ${
                  active ? btn.badgeActive : btn.badgeInactive
                }`}
              >
                {btn.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
