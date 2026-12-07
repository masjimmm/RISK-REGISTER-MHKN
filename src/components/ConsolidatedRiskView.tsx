import React, { useMemo, useState } from 'react';
import { Columns3, RotateCcw } from 'lucide-react';
import { ConsolidationSummaryRow, DocumentMetadata } from '../types/riskRegister';
import { DashboardAnalytics } from '../lib/riskEngine';
import { SheetDocumentHeader } from './RiskBadgeHeader';
import { ColumnFilterInput } from './ColumnFilterInput';

interface ConsolidatedRiskViewProps {
  metadata: DocumentMetadata;
  analytics: DashboardAnalytics;
  printOnlyMode?: boolean;
}

interface SummaryColumnFilters {
  no: string;
  label: string;
  total: string;
  low: string;
  medium: string;
  high: string;
}

const EMPTY_SUMMARY_FILTERS: SummaryColumnFilters = {
  no: '',
  label: '',
  total: '',
  low: '',
  medium: '',
  high: '',
};

function matchesSummary(val: string | number, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return String(val).toLowerCase().includes(q);
}

function filterSummaryRows(rows: ConsolidationSummaryRow[], filters: SummaryColumnFilters) {
  const filtered = rows.filter(
    (r) =>
      matchesSummary(r.no, filters.no) &&
      matchesSummary(r.label, filters.label) &&
      matchesSummary(r.total, filters.total) &&
      matchesSummary(r.low, filters.low) &&
      matchesSummary(r.medium, filters.medium) &&
      matchesSummary(r.high, filters.high)
  );
  const totals = filtered.reduce(
    (acc, row) => ({
      total: acc.total + row.total,
      low: acc.low + row.low,
      medium: acc.medium + row.medium,
      high: acc.high + row.high,
    }),
    { total: 0, low: 0, medium: 0, high: 0 }
  );
  return { rows: filtered, totals };
}

export function ConsolidatedRiskView({
  metadata,
  analytics,
  printOnlyMode = false,
}: ConsolidatedRiskViewProps) {
  const [scope, setScope] = useState<'all' | 'priority'>('all');
  const [catFilters, setCatFilters] = useState<SummaryColumnFilters>(EMPTY_SUMMARY_FILTERS);
  const [grpFilters, setGrpFilters] = useState<SummaryColumnFilters>(EMPTY_SUMMARY_FILTERS);
  const [showAllColsMobile, setShowAllColsMobile] = useState(false);

  const rawCategoryData =
    scope === 'all'
      ? analytics.categoryConsolidation
      : analytics.priorityCategoryConsolidation;
  const rawGroupData =
    scope === 'all'
      ? analytics.groupConsolidation
      : analytics.priorityGroupConsolidation;

  const categoryData = useMemo(
    () => (printOnlyMode ? rawCategoryData : filterSummaryRows(rawCategoryData.rows, catFilters)),
    [rawCategoryData, catFilters, printOnlyMode]
  );

  const groupData = useMemo(
    () => (printOnlyMode ? rawGroupData : filterSummaryRows(rawGroupData.rows, grpFilters)),
    [rawGroupData, grpFilters, printOnlyMode]
  );

  const hasCatFilters = Object.values(catFilters).some((v) => v.trim().length > 0);
  const hasGrpFilters = Object.values(grpFilters).some((v) => v.trim().length > 0);

  const smCol = printOnlyMode || showAllColsMobile ? '' : 'hidden sm:table-cell print:table-cell';

  return (
    <div className="space-y-5 animate-ios-in">
      <SheetDocumentHeader
        title={`CONSOLIDATED RISK ASSESSMENT FMS-GA TAHUN ${metadata.tahun}`}
        metadata={metadata}
      />

      {/* Interactive Scope Segmented Control */}
      {!printOnlyMode && (
        <div className="no-print flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            Rekapitulasi otomatis berdasarkan skor Inherent Risk: Low 1–4 · Medium 5–11 · High
            12–25.
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(hasCatFilters || hasGrpFilters) && (
              <button
                type="button"
                onClick={() => {
                  setCatFilters(EMPTY_SUMMARY_FILTERS);
                  setGrpFilters(EMPTY_SUMMARY_FILTERS);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/80 hover:bg-white border border-[#C6DCEB] text-xs font-semibold text-[#005A9C] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Filter</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowAllColsMobile((v) => !v)}
              className="sm:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/85 hover:bg-white border border-[#C6DCEB] text-xs font-semibold text-[#003B63] cursor-pointer"
            >
              <Columns3 className="w-3.5 h-3.5 text-[#005A9C]" />
              <span>{showAllColsMobile ? 'Mode Ringkas' : 'Semua Kolom'}</span>
            </button>

            <div className="inline-flex items-center p-1 rounded-xl bg-white/75 border border-[#C6DCEB]">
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
      )}

      {/* Side-by-Side Official Consolidation Tables */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 print-break-avoid">
        {/* LEFT TABLE: RISK CATEGORY */}
        <div className="liquid-glass overflow-hidden">
          <div className="bg-[#003B63] text-white px-4 py-3 text-center font-bold text-xs tracking-wide uppercase">
            CONSOLIDATED RISK ASSESSMENT DIVISI {metadata.unit}-GA {metadata.tahun} BERDASARKAN
            RISK CATEGORY
          </div>
          <div className="overflow-x-auto ehs-scroll">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 z-20">
                <tr>
                  <th className="px-3 py-2.5 text-center align-middle font-bold bg-[#005A9C] text-white border border-slate-300/70 w-[56px] min-w-[56px] max-w-[56px] sticky left-0 z-30 sticky-col-print-reset">
                    Nomor
                  </th>
                  <th className="px-3 py-2.5 text-center align-middle font-bold bg-[#005A9C] text-white border border-slate-300/70 min-w-[165px] sticky left-[56px] z-30 sticky-col-divider sticky-col-print-reset">
                    RISK CATEGORY
                  </th>
                  <th className="px-3 py-2.5 text-center align-middle font-bold bg-[#005A9C] text-white border border-slate-300/70 whitespace-nowrap w-24">
                    Total Risks
                  </th>
                  <th
                    className={`${smCol} px-3 py-2.5 text-center align-middle font-bold bg-[#009E49] text-white border border-slate-300/70 w-20`}
                  >
                    Low
                  </th>
                  <th
                    className={`${smCol} px-3 py-2.5 text-center align-middle font-bold bg-[#F59E0B] text-slate-950 border border-slate-300/70 w-20`}
                  >
                    Medium
                  </th>
                  <th className="px-3 py-2.5 text-center align-middle font-bold bg-[#DC2626] text-white border border-slate-300/70 w-20">
                    High
                  </th>
                </tr>

                {!printOnlyMode && (
                  <tr className="no-print bg-[#EBF4FA]">
                    <th className="p-1.5 border border-[#C6DCEB] sticky left-0 z-30 bg-[#EBF4FA] sticky-col-print-reset">
                      <ColumnFilterInput
                        value={catFilters.no}
                        onChange={(v) => setCatFilters((p) => ({ ...p, no: v }))}
                        placeholder="No"
                        ariaLabel="Filter Nomor tabel Risk Category"
                        align="center"
                      />
                    </th>
                    <th className="p-1.5 border border-[#C6DCEB] sticky left-[56px] z-30 bg-[#EBF4FA] sticky-col-divider sticky-col-print-reset">
                      <ColumnFilterInput
                        value={catFilters.label}
                        onChange={(v) => setCatFilters((p) => ({ ...p, label: v }))}
                        placeholder="Filter kategori..."
                        ariaLabel="Filter nama Risk Category"
                      />
                    </th>
                    <th className="p-1.5 border border-[#C6DCEB]">
                      <ColumnFilterInput
                        value={catFilters.total}
                        onChange={(v) => setCatFilters((p) => ({ ...p, total: v }))}
                        placeholder="Total"
                        ariaLabel="Filter Total Risks Category"
                        align="center"
                      />
                    </th>
                    <th className={`${smCol} p-1.5 border border-[#C6DCEB]`}>
                      <ColumnFilterInput
                        value={catFilters.low}
                        onChange={(v) => setCatFilters((p) => ({ ...p, low: v }))}
                        placeholder="Low"
                        ariaLabel="Filter Low Risk Category"
                        align="center"
                      />
                    </th>
                    <th className={`${smCol} p-1.5 border border-[#C6DCEB]`}>
                      <ColumnFilterInput
                        value={catFilters.medium}
                        onChange={(v) => setCatFilters((p) => ({ ...p, medium: v }))}
                        placeholder="Med"
                        ariaLabel="Filter Medium Risk Category"
                        align="center"
                      />
                    </th>
                    <th className="p-1.5 border border-[#C6DCEB]">
                      <ColumnFilterInput
                        value={catFilters.high}
                        onChange={(v) => setCatFilters((p) => ({ ...p, high: v }))}
                        placeholder="High"
                        ariaLabel="Filter High Risk Category"
                        align="center"
                      />
                    </th>
                  </tr>
                )}
              </thead>
              <tbody>
                {categoryData.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-xs text-slate-500 bg-white/80"
                    >
                      Tidak ada kategori risiko yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  categoryData.rows.map((row, idx) => {
                    const stickyBg = idx % 2 === 1 ? 'bg-[#F2F8FC]' : 'bg-white';
                    return (
                      <tr
                        key={row.label}
                        className={idx % 2 === 1 ? 'bg-[#F2F8FC]/70' : 'bg-white/75'}
                      >
                        <td
                          className={`px-3 py-2.5 text-center align-middle font-mono font-semibold text-slate-600 border border-slate-200/80 tabular-nums w-[56px] min-w-[56px] max-w-[56px] sticky left-0 z-10 ${stickyBg} sticky-col-print-reset`}
                        >
                          {row.no}
                        </td>
                        <td
                          className={`px-3 py-2.5 align-middle font-semibold text-[#003B63] border border-slate-200/80 sticky left-[56px] z-10 ${stickyBg} sticky-col-divider sticky-col-print-reset`}
                        >
                          {row.label}
                        </td>
                        <td className="px-3 py-2.5 text-center align-middle font-mono font-bold text-[#003B63] border border-slate-200/80 tabular-nums">
                          {row.total}
                        </td>
                        <td
                          className={`${smCol} px-3 py-2.5 text-center align-middle font-mono font-semibold bg-[#DCFCE7]/55 text-[#15803D] border border-slate-200/80 tabular-nums`}
                        >
                          {row.low}
                        </td>
                        <td
                          className={`${smCol} px-3 py-2.5 text-center align-middle font-mono font-semibold bg-[#FEF3C7]/65 text-[#B45309] border border-slate-200/80 tabular-nums`}
                        >
                          {row.medium}
                        </td>
                        <td className="px-3 py-2.5 text-center align-middle font-mono font-semibold bg-[#FEE2E2]/65 text-[#B91C1C] border border-slate-200/80 tabular-nums">
                          {row.high}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot>
                <tr className="bg-[#E6F1F8] font-bold text-[#003B63]">
                  <td
                    colSpan={2}
                    className="px-3 py-2.5 text-right align-middle uppercase tracking-wide border border-slate-300/80 sticky left-0 z-10 bg-[#E6F1F8] sticky-col-divider sticky-col-print-reset"
                  >
                    Total Risks
                  </td>
                  <td className="px-3 py-2.5 text-center align-middle font-mono text-sm border border-slate-300/80 tabular-nums">
                    {categoryData.totals.total}
                  </td>
                  <td
                    className={`${smCol} px-3 py-2.5 text-center align-middle font-mono text-sm text-[#15803D] bg-[#DCFCE7] border border-slate-300/80 tabular-nums`}
                  >
                    {categoryData.totals.low}
                  </td>
                  <td
                    className={`${smCol} px-3 py-2.5 text-center align-middle font-mono text-sm text-[#B45309] bg-[#FEF3C7] border border-slate-300/80 tabular-nums`}
                  >
                    {categoryData.totals.medium}
                  </td>
                  <td className="px-3 py-2.5 text-center align-middle font-mono text-sm text-[#B91C1C] bg-[#FEE2E2] border border-slate-300/80 tabular-nums">
                    {categoryData.totals.high}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* RIGHT TABLE: RISK GROUP */}
        <div className="liquid-glass overflow-hidden">
          <div className="bg-[#003B63] text-white px-4 py-3 text-center font-bold text-xs tracking-wide uppercase">
            CONSOLIDATED RISK ASSESSMENT DIVISI {metadata.unit}-GA {metadata.tahun} BERDASARKAN
            RISK GROUP
          </div>
          <div className="overflow-x-auto ehs-scroll">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 z-20">
                <tr>
                  <th className="px-3 py-2.5 text-center align-middle font-bold bg-[#005A9C] text-white border border-slate-300/70 w-[56px] min-w-[56px] max-w-[56px] sticky left-0 z-30 sticky-col-print-reset">
                    Nomor
                  </th>
                  <th className="px-3 py-2.5 text-center align-middle font-bold bg-[#005A9C] text-white border border-slate-300/70 min-w-[180px] sticky left-[56px] z-30 sticky-col-divider sticky-col-print-reset">
                    RISK GROUP
                  </th>
                  <th className="px-3 py-2.5 text-center align-middle font-bold bg-[#005A9C] text-white border border-slate-300/70 whitespace-nowrap w-24">
                    Total Risks
                  </th>
                  <th
                    className={`${smCol} px-3 py-2.5 text-center align-middle font-bold bg-[#009E49] text-white border border-slate-300/70 w-20`}
                  >
                    Low
                  </th>
                  <th
                    className={`${smCol} px-3 py-2.5 text-center align-middle font-bold bg-[#F59E0B] text-slate-950 border border-slate-300/70 w-20`}
                  >
                    Medium
                  </th>
                  <th className="px-3 py-2.5 text-center align-middle font-bold bg-[#DC2626] text-white border border-slate-300/70 w-20">
                    High
                  </th>
                </tr>

                {!printOnlyMode && (
                  <tr className="no-print bg-[#EBF4FA]">
                    <th className="p-1.5 border border-[#C6DCEB] sticky left-0 z-30 bg-[#EBF4FA] sticky-col-print-reset">
                      <ColumnFilterInput
                        value={grpFilters.no}
                        onChange={(v) => setGrpFilters((p) => ({ ...p, no: v }))}
                        placeholder="No"
                        ariaLabel="Filter Nomor tabel Risk Group"
                        align="center"
                      />
                    </th>
                    <th className="p-1.5 border border-[#C6DCEB] sticky left-[56px] z-30 bg-[#EBF4FA] sticky-col-divider sticky-col-print-reset">
                      <ColumnFilterInput
                        value={grpFilters.label}
                        onChange={(v) => setGrpFilters((p) => ({ ...p, label: v }))}
                        placeholder="Filter kelompok MFK..."
                        ariaLabel="Filter nama Risk Group"
                      />
                    </th>
                    <th className="p-1.5 border border-[#C6DCEB]">
                      <ColumnFilterInput
                        value={grpFilters.total}
                        onChange={(v) => setGrpFilters((p) => ({ ...p, total: v }))}
                        placeholder="Total"
                        ariaLabel="Filter Total Risks Group"
                        align="center"
                      />
                    </th>
                    <th className={`${smCol} p-1.5 border border-[#C6DCEB]`}>
                      <ColumnFilterInput
                        value={grpFilters.low}
                        onChange={(v) => setGrpFilters((p) => ({ ...p, low: v }))}
                        placeholder="Low"
                        ariaLabel="Filter Low Risk Group"
                        align="center"
                      />
                    </th>
                    <th className={`${smCol} p-1.5 border border-[#C6DCEB]`}>
                      <ColumnFilterInput
                        value={grpFilters.medium}
                        onChange={(v) => setGrpFilters((p) => ({ ...p, medium: v }))}
                        placeholder="Med"
                        ariaLabel="Filter Medium Risk Group"
                        align="center"
                      />
                    </th>
                    <th className="p-1.5 border border-[#C6DCEB]">
                      <ColumnFilterInput
                        value={grpFilters.high}
                        onChange={(v) => setGrpFilters((p) => ({ ...p, high: v }))}
                        placeholder="High"
                        ariaLabel="Filter High Risk Group"
                        align="center"
                      />
                    </th>
                  </tr>
                )}
              </thead>
              <tbody>
                {groupData.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-8 text-center text-xs text-slate-500 bg-white/80"
                    >
                      Tidak ada kelompok MFK yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  groupData.rows.map((row, idx) => {
                    const stickyBg = idx % 2 === 1 ? 'bg-[#F2F8FC]' : 'bg-white';
                    return (
                      <tr
                        key={row.label}
                        className={idx % 2 === 1 ? 'bg-[#F2F8FC]/70' : 'bg-white/75'}
                      >
                        <td
                          className={`px-3 py-2.5 text-center align-middle font-mono font-semibold text-slate-600 border border-slate-200/80 tabular-nums w-[56px] min-w-[56px] max-w-[56px] sticky left-0 z-10 ${stickyBg} sticky-col-print-reset`}
                        >
                          {row.no}
                        </td>
                        <td
                          className={`px-3 py-2.5 align-middle font-semibold text-[#003B63] border border-slate-200/80 sticky left-[56px] z-10 ${stickyBg} sticky-col-divider sticky-col-print-reset`}
                        >
                          {row.label}
                        </td>
                        <td className="px-3 py-2.5 text-center align-middle font-mono font-bold text-[#003B63] border border-slate-200/80 tabular-nums">
                          {row.total}
                        </td>
                        <td
                          className={`${smCol} px-3 py-2.5 text-center align-middle font-mono font-semibold bg-[#DCFCE7]/55 text-[#15803D] border border-slate-200/80 tabular-nums`}
                        >
                          {row.low}
                        </td>
                        <td
                          className={`${smCol} px-3 py-2.5 text-center align-middle font-mono font-semibold bg-[#FEF3C7]/65 text-[#B45309] border border-slate-200/80 tabular-nums`}
                        >
                          {row.medium}
                        </td>
                        <td className="px-3 py-2.5 text-center align-middle font-mono font-semibold bg-[#FEE2E2]/65 text-[#B91C1C] border border-slate-200/80 tabular-nums">
                          {row.high}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot>
                <tr className="bg-[#E6F1F8] font-bold text-[#003B63]">
                  <td
                    colSpan={2}
                    className="px-3 py-2.5 text-right align-middle uppercase tracking-wide border border-slate-300/80 sticky left-0 z-10 bg-[#E6F1F8] sticky-col-divider sticky-col-print-reset"
                  >
                    Total Risks
                  </td>
                  <td className="px-3 py-2.5 text-center align-middle font-mono text-sm border border-slate-300/80 tabular-nums">
                    {groupData.totals.total}
                  </td>
                  <td
                    className={`${smCol} px-3 py-2.5 text-center align-middle font-mono text-sm text-[#15803D] bg-[#DCFCE7] border border-slate-300/80 tabular-nums`}
                  >
                    {groupData.totals.low}
                  </td>
                  <td
                    className={`${smCol} px-3 py-2.5 text-center align-middle font-mono text-sm text-[#B45309] bg-[#FEF3C7] border border-slate-300/80 tabular-nums`}
                  >
                    {groupData.totals.medium}
                  </td>
                  <td className="px-3 py-2.5 text-center align-middle font-mono text-sm text-[#B91C1C] bg-[#FEE2E2] border border-slate-300/80 tabular-nums">
                    {groupData.totals.high}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
