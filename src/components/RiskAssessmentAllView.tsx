import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Columns3,
  Edit3,
  Lock,
  Plus,
  RotateCcw,
  Scale,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  ComputedHospitalRisk,
  DocumentMetadata,
  HospitalRiskRow,
  RiskCategory,
  RiskGroup,
  RiskLevel,
} from '../types/riskRegister';
import {
  RISK_CATEGORIES,
  RISK_GROUPS,
  groupComputedRisks,
} from '../lib/riskEngine';
import { RiskScoreCell, SheetDocumentHeader } from './RiskBadgeHeader';
import { ColumnFilterInput } from './ColumnFilterInput';
import { RiskLevelFilterPills } from './RiskLevelFilterPills';

interface RiskAssessmentAllViewProps {
  metadata: DocumentMetadata;
  risks: ComputedHospitalRisk[];
  isAdmin: boolean;
  isPsqrm?: boolean;
  canEditRisk?: boolean;
  highlightedUid?: string | null;
  presetLevel?: RiskLevel | 'ALL';
  presetGroup?: RiskGroup | 'ALL';
  presetNonce?: number;
  onAddRisk: () => void;
  onEditRisk: (risk: HospitalRiskRow) => void;
  onSaveRiskId?: (risk: HospitalRiskRow, riskId: string) => void;
  onAuditRisk?: (risk: ComputedHospitalRisk) => void;
  onTogglePriority: (uid: string) => void;
  onLinkOrOpenQualityIndicator?: (risk: ComputedHospitalRisk) => void;
  onDeleteRisk: (uid: string) => void;
  onRequireAdmin: () => void;
  printOnlyMode?: boolean;
}

interface AllRiskColumnFilters {
  no: string;
  riskCategory: string;
  riskGroup: string;
  riskId: string;
  risk: string;
  penyebab: string;
  impactDescription: string;
  severity: string;
  likelihood: string;
  inherentRisk: string;
  mitigationPlan: string;
  riskOwner: string;
  dueDate: string;
}

const EMPTY_COL_FILTERS: AllRiskColumnFilters = {
  no: '',
  riskCategory: '',
  riskGroup: '',
  riskId: '',
  risk: '',
  penyebab: '',
  impactDescription: '',
  severity: '',
  likelihood: '',
  inherentRisk: '',
  mitigationPlan: '',
  riskOwner: '',
  dueDate: '',
};

function matchesText(source: string | number, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return String(source).toLowerCase().includes(q);
}

function RiskIdInlineCell({
  value,
  editable,
  onSave,
}: {
  value: string;
  editable: boolean;
  onSave?: (riskId: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [focused, setFocused] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const cancelledRef = useRef(false);

  useEffect(() => {
    if (!focused) setDraft(value);
  }, [value, focused]);

  if (!editable) {
    return <>{value.trim() || '—'}</>;
  }

  const commit = () => {
    if (cancelledRef.current) {
      cancelledRef.current = false;
      setDraft(value);
      return;
    }
    const next = draft.trim();
    if (next === value.trim()) {
      setDraft(value);
      return;
    }
    onSave?.(next);
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 2500);
  };

  return (
    <span className="block">
      <input
        type="text"
        value={draft}
        placeholder="Ketik Risk ID"
        title="Ketik Risk ID manual, lalu Enter atau klik di luar sel untuk menyimpan. Esc untuk batal."
        aria-label="Risk ID (diketik manual oleh PSQRM)"
        onChange={(e) => setDraft(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') {
            e.preventDefault();
            (e.target as HTMLInputElement).blur();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            cancelledRef.current = true;
            setDraft(value);
            setFocused(false);
            (e.target as HTMLInputElement).blur();
          }
        }}
        onClick={(e) => e.stopPropagation()}
        className={`w-full min-w-0 rounded border bg-white/80 px-1.5 py-1 text-center font-mono text-xs font-semibold text-[#003B63] outline-none transition-colors placeholder:font-sans placeholder:text-[10.5px] placeholder:font-normal placeholder:text-slate-400 focus:border-[#005A9C] focus:bg-white focus:ring-2 focus:ring-[#005A9C]/20 ${
          justSaved ? 'border-emerald-400' : 'border-slate-300/80 hover:border-[#005A9C]/50'
        }`}
      />
      {justSaved && (
        <span className="mt-0.5 block font-sans text-[9.5px] font-semibold text-emerald-600">
          Tersimpan ✓
        </span>
      )}
    </span>
  );
}

export function RiskAssessmentAllView({
  metadata,
  risks,
  isAdmin,
  isPsqrm = false,
  canEditRisk,
  highlightedUid = null,
  presetLevel,
  presetGroup,
  presetNonce = 0,
  onAddRisk,
  onEditRisk,
  onSaveRiskId,
  onAuditRisk,
  onTogglePriority,
  onLinkOrOpenQualityIndicator,
  onDeleteRisk,
  onRequireAdmin,
  printOnlyMode = false,
}: RiskAssessmentAllViewProps) {
  const allowEditRisk = canEditRisk ?? isAdmin;
  const [searchText, setSearchText] = useState('');
  const [filterCategory, setFilterCategory] = useState<RiskCategory | 'ALL'>('ALL');
  const [filterGroup, setFilterGroup] = useState<RiskGroup | 'ALL'>(presetGroup ?? 'ALL');
  const [filterLevel, setFilterLevel] = useState<RiskLevel | 'ALL'>(presetLevel ?? 'ALL');
  const [colFilters, setColFilters] = useState<AllRiskColumnFilters>(EMPTY_COL_FILTERS);
  const [showAllColsMobile, setShowAllColsMobile] = useState(false);

  const setColFilter = (key: keyof AllRiskColumnFilters, value: string) => {
    setColFilters((prev) => ({ ...prev, [key]: value }));
  };

  useEffect(() => {
    if (!presetNonce) return;
    setFilterLevel(presetLevel ?? 'ALL');
    setFilterGroup(presetGroup ?? 'ALL');
    setFilterCategory('ALL');
    setSearchText('');
    setColFilters(EMPTY_COL_FILTERS);
  }, [presetLevel, presetGroup, presetNonce]);

  useEffect(() => {
    if (!highlightedUid) return;
    const el = document.getElementById(`all-risk-row-${highlightedUid}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedUid]);

  const levelCounts = useMemo(
    () => ({
      all: risks.length,
      high: risks.filter((r) => r.inherentLevel === 'High').length,
      medium: risks.filter((r) => r.inherentLevel === 'Moderate').length,
      low: risks.filter((r) => r.inherentLevel === 'Low').length,
    }),
    [risks]
  );

  const activeColFilterCount = useMemo(
    () => Object.values(colFilters).filter((v) => v.trim().length > 0).length,
    [colFilters]
  );

  const filteredRisks = useMemo(() => {
    if (printOnlyMode) return risks;
    const q = searchText.trim().toLowerCase();
    return risks.filter((r) => {
      if (filterCategory !== 'ALL' && r.riskCategory !== filterCategory) return false;
      if (filterGroup !== 'ALL' && r.riskGroup !== filterGroup) return false;
      if (filterLevel !== 'ALL' && r.inherentLevel !== filterLevel) return false;

      if (q) {
        const hitGlobal =
          r.risk.toLowerCase().includes(q) ||
          r.penyebab.toLowerCase().includes(q) ||
          r.impactDescription.toLowerCase().includes(q) ||
          r.riskGroup.toLowerCase().includes(q) ||
          r.riskCategory.toLowerCase().includes(q) ||
          (r.riskId || '').toLowerCase().includes(q) ||
          r.riskOwner.toLowerCase().includes(q) ||
          r.mitigationPlan.toLowerCase().includes(q);
        if (!hitGlobal) return false;
      }

      if (!matchesText(r.groupNo, colFilters.no)) return false;
      if (!matchesText(r.riskCategory, colFilters.riskCategory)) return false;
      if (!matchesText(r.riskGroup, colFilters.riskGroup)) return false;
      if (!matchesText(r.riskId || '', colFilters.riskId)) return false;
      if (!matchesText(r.risk, colFilters.risk)) return false;
      if (!matchesText(r.penyebab, colFilters.penyebab)) return false;
      if (!matchesText(r.impactDescription, colFilters.impactDescription)) return false;
      if (!matchesText(r.severity, colFilters.severity)) return false;
      if (!matchesText(r.likelihood, colFilters.likelihood)) return false;
      if (
        !matchesText(`${r.inherentRisk} ${r.inherentLevel}`, colFilters.inherentRisk)
      ) {
        return false;
      }
      if (!matchesText(r.mitigationPlan, colFilters.mitigationPlan)) return false;
      if (!matchesText(r.riskOwner, colFilters.riskOwner)) return false;
      if (!matchesText(r.dueDate, colFilters.dueDate)) return false;

      return true;
    });
  }, [
    risks,
    searchText,
    filterCategory,
    filterGroup,
    filterLevel,
    colFilters,
    printOnlyMode,
  ]);

  const grouped = useMemo(() => groupComputedRisks(filteredRisks), [filteredRisks]);

  const hasFilters =
    searchText.trim().length > 0 ||
    filterCategory !== 'ALL' ||
    filterGroup !== 'ALL' ||
    filterLevel !== 'ALL' ||
    activeColFilterCount > 0;

  const resetAllFilters = () => {
    setSearchText('');
    setFilterCategory('ALL');
    setFilterGroup('ALL');
    setFilterLevel('ALL');
    setColFilters(EMPTY_COL_FILTERS);
  };

  // Responsive mobile column breakpoints (always visible when printing or when user toggles Semua Kolom)
  const mdCol = printOnlyMode || showAllColsMobile ? '' : 'hidden md:table-cell print:table-cell';
  const lgCol = printOnlyMode || showAllColsMobile ? '' : 'hidden lg:table-cell print:table-cell';
  const xlCol = printOnlyMode || showAllColsMobile ? '' : 'hidden xl:table-cell print:table-cell';

  return (
    <div className="space-y-4 animate-ios-in">
      <SheetDocumentHeader
        title={`RISK ASSESSMENT ${metadata.tahun}`}
        metadata={metadata}
      />

      {/* Search & Filter Toolbar */}
      {!printOnlyMode && (
        <div className="toolbar-mobile no-print liquid-glass p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="toolbar-controls flex flex-wrap items-center gap-2.5 flex-1 min-w-0 sm:min-w-[240px]">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="Cari cepat seluruh kolom..."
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

            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#C6DCEB] bg-white/90 px-2.5 py-1.5">
              <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                Category:
              </span>
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value as RiskCategory | 'ALL')}
                aria-label="Filter Risk Category"
                className="text-xs font-semibold text-[#003B63] bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="ALL">Semua</option>
                {RISK_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#C6DCEB] bg-white/90 px-2.5 py-1.5">
              <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                Group:
              </span>
              <select
                value={filterGroup}
                onChange={(e) => setFilterGroup(e.target.value as RiskGroup | 'ALL')}
                aria-label="Filter Risk Group"
                className="text-xs font-semibold text-[#003B63] bg-transparent focus:outline-none cursor-pointer"
              >
                <option value="ALL">Semua</option>
                {RISK_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <RiskLevelFilterPills
              value={filterLevel}
              onChange={setFilterLevel}
              counts={levelCounts}
            />

            {hasFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white/80 hover:bg-white border border-[#C6DCEB] text-xs font-semibold text-[#005A9C] hover:text-[#003B63] cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                <span>
                  Reset{activeColFilterCount > 0 ? ` · ${activeColFilterCount} Kolom` : ''}
                </span>
              </button>
            )}
          </div>

          <div className="toolbar-actions flex flex-wrap items-center gap-2.5 w-full sm:w-auto sm:shrink-0">
            <button
              type="button"
              onClick={() => setShowAllColsMobile((v) => !v)}
              className="xl:hidden inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/85 hover:bg-white border border-[#C6DCEB] text-xs font-semibold text-[#003B63] whitespace-nowrap cursor-pointer"
            >
              <Columns3 className="w-3.5 h-3.5 text-[#005A9C]" />
              <span>{showAllColsMobile ? 'Mode Ringkas' : 'Semua Kolom'}</span>
            </button>

            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {filteredRisks.length} dari {risks.length} risiko
            </span>
            <button
              type="button"
              onClick={isAdmin ? onAddRisk : onRequireAdmin}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shadow-sm transition-all whitespace-nowrap cursor-pointer ${
                isAdmin
                  ? 'bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white hover:opacity-95'
                  : 'bg-white/80 border border-slate-200 text-slate-500 hover:text-[#003B63]'
              }`}
            >
              {isAdmin ? <Plus className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>Tambah Risiko</span>
            </button>
          </div>
        </div>
      )}

      {/* Sheet 1 Official Table: Sticky Header, Per-Column Filters, Responsive Breakpoints & Preserved Sticky Left Columns */}
      <div className="liquid-glass overflow-hidden">
        <div className={`${printOnlyMode ? '' : 'max-h-[72vh] overflow-auto ehs-scroll'}`}>
          <table className="w-full border-collapse">
            <thead className="sticky top-0 z-20">
              <tr className="bg-[#003B63] text-white text-[11px] tracking-wide">
                <th className="px-2.5 py-3 text-center align-middle font-bold border border-[#002D4C] w-[56px] min-w-[56px] max-w-[56px] sticky left-0 z-30 bg-[#003B63] sticky-col-print-reset">
                  Nomor
                </th>
                <th className="px-3 py-3 text-center align-middle font-bold border border-[#002D4C] w-[135px] min-w-[135px] max-w-[135px] sticky left-[56px] z-30 bg-[#003B63] sticky-col-divider sticky-col-print-reset">
                  RISK CATEGORY
                </th>
                <th
                  className={`${mdCol} px-3 py-3 text-center align-middle font-bold border border-[#002D4C] min-w-[140px] max-w-[170px]`}
                >
                  RISK GROUP
                </th>
                <th
                  className={`${mdCol} px-3 py-3 text-center align-middle font-bold border border-[#002D4C] min-w-[110px] max-w-[140px] whitespace-nowrap`}
                >
                  RISK ID
                </th>
                <th className="px-3 py-3 text-center align-middle font-bold border border-[#002D4C] min-w-[200px] max-w-[240px]">
                  RISK
                </th>
                <th
                  className={`${lgCol} px-3 py-3 text-center align-middle font-bold border border-[#002D4C] min-w-[200px] max-w-[240px]`}
                >
                  PENYEBAB
                </th>
                <th
                  className={`${xlCol} px-3 py-3 text-center align-middle font-bold border border-[#002D4C] min-w-[240px] max-w-[300px]`}
                >
                  IMPACT DESCRIPTION
                </th>
                <th
                  className={`${mdCol} px-2 py-3 text-center align-middle font-bold border border-[#002D4C] w-[90px] min-w-[90px] max-w-[90px] whitespace-nowrap`}
                >
                  SEVERITY
                </th>
                <th
                  className={`${mdCol} px-2 py-3 text-center align-middle font-bold border border-[#002D4C] w-[90px] min-w-[90px] max-w-[90px] whitespace-nowrap`}
                >
                  LIKELIHOOD
                </th>
                <th className="px-2.5 py-3 text-center align-middle font-bold border border-[#002D4C] w-[100px] min-w-[100px] max-w-[100px]">
                  INHERENT RISK
                </th>
                <th
                  className={`${mdCol} px-3 py-3 text-center align-middle font-bold border border-[#002D4C] min-w-[240px] max-w-[300px]`}
                >
                  MITIGATION PLAN
                </th>
                <th
                  className={`${lgCol} px-3 py-3 text-center align-middle font-bold border border-[#002D4C] min-w-[115px] max-w-[145px]`}
                >
                  RISK OWNER
                </th>
                <th
                  className={`${lgCol} px-2 py-3 text-center align-middle font-bold border border-[#002D4C] w-[84px] min-w-[84px] max-w-[84px] whitespace-nowrap`}
                >
                  DUE DATE
                </th>
                {!printOnlyMode && (
                  <th className="no-print px-2.5 py-3 text-center align-middle font-bold border border-[#002D4C] w-[140px] min-w-[140px] whitespace-nowrap">
                    AKSI
                  </th>
                )}
              </tr>

              {/* Independent Per-Column Text Filter Row */}
              {!printOnlyMode && (
                <tr className="no-print bg-[#EBF4FA] text-slate-700">
                  <th className="p-1.5 border border-[#C6DCEB] w-[56px] min-w-[56px] max-w-[56px] sticky left-0 z-30 bg-[#EBF4FA] sticky-col-print-reset">
                    <ColumnFilterInput
                      value={colFilters.no}
                      onChange={(v) => setColFilter('no', v)}
                      placeholder="No"
                      ariaLabel="Filter kolom Nomor"
                      align="center"
                    />
                  </th>
                  <th className="p-1.5 border border-[#C6DCEB] w-[135px] min-w-[135px] max-w-[135px] sticky left-[56px] z-30 bg-[#EBF4FA] sticky-col-divider sticky-col-print-reset">
                    <ColumnFilterInput
                      value={colFilters.riskCategory}
                      onChange={(v) => setColFilter('riskCategory', v)}
                      placeholder="Kategori..."
                      ariaLabel="Filter kolom Risk Category"
                    />
                  </th>
                  <th className={`${mdCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.riskGroup}
                      onChange={(v) => setColFilter('riskGroup', v)}
                      placeholder="Kelompok..."
                      ariaLabel="Filter kolom Risk Group"
                    />
                  </th>
                  <th className={`${mdCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.riskId}
                      onChange={(v) => setColFilter('riskId', v)}
                      placeholder="Risk ID..."
                      ariaLabel="Filter kolom Risk ID"
                      align="center"
                    />
                  </th>
                  <th className="p-1.5 border border-[#C6DCEB]">
                    <ColumnFilterInput
                      value={colFilters.risk}
                      onChange={(v) => setColFilter('risk', v)}
                      placeholder="Cari risiko..."
                      ariaLabel="Filter kolom Risk"
                    />
                  </th>
                  <th className={`${lgCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.penyebab}
                      onChange={(v) => setColFilter('penyebab', v)}
                      placeholder="Penyebab..."
                      ariaLabel="Filter kolom Penyebab"
                    />
                  </th>
                  <th className={`${xlCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.impactDescription}
                      onChange={(v) => setColFilter('impactDescription', v)}
                      placeholder="Dampak..."
                      ariaLabel="Filter kolom Impact Description"
                    />
                  </th>
                  <th className={`${mdCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.severity}
                      onChange={(v) => setColFilter('severity', v)}
                      placeholder="1-5"
                      ariaLabel="Filter kolom Severity"
                      align="center"
                    />
                  </th>
                  <th className={`${mdCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.likelihood}
                      onChange={(v) => setColFilter('likelihood', v)}
                      placeholder="1-5"
                      ariaLabel="Filter kolom Likelihood"
                      align="center"
                    />
                  </th>
                  <th className="p-1.5 border border-[#C6DCEB]">
                    <ColumnFilterInput
                      value={colFilters.inherentRisk}
                      onChange={(v) => setColFilter('inherentRisk', v)}
                      placeholder="Skor/Lvl"
                      ariaLabel="Filter kolom Inherent Risk"
                      align="center"
                    />
                  </th>
                  <th className={`${mdCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.mitigationPlan}
                      onChange={(v) => setColFilter('mitigationPlan', v)}
                      placeholder="Mitigasi..."
                      ariaLabel="Filter kolom Mitigation Plan"
                    />
                  </th>
                  <th className={`${lgCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.riskOwner}
                      onChange={(v) => setColFilter('riskOwner', v)}
                      placeholder="Owner..."
                      ariaLabel="Filter kolom Risk Owner"
                    />
                  </th>
                  <th className={`${lgCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.dueDate}
                      onChange={(v) => setColFilter('dueDate', v)}
                      placeholder="Tahun"
                      ariaLabel="Filter kolom Due Date"
                      align="center"
                    />
                  </th>
                  <th className="no-print p-1.5 border border-[#C6DCEB] text-center">
                    {activeColFilterCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => setColFilters(EMPTY_COL_FILTERS)}
                        className="text-[10.5px] font-bold text-[#005A9C] hover:text-[#003B63] underline cursor-pointer"
                      >
                        Reset
                      </button>
                    ) : (
                      <span className="text-[10px] text-slate-400">—</span>
                    )}
                  </th>
                </tr>
              )}
            </thead>
            <tbody>
              {grouped.length === 0 ? (
                <tr>
                  <td
                    colSpan={printOnlyMode ? 13 : 14}
                    className="px-6 py-10 text-center text-xs text-slate-500 bg-white/70"
                  >
                    Tidak ada data risiko yang sesuai dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                grouped.map((grp) => (
                  <React.Fragment key={grp.group}>
                    {/* Dark Green MFK Group Sub-Header Row */}
                    <tr className="bg-[#2E7D32] text-white font-bold">
                      <td
                        colSpan={printOnlyMode ? 13 : 14}
                        className="px-3.5 py-2 text-left text-[11.5px] tracking-wide uppercase border border-[#246628]"
                      >
                        <span className="sticky left-3.5 inline-block sticky-col-print-reset">
                          {grp.banner}
                        </span>
                      </td>
                    </tr>

                    {grp.items.map((item, idx) => {
                      const isOdd = idx % 2 === 1;
                      const isHighlighted = highlightedUid === item.uid;
                      const rowBg = isHighlighted
                        ? 'bg-sky-100/95 ring-2 ring-inset ring-[#005A9C]'
                        : isOdd
                          ? 'bg-[#F2F8FC]/90'
                          : 'bg-white/95';
                      const stickyCellBg = isHighlighted
                        ? 'bg-sky-100'
                        : isOdd
                          ? 'bg-[#F2F8FC]'
                          : 'bg-white';
                      return (
                        <tr
                          key={item.uid}
                          id={`all-risk-row-${item.uid}`}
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
                          <td
                            className={`${mdCol} px-3 py-2.5 text-left align-middle text-[13px] leading-snug text-[#003B63] font-semibold border border-slate-200/90 min-w-[140px] max-w-[170px]`}
                          >
                            <div>{item.riskGroup}</div>
                            {item.isPriority && (
                              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-[#005A9C]">
                                  ★ Prioritas
                                </span>
                                {onLinkOrOpenQualityIndicator && !printOnlyMode && (
                                  <button
                                    type="button"
                                    onClick={() => onLinkOrOpenQualityIndicator(item)}
                                    title="Buka di halaman Indikator Mutu Prioritas"
                                    className="no-print inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-[#007A3D] border border-emerald-200 text-[9.5px] font-bold transition-colors cursor-pointer"
                                  >
                                    <Award className="w-2.5 h-2.5" />
                                    <span>Indikator Mutu</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                          <td
                            className={`${mdCol} px-3 py-2.5 text-center align-middle font-mono text-xs font-semibold text-[#003B63] border border-slate-200/90 min-w-[110px] max-w-[140px] whitespace-nowrap`}
                          >
                            <RiskIdInlineCell
                              value={item.riskId || ''}
                              editable={isPsqrm && !printOnlyMode}
                              onSave={(riskId) => onSaveRiskId?.(item, riskId)}
                            />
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
                            <RiskScoreCell score={item.inherentRisk} />
                          </td>
                          <td
                            className={`${mdCol} px-3 py-2.5 text-left align-middle text-[13px] leading-snug text-slate-700 border border-slate-200/90 min-w-[240px] max-w-[300px] whitespace-pre-line`}
                          >
                            {item.mitigationPlan}
                          </td>
                          <td
                            className={`${lgCol} px-3 py-2.5 text-left align-middle text-[13px] leading-snug text-slate-800 border border-slate-200/90 min-w-[115px] max-w-[145px] whitespace-pre-line`}
                          >
                            {item.riskOwner}
                          </td>
                          <td
                            className={`${lgCol} px-3 py-2.5 text-center align-middle font-mono text-xs font-semibold text-slate-700 border border-slate-200/90 tabular-nums w-[84px] min-w-[84px] max-w-[84px]`}
                          >
                            {item.dueDate}
                          </td>

                          {!printOnlyMode && (
                            <td className="no-print px-2 py-2.5 text-center align-middle border border-slate-200/90 w-[140px]">
                              <div className="inline-flex items-center justify-center gap-0.5">
                                {onAuditRisk && (
                                  <button
                                    type="button"
                                    onClick={() => onAuditRisk(item)}
                                    title="Kalibrasi skor dan klasifikasi risiko dengan AI"
                                    className="p-1.5 rounded-lg text-[#009E49] hover:bg-emerald-50 transition-colors cursor-pointer"
                                  >
                                    <Scale className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    isAdmin ? onTogglePriority(item.uid) : onRequireAdmin()
                                  }
                                  title={
                                    isAdmin
                                      ? item.isPriority
                                        ? 'Keluarkan dari Risk Priority & Indikator Mutu Prioritas'
                                        : 'Tandai sebagai Risk Priority (otomatis masuk Indikator Mutu Prioritas)'
                                      : 'Mode Lihat Saja · Masukkan PIN Admin untuk mengubah status prioritas'
                                  }
                                  className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                    item.isPriority
                                      ? 'text-amber-500 hover:bg-amber-50'
                                      : 'text-slate-300 hover:text-amber-500 hover:bg-slate-100'
                                  }`}
                                >
                                  <Star
                                    className="w-3.5 h-3.5"
                                    fill={item.isPriority ? 'currentColor' : 'none'}
                                  />
                                </button>
                                {onLinkOrOpenQualityIndicator && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      item.isPriority
                                        ? onLinkOrOpenQualityIndicator(item)
                                        : isAdmin
                                          ? onLinkOrOpenQualityIndicator(item)
                                          : onRequireAdmin()
                                    }
                                    title={
                                      item.isPriority
                                        ? 'Terhubung ke Indikator Mutu Prioritas · Klik untuk membuka'
                                        : isAdmin
                                          ? 'Tambahkan ke Indikator Mutu Prioritas (otomatis tandai Priority)'
                                          : 'Mode Lihat Saja · Masukkan PIN Admin untuk menambahkan ke Indikator Mutu'
                                    }
                                    className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                      item.isPriority
                                        ? 'text-[#009E49] hover:bg-emerald-50'
                                        : 'text-slate-300 hover:text-[#005A9C] hover:bg-sky-50'
                                    }`}
                                  >
                                    <Award className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => (allowEditRisk ? onEditRisk(item) : onRequireAdmin())}
                                  title={
                                    allowEditRisk
                                      ? 'Edit risiko'
                                      : 'Mode Lihat Saja · Masukkan PIN untuk mengedit'
                                  }
                                  className="p-1.5 rounded-lg text-[#005A9C] hover:bg-sky-50 transition-colors cursor-pointer"
                                >
                                  {allowEditRisk ? (
                                    <Edit3 className="w-3.5 h-3.5" />
                                  ) : (
                                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    isAdmin ? onDeleteRisk(item.uid) : onRequireAdmin()
                                  }
                                  title={
                                    isAdmin
                                      ? 'Hapus risiko'
                                      : 'Mode Lihat Saja · Masukkan PIN Admin untuk menghapus'
                                  }
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-red-50 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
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
