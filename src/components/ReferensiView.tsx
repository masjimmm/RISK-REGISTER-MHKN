import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Grid3X3,
  Lock,
  Plus,
  Scale,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  DocumentMetadata,
  RatingScale,
  ReferenceRegulation,
  RiskGroup,
  RiskLevel,
} from '../types/riskRegister';
import {
  LIKELIHOOD_CRITERIA,
  RISK_GROUPS,
  SEVERITY_CRITERIA,
  getRiskLevel,
} from '../lib/riskEngine';
import { RiskScoreCell, SheetDocumentHeader } from './RiskBadgeHeader';

export const DEFAULT_REGULATIONS: ReferenceRegulation[] = [
  {
    id: 'reg-pmk-66-2016',
    code: 'Permenkes RI No. 66 Tahun 2016',
    title: 'Keselamatan dan Kesehatan Kerja Rumah Sakit',
    category: 'Keselamatan',
    year: '2016',
    summary:
      'Pedoman wajib penyelenggaraan manajemen risiko keselamatan dan kesehatan kerja rumah sakit, pengendalian bahaya lingkungan kerja, ergonomi, dan perlindungan sumber daya manusia rumah sakit.',
  },
  {
    id: 'reg-starkes-mfk',
    code: 'Kepmenkes HK.01.07/MENKES/1596/2024',
    title: 'Standar Akreditasi Rumah Sakit Bab Manajemen Fasilitas dan Keselamatan',
    category: 'Umum',
    year: '2024',
    summary:
      'Acuan utama penyusunan Risk Register MFK tahunan meliputi keselamatan, keamanan, bahan dan limbah berbahaya, kedaruratan dan bencana, keselamatan kebakaran, peralatan medis, utilitas, dan konstruksi dan renovasi.',
  },
  {
    id: 'reg-pu-26-2008',
    code: 'Permen PU No. 26/PRT/M/2008',
    title: 'Persyaratan Teknis Sistem Proteksi Kebakaran pada Bangunan Gedung dan Lingkungan',
    category: 'Keselamatan Kebakaran',
    year: '2008',
    summary:
      'Standar teknis sistem proteksi kebakaran aktif dan pasif meliputi APAR, hydrant, sprinkler, detektor asap/panas, kompartemenisasi asap, serta jalur evakuasi darurat bangunan gedung rumah sakit.',
  },
  {
    id: 'reg-lhk-56-2015',
    code: 'Permen LHK No. P.56/Menlhk-Setjen/2015',
    title: 'Tata Cara dan Persyaratan Teknis Pengelolaan Limbah B3 Fasilitas Pelayanan Kesehatan',
    category: 'Bahan dan Limbah Berbahaya',
    year: '2015',
    summary:
      'Mengatur pemilahan, pewadahan, penyimpanan sementara TPS Limbah B3, pengangkutan berizin, lembar data keselamatan bahan, spill kit, hingga pemusnahan limbah medis infeksius dan bahan kimia berbahaya.',
  },
  {
    id: 'reg-menaker-12-2015',
    code: 'Permenaker RI No. 12 Tahun 2015',
    title: 'Keselamatan dan Kesehatan Kerja Listrik di Tempat Kerja',
    category: 'Utilitas',
    year: '2015',
    summary:
      'Persyaratan riksa uji berkala instalasi listrik, panel distribusi, sistem pentanahan, proteksi petir, serta keandalan genset dan UPS untuk menjamin kontinuitas layanan kritis rumah sakit.',
  },
  {
    id: 'reg-pmk-4-2016',
    code: 'Permenkes RI No. 4 Tahun 2016',
    title: 'Penggunaan Gas Medik dan Vakum Medik pada Fasilitas Pelayanan Kesehatan',
    category: 'Utilitas',
    year: '2016',
    summary:
      'Standar instalasi sentral gas medis, manifold oksigen, sistem alarm tekanan gas medis, pemeliharaan preventif, dan uji kebocoran jaringan pipa oksigen serta vakum medis.',
  },
  {
    id: 'reg-pmk-54-2015',
    code: 'Permenkes RI No. 54 Tahun 2015',
    title: 'Pengujian dan Kalibrasi Alat Kesehatan',
    category: 'Peralatan Medis',
    year: '2015',
    summary:
      'Kewajiban pengujian, kalibrasi minimal setahun sekali, dan pemeliharaan preventif seluruh peralatan medis agar akurat, laik pakai, dan aman bagi pasien serta operator.',
  },
  {
    id: 'reg-pmk-7-2019',
    code: 'Permenkes RI No. 7 Tahun 2019',
    title: 'Kesehatan Lingkungan Rumah Sakit dan Pengendalian Risiko Renovasi',
    category: 'Konstruksi dan Renovasi',
    year: '2019',
    summary:
      'Persyaratan kualitas udara, air bersih, pengelolaan limbah cair IPAL, pengendalian vektor, serta asesmen risiko pengendalian infeksi PCRA dan ICRA sebelum pekerjaan konstruksi dan renovasi.',
  },
];

interface GuideStep {
  step: string;
  title: string;
  tag: string;
  summary: string;
  bullets: string[];
}

const GUIDE_STEPS: GuideStep[] = [
  {
    step: '01',
    title: 'Penentuan Risk Category & Risk Group',
    tag: 'Klasifikasi Risiko',
    summary:
      'Setiap potensi risiko fasilitas dan keselamatan dikelompokkan berdasarkan 8 Risk Category strategis rumah sakit serta 9 Risk Group MFK resmi.',
    bullets: [
      'Risk Category: Operational, Clinical/Patient Safety, Strategic, Financial, Human Capital, Legal/Regulatory, Technology, dan Hazard.',
      'Risk Group: Keselamatan, Keselamatan Kebakaran, Pengelolaan Kedaruratan dan Bencana, Keamanan, Konstruksi dan Renovasi, Bahan dan Limbah Berbahaya, Utilitas, Peralatan Medis, FMSGA Department, FMS, HSE, GA, dan Lainnya.',
      'Penulisan pernyataan risiko memuat kejadian spesifik, penyebab akar masalah, dan dampak terukur secara bernomor.',
    ],
  },
  {
    step: '02',
    title: 'Penilaian Inherent Risk Awal',
    tag: 'Skor 1 sampai 25',
    summary:
      'Skor risiko awal dihitung dengan mengalikan tingkat keparahan dampak (Severity 1–5) dan kemungkinan kejadian (Likelihood 1–5).',
    bullets: [
      'Low Risk: skor 1–4 — Risiko dapat diterima dengan pengendalian rutin dan pemantauan berkala.',
      'Moderate Risk: skor 5–11 — Perlu rencana mitigasi terukur, penanggung jawab jelas, dan evaluasi Semester.',
      'High Risk: skor 12–25 — Prioritas utama tindakan perbaikan segera, eskalasi manajemen, dan kontrol berlapis.',
    ],
  },
  {
    step: '03',
    title: 'Penetapan Risk Priority',
    tag: 'Risiko Prioritas Unit',
    summary:
      'Risiko dengan skor Moderate/High, dampak keselamatan pasien/staf signifikan, atau kepatuhan regulasi kritis ditandai sebagai Risk Priority.',
    bullets: [
      'Risiko prioritas otomatis tampil pada lembar Risk Assessment Priority dan Evaluasi Semester 1 Risk Priority.',
      'Wajib dilengkapi rencana mitigasi konkret, unit penanggung jawab Risk Owner, Due Date, serta indikator Measurement.',
    ],
  },
  {
    step: '04',
    title: 'Format Measurement KPI Standar',
    tag: 'Target · Numerator · Denominator',
    summary:
      'Kolom Measurement memastikan keberhasilan mitigasi dapat diaudit secara objektif pada setiap periode evaluasi.',
    bullets: [
      'Cantumkan uraian indikator kinerja utama dan target pencapaian, misalnya Target: 100% atau 0 insiden.',
      'Sertakan Numerator (jumlah realisasi inspeksi, pelatihan, atau perbaikan selesai) dan Denominator (total rencana atau objek yang wajib diperiksa).',
    ],
  },
  {
    step: '05',
    title: 'Membaca Achievements of RPN Semester 1 dan 2',
    tag: 'Efektivitas Penurunan Risiko',
    summary:
      'Setelah mitigasi berjalan pada Semester 1, dilakukan penilaian ulang Residual Severity dan Residual Likelihood untuk menghitung penurunan skor risiko.',
    bullets: [
      'Rumus: Achievements of RPN = (Inherent Risk − Residual Risk Score) ÷ Inherent Risk × 100%.',
      'Persentase positif menandakan skor risiko berhasil turun, 0% berarti tetap, dan nilai negatif menandakan perlunya eskalasi mitigasi tambahan.',
    ],
  },
];

const LEVEL_ACTIONS: Record<
  RiskLevel,
  { badge: string; headline: string; action: string; tint: string }
> = {
  Low: {
    badge: 'Low · Skor 1–4',
    headline: 'Risiko Rendah — Dapat Diterima dengan Pengendalian Rutin',
    action:
      'Pertahankan SOP existing, inspeksi fasilitas berkala sesuai jadwal preventif, dan dokumentasikan bukti kepatuhan rutin di unit kerja.',
    tint: 'bg-[#DCFCE7]/80 border-[#86EFAC] text-[#14532D]',
  },
  Moderate: {
    badge: 'Moderate · Skor 5–11',
    headline: 'Risiko Menengah — Perlu Mitigasi Terjadwal & Pemantauan Semester',
    action:
      'Susun rencana mitigasi terukur dengan Risk Owner dan target waktu jelas, lengkapi indikator Measurement, lalu evaluasi ulang pada Semester 1.',
    tint: 'bg-[#FEF3C7]/85 border-[#FCD34D] text-[#78350F]',
  },
  High: {
    badge: 'High · Skor 12–25',
    headline: 'Risiko Tinggi — Prioritas Tindakan Segera & Eskalasi Manajemen',
    action:
      'Tetapkan sebagai Risk Priority, terapkan kontrol teknis dan administratif segera, laporkan ke manajemen rumah sakit, dan pantau implementasi secara ketat.',
    tint: 'bg-[#FEE2E2]/85 border-[#FCA5A5] text-[#7F1D1D]',
  },
};

interface ReferensiViewProps {
  metadata: DocumentMetadata;
  regulations: ReferenceRegulation[];
  isAdmin: boolean;
  canAddRegulation?: boolean;
  onAddRegulation: (reg: ReferenceRegulation) => void;
  onUpdateRegulation: (reg: ReferenceRegulation) => void;
  onDeleteRegulation: (id: string) => void;
  onRequireAdmin: () => void;
}

export function ReferensiView({
  metadata,
  regulations,
  isAdmin,
  canAddRegulation,
  onAddRegulation,
  onUpdateRegulation,
  onDeleteRegulation,
  onRequireAdmin,
}: ReferensiViewProps) {
  const allowAddRegulation = canAddRegulation ?? isAdmin;
  // Interactive 5x5 Matrix state
  const [selectedSeverity, setSelectedSeverity] = useState<RatingScale>(4);
  const [selectedLikelihood, setSelectedLikelihood] = useState<RatingScale>(3);

  // Regulations search & filter state
  const [regSearch, setRegSearch] = useState('');
  const [regCategory, setRegCategory] = useState<RiskGroup | 'Umum' | 'ALL'>('ALL');

  // Admin Add / Edit Regulation modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<RiskGroup | 'Umum'>('Umum');
  const [formYear, setFormYear] = useState(metadata.tahun || String(new Date().getFullYear()));
  const [formSummary, setFormSummary] = useState('');
  const [formError, setFormError] = useState('');

  const simScore = selectedSeverity * selectedLikelihood;
  const simLevel = getRiskLevel(simScore);
  const simAction = LEVEL_ACTIONS[simLevel];
  const activeSevCriterion =
    SEVERITY_CRITERIA.find((c) => c.value === selectedSeverity) ?? SEVERITY_CRITERIA[0];
  const activeLikCriterion =
    LIKELIHOOD_CRITERIA.find((c) => c.value === selectedLikelihood) ?? LIKELIHOOD_CRITERIA[0];

  const filteredRegulations = useMemo(() => {
    const q = regSearch.trim().toLowerCase();
    return regulations.filter((reg) => {
      if (regCategory !== 'ALL' && reg.category !== regCategory) return false;
      if (!q) return true;
      return (
        reg.code.toLowerCase().includes(q) ||
        reg.title.toLowerCase().includes(q) ||
        reg.summary.toLowerCase().includes(q) ||
        reg.category.toLowerCase().includes(q) ||
        reg.year.toLowerCase().includes(q)
      );
    });
  }, [regulations, regSearch, regCategory]);

  const openAddModal = () => {
    if (!allowAddRegulation) {
      onRequireAdmin();
      return;
    }
    setEditingId(null);
    setFormCode('');
    setFormTitle('');
    setFormCategory('Umum');
    setFormYear(metadata.tahun || String(new Date().getFullYear()));
    setFormSummary('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (reg: ReferenceRegulation) => {
    if (!isAdmin) {
      onRequireAdmin();
      return;
    }
    setEditingId(reg.id);
    setFormCode(reg.code);
    setFormTitle(reg.title);
    setFormCategory(reg.category);
    setFormYear(reg.year);
    setFormSummary(reg.summary);
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmitRegulation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCode.trim() || !formTitle.trim()) {
      setFormError('Nomor peraturan dan judul pedoman wajib diisi.');
      return;
    }
    const clean = (val: string) => val.replace(/\bK3(?:RS|L)\b/gi, 'HSE').trim();
    const payload: ReferenceRegulation = {
      id: editingId ?? `reg-${Date.now()}`,
      code: clean(formCode),
      title: clean(formTitle),
      category: formCategory,
      year: formYear.trim() || metadata.tahun || String(new Date().getFullYear()),
      summary: clean(formSummary) || 'Pedoman acuan manajemen risiko dan keselamatan fasilitas rumah sakit.',
    };
    if (editingId) {
      onUpdateRegulation(payload);
    } else {
      onAddRegulation(payload);
    }
    setModalOpen(false);
  };

  return (
    <div className="space-y-6 animate-ios-in">
      <SheetDocumentHeader
        title="REFERENSI PEDOMAN, MATRIKS RISIKO & REGULASI FMSGA"
        metadata={metadata}
      />

      {/* SECTION 1: Pedoman & Alur Penyusunan Risk Assessment FMSGA */}
      <section className="liquid-glass overflow-hidden">
        <div className="bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <ClipboardList className="w-4 h-4 text-sky-200 shrink-0" />
            <div>
              <h2 className="text-xs sm:text-sm font-bold tracking-wide uppercase">
                1. Pedoman &amp; Alur Penyusunan Risk Assessment FMSGA
              </h2>
              <p className="text-[11px] text-sky-100/85">
                Panduan praktis klasifikasi risiko, penetapan prioritas, KPI Measurement, hingga evaluasi RPN Semester 1
              </p>
            </div>
          </div>
          <span className="px-2.5 py-1 rounded-full bg-white/15 border border-white/25 text-[11px] font-semibold">
            5 Langkah Standar
          </span>
        </div>

        <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {GUIDE_STEPS.map((item) => (
            <article
              key={item.step}
              className="liquid-glass-inner liquid-glass-card p-4 flex flex-col justify-between gap-3 border border-white/85"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center justify-center w-8 h-8 rounded-xl bg-gradient-to-br from-[#003B63] to-[#005A9C] text-white font-mono text-xs font-bold shadow-xs">
                    {item.step}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#E6F2FA] text-[#005A9C] text-[10.5px] font-bold">
                    {item.tag}
                  </span>
                </div>
                <h3 className="mt-3 text-sm font-bold text-[#003B63] leading-snug">
                  {item.title}
                </h3>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{item.summary}</p>
              </div>
              <ul className="space-y-1.5 pt-2.5 border-t border-slate-200/75 text-[11.5px] text-slate-700 leading-relaxed">
                {item.bullets.map((bullet, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#009E49] shrink-0 mt-0.5" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      {/* SECTION 2: Matriks Risiko 5x5 Interaktif & Kriteria Skala */}
      <section className="liquid-glass overflow-hidden">
        <div className="bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Grid3X3 className="w-4 h-4 text-sky-200 shrink-0" />
            <div>
              <h2 className="text-xs sm:text-sm font-bold tracking-wide uppercase">
                2. Matriks Risiko 5×5 Interaktif &amp; Kriteria Skala
              </h2>
              <p className="text-[11px] text-sky-100/85">
                Klik sel matriks mana saja untuk mensimulasikan skor, definisi skala, dan rekomendasi pengendalian rumah sakit
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className="px-2.5 py-0.5 rounded-full bg-[#009E49] text-white">Low 1–4</span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#F59E0B] text-slate-950">
              Moderate 5–11
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-[#DC2626] text-white">High 12–25</span>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-5">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Clickable 5x5 Matrix */}
            <div className="xl:col-span-7 overflow-x-auto ehs-scroll">
              <table className="w-full border-collapse text-center min-w-[420px]">
                <thead>
                  <tr>
                    <th className="p-2.5 border border-slate-200/85 bg-[#EAF3FA] text-[#003B63] text-[11px] font-bold rounded-tl-xl">
                      Severity \ Likelihood
                    </th>
                    {[1, 2, 3, 4, 5].map((l) => (
                      <th
                        key={l}
                        className={`p-2.5 border border-slate-200/85 text-[11px] font-bold transition-colors ${
                          selectedLikelihood === l
                            ? 'bg-[#005A9C] text-white'
                            : 'bg-[#F2F8FC] text-[#003B63]'
                        }`}
                      >
                        <div className="font-mono">L = {l}</div>
                        <div className="text-[10px] font-medium opacity-80 truncate max-w-[82px] mx-auto">
                          {LIKELIHOOD_CRITERIA[l - 1].label.split(' - ')[1]}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {([5, 4, 3, 2, 1] as RatingScale[]).map((sev) => (
                    <tr key={sev}>
                      <td
                        className={`p-2.5 border border-slate-200/85 text-left text-[11px] font-bold transition-colors ${
                          selectedSeverity === sev
                            ? 'bg-[#005A9C] text-white'
                            : 'bg-[#F8FBFE] text-[#003B63]'
                        }`}
                      >
                        <div className="font-mono">S = {sev}</div>
                        <div className="text-[10px] font-medium opacity-80 truncate max-w-[110px]">
                          {SEVERITY_CRITERIA[sev - 1].label.split(' - ')[1]}
                        </div>
                      </td>
                      {([1, 2, 3, 4, 5] as RatingScale[]).map((lik) => {
                        const score = sev * lik;
                        const level = getRiskLevel(score);
                        const isSelected = selectedSeverity === sev && selectedLikelihood === lik;
                        const cellStyle =
                          level === 'High'
                            ? 'bg-[#DC2626]/90 text-white hover:bg-[#DC2626]'
                            : level === 'Moderate'
                              ? 'bg-[#F59E0B]/90 text-slate-950 hover:bg-[#F59E0B]'
                              : 'bg-[#009E49]/90 text-white hover:bg-[#009E49]';
                        return (
                          <td key={lik} className="p-1 border border-white/85 bg-white/40">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedSeverity(sev);
                                setSelectedLikelihood(lik);
                              }}
                              aria-label={`Simulasi Severity ${sev} kali Likelihood ${lik} sama dengan ${score} ${level}`}
                              className={`w-full py-2.5 px-1 rounded-xl font-mono tabular-nums transition-all duration-200 cursor-pointer flex flex-col items-center justify-center ${cellStyle} ${
                                isSelected
                                  ? 'ring-3 ring-[#003B63] ring-offset-2 scale-[1.03] shadow-lg'
                                  : 'opacity-90 hover:opacity-100 hover:scale-[1.02]'
                              }`}
                            >
                              <span className="text-base font-extrabold leading-none">{score}</span>
                              <span className="text-[9.5px] font-sans font-bold uppercase tracking-wider mt-1 opacity-90">
                                {level}
                              </span>
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Live Simulation Result Card */}
            <div className="xl:col-span-5 liquid-glass-inner p-4 sm:p-5 space-y-4 border border-white/90">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#005A9C]">
                    Simulasi Penilaian Aktif
                  </div>
                  <div className="mt-1 text-base font-bold text-[#003B63] font-mono tabular-nums">
                    Severity {selectedSeverity} × Likelihood {selectedLikelihood} = {simScore}
                  </div>
                </div>
                <RiskScoreCell score={simScore} />
              </div>

              <div className={`rounded-2xl border p-3.5 space-y-1.5 ${simAction.tint}`}>
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{simAction.headline}</span>
                </div>
                <p className="text-xs leading-relaxed opacity-95">{simAction.action}</p>
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="p-3 rounded-xl bg-white/80 border border-slate-200/80">
                  <div className="text-[10.5px] font-bold uppercase tracking-wide text-[#005A9C]">
                    Kriteria Severity · {activeSevCriterion.label}
                  </div>
                  <p className="mt-1 text-slate-700 leading-relaxed">
                    {activeSevCriterion.shortDesc}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-white/80 border border-slate-200/80">
                  <div className="text-[10.5px] font-bold uppercase tracking-wide text-[#007A3D]">
                    Kriteria Likelihood · {activeLikCriterion.label}
                  </div>
                  <p className="mt-1 text-slate-700 leading-relaxed">
                    {activeLikCriterion.shortDesc}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Complete Severity & Likelihood Reference Scale Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-white/80">
            <div className="liquid-glass-inner p-4 space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#003B63]">
                Skala Severity (Tingkat Keparahan Dampak 1–5)
              </h3>
              <div className="space-y-1.5">
                {SEVERITY_CRITERIA.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setSelectedSeverity(item.value)}
                    className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                      selectedSeverity === item.value
                        ? 'bg-[#E6F3FB] border-[#005A9C] shadow-xs'
                        : 'bg-white/75 border-slate-200/75 hover:bg-white'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#003B63]">{item.label}</div>
                    <div className="text-[11.5px] text-slate-600 mt-0.5 leading-snug">
                      {item.shortDesc}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="liquid-glass-inner p-4 space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#003B63]">
                Skala Likelihood (Tingkat Kemungkinan Kejadian 1–5)
              </h3>
              <div className="space-y-1.5">
                {LIKELIHOOD_CRITERIA.map((item) => (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => setSelectedLikelihood(item.value)}
                    className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                      selectedLikelihood === item.value
                        ? 'bg-[#E6F8EE] border-[#009E49] shadow-xs'
                        : 'bg-white/75 border-slate-200/75 hover:bg-white'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#003B63]">{item.label}</div>
                    <div className="text-[11.5px] text-slate-600 mt-0.5 leading-snug">
                      {item.shortDesc}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: Daftar Aturan, Standar & Regulasi Acuan MFK & HSE */}
      <section className="liquid-glass overflow-hidden">
        <div className="bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Scale className="w-4 h-4 text-sky-200 shrink-0" />
            <div>
              <h2 className="text-xs sm:text-sm font-bold tracking-wide uppercase">
                3. Daftar Aturan, Standar &amp; Regulasi Acuan Rumah Sakit
              </h2>
              <p className="text-[11px] text-sky-100/85">
                Referensi regulasi nasional bidang Manajemen Fasilitas, Keselamatan, dan HSE yang dapat ditambah oleh Admin &amp; PSQRM
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className={`no-print inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs ${
              allowAddRegulation
                ? 'bg-[#009E49] hover:bg-[#007A3D] text-white'
                : 'bg-white/15 hover:bg-white/25 text-white border border-white/30'
            }`}
          >
            {allowAddRegulation ? <Plus className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            <span>Tambah Pedoman / Aturan</span>
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Search & Filter Bar */}
          <div className="no-print flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
              <div className="relative flex-1 min-w-[200px] max-w-md">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={regSearch}
                  onChange={(e) => setRegSearch(e.target.value)}
                  placeholder="Cari nomor peraturan, judul, atau ringkasan standar..."
                  className="w-full pl-8 pr-8 py-2 text-xs rounded-xl border border-[#C6DCEB] bg-white/90 focus:bg-white focus:outline-none focus:border-[#005A9C]"
                />
                {regSearch && (
                  <button
                    type="button"
                    onClick={() => setRegSearch('')}
                    aria-label="Hapus pencarian regulasi"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <span>Bidang:</span>
                <select
                  value={regCategory}
                  onChange={(e) => setRegCategory(e.target.value as RiskGroup | 'Umum' | 'ALL')}
                  aria-label="Filter Bidang Regulasi"
                  className="px-2.5 py-2 text-xs font-semibold rounded-xl border border-[#C6DCEB] bg-white/90 text-slate-700 focus:outline-none focus:border-[#005A9C]"
                >
                  <option value="ALL">Semua</option>
                  <option value="Umum">Umum</option>
                  {RISK_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="text-[11px] font-mono text-slate-500 tabular-nums">
              Menampilkan <strong className="text-[#003B63]">{filteredRegulations.length}</strong>{' '}
              dari {regulations.length} regulasi
            </div>
          </div>

          {/* Regulations Grid */}
          {filteredRegulations.length === 0 ? (
            <div className="liquid-glass-inner p-8 text-center text-xs text-slate-500">
              Tidak ditemukan pedoman atau regulasi yang cocok dengan kata kunci pencarian.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredRegulations.map((reg) => (
                <article
                  key={reg.id}
                  className="liquid-glass-inner liquid-glass-card p-4 flex flex-col justify-between gap-3 border border-white/90"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#003B63] text-white text-[10.5px] font-bold">
                          <BookOpen className="w-3 h-3 text-sky-200" />
                          <span>{reg.code}</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-[#E6F8EE] text-[#007A3D] text-[10.5px] font-semibold border border-[#A7F3D0]">
                          {reg.category}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-mono text-[10.5px] font-semibold tabular-nums">
                          {reg.year}
                        </span>
                      </div>

                      {isAdmin && (
                        <div className="no-print flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditModal(reg)}
                            title="Edit regulasi"
                            aria-label={`Edit ${reg.code}`}
                            className="p-1.5 rounded-lg text-[#005A9C] hover:bg-[#005A9C]/10 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteRegulation(reg.id)}
                            title="Hapus regulasi"
                            aria-label={`Hapus ${reg.code}`}
                            className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#DC2626]/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>

                    <h3 className="mt-2.5 text-[13.5px] font-bold text-[#003B63] leading-snug">
                      {reg.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">{reg.summary}</p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Admin Modal: Add / Edit Regulation */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#003B63]/40 backdrop-blur-sm animate-ios-in"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reg-modal-title"
        >
          <div className="liquid-glass-strong w-full max-w-lg overflow-hidden">
            <div className="bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white px-5 py-3.5 flex items-center justify-between">
              <h3 id="reg-modal-title" className="text-sm font-bold">
                {editingId ? 'Edit Pedoman / Aturan' : 'Tambah Pedoman / Aturan Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Tutup modal"
                className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitRegulation} className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="sm:col-span-2 block space-y-1">
                  <span className="font-semibold text-[#003B63]">Nomor Peraturan / Kode</span>
                  <input
                    type="text"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="Contoh: Permenkes RI No. 66 Tahun 2016"
                    className="w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-[#003B63]">Tahun</span>
                  <input
                    type="text"
                    value={formYear}
                    onChange={(e) => setFormYear(e.target.value)}
                    placeholder="2026"
                    className="w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white font-mono focus:outline-none focus:border-[#005A9C]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-[#003B63]">Judul Pedoman / Regulasi</span>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Contoh: Standar Proteksi Kebakaran Rumah Sakit"
                  className="w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-[#003B63]">Bidang / Risk Group</span>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as RiskGroup | 'Umum')}
                  className="w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
                >
                  <option value="Umum">Umum</option>
                  {RISK_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-semibold text-[#003B63]">Ringkasan Penerapan</span>
                <textarea
                  rows={3}
                  value={formSummary}
                  onChange={(e) => setFormSummary(e.target.value)}
                  placeholder="Ringkas poin utama kepatuhan dan kaitannya dengan mitigasi fasilitas rumah sakit..."
                  className="w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
                />
              </label>

              {formError && (
                <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white font-semibold shadow-sm hover:opacity-95 cursor-pointer"
                >
                  {editingId ? 'Simpan Perubahan' : 'Tambahkan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
