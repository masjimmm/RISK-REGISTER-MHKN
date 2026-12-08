import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  ClipboardList,
  Edit3,
  HardHat,
  Plus,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import {
  DocumentMetadata,
  PcraConstructionType,
  PcraPatientRiskGroup,
  PcraPrecautionClass,
  PcraProjectRow,
  PcraStatus,
} from '../types/riskRegister';
import { normalizeTextForDuplicate } from '../lib/riskEngine';
import { SheetDocumentHeader } from './RiskBadgeHeader';

const CONSTRUCTION_TYPES: Array<{ value: PcraConstructionType; desc: string }> = [
  { value: 'Tipe A', desc: 'Inspeksi & aktivitas non-invasif tanpa debu' },
  { value: 'Tipe B', desc: 'Skala kecil & durasi singkat, debu minimal' },
  { value: 'Tipe C', desc: 'Bongkaran/pekerjaan menghasilkan debu sedang–tinggi' },
  { value: 'Tipe D', desc: 'Konstruksi/renovasi besar multi-hari & pembongkaran berat' },
];

const PATIENT_RISK_GROUPS: Array<{ value: PcraPatientRiskGroup; desc: string }> = [
  { value: 'Rendah', desc: 'Area kantor manajemen, gudang, area non-klinis' },
  { value: 'Sedang', desc: 'Poliklinik rawat jalan, radiologi umum, farmasi' },
  { value: 'Tinggi', desc: 'IGD, rawat inap, laboratorium, hemodialisa' },
  { value: 'Sangat Tinggi', desc: 'ICU, NICU/PICU, Kamar Operasi (OK), Cathlab, CSSD' },
];

const STATUS_LIST: PcraStatus[] = ['Perencanaan', 'Berjalan', 'Selesai'];

/**
 * Standard Hospital PCRA/ICRA Precaution Matrix (Tipe A–D × Kelompok Risiko Pasien).
 */
export function computePcraClass(
  tipe: PcraConstructionType,
  group: PcraPatientRiskGroup
): PcraPrecautionClass {
  const matrix: Record<PcraPatientRiskGroup, Record<PcraConstructionType, PcraPrecautionClass>> = {
    Rendah: { 'Tipe A': 'Kelas I', 'Tipe B': 'Kelas II', 'Tipe C': 'Kelas II', 'Tipe D': 'Kelas III' },
    Sedang: { 'Tipe A': 'Kelas I', 'Tipe B': 'Kelas II', 'Tipe C': 'Kelas III', 'Tipe D': 'Kelas IV' },
    Tinggi: { 'Tipe A': 'Kelas I', 'Tipe B': 'Kelas II', 'Tipe C': 'Kelas III', 'Tipe D': 'Kelas IV' },
    'Sangat Tinggi': { 'Tipe A': 'Kelas II', 'Tipe B': 'Kelas III', 'Tipe C': 'Kelas IV', 'Tipe D': 'Kelas IV' },
  };
  return matrix[group][tipe];
}

function getClassBadgeStyle(cls: PcraPrecautionClass): string {
  if (cls === 'Kelas IV') return 'bg-[#DC2626] text-white border-[#B91C1C]';
  if (cls === 'Kelas III') return 'bg-[#F59E0B] text-slate-950 border-[#D97706]';
  if (cls === 'Kelas II') return 'bg-[#005A9C] text-white border-[#003B63]';
  return 'bg-[#009E49] text-white border-[#007A3D]';
}

function getStatusBadgeStyle(status: PcraStatus): string {
  if (status === 'Selesai') return 'bg-emerald-50 text-[#007A3D] border-emerald-200';
  if (status === 'Berjalan') return 'bg-sky-50 text-[#005A9C] border-sky-200';
  return 'bg-amber-50 text-[#B45309] border-amber-200';
}

export function createDefaultPcraProjects(tahun: string): PcraProjectRow[] {
  return [
    {
      id: 'pcra-01',
      kode: `PCRA-${tahun}-01`,
      namaProyek: 'Renovasi Ruang Perawatan Rawat Inap Lantai 6 & Perbaikan Plafon Koridor',
      lokasi: 'Lantai 6 · Wing Rawat Inap (IPD)',
      kontraktor: 'PT Karya Medika Konstruksi',
      pic: 'FMS · K3L · PPI',
      periode: `Triwulan I ${tahun}`,
      tipeKonstruksi: 'Tipe C',
      kelompokPasien: 'Tinggi',
      status: 'Berjalan',
      pengendalianUdara:
        'Pemasangan partisi kedap debu (gypsum/plastik heavy duty) penuh sampai plafon serta HEPA vacuum dan tekanan negatif portable.',
      pengendalianInfeksi:
        'Koordinasi persetujuan ICRA dengan Komite PPI, pemasangan sticky mat di pintu akses kerja, dan isolasi grille HVAC area kerja.',
      pengendalianUtilitas:
        'LOTO panel listrik cabang lantai 6, pemetaan jalur pipa air & oksigen sebelum bongkaran, serta pengawasan langsung teknisi FMS.',
      pengendalianKebisingan:
        'Pekerjaan bobok/bor dibatasi pukul 09.00–12.00 & 14.00–16.00 dengan pemberitahuan resmi ke kepala ruang sekitar.',
      pengendalianKebakaran:
        'Izin kerja panas (Hot Work Permit), penyediaan 2 unit APAR Powder 6 kg di zona kerja, dan penonaktifan selektif smoke detector sementara dengan fire watch.',
      pengendalianB3Puing:
        'Pengangkutan puing menggunakan troli tertutup pada jam sepi (22.00–05.00) melalui lift servis menuju TPS khusus puing.',
      alurAksesKeamanan:
        'Pekerja wajib induksi K3L, menukar KTP dengan ID Card Kontraktor di Security, memakai rompi & helm proyek, serta dilarang melintas koridor pasien.',
    },
    {
      id: 'pcra-02',
      kode: `PCRA-${tahun}-02`,
      namaProyek: 'Perbaikan Waterproofing Kanopi Lobby Utama & Penggantian Sealant Kaca Fasad',
      lokasi: 'Area Drop-Off & Lobby Utama Lantai 1',
      kontraktor: 'CV Prima Fasad Nusantara',
      pic: 'FMS · K3L · GA',
      periode: `Triwulan II ${tahun}`,
      tipeKonstruksi: 'Tipe B',
      kelompokPasien: 'Sedang',
      status: 'Perencanaan',
      pengendalianUdara:
        'Penggunaan sealant rendah VOC (low-odor) dan ventilasi alami terbuka selama aplikasi waterproofing.',
      pengendalianInfeksi:
        'Penutupan area kerja eksterior dengan terpal pengaman agar debu dan cipratan tidak masuk ke pintu otomatis lobby.',
      pengendalianUtilitas:
        'Proteksi sensor pintu otomatis dan lampu sorot kanopi sebelum pembersihan air bertekanan.',
      pengendalianKebisingan:
        'Pekerjaan bertahap pada akhir pekan / luar jam puncak kunjungan rawat jalan.',
      pengendalianKebakaran:
        'Penyimpanan bahan kimia waterproofing jauh dari sumber panas disertai MSDS dan APAR siaga di titik kerja.',
      pengendalianB3Puing:
        'Kaleng bekas sealant dan bahan waterproofing dikumpulkan sebagai limbah B3 dan diserahkan ke TPS B3.',
      alurAksesKeamanan:
        'Pemasangan safety cone, police line barikade bawah area kerja ketinggian, full body harness pekerja, dan pengalihan jalur drop-off sementara bersama Security.',
    },
    {
      id: 'pcra-03',
      kode: `PCRA-${tahun}-03`,
      namaProyek: 'Upgrade Sistem Ducting & Exhaust Tekanan Negatif Ruang Isolasi ICU',
      lokasi: 'Lantai 3 · Instalasi Perawatan Intensif (ICU)',
      kontraktor: 'PT Tata Udara Medis Indonesia',
      pic: 'FMS · K3L · PPI · Biomedis',
      periode: `Triwulan II ${tahun}`,
      tipeKonstruksi: 'Tipe D',
      kelompokPasien: 'Sangat Tinggi',
      status: 'Perencanaan',
      pengendalianUdara:
        'Ruang anteroom sementara dengan negative air machine (HEPA H14), monitoring diferensial tekanan kontinu (-2.5 Pa s/d -15 Pa), dan uji partikel sebelum serah terima.',
      pengendalianInfeksi:
        'Relokasi pasien ruang isolasi sebelum pekerjaan dimulai, inspeksi harian PPI, dan terminal cleaning pasca proyek sebelum pembukaan ruang.',
      pengendalianUtilitas:
        'Pengujian ulang pasokan listrik UPS, gas medis sentral, dan alarm tekanan udara bersama FMS & Biomedis sebelum ruang aktif kembali.',
      pengendalianKebisingan:
        'Pemasangan peredam akustik pada partisi sementara dan jadwal pekerjaan bertahap agar tidak mengganggu pasien ICU aktif.',
      pengendalianKebakaran:
        'Uji fungsi ulang damper kebakaran ducting, sprinkler, dan smoke detector setelah instalasi selesai.',
      pengendalianB3Puing:
        'Filter HEPA bekas dikemas plastik ganda berlabel infeksius/B3 dan dimusnahkan sesuai prosedur K3L.',
      alurAksesKeamanan:
        'Akses khusus melalui koridor servis dengan kartu akses terbatas dan pengawalan petugas FMS selama mobilisasi peralatan berat.',
    },
  ];
}

interface PcraViewProps {
  metadata: DocumentMetadata;
  projects: PcraProjectRow[];
  isAdmin: boolean;
  onSaveProject: (project: PcraProjectRow) => void;
  onDeleteProject: (id: string) => void;
  onRequireAdmin: () => void;
}

export function PcraView({
  metadata,
  projects,
  isAdmin,
  onSaveProject,
  onDeleteProject,
  onRequireAdmin,
}: PcraViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<PcraStatus | 'ALL'>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PcraProjectRow | null>(null);

  // Modal fields
  const [kode, setKode] = useState('');
  const [namaProyek, setNamaProyek] = useState('');
  const [lokasi, setLokasi] = useState('');
  const [kontraktor, setKontraktor] = useState('');
  const [pic, setPic] = useState('FMS · K3L · PPI');
  const [periode, setPeriode] = useState(`Triwulan I ${metadata.tahun}`);
  const [tipeKonstruksi, setTipeKonstruksi] = useState<PcraConstructionType>('Tipe C');
  const [kelompokPasien, setKelompokPasien] = useState<PcraPatientRiskGroup>('Tinggi');
  const [status, setStatus] = useState<PcraStatus>('Perencanaan');
  const [pengendalianUdara, setPengendalianUdara] = useState('');
  const [pengendalianInfeksi, setPengendalianInfeksi] = useState('');
  const [pengendalianUtilitas, setPengendalianUtilitas] = useState('');
  const [pengendalianKebisingan, setPengendalianKebisingan] = useState('');
  const [pengendalianKebakaran, setPengendalianKebakaran] = useState('');
  const [pengendalianB3Puing, setPengendalianB3Puing] = useState('');
  const [alurAksesKeamanan, setAlurAksesKeamanan] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const openAddModal = () => {
    if (!isAdmin) {
      onRequireAdmin();
      return;
    }
    const nextNum = String(projects.length + 1).padStart(2, '0');
    setEditing(null);
    setKode(`PCRA-${metadata.tahun}-${nextNum}`);
    setNamaProyek('');
    setLokasi('');
    setKontraktor('');
    setPic('FMS · K3L · PPI');
    setPeriode(`Triwulan I ${metadata.tahun}`);
    setTipeKonstruksi('Tipe C');
    setKelompokPasien('Tinggi');
    setStatus('Perencanaan');
    setPengendalianUdara('');
    setPengendalianInfeksi('');
    setPengendalianUtilitas('');
    setPengendalianKebisingan('');
    setPengendalianKebakaran('');
    setPengendalianB3Puing('');
    setAlurAksesKeamanan('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (row: PcraProjectRow) => {
    if (!isAdmin) {
      onRequireAdmin();
      return;
    }
    setEditing(row);
    setKode(row.kode);
    setNamaProyek(row.namaProyek);
    setLokasi(row.lokasi);
    setKontraktor(row.kontraktor);
    setPic(row.pic);
    setPeriode(row.periode);
    setTipeKonstruksi(row.tipeKonstruksi);
    setKelompokPasien(row.kelompokPasien);
    setStatus(row.status);
    setPengendalianUdara(row.pengendalianUdara);
    setPengendalianInfeksi(row.pengendalianInfeksi);
    setPengendalianUtilitas(row.pengendalianUtilitas);
    setPengendalianKebisingan(row.pengendalianKebisingan);
    setPengendalianKebakaran(row.pengendalianKebakaran);
    setPengendalianB3Puing(row.pengendalianB3Puing);
    setAlurAksesKeamanan(row.alurAksesKeamanan);
    setFormError(null);
    setModalOpen(true);
  };

  const computed = useMemo(
    () =>
      projects.map((p) => ({
        ...p,
        kelas: computePcraClass(p.tipeKonstruksi, p.kelompokPasien),
      })),
    [projects]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return computed.filter((p) => {
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.kode.toLowerCase().includes(q) ||
        p.namaProyek.toLowerCase().includes(q) ||
        p.lokasi.toLowerCase().includes(q) ||
        p.kontraktor.toLowerCase().includes(q) ||
        p.kelas.toLowerCase().includes(q)
      );
    });
  }, [computed, search, statusFilter]);

  const stats = useMemo(() => {
    const total = computed.length;
    const highClass = computed.filter(
      (p) => p.kelas === 'Kelas III' || p.kelas === 'Kelas IV'
    ).length;
    const active = computed.filter((p) => p.status === 'Berjalan').length;
    const done = computed.filter((p) => p.status === 'Selesai').length;
    return { total, highClass, active, done };
  }, [computed]);

  const previewClass = computePcraClass(tipeKonstruksi, kelompokPasien);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = namaProyek.trim();
    if (!cleanName) {
      setFormError('Nama proyek konstruksi/renovasi wajib diisi.');
      return;
    }

    const normNew = normalizeTextForDuplicate(cleanName);
    const dup = projects.find(
      (p) => p.id !== editing?.id && normalizeTextForDuplicate(p.namaProyek) === normNew
    );
    if (dup) {
      setFormError('Proyek PCRA dengan nama yang sama sudah terdaftar. Tidak diperbolehkan duplikat.');
      return;
    }

    onSaveProject({
      id: editing?.id || `pcra-${Date.now()}`,
      kode: kode.trim() || `PCRA-${metadata.tahun}-${projects.length + 1}`,
      namaProyek: cleanName,
      lokasi: lokasi.trim() || 'Area Fasilitas Rumah Sakit',
      kontraktor: kontraktor.trim() || 'Vendor Terdaftar',
      pic: pic.trim() || 'FMS · K3L · PPI',
      periode: periode.trim() || metadata.tahun,
      tipeKonstruksi,
      kelompokPasien,
      status,
      pengendalianUdara: pengendalianUdara.trim(),
      pengendalianInfeksi: pengendalianInfeksi.trim(),
      pengendalianUtilitas: pengendalianUtilitas.trim(),
      pengendalianKebisingan: pengendalianKebisingan.trim(),
      pengendalianKebakaran: pengendalianKebakaran.trim(),
      pengendalianB3Puing: pengendalianB3Puing.trim(),
      alurAksesKeamanan: alurAksesKeamanan.trim(),
    });
    setModalOpen(false);
  };

  return (
    <div className="space-y-5 animate-ios-in">
      <SheetDocumentHeader
        title={`RISK ASSESSMENT PCRA FMSGA TAHUN ${metadata.tahun}`}
        metadata={metadata}
        rightExtra={
          <button
            type="button"
            onClick={openAddModal}
            className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] hover:opacity-95 text-white text-xs font-semibold shadow-sm transition-opacity cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Kajian PCRA</span>
          </button>
        }
      />

      {/* Executive KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="liquid-glass liquid-glass-card glow-blue p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#005A9C]">
              Total Kajian PCRA
            </span>
            <HardHat className="w-4 h-4 text-[#005A9C] opacity-80" />
          </div>
          <div className="text-3xl font-extrabold text-[#003B63] font-mono tabular-nums">
            {stats.total}
          </div>
          <div className="text-[11px] text-slate-500">Pre-Construction Risk Assessment</div>
        </div>

        <div className="liquid-glass liquid-glass-card glow-red p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#B91C1C]">
              Kelas III &amp; IV
            </span>
            <AlertTriangle className="w-4 h-4 text-[#DC2626] opacity-85" />
          </div>
          <div className="text-3xl font-extrabold text-[#DC2626] font-mono tabular-nums">
            {stats.highClass}
          </div>
          <div className="text-[11px] text-slate-500">Wajib barikade ketat &amp; persetujuan PPI</div>
        </div>

        <div className="liquid-glass liquid-glass-card glow-amber p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#B45309]">
              Sedang Berjalan
            </span>
            <ClipboardList className="w-4 h-4 text-[#D97706] opacity-85" />
          </div>
          <div className="text-3xl font-extrabold text-[#D97706] font-mono tabular-nums">
            {stats.active}
          </div>
          <div className="text-[11px] text-slate-500">Proyek dalam pengawasan lapangan</div>
        </div>

        <div className="liquid-glass liquid-glass-card glow-green p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#15803D]">
              Selesai Terverifikasi
            </span>
            <CheckCircle2 className="w-4 h-4 text-[#009E49] opacity-85" />
          </div>
          <div className="text-3xl font-extrabold text-[#009E49] font-mono tabular-nums">
            {stats.done}
          </div>
          <div className="text-[11px] text-slate-500">Lulus inspeksi pasca konstruksi</div>
        </div>
      </section>

      {/* Compact PCRA/ICRA Precaution Matrix Reference */}
      <div className="liquid-glass p-4 overflow-x-auto ehs-scroll">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#005A9C]" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#003B63]">
              Matriks Penentuan Kelas Kewaspadaan PCRA / ICRA Rumah Sakit
            </h2>
          </div>
          <span className="text-[11px] text-slate-500">
            Tipe Aktivitas Konstruksi (A–D) × Kelompok Risiko Pasien
          </span>
        </div>
        <table className="w-full border-collapse text-[11px] min-w-[600px]">
          <thead>
            <tr className="bg-[#003B63] text-white">
              <th className="border border-slate-300/60 px-3 py-1.5 text-left">
                Kelompok Risiko Pasien
              </th>
              <th className="border border-slate-300/60 px-3 py-1.5 text-center">Tipe A</th>
              <th className="border border-slate-300/60 px-3 py-1.5 text-center">Tipe B</th>
              <th className="border border-slate-300/60 px-3 py-1.5 text-center">Tipe C</th>
              <th className="border border-slate-300/60 px-3 py-1.5 text-center">Tipe D</th>
            </tr>
          </thead>
          <tbody>
            {PATIENT_RISK_GROUPS.map((g) => (
              <tr key={g.value} className="bg-white/80">
                <td className="border border-slate-200 px-3 py-1.5 font-semibold text-[#003B63]">
                  {g.value}{' '}
                  <span className="font-normal text-slate-500">({g.desc})</span>
                </td>
                {(['Tipe A', 'Tipe B', 'Tipe C', 'Tipe D'] as PcraConstructionType[]).map((t) => {
                  const cls = computePcraClass(t, g.value);
                  return (
                    <td key={t} className="border border-slate-200 px-2 py-1.5 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-md border font-bold text-[10.5px] ${getClassBadgeStyle(
                          cls
                        )}`}
                      >
                        {cls}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Filter Bar */}
      <div className="no-print liquid-glass p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode PCRA, nama proyek, lokasi, atau kontraktor..."
            className="w-full pl-8 pr-3 py-2 rounded-xl bg-white/90 border border-slate-200 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#005A9C]/25"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setStatusFilter('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
              statusFilter === 'ALL'
                ? 'bg-[#003B63] text-white'
                : 'bg-white/80 text-slate-700 hover:bg-white border border-slate-200'
            }`}
          >
            Semua ({projects.length})
          </button>
          {STATUS_LIST.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#005A9C] text-white'
                  : 'bg-white/80 text-slate-700 hover:bg-white border border-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Project PCRA Cards */}
      <div className="space-y-4">
        {filtered.length === 0 ? (
          <div className="liquid-glass p-10 text-center text-xs text-slate-500">
            Belum ada kajian Risk Assessment PCRA yang sesuai filter.
          </div>
        ) : (
          filtered.map((proj) => (
            <article key={proj.id} className="liquid-glass overflow-hidden">
              <div className="px-5 py-3.5 bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-mono text-sky-200">
                    <span className="font-bold">{proj.kode}</span>
                    <span>·</span>
                    <span>{proj.periode}</span>
                    <span>·</span>
                    <span>PIC: {proj.pic}</span>
                  </div>
                  <h3 className="mt-0.5 text-sm font-bold leading-snug">{proj.namaProyek}</h3>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${getClassBadgeStyle(
                      proj.kelas
                    )}`}
                  >
                    {proj.kelas} ({proj.tipeKonstruksi} · {proj.kelompokPasien})
                  </span>
                  <span
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${getStatusBadgeStyle(
                      proj.status
                    )}`}
                  >
                    {proj.status}
                  </span>
                  <div className="no-print flex items-center gap-1 ml-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(proj)}
                      title="Edit Kajian PCRA"
                      className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white transition-colors cursor-pointer"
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
                        onDeleteProject(proj.id);
                      }}
                      title="Hapus Kajian PCRA"
                      className="p-1.5 rounded-lg bg-white/15 hover:bg-rose-500 text-white transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-4 bg-white/80 space-y-3">
                <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 pb-2.5 border-b border-slate-200/80">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#003B63]">
                    <Building2 className="w-3.5 h-3.5 text-[#005A9C]" />
                    Lokasi: {proj.lokasi}
                  </span>
                  <span>
                    Kontraktor: <strong className="text-slate-800">{proj.kontraktor}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3 text-[11.5px]">
                  <div className="rounded-xl bg-white border border-slate-200/90 p-3">
                    <div className="text-[10.5px] font-bold uppercase text-[#005A9C] mb-1">
                      1. Kualitas Udara &amp; Debu
                    </div>
                    <p className="text-slate-700 leading-relaxed">
                      {proj.pengendalianUdara || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white border border-slate-200/90 p-3">
                    <div className="text-[10.5px] font-bold uppercase text-[#005A9C] mb-1">
                      2. Pengendalian Infeksi (ICRA)
                    </div>
                    <p className="text-slate-700 leading-relaxed">
                      {proj.pengendalianInfeksi || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white border border-slate-200/90 p-3">
                    <div className="text-[10.5px] font-bold uppercase text-[#005A9C] mb-1">
                      3. Utilitas (Listrik, Air, Gas)
                    </div>
                    <p className="text-slate-700 leading-relaxed">
                      {proj.pengendalianUtilitas || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white border border-slate-200/90 p-3">
                    <div className="text-[10.5px] font-bold uppercase text-[#005A9C] mb-1">
                      4. Kebisingan &amp; Getaran
                    </div>
                    <p className="text-slate-700 leading-relaxed">
                      {proj.pengendalianKebisingan || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white border border-slate-200/90 p-3">
                    <div className="text-[10.5px] font-bold uppercase text-[#005A9C] mb-1">
                      5. Keselamatan Kebakaran
                    </div>
                    <p className="text-slate-700 leading-relaxed">
                      {proj.pengendalianKebakaran || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white border border-slate-200/90 p-3">
                    <div className="text-[10.5px] font-bold uppercase text-[#005A9C] mb-1">
                      6. Pengelolaan B3 &amp; Puing
                    </div>
                    <p className="text-slate-700 leading-relaxed">
                      {proj.pengendalianB3Puing || '—'}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white border border-slate-200/90 p-3 md:col-span-2">
                    <div className="text-[10.5px] font-bold uppercase text-[#005A9C] mb-1">
                      7. Alur Akses, APD Pekerja &amp; Keamanan
                    </div>
                    <p className="text-slate-700 leading-relaxed">
                      {proj.alurAksesKeamanan || '—'}
                    </p>
                  </div>
                </div>
              </div>
            </article>
          ))
        )}
      </div>

      {/* Add / Edit PCRA Modal */}
      {modalOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#002847]/40 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="liquid-glass-strong w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden animate-ios-in">
            <div className="px-5 py-3.5 border-b border-white/80 bg-white/70 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#003B63]">
                  {editing ? 'Edit Kajian Risk Assessment PCRA' : 'Tambah Kajian Risk Assessment PCRA'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Kelas Kewaspadaan Otomatis:{' '}
                  <strong className="text-[#003B63]">{previewClass}</strong>
                </p>
              </div>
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

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">Kode Proyek</label>
                  <input
                    type="text"
                    value={kode}
                    onChange={(e) => setKode(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-[#003B63] mb-1">
                    Nama Proyek Konstruksi / Renovasi *
                  </label>
                  <input
                    type="text"
                    required
                    value={namaProyek}
                    onChange={(e) => {
                      setNamaProyek(e.target.value);
                      setFormError(null);
                    }}
                    placeholder="Misal: Renovasi Ruang Poli Spesialis Lantai 2"
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">Lokasi / Area</label>
                  <input
                    type="text"
                    value={lokasi}
                    onChange={(e) => setLokasi(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">Kontraktor</label>
                  <input
                    type="text"
                    value={kontraktor}
                    onChange={(e) => setKontraktor(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">Periode &amp; PIC</label>
                  <input
                    type="text"
                    value={periode}
                    onChange={(e) => setPeriode(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">Tipe Konstruksi</label>
                  <select
                    value={tipeKonstruksi}
                    onChange={(e) => setTipeKonstruksi(e.target.value as PcraConstructionType)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  >
                    {CONSTRUCTION_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.value} — {t.desc}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">
                    Kelompok Risiko Pasien
                  </label>
                  <select
                    value={kelompokPasien}
                    onChange={(e) => setKelompokPasien(e.target.value as PcraPatientRiskGroup)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  >
                    {PATIENT_RISK_GROUPS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.value} ({g.desc})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">Status Proyek</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as PcraStatus)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  >
                    {STATUS_LIST.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">
                    1. Pengendalian Udara &amp; Debu
                  </label>
                  <textarea
                    rows={2}
                    value={pengendalianUdara}
                    onChange={(e) => setPengendalianUdara(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">
                    2. Pengendalian Infeksi (ICRA)
                  </label>
                  <textarea
                    rows={2}
                    value={pengendalianInfeksi}
                    onChange={(e) => setPengendalianInfeksi(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">
                    3. Pengendalian Utilitas
                  </label>
                  <textarea
                    rows={2}
                    value={pengendalianUtilitas}
                    onChange={(e) => setPengendalianUtilitas(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">
                    4. Pengendalian Kebisingan &amp; Getaran
                  </label>
                  <textarea
                    rows={2}
                    value={pengendalianKebisingan}
                    onChange={(e) => setPengendalianKebisingan(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">
                    5. Keselamatan Kebakaran
                  </label>
                  <textarea
                    rows={2}
                    value={pengendalianKebakaran}
                    onChange={(e) => setPengendalianKebakaran(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#003B63] mb-1">
                    6. Pengelolaan B3 &amp; Puing
                  </label>
                  <textarea
                    rows={2}
                    value={pengendalianB3Puing}
                    onChange={(e) => setPengendalianB3Puing(e.target.value)}
                    className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-[#003B63] mb-1">
                  7. Alur Akses, APD Pekerja &amp; Keamanan
                </label>
                <textarea
                  rows={2}
                  value={alurAksesKeamanan}
                  onChange={(e) => setAlurAksesKeamanan(e.target.value)}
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
                  Simpan Kajian PCRA
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
