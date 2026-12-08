export type RiskCategory =
  | 'Operational'
  | 'Clinical/Patient Safety'
  | 'Strategic'
  | 'Financial'
  | 'Human Capital'
  | 'Legal/Regulatory'
  | 'Technology'
  | 'Hazard';

export type RiskGroup =
  | 'Keselamatan'
  | 'Keselamatan Kebakaran'
  | 'Pengelolaan Kedaruratan dan Bencana'
  | 'Keamanan'
  | 'Renovasi Konstruksi'
  | 'Bahan dan Limbah Berbahaya'
  | 'Utilitas'
  | 'Peralatan Medis';

export type RatingScale = 1 | 2 | 3 | 4 | 5;
export type EvalRatingScale = 0 | 1 | 2 | 3 | 4 | 5;
export type RiskLevel = 'Low' | 'Medium' | 'High';

export type ActiveTab =
  | 'dashboard'
  | 'consolidated'
  | 'all-risk'
  | 'priority'
  | 'eval-all'
  | 'eval-priority'
  | 'indikator-mutu'
  | 'pcra'
  | 'referensi';

export type QualityDimension =
  | 'Keselamatan'
  | 'Efektivitas'
  | 'Ketepatan Waktu'
  | 'Kepatuhan'
  | 'Efisiensi';

export interface QualityIndicatorRow {
  id: string;
  judul: string;
  dimensi: QualityDimension;
  unitTerkait: string;
  numeratorLabel: string;
  denominatorLabel: string;
  numeratorValue: number;
  denominatorValue: number;
  targetPct: number;
  targetText: string;
  periode: string;
  rtl: string;
}

export type PcraConstructionType = 'Tipe A' | 'Tipe B' | 'Tipe C' | 'Tipe D';
export type PcraPatientRiskGroup = 'Rendah' | 'Sedang' | 'Tinggi' | 'Sangat Tinggi';
export type PcraPrecautionClass = 'Kelas I' | 'Kelas II' | 'Kelas III' | 'Kelas IV';
export type PcraStatus = 'Perencanaan' | 'Berjalan' | 'Selesai';

export interface PcraProjectRow {
  id: string;
  kode: string;
  namaProyek: string;
  lokasi: string;
  kontraktor: string;
  pic: string;
  periode: string;
  tipeKonstruksi: PcraConstructionType;
  kelompokPasien: PcraPatientRiskGroup;
  status: PcraStatus;
  pengendalianUdara: string;
  pengendalianInfeksi: string;
  pengendalianUtilitas: string;
  pengendalianKebisingan: string;
  pengendalianKebakaran: string;
  pengendalianB3Puing: string;
  alurAksesKeamanan: string;
}

export interface ReferenceRegulation {
  id: string;
  code: string;
  title: string;
  category: RiskGroup | 'Umum';
  summary: string;
  year: string;
}

export interface DocumentMetadata {
  namaInstansi: string;
  unit: string;
  unitFullName: string;
  tahun: string;
}

export interface HospitalRiskRow {
  uid: string;
  riskCategory: RiskCategory;
  riskGroup: RiskGroup;
  /** Pernyataan risiko lengkap */
  risk: string;
  /** Akar penyebab risiko */
  penyebab: string;
  /** Daftar bernomor 1., 2., 3. dampak yang ditimbulkan */
  impactDescription: string;
  /** Severity 1..5 */
  severity: RatingScale;
  /** Likelihood 1..5 */
  likelihood: RatingScale;
  /** Daftar bernomor 1., 2., 3. rencana mitigasi */
  mitigationPlan: string;
  /** Daftar bernomor unit penanggung jawab, misal: 1. FMS\n2. HSE */
  riskOwner: string;
  /** Tenggat waktu, misal: 2026 */
  dueDate: string;
  /** Masuk Sheet 3 (Risk Assessment Priority) & Sheet 4 (Evaluasi Sem.1 Risk Priority) */
  isPriority: boolean;
  /** Format standar KPI: poin indikator, Target 100%, Numerator, Denominator */
  measurement: string;
  /** Realisasi mitigasi Semester 1 di Sheet 5, misal: 100%, 90%, atau '' jika belum dievaluasi */
  implementationSem1: string;
  /** Severity residual Semester 1 (0 = belum dievaluasi, 1..5 = sudah dievaluasi) */
  evalSeveritySem1: EvalRatingScale;
  /** Likelihood residual Semester 1 (0 = belum dievaluasi, 1..5 = sudah dievaluasi) */
  evalLikelihoodSem1: EvalRatingScale;
}

export interface ComputedHospitalRisk extends HospitalRiskRow {
  globalNo: number;
  groupNo: number;
  inherentRisk: number;
  inherentLevel: RiskLevel;
  isEvaluatedSem1: boolean;
  residualRiskScore: number | null;
  residualLevel: RiskLevel | null;
  achievementRpnSem1: number | null;
  statusPerubahan: 'Turun' | 'Tetap' | 'Naik' | 'Belum Dievaluasi';
}

export interface ConsolidationSummaryRow {
  no: number;
  label: string;
  total: number;
  low: number;
  medium: number;
  high: number;
}

export interface HospitalWorkbookState {
  metadata: DocumentMetadata;
  risks: HospitalRiskRow[];
}
