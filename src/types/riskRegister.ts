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
  | 'Konstruksi dan Renovasi'
  | 'Bahan dan Limbah Berbahaya'
  | 'Utilitas'
  | 'Peralatan Medis'
  | 'FMSGA Department'
  | 'FMS'
  | 'HSE'
  | 'GA'
  | 'Lainnya';

export type RatingScale = 1 | 2 | 3 | 4 | 5;
export type EvalRatingScale = 0 | 1 | 2 | 3 | 4 | 5;
export type RiskLevel = 'Low' | 'Moderate' | 'High';

export type ActiveTab =
  | 'dashboard'
  | 'consolidated'
  | 'all-risk'
  | 'priority'
  | 'eval-semester'
  | 'eval-all'
  | 'eval-priority'
  | 'indikator-mutu'
  | 'pcra'
  | 'referensi';

export interface YearlyRiskSnapshot {
  year: string;
  total?: number;
  high: number;
  moderate: number;
  low: number;
  avgScore: number;
}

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
  /** UID risiko pada Risk Assessment Priority yang terhubung otomatis ke indikator ini */
  linkedRiskUid?: string;
  /** Sumber indikator: terhubung dari Risk Priority atau input manual */
  source?: 'priority-risk' | 'manual';
}

export type PcraConstructionType = 'Tipe A' | 'Tipe B' | 'Tipe C' | 'Tipe D';
export type PcraPatientRiskGroup = 'Rendah' | 'Sedang' | 'Tinggi' | 'Sangat Tinggi';
export type PcraPrecautionClass = 'Kelas I' | 'Kelas II' | 'Kelas III' | 'Kelas IV';
export type PcraStatus = 'Perencanaan' | 'Berjalan' | 'Selesai';
export type PcraItemStatus = 'Open' | 'On Progress' | 'Closed (Selesai)';

export interface PcraAssessmentItem {
  id: string;
  /** Form Pemeriksaan, misal: Kualitas Udara (Eksternal, HVAC), Pencegahan dan Pengendalian Infeksi (ICRA), Utilitas */
  formPemeriksaan: string;
  /** Identifikasi Bahaya (daftar bernomor) */
  identifikasiBahaya: string;
  /** Konsekuensi / Dampak (daftar bernomor) */
  konsekuensiDampak: string;
  /** Penilaian Resiko Awal — D (Dampak / Severity 1..5) */
  dampakAwal: RatingScale;
  /** Penilaian Resiko Awal — P (Probabilitas / Likelihood 1..5) */
  probabilitasAwal: RatingScale;
  /** Jenis Pengendali (Rekayasa Teknik, Administrasi, APD, dll.) */
  jenisPengendali: string;
  /** Langkah Perbaikan (daftar bernomor) */
  langkahPerbaikan: string;
  /** Setelah Perbaikan — D (Dampak Residual 0 = belum dievaluasi PSQRM, 1..5) */
  dampakSetelah: EvalRatingScale;
  /** Setelah Perbaikan — P (Probabilitas Residual 0 = belum dievaluasi PSQRM, 1..5) */
  probabilitasSetelah: EvalRatingScale;
  /** PIC penanggung jawab */
  pic: string;
  /** Tanggal Penyelesaian */
  tanggalPenyelesaian: string;
  /** Status item PCRA */
  status: PcraItemStatus;
}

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
  /** Baris-baris Identifikasi Risiko PCRA (format tabel resmi sesuai Excel PCRA Form) */
  items?: PcraAssessmentItem[];
  /** Field legacy untuk migrasi otomatis tanpa menghapus data lama */
  pengendalianUdara?: string;
  pengendalianInfeksi?: string;
  pengendalianUtilitas?: string;
  pengendalianKebisingan?: string;
  pengendalianKebakaran?: string;
  pengendalianB3Puing?: string;
  alurAksesKeamanan?: string;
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

export interface EvaluationEvidenceFile {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataUrl: string;
  uploadedAt: string;
}

export interface SemesterEvaluationEntry {
  id: string;
  /** Label periode evaluasi per 6 bulan, misal: "Semester 1 (6 Bulan)" */
  periodLabel: string;
  /** Realisasi implementasi mitigasi, misal: "100%", "90%", atau catatan singkat */
  implementation: string;
  /** Residual Severity (0 = belum dievaluasi, 1..5) */
  residualSeverity: EvalRatingScale;
  /** Residual Likelihood (0 = belum dievaluasi, 1..5) */
  residualLikelihood: EvalRatingScale;
  /** Lampiran foto / dokumen pendukung evaluasi */
  evidences?: EvaluationEvidenceFile[];
}

export type RpnAccumulationMode = 'sum' | 'latest';

export interface HospitalRiskRow {
  uid: string;
  /** Risk ID resmi (mis. MHG.O.19) — diketik manual oleh PSQRM, tidak pernah dibuat otomatis; kosong bila belum diisi */
  riskId?: string;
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
  /** Daftar evaluasi per 6 bulan (Semester 1, Semester 2, dst.) dengan bukti foto/dokumen */
  semesterEvaluations?: SemesterEvaluationEntry[];
  /** Mode perhitungan akumulasi Achievement RPN saat terdapat >1 periode evaluasi */
  rpnAccumulationMode?: RpnAccumulationMode;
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
  evaluatedPeriodCount: number;
  evidenceCount: number;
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
