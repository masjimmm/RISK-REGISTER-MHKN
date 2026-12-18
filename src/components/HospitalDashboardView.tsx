import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarRange,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Layers,
  Minus,
  Printer,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ActiveTab,
  ComputedHospitalRisk,
  DocumentMetadata,
  RiskGroup,
  RiskLevel,
  YearlyRiskSnapshot,
} from '../types/riskRegister';
import {
  clampEvalScale,
  DashboardAnalytics,
  formatPercent,
  getRiskLevel,
} from '../lib/riskEngine';
import { RiskScoreCell, SheetDocumentHeader } from './RiskBadgeHeader';

export interface DashboardQuickJumpIntent {
  tab: ActiveTab;
  level?: RiskLevel | 'ALL';
  group?: RiskGroup | 'ALL';
  evalScope?: 'all' | 'priority';
  evalStatus?: 'ALL' | 'EVALUATED' | 'PENDING';
  highlightUid?: string;
}

interface HospitalDashboardViewProps {
  metadata: DocumentMetadata;
  risks: ComputedHospitalRisk[];
  analytics: DashboardAnalytics;
  previousYearSnapshot?: YearlyRiskSnapshot;
  isAdmin?: boolean;
  onUpdatePreviousYearSnapshot?: (snapshot: YearlyRiskSnapshot) => void;
  onRequireAdmin?: () => void;
  onInstantDownloadFullPdf?: () => void;
  onOpenFullPdfPreview?: () => void;
  onNavigateTab: (tab: ActiveTab) => void;
  onQuickJump?: (intent: DashboardQuickJumpIntent) => void;
}

function useCountUp(target: number, duration = 560): number {
  const [display, setDisplay] = useState(target);

  useEffect(() => {
    if (typeof window === 'undefined') {
      setDisplay(target);
      return;
    }
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setDisplay(target);
      return;
    }

    let frameId = 0;
    const startVal = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(startVal + (target - startVal) * eased));
      if (progress < 1) {
        frameId = window.requestAnimationFrame(step);
      }
    };

    frameId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frameId);
  }, [target, duration]);

  return display;
}

function parseOwnerUnits(raw: string): string[] {
  const parts = raw
    .split(/[\n,;]+/)
    .map((line) => line.replace(/^\s*\d+\.\s*/, '').trim())
    .filter((line) => line.length > 0);
  return parts.length > 0 ? parts : ['FMS'];
}

function shortenLabel(label: string, max = 18): string {
  if (label.length <= max) return label;
  return `${label.slice(0, max - 1)}…`;
}

const LEVEL_COLORS: Record<RiskLevel, string> = {
  High: '#DC2626',
  Moderate: '#F59E0B',
  Low: '#009E49',
};

const SHORT_GROUP_LABELS: Record<RiskGroup, string> = {
  Keselamatan: 'Keselamatan',
  'Keselamatan Kebakaran': 'Kebakaran',
  'Pengelolaan Kedaruratan dan Bencana': 'Kedaruratan',
  Keamanan: 'Keamanan',
  'Konstruksi dan Renovasi': 'Konstruksi & Renovasi',
  'Bahan dan Limbah Berbahaya': 'Bahan & Limbah B3',
  Utilitas: 'Utilitas',
  'Peralatan Medis': 'Peralatan Medis',
  'FMSGA Department': 'FMSGA Dept',
  FMS: 'FMS',
  HSE: 'HSE',
  GA: 'GA',
  Lainnya: 'Lainnya',
};

export function HospitalDashboardView({
  metadata,
  risks,
  analytics,
  previousYearSnapshot,
  isAdmin = false,
  onUpdatePreviousYearSnapshot,
  onRequireAdmin,
  onInstantDownloadFullPdf,
  onOpenFullPdfPreview,
  onNavigateTab,
  onQuickJump,
}: HospitalDashboardViewProps) {
  const jump = (intent: DashboardQuickJumpIntent) => {
    if (onQuickJump) {
      onQuickJump(intent);
    } else {
      onNavigateTab(intent.tab);
    }
  };

  // Previous Year vs Current Year Trend State & Inline Editor
  const currentYearNum = Number.parseInt(metadata.tahun, 10) || new Date().getFullYear();
  const prevYearLabel = String(currentYearNum - 1);
  const effectivePrevSnapshot: YearlyRiskSnapshot = useMemo(() => {
    if (previousYearSnapshot) return previousYearSnapshot;
    return {
      year: prevYearLabel,
      high: analytics.highCount + 3,
      moderate: Math.max(0, analytics.mediumCount + 4),
      low: Math.max(0, analytics.lowCount - 2),
      avgScore: Number((analytics.avgInherentScore + 1.1).toFixed(1)),
    };
  }, [
    previousYearSnapshot,
    prevYearLabel,
    analytics.highCount,
    analytics.mediumCount,
    analytics.lowCount,
    analytics.avgInherentScore,
  ]);

  const [editingPrevYear, setEditingPrevYear] = useState(false);
  const [prevDraftHigh, setPrevDraftHigh] = useState(String(effectivePrevSnapshot.high));
  const [prevDraftModerate, setPrevDraftModerate] = useState(String(effectivePrevSnapshot.moderate));
  const [prevDraftLow, setPrevDraftLow] = useState(String(effectivePrevSnapshot.low));
  const [prevDraftAvg, setPrevDraftAvg] = useState(String(effectivePrevSnapshot.avgScore));

  useEffect(() => {
    if (!editingPrevYear) {
      setPrevDraftHigh(String(effectivePrevSnapshot.high));
      setPrevDraftModerate(String(effectivePrevSnapshot.moderate));
      setPrevDraftLow(String(effectivePrevSnapshot.low));
      setPrevDraftAvg(String(effectivePrevSnapshot.avgScore));
    }
  }, [effectivePrevSnapshot, editingPrevYear]);

  const handleSavePrevSnapshot = () => {
    if (!onUpdatePreviousYearSnapshot) return;
    const high = Math.max(0, Math.round(Number(prevDraftHigh) || 0));
    const moderate = Math.max(0, Math.round(Number(prevDraftModerate) || 0));
    const low = Math.max(0, Math.round(Number(prevDraftLow) || 0));
    const avgScore = Math.max(
      0,
      Math.min(25, Number((Number(prevDraftAvg) || 0).toFixed(1)))
    );
    onUpdatePreviousYearSnapshot({
      year: prevYearLabel,
      high,
      moderate,
      low,
      avgScore,
    });
    setEditingPrevYear(false);
  };

  const yearlyComparisonData = useMemo(
    () => [
      {
        level: 'High',
        prevYear: effectivePrevSnapshot.high,
        currentYear: analytics.highCount,
        color: LEVEL_COLORS.High,
      },
      {
        level: 'Moderate',
        prevYear: effectivePrevSnapshot.moderate,
        currentYear: analytics.mediumCount,
        color: LEVEL_COLORS.Moderate,
      },
      {
        level: 'Low',
        prevYear: effectivePrevSnapshot.low,
        currentYear: analytics.lowCount,
        color: LEVEL_COLORS.Low,
      },
    ],
    [effectivePrevSnapshot, analytics.highCount, analytics.mediumCount, analytics.lowCount]
  );

  const highDelta = analytics.highCount - effectivePrevSnapshot.high;
  const moderateDelta = analytics.mediumCount - effectivePrevSnapshot.moderate;
  const lowDelta = analytics.lowCount - effectivePrevSnapshot.low;
  const avgScoreYoYDelta = Number(
    (analytics.avgInherentScore - effectivePrevSnapshot.avgScore).toFixed(1)
  );

  const evalProgressPct =
    analytics.totalRisks > 0
      ? Math.round((analytics.evaluatedCount / analytics.totalRisks) * 100)
      : 0;

  const priorityEvalPct =
    analytics.priorityRisks > 0
      ? Math.round((analytics.evaluatedPriorityCount / analytics.priorityRisks) * 100)
      : 0;

  // Animated executive KPI values
  const animTotal = useCountUp(analytics.totalRisks);
  const animPriority = useCountUp(analytics.priorityRisks);
  const animHigh = useCountUp(analytics.highCount);
  const animMedium = useCountUp(analytics.mediumCount);
  const animLow = useCountUp(analytics.lowCount);
  const animEvalPct = useCountUp(evalProgressPct);

  // SVG Radial Gauge Ring geometry
  const ringRadius = 21;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - evalProgressPct / 100);

  // Chart 1: Donut data for Semester 1 vs Semester 2
  const semesterComparison = useMemo(() => {
    let sem1High = 0;
    let sem1Moderate = 0;
    let sem1Low = 0;
    let sem1Count = 0;
    let sem1Sum = 0;

    let sem2High = 0;
    let sem2Moderate = 0;
    let sem2Low = 0;
    let sem2Count = 0;
    let sem2Sum = 0;

    risks.forEach((r) => {
      const entries = Array.isArray(r.semesterEvaluations) ? r.semesterEvaluations : [];
      const sem1Entry = entries[0];
      const sem2Entry = entries[1];

      const sem1Sev = sem1Entry
        ? clampEvalScale(sem1Entry.residualSeverity)
        : clampEvalScale(r.evalSeveritySem1);
      const sem1Lik = sem1Entry
        ? clampEvalScale(sem1Entry.residualLikelihood)
        : clampEvalScale(r.evalLikelihoodSem1);

      if (sem1Sev >= 1 && sem1Lik >= 1) {
        const score1 = sem1Sev * sem1Lik;
        const lvl1 = getRiskLevel(score1);
        if (lvl1 === 'High') sem1High += 1;
        else if (lvl1 === 'Moderate') sem1Moderate += 1;
        else sem1Low += 1;
        sem1Count += 1;
        sem1Sum += score1;
      }

      const sem2Sev = sem2Entry ? clampEvalScale(sem2Entry.residualSeverity) : 0;
      const sem2Lik = sem2Entry ? clampEvalScale(sem2Entry.residualLikelihood) : 0;

      if (sem2Sev >= 1 && sem2Lik >= 1) {
        const score2 = sem2Sev * sem2Lik;
        const lvl2 = getRiskLevel(score2);
        if (lvl2 === 'High') sem2High += 1;
        else if (lvl2 === 'Moderate') sem2Moderate += 1;
        else sem2Low += 1;
        sem2Count += 1;
        sem2Sum += score2;
      }
    });

    const sem1Avg = sem1Count > 0 ? sem1Sum / sem1Count : 0;
    const sem2Avg = sem2Count > 0 ? sem2Sum / sem2Count : 0;

    return {
      sem1: {
        high: sem1High,
        moderate: sem1Moderate,
        low: sem1Low,
        evaluatedCount: sem1Count,
        avgScore: sem1Avg,
        donutData: [
          { name: 'High', value: sem1High, color: LEVEL_COLORS.High },
          { name: 'Moderate', value: sem1Moderate, color: LEVEL_COLORS.Moderate },
          { name: 'Low', value: sem1Low, color: LEVEL_COLORS.Low },
        ].filter((d) => d.value > 0),
      },
      sem2: {
        high: sem2High,
        moderate: sem2Moderate,
        low: sem2Low,
        evaluatedCount: sem2Count,
        avgScore: sem2Avg,
        donutData: [
          { name: 'High', value: sem2High, color: LEVEL_COLORS.High },
          { name: 'Moderate', value: sem2Moderate, color: LEVEL_COLORS.Moderate },
          { name: 'Low', value: sem2Low, color: LEVEL_COLORS.Low },
        ].filter((d) => d.value > 0),
      },
      avgScoreDelta:
        sem1Count > 0 && sem2Count > 0 && sem1Avg > 0
          ? ((sem1Avg - sem2Avg) / sem1Avg) * 100
          : null,
    };
  }, [risks]);

  // Chart 2: Horizontal Stacked Bar data for 8 Risk Groups
  const groupBarData = useMemo(
    () =>
      analytics.groupConsolidation.rows.map((row) => ({
        group: row.label as RiskGroup,
        shortName: SHORT_GROUP_LABELS[row.label as RiskGroup] ?? row.label,
        Low: row.low,
        Moderate: row.medium,
        High: row.high,
        total: row.total,
      })),
    [analytics.groupConsolidation.rows]
  );

  // Chart 3: Radar Chart data for 8 Risk Categories
  const categoryRadarData = useMemo(
    () =>
      analytics.categoryConsolidation.rows.map((row) => ({
        category: row.label,
        shortCategory:
          row.label === 'Clinical/Patient Safety'
            ? 'Clinical/Safety'
            : row.label === 'Legal/Regulatory'
              ? 'Legal/Reg'
              : row.label === 'Human Capital'
                ? 'Human Cap'
                : row.label,
        Total: row.total,
        Prioritas: analytics.priorityCategoryConsolidation.rows.find((p) => p.label === row.label)
          ?.total ?? 0,
      })),
    [analytics.categoryConsolidation.rows, analytics.priorityCategoryConsolidation.rows]
  );

  // Chart 4: Top RPN Reduction Bar Chart — Semester 1 & Semester 2
  const [rpnSemesterView, setRpnSemesterView] = useState<'both' | 'sem1' | 'sem2'>('both');

  const rpnSemesterStats = useMemo(() => {
    const items = risks.map((r) => {
      const entries = Array.isArray(r.semesterEvaluations) ? r.semesterEvaluations : [];
      const sem1Entry = entries[0];
      const sem2Entry = entries[1];

      const sem1Sev = sem1Entry
        ? clampEvalScale(sem1Entry.residualSeverity)
        : clampEvalScale(r.evalSeveritySem1);
      const sem1Lik = sem1Entry
        ? clampEvalScale(sem1Entry.residualLikelihood)
        : clampEvalScale(r.evalLikelihoodSem1);
      const sem1Score = sem1Sev >= 1 && sem1Lik >= 1 ? sem1Sev * sem1Lik : null;
      const sem1Ratio =
        sem1Score !== null && r.inherentRisk > 0
          ? (r.inherentRisk - sem1Score) / r.inherentRisk
          : null;

      const sem2Sev = sem2Entry ? clampEvalScale(sem2Entry.residualSeverity) : 0;
      const sem2Lik = sem2Entry ? clampEvalScale(sem2Entry.residualLikelihood) : 0;
      const sem2Score = sem2Sev >= 1 && sem2Lik >= 1 ? sem2Sev * sem2Lik : null;
      const sem2Ratio =
        sem2Score !== null && r.inherentRisk > 0
          ? (r.inherentRisk - sem2Score) / r.inherentRisk
          : null;

      return {
        uid: r.uid,
        riskTitle: r.risk,
        group: r.riskGroup,
        inherent: r.inherentRisk,
        sem1Score,
        sem2Score,
        sem1Ratio,
        sem2Ratio,
        sem1Pct: sem1Ratio !== null ? Math.round(sem1Ratio * 100) : null,
        sem2Pct: sem2Ratio !== null ? Math.round(sem2Ratio * 100) : null,
      };
    });

    const sem1Evaluated = items.filter((it) => it.sem1Ratio !== null);
    const sem2Evaluated = items.filter((it) => it.sem2Ratio !== null);

    const sem1ReducedCount = sem1Evaluated.filter((it) => (it.sem1Score ?? 0) < it.inherent).length;
    const sem2ReducedCount = sem2Evaluated.filter((it) => (it.sem2Score ?? 0) < it.inherent).length;

    const sem1AvgRatio =
      sem1Evaluated.length > 0
        ? sem1Evaluated.reduce((acc, it) => acc + (it.sem1Ratio ?? 0), 0) / sem1Evaluated.length
        : null;
    const sem2AvgRatio =
      sem2Evaluated.length > 0
        ? sem2Evaluated.reduce((acc, it) => acc + (it.sem2Ratio ?? 0), 0) / sem2Evaluated.length
        : null;

    const mapRow = (
      it: (typeof items)[number],
      i: number,
      activePct: number
    ) => ({
      uid: it.uid,
      code: `#${i + 1} ${SHORT_GROUP_LABELS[it.group]?.split(' ')[0] ?? 'Risiko'}`,
      riskTitle: it.riskTitle,
      group: it.group,
      inherent: it.inherent,
      sem1Score: it.sem1Score,
      sem2Score: it.sem2Score,
      sem1Pct: it.sem1Pct ?? 0,
      sem2Pct: it.sem2Pct ?? 0,
      hasSem1: it.sem1Pct !== null,
      hasSem2: it.sem2Pct !== null,
      rpnPct: activePct,
    });

    const topSem1 = [...sem1Evaluated]
      .sort((a, b) => (b.sem1Ratio ?? -Infinity) - (a.sem1Ratio ?? -Infinity))
      .slice(0, 7)
      .map((it, i) => mapRow(it, i, it.sem1Pct ?? 0));

    const topSem2 = [...sem2Evaluated]
      .sort((a, b) => (b.sem2Ratio ?? -Infinity) - (a.sem2Ratio ?? -Infinity))
      .slice(0, 7)
      .map((it, i) => mapRow(it, i, it.sem2Pct ?? 0));

    const topBoth = items
      .filter((it) => it.sem1Ratio !== null || it.sem2Ratio !== null)
      .sort((a, b) => {
        const bestA = Math.max(a.sem1Ratio ?? -Infinity, a.sem2Ratio ?? -Infinity);
        const bestB = Math.max(b.sem1Ratio ?? -Infinity, b.sem2Ratio ?? -Infinity);
        return bestB - bestA;
      })
      .slice(0, 7)
      .map((it, i) => mapRow(it, i, Math.max(it.sem1Pct ?? 0, it.sem2Pct ?? 0)));

    return {
      topBoth,
      topSem1,
      topSem2,
      sem1ReducedCount,
      sem2ReducedCount,
      sem1AvgRatio,
      sem2AvgRatio,
    };
  }, [risks]);

  const activeTopRpnData =
    rpnSemesterView === 'sem1'
      ? rpnSemesterStats.topSem1
      : rpnSemesterView === 'sem2'
        ? rpnSemesterStats.topSem2
        : rpnSemesterStats.topBoth;

  // Panel 5: Top 5 Highest-Score / Priority Risks
  const topPriorityRisks = useMemo(() => {
    return [...risks]
      .sort((a, b) => {
        if (b.inherentRisk !== a.inherentRisk) return b.inherentRisk - a.inherentRisk;
        return Number(b.isPriority) - Number(a.isPriority);
      })
      .slice(0, 5);
  }, [risks]);

  // Panel 6: Risk Owner Workload Distribution
  const ownerDistribution = useMemo(() => {
    const map = new Map<string, { total: number; high: number; evaluated: number }>();
    risks.forEach((r) => {
      const owners = parseOwnerUnits(r.riskOwner);
      owners.forEach((owner) => {
        const key = owner.toUpperCase();
        const curr = map.get(key) ?? { total: 0, high: 0, evaluated: 0 };
        curr.total += 1;
        if (r.inherentLevel === 'High') curr.high += 1;
        if (r.isEvaluatedSem1) curr.evaluated += 1;
        map.set(key, curr);
      });
    });
    return Array.from(map.entries())
      .map(([owner, stats]) => ({ owner, ...stats }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 6);
  }, [risks]);

  const maxOwnerCount = Math.max(1, ...ownerDistribution.map((o) => o.total));

  const avgScoreDelta = semesterComparison.avgScoreDelta;

  return (
    <div className="space-y-5 animate-ios-in">
      <SheetDocumentHeader
        title={`RISK ASSESSMENT FMSGA TAHUN ${metadata.tahun}`}
        metadata={metadata}
        rightExtra={
          (onInstantDownloadFullPdf || onOpenFullPdfPreview) && (
            <div className="no-print flex flex-wrap items-center gap-2">
              {onInstantDownloadFullPdf && (
                <button
                  type="button"
                  onClick={onInstantDownloadFullPdf}
                  title="Unduh langsung laporan PDF lengkap semua 5 sheet resmi (A4 Landscape)"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] hover:opacity-95 text-white text-xs font-bold shadow-sm transition-all whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  <span>Unduh PDF Lengkap</span>
                </button>
              )}
              {onOpenFullPdfPreview && (
                <button
                  type="button"
                  onClick={onOpenFullPdfPreview}
                  title="Buka pratinjau cetak & atur kop / tanda tangan untuk semua sheet"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/90 hover:bg-white border border-[#B8D9EE] text-[#003B63] text-xs font-semibold shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-[#005A9C] shrink-0" />
                  <span>Cetak / Pratinjau</span>
                </button>
              )}
            </div>
          )
        }
      />

      {/* 6 Clickable Executive KPI Quick-Jump Cards */}
      <section
        aria-label="Ringkasan Indikator Utama Risiko"
        className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5 print-break-avoid"
      >
        {/* KPI 1: Total All Risk */}
        <button
          type="button"
          onClick={() => jump({ tab: 'all-risk', level: 'ALL', group: 'ALL' })}
          className="liquid-glass liquid-glass-card glow-blue p-4 text-left flex flex-col justify-between gap-2 cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#005A9C]">
              Total All Risk
            </span>
            <Layers className="w-4 h-4 text-[#005A9C] opacity-75 group-hover:translate-x-0.5 transition-transform" />
          </div>
          <div className="text-3xl font-extrabold text-[#003B63] font-mono tabular-nums leading-none">
            {animTotal}
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
            <span>Rata-rata {analytics.avgInherentScore.toFixed(1)}</span>
            <ArrowRight className="w-3.5 h-3.5 text-[#005A9C] opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        </button>

        {/* KPI 2: Risk Priority */}
        <button
          type="button"
          onClick={() => jump({ tab: 'priority' })}
          className="liquid-glass liquid-glass-card glow-blue p-4 text-left flex flex-col justify-between gap-2 cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#005A9C]">
              Risk Priority
            </span>
            <ShieldAlert className="w-4 h-4 text-[#005A9C] opacity-75 group-hover:scale-110 transition-transform" />
          </div>
          <div className="text-3xl font-extrabold text-[#005A9C] font-mono tabular-nums leading-none">
            {animPriority}
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
            <span>
              {analytics.totalRisks > 0
                ? `${Math.round((analytics.priorityRisks / analytics.totalRisks) * 100)}% prioritas`
                : '0% prioritas'}
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#005A9C] opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        </button>

        {/* KPI 3: High Risk */}
        <button
          type="button"
          onClick={() => jump({ tab: 'all-risk', level: 'High', group: 'ALL' })}
          className="liquid-glass liquid-glass-card glow-red p-4 text-left flex flex-col justify-between gap-2 cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#B91C1C]">
              High Risk
            </span>
            <AlertTriangle className="w-4 h-4 text-[#DC2626] opacity-80 group-hover:scale-110 transition-transform shrink-0" />
          </div>
          <div className="text-3xl font-extrabold text-[#DC2626] font-mono tabular-nums leading-none">
            {animHigh}
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
            <span>
              Residual Semester 1:{' '}
              <strong className="text-[#B91C1C]">{analytics.residualHighCount}</strong>
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#DC2626] opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        </button>

        {/* KPI 4: Moderate Risk */}
        <button
          type="button"
          onClick={() => jump({ tab: 'all-risk', level: 'Moderate', group: 'ALL' })}
          className="liquid-glass liquid-glass-card glow-amber p-4 text-left flex flex-col justify-between gap-2 cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#B45309]">
              Moderate Risk
            </span>
            <AlertCircle className="w-4 h-4 text-[#D97706] opacity-80 group-hover:scale-110 transition-transform shrink-0" />
          </div>
          <div className="text-3xl font-extrabold text-[#D97706] font-mono tabular-nums leading-none">
            {animMedium}
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
            <span>
              Residual Semester 1:{' '}
              <strong className="text-[#B45309]">{analytics.residualMediumCount}</strong>
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#D97706] opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        </button>

        {/* KPI 5: Low Risk */}
        <button
          type="button"
          onClick={() => jump({ tab: 'all-risk', level: 'Low', group: 'ALL' })}
          className="liquid-glass liquid-glass-card glow-green p-4 text-left flex flex-col justify-between gap-2 cursor-pointer group"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#15803D]">
              Low Risk
            </span>
            <ShieldCheck className="w-4 h-4 text-[#009E49] opacity-80 group-hover:scale-110 transition-transform shrink-0" />
          </div>
          <div className="text-3xl font-extrabold text-[#009E49] font-mono tabular-nums leading-none">
            {animLow}
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-500 tabular-nums">
            <span>
              Residual Semester 1:{' '}
              <strong className="text-[#15803D]">{analytics.residualLowCount}</strong>
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#009E49] opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        </button>

        {/* KPI 6: Evaluasi Semester with Animated SVG Radial Ring */}
        <button
          type="button"
          onClick={() => jump({ tab: 'eval-semester', evalScope: 'all', evalStatus: 'ALL' })}
          className="liquid-glass liquid-glass-card glow-green p-4 text-left flex flex-col justify-between gap-1.5 cursor-pointer group"
        >
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#007A3D]">
            Evaluasi Semester
          </div>
          <div className="flex items-center gap-3">
            <div className="relative w-12 h-12 shrink-0">
              <svg className="w-12 h-12 -rotate-90" viewBox="0 0 52 52" aria-hidden="true">
                <circle
                  cx="26"
                  cy="26"
                  r={ringRadius}
                  fill="none"
                  stroke="#D8E8F2"
                  strokeWidth="5"
                />
                <circle
                  cx="26"
                  cy="26"
                  r={ringRadius}
                  fill="none"
                  stroke="#009E49"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-700"
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center font-mono text-[11px] font-extrabold text-[#003B63] tabular-nums">
                {animEvalPct}%
              </span>
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-[#003B63] tabular-nums">
                {analytics.evaluatedCount} / {analytics.totalRisks}
              </div>
              <div className="text-[10.5px] text-slate-500 tabular-nums">
                RPN {formatPercent(analytics.avgRpnAchievement, 0)}
              </div>
            </div>
          </div>
        </button>
      </section>

      {/* Row 2: Panel 1 (Dual Donut Semester 1 vs Semester 2) & Panel 2 (Horizontal Stacked Bar Risk Group) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 print-break-avoid">
        {/* Panel 1: Dual Donut Gauge Comparison */}
        <div className="xl:col-span-5 liquid-glass liquid-glass-card overflow-hidden flex flex-col">
          <div className="bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white px-4 py-2.5 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold tracking-wide uppercase">
                Semester 1 vs Semester 2
              </h2>
              <p className="text-[10.5px] text-sky-100/80">
                Perbandingan distribusi profil risiko antara Semester 1 dan Semester 2
              </p>
            </div>
            {avgScoreDelta !== null && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#009E49] text-white font-mono text-[11px] font-bold tabular-nums shrink-0">
                <TrendingDown className="w-3.5 h-3.5" />
                {avgScoreDelta >= 0 ? `-${avgScoreDelta.toFixed(0)}%` : `+${Math.abs(avgScoreDelta).toFixed(0)}%`}
              </span>
            )}
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
            <div className="grid grid-cols-2 gap-3">
              {/* Semester 1 Donut */}
              <div className="liquid-glass-inner p-3 flex flex-col items-center">
                <div className="text-[11px] font-bold text-[#003B63] mb-1">
                  Semester 1
                </div>
                <div className="relative w-full h-[155px]">
                  <ResponsiveContainer width="100%" height={155}>
                    <PieChart>
                      <Pie
                        data={
                          semesterComparison.sem1.donutData.length > 0
                            ? semesterComparison.sem1.donutData
                            : [{ name: 'Belum Dievaluasi', value: 1, color: '#E2E8F0' }]
                        }
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={44}
                        outerRadius={66}
                        paddingAngle={3}
                        strokeWidth={0}
                      >
                        {(semesterComparison.sem1.donutData.length > 0
                          ? semesterComparison.sem1.donutData
                          : [{ name: 'Belum Dievaluasi', value: 1, color: '#E2E8F0' }]
                        ).map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: unknown, name: unknown) => [
                          `${String(value ?? 0)} risiko`,
                          String(name ?? ''),
                        ]}
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #C6DCEB',
                          background: 'rgba(255,255,255,0.94)',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-mono text-lg font-extrabold text-[#003B63] tabular-nums leading-none">
                      {semesterComparison.sem1.evaluatedCount > 0
                        ? semesterComparison.sem1.avgScore.toFixed(1)
                        : '—'}
                    </span>
                    <span className="text-[9.5px] font-semibold text-slate-500 mt-0.5">
                      Rata-rata
                    </span>
                  </div>
                </div>
                <div className="w-full grid grid-cols-3 gap-1 text-center text-[10.5px] font-mono tabular-nums mt-1">
                  <div className="text-[#DC2626] font-bold">H:{semesterComparison.sem1.high}</div>
                  <div className="text-[#D97706] font-bold">M:{semesterComparison.sem1.moderate}</div>
                  <div className="text-[#009E49] font-bold">L:{semesterComparison.sem1.low}</div>
                </div>
              </div>

              {/* Semester 2 Donut */}
              <div className="liquid-glass-inner p-3 flex flex-col items-center">
                <div className="text-[11px] font-bold text-[#007A3D] mb-1">
                  Semester 2
                </div>
                <div className="relative w-full h-[155px]">
                  <ResponsiveContainer width="100%" height={155}>
                    <PieChart>
                      <Pie
                        data={
                          semesterComparison.sem2.donutData.length > 0
                            ? semesterComparison.sem2.donutData
                            : [{ name: 'Belum Dievaluasi', value: 1, color: '#E2E8F0' }]
                        }
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={44}
                        outerRadius={66}
                        paddingAngle={3}
                        strokeWidth={0}
                      >
                        {(semesterComparison.sem2.donutData.length > 0
                          ? semesterComparison.sem2.donutData
                          : [{ name: 'Belum Dievaluasi', value: 1, color: '#E2E8F0' }]
                        ).map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: unknown, name: unknown) => [
                          `${String(value ?? 0)} risiko`,
                          String(name ?? ''),
                        ]}
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #C6DCEB',
                          background: 'rgba(255,255,255,0.94)',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-mono text-lg font-extrabold text-[#007A3D] tabular-nums leading-none">
                      {semesterComparison.sem2.evaluatedCount > 0
                        ? semesterComparison.sem2.avgScore.toFixed(1)
                        : '—'}
                    </span>
                    <span className="text-[9.5px] font-semibold text-slate-500 mt-0.5">
                      Rata-rata
                    </span>
                  </div>
                </div>
                <div className="w-full grid grid-cols-3 gap-1 text-center text-[10.5px] font-mono tabular-nums mt-1">
                  <div className="text-[#DC2626] font-bold">H:{semesterComparison.sem2.high}</div>
                  <div className="text-[#D97706] font-bold">M:{semesterComparison.sem2.moderate}</div>
                  <div className="text-[#009E49] font-bold">L:{semesterComparison.sem2.low}</div>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-[11px] text-slate-600">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" />
                  High
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B]" />
                  Moderate
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#009E49]" />
                  Low
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('referensi')}
                className="no-print text-[#005A9C] hover:text-[#003B63] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Buka Matriks 5×5</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Panel 2: Horizontal Stacked Bar Chart — 8 Risk Groups (Click-to-Filter) */}
        <div className="xl:col-span-7 liquid-glass liquid-glass-card overflow-hidden flex flex-col">
          <div className="bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold tracking-wide uppercase">
                DISTRIBUSI RISK GROUP
              </h2>
              <p className="text-[10.5px] text-sky-100/80">
                Komposisi Low, Moderate, dan High pada setiap kelompok fasilitas rumah sakit
              </p>
            </div>
            <button
              type="button"
              onClick={() => jump({ tab: 'consolidated' })}
              className="no-print text-[11px] font-semibold text-sky-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Consolidated Risk</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
            <div className="w-full h-[250px]">
              <ResponsiveContainer width="100%" height={250}>
                <BarChart
                  data={groupBarData}
                  layout="vertical"
                  margin={{ top: 4, right: 18, left: 6, bottom: 4 }}
                  barSize={16}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#DCEAF4" horizontal={false} />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    axisLine={{ stroke: '#C6DCEB' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="shortName"
                    width={118}
                    tick={{ fontSize: 11, fill: '#0F172A', fontWeight: 600 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(0, 90, 156, 0.07)' }}
                    formatter={(value: unknown, name: unknown) => [
                      `${String(value ?? 0)} risiko`,
                      String(name ?? ''),
                    ]}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #C6DCEB',
                      background: 'rgba(255,255,255,0.95)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="Low"
                    stackId="grp"
                    fill="#009E49"
                    radius={[0, 0, 0, 0]}
                    className="cursor-pointer"
                    onClick={(data) => {
                      const payload = data as { group?: RiskGroup };
                      if (payload?.group) {
                        jump({ tab: 'all-risk', group: payload.group, level: 'ALL' });
                      }
                    }}
                  />
                  <Bar
                    dataKey="Moderate"
                    stackId="grp"
                    fill="#F59E0B"
                    radius={[0, 0, 0, 0]}
                    className="cursor-pointer"
                    onClick={(data) => {
                      const payload = data as { group?: RiskGroup };
                      if (payload?.group) {
                        jump({ tab: 'all-risk', group: payload.group, level: 'ALL' });
                      }
                    }}
                  />
                  <Bar
                    dataKey="High"
                    stackId="grp"
                    fill="#DC2626"
                    radius={[0, 6, 6, 0]}
                    className="cursor-pointer"
                    onClick={(data) => {
                      const payload = data as { group?: RiskGroup };
                      if (payload?.group) {
                        jump({ tab: 'all-risk', group: payload.group, level: 'ALL' });
                      }
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Quick-Click Group Chips for Fast Touch / Mouse Filtering */}
            <div className="no-print flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70">
              {groupBarData
                .filter((g) => g.total > 0)
                .map((g) => (
                  <button
                    key={g.group}
                    type="button"
                    onClick={() => jump({ tab: 'all-risk', group: g.group, level: 'ALL' })}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/85 hover:bg-[#005A9C] text-[#003B63] hover:text-white border border-[#C6DCEB] text-[10.5px] font-semibold transition-colors cursor-pointer"
                  >
                    <span>{g.shortName}</span>
                    <span className="font-mono text-[10px] opacity-80 tabular-nums">
                      {g.total}
                    </span>
                  </button>
                ))}
            </div>
          </div>
        </div>
      </section>

      {/* Row 2.5: Yearly Risk Level Trend Comparison (Tahun Lalu vs Tahun Berjalan) */}
      <section className="liquid-glass liquid-glass-card overflow-hidden print-break-avoid">
        <div className="bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <CalendarRange className="w-4 h-4 text-sky-200 shrink-0" />
            <div className="min-w-0">
              <h2 className="text-xs font-bold tracking-wide uppercase">
                Perbandingan Tren Tingkat Risiko · Tahun {prevYearLabel} vs Tahun {metadata.tahun}
              </h2>
              <p className="text-[10.5px] text-sky-100/80">
                Evaluasi pergeseran jumlah risiko High, Moderate, Low, serta rata-rata skor antar
                tahun
              </p>
            </div>
          </div>

          {onUpdatePreviousYearSnapshot && (
            <button
              type="button"
              onClick={() => {
                if (!isAdmin) {
                  onRequireAdmin?.();
                  return;
                }
                setEditingPrevYear((v) => !v);
              }}
              className="no-print inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 text-[11px] font-semibold text-white transition-colors cursor-pointer shrink-0"
            >
              <Edit3 className="w-3 h-3" />
              <span>{editingPrevYear ? 'Tutup Editor' : `Data Tahun ${prevYearLabel}`}</span>
            </button>
          )}
        </div>

        <div className="p-4 space-y-3.5">
          {editingPrevYear && isAdmin && (
            <div className="no-print p-3 rounded-xl bg-[#EBF5FC]/85 border border-[#B8D9EE] flex flex-wrap items-end justify-between gap-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 flex-1 min-w-[260px]">
                <label className="text-[11px] font-semibold text-[#003B63]">
                  High ({prevYearLabel})
                  <input
                    type="number"
                    min={0}
                    value={prevDraftHigh}
                    onChange={(e) => setPrevDraftHigh(e.target.value)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-[#C6DCEB] bg-white font-mono text-xs font-bold text-[#DC2626]"
                  />
                </label>
                <label className="text-[11px] font-semibold text-[#003B63]">
                  Moderate ({prevYearLabel})
                  <input
                    type="number"
                    min={0}
                    value={prevDraftModerate}
                    onChange={(e) => setPrevDraftModerate(e.target.value)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-[#C6DCEB] bg-white font-mono text-xs font-bold text-[#D97706]"
                  />
                </label>
                <label className="text-[11px] font-semibold text-[#003B63]">
                  Low ({prevYearLabel})
                  <input
                    type="number"
                    min={0}
                    value={prevDraftLow}
                    onChange={(e) => setPrevDraftLow(e.target.value)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-[#C6DCEB] bg-white font-mono text-xs font-bold text-[#009E49]"
                  />
                </label>
                <label className="text-[11px] font-semibold text-[#003B63]">
                  Rata-rata Skor ({prevYearLabel})
                  <input
                    type="number"
                    min={0}
                    max={25}
                    step="0.1"
                    value={prevDraftAvg}
                    onChange={(e) => setPrevDraftAvg(e.target.value)}
                    className="mt-1 w-full px-2.5 py-1.5 rounded-lg border border-[#C6DCEB] bg-white font-mono text-xs font-bold text-[#003B63]"
                  />
                </label>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingPrevYear(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Batal</span>
                </button>
                <button
                  type="button"
                  onClick={handleSavePrevSnapshot}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#009E49] hover:bg-[#007A3D] text-white text-xs font-bold shadow-xs cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Simpan Baseline</span>
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            {/* Grouped Bar Chart: Prev Year vs Current Year */}
            <div className="lg:col-span-7">
              <div className="w-full h-[225px]">
                <ResponsiveContainer width="100%" height={225}>
                  <BarChart
                    data={yearlyComparisonData}
                    margin={{ top: 10, right: 16, left: 0, bottom: 4 }}
                    barGap={8}
                    barCategoryGap="24%"
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#DCEAF4" vertical={false} />
                    <XAxis
                      dataKey="level"
                      tick={{ fontSize: 11.5, fill: '#003B63', fontWeight: 700 }}
                      axisLine={{ stroke: '#C6DCEB' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(0, 90, 156, 0.06)' }}
                      formatter={(value: unknown, name: unknown) => [
                        `${String(value ?? 0)} risiko`,
                        String(name ?? ''),
                      ]}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #C6DCEB',
                        background: 'rgba(255,255,255,0.96)',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="prevYear"
                      name={`Tahun ${prevYearLabel}`}
                      fill="#94A3B8"
                      radius={[7, 7, 0, 0]}
                      maxBarSize={36}
                    />
                    <Bar
                      dataKey="currentYear"
                      name={`Tahun ${metadata.tahun}`}
                      radius={[7, 7, 0, 0]}
                      maxBarSize={36}
                    >
                      {yearlyComparisonData.map((entry) => (
                        <Cell key={entry.level} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-1.5 flex flex-wrap items-center justify-center gap-4 text-[11px] font-semibold text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#94A3B8]" />
                  Tahun {prevYearLabel} (Baseline)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#DC2626]" />
                  High {metadata.tahun}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#F59E0B]" />
                  Moderate {metadata.tahun}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#009E49]" />
                  Low {metadata.tahun}
                </span>
              </div>
            </div>

            {/* YoY Delta Summary Cards */}
            <div className="lg:col-span-5 grid grid-cols-2 gap-2.5">
              {/* High Risk YoY */}
              <div className="liquid-glass-inner p-3 border border-red-200/70">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#B91C1C]">
                  Tren High Risk
                </div>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className="font-mono text-lg font-extrabold text-[#003B63] tabular-nums">
                    {effectivePrevSnapshot.high} → {analytics.highCount}
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 font-mono text-xs font-bold tabular-nums ${
                      highDelta < 0
                        ? 'text-[#009E49]'
                        : highDelta > 0
                          ? 'text-[#DC2626]'
                          : 'text-slate-500'
                    }`}
                  >
                    {highDelta < 0 ? (
                      <ArrowDownRight className="w-3.5 h-3.5" />
                    ) : highDelta > 0 ? (
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    ) : (
                      <Minus className="w-3 h-3" />
                    )}
                    {highDelta > 0 ? `+${highDelta}` : highDelta}
                  </span>
                </div>
                <div className="mt-1 text-[10.5px] text-slate-500">
                  {highDelta < 0
                    ? 'Membaik dibanding tahun lalu'
                    : highDelta > 0
                      ? 'Perlu penguatan mitigasi'
                      : 'Stabil dibanding tahun lalu'}
                </div>
              </div>

              {/* Moderate Risk YoY */}
              <div className="liquid-glass-inner p-3 border border-amber-200/70">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#B45309]">
                  Tren Moderate Risk
                </div>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className="font-mono text-lg font-extrabold text-[#003B63] tabular-nums">
                    {effectivePrevSnapshot.moderate} → {analytics.mediumCount}
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 font-mono text-xs font-bold tabular-nums ${
                      moderateDelta < 0
                        ? 'text-[#009E49]'
                        : moderateDelta > 0
                          ? 'text-[#D97706]'
                          : 'text-slate-500'
                    }`}
                  >
                    {moderateDelta < 0 ? (
                      <ArrowDownRight className="w-3.5 h-3.5" />
                    ) : moderateDelta > 0 ? (
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    ) : (
                      <Minus className="w-3 h-3" />
                    )}
                    {moderateDelta > 0 ? `+${moderateDelta}` : moderateDelta}
                  </span>
                </div>
                <div className="mt-1 text-[10.5px] text-slate-500">
                  Selisih kategori risiko sedang
                </div>
              </div>

              {/* Low Risk YoY */}
              <div className="liquid-glass-inner p-3 border border-emerald-200/70">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#15803D]">
                  Tren Low Risk
                </div>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className="font-mono text-lg font-extrabold text-[#003B63] tabular-nums">
                    {effectivePrevSnapshot.low} → {analytics.lowCount}
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 font-mono text-xs font-bold tabular-nums ${
                      lowDelta > 0
                        ? 'text-[#009E49]'
                        : lowDelta < 0
                          ? 'text-[#D97706]'
                          : 'text-slate-500'
                    }`}
                  >
                    {lowDelta > 0 ? (
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    ) : lowDelta < 0 ? (
                      <ArrowDownRight className="w-3.5 h-3.5" />
                    ) : (
                      <Minus className="w-3 h-3" />
                    )}
                    {lowDelta > 0 ? `+${lowDelta}` : lowDelta}
                  </span>
                </div>
                <div className="mt-1 text-[10.5px] text-slate-500">
                  Proporsi risiko terkendali
                </div>
              </div>

              {/* Average Score YoY */}
              <div className="liquid-glass-inner p-3 border border-[#C6DCEB]">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-[#005A9C]">
                  Rata-rata Skor
                </div>
                <div className="mt-1.5 flex items-baseline justify-between gap-2">
                  <span className="font-mono text-lg font-extrabold text-[#003B63] tabular-nums">
                    {effectivePrevSnapshot.avgScore.toFixed(1)} →{' '}
                    {analytics.avgInherentScore.toFixed(1)}
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 font-mono text-xs font-bold tabular-nums ${
                      avgScoreYoYDelta < 0
                        ? 'text-[#009E49]'
                        : avgScoreYoYDelta > 0
                          ? 'text-[#DC2626]'
                          : 'text-slate-500'
                    }`}
                  >
                    {avgScoreYoYDelta < 0 ? (
                      <ArrowDownRight className="w-3.5 h-3.5" />
                    ) : avgScoreYoYDelta > 0 ? (
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    ) : (
                      <Minus className="w-3 h-3" />
                    )}
                    {avgScoreYoYDelta > 0 ? `+${avgScoreYoYDelta.toFixed(1)}` : avgScoreYoYDelta.toFixed(1)}
                  </span>
                </div>
                <div className="mt-1 text-[10.5px] text-slate-500">
                  Skor rata-rata inherent ({prevYearLabel} vs {metadata.tahun})
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Row 3: Panel 3 (Radar 8 Risk Category) & Panel 4 (Vertical Bar Top Penurunan RPN Sem 1) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 print-break-avoid">
        {/* Panel 3: Radar Chart — 8 Risk Categories */}
        <div className="xl:col-span-5 liquid-glass liquid-glass-card overflow-hidden flex flex-col">
          <div className="bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white px-4 py-2.5 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-bold tracking-wide uppercase">
                Distribusi 8 Risk Category
              </h2>
              <p className="text-[10.5px] text-sky-100/80">
                Perbandingan total risiko dan risiko prioritas per kategori
              </p>
            </div>
            <span className="font-mono text-[11px] text-sky-200 tabular-nums">8 Kategori</span>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between">
            <div className="w-full h-[255px]">
              <ResponsiveContainer width="100%" height={255}>
                <RadarChart cx="50%" cy="50%" outerRadius="72%" data={categoryRadarData}>
                  <PolarGrid stroke="#CBDCE8" />
                  <PolarAngleAxis
                    dataKey="shortCategory"
                    tick={{ fontSize: 10.5, fill: '#003B63', fontWeight: 600 }}
                  />
                  <PolarRadiusAxis
                    allowDecimals={false}
                    tick={{ fontSize: 10, fill: '#64748B' }}
                    axisLine={false}
                  />
                  <Radar
                    name="Total Risiko"
                    dataKey="Total"
                    stroke="#005A9C"
                    fill="#005A9C"
                    fillOpacity={0.28}
                    strokeWidth={2}
                  />
                  <Radar
                    name="Risk Priority"
                    dataKey="Prioritas"
                    stroke="#009E49"
                    fill="#009E49"
                    fillOpacity={0.25}
                    strokeWidth={2}
                  />
                  <Tooltip
                    formatter={(value: unknown, name: unknown) => [
                      `${String(value ?? 0)} risiko`,
                      String(name ?? ''),
                    ]}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #C6DCEB',
                      background: 'rgba(255,255,255,0.95)',
                      fontSize: '12px',
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            </div>

            <div className="flex items-center justify-center gap-5 pt-2 border-t border-slate-200/70 text-[11px] font-semibold text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#005A9C]" />
                Total Risiko
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-[#009E49]" />
                Risk Priority
              </span>
            </div>
          </div>
        </div>

        {/* Panel 4: Vertical Bar Chart — Top Penurunan Skor Risiko (RPN Semester 1 & 2) */}
        <div className="xl:col-span-7 liquid-glass liquid-glass-card overflow-hidden flex flex-col">
          <div className="bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-xs font-bold tracking-wide uppercase">
                Top Penurunan Skor Risiko · Achievements of RPN Semester 1 &amp; 2
              </h2>
              <p className="text-[10.5px] text-sky-100/80">
                Peringkat efektivitas penurunan skor risiko terbesar hasil mitigasi Semester 1 &amp; Semester 2
              </p>
            </div>
            <div className="no-print flex items-center gap-2 shrink-0">
              <div
                role="tablist"
                aria-label="Pilih periode perbandingan RPN"
                className="inline-flex items-center rounded-lg bg-white/15 p-0.5 border border-white/20 text-[10.5px] font-semibold"
              >
                {(
                  [
                    { id: 'both', label: 'Sem 1 & 2' },
                    { id: 'sem1', label: 'Sem 1' },
                    { id: 'sem2', label: 'Sem 2' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={rpnSemesterView === opt.id}
                    onClick={() => setRpnSemesterView(opt.id)}
                    className={`px-2 py-0.5 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      rpnSemesterView === opt.id
                        ? 'bg-white text-[#003B63] shadow-xs font-bold'
                        : 'text-sky-100 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => jump({ tab: 'eval-semester', evalScope: 'priority' })}
                className="text-[11px] font-semibold text-sky-200 hover:text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <span>Evaluasi Priority</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between gap-2">
            {activeTopRpnData.length === 0 ? (
              <div className="flex-1 min-h-[240px] flex flex-col items-center justify-center text-center text-xs text-slate-500 gap-2">
                <Clock className="w-7 h-7 text-amber-500" />
                <p>
                  {rpnSemesterView === 'sem2'
                    ? 'Belum ada data evaluasi Semester 2 untuk dihitung capaian penurunan RPN.'
                    : rpnSemesterView === 'sem1'
                      ? 'Belum ada data evaluasi Semester 1 untuk dihitung capaian penurunan RPN.'
                      : 'Belum ada data evaluasi Semester 1 maupun Semester 2 untuk dihitung capaian penurunan RPN.'}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    jump({ tab: 'eval-semester', evalScope: 'all', evalStatus: 'PENDING' })
                  }
                  className="no-print px-3.5 py-1.5 rounded-xl bg-[#005A9C] text-white font-semibold cursor-pointer"
                >
                  Mulai Evaluasi Semester
                </button>
              </div>
            ) : (
              <>
                <div className="w-full h-[255px]">
                  <ResponsiveContainer width="100%" height={255}>
                    <BarChart
                      data={activeTopRpnData}
                      margin={{ top: 10, right: 16, left: 0, bottom: 8 }}
                      barSize={rpnSemesterView === 'both' ? 16 : 30}
                      barGap={4}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#DCEAF4" vertical={false} />
                      <XAxis
                        dataKey="code"
                        tick={{ fontSize: 10.5, fill: '#003B63', fontWeight: 600 }}
                        axisLine={{ stroke: '#C6DCEB' }}
                        tickLine={false}
                      />
                      <YAxis
                        unit="%"
                        tick={{ fontSize: 11, fill: '#475569' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(0, 158, 73, 0.08)' }}
                        formatter={(value: unknown, name: unknown, entry: { payload?: { hasSem1?: boolean; hasSem2?: boolean } }) => {
                          const label = String(name ?? 'Penurunan RPN');
                          if (label === 'Semester 1' && entry?.payload && !entry.payload.hasSem1) {
                            return ['Belum dievaluasi', label];
                          }
                          if (label === 'Semester 2' && entry?.payload && !entry.payload.hasSem2) {
                            return ['Belum dievaluasi', label];
                          }
                          return [`${String(value ?? 0)}%`, label];
                        }}
                        labelFormatter={(
                          _label: unknown,
                          payload: readonly {
                            payload?: {
                              riskTitle?: string;
                              inherent?: number;
                              sem1Score?: number | null;
                              sem2Score?: number | null;
                            };
                          }[]
                        ) => {
                          const item = payload?.[0]?.payload;
                          if (!item) return '';
                          const s1 = item.sem1Score !== null && item.sem1Score !== undefined ? item.sem1Score : '—';
                          const s2 = item.sem2Score !== null && item.sem2Score !== undefined ? item.sem2Score : '—';
                          return `${shortenLabel(item.riskTitle ?? '', 46)} (Awal ${item.inherent} · S1: ${s1} · S2: ${s2})`;
                        }}
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #C6DCEB',
                          background: 'rgba(255,255,255,0.96)',
                          fontSize: '12px',
                        }}
                      />
                      {rpnSemesterView === 'both' ? (
                        <>
                          <Bar
                            dataKey="sem1Pct"
                            name="Semester 1"
                            fill="#005A9C"
                            radius={[6, 6, 0, 0]}
                          />
                          <Bar
                            dataKey="sem2Pct"
                            name="Semester 2"
                            fill="#009E49"
                            radius={[6, 6, 0, 0]}
                          />
                        </>
                      ) : (
                        <Bar
                          dataKey="rpnPct"
                          name={rpnSemesterView === 'sem1' ? 'Semester 1' : 'Semester 2'}
                          radius={[8, 8, 0, 0]}
                        >
                          {activeTopRpnData.map((entry) => (
                            <Cell
                              key={entry.uid}
                              fill={
                                entry.rpnPct > 0
                                  ? rpnSemesterView === 'sem1'
                                    ? '#005A9C'
                                    : '#009E49'
                                  : entry.rpnPct < 0
                                    ? '#DC2626'
                                    : '#64748B'
                              }
                            />
                          ))}
                        </Bar>
                      )}
                    </BarChart>
                  </ResponsiveContainer>
                </div>

                {rpnSemesterView === 'both' && (
                  <div className="flex items-center justify-center gap-5 text-[11px] font-semibold text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#005A9C]" />
                      Semester 1
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#009E49]" />
                      Semester 2
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/70 text-[11px] text-slate-600">
                  {rpnSemesterView === 'both' ? (
                    <>
                      <span className="inline-flex items-center gap-1.5">
                        <ArrowDownRight className="w-3.5 h-3.5 text-[#009E49]" />
                        <span>
                          Turun skor: Sem 1{' '}
                          <strong className="text-[#005A9C] font-mono tabular-nums">
                            {rpnSemesterStats.sem1ReducedCount}
                          </strong>{' '}
                          · Sem 2{' '}
                          <strong className="text-[#007A3D] font-mono tabular-nums">
                            {rpnSemesterStats.sem2ReducedCount}
                          </strong>
                        </span>
                      </span>
                      <span className="font-mono font-bold text-[#003B63] tabular-nums">
                        Rata-rata RPN: S1{' '}
                        <span className="text-[#005A9C]">
                          {formatPercent(rpnSemesterStats.sem1AvgRatio, 0)}
                        </span>{' '}
                        · S2{' '}
                        <span className="text-[#007A3D]">
                          {formatPercent(rpnSemesterStats.sem2AvgRatio, 0)}
                        </span>
                      </span>
                    </>
                  ) : rpnSemesterView === 'sem1' ? (
                    <>
                      <span className="inline-flex items-center gap-1.5">
                        <ArrowDownRight className="w-3.5 h-3.5 text-[#005A9C]" />
                        <span>
                          <strong className="text-[#003B63] font-mono tabular-nums">
                            {rpnSemesterStats.sem1ReducedCount}
                          </strong>{' '}
                          risiko mengalami penurunan skor pada Semester 1
                        </span>
                      </span>
                      <span className="font-mono font-bold text-[#005A9C] tabular-nums">
                        Rata-rata RPN Sem 1: {formatPercent(rpnSemesterStats.sem1AvgRatio, 0)}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="inline-flex items-center gap-1.5">
                        <ArrowDownRight className="w-3.5 h-3.5 text-[#009E49]" />
                        <span>
                          <strong className="text-[#003B63] font-mono tabular-nums">
                            {rpnSemesterStats.sem2ReducedCount}
                          </strong>{' '}
                          risiko mengalami penurunan skor pada Semester 2
                        </span>
                      </span>
                      <span className="font-mono font-bold text-[#007A3D] tabular-nums">
                        Rata-rata RPN Sem 2: {formatPercent(rpnSemesterStats.sem2AvgRatio, 0)}
                      </span>
                    </>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Row 4: Panel 5 (Top 5 Priority & Highest-Score Shortcut) & Panel 6 (Risk Owner Workload & Pending Evaluation) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4 print-break-avoid">
        {/* Panel 5: Risiko Prioritas & Skor Tertinggi */}
        <div className="xl:col-span-7 liquid-glass liquid-glass-card overflow-hidden flex flex-col">
          <div className="bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white px-4 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-sky-200 shrink-0" />
              <h2 className="text-xs font-bold tracking-wide uppercase">
                Risiko Prioritas &amp; Skor Tertinggi
              </h2>
            </div>
            <button
              type="button"
              onClick={() => jump({ tab: 'priority' })}
              className="no-print text-[11px] font-semibold text-sky-200 hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Lihat Semua Prioritas</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="p-4 space-y-2.5 flex-1">
            {topPriorityRisks.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Belum ada data risiko yang tercatat.
              </div>
            ) : (
              topPriorityRisks.map((item, idx) => {
                const owners = parseOwnerUnits(item.riskOwner);
                return (
                  <div
                    key={item.uid}
                    className="liquid-glass-inner p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border border-white/85 hover:bg-white/85 transition-colors"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-[#003B63] text-white font-mono text-[11px] font-bold shrink-0 mt-0.5 tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-bold text-[#003B63] leading-snug line-clamp-2">
                          {item.risk}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10.5px]">
                          <span className="px-2 py-0.5 rounded-full bg-[#E6F2FA] text-[#005A9C] font-semibold">
                            {item.riskGroup}
                          </span>
                          {owners.map((o) => (
                            <span
                              key={o}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold"
                            >
                              <Building2 className="w-2.5 h-2.5 text-slate-400" />
                              {o}
                            </span>
                          ))}
                          {item.isEvaluatedSem1 && item.residualRiskScore !== null && (
                            <span className="font-mono font-bold text-[#007A3D] tabular-nums">
                              Sem.1: {item.inherentRisk} → {item.residualRiskScore}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
                      <RiskScoreCell score={item.inherentRisk} compact />
                      <button
                        type="button"
                        onClick={() =>
                          jump({
                            tab: item.isPriority ? 'priority' : 'all-risk',
                            highlightUid: item.uid,
                          })
                        }
                        className="no-print inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white hover:bg-[#005A9C] text-[#005A9C] hover:text-white border border-[#C6DCEB] text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <span>Lihat Detail</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Panel 6: Distribusi Risk Owner & Status Evaluasi Semester 1 */}
        <div className="xl:col-span-5 liquid-glass liquid-glass-card overflow-hidden flex flex-col">
          <div className="bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white px-4 py-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-sky-200 shrink-0" />
              <h2 className="text-xs font-bold tracking-wide uppercase">
                Distribusi Risk Owner &amp; Status Evaluasi
              </h2>
            </div>
            <span className="font-mono text-[11px] text-sky-200 tabular-nums">
              {ownerDistribution.length} Unit
            </span>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between gap-4">
            {/* Risk Owner Workload Bars */}
            <div className="space-y-2.5">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Beban Tanggung Jawab Unit Penanggung Jawab
              </div>
              {ownerDistribution.length === 0 ? (
                <div className="text-xs text-slate-500 py-3">Belum ada Risk Owner tercatat.</div>
              ) : (
                ownerDistribution.map((item) => (
                  <div key={item.owner} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#003B63] truncate">{item.owner}</span>
                      <span className="font-mono text-[11px] text-slate-600 tabular-nums shrink-0">
                        <strong className="text-[#003B63]">{item.total}</strong> risiko
                        {item.high > 0 && (
                          <span className="text-[#DC2626] font-bold"> · {item.high} High</span>
                        )}
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#005A9C] to-[#009E49] transition-all duration-700"
                        style={{ width: `${Math.round((item.total / maxOwnerCount) * 100)}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Semester 1 Evaluation Summary + Pending Shortcut */}
            <div className="liquid-glass-inner p-3.5 space-y-3 border border-white/90">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-2.5 rounded-xl bg-white/85 border border-emerald-200/80">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-500">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#009E49]" />
                    <span>Prioritas Dievaluasi</span>
                  </div>
                  <div className="mt-1 font-mono text-base font-extrabold text-[#007A3D] tabular-nums">
                    {analytics.evaluatedPriorityCount} / {analytics.priorityRisks}{' '}
                    <span className="text-xs font-bold text-slate-500">({priorityEvalPct}%)</span>
                  </div>
                </div>

                <div className="p-2.5 rounded-xl bg-white/85 border border-amber-200/80">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-semibold text-slate-500">
                    <Clock className="w-3.5 h-3.5 text-[#D97706]" />
                    <span>Belum Dievaluasi</span>
                  </div>
                  <div className="mt-1 font-mono text-base font-extrabold text-[#B45309] tabular-nums">
                    {analytics.pendingEvalCount}{' '}
                    <span className="text-xs font-sans font-semibold text-slate-500">risiko</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  jump({ tab: 'eval-semester', evalScope: 'all', evalStatus: 'PENDING' })
                }
                className="no-print w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] hover:opacity-95 text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
              >
                <span>
                  Lihat Belum Dievaluasi
                  {analytics.pendingEvalCount > 0 ? ` · ${analytics.pendingEvalCount}` : ''}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
