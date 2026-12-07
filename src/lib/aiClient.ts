import {
  ComputedHospitalRisk,
  RatingScale,
  RiskCategory,
  RiskGroup,
} from '../types/riskRegister';

export interface DecisionCalibrationResult {
  model: string;
  isPriority: {
    recommended: boolean;
    probability: number;
    confidence: number;
  };
  riskCategory: {
    recommended: RiskCategory;
    confidence: number;
    probabilities: Record<string, number>;
  };
  riskGroup: {
    recommended: RiskGroup;
    confidence: number;
    probabilities: Record<string, number>;
  };
  severity: {
    recommended: RatingScale;
    expectedScore: number;
    confidence: number;
    probabilities: number[];
  };
  likelihood: {
    recommended: RatingScale;
    expectedScore: number;
    confidence: number;
    probabilities: number[];
  };
  projectedInherentRisk: number;
}

export interface DecisionScorePayload {
  risk: string;
  penyebab?: string;
  impactDescription?: string;
  mitigationPlan?: string;
  riskOwner?: string;
  currentCategory?: RiskCategory;
  currentGroup?: RiskGroup;
  currentSeverity?: RatingScale;
  currentLikelihood?: RatingScale;
}

export interface SemanticMatchItem {
  uid: string;
  similarity: number;
}

export interface SemanticSearchResult {
  model: string;
  mode: 'text' | 'image' | 'multimodal';
  matches: SemanticMatchItem[];
}

export function buildRiskEmbeddingText(r: ComputedHospitalRisk): string {
  return [
    `Kategori Risiko: ${r.riskCategory}`,
    `Kelompok MFK: ${r.riskGroup}`,
    `Risiko: ${r.risk}`,
    `Penyebab: ${r.penyebab}`,
    `Dampak: ${r.impactDescription}`,
    `Rencana Mitigasi: ${r.mitigationPlan}`,
    r.measurement ? `Indikator Measurement: ${r.measurement}` : '',
    `Risk Owner: ${r.riskOwner}`,
    `Tingkat Risiko: ${r.inherentLevel} (Skor ${r.inherentRisk})`,
  ]
    .filter(Boolean)
    .join('\n');
}

export async function requestDecisionCalibration(
  payload: DecisionScorePayload
): Promise<DecisionCalibrationResult> {
  const res = await fetch('/api/ai/decision-score', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });

  const data = (await res.json().catch(() => null)) as
    | (DecisionCalibrationResult & { error?: string })
    | null;

  if (!res.ok) {
    throw new Error(data?.error || `Gagal menjalankan kalibrasi AI (${res.status}).`);
  }

  if (!data || !data.isPriority || !data.severity || !data.likelihood) {
    throw new Error('Respons kalibrasi AI tidak lengkap. Silakan coba lagi.');
  }

  return data;
}

export async function requestSemanticSearch(params: {
  query?: string;
  image?: { data: string; mimeType: string } | null;
  risks: ComputedHospitalRisk[];
}): Promise<SemanticSearchResult> {
  const items = params.risks.map((r) => ({
    uid: r.uid,
    text: buildRiskEmbeddingText(r),
  }));

  const res = await fetch('/api/ai/semantic-search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: params.query?.trim() || undefined,
      image: params.image || undefined,
      items,
    }),
  });

  const data = (await res.json().catch(() => null)) as
    | (SemanticSearchResult & { error?: string })
    | null;

  if (!res.ok) {
    throw new Error(data?.error || `Gagal menjalankan pencarian semantik AI (${res.status}).`);
  }

  if (!data || !Array.isArray(data.matches)) {
    throw new Error('Respons pencarian semantik AI tidak lengkap. Silakan coba lagi.');
  }

  return data;
}

export type RiskPillarField =
  | 'risk'
  | 'penyebab'
  | 'impactDescription'
  | 'mitigationPlan'
  | 'measurement';

export interface FivePillarValues {
  risk: string;
  penyebab: string;
  impactDescription: string;
  mitigationPlan: string;
  measurement: string;
}

export interface RiskAssistPayload extends FivePillarValues {
  riskCategory: RiskCategory;
  riskGroup: RiskGroup;
}

export interface RiskAssistCompleteResult {
  model: string;
  mode: 'complete' | 'single';
  targetField?: RiskPillarField;
  filled: FivePillarValues;
  summaryNote: string;
}

export interface CrossCheckItemResult {
  ok: boolean;
  note: string;
}

export interface RiskCrossCheckResult {
  model: string;
  alignmentScore: number;
  status: 'selaras' | 'kurang_nyambung' | 'tidak_selaras';
  statusLabel: string;
  checks: {
    riskVsPenyebab: CrossCheckItemResult;
    riskVsImpact: CrossCheckItemResult;
    mitigationCoverage: CrossCheckItemResult;
    mitigationVsMeasurement: CrossCheckItemResult;
  };
  correctionPoints: string[];
  revised: FivePillarValues;
}

export async function requestFivePillarComplete(
  payload: RiskAssistPayload & { targetField?: RiskPillarField }
): Promise<RiskAssistCompleteResult> {
  const mode = payload.targetField ? 'single' : 'complete';
  const res = await fetch('/api/ai/risk-assist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, mode }),
  });

  const data = (await res.json().catch(() => null)) as
    | (RiskAssistCompleteResult & { error?: string })
    | null;

  if (!res.ok) {
    throw new Error(data?.error || `Gagal melengkapi 5 pilar risiko (${res.status}).`);
  }

  if (!data || !data.filled || typeof data.filled !== 'object') {
    throw new Error('Respons server AI tidak lengkap. Silakan muat ulang atau coba lagi.');
  }

  return data;
}

export async function requestFivePillarCrossCheck(
  payload: RiskAssistPayload
): Promise<RiskCrossCheckResult> {
  const res = await fetch('/api/ai/risk-assist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...payload, mode: 'crosscheck' }),
  });

  const data = (await res.json().catch(() => null)) as
    | (RiskCrossCheckResult & { error?: string })
    | null;

  if (!res.ok) {
    throw new Error(data?.error || `Gagal menjalankan Cross-Check Keselarasan AI (${res.status}).`);
  }

  if (
    !data ||
    !data.checks ||
    !data.checks.riskVsPenyebab ||
    !data.checks.riskVsImpact ||
    !data.checks.mitigationCoverage ||
    !data.checks.mitigationVsMeasurement ||
    !data.revised
  ) {
    throw new Error('Respons hasil Cross-Check AI tidak lengkap. Silakan coba lagi.');
  }

  return {
    ...data,
    correctionPoints: Array.isArray(data.correctionPoints) ? data.correctionPoints : [],
  };
}

