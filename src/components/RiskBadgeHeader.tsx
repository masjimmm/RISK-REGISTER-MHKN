import React from 'react';
import { DocumentMetadata, RiskLevel } from '../types/riskRegister';
import { getRiskLevel } from '../lib/riskEngine';
import { MAYAPADA_LOGO_DATA_URL } from '../assets/mayapadaLogo';

/**
 * Shared 5x5 Hospital Risk Score pill badge styling:
 * Low 1–4 Green, Medium 5–11 Amber, High 12–25 Red.
 */
export function RiskScoreCell({
  score,
  showLevel = true,
  compact = false,
}: {
  score: number | null;
  showLevel?: boolean;
  compact?: boolean;
}) {
  if (score === null || !Number.isFinite(score) || score <= 0) {
    return (
      <span className="inline-flex items-center justify-center rounded-full px-2.5 py-1 text-[11px] font-semibold bg-amber-100 text-amber-900 border border-amber-300/80 whitespace-nowrap">
        Belum
      </span>
    );
  }

  const level: RiskLevel = getRiskLevel(score);
  const styleMap: Record<RiskLevel, string> = {
    Low: 'bg-[#009E49] text-white border-[#007A3D] shadow-xs',
    Medium: 'bg-[#F59E0B] text-slate-950 border-[#D97706] shadow-xs',
    High: 'bg-[#DC2626] text-white border-[#B91C1C] shadow-xs',
  };

  return (
    <span
      className={`inline-flex items-center justify-center gap-1 rounded-full border font-mono tabular-nums leading-none whitespace-nowrap ${
        compact ? 'px-2.5 py-1 text-[11.5px]' : 'px-3 py-1.5 text-xs'
      } ${styleMap[level]}`}
    >
      <strong className="font-bold">{score}</strong>
      {showLevel && (
        <>
          <span aria-hidden="true" className="opacity-75">
            ·
          </span>
          <span className="font-sans text-[10.5px] font-bold tracking-wide">{level}</span>
        </>
      )}
    </span>
  );
}

/**
 * Official Mayapada Hospital Kuningan document header for Web & Landscape PDF.
 * Permanently embeds the official Mayapada Hospital logo on the left with full unit description.
 */
export function SheetDocumentHeader({
  title,
  metadata,
  rightExtra,
}: {
  title: string;
  metadata: DocumentMetadata;
  rightExtra?: React.ReactNode;
}) {
  const unitDescription =
    metadata.unitFullName && !metadata.unitFullName.includes('(')
      ? metadata.unitFullName
      : 'Facility Management Service dan General Affairs';

  return (
    <div className="liquid-glass overflow-hidden print-break-avoid">
      <div className="h-1.5 mayapada-accent-bar" />
      <div className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4 min-w-0">
          <div className="shrink-0 flex items-center">
            <img
              src={MAYAPADA_LOGO_DATA_URL}
              alt="Logo Mayapada Hospital"
              className="h-10 sm:h-11 w-auto object-contain select-none"
            />
          </div>

          <div
            aria-hidden="true"
            className="hidden sm:block w-px self-stretch bg-slate-300/75 my-0.5 shrink-0"
          />

          <div className="min-w-0">
            <div className="text-[11px] font-bold tracking-wider text-[#005A9C] uppercase">
              {metadata.namaInstansi} · Risk Register HSE
            </div>
            <h1 className="mt-0.5 text-lg md:text-xl font-bold text-[#003B63] tracking-tight leading-snug">
              {title}
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-600">
              <span>
                Unit : <strong className="text-slate-800">{metadata.unit}</strong> ·{' '}
                <span>{unitDescription}</span>
              </span>
              <span aria-hidden="true" className="text-slate-300">
                |
              </span>
              <span className="tabular-nums">
                Tahun : <strong className="text-slate-800">{metadata.tahun}</strong>
              </span>
            </div>
          </div>
        </div>

        {rightExtra && <div className="shrink-0">{rightExtra}</div>}
      </div>
    </div>
  );
}
