import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Link2,
  ListPlus,
  Plus,
  Search,
  Star,
  Target,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import {
  ComputedHospitalRisk,
  DocumentMetadata,
  QualityDimension,
  QualityIndicatorRow,
  RiskGroup,
} from '../types/riskRegister';
import { RISK_GROUPS, normalizeTextForDuplicate } from '../lib/riskEngine';
import { RiskScoreCell, SheetDocumentHeader } from './RiskBadgeHeader';

const DIMENSIONS: QualityDimension[] = [
  'Keselamatan',
  'Kepatuhan',
  'Ketepatan Waktu',
  'Efektivitas',
  'Efisiensi',
];

const LEGACY_SEED_SIGNATURES = new Map<string, string>([
  ['imp-01', 'Kepatuhan Kalibrasi dan Preventive Maintenance Peralatan Medis Life Support'],
  [
    'imp-02',
    'Ketersediaan dan Kepatuhan Checklist Utilitas Kritis (Genset, Air Bersih, Gas Medis)',
  ],
  [
    'imp-03',
    'Kepatuhan Uji Fungsi Sistem Proteksi Kebakaran Aktif (Hydrant, Sprinkler, Detector, APAR)',
  ],
  [
    'imp-04',
    'Kepatuhan Segregasi, Pencatatan Logbook, dan Penggunaan APD Limbah B3 di TPS B3',
  ],
  ['imp-05', 'Waktu Tanggap (Response Time) Perbaikan Kerusakan Fasilitas Kritis ≤ 30 Menit'],
  [
    'imp-06',
    'Kepatuhan Kontrol Kelembaban Ruangan (40–60% RH) dan PM Sistem Tata Udara HVAC',
  ],
]);

/**
 * Identifies untouched legacy hardcoded seed rows (imp-01..imp-06) so they don't appear
 * as unlinked fake indicators, while preserving any custom/edited indicators saved by users.
 */
export function isUntouchedLegacySeedIndicator(row: QualityIndicatorRow): boolean {
  const seedTitle = LEGACY_SEED_SIGNATURES.get(row.id);
  if (!seedTitle) return false;
  return row.judul.trim() === seedTitle && !row.linkedRiskUid && row.source !== 'manual';
}

export function createDefaultQualityIndicators(_tahun: string): QualityIndicatorRow[] {
  return [];
}

function mapRiskToDimension(risk: ComputedHospitalRisk): QualityDimension {
  const group: RiskGroup = risk.riskGroup;
  if (
    group === 'Keselamatan' ||
    group === 'Keselamatan Kebakaran' ||
    group === 'Keamanan' ||
    group === 'Pengelolaan Kedaruratan dan Bencana' ||
    group === 'Konstruksi dan Renovasi'
  ) {
    return 'Keselamatan';
  }
  if (group === 'Bahan dan Limbah Berbahaya' || risk.riskCategory === 'Legal/Regulatory') {
    return 'Kepatuhan';
  }
  if (group === 'Utilitas' || group === 'Peralatan Medis') {
    return 'Efektivitas';
  }
  if (risk.riskCategory === 'Financial') return 'Efisiensi';
  return 'Keselamatan';
}

function formatOwnerUnits(rawOwner: string): string {
  const parts = rawOwner
    .split(/[\n,;]+/)
    .map((line) => line.replace(/^\s*\d+\.\s*/, '').trim())
    .filter(Boolean);
  return parts.length > 0 ? parts.join(' · ') : 'FMS · HSE';
}

function parseMeasurementDetails(measurement: string, fallbackRisk: string): {
  judul: string;
  numeratorLabel: string;
  denominatorLabel: string;
  targetPct: number;
  targetText: string;
} {
  const lines = measurement
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let judul = '';
  let numeratorLabel = '';
  let denominatorLabel = '';
  let targetText = '100%';
  let targetPct = 100;

  for (const line of lines) {
    const cleaned = line.replace(/^\s*[-•*]\s*/, '').trim();
    const numMatch = cleaned.match(/^numerator\s*[:=-]\s*(.+)$/i);
    if (numMatch) {
      numeratorLabel = numMatch[1].trim();
      continue;
    }
    const denMatch = cleaned.match(/^denominator\s*[:=-]\s*(.+)$/i);
    if (denMatch) {
      denominatorLabel = denMatch[1].trim();
      continue;
    }
    const tgtMatch = cleaned.match(/^target\s*[:=-]\s*(.+)$/i);
    if (tgtMatch) {
      const rawTgt = tgtMatch[1].trim();
      targetText = rawTgt;
      const pctNum = Number.parseFloat(rawTgt.replace(/[^\d.]/g, ''));
      if (Number.isFinite(pctNum) && pctNum >= 0 && pctNum <= 100) {
        targetPct = pctNum;
      }
      continue;
    }
    if (!judul) {
      const indStripped = cleaned
        .replace(/^\d+\.\s*/, '')
        .replace(/^indikator\s*[:=-]\s*/i, '')
        .trim();
      if (indStripped) judul = indStripped;
    }
  }

  const shortRisk =
    fallbackRisk.length > 90 ? `${fallbackRisk.slice(0, 87).trim()}...` : fallbackRisk.trim();

  return {
    judul: judul || fallbackRisk.trim(),
    numeratorLabel:
      numeratorLabel ||
      `Jumlah pelaksanaan mitigasi dan pemantauan "${shortRisk}" yang memenuhi standar`,
    denominatorLabel:
      denominatorLabel || `Total jadwal pemantauan "${shortRisk}" pada periode berjalan`,
    targetPct,
    targetText,
  };
}

function parseImplementationPct(impl: string): number {
  const clean = impl.trim();
  if (!clean) return 0;
  // Support single value "100%" or combined "Sem.1: 90% | Sem.2: 100%" (takes latest percentage)
  const matches = clean.match(/(\d+(?:\.\d+)?)\s*%/g);
  if (matches && matches.length > 0) {
    const last = matches[matches.length - 1];
    const parsed = Number.parseFloat(last.replace('%', ''));
    if (Number.isFinite(parsed)) return Math.min(100, Math.max(0, Math.round(parsed)));
  }
  const fallbackNum = Number.parseFloat(clean.replace(/[^\d.]/g, ''));
  if (Number.isFinite(fallbackNum)) return Math.min(100, Math.max(0, Math.round(fallbackNum)));
  return 0;
}

/**
 * Generates a QualityIndicatorRow automatically linked to a Priority Risk.
 */
export function buildQualityIndicatorFromRisk(
  risk: ComputedHospitalRisk,
  tahun: string
): QualityIndicatorRow {
  const parsed = parseMeasurementDetails(risk.measurement || '', risk.risk);
  const implPct = parseImplementationPct(risk.implementationSem1 || '');

  return {
    id: `risk-imp-${risk.uid}`,
    linkedRiskUid: risk.uid,
    source: 'priority-risk',
    judul: parsed.judul,
    dimensi: mapRiskToDimension(risk),
    unitTerkait: formatOwnerUnits(risk.riskOwner),
    numeratorLabel: parsed.numeratorLabel,
    denominatorLabel: parsed.denominatorLabel,
    numeratorValue: implPct,
    denominatorValue: 100,
    targetPct: parsed.targetPct,
    targetText: parsed.targetText,
    periode: `Semester 1 ${tahun}`,
    rtl: risk.mitigationPlan.trim(),
  };
}

interface IndikatorMutuPrioritasViewProps {
  metadata: DocumentMetadata;
  risks: ComputedHospitalRisk[];
  indicators: QualityIndicatorRow[];
  isAdmin: boolean;
  canEditIndicator?: boolean;
  highlightedIndicatorId?: string | null;
  onSaveIndicator: (row: QualityIndicatorRow) => void;
  onDeleteIndicator: (id: string) => void;
  onLinkRiskAsPriority: (uid: string) => void;
  onUnlinkPriorityRisk: (uid: string) => void;
  onOpenLinkedRisk: (uid: string) => void;
  onRequireAdmin: () => void;
}

interface MergedQualityIndicator extends QualityIndicatorRow {
  pct: number;
  achieved: boolean;
  linkedRisk?: ComputedHospitalRisk;
}

export function IndikatorMutuPrioritasView({
  metadata,
  risks,
  indicators,
  isAdmin,
  canEditIndicator,
  highlightedIndicatorId = null,
  onSaveIndicator,
  onDeleteIndicator,
  onLinkRiskAsPriority,
  onUnlinkPriorityRisk,
  onOpenLinkedRisk,
  onRequireAdmin,
}: IndikatorMutuPrioritasViewProps) {
  const allowEditIndicator = canEditIndicator ?? isAdmin;
  const [search, setSearch] = useState('');
  const [dimensionFilter, setDimensionFilter] = useState<QualityDimension | 'ALL'>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<QualityIndicatorRow | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerGroup, setPickerGroup] = useState<RiskGroup | 'ALL'>('ALL');

  // Modal form state
  const [judul, setJudul] = useState('');
  const [dimensi, setDimensi] = useState<QualityDimension>('Keselamatan');
  const [unitTerkait, setUnitTerkait] = useState('FMS · HSE');
  const [numeratorLabel, setNumeratorLabel] = useState('');
  const [denominatorLabel, setDenominatorLabel] = useState('');
  const [numeratorValue, setNumeratorValue] = useState<number>(0);
  const [denominatorValue, setDenominatorValue] = useState<number>(100);
  const [targetPct, setTargetPct] = useState<number>(100);
  const [targetText, setTargetText] = useState('100%');
  const [periode, setPeriode] = useState(`Semester 1 ${metadata.tahun}`);
  const [rtl, setRtl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!highlightedIndicatorId) return;
    const el = document.getElementById(`imp-row-${highlightedIndicatorId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedIndicatorId]);

  const priorityRisks = useMemo(() => risks.filter((r) => r.isPriority), [risks]);
  const nonPriorityRisks = useMemo(() => risks.filter((r) => !r.isPriority), [risks]);

  // Merge:
  // 1. All Priority Risks (auto-linked, overlaid with any saved user edits in `indicators`)
  // 2. Manual indicators explicitly added by user (excluding untouched old hardcoded seed rows)
  const effectiveIndicators = useMemo<MergedQualityIndicator[]>(() => {
    const savedByRiskUid = new Map<string, QualityIndicatorRow>();
    const manualRows: QualityIndicatorRow[] = [];

    for (const item of indicators) {
      if (isUntouchedLegacySeedIndicator(item)) continue;
      if (item.linkedRiskUid) {
        savedByRiskUid.set(item.linkedRiskUid, item);
      } else {
        manualRows.push({ ...item, source: 'manual' });
      }
    }

    const linkedRows: Array<{ row: QualityIndicatorRow; linkedRisk?: ComputedHospitalRisk }> =
      priorityRisks.map((risk) => {
        const saved = savedByRiskUid.get(risk.uid);
        if (saved) {
          return {
            row: {
              ...saved,
              id: saved.id || `risk-imp-${risk.uid}`,
              linkedRiskUid: risk.uid,
              source: 'priority-risk',
            },
            linkedRisk: risk,
          };
        }
        return {
          row: buildQualityIndicatorFromRisk(risk, metadata.tahun),
          linkedRisk: risk,
        };
      });

    const combined = [
      ...linkedRows,
      ...manualRows.map((row) => ({ row, linkedRisk: undefined })),
    ];

    return combined.map(({ row, linkedRisk }) => {
      const pct =
        row.denominatorValue > 0
          ? Math.min(100, Math.max(0, (row.numeratorValue / row.denominatorValue) * 100))
          : 0;
      const achieved = pct >= row.targetPct;
      return { ...row, pct, achieved, linkedRisk };
    });
  }, [priorityRisks, indicators, metadata.tahun]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return effectiveIndicators.filter((item) => {
      if (dimensionFilter !== 'ALL' && item.dimensi !== dimensionFilter) return false;
      if (!q) return true;
      return (
        item.judul.toLowerCase().includes(q) ||
        item.unitTerkait.toLowerCase().includes(q) ||
        item.numeratorLabel.toLowerCase().includes(q) ||
        item.rtl.toLowerCase().includes(q) ||
        (item.linkedRisk?.risk.toLowerCase().includes(q) ?? false) ||
        (item.linkedRisk?.riskGroup.toLowerCase().includes(q) ?? false)
      );
    });
  }, [effectiveIndicators, search, dimensionFilter]);

  const filteredPickerRisks = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return nonPriorityRisks.filter((r) => {
      if (pickerGroup !== 'ALL' && r.riskGroup !== pickerGroup) return false;
      if (!q) return true;
      return (
        r.risk.toLowerCase().includes(q) ||
        r.penyebab.toLowerCase().includes(q) ||
        r.riskGroup.toLowerCase().includes(q) ||
        r.riskCategory.toLowerCase().includes(q) ||
        r.riskOwner.toLowerCase().includes(q)
      );
    });
  }, [nonPriorityRisks, pickerSearch, pickerGroup]);

  const stats = useMemo(() => {
    const total = effectiveIndicators.length;
    const tercapai = effectiveIndicators.filter((i) => i.achieved).length;
    const perhatian = total - tercapai;
    const avgPct =
      total > 0 ? effectiveIndicators.reduce((sum, item) => sum + item.pct, 0) / total : 0;
    return { total, tercapai, perhatian, avgPct };
  }, [effectiveIndicators]);

  const openAddManualModal = () => {
    if (!isAdmin) {
      onRequireAdmin();
      return;
    }
    setEditing(null);
    setJudul('');
    setDimensi('Keselamatan');
    setUnitTerkait('FMS · HSE');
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

  const openPickerModal = () => {
    if (!isAdmin) {
      onRequireAdmin();
      return;
    }
    setPickerSearch('');
    setPickerGroup('ALL');
    setPickerOpen(true);
  };

  const openEditModal = (row: QualityIndicatorRow) => {
    if (!allowEditIndicator) {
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = judul.trim();
    if (!cleanTitle) {
      setFormError('Judul Indikator Mutu Prioritas wajib diisi.');
      return;
    }

    const normNew = normalizeTextForDuplicate(cleanTitle);
    const dup = effectiveIndicators.find(
      (item) => item.id !== editing?.id && normalizeTextForDuplicate(item.judul) === normNew
    );
    if (dup) {
      setFormError('Indikator mutu dengan judul yang sama sudah ada. Tidak diperbolehkan duplikat.');
      return;
    }

    onSaveIndicator({
      id: editing?.id || `imp-manual-${Date.now()}`,
      linkedRiskUid: editing?.linkedRiskUid,
      source: editing?.linkedRiskUid ? 'priority-risk' : 'manual',
      judul: cleanTitle,
      dimensi,
      unitTerkait: unitTerkait.trim() || 'FMS · HSE',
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
          <div className="no-print flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openPickerModal}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/90 hover:bg-white border border-[#B8D9EE] text-[#003B63] text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              <ListPlus className="w-3.5 h-3.5 text-[#005A9C]" />
              <span>Tambah dari All Risk</span>
            </button>
            <button
              type="button"
              onClick={openAddManualModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] hover:opacity-95 text-white text-xs font-semibold shadow-sm transition-opacity cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Manual</span>
            </button>
          </div>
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
          <div className="text-[11px] text-slate-500">
            {priorityRisks.length} dari Risk Priority ·{' '}
            {Math.max(0, stats.total - priorityRisks.length)} manual
          </div>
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
            placeholder="Cari judul indikator, risiko prioritas, unit terkait, atau RTL..."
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
            Semua ({effectiveIndicators.length})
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

      {/* Main Quality Indicator Table (Exact Preserved Format) */}
      <div className="liquid-glass overflow-hidden">
        <div className="overflow-x-auto ehs-scroll">
          <table className="w-full border-collapse text-xs min-w-[980px]">
            <thead>
              <tr className="bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white">
                <th className="px-3 py-3 text-center font-bold w-12">No</th>
                <th className="px-3 py-3 text-left font-bold min-w-[240px]">
                  Judul Indikator Mutu Prioritas
                </th>
                <th className="px-3 py-3 text-left font-bold w-36">Dimensi &amp; Unit</th>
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
                    {effectiveIndicators.length === 0
                      ? 'Belum ada risiko yang ditandai sebagai Priority atau indikator manual. Tandai risiko sebagai Priority di Risk Assessment All, atau klik "Tambah dari All Risk" / "Tambah Manual".'
                      : 'Tidak ada indikator mutu prioritas yang cocok dengan filter saat ini.'}
                  </td>
                </tr>
              ) : (
                filtered.map((item, idx) => {
                  const isHighlighted =
                    highlightedIndicatorId !== null &&
                    (highlightedIndicatorId === item.id ||
                      highlightedIndicatorId === item.linkedRiskUid);
                  return (
                    <tr
                      key={item.id}
                      id={`imp-row-${item.linkedRiskUid || item.id}`}
                      className={`align-top transition-colors ${
                        isHighlighted
                          ? 'bg-sky-100/95 ring-2 ring-inset ring-[#005A9C]'
                          : 'hover:bg-sky-50/50'
                      }`}
                    >
                      <td className="px-3 py-3 text-center font-mono font-bold text-[#003B63] tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-bold text-[#003B63] leading-snug">{item.judul}</div>
                        <div className="mt-1 text-[10.5px] font-medium text-slate-500">
                          Periode: {item.periode}
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {item.linkedRisk ? (
                            <button
                              type="button"
                              onClick={() => onOpenLinkedRisk(item.linkedRisk!.uid)}
                              title={`Buka risiko terhubung di Risk Priority: ${item.linkedRisk.risk}`}
                              className="no-print inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/90 text-[10px] font-bold transition-colors cursor-pointer"
                            >
                              <Star className="w-2.5 h-2.5 text-amber-500 fill-amber-500 shrink-0" />
                              <span className="truncate max-w-[180px]">
                                Priority · {item.linkedRisk.riskGroup}
                              </span>
                              <ExternalLink className="w-2.5 h-2.5 opacity-75 shrink-0" />
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-semibold">
                              Input Manual
                            </span>
                          )}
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
                          <span className="font-bold text-[#003B63]">
                            Num ({item.numeratorValue}):{' '}
                          </span>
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
                      <td className="px-3 py-3 text-[11.5px] text-slate-700 leading-relaxed whitespace-pre-line">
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
                              if (item.linkedRiskUid) {
                                onUnlinkPriorityRisk(item.linkedRiskUid);
                              } else {
                                onDeleteIndicator(item.id);
                              }
                            }}
                            title={
                              item.linkedRiskUid
                                ? 'Keluarkan dari Priority & Indikator Mutu Prioritas'
                                : 'Hapus Indikator Manual'
                            }
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-600 text-rose-600 hover:text-white transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Picker Modal: Tambah Indikator dari Menu Risk Assessment All */}
      {pickerOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="no-print fixed inset-0 z-[100] bg-[#002847]/50 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setPickerOpen(false);
            }}
          >
            <div className="liquid-glass-strong w-[96vw] max-w-[1600px] h-[92vh] flex flex-col overflow-hidden animate-ios-in shadow-2xl">
              <div className="px-7 py-5 border-b border-white/80 bg-white/85 flex items-center justify-between gap-4 shrink-0">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-sky-100/90 border border-sky-200 flex items-center justify-center shrink-0">
                    <Link2 className="w-5 h-5 text-[#005A9C]" />
                  </div>
                  <div>
                    <h3 className="text-lg sm:text-xl font-bold text-[#003B63] leading-tight">
                      Tambah Indikator Mutu dari Risk Assessment All
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                      Risiko yang dipilih otomatis ditandai sebagai Risk Priority dan terhubung ke
                      Indikator Mutu Prioritas
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  aria-label="Tutup pop-up"
                  className="p-2.5 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-white cursor-pointer transition-colors"
                >
                  <X className="w-6 h-6" />
                </button>
              </div>

              <div className="px-7 py-4 border-b border-white/70 bg-white/65 flex flex-wrap items-center gap-4 shrink-0">
                <div className="relative flex-1 min-w-[260px]">
                  <Search className="w-5 h-5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={pickerSearch}
                    onChange={(e) => setPickerSearch(e.target.value)}
                    placeholder="Cari risiko di Risk Assessment All berdasarkan nama risiko, penyebab, grup, kategori, atau owner..."
                    className="w-full pl-12 pr-4 py-3 rounded-xl bg-white border border-[#C6DCEB] text-sm sm:text-base text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#005A9C]/25 focus:border-[#005A9C]"
                  />
                </div>
                <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-slate-700 shrink-0">
                  <span>Group:</span>
                  <select
                    value={pickerGroup}
                    onChange={(e) => setPickerGroup(e.target.value as RiskGroup | 'ALL')}
                    aria-label="Filter Group Risiko"
                    className="px-4 py-3 rounded-xl bg-white border border-[#C6DCEB] text-sm font-semibold text-[#003B63] focus:outline-none focus:ring-2 focus:ring-[#005A9C]/25 focus:border-[#005A9C] cursor-pointer"
                  >
                    <option value="ALL">Semua</option>
                    {RISK_GROUPS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="px-7 py-5 overflow-y-auto ehs-scroll space-y-3.5 flex-1 min-h-0">
                {filteredPickerRisks.length === 0 ? (
                  <div className="py-16 text-center text-base text-slate-500">
                    {nonPriorityRisks.length === 0
                      ? 'Seluruh risiko di Risk Assessment All sudah ditandai sebagai Priority dan terhubung.'
                      : 'Tidak ada risiko yang cocok dengan pencarian Anda.'}
                  </div>
                ) : (
                  filteredPickerRisks.map((risk) => (
                    <div
                      key={risk.uid}
                      className="p-5 rounded-2xl bg-white/95 border border-[#C6DCEB]/85 hover:border-[#005A9C]/65 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors shadow-xs"
                    >
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="text-base font-bold text-[#003B63] leading-snug">
                          {risk.risk}
                        </div>
                        {risk.penyebab && (
                          <div className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
                            <span className="font-semibold text-slate-700">Penyebab:</span>{' '}
                            {risk.penyebab}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2.5 text-xs pt-0.5">
                          <span className="px-3 py-1 rounded-lg bg-sky-50 text-[#005A9C] border border-sky-200/70 font-semibold">
                            {risk.riskGroup}
                          </span>
                          <span className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
                            {risk.riskCategory}
                          </span>
                          <span className="text-slate-600 font-medium">
                            {formatOwnerUnits(risk.riskOwner)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between lg:justify-end gap-4 shrink-0">
                        <RiskScoreCell score={risk.inherentRisk} />
                        <button
                          type="button"
                          onClick={() => onLinkRiskAsPriority(risk.uid)}
                          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] hover:opacity-95 text-white text-sm font-bold shadow-sm cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Tandai &amp; Hubungkan</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="px-7 py-4 border-t border-white/80 bg-white/80 flex items-center justify-between text-sm text-slate-600 shrink-0">
                <span>
                  Menampilkan{' '}
                  <strong className="text-[#003B63]">{filteredPickerRisks.length}</strong> dari{' '}
                  <strong className="text-[#003B63]">{nonPriorityRisks.length}</strong> risiko
                  non-prioritas
                </span>
                <button
                  type="button"
                  onClick={() => setPickerOpen(false)}
                  className="px-6 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold cursor-pointer transition-colors"
                >
                  Selesai
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Add / Edit Indicator Modal */}
      {modalOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="no-print fixed inset-0 z-[100] bg-[#002847]/50 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setModalOpen(false);
            }}
          >
            <div className="liquid-glass-strong w-[94vw] max-w-5xl max-h-[92vh] flex flex-col overflow-hidden animate-ios-in shadow-2xl">
              <div className="px-6 py-4 border-b border-white/80 bg-white/85 flex items-center justify-between shrink-0">
                <h3 className="text-lg font-bold text-[#003B63]">
                  {editing
                    ? editing.linkedRiskUid
                      ? 'Edit Indikator Mutu (Terhubung Risk Priority)'
                      : 'Edit Indikator Mutu Manual'
                    : 'Tambah Indikator Mutu Prioritas (Manual)'}
                </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-xl text-slate-500 hover:bg-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="p-6 space-y-4 overflow-y-auto ehs-scroll text-xs"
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
          </div>,
          document.body
        )}
    </div>
  );
}
