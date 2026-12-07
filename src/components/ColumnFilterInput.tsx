import React from 'react';
import { X } from 'lucide-react';

interface ColumnFilterInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel: string;
  align?: 'left' | 'center';
}

export function ColumnFilterInput({
  value,
  onChange,
  placeholder = 'Filter...',
  ariaLabel,
  align = 'left',
}: ColumnFilterInputProps) {
  return (
    <div className="relative w-full">
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={`w-full py-1 px-2 ${value ? 'pr-5' : ''} text-[11px] font-normal rounded-lg border border-[#BDD6E8] bg-white/95 text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#005A9C] focus:bg-white transition-colors ${
          align === 'center' ? 'text-center' : 'text-left'
        }`}
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label={`Hapus ${ariaLabel}`}
          className="absolute right-1 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      )}
    </div>
  );
}
