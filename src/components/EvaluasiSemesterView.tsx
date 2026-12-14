import React, { useEffect, useMemo, useState } from 'react';
import {
  ComputedHospitalRisk,
  DocumentMetadata,
  EvalRatingScale,
} from '../types/riskRegister';
import { clampEvalScale, getRiskLevel } from '../lib/riskEngine';
import { SheetDocumentHeader } from './RiskBadgeHeader';
import { EvalSem1AllView } from './EvalSem1AllView';
import { EvalSem1PriorityView } from './EvalSem1PriorityView';

export interface EvaluasiSemesterViewProps {
  metadata: DocumentMetadata;
  risks: ComputedHospitalRisk[];
  isAdmin: boolean;
  presetScope?: 'all' | 'priority';
  presetStatus?: 'ALL' | 'EVALUATED' | 'PENDING';
  presetNonce?: number;
  onUpdateEvalSemester: (
    uid: string,
    semester: 1 | 2,
    patch: {
      implementationSem1?: string;
      evalSeveritySem1?: EvalRatingScale;
      evalLikelihoodSem1?: EvalRatingScale;
    }
  ) => void;
  onEditRisk?: (row: ComputedHospitalRisk) => void;
  onRequireAdmin: () => void;
  readOnlyLabel?: string;
}

/**
 * Projects each ComputedHospitalRisk to display its exact Semester 1 or Semester 2 evaluation values
 * while preserving the underlying accumulated metrics and evidence counts.
 */
export function projectRisksForSemester(
  risks: ComputedHospitalRisk[],
  semester: 1 | 2
): {
  projected: ComputedHospitalRisk[];
  accumulatedRpnMap: Map<string, number>;
  sem1EvaluatedCount: number;
  sem2EvaluatedCount: number;
} {
  const accumulatedRpnMap = new Map<string, number>();
  let sem1EvaluatedCount = 0;
  let sem2EvaluatedCount = 0;

  const projected = risks.map((r) => {
    const entries = Array.isArray(r.semesterEvaluations) ? r.semesterEvaluations : [];
    const sem1Entry = entries[0];
    const sem2Entry = entries[1];

    const sem1Sev = sem1Entry
      ? clampEvalScale(sem1Entry.residualSeverity)
      : clampEvalScale(r.evalSeveritySem1);
    const sem1Lik = sem1Entry
      ? clampEvalScale(sem1Entry.residualLikelihood)
      : clampEvalScale(r.evalLikelihoodSem1);
    const sem1Impl = sem1Entry ? sem1Entry.implementation : r.implementationSem1;

    const sem2Sev = sem2Entry ? clampEvalScale(sem2Entry.residualSeverity) : 0;
    const sem2Lik = sem2Entry ? clampEvalScale(sem2Entry.residualLikelihood) : 0;
    const sem2Impl = sem2Entry ? sem2Entry.implementation : '';

    if (sem1Sev >= 1 && sem1Lik >= 1) sem1EvaluatedCount += 1;
    if (sem2Sev >= 1 && sem2Lik >= 1) sem2EvaluatedCount += 1;

    if (r.evaluatedPeriodCount > 1 && r.achievementRpnSem1 !== null) {
      accumulatedRpnMap.set(r.uid, r.achievementRpnSem1);
    }

    const activeSev = semester === 1 ? sem1Sev : sem2Sev;
    const activeLik = semester === 1 ? sem1Lik : sem2Lik;
    const activeImpl = semester === 1 ? sem1Impl : sem2Impl;
    const isEvaluated = activeSev >= 1 && activeLik >= 1;
    const residualRiskScore = isEvaluated ? activeSev * activeLik : null;
    const residualLevel = residualRiskScore !== null ? getRiskLevel(residualRiskScore) : null;
    const achievementRpn =
      residualRiskScore !== null && r.inherentRisk > 0
        ? (r.inherentRisk - residualRiskScore) / r.inherentRisk
        : null;

    let statusPerubahan: ComputedHospitalRisk['statusPerubahan'] = 'Belum Dievaluasi';
    if (residualRiskScore !== null) {
      if (residualRiskScore < r.inherentRisk) statusPerubahan = 'Turun';
      else if (residualRiskScore > r.inherentRisk) statusPerubahan = 'Naik';
      else statusPerubahan = 'Tetap';
    }

    return {
      ...r,
      implementationSem1: activeImpl,
      evalSeveritySem1: activeSev,
      evalLikelihoodSem1: activeLik,
      isEvaluatedSem1: isEvaluated,
      residualRiskScore,
      residualLevel,
      achievementRpnSem1: achievementRpn,
      statusPerubahan,
    };
  });

  return { projected, accumulatedRpnMap, sem1EvaluatedCount, sem2EvaluatedCount };
}

export function EvaluasiSemesterView({
  metadata,
  risks,
  isAdmin,
  presetScope,
  presetStatus,
  presetNonce,
  onUpdateEvalSemester,
  onEditRisk,
  onRequireAdmin,
  readOnlyLabel,
}: EvaluasiSemesterViewProps) {
  const [semester, setSemester] = useState<1 | 2>(1);
  const [scope, setScope] = useState<'all' | 'priority'>(presetScope ?? 'all');

  useEffect(() => {
    if (!presetNonce) return;
    if (presetScope) {
      setScope(presetScope);
    }
  }, [presetScope, presetNonce]);

  const originalRiskMap = useMemo(() => {
    const map = new Map<string, ComputedHospitalRisk>();
    risks.forEach((r) => map.set(r.uid, r));
    return map;
  }, [risks]);

  const { projected, accumulatedRpnMap, sem1EvaluatedCount, sem2EvaluatedCount } = useMemo(
    () => projectRisksForSemester(risks, semester),
    [risks, semester]
  );

  const handleEditOriginal = (row: ComputedHospitalRisk) => {
    if (!onEditRisk) return;
    onEditRisk(originalRiskMap.get(row.uid) ?? row);
  };

  const titleLabel =
    scope === 'all'
      ? `EVALUASI SEMESTER ${semester} RISK ALL TAHUN ${metadata.tahun}`
      : `EVALUASI SEMESTER ${semester} RISK PRIORITY TAHUN ${metadata.tahun}`;

  return (
    <div className="space-y-4 animate-ios-in">
      <SheetDocumentHeader title={titleLabel} metadata={metadata} />

      {/* Unified Top-Right Switcher Bar (matching ConsolidatedRiskView segmented pill controls) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-600">
          Monitoring &amp; Evaluasi berkala per 6 bulan (Semester 1 &amp; Semester 2) · Akumulasi
          Achievement RPN otomatis.
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Semester 1 / Semester 2 Switcher */}
          <div
            role="group"
            aria-label="Pilih Periode Semester"
            className="inline-flex items-center p-1 rounded-xl bg-white/75 border border-[#C6DCEB]"
          >
            <button
              type="button"
              onClick={() => setSemester(1)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                semester === 1
                  ? 'bg-[#007A3D] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#003B63]'
              }`}
            >
              <span>Semester 1</span>
              <span
                className={`font-mono text-[10.5px] px-1.5 py-0.5 rounded-md tabular-nums ${
                  semester === 1 ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {sem1EvaluatedCount}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setSemester(2)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                semester === 2
                  ? 'bg-[#007A3D] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#003B63]'
              }`}
            >
              <span>Semester 2</span>
              <span
                className={`font-mono text-[10.5px] px-1.5 py-0.5 rounded-md tabular-nums ${
                  semester === 2 ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {sem2EvaluatedCount}
              </span>
            </button>
          </div>

          {/* All Risk / Risk Priority Top-Right Switcher (ConsolidatedRiskView style) */}
          <div
            role="group"
            aria-label="Pilih Lingkup Evaluasi"
            className="inline-flex items-center p-1 rounded-xl bg-white/75 border border-[#C6DCEB]"
          >
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                scope === 'all'
                  ? 'bg-[#003B63] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#003B63]'
              }`}
            >
              All Risk
            </button>
            <button
              type="button"
              onClick={() => setScope('priority')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                scope === 'priority'
                  ? 'bg-[#003B63] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#003B63]'
              }`}
            >
              Risk Priority
            </button>
          </div>
        </div>
      </div>

      {scope === 'all' ? (
        <EvalSem1AllView
          metadata={metadata}
          risks={projected}
          isAdmin={isAdmin}
          semester={semester}
          hideHeader
          accumulatedRpnMap={accumulatedRpnMap}
          presetStatus={presetStatus}
          presetNonce={presetNonce}
          onUpdateEval={(uid, patch) => onUpdateEvalSemester(uid, semester, patch)}
          onEditRisk={onEditRisk ? handleEditOriginal : undefined}
          onRequireAdmin={onRequireAdmin}
          readOnlyLabel={readOnlyLabel}
        />
      ) : (
        <EvalSem1PriorityView
          metadata={metadata}
          risks={projected}
          isAdmin={isAdmin}
          semester={semester}
          hideHeader
          accumulatedRpnMap={accumulatedRpnMap}
          presetStatus={presetStatus}
          presetNonce={presetNonce}
          onUpdateEval={(uid, patch) => onUpdateEvalSemester(uid, semester, patch)}
          onEditRisk={onEditRisk ? handleEditOriginal : undefined}
          onRequireAdmin={onRequireAdmin}
          readOnlyLabel={readOnlyLabel}
        />
      )}
    </div>
  );
}
