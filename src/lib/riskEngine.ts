import {
  ComputedHospitalRisk,
  ConsolidationSummaryRow,
  EvalRatingScale,
  HospitalRiskRow,
  RatingScale,
  RiskCategory,
  RiskGroup,
  RiskLevel,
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
  'Renovasi Konstruksi',
  'Bahan dan Limbah Berbahaya',
  'Utilitas',
  'Peralatan Medis',
];

export const RISK_GROUP_BANNERS: Record<RiskGroup, string> = {
  Keselamatan: 'KESELAMATAN',
  'Keselamatan Kebakaran': 'KESELAMATAN KEBAKARAN',
  'Pengelolaan Kedaruratan dan Bencana': 'PENGELOLAAN KEDARURATAN DAN BENCANA',
  Keamanan: 'KEAMANAN',
  'Renovasi Konstruksi': 'RENOVASI KONSTRUKSI',
  'Bahan dan Limbah Berbahaya': 'BAHAN DAN LIMBAH BERBAHAYA',
  Utilitas: 'UTILITAS',
  'Peralatan Medis': 'PERALATAN MEDIS',
};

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
 * - Medium: 5–12
 * - High: 15–25
 */
export function getRiskLevel(score: number): RiskLevel {
  if (score >= 15) return 'High';
  if (score >= 5) return 'Medium';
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

/**
 * Sort risks strictly by official 8-group MFK order while preserving relative order inside each group,
 * and compute all derived risk scores, risk levels, and Semester 1 RPN achievements.
 */
export function computeHospitalRisks(risks: HospitalRiskRow[]): ComputedHospitalRisk[] {
  const groupOrder = new Map<RiskGroup, number>(RISK_GROUPS.map((g, idx) => [g, idx]));

  const indexed = risks.map((r, originalIdx) => ({ r, originalIdx }));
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

    const evalSeveritySem1 = clampEvalScale(r.evalSeveritySem1);
    const evalLikelihoodSem1 = clampEvalScale(r.evalLikelihoodSem1);
    const isEvaluatedSem1 = evalSeveritySem1 >= 1 && evalLikelihoodSem1 >= 1;
    const residualRiskScore = isEvaluatedSem1 ? evalSeveritySem1 * evalLikelihoodSem1 : null;
    const residualLevel = residualRiskScore !== null ? getRiskLevel(residualRiskScore) : null;
    const achievementRpnSem1 =
      residualRiskScore !== null && inherentRisk > 0
        ? (inherentRisk - residualRiskScore) / inherentRisk
        : null;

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
      medium: matched.filter((r) => r.inherentLevel === 'Medium').length,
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
      medium: matched.filter((r) => r.inherentLevel === 'Medium').length,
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
  const mediumCount = items.filter((r) => r.inherentLevel === 'Medium').length;
  const highCount = items.filter((r) => r.inherentLevel === 'High').length;

  const residualLowCount = evaluatedItems.filter((r) => r.residualLevel === 'Low').length;
  const residualMediumCount = evaluatedItems.filter((r) => r.residualLevel === 'Medium').length;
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
