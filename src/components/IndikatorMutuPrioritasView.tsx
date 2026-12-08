import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Edit3,
  Plus,
  Search,
  Target,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  DocumentMetadata,
  QualityDimension,
  QualityIndicatorRow,
} from '../types/riskRegister';
import { normalizeTextForDuplicate } from '../lib/riskEngine';
import { SheetDocumentHeader } from './RiskBadgeHeader';

const DIMENSIONS: QualityDimension[] = [
  'Keselamatan',
  'Kepatuhan',
  'Ketepatan Waktu',
  'Efektivitas',
  'Efisiensi',
];

export function createDefaultQualityIndicators(tahun: string): QualityIndicatorRow[] {
  return [
    {
      id: 'imp-01',
      judul: 'Kepatuhan Kalibrasi dan Preventive Maintenance Peralatan Medis Life Support',
      dimensi: 'Keselamatan',
      unitTerkait: 'Biomedis · FMS',
      numeratorLabel: 'Jumlah alat medis life support terkalibrasi aktif & PM tepat waktu',
      denominatorLabel: 'Total inventaris alat medis life support aktif',
      numeratorValue: 48,
      denominatorValue: 48,
      targetPct: 100,
      targetText: '100%',
      periode: `Semester 1 ${tahun}`,
      rtl: 'Pertahankan pengingat kalibrasi H-30 dan audit stiker laik pakai bulanan di ICU, IGD, dan OK.',
    },
    {
      id: 'imp-02',
      judul: 'Ketersediaan dan Kepatuhan Checklist Utilitas Kritis (Genset, Air Bersih, Gas Medis)',
      dimensi: 'Kepatuhan',
      unitTerkait: 'FMS · K3L',
      numeratorLabel: 'Jumlah shift operasional dengan checklist utilitas kritis lengkap & dalam batas aman',
      denominatorLabel: 'Total shift operasional pada periode pemantauan',
      numeratorValue: 536,
      denominatorValue: 540,
      targetPct: 100,
      targetText: '100%',
      periode: `Semester 1 ${tahun}`,
      rtl: 'Lakukan verifikasi digital logbook per shift oleh Supervisor FMS dan uji beban genset rutin.',
    },
    {
      id: 'imp-03',
      judul: 'Kepatuhan Uji Fungsi Sistem Proteksi Kebakaran Aktif (Hydrant, Sprinkler, Detector, APAR)',
      dimensi: 'Keselamatan',
      unitTerkait: 'FMS · K3L',
      numeratorLabel: 'Jumlah titik proteksi kebakaran yang lulus inspeksi & uji fungsi bulanan',
      denominatorLabel: 'Total titik proteksi kebakaran terdaftar di gedung rumah sakit',
      numeratorValue: 184,
      denominatorValue: 186,
      targetPct: 100,
      targetText: '100%',
      periode: `Semester 1 ${tahun}`,
      rtl: 'Segera ganti 2 smoke detector area koridor layanan yang menunjukkan sinyal gangguan dan ulang uji fungsi.',
    },
    {
      id: 'imp-04',
      judul: 'Kepatuhan Segregasi, Pencatatan Logbook, dan Penggunaan APD Limbah B3 di TPS B3',
      dimensi: 'Kepatuhan',
      unitTerkait: 'K3L · GA',
      numeratorLabel: 'Jumlah observasi penanganan & pencatatan limbah B3 sesuai standar MFK',
      denominatorLabel: 'Total observasi harian pengelolaan limbah B3 di TPS B3',
      numeratorValue: 174,
      denominatorValue: 180,
      targetPct: 100,
      targetText: '100%',
      periode: `Semester 1 ${tahun}`,
      rtl: 'Laksanakan penyegaran SOP segregasi B3 dan supervisi kepatuhan APD bagi petugas vendor pihak ke-3.',
    },
    {
      id: 'imp-05',
      judul: 'Waktu Tanggap (Response Time) Perbaikan Kerusakan Fasilitas Kritis ≤ 30 Menit',
      dimensi: 'Ketepatan Waktu',
      unitTerkait: 'FMS · GA',
      numeratorLabel: 'Jumlah laporan kerusakan fasilitas kritis yang ditangani dalam ≤ 30 menit',
      denominatorLabel: 'Total laporan kerusakan fasilitas kritis yang masuk',
      numeratorValue: 92,
      denominatorValue: 96,
      targetPct: 95,
      targetText: '≥ 95%',
      periode: `Semester 1 ${tahun}`,
      rtl: 'Optimalisasi penempatan tools kit lengkap per shift dan sistem eskalasi cepat ke teknisi on-call.',
    },
    {
      id: 'imp-06',
      judul: 'Kepatuhan Kontrol Kelembaban Ruangan (40–60% RH) dan PM Sistem Tata Udara HVAC',
      dimensi: 'Efektivitas',
      unitTerkait: 'FMS · GA',
      numeratorLabel: 'Jumlah ruangan terpantau yang memenuhi standar RH 40–60% & PM HVAC tepat waktu',
      denominatorLabel: 'Total ruangan pelayanan yang dipantau pada periode berjalan',
      numeratorValue: 112,
      denominatorValue: 120,
      targetPct: 95,
      targetText: '≥ 95%',
      periode: `Semester 1 ${tahun}`,
      rtl: 'Reschedule pembersihan coil/filter AHU area lantai perawatan serta pasang dehumidifier pada titik lembab.',
    },
  ];
}

interface IndikatorMutuPrioritasViewProps {
  metadata: DocumentMetadata;
  indicators: QualityIndicatorRow[];
  isAdmin: boolean;
  onSaveIndicator: (row: QualityIndicatorRow) => void;
  onDeleteIndicator: (id: string) => void;
  onRequireAdmin: () => void;
}

export function IndikatorMutuPrioritasView({
  metadata,
  indicators,
  isAdmin,
  onSaveIndicator,
  onDeleteIndicator,
  onRequireAdmin,
}: IndikatorMutuPrioritasViewProps) {
  const [search, setSearch] = useState('');
  const [dimensionFilter, setDimensionFilter] = useState<QualityDimension | 'ALL'>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<QualityIndicatorRow | null>(null);

  // Modal form state
  const [judul, setJudul] = useState('');
  const [dimensi, setDimensi] = useState<QualityDimension>('Keselamatan');
  const [unitTerkait, setUnitTerkait] = useState('FMS · K3L');
  const [numeratorLabel, setNumeratorLabel] = useState('');
  const [denominatorLabel, setDenominatorLabel] = useState('');
  const [numeratorValue, setNumeratorValue] = useState<number>(0);
  const [denominatorValue, setDenominatorValue] = useState<number>(100);
  const [targetPct, setTargetPct] = useState<number>(100);
  const [targetText, setTargetText] = useState('100%');
  const [periode, setPeriode] = useState(`Semester 1 ${metadata.tahun}`);
  const [rtl, setRtl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const openAddModal = () => {
    if (!isAdmin) {
      onRequireAdmin();
      return;
    }
    setEditing(null);
    setJudul('');
    setDimensi('Keselamatan');
    setUnitTerkait('FMS · K3L');
    setNumeratorLabel('');
    setDenominatorLabel('');
    setNumeratorValue(0);
    setDenominatorValue(100);
    setTargetPct(100);
    setTargetText('100%');
    setPeriode(`Semester 1 ${metadata.tahun}`);
    setRtl('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (row: QualityIndicatorRow) => {
    if (!isAdmin) {
      onRequireAdmin();
      return;
    }
    setEditing(row);
    setJudul(row.judul);
    setDimensi(row.dimensi);
    setUnitTerkait(row.unitTerkait);
    setNumeratorLabel(row.numeratorLabel);
    setDenominatorLabel(row.denominatorLabel);
    setNumeratorValue(row.numeratorValue);
    setDenominatorValue(row.denominatorValue);
    setTargetPct(row.targetPct);
    setTargetText(row.targetText);
    setPeriode(row.periode);
    setRtl(row.rtl);
    setFormError(null);
    setModalOpen(true);
  };

  const computed = useMemo(() => {
    return indicators.map((item) => {
      const pct =
        item.denominatorValue > 0
          ? Math.min(100, Math.max(0, (item.numeratorValue / item.denominatorValue) * 100))
          : 0;
      const achieved = pct >= item.targetPct;
      return { ...item, pct, achieved };
    });
  }, [indicators]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return computed.filter((item) => {
      if (dimensionFilter !== 'ALL' && item.dimensi !== dimensionFilter) return false;
      if (!q) return true;
      return (
        item.judul.toLowerCase().includes(q) ||
        item.unitTerkait.toLowerCase().includes(q) ||
        item.numeratorLabel.toLowerCase().includes(q) ||
        item.rtl.toLowerCase().includes(q)
      );
    });
  }, [computed, search, dimensionFilter]);

  const stats = useMemo(() => {
    const total = computed.length;
    const tercapai = computed.filter((i) => i.achieved).length;
    const perhatian = total - tercapai;
    const avgPct =
      total > 0 ? computed.reduce((sum, item) => sum + item.pct, 0) / total : 0;
    return { total, tercapai, perhatian, avgPct };
  }, [computed]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = judul.trim();
    if (!cleanTitle) {
      setFormError('Judul Indikator Mutu Prioritas wajib diisi.');
      return;
    }

    const normNew = normalizeTextForDuplicate(cleanTitle);
    const dup = indicators.find(
      (item) =>
        item.id !== editing?.id && normalizeTextForDuplicate(item.judul) === normNew
    );
    if (dup) {
      setFormError('Indikator mutu dengan judul yang sama sudah ada. Tidak diperbolehkan duplikat.');
      return;
    }

    onSaveIndicator({
      id: editing?.id || `imp-${Date.now()}`,
      judul: cleanTitle,
      dimensi,
      unitTerkait: unitTerkait.trim() || 'FMS · K3L',
      numeratorLabel: numeratorLabel.trim() || 'Jumlah kegiatan sesuai standar',
      denominatorLabel: denominatorLabel.trim() || 'Total kegiatan dipantau',
      numeratorValue: Math.max(0, Number(numeratorValue) || 0),
      denominatorValue: Math.max(1, Number(denominatorValue) || 1),
      targetPct: Math.min(100, Math.max(0, Number(targetPct) || 100)),
      targetText: targetText.trim() || `${targetPct}%`,
      periode: periode.trim() || `Semester 1 ${metadata.tahun}`,
      rtl: rtl.trim(),
    });
    setModalOpen(false);
  };

  return (
    <div className="space-y-5 animate-ios-in">
      <SheetDocumentHeader
        title={`INDIKATOR MUTU PRIORITAS FMSGA TAHUN ${metadata.tahun}`}
        metadata={metadata}
        rightExtra={
          <button
            type="button"
            onClick={openAddModal}
            className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] hover:opacity-95 text-white text-xs font-semibold shadow-sm transition-opacity cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Indikator</span>
          </button>
        }
      />

      {/* Executive KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="liquid-glass liquid-glass-card glow-blue p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#005A9C]">
              Total Indikator
            </span>
            <Award className="w-4 h-4 text-[#005A9C] opacity-80" />
          </div>
          <div className="text-3xl font-extrabold text-[#003B63] font-mono tabular-nums">
            {stats.total}
          </div>
          <div className="text-[11px] text-slate-500">Program Mutu Prioritas FMSGA</div>
        </div>

        <div className="liquid-glass liquid-glass-card glow-green p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#15803D]">
              Tercapai Target
            </span>
            <CheckCircle2 className="w-4 h-4 text-[#009E49] opacity-85" />
          </div>
          <div className="text-3xl font-extrabold text-[#009E49] font-mono tabular-nums">
            {stats.tercapai}
          </div>
          <div className="text-[11px] text-slate-500">Memenuhi standar mutu ditetapkan</div>
        </div>

        <div className="liquid-glass liquid-glass-card glow-amber p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#B45309]">
              Perlu Perhatian
            </span>
            <AlertTriangle className="w-4 h-4 text-[#D97706] opacity-85" />
          </div>
          <div className="text-3xl font-extrabold text-[#D97706] font-mono tabular-nums">
            {stats.perhatian}
          </div>
          <div className="text-[11px] text-slate-500">Di bawah target · butuh RTL aktif</div>
        </div>

        <div className="liquid-glass liquid-glass-card glow-blue p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#005A9C]">
              Rata-rata Capaian
            </span>
            <TrendingUp className="w-4 h-4 text-[#005A9C] opacity-80" />
          </div>
          <div className="text-3xl font-extrabold text-[#003B63] font-mono tabular-nums">
            {stats.avgPct.toFixed(1)}%
          </div>
          <div className="text-[11px] text-slate-500">Agregat realisasi tahun {metadata.tahun}</div>
        </div>
      </section>

      {/* Filter Toolbar */}
      <div className="no-print liquid-glass p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul indikator, unit terkait, atau RTL..."
            className="w-full pl-8 pr-3 py-2 rounded-xl bg-white/90 border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#005A9C]/25"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setDimensionFilter('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              dimensionFilter === 'ALL'
                ? 'bg-[#003B63] text-white shadow-xs'
                : 'bg-white/80 text-slate-700 hover:bg-white border border-slate-200'
            }`}
          >
            Semua ({indicators.length})
          </button>
          {DIMENSIONS.map((dim) => (
            <button
              key={dim}
              type="button"
              onClick={() => setDimensionFilter(dim)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                dimensionFilter === dim
                  ? 'bg-[#005A9C] text-white shadow-xs'
                  : 'bg-white/80 text-slate-700 hover:bg-white border border-slate-200'
              }`}
            >
              {dim}
            </button>
          ))}
        </div>
      </div>

      {/* Main Quality Indicator Table */}
      <div className="liquid-glass overflow-hidden">
        <div className="overflow-x-auto ehs-scroll">
          <table className="w-full border-collapse text-xs min-w-[980px]">
            <thead>
              <tr className="bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white">
                <th className="px-3 py-3 text-center font-bold w-12">No</th>
                <th className="px-3 py-3 text-left font-bold min-w-[230px]">
                  Judul Indikator Mutu Prioritas
                </th>
                <th className="px-3 py-3 text-left font-bold w-32">Dimensi &amp; Unit</th>
                <th className="px-3 py-3 text-left font-bold min-w-[230px]">
                  Numerator / Denominator
                </th>
                <th className="px-3 py-3 text-center font-bold w-24">Target</th>
                <th className="px-3 py-3 text-center font-bold w-36">Capaian Aktual</th>
                <th className="px-3 py-3 text-left font-bold min-w-[210px]">
                  Rencana Tindak Lanjut (RTL)
                </th>
                <th className="no-print px-3 py-3 text-center font-bold w-20">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 bg-white/75">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    Tidak ada indikator mutu prioritas yang cocok dengan filter saat ini.
                  </td>
                </tr>
              ) : (
                filtered.map((item, idx) => (
                  <tr
                    key={item.id}
                    className="align-top hover:bg-sky-50/50 transition-colors"
                  >
                    <td className="px-3 py-3 text-center font-mono font-bold text-[#003B63] tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-bold text-[#003B63] leading-snug">{item.judul}</div>
                      <div className="mt-1 text-[10.5px] font-medium text-slate-500">
                        Periode: {item.periode}
                      </div>
                    </td>
                    <td className="px-3 py-3 space-y-1.5">
                      <span className="inline-block px-2 py-0.5 rounded-md bg-sky-50 text-[#005A9C] border border-sky-200/80 text-[10.5px] font-bold">
                        {item.dimensi}
                      </span>
                      <div className="text-[11px] font-semibold text-slate-600">
                        {item.unitTerkait}
                      </div>
                    </td>
                    <td className="px-3 py-3 space-y-1.5 text-[11px]">
                      <div>
                        <span className="font-bold text-[#003B63]">Num ({item.numeratorValue}): </span>
                        <span className="text-slate-600">{item.numeratorLabel}</span>
                      </div>
                      <div>
                        <span className="font-bold text-slate-700">
                          Den ({item.denominatorValue}):{' '}
                        </span>
                        <span className="text-slate-600">{item.denominatorLabel}</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-[#003B63] font-mono text-[11px] font-bold">
                        <Target className="w-3 h-3 text-[#005A9C]" />
                        {item.targetText}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-center">
                      <div className="font-mono text-sm font-extrabold tabular-nums text-[#003B63]">
                        {item.pct.toFixed(1)}%
                      </div>
                      <div className="mt-1 h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            item.achieved ? 'bg-[#009E49]' : 'bg-[#F59E0B]'
                          }`}
                          style={{ width: `${Math.min(100, item.pct)}%` }}
                        />
                      </div>
                      <div
                        className={`mt-1 text-[10px] font-bold ${
                          item.achieved ? 'text-[#009E49]' : 'text-[#B45309]'
                        }`}
                      >
                        {item.achieved ? 'Tercapai' : 'Di Bawah Target'}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-[11.5px] text-slate-700 leading-relaxed">
                      {item.rtl || '—'}
                    </td>
                    <td className="no-print px-2 py-3">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          title="Edit Indikator"
                          className="p-1.5 rounded-lg bg-sky-50 hover:bg-[#005A9C] text-[#005A9C] hover:text-white transition-colors cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!isAdmin) {
                              onRequireAdmin();
                              return;
                            }
                            onDeleteIndicator(item.id);
                          }}
                          title="Hapus Indikator"
                          className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Indicator Modal */}
      {modalOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#002847]/40 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="liquid-glass-strong w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden animate-ios-in">
            <div className="px-5 py-3.5 border-b border-white/80 bg-white/70 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#003B63]">
                {editing ? 'Edit Indikator Mutu Prioritas' : 'Tambah Indikator Mutu Prioritas'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="p-5 space-y-3.5 overflow-y-auto ehs-scroll text-xs"
            >
              {formError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {formError}
                </div>
              )}

              <div>
                <label className="block font-bold text-[#003B63] mb-1">
                  Judul Indikator Mutu Prioritas *
                </label>
                <input
                  type="text"
                  required
                  value={judul}
                  onChange={(e) => {
                    setJudul(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="Misal: Kepatuhan kalibrasi peralatan medis life support"
                  className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#005A9C]/25"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">Dimensi Mutu</label>
                  <select
                    value={dimensi}
                    onChange={(e) => setDimensi(e.target.value as QualityDimension)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  >
                    {DIMENSIONS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">Unit Terkait</label>
                  <input
                    type="text"
                    value={unitTerkait}
                    onChange={(e) => setUnitTerkait(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">Periode</label>
                  <input
                    type="text"
                    value={periode}
                    onChange={(e) => setPeriode(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">
                    Definisi Numerator
                  </label>
                  <textarea
                    rows={2}
                    value={numeratorLabel}
                    onChange={(e) => setNumeratorLabel(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">
                    Definisi Denominator
                  </label>
                  <textarea
                    rows={2}
                    value={denominatorLabel}
                    onChange={(e) => setDenominatorLabel(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">Nilai Numerator</label>
                  <input
                    type="number"
                    min={0}
                    value={numeratorValue}
                    onChange={(e) => setNumeratorValue(Number(e.target.value))}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">Nilai Denominator</label>
                  <input
                    type="number"
                    min={1}
                    value={denominatorValue}
                    onChange={(e) => setDenominatorValue(Number(e.target.value))}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">Target (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={targetPct}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setTargetPct(v);
                      setTargetText(`${v}%`);
                    }}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">Label Target</label>
                  <input
                    type="text"
                    value={targetText}
                    onChange={(e) => setTargetText(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#003B63] mb-1">
                  Rencana Tindak Lanjut (RTL)
                </label>
                <textarea
                  rows={2}
                  value={rtl}
                  onChange={(e) => setRtl(e.target.value)}
                  className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white font-bold shadow-sm cursor-pointer"
                >
                  Simpan Indikator
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
