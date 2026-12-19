import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  RefreshCw,
  Scale,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  ComputedHospitalRisk,
  HospitalRiskRow,
  RatingScale,
  RiskCategory,
  RiskGroup,
} from '../types/riskRegister';
import {
  DecisionCalibrationResult,
  requestDecisionCalibration,
} from '../lib/aiClient';
import { getRiskLevel } from '../lib/riskEngine';

interface DecisionAuditModalProps {
  open: boolean;
  risk: ComputedHospitalRisk | null;
  isAdmin: boolean;
  onClose: () => void;
  onApplyRecommendation: (
    uid: string,
    patch: Partial<
      Pick<
        HospitalRiskRow,
        'riskCategory' | 'riskGroup' | 'severity' | 'likelihood' | 'isPriority'
      >
    >
  ) => void;
  onRequireAdmin: () => void;
}

// Badge/keterangan kecil di kanan atas kartu: sengaja tetap kecil (11px)
// agar kalimat isi kartu tetap rapi satu baris.
const smallBadgeStyle: React.CSSProperties = { fontSize: 11, lineHeight: '16px' };

function pctLabel(prob: number): string {
  return `${Math.round(Math.max(0, Math.min(1, prob)) * 100)}%`;
}

export function DecisionAuditModal({
  open,
  risk,
  isAdmin,
  onClose,
  onApplyRecommendation,
  onRequireAdmin,
}: DecisionAuditModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DecisionCalibrationResult | null>(null);

  const runCalibration = async (target: ComputedHospitalRisk) => {
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const data = await requestDecisionCalibration({
        risk: target.risk,
        penyebab: target.penyebab,
        impactDescription: target.impactDescription,
        mitigationPlan: target.mitigationPlan,
        riskOwner: target.riskOwner,
        currentCategory: target.riskCategory,
        currentGroup: target.riskGroup,
        currentSeverity: target.severity,
        currentLikelihood: target.likelihood,
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan kalibrasi keputusan AI.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !risk) return;
    void runCalibration(risk);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, risk, onClose]);

  if (!open || !risk) return null;

  const topCategories = result
    ? Object.entries(result.riskCategory.probabilities)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
    : [];

  const topGroups = result
    ? Object.entries(result.riskGroup.probabilities)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
    : [];

  const handleApply = () => {
    if (!result) return;
    if (!isAdmin) {
      onRequireAdmin();
      return;
    }
    onApplyRecommendation(risk.uid, {
      riskCategory: result.riskCategory.recommended as RiskCategory,
      riskGroup: result.riskGroup.recommended as RiskGroup,
      severity: result.severity.recommended as RatingScale,
      likelihood: result.likelihood.recommended as RatingScale,
      isPriority: result.isPriority.recommended,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#003B63]/35 backdrop-blur-sm animate-ios-in no-print">
      <div className="fixed inset-0" aria-hidden="true" onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="decision-audit-title"
        className="relative z-10 w-full max-w-3xl liquid-glass-strong overflow-hidden max-h-[92dvh] flex flex-col"
      >
        <div className="h-1.5 mayapada-accent-bar shrink-0" />

        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200/75 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-gradient-to-br from-[#003B63] to-[#005A9C] text-white flex items-center justify-center shadow-sm shrink-0">
              <Scale className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 id="decision-audit-title" className="text-base font-bold text-[#003B63] truncate">
                Kalibrasi Skor &amp; Klasifikasi Risiko
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                Penilaian terkalibrasi berbasis rubrik Matriks 5×5 &amp; pilar MFK Rumah Sakit
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal kalibrasi"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto ehs-scroll text-xs">
          {/* Selected Risk Context Card */}
          <div className="liquid-glass-inner p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] font-bold text-[#005A9C] uppercase tracking-wide">
                {risk.riskGroup} · {risk.riskCategory}
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-600">
                <span>Skor Saat Ini:</span>
                <span className="font-mono font-bold text-[#003B63] whitespace-nowrap">
                  S {risk.severity} × L {risk.likelihood} = {risk.inherentRisk}
                </span>
              </div>
            </div>
            <div className="text-xs font-semibold text-slate-900 leading-snug">{risk.risk}</div>
          </div>

          {/* Loading */}
          {loading && (
            <div className="liquid-glass-inner p-8 flex flex-col items-center justify-center gap-3 text-center">
              <Loader2 className="w-7 h-7 text-[#005A9C] animate-spin" />
              <div>
                <div className="font-bold text-[#003B63]">Menghitung Kalibrasi Keputusan...</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Mengevaluasi probabilitas Risk Priority, Category, Risk Group, Severity, dan
                  Likelihood
                </div>
              </div>
            </div>
          )}

          {/* Error */}
          {error && !loading && (
            <div className="rounded-xl bg-red-50/95 border border-red-200 p-4 space-y-3">
              <div className="flex items-start gap-2.5 text-red-800">
                <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                <div>{error}</div>
              </div>
              <button
                type="button"
                onClick={() => void runCalibration(risk)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-red-200 text-red-700 font-semibold hover:bg-red-50 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Coba Ulang</span>
              </button>
            </div>
          )}

          {/* Calibrated Result */}
          {result && !loading && (
            <div className="space-y-4">
              {/* Row 1: Priority Decision + Projected Score */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
                <div className="liquid-glass-inner p-4 space-y-3 h-full">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-bold text-[#003B63] flex items-center gap-1.5 whitespace-nowrap">
                      <ShieldAlert className="w-3.5 h-3.5 text-[#005A9C] shrink-0" />
                      Status Risk Priority
                    </span>
                    <span
                      style={smallBadgeStyle}
                      className={`px-2 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0 ${
                        result.isPriority.recommended
                          ? 'bg-amber-100 text-amber-900 border border-amber-300'
                          : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {result.isPriority.recommended ? 'Prioritas' : 'Non-Prioritas'}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-slate-700 whitespace-nowrap">
                      Probabilitas Prioritas:{' '}
                      <strong className="text-[#003B63] tabular-nums">
                        {pctLabel(result.isPriority.probability)}
                      </strong>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#005A9C] to-[#009E49]"
                        style={{ width: pctLabel(result.isPriority.probability) }}
                      />
                    </div>
                    <div className="text-slate-500 whitespace-nowrap">
                      Keyakinan model:{' '}
                      <span className="tabular-nums">{pctLabel(result.isPriority.confidence)}</span>
                    </div>
                  </div>
                </div>

                <div className="liquid-glass-inner p-4 space-y-3 h-full">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-bold text-[#003B63] whitespace-nowrap">
                      Proyeksi Inherent Risk
                    </span>
                    <span
                      style={smallBadgeStyle}
                      className={`px-2 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0 tabular-nums ${
                        getRiskLevel(result.projectedInherentRisk) === 'High'
                          ? 'bg-red-600 text-white'
                          : getRiskLevel(result.projectedInherentRisk) === 'Moderate'
                            ? 'bg-amber-400 text-amber-950'
                            : 'bg-[#009E49] text-white'
                      }`}
                    >
                      {result.projectedInherentRisk} · {getRiskLevel(result.projectedInherentRisk)}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-slate-700 whitespace-nowrap tabular-nums">
                      Severity {result.severity.recommended} × Likelihood{' '}
                      {result.likelihood.recommended} ={' '}
                      <strong className="text-[#003B63]">{result.projectedInherentRisk}</strong>
                    </div>
                    <div className="text-slate-500 whitespace-nowrap">
                      Tingkat risiko:{' '}
                      <strong className="text-[#003B63]">
                        {getRiskLevel(result.projectedInherentRisk)}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Row 2: Severity & Likelihood Rubric Distributions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
                <div className="liquid-glass-inner p-4 space-y-3 h-full">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-bold text-[#003B63] whitespace-nowrap">Rubrik Severity 1–5</span>
                    <span
                      style={smallBadgeStyle}
                      className="px-2 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0 tabular-nums bg-slate-100 border border-slate-200 text-[#005A9C] max-w-[58%] truncate"
                    >
                      Rek. {result.severity.recommended}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {[1, 2, 3, 4, 5].map((lvl, idx) => {
                      const p = result.severity.probabilities[idx] ?? 0;
                      const isBest = lvl === result.severity.recommended;
                      return (
                        <div key={lvl} className="flex items-center gap-2.5 text-[11px]">
                          <span
                            className={`w-14 shrink-0 whitespace-nowrap font-mono tabular-nums ${
                              isBest ? 'font-bold text-[#003B63]' : 'text-slate-500'
                            }`}
                          >
                            Lvl {lvl}
                          </span>
                          <div className="flex-1 h-2 rounded-full bg-slate-200/80 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                isBest ? 'bg-[#005A9C]' : 'bg-[#7BB3D9]'
                              }`}
                              style={{ width: pctLabel(p) }}
                            />
                          </div>
                          <span className="w-10 shrink-0 text-right font-mono text-slate-600 tabular-nums">
                            {pctLabel(p)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="liquid-glass-inner p-4 space-y-3 h-full">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-bold text-[#003B63] whitespace-nowrap">Rubrik Likelihood 1–5</span>
                    <span
                      style={smallBadgeStyle}
                      className="px-2 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0 tabular-nums bg-slate-100 border border-slate-200 text-[#009E49] max-w-[58%] truncate"
                    >
                      Rek. {result.likelihood.recommended}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {[1, 2, 3, 4, 5].map((lvl, idx) => {
                      const p = result.likelihood.probabilities[idx] ?? 0;
                      const isBest = lvl === result.likelihood.recommended;
                      return (
                        <div key={lvl} className="flex items-center gap-2.5 text-[11px]">
                          <span
                            className={`w-14 shrink-0 whitespace-nowrap font-mono tabular-nums ${
                              isBest ? 'font-bold text-[#003B63]' : 'text-slate-500'
                            }`}
                          >
                            Lvl {lvl}
                          </span>
                          <div className="flex-1 h-2 rounded-full bg-slate-200/80 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                isBest ? 'bg-[#009E49]' : 'bg-[#7ED4A6]'
                              }`}
                              style={{ width: pctLabel(p) }}
                            />
                          </div>
                          <span className="w-10 shrink-0 text-right font-mono text-slate-600 tabular-nums">
                            {pctLabel(p)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Row 3: Category & MFK Risk Group Classification */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-stretch">
                <div className="liquid-glass-inner p-4 space-y-2.5 h-full">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-bold text-[#003B63] whitespace-nowrap">Risk Category</span>
                    <span
                      style={smallBadgeStyle}
                      className="px-2 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0 bg-slate-100 border border-slate-200 text-[#005A9C] max-w-[58%] truncate"
                    >
                      {result.riskCategory.recommended}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {topCategories.map(([label, prob]) => (
                      <div key={label} className="flex items-center justify-between gap-3 text-[11px]">
                        <span className="text-slate-700 truncate pr-2">{label}</span>
                        <span className="font-mono font-semibold text-slate-600 tabular-nums shrink-0">
                          {pctLabel(prob)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="liquid-glass-inner p-4 space-y-2.5 h-full">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-bold text-[#003B63] whitespace-nowrap">Risk Group MFK</span>
                    <span
                      style={smallBadgeStyle}
                      className="px-2 py-0.5 rounded-full font-bold whitespace-nowrap shrink-0 bg-slate-100 border border-slate-200 text-[#009E49] max-w-[58%] truncate"
                    >
                      {result.riskGroup.recommended}
                    </span>
                  </div>
                  <div className="space-y-1">
                    {topGroups.map(([label, prob]) => (
                      <div key={label} className="flex items-center justify-between gap-3 text-[11px]">
                        <span className="text-slate-700 truncate pr-2">{label}</span>
                        <span className="font-mono font-semibold text-slate-600 tabular-nums shrink-0">
                          {pctLabel(prob)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200/75 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void runCalibration(risk)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Hitung Ulang</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              Tutup
            </button>
            {result && (
              <button
                type="button"
                onClick={handleApply}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold shadow-sm cursor-pointer whitespace-nowrap ${
                  isAdmin
                    ? 'bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white hover:opacity-95'
                    : 'bg-white border border-slate-300 text-slate-500 hover:text-[#003B63]'
                }`}
              >
                {isAdmin ? (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
                <span>Terapkan Rekomendasi</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
