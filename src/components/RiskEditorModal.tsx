import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Info,
  Loader2,
  Scale,
  SearchCheck,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import {
  EvalRatingScale,
  HospitalRiskRow,
  RatingScale,
  RiskCategory,
  RiskGroup,
} from '../types/riskRegister';
import {
  LIKELIHOOD_CRITERIA,
  RISK_CATEGORIES,
  RISK_GROUPS,
  SEVERITY_CRITERIA,
  findDuplicateRisk,
  formatPercent,
  getRiskLevel,
} from '../lib/riskEngine';
import {
  DecisionCalibrationResult,
  RiskCrossCheckResult,
  RiskPillarField,
  requestDecisionCalibration,
  requestFivePillarComplete,
  requestFivePillarCrossCheck,
} from '../lib/aiClient';
import { RiskScoreCell } from './RiskBadgeHeader';

interface RiskEditorModalProps {
  open: boolean;
  initialRisk: HospitalRiskRow | null;
  existingRisks?: HospitalRiskRow[];
  defaultPriority?: boolean;
  defaultYear?: string;
  onClose: () => void;
  onSave: (risk: HospitalRiskRow) => void;
}

function stripEmptyListPrefix(raw: string): string {
  return raw
    .split('\n')
    .map((line) => line.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, '').trim())
    .filter((line) => line.length > 0)
    .join(' ')
    .trim();
}

function isMeaningfulPillarText(raw: string): boolean {
  const core = stripEmptyListPrefix(raw);
  if (!core) return false;
  const words = core.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w));
  const alphaLen = core.replace(/[^A-Za-zÀ-ÿ]/g, '').length;
  return words.length >= 2 && alphaLen >= 8;
}

function isMeaningfulMeasurementText(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return false;
  const withoutTemplate = trimmed
    .replace(/1\.\s*Indikator\s+(kepatuhan|pencapaian)\s+mitigasi\.?/gi, '')
    .replace(/Target\s*100%/gi, '')
    .replace(/Numerator\s*:\s*\.*/gi, '')
    .replace(/Denominator\s*:\s*\.*/gi, '')
    .trim();
  if (!withoutTemplate) return false;
  return isMeaningfulPillarText(withoutTemplate);
}

const PILLAR_LABELS: Record<RiskPillarField, string> = {
  risk: 'RISK',
  penyebab: 'PENYEBAB',
  impactDescription: 'IMPACT DESCRIPTION',
  mitigationPlan: 'MITIGATION PLAN',
  measurement: 'MEASUREMENT',
};

export function RiskEditorModal({
  open,
  initialRisk,
  existingRisks = [],
  defaultPriority = false,
  defaultYear = String(new Date().getFullYear()),
  onClose,
  onSave,
}: RiskEditorModalProps) {
  const [riskCategory, setRiskCategory] = useState<RiskCategory>('Hazard');
  const [riskGroup, setRiskGroup] = useState<RiskGroup>('Keselamatan');
  const [risk, setRisk] = useState('');
  const [penyebab, setPenyebab] = useState('');
  const [impactDescription, setImpactDescription] = useState('');
  const [severity, setSeverity] = useState<RatingScale>(3);
  const [likelihood, setLikelihood] = useState<RatingScale>(2);
  const [mitigationPlan, setMitigationPlan] = useState('');
  const [riskOwner, setRiskOwner] = useState('1. FMS\n2. HSE');
  const [dueDate, setDueDate] = useState(defaultYear);
  const [isPriority, setIsPriority] = useState(defaultPriority);
  const [measurement, setMeasurement] = useState('');
  const [implementationSem1, setImplementationSem1] = useState('');
  const [evalSeveritySem1, setEvalSeveritySem1] = useState<EvalRatingScale>(0);
  const [evalLikelihoodSem1, setEvalLikelihoodSem1] = useState<EvalRatingScale>(0);
  const [showScaleGuide, setShowScaleGuide] = useState(false);

  // Calibrated Score AI (gemini-decision-1)
  const [calibrating, setCalibrating] = useState(false);
  const [calibrationError, setCalibrationError] = useState<string | null>(null);
  const [calibrationResult, setCalibrationResult] = useState<DecisionCalibrationResult | null>(
    null
  );

  // 5-Pillar Alignment AI Assistant
  const [assistBusy, setAssistBusy] = useState<
    null | 'complete' | 'crosscheck' | RiskPillarField
  >(null);
  const [assistError, setAssistError] = useState<string | null>(null);
  const [assistNotice, setAssistNotice] = useState<string | null>(null);
  const [crossCheckResult, setCrossCheckResult] = useState<RiskCrossCheckResult | null>(null);

  useEffect(() => {
    if (!open) return;
    if (initialRisk) {
      setRiskCategory(initialRisk.riskCategory);
      setRiskGroup(initialRisk.riskGroup);
      setRisk(initialRisk.risk);
      setPenyebab(initialRisk.penyebab);
      setImpactDescription(initialRisk.impactDescription);
      setSeverity(initialRisk.severity);
      setLikelihood(initialRisk.likelihood);
      setMitigationPlan(initialRisk.mitigationPlan);
      setRiskOwner(initialRisk.riskOwner);
      setDueDate(initialRisk.dueDate || defaultYear);
      setIsPriority(initialRisk.isPriority);
      setMeasurement(initialRisk.measurement);
      setImplementationSem1(initialRisk.implementationSem1);
      setEvalSeveritySem1(initialRisk.evalSeveritySem1);
      setEvalLikelihoodSem1(initialRisk.evalLikelihoodSem1);
    } else {
      setRiskCategory('Hazard');
      setRiskGroup('Keselamatan');
      setRisk('');
      setPenyebab('');
      setImpactDescription('');
      setSeverity(3);
      setLikelihood(2);
      setMitigationPlan('');
      setRiskOwner('1. FMS\n2. HSE');
      setDueDate(defaultYear);
      setIsPriority(defaultPriority);
      setMeasurement('');
      setImplementationSem1('');
      setEvalSeveritySem1(0);
      setEvalLikelihoodSem1(0);
    }
    setCalibrationError(null);
    setCalibrationResult(null);
    setAssistBusy(null);
    setAssistError(null);
    setAssistNotice(null);
    setCrossCheckResult(null);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, initialRisk, defaultPriority, defaultYear, onClose]);

  if (!open) return null;

  const inherentRisk = severity * likelihood;
  const residualScore =
    evalSeveritySem1 >= 1 && evalLikelihoodSem1 >= 1
      ? evalSeveritySem1 * evalLikelihoodSem1
      : null;
  const achievementRpn =
    residualScore !== null && inherentRisk > 0
      ? (inherentRisk - residualScore) / inherentRisk
      : null;

  const pillarStatus: Record<RiskPillarField, boolean> = {
    risk: isMeaningfulPillarText(risk),
    penyebab: isMeaningfulPillarText(penyebab),
    impactDescription: isMeaningfulPillarText(impactDescription),
    mitigationPlan: isMeaningfulPillarText(mitigationPlan),
    measurement: isMeaningfulMeasurementText(measurement),
  };
  const meaningfulCount = Object.values(pillarStatus).filter(Boolean).length;
  const emptyCount = 5 - meaningfulCount;

  const duplicateMatch = findDuplicateRisk(existingRisks, {
    uid: initialRisk?.uid,
    riskGroup,
    risk,
    penyebab,
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!risk.trim()) return;
    if (duplicateMatch) {
      setAssistError(
        `Isian duplikat terdeteksi pada kelompok ${duplicateMatch.riskGroup}. Mohon ubah pernyataan risiko agar tidak ganda.`
      );
      return;
    }
    const uid = initialRisk?.uid || `fms-risk-${Date.now()}`;
    onSave({
      uid,
      riskCategory,
      riskGroup,
      risk: risk.trim(),
      penyebab: penyebab.trim(),
      impactDescription: impactDescription.trim(),
      severity,
      likelihood,
      mitigationPlan: mitigationPlan.trim(),
      riskOwner: riskOwner.trim(),
      dueDate: dueDate.trim() || defaultYear,
      isPriority,
      measurement: measurement.trim(),
      implementationSem1: implementationSem1.trim(),
      evalSeveritySem1,
      evalLikelihoodSem1,
    });
    onClose();
  };

  /* ======================== 5-PILLAR AI ASSISTANT HANDLERS ======================== */

  const handleCompleteEmptyPillars = async () => {
    setAssistError(null);
    setAssistNotice(null);

    if (meaningfulCount === 0) {
      setAssistError('Input terlalu singkat, mohon tuliskan minimal 1 frasa kejadian atau penyebab');
      return;
    }
    if (emptyCount === 0) {
      setAssistNotice(
        'Kelima kolom sudah terisi. Klik Cross-Check Keselarasan AI untuk mengaudit keselarasan logisnya.'
      );
      return;
    }

    setAssistBusy('complete');
    try {
      const res = await requestFivePillarComplete({
        riskCategory,
        riskGroup,
        risk,
        penyebab,
        impactDescription,
        mitigationPlan,
        measurement,
      });

      const updatedLabels: string[] = [];
      if (!pillarStatus.risk && res.filled.risk) {
        setRisk(res.filled.risk);
        updatedLabels.push('RISK');
      }
      if (!pillarStatus.penyebab && res.filled.penyebab) {
        setPenyebab(res.filled.penyebab);
        updatedLabels.push('PENYEBAB');
      }
      if (!pillarStatus.impactDescription && res.filled.impactDescription) {
        setImpactDescription(res.filled.impactDescription);
        updatedLabels.push('IMPACT DESCRIPTION');
      }
      if (!pillarStatus.mitigationPlan && res.filled.mitigationPlan) {
        setMitigationPlan(res.filled.mitigationPlan);
        updatedLabels.push('MITIGATION PLAN');
      }
      if (!pillarStatus.measurement && res.filled.measurement) {
        setMeasurement(res.filled.measurement);
        updatedLabels.push('MEASUREMENT');
      }

      setCrossCheckResult(null);
      setAssistNotice(
        updatedLabels.length > 0
          ? `Kolom ${updatedLabels.join(', ')} dilengkapi otomatis. ${res.summaryNote}`
          : res.summaryNote || 'Pilar risiko sudah dilengkapi.'
      );
    } catch (err) {
      setAssistError(
        err instanceof Error ? err.message : 'Gagal melengkapi kolom kosong dengan AI.'
      );
    } finally {
      setAssistBusy(null);
    }
  };

  const handleAssistSingleField = async (targetField: RiskPillarField) => {
    setAssistError(null);
    setAssistNotice(null);

    const otherFilled = (Object.keys(pillarStatus) as RiskPillarField[]).filter(
      (k) => k !== targetField && pillarStatus[k]
    );

    if (otherFilled.length === 0) {
      setAssistError('Input terlalu singkat, mohon tuliskan minimal 1 frasa kejadian atau penyebab');
      return;
    }

    setAssistBusy(targetField);
    try {
      const res = await requestFivePillarComplete({
        riskCategory,
        riskGroup,
        risk,
        penyebab,
        impactDescription,
        mitigationPlan,
        measurement,
        targetField,
      });

      if (targetField === 'risk' && res.filled.risk) setRisk(res.filled.risk);
      if (targetField === 'penyebab' && res.filled.penyebab) setPenyebab(res.filled.penyebab);
      if (targetField === 'impactDescription' && res.filled.impactDescription) {
        setImpactDescription(res.filled.impactDescription);
      }
      if (targetField === 'mitigationPlan' && res.filled.mitigationPlan) {
        setMitigationPlan(res.filled.mitigationPlan);
      }
      if (targetField === 'measurement' && res.filled.measurement) {
        setMeasurement(res.filled.measurement);
      }

      setCrossCheckResult(null);
      setAssistNotice(
        `Kolom ${PILLAR_LABELS[targetField]} berhasil disusun selaras dengan pilar lainnya.`
      );
    } catch (err) {
      setAssistError(
        err instanceof Error
          ? err.message
          : `Gagal menyusun kolom ${PILLAR_LABELS[targetField]} dengan AI.`
      );
    } finally {
      setAssistBusy(null);
    }
  };

  const handleRunCrossCheck = async () => {
    setAssistError(null);
    setAssistNotice(null);

    if (meaningfulCount === 0) {
      setAssistError('Input terlalu singkat, mohon tuliskan minimal 1 frasa kejadian atau penyebab');
      return;
    }
    if (meaningfulCount < 2) {
      setAssistError(
        'Isi minimal 2 kolom terlebih dahulu untuk Cross-Check, atau klik Lengkapi Kolom Kosong.'
      );
      return;
    }

    setAssistBusy('crosscheck');
    try {
      const res = await requestFivePillarCrossCheck({
        riskCategory,
        riskGroup,
        risk,
        penyebab,
        impactDescription,
        mitigationPlan,
        measurement,
      });
      setCrossCheckResult(res);
    } catch (err) {
      setCrossCheckResult(null);
      setAssistError(
        err instanceof Error ? err.message : 'Gagal menjalankan Cross-Check Keselarasan AI.'
      );
    } finally {
      setAssistBusy(null);
    }
  };

  const handleApplyCrossCheckRevision = () => {
    const rev = crossCheckResult?.revised;
    if (!rev) return;
    if (rev.risk) setRisk(rev.risk);
    if (rev.penyebab) setPenyebab(rev.penyebab);
    if (rev.impactDescription) setImpactDescription(rev.impactDescription);
    if (rev.mitigationPlan) setMitigationPlan(rev.mitigationPlan);
    if (rev.measurement) setMeasurement(rev.measurement);
    setAssistNotice('Perbaikan otomatis 5 pilar berhasil diterapkan ke seluruh kolom.');
    setCrossCheckResult(null);
  };

  /* ======================== CALIBRATED SCORE HANDLERS ======================== */

  const handleRunCalibration = async () => {
    if (!risk.trim()) {
      setCalibrationError(
        'Isi pernyataan risiko terlebih dahulu sebelum menjalankan kalibrasi AI.'
      );
      return;
    }
    setCalibrating(true);
    setCalibrationError(null);
    try {
      const res = await requestDecisionCalibration({
        risk: risk.trim(),
        penyebab: penyebab.trim(),
        impactDescription: impactDescription.trim(),
        mitigationPlan: mitigationPlan.trim(),
        riskOwner: riskOwner.trim(),
        currentCategory: riskCategory,
        currentGroup: riskGroup,
        currentSeverity: severity,
        currentLikelihood: likelihood,
      });
      setCalibrationResult(res);
    } catch (err) {
      setCalibrationResult(null);
      setCalibrationError(
        err instanceof Error ? err.message : 'Gagal menjalankan kalibrasi keputusan AI.'
      );
    } finally {
      setCalibrating(false);
    }
  };

  const applyCalibrationToDraft = () => {
    if (!calibrationResult) return;
    setRiskCategory(calibrationResult.riskCategory.recommended);
    setRiskGroup(calibrationResult.riskGroup.recommended);
    setSeverity(calibrationResult.severity.recommended);
    setLikelihood(calibrationResult.likelihood.recommended);
    setIsPriority(calibrationResult.isPriority.recommended);
  };

  const renderFieldAssistButton = (field: RiskPillarField, customLabel?: string) => {
    const busyThis = assistBusy === field;
    const isFilled = pillarStatus[field];
    const defaultLabel = customLabel ?? (isFilled ? 'Selaraskan AI' : 'Bantu Isi');
    return (
      <button
        type="button"
        disabled={assistBusy !== null}
        onClick={() => void handleAssistSingleField(field)}
        title={`Susun atau selaraskan kolom ${PILLAR_LABELS[field]} dengan AI`}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#EBF5FC] hover:bg-[#005A9C] text-[#005A9C] hover:text-white border border-[#C6DCEB] text-[10.5px] font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
      >
        {busyThis ? (
          <Loader2 className="w-3 h-3 animate-spin" />
        ) : (
          <Sparkles className="w-3 h-3" />
        )}
        <span>{busyThis ? 'Menyusun...' : defaultLabel}</span>
      </button>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#003B63]/35 backdrop-blur-sm animate-ios-in no-print">
      <div className="fixed inset-0" aria-hidden="true" onClick={onClose} />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="risk-editor-title"
        className="relative z-10 w-full max-w-4xl liquid-glass-strong overflow-hidden max-h-[92vh] flex flex-col"
      >
        <div className="h-1.5 mayapada-accent-bar shrink-0" />
        <div className="px-6 py-4 border-b border-slate-200/75 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 id="risk-editor-title" className="text-base font-bold text-[#003B63]">
              {initialRisk ? 'Edit Data Risiko' : 'Tambah Risiko Baru'}
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Format Resmi Hospital Risk Register · Otomatis tersinkronisasi ke seluruh 5 sheet
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto ehs-scroll text-xs">
          {/* Category, Group, Priority */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="font-semibold text-slate-700">RISK CATEGORY</span>
              <select
                value={riskCategory}
                onChange={(e) => setRiskCategory(e.target.value as RiskCategory)}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
              >
                {RISK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="font-semibold text-slate-700">RISK GROUP</span>
              <select
                value={riskGroup}
                onChange={(e) => setRiskGroup(e.target.value as RiskGroup)}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
              >
                {RISK_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-col justify-end">
              <label className="flex items-center gap-2.5 px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white/90 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPriority}
                  onChange={(e) => setIsPriority(e.target.checked)}
                  className="w-4 h-4 accent-[#005A9C] rounded"
                />
                <span className="font-semibold text-[#003B63]">Masuk Risk Priority</span>
              </label>
            </div>
          </div>

          {/* Control Bar: Asisten AI Keselarasan 5 Pilar Risiko */}
          <div className="liquid-glass-inner p-3.5 border border-[#B8D9EE] bg-gradient-to-r from-[#EBF5FC]/90 via-white/85 to-[#EBF9F1]/90 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[#003B63]">
                    <Sparkles className="w-3.5 h-3.5 text-[#005A9C]" />
                    <span>Asisten AI Keselarasan 5 Pilar Risiko</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-white/90 border border-[#C6DCEB] font-mono text-[10.5px] font-bold text-[#005A9C] tabular-nums">
                    {meaningfulCount}/5 Pilar Terisi
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1 text-[10.5px] text-slate-600">
                  <span className={pillarStatus.penyebab ? 'font-bold text-[#007A3D]' : ''}>
                    PENYEBAB
                  </span>
                  <ArrowRight className="w-3 h-3 text-slate-400" />
                  <span className={pillarStatus.risk ? 'font-bold text-[#007A3D]' : ''}>RISK</span>
                  <ArrowRight className="w-3 h-3 text-slate-400" />
                  <span className={pillarStatus.impactDescription ? 'font-bold text-[#007A3D]' : ''}>
                    IMPACT
                  </span>
                  <ArrowRight className="w-3 h-3 text-slate-400" />
                  <span className={pillarStatus.mitigationPlan ? 'font-bold text-[#007A3D]' : ''}>
                    MITIGATION
                  </span>
                  <ArrowRight className="w-3 h-3 text-slate-400" />
                  <span className={pillarStatus.measurement ? 'font-bold text-[#007A3D]' : ''}>
                    MEASUREMENT
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={assistBusy !== null}
                  onClick={() => void handleCompleteEmptyPillars()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#005A9C] to-[#009E49] hover:opacity-95 text-white text-[11px] font-bold shadow-xs transition-opacity cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {assistBusy === 'complete' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {assistBusy === 'complete' ? 'Melengkapi...' : 'Lengkapi Kolom Kosong'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={assistBusy !== null}
                  onClick={() => void handleRunCrossCheck()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#003B63] text-[#003B63] hover:text-white border border-[#005A9C]/40 text-[11px] font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {assistBusy === 'crosscheck' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <SearchCheck className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {assistBusy === 'crosscheck' ? 'Mengaudit...' : 'Cross-Check Keselarasan AI'}
                  </span>
                </button>
              </div>
            </div>

            {assistError && (
              <div
                role="alert"
                className="rounded-xl bg-amber-50 border border-amber-300/90 px-3 py-2 flex items-start gap-2 text-[11px] text-amber-950 font-medium"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0 mt-0.5" />
                <span>{assistError}</span>
              </div>
            )}

            {assistNotice && !assistError && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-start gap-2 text-[11px] text-[#14532D] font-medium">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#009E49] shrink-0 mt-0.5" />
                <span>{assistNotice}</span>
              </div>
            )}
          </div>

          {/* Pilar 1 & 2: Risk & Penyebab */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="field-risk" className="font-semibold text-slate-700">
                  RISK · Pernyataan Risiko *
                </label>
                {renderFieldAssistButton('risk')}
              </div>
              <textarea
                id="field-risk"
                required
                rows={3}
                value={risk}
                onChange={(e) => {
                  setRisk(e.target.value);
                  if (assistError) setAssistError(null);
                }}
                placeholder="Contoh: Risiko pasokan gas medis oksigen terganggu saat beban puncak ruang ICU..."
                className="w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="field-penyebab" className="font-semibold text-slate-700">
                  PENYEBAB · Akar Masalah
                </label>
                {renderFieldAssistButton('penyebab')}
              </div>
              <textarea
                id="field-penyebab"
                rows={3}
                value={penyebab}
                onChange={(e) => {
                  setPenyebab(e.target.value);
                  if (assistError) setAssistError(null);
                }}
                placeholder="Contoh: Kurangnya jadwal inspeksi manifold dan sensor alarm tekanan gas medis belum dikalibrasi..."
                className="w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
              />
            </div>
          </div>

          {/* Pilar 3 & 4: Impact Description & Mitigation Plan */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="field-impact" className="font-semibold text-slate-700">
                  IMPACT DESCRIPTION · Daftar Bernomor
                </label>
                {renderFieldAssistButton('impactDescription')}
              </div>
              <textarea
                id="field-impact"
                rows={4}
                value={impactDescription}
                onChange={(e) => {
                  setImpactDescription(e.target.value);
                  if (assistError) setAssistError(null);
                }}
                placeholder={
                  '1. Dampak terhadap keselamatan pasien atau staf...\n2. Dampak terhadap operasional layanan...\n3. Dampak terhadap fasilitas atau aset...'
                }
                className="w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="field-mitigation" className="font-semibold text-slate-700">
                  MITIGATION PLAN · Daftar Bernomor
                </label>
                {renderFieldAssistButton('mitigationPlan')}
              </div>
              <textarea
                id="field-mitigation"
                rows={4}
                value={mitigationPlan}
                onChange={(e) => {
                  setMitigationPlan(e.target.value);
                  if (assistError) setAssistError(null);
                }}
                placeholder={
                  '1. Langkah pencegahan akar penyebab...\n2. Prosedur inspeksi atau pemeliharaan rutin...\n3. Pengendalian darurat dan pelatihan staf...'
                }
                className="w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
              />
            </div>
          </div>

          {/* Kartu Hasil Audit AI (Cross-Check 5 Pilar) */}
          {crossCheckResult && crossCheckResult.checks && (
            <div
              className={`rounded-2xl border p-4 space-y-3 animate-ios-in ${
                crossCheckResult.status === 'selaras'
                  ? 'bg-[#ECFDF3]/90 border-[#86EFAC]'
                  : crossCheckResult.status === 'kurang_nyambung'
                    ? 'bg-[#FFFBEB]/95 border-[#FCD34D]'
                    : 'bg-[#FEF2F2]/95 border-[#FCA5A5]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full font-mono text-xs font-extrabold tabular-nums ${
                      crossCheckResult.status === 'selaras'
                        ? 'bg-[#009E49] text-white'
                        : crossCheckResult.status === 'kurang_nyambung'
                          ? 'bg-[#F59E0B] text-slate-950'
                          : 'bg-[#DC2626] text-white'
                    }`}
                  >
                    <span>Skor {crossCheckResult.alignmentScore ?? 0}/100</span>
                    <span>·</span>
                    <span className="font-sans">
                      {crossCheckResult.statusLabel || 'Hasil Audit'}
                    </span>
                  </span>
                  <span className="text-[11px] font-semibold text-slate-600">
                    Hasil Audit Cross-Check 5 Pilar AI
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {crossCheckResult.revised && (
                    <button
                      type="button"
                      onClick={handleApplyCrossCheckRevision}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] hover:opacity-95 text-white text-[11px] font-bold shadow-xs cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Terapkan Perbaikan Otomatis</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setCrossCheckResult(null)}
                    aria-label="Tutup hasil audit AI"
                    className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white/70 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* 4-Way Alignment Check Cards (2x2 Grid) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px]">
                {[
                  {
                    label: 'RISK ↔ PENYEBAB',
                    item: crossCheckResult.checks.riskVsPenyebab,
                  },
                  {
                    label: 'RISK ↔ IMPACT DESCRIPTION',
                    item: crossCheckResult.checks.riskVsImpact,
                  },
                  {
                    label: 'PENYEBAB & IMPACT ↔ MITIGATION',
                    item: crossCheckResult.checks.mitigationCoverage,
                  },
                  {
                    label: 'MITIGATION ↔ MEASUREMENT',
                    item: crossCheckResult.checks.mitigationVsMeasurement,
                  },
                ]
                  .filter((chk) => Boolean(chk.item))
                  .map((chk) => (
                    <div
                      key={chk.label}
                      className="rounded-xl bg-white/85 border border-white/95 p-2.5 space-y-1 shadow-xs"
                    >
                      <div className="flex items-center gap-1.5 font-bold text-[#003B63]">
                        {chk.item.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#009E49] shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                        )}
                        <span className="truncate">{chk.label}</span>
                      </div>
                      <p className="text-slate-600 leading-snug">{chk.item.note}</p>
                    </div>
                  ))}
              </div>

              {/* Specific Correction Points */}
              {Array.isArray(crossCheckResult.correctionPoints) &&
                crossCheckResult.correctionPoints.length > 0 && (
                  <div className="rounded-xl bg-white/80 border border-slate-200/75 p-3 space-y-1.5 text-[11px]">
                    <div className="font-bold text-[#003B63]">Poin Koreksi Spesifik:</div>
                    <ul className="space-y-1 text-slate-700">
                      {crossCheckResult.correctionPoints.map((pt, idx) => (
                        <li key={idx} className="flex items-start gap-1.5">
                          <span className="font-mono font-bold text-[#005A9C] shrink-0">
                            {idx + 1}.
                          </span>
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
            </div>
          )}

          {/* Inherent Risk 5x5 Scoring */}
          <div className="liquid-glass-inner p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-[#003B63]">
                Penilaian Inherent Risk · Matriks 5×5 Severity × Likelihood
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleRunCalibration()}
                  disabled={calibrating}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#005A9C] to-[#009E49] text-white text-[11px] font-semibold hover:opacity-95 shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {calibrating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Scale className="w-3.5 h-3.5" />
                  )}
                  <span>{calibrating ? 'Mengkalibrasi...' : 'Kalibrasi Skor AI'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowScaleGuide((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#005A9C] hover:text-[#003B63] cursor-pointer"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>{showScaleGuide ? 'Sembunyikan Panduan 1–5' : 'Lihat Panduan Skala 1–5'}</span>
                </button>
              </div>
            </div>

            {calibrationError && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 flex items-start gap-2 text-[11px] text-red-800">
                <AlertCircle className="w-3.5 h-3.5 text-[#DC2626] shrink-0 mt-0.5" />
                <span>{calibrationError}</span>
              </div>
            )}

            {calibrationResult && (
              <div className="rounded-xl bg-[#EBF6FD] border border-[#B8D9EE] p-3 flex flex-wrap items-center justify-between gap-2.5 text-[11px]">
                <div className="space-y-0.5 text-slate-700">
                  <div className="font-bold text-[#003B63]">
                    Rekomendasi Kalibrasi: Severity {calibrationResult.severity.recommended} ×
                    Likelihood {calibrationResult.likelihood.recommended} = Skor{' '}
                    {calibrationResult.projectedInherentRisk} ·{' '}
                    {calibrationResult.isPriority.recommended ? 'Risk Priority' : 'Non-Prioritas'}{' '}
                    · {Math.round(calibrationResult.isPriority.probability * 100)}%
                  </div>
                  <div>
                    Category: <strong>{calibrationResult.riskCategory.recommended}</strong> · Group:{' '}
                    <strong>{calibrationResult.riskGroup.recommended}</strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={applyCalibrationToDraft}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#003B63] hover:bg-[#005A9C] text-white font-semibold cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Terapkan ke Formulir</span>
                </button>
              </div>
            )}

            {showScaleGuide && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-xl bg-white/90 border border-slate-200/80 text-[11px]">
                <div>
                  <div className="font-bold text-[#003B63] mb-1">Skala Severity 1–5</div>
                  <ul className="space-y-1 text-slate-600">
                    {SEVERITY_CRITERIA.map((s) => (
                      <li key={s.value}>
                        <strong>{s.label}:</strong> {s.shortDesc}
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <div className="font-bold text-[#003B63] mb-1">Skala Likelihood 1–5</div>
                  <ul className="space-y-1 text-slate-600">
                    {LIKELIHOOD_CRITERIA.map((l) => (
                      <li key={l.value}>
                        <strong>{l.label}:</strong> {l.shortDesc}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              <label className="block">
                <span className="font-semibold text-slate-700">SEVERITY · Skala 1–5</span>
                <select
                  value={severity}
                  onChange={(e) => {
                    const next = Number(e.target.value) as RatingScale;
                    setSeverity(next);
                    if (!initialRisk && next * likelihood >= 5) setIsPriority(true);
                  }}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white font-semibold"
                >
                  {SEVERITY_CRITERIA.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">LIKELIHOOD · Skala 1–5</span>
                <select
                  value={likelihood}
                  onChange={(e) => {
                    const next = Number(e.target.value) as RatingScale;
                    setLikelihood(next);
                    if (!initialRisk && severity * next >= 5) setIsPriority(true);
                  }}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white font-semibold"
                >
                  {LIKELIHOOD_CRITERIA.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-white border border-slate-200/80">
                <div>
                  <div className="text-[10.5px] font-semibold text-slate-500">INHERENT RISK</div>
                  <div className="text-[11px] text-slate-600">
                    Tingkat: <strong>{getRiskLevel(inherentRisk)}</strong>
                  </div>
                </div>
                <RiskScoreCell score={inherentRisk} />
              </div>
            </div>
          </div>

          {/* Pilar 5: Measurement KPI (Editable Manual + AI Generator) + Owner + Due Date */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-6 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="field-measurement" className="font-semibold text-slate-700">
                  MEASUREMENT · Indikator, Target, Numerator, Denominator
                </label>
                {renderFieldAssistButton('measurement', 'Buat Measurement')}
              </div>
              <textarea
                id="field-measurement"
                rows={5}
                value={measurement}
                onChange={(e) => {
                  setMeasurement(e.target.value);
                  if (assistError) setAssistError(null);
                }}
                placeholder={
                  '1. Kepatuhan pelaksanaan mitigasi — Target 100%\nNumerator : Jumlah aktivitas/unit yang patuh\nDenominator : Total seluruh aktivitas/unit yang dipantau\n\n2. Tidak ada kejadian insiden — Target 0 kejadian'
                }
                className="w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
              />
            </div>

            <label className="md:col-span-4 block">
              <span className="font-semibold text-slate-700">RISK OWNER</span>
              <textarea
                rows={5}
                value={riskOwner}
                onChange={(e) => setRiskOwner(e.target.value)}
                placeholder={'1. FMS\n2. HSE\n3. GA'}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
              />
            </label>

            <label className="md:col-span-2 block">
              <span className="font-semibold text-slate-700">DUE DATE</span>
              <input
                type="text"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                placeholder="2026"
                className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white font-mono focus:outline-none focus:border-[#005A9C]"
              />
            </label>
          </div>

          {/* Semester 1 Residual Evaluation */}
          <div className="liquid-glass-inner p-4 space-y-3">
            <div className="font-bold text-[#003B63]">
              Monitoring &amp; Evaluasi Semester 1 · Kosongkan bila belum dievaluasi
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-center">
              <label className="block">
                <span className="font-semibold text-slate-700">IMPLEMENTATION SEMESTER 1</span>
                <input
                  type="text"
                  value={implementationSem1}
                  onChange={(e) => setImplementationSem1(e.target.value)}
                  placeholder="Contoh: 100%"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white font-mono"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">RESIDUAL SEVERITY</span>
                <select
                  value={evalSeveritySem1}
                  onChange={(e) => setEvalSeveritySem1(Number(e.target.value) as EvalRatingScale)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white font-semibold"
                >
                  <option value={0}>Belum Dievaluasi</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700">RESIDUAL LIKELIHOOD</span>
                <select
                  value={evalLikelihoodSem1}
                  onChange={(e) => setEvalLikelihoodSem1(Number(e.target.value) as EvalRatingScale)}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white font-semibold"
                >
                  <option value={0}>Belum Dievaluasi</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white border border-slate-200/80">
                <div>
                  <div className="text-[10.5px] font-semibold text-slate-500">ACHIEVEMENT RPN</div>
                  <div className="text-sm font-bold font-mono text-[#009E49] tabular-nums">
                    {formatPercent(achievementRpn, 0)}
                  </div>
                </div>
                <RiskScoreCell score={residualScore} compact />
              </div>
            </div>
          </div>

          {/* Duplicate Warning Banner */}
          {duplicateMatch && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-300 px-3.5 py-2.5 flex items-start gap-2.5 text-rose-800"
            >
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="text-[11.5px] leading-snug">
                <div className="font-bold">Duplikat Risiko Terdeteksi — Tidak Dapat Disimpan</div>
                <div className="mt-0.5 text-rose-700">
                  Pernyataan risiko yang sama sudah terdaftar di kelompok{' '}
                  <strong>{duplicateMatch.riskGroup}</strong>. Pastikan tidak ada isian ganda.
                </div>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="pt-3 border-t border-slate-200/75 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={Boolean(duplicateMatch)}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white font-semibold hover:opacity-95 shadow-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              Simpan Data Risiko
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
