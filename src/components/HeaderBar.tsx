import React from 'react';
import { CalendarPlus } from 'lucide-react';
import { formatBaht } from '../hooks/useGameStore';
import { PWAInstallButton } from './PWAInstallButton';

interface HeaderBarProps {
  baht: number;
  day: number;
  socialClassLabel: string;
  onAdvanceDay: () => void;
  overWebGL?: boolean;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  baht,
  day,
  socialClassLabel,
  onAdvanceDay,
  overWebGL = false,
}) => {
  return (
    <header
      className={`sticky top-0 z-30 border-b border-white/75 ${
        overWebGL
          ? 'bg-white/78 shadow-[0_6px_22px_-12px_rgba(10,48,56,0.2)]'
          : 'bg-[#F4F8F9]/92 shadow-[0_1px_0_rgba(15,23,42,0.06)]'
      }`}
    >
      <div className="mx-auto flex h-13 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        {/* Zone 1: Single text wordmark */}
        <span className="text-base font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 sm:text-lg">
          Sawasdee
        </span>

        {/* Zone 2: Clean unboxed live metadata */}
        <div className="flex min-w-0 items-center gap-2 text-xs text-slate-600 sm:text-sm whitespace-nowrap">
          <span className="font-mono-num font-semibold text-slate-900">{formatBaht(baht)}</span>
          <span aria-hidden="true" className="hidden text-slate-300 sm:inline">
            ·
          </span>
          <span className="hidden truncate text-slate-600 sm:inline">{socialClassLabel}</span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span className="font-mono-num text-slate-600">Día {day}</span>
        </div>

        {/* Zone 3: Single primary action + install trigger when available */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onAdvanceDay}
            className="tap-spring inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#0B6E69] px-3 text-xs font-semibold text-white hover:bg-[#095955] whitespace-nowrap shrink-0"
          >
            <CalendarPlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Siguiente día</span>
            <span className="sm:hidden">Día +1</span>
          </button>
        </div>
      </div>
    </header>
  );
};
