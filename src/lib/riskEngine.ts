import {
  ComputedHospitalRisk,
  ConsolidationSummaryRow,
  EvalRatingScale,
  HospitalRiskRow,
  RatingScale,
  RiskCategory,
  RiskGroup,
  RiskLevel,
  RpnAccumulationMode,
  SemesterEvaluationEntry,
  YearlyRiskSnapshot,
} from '../types/riskRegister';

export const RISK_CATEGORIES: RiskCategory[] = [
  'Operational',
  'Clinical/Patient Safety',
  'Strategic',
  'Financial',
  'Human Capital',
  'Legal/Regulatory',
  'Technology',
  'Hazard',
];

export const RISK_GROUPS: RiskGroup[] = [
  'Keselamatan',
  'Keselamatan Kebakaran',
  'Pengelolaan Kedaruratan dan Bencana',
  'Keamanan',
  'Konstruksi dan Renovasi',
  'Bahan dan Limbah Berbahaya',
  'Utilitas',
  'Peralatan Medis',
  'FMSGA Department',
  'FMS',
  'HSE',
  'GA',
  'Lainnya',
];

export const RISK_GROUP_BANNERS: Record<RiskGroup, string> = {
  Keselamatan: 'KESELAMATAN',
  'Keselamatan Kebakaran': 'KESELAMATAN KEBAKARAN',
  'Pengelolaan Kedaruratan dan Bencana': 'PENGELOLAAN KEDARURATAN DAN BENCANA',
  Keamanan: 'KEAMANAN',
  'Konstruksi dan Renovasi': 'KONSTRUKSI DAN RENOVASI',
  'Bahan dan Limbah Berbahaya': 'BAHAN DAN LIMBAH BERBAHAYA',
  Utilitas: 'UTILITAS',
  'Peralatan Medis': 'PERALATAN MEDIS',
  'FMSGA Department': 'FMSGA DEPARTMENT',
  FMS: 'FMS',
  HSE: 'HSE',
  GA: 'GA',
  Lainnya: 'LAINNYA',
};

export function normalizeRiskGroupName(raw: unknown): RiskGroup {
  const s = typeof raw === 'string' ? raw.trim() : '';
  if (s.toLowerCase() === 'renovasi konstruksi') return 'Konstruksi dan Renovasi';
  if ((RISK_GROUPS as string[]).includes(s)) return s as RiskGroup;
  return 'Keselamatan';
}

export interface ScaleCriterion {
  value: RatingScale;
  label: string;
  shortDesc: string;
}

export const SEVERITY_CRITERIA: ScaleCriterion[] = [
  {
    value: 1,
    label: '1 - Tidak Signifikan',
    shortDesc: 'Tidak ada cedera atau hanya P3K; tidak mengganggu layanan; kerugian minimal.',
  },
  {
    value: 2,
    label: '2 - Ringan',
    shortDesc: 'Cedera ringan perlu penanganan medis singkat; gangguan operasional sementara.',
  },
  {
    value: 3,
    label: '3 - Sedang',
    shortDesc: 'Cedera atau penyakit akibat kerja dengan kehilangan hari kerja; kerusakan fasilitas sedang.',
  },
  {
    value: 4,
    label: '4 - Berat',
    shortDesc: 'Cedera berat, rawat inap, atau cacat sebagian; gangguan layanan kritis rumah sakit.',
  },
  {
    value: 5,
    label: '5 - Sangat Berat / Katastropik',
    shortDesc: 'Kematian, cacat total permanen, insiden keselamatan pasien fatal, atau terhentinya operasional.',
  },
];

export const LIKELIHOOD_CRITERIA: ScaleCriterion[] = [
  {
    value: 1,
    label: '1 - Sangat Jarang',
    shortDesc: 'Hampir tidak pernah terjadi; hanya mungkin pada kondisi luar biasa lebih dari 5 tahun sekali.',
  },
  {
    value: 2,
    label: '2 - Jarang',
    shortDesc: 'Pernah terjadi sesekali di rumah sakit atau fasilitas serupa sekitar 1 kali dalam 2 sampai 5 tahun.',
  },
  {
    value: 3,
    label: '3 - Kadang-kadang',
    shortDesc: 'Dapat terjadi beberapa kali dalam 1 sampai 2 tahun pada operasional rutin.',
  },
  {
    value: 4,
    label: '4 - Sering',
    shortDesc: 'Terjadi berulang beberapa kali dalam setahun pada aktivitas fasilitas.',
  },
  {
    value: 5,
    label: '5 - Hampir Pasti',
    shortDesc: 'Sangat mungkin terjadi berulang setiap bulan atau pada sebagian besar pelaksanaan aktivitas.',
  },
];

/**
 * 5x5 Hospital Risk Level classification:
 * - Low: 1–4
 * - Moderate: 5–11
 * - High: 12–25
 */
export function getRiskLevel(score: number): RiskLevel {
  if (score >= 12) return 'High';
  if (score >= 5) return 'Moderate';
  return 'Low';
}

export function normalizeTextForDuplicate(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Checks whether a candidate risk duplicates an existing row in the same Risk Group
 * (identical normalized risk statement, or identical normalized risk + penyebab).
 */
export function findDuplicateRisk(
  existingRisks: HospitalRiskRow[],
  candidate: {
    uid?: string;
    riskGroup: RiskGroup;
    risk: string;
    penyebab: string;
  }
): HospitalRiskRow | null {
  const normRisk = normalizeTextForDuplicate(candidate.risk);
  const normCause = normalizeTextForDuplicate(candidate.penyebab);
  if (!normRisk) return null;

  for (const row of existingRisks) {
    if (candidate.uid && row.uid === candidate.uid) continue;
    const rowRisk = normalizeTextForDuplicate(row.risk);
    const rowCause = normalizeTextForDuplicate(row.penyebab);
    if (row.riskGroup === candidate.riskGroup && rowRisk === normRisk) {
      return row;
    }
    if (rowRisk === normRisk && normCause && rowCause === normCause && row.riskGroup === candidate.riskGroup) {
      return row;
    }
  }
  return null;
}

export function clampRatingScale(val: unknown, fallback: RatingScale = 1): RatingScale {
  const n = Math.round(Number(val));
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5) return n;
  return fallback;
}

export function clampEvalScale(val: unknown): EvalRatingScale {
  const n = Math.round(Number(val));
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5) return n;
  return 0;
}

export function formatPercent(ratio: number | null, decimals = 0): string {
  if (ratio === null || !Number.isFinite(ratio)) return '—';
  const pct = ratio * 100;
  return `${pct.toFixed(decimals)}%`;
}

export interface GroupedRisks {
  group: RiskGroup;
  banner: string;
  items: ComputedHospitalRisk[];
}

export interface AccumulatedEvaluationSummary {
  evaluatedCount: number;
  evidenceCount: number;
  latestSeverity: EvalRatingScale;
  latestLikelihood: EvalRatingScale;
  latestResidualScore: number | null;
  summedRpn: number | null;
  latestRpn: number | null;
  averageRpn: number | null;
  effectiveAchievementRpn: number | null;
  combinedImplementation: string;
}

/**
 * Computes individual and accumulated RPN achievement across 6-month evaluation periods.
 * - Single evaluated period: (inherent - residual) / inherent
 * - Multiple evaluated periods:
 *   - 'sum' (default): accumulates RPN achievements across all evaluated implementations (capped at 100%)
 *   - 'latest': cumulative reduction from inherent to latest residual score
 */
export function computeAccumulatedEvaluationMetrics(
  inherentRisk: number,
  entries: SemesterEvaluationEntry[] | undefined,
  mode: RpnAccumulationMode = 'sum',
  fallback?: {
    implementationSem1: string;
    evalSeveritySem1: EvalRatingScale;
    evalLikelihoodSem1: EvalRatingScale;
  }
): AccumulatedEvaluationSummary {
  const list: SemesterEvaluationEntry[] =
    Array.isArray(entries) && entries.length > 0
      ? entries
      : fallback &&
          (fallback.implementationSem1.trim() ||
            fallback.evalSeveritySem1 >= 1 ||
            fallback.evalLikelihoodSem1 >= 1)
        ? [
            {
              id: 'sem-1',
              periodLabel: 'Semester 1 (6 Bulan)',
              implementation: fallback.implementationSem1,
              residualSeverity: fallback.evalSeveritySem1,
              residualLikelihood: fallback.evalLikelihoodSem1,
              evidences: [],
            },
          ]
        : [];

  const evidenceCount = list.reduce(
    (acc, item) => acc + (Array.isArray(item.evidences) ? item.evidences.length : 0),
    0
  );

  const evaluated = list.filter(
    (item) => item.residualSeverity >= 1 && item.residualLikelihood >= 1
  );

  const implParts = list
    .map((item, idx) => {
      const txt = item.implementation.trim();
      if (!txt) return '';
      if (list.length === 1) return txt;
      const shortLbl = item.periodLabel.trim() || `Sem.${idx + 1}`;
      return `${shortLbl}: ${txt}`;
    })
    .filter(Boolean);

  const combinedImplementation = implParts.join(' | ');

  if (evaluated.length === 0 || inherentRisk <= 0) {
    return {
      evaluatedCount: 0,
      evidenceCount,
      latestSeverity: 0,
      latestLikelihood: 0,
      latestResidualScore: null,
      summedRpn: null,
      latestRpn: null,
      averageRpn: null,
      effectiveAchievementRpn: null,
      combinedImplementation,
    };
  }

  const latest = evaluated[evaluated.length - 1];
  const latestSeverity = clampEvalScale(latest.residualSeverity);
  const latestLikelihood = clampEvalScale(latest.residualLikelihood);
  const latestResidualScore = latestSeverity * latestLikelihood;

  const perEntryRpns = evaluated.map((entry) => {
    const score = clampEvalScale(entry.residualSeverity) * clampEvalScale(entry.residualLikelihood);
    return (inherentRisk - score) / inherentRisk;
  });

  const latestRpn = perEntryRpns[perEntryRpns.length - 1];
  const averageRpn =
    perEntryRpns.reduce((sum, val) => sum + val, 0) / perEntryRpns.length;
  const rawSumRpn = perEntryRpns.reduce((sum, val) => sum + val, 0);
  const summedRpn =
    perEntryRpns.length === 1 ? latestRpn : Math.min(1, rawSumRpn);

  const effectiveAchievementRpn =
    perEntryRpns.length <= 1
      ? latestRpn
      : mode === 'latest'
        ? latestRpn
        : summedRpn;

  return {
    evaluatedCount: evaluated.length,
    evidenceCount,
    latestSeverity,
    latestLikelihood,
    latestResidualScore,
    summedRpn,
    latestRpn,
    averageRpn,
    effectiveAchievementRpn,
    combinedImplementation,
  };
}

/**
 * Sort risks strictly by official 8-group MFK order while preserving relative order inside each group,
 * and compute all derived risk scores, risk levels, and accumulated Semester RPN achievements.
 */
export function computeHospitalRisks(risks: HospitalRiskRow[]): ComputedHospitalRisk[] {
  const groupOrder = new Map<RiskGroup, number>(RISK_GROUPS.map((g, idx) => [g, idx]));

  const indexed = risks.map((r, originalIdx) => ({
    r: { ...r, riskGroup: normalizeRiskGroupName(r.riskGroup) },
    originalIdx,
  }));
  indexed.sort((a, b) => {
    const ga = groupOrder.get(a.r.riskGroup) ?? 99;
    const gb = groupOrder.get(b.r.riskGroup) ?? 99;
    if (ga !== gb) return ga - gb;
    return a.originalIdx - b.originalIdx;
  });

  const groupCounters = new Map<RiskGroup, number>();

  return indexed.map(({ r }, idx) => {
    const nextGroupNo = (groupCounters.get(r.riskGroup) ?? 0) + 1;
    groupCounters.set(r.riskGroup, nextGroupNo);

    const severity = clampRatingScale(r.severity, 1);
    const likelihood = clampRatingScale(r.likelihood, 1);
    const inherentRisk = severity * likelihood;
    const inherentLevel = getRiskLevel(inherentRisk);

    const acc = computeAccumulatedEvaluationMetrics(
      inherentRisk,
      r.semesterEvaluations,
      r.rpnAccumulationMode ?? 'sum',
      {
        implementationSem1: r.implementationSem1,
        evalSeveritySem1: clampEvalScale(r.evalSeveritySem1),
        evalLikelihoodSem1: clampEvalScale(r.evalLikelihoodSem1),
      }
    );

    const evalSeveritySem1 = acc.latestSeverity;
    const evalLikelihoodSem1 = acc.latestLikelihood;
    const isEvaluatedSem1 = acc.evaluatedCount > 0;
    const residualRiskScore = acc.latestResidualScore;
    const residualLevel = residualRiskScore !== null ? getRiskLevel(residualRiskScore) : null;
    const achievementRpnSem1 = acc.effectiveAchievementRpn;

    let statusPerubahan: ComputedHospitalRisk['statusPerubahan'] = 'Belum Dievaluasi';
    if (residualRiskScore !== null) {
      if (residualRiskScore < inherentRisk) statusPerubahan = 'Turun';
      else if (residualRiskScore > inherentRisk) statusPerubahan = 'Naik';
      else statusPerubahan = 'Tetap';
    }

    return {
      ...r,
      severity,
      likelihood,
      implementationSem1:
        r.semesterEvaluations && r.semesterEvaluations.length > 0
          ? acc.combinedImplementation
          : r.implementationSem1,
      evalSeveritySem1,
      evalLikelihoodSem1,
      globalNo: idx + 1,
      groupNo: nextGroupNo,
      inherentRisk,
      inherentLevel,
      isEvaluatedSem1,
      residualRiskScore,
      residualLevel,
      achievementRpnSem1,
      evaluatedPeriodCount: acc.evaluatedCount,
      evidenceCount: acc.evidenceCount,
      statusPerubahan,
    };
  });
}

export function groupComputedRisks(items: ComputedHospitalRisk[]): GroupedRisks[] {
  const byGroup = new Map<RiskGroup, ComputedHospitalRisk[]>();
  items.forEach((item) => {
    const list = byGroup.get(item.riskGroup) ?? [];
    list.push(item);
    byGroup.set(item.riskGroup, list);
  });

  const result: GroupedRisks[] = [];
  RISK_GROUPS.forEach((group) => {
    const list = byGroup.get(group);
    if (list && list.length > 0) {
      result.push({
        group,
        banner: RISK_GROUP_BANNERS[group],
        items: list,
      });
    }
  });
  return result;
}

export function computeCategoryConsolidation(
  items: ComputedHospitalRisk[]
): { rows: ConsolidationSummaryRow[]; totals: Omit<ConsolidationSummaryRow, 'no' | 'label'> } {
  const rows: ConsolidationSummaryRow[] = RISK_CATEGORIES.map((category, idx) => {
    const matched = items.filter((r) => r.riskCategory === category);
    return {
      no: idx + 1,
      label: category,
      total: matched.length,
      low: matched.filter((r) => r.inherentLevel === 'Low').length,
      medium: matched.filter((r) => r.inherentLevel === 'Moderate').length,
      high: matched.filter((r) => r.inherentLevel === 'High').length,
    };
  });

  const totals = rows.reduce(
    (acc, row) => ({
      total: acc.total + row.total,
      low: acc.low + row.low,
      medium: acc.medium + row.medium,
      high: acc.high + row.high,
    }),
    { total: 0, low: 0, medium: 0, high: 0 }
  );

  return { rows, totals };
}

export function computeGroupConsolidation(
  items: ComputedHospitalRisk[]
): { rows: ConsolidationSummaryRow[]; totals: Omit<ConsolidationSummaryRow, 'no' | 'label'> } {
  const rows: ConsolidationSummaryRow[] = RISK_GROUPS.map((group, idx) => {
    const matched = items.filter((r) => r.riskGroup === group);
    return {
      no: idx + 1,
      label: group,
      total: matched.length,
      low: matched.filter((r) => r.inherentLevel === 'Low').length,
      medium: matched.filter((r) => r.inherentLevel === 'Moderate').length,
      high: matched.filter((r) => r.inherentLevel === 'High').length,
    };
  });

  const totals = rows.reduce(
    (acc, row) => ({
      total: acc.total + row.total,
      low: acc.low + row.low,
      medium: acc.medium + row.medium,
      high: acc.high + row.high,
    }),
    { total: 0, low: 0, medium: 0, high: 0 }
  );

  return { rows, totals };
}

export interface DashboardAnalytics {
  totalRisks: number;
  priorityRisks: number;
  lowCount: number;
  mediumCount: number;
  highCount: number;
  evaluatedCount: number;
  pendingEvalCount: number;
  evaluatedPriorityCount: number;
  residualLowCount: number;
  residualMediumCount: number;
  residualHighCount: number;
  reducedRiskCount: number;
  avgInherentScore: number;
  avgResidualScore: number;
  avgRpnAchievement: number | null;
  categoryConsolidation: ReturnType<typeof computeCategoryConsolidation>;
  groupConsolidation: ReturnType<typeof computeGroupConsolidation>;
  priorityCategoryConsolidation: ReturnType<typeof computeCategoryConsolidation>;
  priorityGroupConsolidation: ReturnType<typeof computeGroupConsolidation>;
  inherentMatrix: number[][]; // [severity 1..5][likelihood 1..5]
  residualMatrix: number[][];
}

export function computeDashboardAnalytics(items: ComputedHospitalRisk[]): DashboardAnalytics {
  const priorityItems = items.filter((r) => r.isPriority);
  const evaluatedItems = items.filter((r) => r.isEvaluatedSem1);
  const evaluatedPriorityItems = priorityItems.filter((r) => r.isEvaluatedSem1);

  const lowCount = items.filter((r) => r.inherentLevel === 'Low').length;
  const mediumCount = items.filter((r) => r.inherentLevel === 'Moderate').length;
  const highCount = items.filter((r) => r.inherentLevel === 'High').length;

  const residualLowCount = evaluatedItems.filter((r) => r.residualLevel === 'Low').length;
  const residualMediumCount = evaluatedItems.filter((r) => r.residualLevel === 'Moderate').length;
  const residualHighCount = evaluatedItems.filter((r) => r.residualLevel === 'High').length;

  const reducedRiskCount = evaluatedItems.filter((r) => r.statusPerubahan === 'Turun').length;

  const avgInherentScore =
    items.length > 0 ? items.reduce((sum, r) => sum + r.inherentRisk, 0) / items.length : 0;

  const avgResidualScore =
    evaluatedItems.length > 0
      ? evaluatedItems.reduce((sum, r) => sum + (r.residualRiskScore ?? 0), 0) /
        evaluatedItems.length
      : 0;

  const validAchievements = evaluatedItems
    .map((r) => r.achievementRpnSem1)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  const avgRpnAchievement =
    validAchievements.length > 0
      ? validAchievements.reduce((sum, v) => sum + v, 0) / validAchievements.length
      : null;

  // 5x5 matrices indexed [5-severity][likelihood-1] so row 0 is Severity 5, col 0 is Likelihood 1
  const inherentMatrix = Array.from({ length: 5 }, () => Array<number>(5).fill(0));
  const residualMatrix = Array.from({ length: 5 }, () => Array<number>(5).fill(0));

  items.forEach((r) => {
    inherentMatrix[5 - r.severity][r.likelihood - 1] += 1;
    if (r.isEvaluatedSem1) {
      residualMatrix[5 - r.evalSeveritySem1][r.evalLikelihoodSem1 - 1] += 1;
    }
  });

  return {
    totalRisks: items.length,
    priorityRisks: priorityItems.length,
    lowCount,
    mediumCount,
    highCount,
    evaluatedCount: evaluatedItems.length,
    pendingEvalCount: items.length - evaluatedItems.length,
    evaluatedPriorityCount: evaluatedPriorityItems.length,
    residualLowCount,
    residualMediumCount,
    residualHighCount,
    reducedRiskCount,
    avgInherentScore,
    avgResidualScore,
    avgRpnAchievement,
    categoryConsolidation: computeCategoryConsolidation(items),
    groupConsolidation: computeGroupConsolidation(items),
    priorityCategoryConsolidation: computeCategoryConsolidation(priorityItems),
    priorityGroupConsolidation: computeGroupConsolidation(priorityItems),
    inherentMatrix,
    residualMatrix,
  };
}


/** Snapshot tren antar tahun dari data aktual tahun pembanding (bukan perkiraan). */
export function computeYearlySnapshot(
  year: string,
  items: Array<Pick<HospitalRiskRow, 'severity' | 'likelihood'>>
): YearlyRiskSnapshot {
  let high = 0;
  let moderate = 0;
  let low = 0;
  let sum = 0;
  items.forEach((r) => {
    const score = clampRatingScale(r.severity) * clampRatingScale(r.likelihood);
    sum += score;
    const lvl = getRiskLevel(score);
    if (lvl === 'High') high += 1;
    else if (lvl === 'Moderate') moderate += 1;
    else low += 1;
  });
  return {
    year,
    total: items.length,
    high,
    moderate,
    low,
    avgScore: items.length > 0 ? Number((sum / items.length).toFixed(1)) : 0,
  };
}
