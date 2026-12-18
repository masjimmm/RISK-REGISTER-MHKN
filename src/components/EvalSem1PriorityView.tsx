import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Columns3,
  Edit3,
  Lock,
  Minus,
  Paperclip,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import {
  ComputedHospitalRisk,
  DocumentMetadata,
  EvalRatingScale,
  RiskCategory,
  RiskGroup,
  RiskLevel,
} from '../types/riskRegister';
import {
  RISK_CATEGORIES,
  RISK_GROUPS,
  formatPercent,
  groupComputedRisks,
} from '../lib/riskEngine';
import { RiskScoreCell, SheetDocumentHeader } from './RiskBadgeHeader';
import { ColumnFilterInput } from './ColumnFilterInput';
import { RiskLevelFilterPills } from './RiskLevelFilterPills';

interface EvalSem1PriorityViewProps {
  metadata: DocumentMetadata;
  risks: ComputedHospitalRisk[];
  isAdmin: boolean;
  semester?: 1 | 2;
  hideHeader?: boolean;
  accumulatedRpnMap?: Map<string, number>;
  presetStatus?: 'ALL' | 'EVALUATED' | 'PENDING';
  presetNonce?: number;
  onUpdateEval: (
    uid: string,
    patch: { evalSeveritySem1?: EvalRatingScale; evalLikelihoodSem1?: EvalRatingScale }
  ) => void;
  onEditRisk?: (row: ComputedHospitalRisk) => void;
  onRequireAdmin: () => void;
  readOnlyLabel?: string;
  printOnlyMode?: boolean;
}

interface EvalPriorityColFilters {
  no: string;
  riskCategory: string;
  risk: string;
  penyebab: string;
  impactDescription: string;
  severity: string;
  likelihood: string;
  inherentRisk: string;
  mitigationPlan: string;
  measurement: string;
  evalSeveritySem1: string;
  evalLikelihoodSem1: string;
  residualRiskScore: string;
  achievementRpnSem1: string;
}

const EMPTY_EVAL_PRIORITY_FILTERS: EvalPriorityColFilters = {
  no: '',
  riskCategory: '',
  risk: '',
  penyebab: '',
  impactDescription: '',
  severity: '',
  likelihood: '',
  inherentRisk: '',
  mitigationPlan: '',
  measurement: '',
  evalSeveritySem1: '',
  evalLikelihoodSem1: '',
  residualRiskScore: '',
  achievementRpnSem1: '',
};

function matchesText(source: string | number, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return String(source).toLowerCase().includes(q);
}

export function EvalSem1PriorityView({
  metadata,
  risks,
  isAdmin,
  semester = 1,
  hideHeader = false,
  accumulatedRpnMap,
  presetStatus,
  presetNonce,
  onUpdateEval,
  onEditRisk,
  onRequireAdmin,
  readOnlyLabel = 'Mode Lihat Saja',
  printOnlyMode = false,
}: EvalSem1PriorityViewProps) {
  const [searchText, setSearchText] = useState('');
  const [filterCategory, setFilterCategory] = useState<RiskCategory | 'ALL'>('ALL');
  const [filterGroup, setFilterGroup] = useState<RiskGroup | 'ALL'>('ALL');
  const [filterLevel, setFilterLevel] = useState<RiskLevel | 'ALL'>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'EVALUATED' | 'PENDING'>('ALL');
  const [colFilters, setColFilters] = useState<EvalPriorityColFilters>(
    EMPTY_EVAL_PRIORITY_FILTERS
  );
  const [showAllColsMobile, setShowAllColsMobile] = useState(false);
  const showEditAction = Boolean(isAdmin && onEditRisk && !printOnlyMode);

  useEffect(() => {
    if (!presetNonce) return;
    if (presetStatus) {
      setFilterStatus(presetStatus);
      setFilterCategory('ALL');
      setFilterGroup('ALL');
      setFilterLevel('ALL');
      setSearchText('');
      setColFilters(EMPTY_EVAL_PRIORITY_FILTERS);
    }
  }, [presetStatus, presetNonce]);

  const setColFilter = (key: keyof EvalPriorityColFilters, value: string) => {
    setColFilters((prev) => ({ ...prev, [key]: value }));
  };

  const priorityRisks = useMemo(() => risks.filter((r) => r.isPriority), [risks]);

  const levelCounts = useMemo(() => {
    let high = 0;
    let medium = 0;
    let low = 0;
    priorityRisks.forEach((r) => {
      const lvl = r.residualLevel ?? r.inherentLevel;
      if (lvl === 'High') high += 1;
      else if (lvl === 'Moderate') medium += 1;
      else low += 1;
    });
    return { all: priorityRisks.length, high, medium, low };
  }, [priorityRisks]);

  const activeColFilterCount = useMemo(
    () => Object.values(colFilters).filter((v) => v.trim().length > 0).length,
    [colFilters]
  );

  const filtered = useMemo(() => {
    if (printOnlyMode) return priorityRisks;
    const q = searchText.trim().toLowerCase();
    return priorityRisks.filter((r) => {
      if (filterCategory !== 'ALL' && r.riskCategory !== filterCategory) return false;
      if (filterGroup !== 'ALL' && r.riskGroup !== filterGroup) return false;
      const effectiveLevel = r.residualLevel ?? r.inherentLevel;
      if (filterLevel !== 'ALL' && effectiveLevel !== filterLevel) return false;
      if (filterStatus === 'EVALUATED' && !r.isEvaluatedSem1) return false;
      if (filterStatus === 'PENDING' && r.isEvaluatedSem1) return false;
      if (q) {
        const hitGlobal =
          r.risk.toLowerCase().includes(q) ||
          r.penyebab.toLowerCase().includes(q) ||
          r.mitigationPlan.toLowerCase().includes(q) ||
          r.riskGroup.toLowerCase().includes(q) ||
          r.riskCategory.toLowerCase().includes(q);
        if (!hitGlobal) return false;
      }

      if (!matchesText(r.groupNo, colFilters.no)) return false;
      if (!matchesText(r.riskCategory, colFilters.riskCategory)) return false;
      if (!matchesText(r.risk, colFilters.risk)) return false;
      if (!matchesText(r.penyebab, colFilters.penyebab)) return false;
      if (!matchesText(r.impactDescription, colFilters.impactDescription)) return false;
      if (!matchesText(r.severity, colFilters.severity)) return false;
      if (!matchesText(r.likelihood, colFilters.likelihood)) return false;
      if (!matchesText(`${r.inherentRisk} ${r.inherentLevel}`, colFilters.inherentRisk)) {
        return false;
      }
      if (!matchesText(r.mitigationPlan, colFilters.mitigationPlan)) return false;
      if (!matchesText(r.measurement || '', colFilters.measurement)) return false;
      if (
        !matchesText(
          r.evalSeveritySem1 ? String(r.evalSeveritySem1) : 'Belum',
          colFilters.evalSeveritySem1
        )
      ) {
        return false;
      }
      if (
        !matchesText(
          r.evalLikelihoodSem1 ? String(r.evalLikelihoodSem1) : 'Belum',
          colFilters.evalLikelihoodSem1
        )
      ) {
        return false;
      }
      if (
        !matchesText(
          r.residualRiskScore !== null
            ? `${r.residualRiskScore} ${r.residualLevel ?? ''}`
            : 'Belum',
          colFilters.residualRiskScore
        )
      ) {
        return false;
      }
      const achLabel =
        r.achievementRpnSem1 !== null
          ? `${formatPercent(r.achievementRpnSem1, 0)} ${r.statusPerubahan}`
          : 'Belum Dievaluasi';
      if (!matchesText(achLabel, colFilters.achievementRpnSem1)) return false;

      return true;
    });
  }, [
    priorityRisks,
    searchText,
    filterCategory,
    filterGroup,
    filterLevel,
    filterStatus,
    colFilters,
    printOnlyMode,
  ]);

  const grouped = useMemo(() => groupComputedRisks(filtered), [filtered]);

  const evaluatedCount = priorityRisks.filter((r) => r.isEvaluatedSem1).length;
  const pendingCount = priorityRisks.length - evaluatedCount;

  const hasFilters =
    searchText.trim().length > 0 ||
    filterCategory !== 'ALL' ||
    filterGroup !== 'ALL' ||
    filterLevel !== 'ALL' ||
    filterStatus !== 'ALL' ||
    activeColFilterCount > 0;

  const mdCol = printOnlyMode || showAllColsMobile ? '' : 'hidden md:table-cell print:table-cell';
  const lgCol = printOnlyMode || showAllColsMobile ? '' : 'hidden lg:table-cell print:table-cell';
  const xlCol = printOnlyMode || showAllColsMobile ? '' : 'hidden xl:table-cell print:table-cell';

  return (
    <div className="space-y-4 animate-ios-in">
      {!hideHeader && (
        <SheetDocumentHeader
          title={`EVALUASI SEMESTER ${semester} RISK PRIORITY TAHUN ${metadata.tahun}`}
          metadata={metadata}
        />
      )}

      {!printOnlyMode && (
        <div className="no-print liquid-glass p-3.5 space-y-3 text-xs">
          <div className="toolbar-mobile flex flex-wrap items-center justify-between gap-2.5">
            <div className="toolbar-controls flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 min-w-[190px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Cari risiko prioritas, mitigasi, atau grup..."
                  className="w-full pl-8 pr-8 py-2 text-xs rounded-xl border border-[#C6DCEB] bg-white/90 focus:bg-white focus:outline-none focus:border-[#005A9C]"
                />
                {searchText && (
                  <button
                    type="button"
                    onClick={() => setSearchText('')}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <span>Category:</span>
                <select
                  value={filterCategory}
                  onChange={(e) => setFilterCategory(e.target.value as RiskCategory | 'ALL')}
                  aria-label="Filter Risk Category"
                  className="px-2.5 py-2 text-xs font-semibold rounded-xl border border-[#C6DCEB] bg-white/90 text-slate-700 focus:outline-none focus:border-[#005A9C]"
                >
                  <option value="ALL">Semua</option>
                  {RISK_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <span>Group:</span>
                <select
                  value={filterGroup}
                  onChange={(e) => setFilterGroup(e.target.value as RiskGroup | 'ALL')}
                  aria-label="Filter Risk Group"
                  className="px-2.5 py-2 text-xs font-semibold rounded-xl border border-[#C6DCEB] bg-white/90 text-slate-700 focus:outline-none focus:border-[#005A9C]"
                >
                  <option value="ALL">Semua</option>
                  {RISK_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>

              <div className="inline-flex items-center p-1 rounded-xl bg-white/80 border border-[#C6DCEB]">
                {(
                  [
                    { id: 'ALL', label: 'Semua' },
                    { id: 'EVALUATED', label: 'Dievaluasi' },
                    { id: 'PENDING', label: 'Belum Dievaluasi' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilterStatus(tab.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                      filterStatus === tab.id
                        ? 'bg-[#003B63] text-white'
                        : 'text-slate-600 hover:text-[#003B63]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchText('');
                    setFilterCategory('ALL');
                    setFilterGroup('ALL');
                    setFilterLevel('ALL');
                    setFilterStatus('ALL');
                    setColFilters(EMPTY_EVAL_PRIORITY_FILTERS);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white/85 hover:bg-white border border-[#C6DCEB] text-xs font-semibold text-[#005A9C] cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>
                    Reset{activeColFilterCount > 0 ? ` · ${activeColFilterCount} Kolom` : ''}
                  </span>
                </button>
              )}
            </div>

            <div className="toolbar-actions flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowAllColsMobile((v) => !v)}
                className="xl:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/85 hover:bg-white border border-[#C6DCEB] text-xs font-semibold text-[#003B63] whitespace-nowrap cursor-pointer"
              >
                <Columns3 className="w-3.5 h-3.5 text-[#005A9C]" />
                <span>{showAllColsMobile ? 'Mode Ringkas' : 'Semua Kolom'}</span>
              </button>

              {!isAdmin && (
                <button
                  type="button"
                  onClick={onRequireAdmin}
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-500 hover:text-[#003B63] cursor-pointer"
                >
                  <Lock className="w-3 h-3" />
                  <span>{readOnlyLabel}</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-white/75">
            <RiskLevelFilterPills
              value={filterLevel}
              onChange={setFilterLevel}
              counts={levelCounts}
            />

            <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-600">
              <span>
                Total:{' '}
                <strong className="text-[#003B63] font-mono tabular-nums">
                  {priorityRisks.length}
                </strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                Dievaluasi:{' '}
                <strong className="text-[#009E49] font-mono tabular-nums">{evaluatedCount}</strong>
              </span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded bg-amber-100 border border-amber-300 inline-block" />
                <span>
                  Belum:{' '}
                  <strong className="text-[#B45309] font-mono tabular-nums">{pendingCount}</strong>
                </span>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Sheet 4 Table: 2-Tier Sticky Header + Independent Column Filters + Responsive Breakpoints + Sticky Left Columns */}
      <div className="liquid-glass overflow-hidden">
        <div className={`${printOnlyMode ? '' : 'max-h-[72vh] overflow-auto ehs-scroll'}`}>
          <table className="w-full border-collapse">
            <thead className="sticky top-0 z-20">
              <tr className="bg-[#003B63] text-white text-[11px] tracking-wide">
                <th
                  rowSpan={2}
                  className="px-2.5 py-2.5 text-center align-middle font-bold border border-[#002D4C] w-[56px] min-w-[56px] max-w-[56px] sticky left-0 z-30 bg-[#003B63] sticky-col-print-reset"
                >
                  Nomor
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 text-center align-middle font-bold border border-[#002D4C] w-[135px] min-w-[135px] max-w-[135px] sticky left-[56px] z-30 bg-[#003B63] sticky-col-divider sticky-col-print-reset"
                >
                  RISK CATEGORY
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 text-center align-middle font-bold border border-[#002D4C] min-w-[200px] max-w-[240px]"
                >
                  RISK
                </th>
                <th
                  rowSpan={2}
                  className={`${lgCol} px-3 py-2.5 text-center align-middle font-bold border border-[#002D4C] min-w-[200px] max-w-[240px]`}
                >
                  PENYEBAB
                </th>
                <th
                  rowSpan={2}
                  className={`${xlCol} px-3 py-2.5 text-center align-middle font-bold border border-[#002D4C] min-w-[240px] max-w-[300px]`}
                >
                  IMPACT DESCRIPTION
                </th>
                <th
                  rowSpan={2}
                  className={`${mdCol} px-2 py-2.5 text-center align-middle font-bold border border-[#002D4C] w-[90px] min-w-[90px] max-w-[90px] whitespace-nowrap`}
                >
                  SEVERITY
                </th>
                <th
                  rowSpan={2}
                  className={`${mdCol} px-2 py-2.5 text-center align-middle font-bold border border-[#002D4C] w-[90px] min-w-[90px] max-w-[90px] whitespace-nowrap`}
                >
                  LIKELIHOOD
                </th>
                <th
                  rowSpan={2}
                  className="px-2.5 py-2.5 text-center align-middle font-bold border border-[#002D4C] w-[100px] min-w-[100px] max-w-[100px]"
                >
                  INHERENT RISK
                </th>
                <th
                  rowSpan={2}
                  className={`${lgCol} px-3 py-2.5 text-center align-middle font-bold border border-[#002D4C] min-w-[240px] max-w-[300px]`}
                >
                  MITIGATION PLAN
                </th>
                <th
                  rowSpan={2}
                  className={`${mdCol} px-3 py-2.5 text-center align-middle font-bold border border-[#002D4C] min-w-[240px] max-w-[300px]`}
                >
                  MEASUREMENT
                </th>
                <th
                  colSpan={3}
                  className="px-3 py-2 text-center align-middle font-bold border border-[#002D4C] bg-[#007A3D]"
                >
                  MONITORING &amp; EVALUASI SEM. {semester}
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 text-center align-middle font-bold border border-[#002D4C] bg-[#005A9C] w-[135px] min-w-[135px] max-w-[135px]"
                >
                  ACHIEVEMENTS OF RPN SEMESTER {semester}
                </th>
                {showEditAction && (
                  <th
                    rowSpan={2}
                    className="no-print px-2 py-2.5 text-center align-middle font-bold border border-[#002D4C] bg-[#003B63] w-[60px] min-w-[60px]"
                  >
                    Aksi
                  </th>
                )}
              </tr>
              <tr className="bg-[#009E49] text-white text-[10.5px] tracking-wide">
                <th className="px-2 py-2 text-center align-middle font-bold border border-[#007A3D] w-[90px] min-w-[90px] max-w-[90px] whitespace-nowrap">
                  SEVERITY
                </th>
                <th className="px-2 py-2 text-center align-middle font-bold border border-[#007A3D] w-[90px] min-w-[90px] max-w-[90px] whitespace-nowrap">
                  LIKELIHOOD
                </th>
                <th className="px-2 py-2 text-center align-middle font-bold border border-[#007A3D] w-[100px] min-w-[100px] max-w-[100px] whitespace-nowrap">
                  RISK SCORE
                </th>
              </tr>

              {/* Independent Per-Column Text Filter Row */}
              {!printOnlyMode && (
                <tr className="no-print bg-[#EBF4FA] text-slate-700">
                  <th className="p-1.5 border border-[#C6DCEB] w-[56px] min-w-[56px] max-w-[56px] sticky left-0 z-30 bg-[#EBF4FA] sticky-col-print-reset">
                    <ColumnFilterInput
                      value={colFilters.no}
                      onChange={(v) => setColFilter('no', v)}
                      placeholder="No"
                      ariaLabel="Filter kolom Nomor Evaluasi Priority"
                      align="center"
                    />
                  </th>
                  <th className="p-1.5 border border-[#C6DCEB] w-[135px] min-w-[135px] max-w-[135px] sticky left-[56px] z-30 bg-[#EBF4FA] sticky-col-divider sticky-col-print-reset">
                    <ColumnFilterInput
                      value={colFilters.riskCategory}
                      onChange={(v) => setColFilter('riskCategory', v)}
                      placeholder="Kategori..."
                      ariaLabel="Filter kolom Risk Category Evaluasi Priority"
                    />
                  </th>
                  <th className="p-1.5 border border-[#C6DCEB]">
                    <ColumnFilterInput
                      value={colFilters.risk}
                      onChange={(v) => setColFilter('risk', v)}
                      placeholder="Cari risiko..."
                      ariaLabel="Filter kolom Risk Evaluasi Priority"
                    />
                  </th>
                  <th className={`${lgCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.penyebab}
                      onChange={(v) => setColFilter('penyebab', v)}
                      placeholder="Penyebab..."
                      ariaLabel="Filter kolom Penyebab Evaluasi Priority"
                    />
                  </th>
                  <th className={`${xlCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.impactDescription}
                      onChange={(v) => setColFilter('impactDescription', v)}
                      placeholder="Dampak..."
                      ariaLabel="Filter kolom Impact Description Evaluasi Priority"
                    />
                  </th>
                  <th className={`${mdCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.severity}
                      onChange={(v) => setColFilter('severity', v)}
                      placeholder="1-5"
                      ariaLabel="Filter kolom Severity Awal Evaluasi Priority"
                      align="center"
                    />
                  </th>
                  <th className={`${mdCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.likelihood}
                      onChange={(v) => setColFilter('likelihood', v)}
                      placeholder="1-5"
                      ariaLabel="Filter kolom Likelihood Awal Evaluasi Priority"
                      align="center"
                    />
                  </th>
                  <th className="p-1.5 border border-[#C6DCEB]">
                    <ColumnFilterInput
                      value={colFilters.inherentRisk}
                      onChange={(v) => setColFilter('inherentRisk', v)}
                      placeholder="Skor/Lvl"
                      ariaLabel="Filter kolom Inherent Risk Evaluasi Priority"
                      align="center"
                    />
                  </th>
                  <th className={`${lgCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.mitigationPlan}
                      onChange={(v) => setColFilter('mitigationPlan', v)}
                      placeholder="Mitigasi..."
                      ariaLabel="Filter kolom Mitigation Plan Evaluasi Priority"
                    />
                  </th>
                  <th className={`${mdCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.measurement}
                      onChange={(v) => setColFilter('measurement', v)}
                      placeholder="Indikator..."
                      ariaLabel="Filter kolom Measurement Evaluasi Priority"
                    />
                  </th>
                  <th className="p-1.5 border border-[#C6DCEB]">
                    <ColumnFilterInput
                      value={colFilters.evalSeveritySem1}
                      onChange={(v) => setColFilter('evalSeveritySem1', v)}
                      placeholder="1-5"
                      ariaLabel="Filter kolom Residual Severity Evaluasi Priority"
                      align="center"
                    />
                  </th>
                  <th className="p-1.5 border border-[#C6DCEB]">
                    <ColumnFilterInput
                      value={colFilters.evalLikelihoodSem1}
                      onChange={(v) => setColFilter('evalLikelihoodSem1', v)}
                      placeholder="1-5"
                      ariaLabel="Filter kolom Residual Likelihood Evaluasi Priority"
                      align="center"
                    />
                  </th>
                  <th className="p-1.5 border border-[#C6DCEB]">
                    <ColumnFilterInput
                      value={colFilters.residualRiskScore}
                      onChange={(v) => setColFilter('residualRiskScore', v)}
                      placeholder="Skor"
                      ariaLabel="Filter kolom Residual Risk Score Evaluasi Priority"
                      align="center"
                    />
                  </th>
                  <th className="p-1.5 border border-[#C6DCEB]">
                    <ColumnFilterInput
                      value={colFilters.achievementRpnSem1}
                      onChange={(v) => setColFilter('achievementRpnSem1', v)}
                      placeholder="Turun/%"
                      ariaLabel="Filter kolom Achievement RPN Evaluasi Priority"
                      align="center"
                    />
                  </th>
                  {showEditAction && (
                    <th className="no-print p-1.5 border border-[#C6DCEB] text-center">
                      <span className="text-[10px] text-slate-400">—</span>
                    </th>
                  )}
                </tr>
              )}
            </thead>
            <tbody>
              {grouped.length === 0 ? (
                <tr>
                  <td
                    colSpan={showEditAction ? 15 : 14}
                    className="px-6 py-10 text-center text-xs text-slate-500 bg-white/70"
                  >
                    Tidak ada data Risk Priority yang sesuai filter evaluasi.
                  </td>
                </tr>
              ) : (
                grouped.map((grp) => (
                  <React.Fragment key={grp.group}>
                    <tr className="bg-[#2E7D32] text-white font-bold">
                      <td
                        colSpan={showEditAction ? 15 : 14}
                        className="px-3.5 py-2 text-left text-[11.5px] tracking-wide uppercase border border-[#246628]"
                      >
                        <span className="sticky left-3.5 inline-block sticky-col-print-reset">
                          {grp.banner}
                        </span>
                      </td>
                    </tr>
                    {grp.items.map((item, idx) => {
                      const isPending = !item.isEvaluatedSem1;
                      const isOdd = idx % 2 === 1;
                      const rowBg = isPending
                        ? 'bg-amber-100/75'
                        : isOdd
                          ? 'bg-[#F2F8FC]/90'
                          : 'bg-white/95';
                      const stickyCellBg = isPending
                        ? 'bg-amber-100'
                        : isOdd
                          ? 'bg-[#F2F8FC]'
                          : 'bg-white';

                      return (
                        <tr
                          key={item.uid}
                          className={`${rowBg} hover:bg-[#E6F3FB] transition-colors group`}
                        >
                          <td
                            className={`px-3 py-2.5 text-center align-middle font-mono text-xs font-semibold text-slate-700 border border-slate-200/90 tabular-nums w-[56px] min-w-[56px] max-w-[56px] sticky left-0 z-10 ${stickyCellBg} group-hover:bg-[#E6F3FB] sticky-col-print-reset`}
                          >
                            {item.groupNo}
                          </td>
                          <td
                            className={`px-3 py-2.5 text-center align-middle text-xs text-slate-800 font-semibold border border-slate-200/90 w-[135px] min-w-[135px] max-w-[135px] sticky left-[56px] z-10 ${stickyCellBg} group-hover:bg-[#E6F3FB] sticky-col-divider sticky-col-print-reset`}
                          >
                            {item.riskCategory}
                          </td>
                          <td className="px-3 py-2.5 text-left align-middle text-[13px] leading-snug text-slate-900 font-medium border border-slate-200/90 min-w-[200px] max-w-[240px] whitespace-pre-line">
                            {item.risk}
                          </td>
                          <td
                            className={`${lgCol} px-3 py-2.5 text-left align-middle text-[13px] leading-snug text-slate-700 border border-slate-200/90 min-w-[200px] max-w-[240px] whitespace-pre-line`}
                          >
                            {item.penyebab}
                          </td>
                          <td
                            className={`${xlCol} px-3 py-2.5 text-left align-middle text-[13px] leading-snug text-slate-700 border border-slate-200/90 min-w-[240px] max-w-[300px] whitespace-pre-line`}
                          >
                            {item.impactDescription}
                          </td>
                          <td
                            className={`${mdCol} px-3 py-2.5 text-center align-middle font-mono text-xs font-bold text-[#003B63] border border-slate-200/90 tabular-nums w-[90px] min-w-[90px] max-w-[90px]`}
                          >
                            {item.severity}
                          </td>
                          <td
                            className={`${mdCol} px-3 py-2.5 text-center align-middle font-mono text-xs font-bold text-[#003B63] border border-slate-200/90 tabular-nums w-[90px] min-w-[90px] max-w-[90px]`}
                          >
                            {item.likelihood}
                          </td>
                          <td className="px-3 py-2.5 text-center align-middle border border-slate-200/90 w-[100px] min-w-[100px] max-w-[100px]">
                            <RiskScoreCell score={item.inherentRisk} compact />
                          </td>
                          <td
                            className={`${lgCol} px-3 py-2.5 text-left align-middle text-[13px] leading-snug text-slate-700 border border-slate-200/90 min-w-[240px] max-w-[300px] whitespace-pre-line`}
                          >
                            {item.mitigationPlan}
                          </td>
                          <td
                            className={`${mdCol} px-3 py-2.5 text-left align-middle text-[13px] leading-snug text-slate-800 border border-slate-200/90 min-w-[240px] max-w-[300px] whitespace-pre-line`}
                          >
                            {item.measurement || '—'}
                          </td>

                          {/* Residual Severity Semester 1 */}
                          <td className="px-3 py-2.5 text-center align-middle border border-slate-200/90 w-[90px] min-w-[90px] max-w-[90px]">
                            {isAdmin && !printOnlyMode ? (
                              <select
                                value={item.evalSeveritySem1}
                                onChange={(e) =>
                                  onUpdateEval(item.uid, {
                                    evalSeveritySem1: Number(e.target.value) as EvalRatingScale,
                                  })
                                }
                                aria-label={`Residual Severity Semester 1 untuk ${item.risk}`}
                                className="w-16 px-1.5 py-1 rounded-lg border border-[#C6DCEB] bg-white font-mono font-bold text-center text-[#003B63] text-xs"
                              >
                                <option value={0}>—</option>
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <option key={n} value={n}>
                                    {n}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="font-mono text-xs font-bold text-[#003B63] tabular-nums">
                                {item.evalSeveritySem1 || '—'}
                              </span>
                            )}
                          </td>

                          {/* Residual Likelihood Semester 1 */}
                          <td className="px-3 py-2.5 text-center align-middle border border-slate-200/90 w-[90px] min-w-[90px] max-w-[90px]">
                            {isAdmin && !printOnlyMode ? (
                              <select
                                value={item.evalLikelihoodSem1}
                                onChange={(e) =>
                                  onUpdateEval(item.uid, {
                                    evalLikelihoodSem1: Number(e.target.value) as EvalRatingScale,
                                  })
                                }
                                aria-label={`Residual Likelihood Semester 1 untuk ${item.risk}`}
                                className="w-16 px-1.5 py-1 rounded-lg border border-[#C6DCEB] bg-white font-mono font-bold text-center text-[#003B63] text-xs"
                              >
                                <option value={0}>—</option>
                                {[1, 2, 3, 4, 5].map((n) => (
                                  <option key={n} value={n}>
                                    {n}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="font-mono text-xs font-bold text-[#003B63] tabular-nums">
                                {item.evalLikelihoodSem1 || '—'}
                              </span>
                            )}
                          </td>

                          {/* Residual Risk Score */}
                          <td className="px-3 py-2.5 text-center align-middle border border-slate-200/90 w-[100px] min-w-[100px] max-w-[100px]">
                            <RiskScoreCell score={item.residualRiskScore} compact />
                          </td>

                          {/* Achievements of RPN Semester 1 */}
                          <td className="px-3 py-2.5 text-center align-middle border border-slate-200/90 w-[135px] min-w-[135px] max-w-[135px]">
                            {item.achievementRpnSem1 !== null ? (
                              <div className="inline-flex flex-col items-center gap-0.5">
                                <span
                                  className={`inline-flex items-center gap-0.5 font-mono text-sm font-bold tabular-nums ${
                                    item.achievementRpnSem1 > 0
                                      ? 'text-[#009E49]'
                                      : item.achievementRpnSem1 < 0
                                        ? 'text-[#DC2626]'
                                        : 'text-slate-700'
                                  }`}
                                >
                                  {item.achievementRpnSem1 > 0 ? (
                                    <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
                                  ) : item.achievementRpnSem1 < 0 ? (
                                    <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                                  ) : (
                                    <Minus className="w-3 h-3 shrink-0" />
                                  )}
                                  {formatPercent(item.achievementRpnSem1, 0)}
                                </span>
                                <span className="text-[10.5px] font-medium text-slate-500 tabular-nums whitespace-nowrap">
                                  {item.statusPerubahan} · {item.inherentRisk} →{' '}
                                  {item.residualRiskScore}
                                </span>
                                {(item.evaluatedPeriodCount > 1 || item.evidenceCount > 0) && (
                                  <div className="mt-0.5 flex flex-wrap items-center justify-center gap-1">
                                    {item.evaluatedPeriodCount > 1 && (
                                      <span
                                        title="Akumulasi Achievement RPN lintas periode evaluasi"
                                        className="px-1.5 py-0.5 rounded bg-[#EBF5FC] text-[#005A9C] border border-[#C6DCEB] text-[9.5px] font-bold whitespace-nowrap tabular-nums"
                                      >
                                        {accumulatedRpnMap?.has(item.uid)
                                          ? `Akum. ${formatPercent(accumulatedRpnMap.get(item.uid) ?? null, 0)}`
                                          : `${item.evaluatedPeriodCount} Periode`}
                                      </span>
                                    )}
                                    {item.evidenceCount > 0 && (
                                      <button
                                        type="button"
                                        disabled={!isAdmin || !onEditRisk || printOnlyMode}
                                        onClick={() => onEditRisk?.(item)}
                                        title={
                                          isAdmin
                                            ? 'Lihat atau kelola lampiran foto/dokumen evaluasi'
                                            : `${item.evidenceCount} lampiran bukti evaluasi`
                                        }
                                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 text-[#007A3D] border border-emerald-200 text-[9.5px] font-bold whitespace-nowrap disabled:cursor-default enabled:cursor-pointer enabled:hover:bg-emerald-100"
                                      >
                                        <Paperclip className="w-2.5 h-2.5" />
                                        <span>{item.evidenceCount}</span>
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex items-center justify-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-amber-200/70 text-amber-950 whitespace-nowrap">
                                Belum Dievaluasi
                              </span>
                            )}
                          </td>
                          {showEditAction && (
                            <td className="no-print px-2 py-2.5 text-center align-middle border border-slate-200/90 w-[60px]">
                              <button
                                type="button"
                                onClick={() => onEditRisk?.(item)}
                                title="Edit data risiko"
                                aria-label={`Edit data risiko ${item.risk}`}
                                className="p-1.5 rounded-lg bg-sky-50 hover:bg-[#005A9C] text-[#005A9C] hover:text-white transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
