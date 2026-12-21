import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ClipboardCheck,
  Columns3,
  Edit3,
  FolderPlus,
  Lock,
  Plus,
  RotateCcw,
  Search,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import {
  DocumentMetadata,
  EvalRatingScale,
  PcraAssessmentItem,
  PcraConstructionType,
  PcraItemStatus,
  PcraPatientRiskGroup,
  PcraPrecautionClass,
  PcraProjectRow,
  PcraStatus,
  RatingScale,
  RiskLevel,
} from '../types/riskRegister';
import {
  LIKELIHOOD_CRITERIA,
  SEVERITY_CRITERIA,
  clampRatingScale,
  getRiskLevel,
  normalizeTextForDuplicate,
} from '../lib/riskEngine';
import { RiskScoreCell, SheetDocumentHeader } from './RiskBadgeHeader';
import { ColumnFilterInput } from './ColumnFilterInput';
import { RiskLevelFilterPills } from './RiskLevelFilterPills';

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

const PROJECT_STATUS_LIST: PcraStatus[] = ['Perencanaan', 'Berjalan', 'Selesai'];
const ITEM_STATUS_LIST: PcraItemStatus[] = ['Open', 'On Progress', 'Closed (Selesai)'];

export const FORM_PEMERIKSAAN_PRESETS: string[] = [
  'Kualitas Udara (Eksternal, HVAC)',
  'Pencegahan dan Pengendalian Infeksi (ICRA)',
  'Utilitas',
  'Kebisingan & Getaran',
  'Keselamatan Kebakaran',
  'Pengelolaan Bahan & Limbah B3 / Puing',
  'Alur Akses, APD & Keamanan Area Kerja',
  'Struktur Bangunan & Ergonomi Pekerja',
];

const PENGENDALI_PRESETS = [
  'Rekayasa Teknik (Engineering Control)',
  'Administrasi',
  'Izin Kerja Elektrik',
  'Izin Kerja Panas',
  'APD',
];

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

function getItemStatusStyle(status: PcraItemStatus): string {
  if (status === 'Closed (Selesai)') return 'bg-[#DCFCE7] text-[#15803D] border-[#86EFAC]';
  if (status === 'On Progress') return 'bg-[#E0F2FE] text-[#0369A1] border-[#7DD3FC]';
  return 'bg-[#FEF3C7] text-[#B45309] border-[#FCD34D]';
}

function getClassBadgeStyle(cls: PcraPrecautionClass): string {
  if (cls === 'Kelas IV') return 'bg-[#DC2626] text-white border-[#B91C1C]';
  if (cls === 'Kelas III') return 'bg-[#F59E0B] text-slate-950 border-[#D97706]';
  if (cls === 'Kelas II') return 'bg-[#005A9C] text-white border-[#003B63]';
  return 'bg-[#009E49] text-white border-[#007A3D]';
}

/**
 * Default PCRA data matching the official Mayapada Hospital Kuningan PCRA Form Excel template.
 */
export function createDefaultPcraProjects(tahun: string): PcraProjectRow[] {
  return [
    {
      id: 'pcra-cssd-autoclave',
      kode: `PCRA-${tahun}-01`,
      namaProyek:
        'Pekerjaan Instalasi Mesin Autoclave & Renovasi Partisi di Ruang CSSD Mayapada Hospital Kuningan',
      lokasi: 'Ruang CSSD Mayapada Hospital Kuningan',
      kontraktor: 'PT. Nusa Daya Engineering',
      pic: 'FMSGA · PPI · HSE',
      periode: `14 - 22 Juli ${tahun}`,
      tipeKonstruksi: 'Tipe C',
      kelompokPasien: 'Sangat Tinggi',
      status: 'Selesai',
      items: [
        {
          id: 'pcra-item-1',
          formPemeriksaan: 'Kualitas Udara (Eksternal, HVAC)',
          identifikasiBahaya:
            '1. Sebaran partikulat debu konstruksi sedang hingga tinggi (Tipe C) dari pembongkaran partisi mesin lama, pemasangan partisi gypsum baru, pengamplasan/finishing, dan pengecatan di ruang CSSD (area ruang sempit).\n\n2. Potensi masuknya debu konstruksi ke saluran ventilasi/sistem duktus HVAC lokal di area kerja CSSD (temuan audit intra-renovasi: masih ditemukan debu renovasi di area kerja).',
          konsekuensiDampak:
            '1. Penurunan kualitas udara ruangan melebihi NAB debu (0,5 mg/m³) dan potensi kontaminasi sistem duktus udara/HVAC.\n\n2. Gangguan kesehatan pernapasan dan iritasi mata pada pekerja maupun staf CSSD serta risiko paparan debu ke area penyimpanan alat/bahan steril CSSD.',
          dampakAwal: 3,
          probabilitasAwal: 4,
          jenisPengendali: 'Rekayasa Teknik (Engineering Control), Administrasi, APD',
          langkahPerbaikan:
            '1. Mengisolasi/menjauhkan sistem HVAC di area kerja dan menutup ventilasi udara untuk mencegah kontaminasi sistem duktus.\n\n2. Memasang penghalang debu (partisi plastik/terpal rapat tanpa celah) yang memisahkan area renovasi dengan area steril CSSD.\n\n3. Menjaga tekanan udara negatif di area kerja menggunakan unit filtrasi HEPA, mengoperasikan exhaust fan, serta menyiapkan tim vakum HEPA.\n\n4. Menyegel lubang, pipa, dan celah saluran, serta melakukan pembersihan debu sistem udara utama, penggantian/pembersihan filter, dan verifikasi keseimbangan tekanan udara pasca renovasi.\n\n5. Mewajibkan pekerja menggunakan masker dan kacamata pelindung debu (goggle).',
          dampakSetelah: 2,
          probabilitasSetelah: 1,
          pic: 'Kontraktor (Pak Eko), FMSGA (Agus Sujoko), PPI (Meyti Ramona), HSE (Dedi Handoko)',
          tanggalPenyelesaian: `14 - 23 Juli ${tahun}`,
          status: 'Closed (Selesai)',
        },
        {
          id: 'pcra-item-2',
          formPemeriksaan: 'Pencegahan dan Pengendalian Infeksi (ICRA)',
          identifikasiBahaya:
            '1. Pekerjaan konstruksi Tipe C pada area Kelompok Risiko 4 (Risiko Tertinggi / Level ICRA Kelas IV) di Ruang Sterilisasi (CSSD) yang berbatasan langsung dengan Ruang Penyimpanan Alat/Bahan Steril, Kamar Bedah/OT (lantai atas - Risiko Tertinggi), dan Ruang Linen (samping kiri - Risiko Tinggi).\n\n2. Mobilitas petugas renovasi yang terlihat masih bolak-balik antara area renovasi dan non-renovasi (temuan supervisi intra-renovasi).',
          konsekuensiDampak:
            '1. Kontaminasi silang spora jamur/bakteri dan partikel debu konstruksi pada instrumen bahan medis steril di CSSD serta linen rumah sakit.\n\n2. Peningkatan risiko infeksi nosokomial (HAIs) pada pasien kamar bedah (OT) dan pasien immunocompromised.',
          dampakAwal: 4,
          probabilitasAwal: 4,
          jenisPengendali: 'Rekayasa Teknik (Engineering Control), Administrasi, APD',
          langkahPerbaikan:
            '1. Penerbitan Izin Konstruksi PPI, edukasi risiko infeksi kepada staf & kontraktor, serta penerapan Tata Laksana ICRA Kelas IV secara penuh.\n\n2. Pemasangan barrier debu plastik/terpal tertutup rapat (metode kontrol kubus), penempatan keset rekat (adhesive mat) di pintu akses, penggunaan HEPA filter & vakum HEPA, serta pemakaian pelindung sepatu (shoe cover) yang wajib diganti setiap keluar area kerja.\n\n3. Pembatasan akses keluar-masuk dan penetapan jalur khusus mobilitas petugas renovasi melalui pintu mengarah ke TPS, penggunaan toilet khusus di mushola/toilet portable, serta penutupan pintu akses umum.\n\n4. Pengepelan basah dengan desinfektan, program 5S/6S setiap akhir shift, dan general cleaning pasca renovasi sebelum barrier dibuka setelah diinspeksi Tim PPI.',
          dampakSetelah: 2,
          probabilitasSetelah: 1,
          pic: 'KPPI / IPCN (Meyti Ramona), Kontraktor (Pak Eko), CSSD (Fajar), Kesling (Dea), HSE (Dedi Handoko)',
          tanggalPenyelesaian: `14 - 23 Juli ${tahun}`,
          status: 'Closed (Selesai)',
        },
        {
          id: 'pcra-item-3',
          formPemeriksaan: 'Utilitas',
          identifikasiBahaya:
            '1. Gangguan/penonaktifan sementara utilitas lokal di area dalam CSSD (saluran air domestik/RO, aliran listrik, dan penutupan sementara smoke detector).\n\n2. Bahaya sengatan listrik (tersetrum) saat instalasi trafo stepdown, wiring kabel mesin, pengeboran cover MCB, cek tegangan/arus listrik, dan Power ON.\n\n3. Risiko kesalahan koneksi atau kebocoran pada instalasi pipa air bersih, pipa pembuangan/drainase, dan penantian kesiapan sistem RO.',
          konsekuensiDampak:
            '1. Terganggunya pasokan air dan listrik lokal di area kerja CSSD serta tertundanya operasional mesin autoclave baru hingga sistem RO siap.\n\n2. Risiko kecelakaan kerja tersetrum listrik, hubungan arus pendek (korsleting), atau kebocoran pipa air/drainase di ruang CSSD.',
          dampakAwal: 4,
          probabilitasAwal: 3,
          jenisPengendali:
            'Rekayasa Teknik (Engineering Control), Administrasi (Izin Kerja Elektrik), APD',
          langkahPerbaikan:
            '1. Koordinasi dan pemberitahuan potensi penonaktifan sementara utilitas pada area dalam CSSD kepada unit terkait sebelum pekerjaan dimulai.\n\n2. Memastikan keamanan sumber listrik, mengecek tegangan/arus menggunakan Avometer saat menyambung kabel, memastikan tegangan sesuai kebutuhan mesin dan tidak ada kabel tertukar, serta memastikan tidak ada kabel di area pengeboran saat memasang cover MCB.\n\n3. Melakukan General Connection Check pada pipa drainase, pipa air, dan kabel sebelum Power ON & Trial, serta menunggu instalasi RO selesai sebelum training & operasional mesin.\n\n4. Melakukan pengujian fungsi pasca renovasi meliputi switch/tombol listrik, sumber & suhu air, kelancaran pipa pembuangan, serta pembukaan dan pengujian kembali smoke detector.',
          dampakSetelah: 2,
          probabilitasSetelah: 1,
          pic: 'FMSGA / Engineering (Agus Sujoko, Reo), Kontraktor (Pak Eko, Ibnu Afan, Agus Sumantri), HSE (Dedi Handoko)',
          tanggalPenyelesaian: `14 - 23 Juli ${tahun}`,
          status: 'Closed (Selesai)',
        },
        {
          id: 'pcra-item-4',
          formPemeriksaan: 'Alur Akses, APD & Keamanan Area Kerja',
          identifikasiBahaya:
            '1. Akses pintu area kerja CSSD terbuka saat mobilisasi material konstruksi dan peralatan mesin autoclave.\n\n2. Pekerja kontraktor tidak mengenakan APD lengkap atau melintas di koridor layanan pasien/area steril tanpa pengawasan.',
          konsekuensiDampak:
            '1. Gangguan keamanan dan keselamatan staf, pasien, serta pengunjung di sekitar koridor layanan.\n\n2. Risiko cedera kerja akibat material jatuh atau terbentur saat mobilisasi mesin berat.',
          dampakAwal: 3,
          probabilitasAwal: 3,
          jenisPengendali: 'Rekayasa Teknik (Engineering Control), Administrasi, APD',
          langkahPerbaikan:
            '1. Menutup rapat pintu akses area kerja CSSD dan memasang partisi penghalang serta rambu peringatan "Area Renovasi — Dilarang Masuk Selain Petugas Berwenang" selama pekerjaan berlangsung.\n\n2. Mewajibkan seluruh pekerja mengikuti induksi HSE, menukar identitas dengan ID Card Kontraktor di Security, dan mengenakan helm, rompi, sepatu safety, serta masker.\n\n3. Mengatur jadwal mobilisasi mesin dan pembuangan puing melalui jalur servis di luar jam sibuk dengan pengawalan FMSGA.',
          dampakSetelah: 2,
          probabilitasSetelah: 1,
          pic: 'FMSGA (Agus Sujoko), Security, Kontraktor (Pak Eko), HSE (Dedi Handoko)',
          tanggalPenyelesaian: `14 - 23 Juli ${tahun}`,
          status: 'Closed (Selesai)',
        },
      ],
    },
  ];
}

function clampEvalRatingScale(value: unknown, fallback: EvalRatingScale): EvalRatingScale {
  const n = Number(value);
  if (n === 0 || n === 1 || n === 2 || n === 3 || n === 4 || n === 5) {
    return n;
  }
  return fallback;
}

/**
 * Migrates any saved legacy PCRA projects (7-field cards) into the new structured
 * PCRA Form table rows without deleting or losing user data.
 */
export function normalizePcraProjects(raw: unknown, fallbackYear: string): PcraProjectRow[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return createDefaultPcraProjects(fallbackYear);
  }

  return raw.map((projRaw, projIdx) => {
    const p = (projRaw ?? {}) as Partial<PcraProjectRow>;
    const statusMap: PcraItemStatus =
      p.status === 'Selesai'
        ? 'Closed (Selesai)'
        : p.status === 'Berjalan'
          ? 'On Progress'
          : 'Open';

    let items: PcraAssessmentItem[] = [];
    if (Array.isArray(p.items) && p.items.length > 0) {
      items = p.items.map((it, idx) => ({
        id: typeof it?.id === 'string' && it.id.trim() ? it.id : `pcra-item-${projIdx + 1}-${idx + 1}`,
        formPemeriksaan: String(it?.formPemeriksaan || 'Kualitas Udara (Eksternal, HVAC)').replace(
          /\bK3(?:RS|L)\b/gi,
          'HSE'
        ),
        identifikasiBahaya: String(it?.identifikasiBahaya || '').replace(/\bK3(?:RS|L)\b/gi, 'HSE'),
        konsekuensiDampak: String(it?.konsekuensiDampak || '').replace(/\bK3(?:RS|L)\b/gi, 'HSE'),
        dampakAwal: clampRatingScale(it?.dampakAwal, 3),
        probabilitasAwal: clampRatingScale(it?.probabilitasAwal, 3),
        jenisPengendali: String(
          it?.jenisPengendali || 'Rekayasa Teknik (Engineering Control), Administrasi, APD'
        ).replace(/\bK3(?:RS|L)\b/gi, 'HSE'),
        langkahPerbaikan: String(it?.langkahPerbaikan || '').replace(/\bK3(?:RS|L)\b/gi, 'HSE'),
        dampakSetelah: clampEvalRatingScale(it?.dampakSetelah, 0),
        probabilitasSetelah: clampEvalRatingScale(it?.probabilitasSetelah, 0),
        pic: String(it?.pic || p.pic || 'FMSGA · HSE').replace(/\bK3(?:RS|L)\b/gi, 'HSE'),
        tanggalPenyelesaian: String(it?.tanggalPenyelesaian || p.periode || fallbackYear),
        status:
          it?.status === 'Open' || it?.status === 'On Progress' || it?.status === 'Closed (Selesai)'
            ? it.status
            : statusMap,
      }));
    } else {
      // Convert legacy 7-field card into structured PCRA rows so zero user data is lost
      const legacyMappings: Array<{
        form: string;
        bahaya: string;
        dampak: string;
        value?: string;
        dAwal: RatingScale;
        pAwal: RatingScale;
      }> = [
        {
          form: 'Kualitas Udara (Eksternal, HVAC)',
          bahaya: 'Potensi sebaran partikulat debu konstruksi dan kontaminasi saluran ventilasi/HVAC di area kerja.',
          dampak: 'Penurunan kualitas udara ruangan dan gangguan pernapasan pada staf, pasien, serta pekerja.',
          value: p.pengendalianUdara,
          dAwal: 3,
          pAwal: 4,
        },
        {
          form: 'Pencegahan dan Pengendalian Infeksi (ICRA)',
          bahaya: 'Potensi kontaminasi silang spora jamur/bakteri akibat aktivitas konstruksi/renovasi di area layanan.',
          dampak: 'Peningkatan risiko infeksi nosokomial (HAIs) pada pasien dan kontaminasi area klinis.',
          value: p.pengendalianInfeksi,
          dAwal: 4,
          pAwal: 4,
        },
        {
          form: 'Utilitas',
          bahaya: 'Potensi gangguan utilitas listrik, air bersih, drainase, atau gas medis selama pekerjaan berlangsung.',
          dampak: 'Terhambatnya layanan operasional dan risiko kecelakaan kerja kelistrikan/kebocoran pipa.',
          value: p.pengendalianUtilitas,
          dAwal: 4,
          pAwal: 3,
        },
        {
          form: 'Kebisingan & Getaran',
          bahaya: 'Paparan kebisingan dan getaran dari aktivitas pembongkaran/pengeboran konstruksi.',
          dampak: 'Mengganggu kenyamanan pasien rawat inap/layanan klinis sekitar area renovasi.',
          value: p.pengendalianKebisingan,
          dAwal: 2,
          pAwal: 3,
        },
        {
          form: 'Keselamatan Kebakaran',
          bahaya: 'Potensi percikan api pekerjaan panas, penyimpanan bahan mudah terbakar, atau gangguan detektor asap.',
          dampak: 'Risiko kebakaran fasilitas rumah sakit dan gangguan evakuasi darurat.',
          value: p.pengendalianKebakaran,
          dAwal: 4,
          pAwal: 2,
        },
        {
          form: 'Pengelolaan Bahan & Limbah B3 / Puing',
          bahaya: 'Penumpukan puing konstruksi dan limbah bahan kimia/B3 di jalur operasional rumah sakit.',
          dampak: 'Pencemaran lingkungan kerja dan risiko pekerja/staf tersandung atau terpapar B3.',
          value: p.pengendalianB3Puing,
          dAwal: 3,
          pAwal: 3,
        },
        {
          form: 'Alur Akses, APD & Keamanan Area Kerja',
          bahaya: 'Mobilitas pekerja kontraktor di luar jalur servis atau tidak menggunakan APD standar.',
          dampak: 'Risiko kecelakaan kerja serta gangguan keamanan dan privasi pasien.',
          value: p.alurAksesKeamanan,
          dAwal: 3,
          pAwal: 3,
        },
      ];

      items = legacyMappings
        .filter((m) => typeof m.value === 'string' && m.value.trim().length > 0)
        .map((m, idx) => ({
          id: `pcra-migrated-${projIdx + 1}-${idx + 1}`,
          formPemeriksaan: m.form,
          identifikasiBahaya: m.bahaya,
          konsekuensiDampak: m.dampak,
          dampakAwal: m.dAwal,
          probabilitasAwal: m.pAwal,
          jenisPengendali: 'Rekayasa Teknik (Engineering Control), Administrasi, APD',
          langkahPerbaikan: String(m.value ?? '').replace(/\bK3(?:RS|L)\b/gi, 'HSE'),
          dampakSetelah: 2,
          probabilitasSetelah: 1,
          pic: String(p.pic || 'FMSGA · HSE · PPI').replace(/\bK3(?:RS|L)\b/gi, 'HSE'),
          tanggalPenyelesaian: String(p.periode || fallbackYear),
          status: statusMap,
        }));
    }

    return {
      id: typeof p.id === 'string' && p.id.trim() ? p.id : `pcra-${projIdx + 1}`,
      kode: String(p.kode || `PCRA-${fallbackYear}-${String(projIdx + 1).padStart(2, '0')}`),
      namaProyek: String(p.namaProyek || `Proyek Renovasi PCRA #${projIdx + 1}`).replace(/\bK3(?:RS|L)\b/gi, 'HSE'),
      lokasi: String(p.lokasi || 'Area Fasilitas Rumah Sakit'),
      kontraktor: String(p.kontraktor || 'Vendor Terdaftar'),
      pic: String(p.pic || 'FMSGA · HSE · PPI').replace(/\bK3(?:RS|L)\b/gi, 'HSE'),
      periode: String(p.periode || fallbackYear),
      tipeKonstruksi:
        p.tipeKonstruksi === 'Tipe A' ||
        p.tipeKonstruksi === 'Tipe B' ||
        p.tipeKonstruksi === 'Tipe C' ||
        p.tipeKonstruksi === 'Tipe D'
          ? p.tipeKonstruksi
          : 'Tipe C',
      kelompokPasien:
        p.kelompokPasien === 'Rendah' ||
        p.kelompokPasien === 'Sedang' ||
        p.kelompokPasien === 'Tinggi' ||
        p.kelompokPasien === 'Sangat Tinggi'
          ? p.kelompokPasien
          : 'Tinggi',
      status:
        p.status === 'Perencanaan' || p.status === 'Berjalan' || p.status === 'Selesai'
          ? p.status
          : 'Perencanaan',
      items,
    };
  });
}

interface PcraColumnFilters {
  no: string;
  formPemeriksaan: string;
  identifikasiBahaya: string;
  konsekuensiDampak: string;
  dAwal: string;
  pAwal: string;
  rAwal: string;
  jenisPengendali: string;
  langkahPerbaikan: string;
  dSetelah: string;
  pSetelah: string;
  rSetelah: string;
  pic: string;
  tanggalPenyelesaian: string;
  status: string;
}

const EMPTY_PCRA_FILTERS: PcraColumnFilters = {
  no: '',
  formPemeriksaan: '',
  identifikasiBahaya: '',
  konsekuensiDampak: '',
  dAwal: '',
  pAwal: '',
  rAwal: '',
  jenisPengendali: '',
  langkahPerbaikan: '',
  dSetelah: '',
  pSetelah: '',
  rSetelah: '',
  pic: '',
  tanggalPenyelesaian: '',
  status: '',
};

function matchesText(source: string | number, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return String(source).toLowerCase().includes(q);
}

interface PcraViewProps {
  metadata: DocumentMetadata;
  projects: PcraProjectRow[];
  isAdmin: boolean;
  isPsqrm?: boolean;
  onSaveProject: (project: PcraProjectRow) => void;
  onDeleteProject: (id: string) => void;
  onUpdateResidual?: (
    projectId: string,
    itemId: string,
    patch: { dampakSetelah?: EvalRatingScale; probabilitasSetelah?: EvalRatingScale }
  ) => void;
  onRequireAdmin: () => void;
  printOnlyMode?: boolean;
}

export function PcraView({
  metadata,
  projects,
  isAdmin,
  isPsqrm = false,
  onSaveProject,
  onDeleteProject,
  onUpdateResidual,
  onRequireAdmin,
  printOnlyMode = false,
}: PcraViewProps) {
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projects[0]?.id ?? '');
  const [searchText, setSearchText] = useState('');
  const [filterForm, setFilterForm] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<PcraItemStatus | 'ALL'>('ALL');
  const [filterLevel, setFilterLevel] = useState<RiskLevel | 'ALL'>('ALL');
  const [colFilters, setColFilters] = useState<PcraColumnFilters>(EMPTY_PCRA_FILTERS);
  const [showAllColsMobile, setShowAllColsMobile] = useState(false);

  // Item Editor Modal (styled like Risk Assessment All modal — Admin FMSGA only)
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<PcraAssessmentItem | null>(null);
  const [formPemeriksaan, setFormPemeriksaan] = useState(FORM_PEMERIKSAAN_PRESETS[0]);
  const [customFormPemeriksaan, setCustomFormPemeriksaan] = useState('');
  const [identifikasiBahaya, setIdentifikasiBahaya] = useState('');
  const [konsekuensiDampak, setKonsekuensiDampak] = useState('');
  const [dampakAwal, setDampakAwal] = useState<RatingScale>(3);
  const [probabilitasAwal, setProbabilitasAwal] = useState<RatingScale>(4);
  const [jenisPengendali, setJenisPengendali] = useState(
    'Rekayasa Teknik (Engineering Control), Administrasi, APD'
  );
  const [langkahPerbaikan, setLangkahPerbaikan] = useState('');
  const [dampakSetelah, setDampakSetelah] = useState<EvalRatingScale>(0);
  const [probabilitasSetelah, setProbabilitasSetelah] = useState<EvalRatingScale>(0);
  const [itemPic, setItemPic] = useState('');
  const [tanggalPenyelesaian, setTanggalPenyelesaian] = useState('');
  const [itemStatus, setItemStatus] = useState<PcraItemStatus>('Open');
  const [itemError, setItemError] = useState<string | null>(null);

  // Dedicated PSQRM Residual Evaluation Modal (Penilaian Setelah Perbaikan D x P = R)
  const [residualModalItem, setResidualModalItem] = useState<PcraAssessmentItem | null>(null);
  const [residualDampakDraft, setResidualDampakDraft] = useState<EvalRatingScale>(0);
  const [residualProbDraft, setResidualProbDraft] = useState<EvalRatingScale>(0);

  // Project Info Modal (Add / Edit PCRA Project Header)
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<PcraProjectRow | null>(null);
  const [projKode, setProjKode] = useState('');
  const [projNama, setProjNama] = useState('');
  const [projLokasi, setProjLokasi] = useState('');
  const [projKontraktor, setProjKontraktor] = useState('');
  const [projPic, setProjPic] = useState('FMSGA · PPI · HSE');
  const [projPeriode, setProjPeriode] = useState('');
  const [projTipe, setProjTipe] = useState<PcraConstructionType>('Tipe C');
  const [projPasien, setProjPasien] = useState<PcraPatientRiskGroup>('Sangat Tinggi');
  const [projStatus, setProjStatus] = useState<PcraStatus>('Perencanaan');
  const [projError, setProjError] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const activeProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) ?? projects[0] ?? null,
    [projects, selectedProjectId]
  );

  const activeItems = useMemo(() => activeProject?.items ?? [], [activeProject]);

  const activeClass = activeProject
    ? computePcraClass(activeProject.tipeKonstruksi, activeProject.kelompokPasien)
    : 'Kelas IV';

  const setColFilter = (key: keyof PcraColumnFilters, value: string) => {
    setColFilters((prev) => ({ ...prev, [key]: value }));
  };

  const formOptions = useMemo(() => {
    const set = new Set<string>(FORM_PEMERIKSAAN_PRESETS);
    activeItems.forEach((it) => {
      if (it.formPemeriksaan.trim()) set.add(it.formPemeriksaan.trim());
    });
    return Array.from(set);
  }, [activeItems]);

  const levelCounts = useMemo(
    () => ({
      all: activeItems.length,
      high: activeItems.filter((it) => getRiskLevel(it.dampakAwal * it.probabilitasAwal) === 'High')
        .length,
      medium: activeItems.filter(
        (it) => getRiskLevel(it.dampakAwal * it.probabilitasAwal) === 'Moderate'
      ).length,
      low: activeItems.filter((it) => getRiskLevel(it.dampakAwal * it.probabilitasAwal) === 'Low')
        .length,
    }),
    [activeItems]
  );

  const activeColFilterCount = useMemo(
    () => Object.values(colFilters).filter((v) => v.trim().length > 0).length,
    [colFilters]
  );

  const filteredItems = useMemo(() => {
    if (printOnlyMode) return activeItems.map((item, idx) => ({ item, rowNo: idx + 1 }));
    const q = searchText.trim().toLowerCase();

    return activeItems
      .map((item, idx) => ({ item, rowNo: idx + 1 }))
      .filter(({ item, rowNo }) => {
        const rAwal = item.dampakAwal * item.probabilitasAwal;
        const rSetelah =
          item.dampakSetelah >= 1 && item.probabilitasSetelah >= 1
            ? item.dampakSetelah * item.probabilitasSetelah
            : null;
        const lvlAwal = getRiskLevel(rAwal);
        const lvlSetelah = rSetelah !== null ? getRiskLevel(rSetelah) : 'Belum';

        if (filterForm !== 'ALL' && item.formPemeriksaan !== filterForm) return false;
        if (filterStatus !== 'ALL' && item.status !== filterStatus) return false;
        if (filterLevel !== 'ALL' && lvlAwal !== filterLevel) return false;

        if (q) {
          const hit =
            item.formPemeriksaan.toLowerCase().includes(q) ||
            item.identifikasiBahaya.toLowerCase().includes(q) ||
            item.konsekuensiDampak.toLowerCase().includes(q) ||
            item.jenisPengendali.toLowerCase().includes(q) ||
            item.langkahPerbaikan.toLowerCase().includes(q) ||
            item.pic.toLowerCase().includes(q) ||
            item.tanggalPenyelesaian.toLowerCase().includes(q) ||
            item.status.toLowerCase().includes(q);
          if (!hit) return false;
        }

        if (!matchesText(rowNo, colFilters.no)) return false;
        if (!matchesText(item.formPemeriksaan, colFilters.formPemeriksaan)) return false;
        if (!matchesText(item.identifikasiBahaya, colFilters.identifikasiBahaya)) return false;
        if (!matchesText(item.konsekuensiDampak, colFilters.konsekuensiDampak)) return false;
        if (!matchesText(item.dampakAwal, colFilters.dAwal)) return false;
        if (!matchesText(item.probabilitasAwal, colFilters.pAwal)) return false;
        if (!matchesText(`${rAwal} ${lvlAwal}`, colFilters.rAwal)) return false;
        if (!matchesText(item.jenisPengendali, colFilters.jenisPengendali)) return false;
        if (!matchesText(item.langkahPerbaikan, colFilters.langkahPerbaikan)) return false;
        if (!matchesText(item.dampakSetelah >= 1 ? item.dampakSetelah : '-', colFilters.dSetelah))
          return false;
        if (
          !matchesText(
            item.probabilitasSetelah >= 1 ? item.probabilitasSetelah : '-',
            colFilters.pSetelah
          )
        )
          return false;
        if (
          !matchesText(
            rSetelah !== null ? `${rSetelah} ${lvlSetelah}` : 'Belum',
            colFilters.rSetelah
          )
        )
          return false;
        if (!matchesText(item.pic, colFilters.pic)) return false;
        if (!matchesText(item.tanggalPenyelesaian, colFilters.tanggalPenyelesaian)) return false;
        if (!matchesText(item.status, colFilters.status)) return false;

        return true;
      });
  }, [activeItems, searchText, filterForm, filterStatus, filterLevel, colFilters, printOnlyMode]);

  const hasFilters =
    searchText.trim().length > 0 ||
    filterForm !== 'ALL' ||
    filterStatus !== 'ALL' ||
    filterLevel !== 'ALL' ||
    activeColFilterCount > 0;

  /* ======================== PROJECT HANDLERS ======================== */

  const openAddProjectModal = () => {
    if (!isAdmin) {
      onRequireAdmin();
      return;
    }
    const nextNum = String(projects.length + 1).padStart(2, '0');
    setEditingProject(null);
    setProjKode(`PCRA-${metadata.tahun}-${nextNum}`);
    setProjNama('');
    setProjLokasi('');
    setProjKontraktor('');
    setProjPic('FMSGA · PPI · HSE');
    setProjPeriode(`Triwulan I ${metadata.tahun}`);
    setProjTipe('Tipe C');
    setProjPasien('Sangat Tinggi');
    setProjStatus('Perencanaan');
    setProjError(null);
    setProjectModalOpen(true);
  };

  const openEditProjectModal = () => {
    if (!isAdmin) {
      onRequireAdmin();
      return;
    }
    if (!activeProject) return;
    setEditingProject(activeProject);
    setProjKode(activeProject.kode);
    setProjNama(activeProject.namaProyek);
    setProjLokasi(activeProject.lokasi);
    setProjKontraktor(activeProject.kontraktor);
    setProjPic(activeProject.pic);
    setProjPeriode(activeProject.periode);
    setProjTipe(activeProject.tipeKonstruksi);
    setProjPasien(activeProject.kelompokPasien);
    setProjStatus(activeProject.status);
    setProjError(null);
    setProjectModalOpen(true);
  };

  const handleSaveProjectInfo = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = projNama.trim();
    if (!cleanName) {
      setProjError('Nama pekerjaan / proyek PCRA wajib diisi.');
      return;
    }
    const norm = normalizeTextForDuplicate(cleanName);
    const dup = projects.find(
      (p) => p.id !== editingProject?.id && normalizeTextForDuplicate(p.namaProyek) === norm
    );
    if (dup) {
      setProjError('Proyek PCRA dengan nama yang sama sudah terdaftar.');
      return;
    }

    const nextId = editingProject?.id || `pcra-${Date.now()}`;
    const updatedProject: PcraProjectRow = {
      id: nextId,
      kode: projKode.trim() || `PCRA-${metadata.tahun}-${projects.length + 1}`,
      namaProyek: cleanName,
      lokasi: projLokasi.trim() || 'Mayapada Hospital Kuningan',
      kontraktor: projKontraktor.trim() || 'Kontraktor Terdaftar',
      pic: projPic.trim() || 'FMSGA · PPI · HSE',
      periode: projPeriode.trim() || metadata.tahun,
      tipeKonstruksi: projTipe,
      kelompokPasien: projPasien,
      status: projStatus,
      items: editingProject?.items ?? [],
    };
    onSaveProject(updatedProject);
    setSelectedProjectId(nextId);
    setProjectModalOpen(false);
  };

  /* ======================== ITEM HANDLERS ======================== */

  const openAddItemModal = () => {
    if (!isAdmin) {
      onRequireAdmin();
      return;
    }
    if (!activeProject) {
      openAddProjectModal();
      return;
    }
    setEditingItem(null);
    setFormPemeriksaan(FORM_PEMERIKSAAN_PRESETS[0]);
    setCustomFormPemeriksaan('');
    setIdentifikasiBahaya('');
    setKonsekuensiDampak('');
    setDampakAwal(3);
    setProbabilitasAwal(4);
    setJenisPengendali('Rekayasa Teknik (Engineering Control), Administrasi, APD');
    setLangkahPerbaikan('');
    setDampakSetelah(0);
    setProbabilitasSetelah(0);
    setItemPic(activeProject.pic || 'FMSGA, PPI, HSE');
    setTanggalPenyelesaian(activeProject.periode || metadata.tahun);
    setItemStatus('Open');
    setItemError(null);
    setItemModalOpen(true);
  };

  const openEditItemModal = (item: PcraAssessmentItem) => {
    if (!isAdmin) {
      onRequireAdmin();
      return;
    }
    setEditingItem(item);
    if (FORM_PEMERIKSAAN_PRESETS.includes(item.formPemeriksaan)) {
      setFormPemeriksaan(item.formPemeriksaan);
      setCustomFormPemeriksaan('');
    } else {
      setFormPemeriksaan('__CUSTOM__');
      setCustomFormPemeriksaan(item.formPemeriksaan);
    }
    setIdentifikasiBahaya(item.identifikasiBahaya);
    setKonsekuensiDampak(item.konsekuensiDampak);
    setDampakAwal(item.dampakAwal);
    setProbabilitasAwal(item.probabilitasAwal);
    setJenisPengendali(item.jenisPengendali);
    setLangkahPerbaikan(item.langkahPerbaikan);
    setDampakSetelah(item.dampakSetelah);
    setProbabilitasSetelah(item.probabilitasSetelah);
    setItemPic(item.pic);
    setTanggalPenyelesaian(item.tanggalPenyelesaian);
    setItemStatus(item.status);
    setItemError(null);
    setItemModalOpen(true);
  };

  const handleSaveItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject) return;

    const finalForm =
      formPemeriksaan === '__CUSTOM__' ? customFormPemeriksaan.trim() : formPemeriksaan.trim();
    const cleanBahaya = identifikasiBahaya.trim();
    if (!finalForm) {
      setItemError('Form Pemeriksaan wajib diisi.');
      return;
    }
    if (!cleanBahaya) {
      setItemError('Identifikasi Bahaya wajib diisi.');
      return;
    }

    const normForm = normalizeTextForDuplicate(finalForm);
    const normBahaya = normalizeTextForDuplicate(cleanBahaya);
    const dup = activeItems.find(
      (it) =>
        it.id !== editingItem?.id &&
        normalizeTextForDuplicate(it.formPemeriksaan) === normForm &&
        normalizeTextForDuplicate(it.identifikasiBahaya) === normBahaya
    );
    if (dup) {
      setItemError('Isian Identifikasi Bahaya yang sama pada Form Pemeriksaan tersebut sudah ada.');
      return;
    }

    const savedItem: PcraAssessmentItem = {
      id: editingItem?.id || `pcra-item-${Date.now()}`,
      formPemeriksaan: finalForm,
      identifikasiBahaya: cleanBahaya,
      konsekuensiDampak: konsekuensiDampak.trim(),
      dampakAwal,
      probabilitasAwal,
      jenisPengendali: jenisPengendali.trim() || 'Rekayasa Teknik (Engineering Control), Administrasi, APD',
      langkahPerbaikan: langkahPerbaikan.trim(),
      // Penilaian Setelah Perbaikan (Residual) strictly belongs to PSQRM: preserve existing or 0
      dampakSetelah: editingItem ? editingItem.dampakSetelah : 0,
      probabilitasSetelah: editingItem ? editingItem.probabilitasSetelah : 0,
      pic: itemPic.trim() || activeProject.pic || 'FMSGA · HSE',
      tanggalPenyelesaian: tanggalPenyelesaian.trim() || activeProject.periode || metadata.tahun,
      status: itemStatus,
    };

    const nextItems = editingItem
      ? activeItems.map((it) => (it.id === editingItem.id ? savedItem : it))
      : [...activeItems, savedItem];

    onSaveProject({
      ...activeProject,
      items: nextItems,
    });
    setItemModalOpen(false);
  };

  const openResidualModal = (item: PcraAssessmentItem) => {
    if (!isPsqrm) {
      onRequireAdmin();
      return;
    }
    setResidualModalItem(item);
    setResidualDampakDraft(item.dampakSetelah);
    setResidualProbDraft(item.probabilitasSetelah);
  };

  const handleSaveResidualModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPsqrm || !activeProject || !residualModalItem) return;
    onUpdateResidual?.(activeProject.id, residualModalItem.id, {
      dampakSetelah: residualDampakDraft,
      probabilitasSetelah: residualProbDraft,
    });
    setResidualModalItem(null);
  };

  const handleDeleteItem = (itemId: string) => {
    if (!isAdmin) {
      onRequireAdmin();
      return;
    }
    if (!activeProject) return;
    onSaveProject({
      ...activeProject,
      items: activeItems.filter((it) => it.id !== itemId),
    });
  };

  const togglePengendaliTag = (tag: string) => {
    const parts = jenisPengendali
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.some((p) => p.toLowerCase() === tag.toLowerCase())) {
      setJenisPengendali(parts.filter((p) => p.toLowerCase() !== tag.toLowerCase()).join(', '));
    } else {
      setJenisPengendali([...parts, tag].join(', '));
    }
  };

  const mdCol = printOnlyMode || showAllColsMobile ? '' : 'hidden md:table-cell print:table-cell';
  const lgCol = printOnlyMode || showAllColsMobile ? '' : 'hidden lg:table-cell print:table-cell';
  const xlCol = printOnlyMode || showAllColsMobile ? '' : 'hidden xl:table-cell print:table-cell';

  const previewRAwal = dampakAwal * probabilitasAwal;
  const previewRSetelah =
    dampakSetelah >= 1 && probabilitasSetelah >= 1 ? dampakSetelah * probabilitasSetelah : null;
  const previewResidualModalScore =
    residualDampakDraft >= 1 && residualProbDraft >= 1
      ? residualDampakDraft * residualProbDraft
      : null;
  const previewProjClass = computePcraClass(projTipe, projPasien);
  const showActionCol = !printOnlyMode && (isAdmin || isPsqrm);

  return (
    <div className="space-y-4 animate-ios-in">
      <SheetDocumentHeader
        title={`IDENTIFIKASI RISIKO PRE CONSTRUCTION RISK ASSESSMENT (PCRA) TAHUN ${metadata.tahun}`}
        metadata={metadata}
        rightExtra={
          !printOnlyMode && (
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin ? (
                <button
                  type="button"
                  onClick={openAddItemModal}
                  className="no-print inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] hover:opacity-95 text-white text-xs font-semibold shadow-sm transition-opacity cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Tambah Risiko PCRA</span>
                </button>
              ) : isPsqrm ? (
                <div className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ECFDF3] border border-[#86EFAC] text-xs font-semibold text-[#15803D] whitespace-nowrap">
                  <ClipboardCheck className="w-3.5 h-3.5 text-[#009E49]" />
                  <span>Evaluasi Residual (PSQRM)</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onRequireAdmin}
                  className="no-print inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/80 border border-slate-200 text-xs font-medium text-slate-600 hover:text-[#003B63] cursor-pointer whitespace-nowrap"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Mode Lihat Saja</span>
                </button>
              )}
            </div>
          )
        }
      />

      {/* Project Header Banner (Matches Screenshot Sub-header + Multi-Project Switcher) */}
      <div className="liquid-glass p-4 space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              {projects.length > 1 && !printOnlyMode ? (
                <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <Building2 className="w-3.5 h-3.5 text-[#005A9C]" />
                  <span>Proyek:</span>
                  <select
                    value={activeProject?.id ?? ''}
                    onChange={(e) => {
                      setSelectedProjectId(e.target.value);
                      setFilterForm('ALL');
                      setFilterStatus('ALL');
                      setFilterLevel('ALL');
                      setColFilters(EMPTY_PCRA_FILTERS);
                    }}
                    className="px-2.5 py-1 rounded-xl border border-[#C6DCEB] bg-white text-xs font-bold text-[#003B63] max-w-md focus:outline-none focus:border-[#005A9C]"
                  >
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.kode} — {p.namaProyek}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}
              <h2 className="text-sm font-bold text-[#003B63] leading-snug">
                {activeProject ? activeProject.namaProyek : 'Belum ada proyek PCRA terdaftar'}
              </h2>
            </div>

            {activeProject && (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
                <span>
                  Kontraktor: <strong className="text-slate-800">{activeProject.kontraktor}</strong>
                </span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>
                  Pelaksanaan: <strong className="text-slate-800">{activeProject.periode}</strong>
                </span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>
                  {activeProject.tipeKonstruksi}, Risiko {activeProject.kelompokPasien}
                </span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${getClassBadgeStyle(
                    activeClass
                  )}`}
                >
                  ICRA {activeClass}
                </span>
              </div>
            )}
          </div>

          {!printOnlyMode && isAdmin && (
            <div className="no-print flex flex-wrap items-center gap-1.5 shrink-0">
              {activeProject && (
                <button
                  type="button"
                  onClick={openEditProjectModal}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/85 hover:bg-white border border-[#C6DCEB] text-xs font-semibold text-[#003B63] cursor-pointer whitespace-nowrap"
                >
                  <Settings2 className="w-3.5 h-3.5 text-[#005A9C]" />
                  <span>Edit Info Proyek</span>
                </button>
              )}
              <button
                type="button"
                onClick={openAddProjectModal}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/85 hover:bg-white border border-[#C6DCEB] text-xs font-semibold text-[#005A9C] cursor-pointer whitespace-nowrap"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>Proyek Baru</span>
              </button>
              {activeProject && (
                <button
                  type="button"
                  onClick={() => setDeleteConfirmOpen(true)}
                  title="Hapus proyek PCRA aktif"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/85 hover:bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-600 cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Hapus Proyek</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Filter Bar — Identical ergonomic structure to Risk Assessment All */}
      {!printOnlyMode && (
        <div className="no-print liquid-glass p-3.5 space-y-3">
          <div className="toolbar-mobile flex flex-wrap items-center justify-between gap-2.5">
            <div className="toolbar-controls flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <div className="relative flex-1 min-w-[200px] max-w-xs">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Cari bahaya, dampak, perbaikan, atau PIC..."
                  className="w-full pl-8 pr-8 py-2 text-xs rounded-xl border border-[#C6DCEB] bg-white/90 focus:bg-white focus:outline-none focus:border-[#005A9C]"
                />
                {searchText && (
                  <button
                    type="button"
                    onClick={() => setSearchText('')}
                    aria-label="Hapus pencarian"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <span>Form:</span>
                <select
                  value={filterForm}
                  onChange={(e) => setFilterForm(e.target.value)}
                  aria-label="Filter Form Pemeriksaan PCRA"
                  className="px-2.5 py-2 text-xs font-semibold rounded-xl border border-[#C6DCEB] bg-white/90 text-slate-700 focus:outline-none focus:border-[#005A9C] max-w-[220px]"
                >
                  <option value="ALL">Semua</option>
                  {formOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </label>

              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <span>Status:</span>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as PcraItemStatus | 'ALL')}
                  aria-label="Filter Status PCRA"
                  className="px-2.5 py-2 text-xs font-semibold rounded-xl border border-[#C6DCEB] bg-white/90 text-slate-700 focus:outline-none focus:border-[#005A9C]"
                >
                  <option value="ALL">Semua</option>
                  {ITEM_STATUS_LIST.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>

              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchText('');
                    setFilterForm('ALL');
                    setFilterStatus('ALL');
                    setFilterLevel('ALL');
                    setColFilters(EMPTY_PCRA_FILTERS);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl bg-white/80 hover:bg-white border border-[#C6DCEB] text-xs font-semibold text-[#005A9C] hover:text-[#003B63] cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>
                    Reset{activeColFilterCount > 0 ? ` · ${activeColFilterCount} Kolom` : ''}
                  </span>
                </button>
              )}
            </div>

            <div className="toolbar-actions flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowAllColsMobile((v) => !v)}
                className="xl:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/85 hover:bg-white border border-[#C6DCEB] text-xs font-semibold text-[#003B63] whitespace-nowrap cursor-pointer"
              >
                <Columns3 className="w-3.5 h-3.5 text-[#005A9C]" />
                <span>{showAllColsMobile ? 'Mode Ringkas' : 'Semua Kolom'}</span>
              </button>
              <span className="text-xs text-slate-500 font-mono tabular-nums whitespace-nowrap">
                {filteredItems.length} / {activeItems.length} Item
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-white/75">
            <RiskLevelFilterPills
              value={filterLevel}
              onChange={setFilterLevel}
              counts={levelCounts}
            />
            <span className="text-[11px] text-slate-500">
              Penilaian Resiko: D (Dampak) × P (Probabilitas) = R (Risiko)
            </span>
          </div>
        </div>
      )}

      {/* Main PCRA Table — Exact Excel Screenshot Columns + Risk Assessment All Sticky/Filter Ergonomics */}
      <div className="liquid-glass overflow-hidden">
        <div className={`${printOnlyMode ? '' : 'max-h-[72vh] overflow-auto ehs-scroll'}`}>
          <table className="w-full border-collapse">
            <thead className="sticky top-0 z-20">
              <tr className="bg-[#003B63] text-white text-[11px] tracking-wide">
                <th
                  rowSpan={2}
                  className="px-2.5 py-2.5 text-center align-middle font-bold border border-[#002D4C] w-[44px] min-w-[44px] max-w-[44px] sticky left-0 z-30 bg-[#003B63] sticky-col-print-reset"
                >
                  No
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 text-center align-middle font-bold border border-[#002D4C] w-[160px] min-w-[160px] max-w-[180px] sticky left-[44px] z-30 bg-[#003B63] sticky-col-divider sticky-col-print-reset"
                >
                  Form Pemeriksaan
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 text-center align-middle font-bold border border-[#002D4C] min-w-[230px] max-w-[280px]"
                >
                  Identifikasi Bahaya
                </th>
                <th
                  rowSpan={2}
                  className={`${lgCol} px-3 py-2.5 text-center align-middle font-bold border border-[#002D4C] min-w-[210px] max-w-[260px]`}
                >
                  Konsekuensi / Dampak
                </th>
                <th
                  colSpan={3}
                  className="px-2 py-2 text-center align-middle font-bold border border-[#002D4C] bg-[#005A9C]"
                >
                  Penilaian Resiko
                </th>
                <th
                  rowSpan={2}
                  className={`${xlCol} px-3 py-2.5 text-center align-middle font-bold border border-[#002D4C] min-w-[155px] max-w-[185px]`}
                >
                  Jenis Pengendali
                </th>
                <th
                  rowSpan={2}
                  className={`${mdCol} px-3 py-2.5 text-center align-middle font-bold border border-[#002D4C] min-w-[260px] max-w-[330px]`}
                >
                  Langkah Perbaikan
                </th>
                <th
                  colSpan={3}
                  className="px-2 py-2 text-center align-middle font-bold border border-[#002D4C] bg-[#007A3D]"
                >
                  Setelah Perbaikan
                </th>
                <th
                  rowSpan={2}
                  className={`${lgCol} px-3 py-2.5 text-center align-middle font-bold border border-[#002D4C] min-w-[160px] max-w-[200px]`}
                >
                  PIC
                </th>
                <th
                  rowSpan={2}
                  className={`${xlCol} px-3 py-2.5 text-center align-middle font-bold border border-[#002D4C] min-w-[115px] whitespace-nowrap`}
                >
                  Tanggal Penyelesaian
                </th>
                <th
                  rowSpan={2}
                  className="px-3 py-2.5 text-center align-middle font-bold border border-[#002D4C] min-w-[115px] whitespace-nowrap"
                >
                  Status
                </th>
                {showActionCol && (
                  <th
                    rowSpan={2}
                    className="no-print px-2.5 py-2.5 text-center align-middle font-bold border border-[#002D4C] w-[86px] min-w-[86px]"
                  >
                    {isPsqrm ? 'Residual' : 'Aksi'}
                  </th>
                )}
              </tr>
              <tr className="text-white text-[10.5px] tracking-wide">
                <th className="px-2 py-1.5 text-center align-middle font-bold border border-[#002D4C] bg-[#004A80] w-[46px] min-w-[46px]">
                  D
                </th>
                <th className="px-2 py-1.5 text-center align-middle font-bold border border-[#002D4C] bg-[#004A80] w-[46px] min-w-[46px]">
                  P
                </th>
                <th className="px-2 py-1.5 text-center align-middle font-bold border border-[#002D4C] bg-[#004A80] w-[72px] min-w-[72px]">
                  R
                </th>
                <th className="px-2 py-1.5 text-center align-middle font-bold border border-[#007A3D] bg-[#009E49] w-[46px] min-w-[46px]">
                  D
                </th>
                <th className="px-2 py-1.5 text-center align-middle font-bold border border-[#007A3D] bg-[#009E49] w-[46px] min-w-[46px]">
                  P
                </th>
                <th className="px-2 py-1.5 text-center align-middle font-bold border border-[#007A3D] bg-[#009E49] w-[72px] min-w-[72px]">
                  R
                </th>
              </tr>

              {/* Independent Per-Column Filter Row */}
              {!printOnlyMode && (
                <tr className="no-print bg-[#EBF4FA] text-slate-700">
                  <th className="p-1.5 border border-[#C6DCEB] sticky left-0 z-30 bg-[#EBF4FA] sticky-col-print-reset">
                    <ColumnFilterInput
                      value={colFilters.no}
                      onChange={(v) => setColFilter('no', v)}
                      placeholder="No"
                      ariaLabel="Filter kolom No PCRA"
                      align="center"
                    />
                  </th>
                  <th className="p-1.5 border border-[#C6DCEB] sticky left-[44px] z-30 bg-[#EBF4FA] sticky-col-divider sticky-col-print-reset">
                    <ColumnFilterInput
                      value={colFilters.formPemeriksaan}
                      onChange={(v) => setColFilter('formPemeriksaan', v)}
                      placeholder="Form..."
                      ariaLabel="Filter kolom Form Pemeriksaan PCRA"
                    />
                  </th>
                  <th className="p-1.5 border border-[#C6DCEB]">
                    <ColumnFilterInput
                      value={colFilters.identifikasiBahaya}
                      onChange={(v) => setColFilter('identifikasiBahaya', v)}
                      placeholder="Bahaya..."
                      ariaLabel="Filter kolom Identifikasi Bahaya PCRA"
                    />
                  </th>
                  <th className={`${lgCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.konsekuensiDampak}
                      onChange={(v) => setColFilter('konsekuensiDampak', v)}
                      placeholder="Dampak..."
                      ariaLabel="Filter kolom Konsekuensi Dampak PCRA"
                    />
                  </th>
                  <th className="p-1 border border-[#C6DCEB]">
                    <ColumnFilterInput
                      value={colFilters.dAwal}
                      onChange={(v) => setColFilter('dAwal', v)}
                      placeholder="D"
                      ariaLabel="Filter kolom D Awal PCRA"
                      align="center"
                    />
                  </th>
                  <th className="p-1 border border-[#C6DCEB]">
                    <ColumnFilterInput
                      value={colFilters.pAwal}
                      onChange={(v) => setColFilter('pAwal', v)}
                      placeholder="P"
                      ariaLabel="Filter kolom P Awal PCRA"
                      align="center"
                    />
                  </th>
                  <th className="p-1 border border-[#C6DCEB]">
                    <ColumnFilterInput
                      value={colFilters.rAwal}
                      onChange={(v) => setColFilter('rAwal', v)}
                      placeholder="R"
                      ariaLabel="Filter kolom R Awal PCRA"
                      align="center"
                    />
                  </th>
                  <th className={`${xlCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.jenisPengendali}
                      onChange={(v) => setColFilter('jenisPengendali', v)}
                      placeholder="Pengendali..."
                      ariaLabel="Filter kolom Jenis Pengendali PCRA"
                    />
                  </th>
                  <th className={`${mdCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.langkahPerbaikan}
                      onChange={(v) => setColFilter('langkahPerbaikan', v)}
                      placeholder="Langkah perbaikan..."
                      ariaLabel="Filter kolom Langkah Perbaikan PCRA"
                    />
                  </th>
                  <th className="p-1 border border-[#C6DCEB]">
                    <ColumnFilterInput
                      value={colFilters.dSetelah}
                      onChange={(v) => setColFilter('dSetelah', v)}
                      placeholder="D"
                      ariaLabel="Filter kolom D Setelah Perbaikan PCRA"
                      align="center"
                    />
                  </th>
                  <th className="p-1 border border-[#C6DCEB]">
                    <ColumnFilterInput
                      value={colFilters.pSetelah}
                      onChange={(v) => setColFilter('pSetelah', v)}
                      placeholder="P"
                      ariaLabel="Filter kolom P Setelah Perbaikan PCRA"
                      align="center"
                    />
                  </th>
                  <th className="p-1 border border-[#C6DCEB]">
                    <ColumnFilterInput
                      value={colFilters.rSetelah}
                      onChange={(v) => setColFilter('rSetelah', v)}
                      placeholder="R"
                      ariaLabel="Filter kolom R Setelah Perbaikan PCRA"
                      align="center"
                    />
                  </th>
                  <th className={`${lgCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.pic}
                      onChange={(v) => setColFilter('pic', v)}
                      placeholder="PIC..."
                      ariaLabel="Filter kolom PIC PCRA"
                    />
                  </th>
                  <th className={`${xlCol} p-1.5 border border-[#C6DCEB]`}>
                    <ColumnFilterInput
                      value={colFilters.tanggalPenyelesaian}
                      onChange={(v) => setColFilter('tanggalPenyelesaian', v)}
                      placeholder="Tanggal..."
                      ariaLabel="Filter kolom Tanggal Penyelesaian PCRA"
                      align="center"
                    />
                  </th>
                  <th className="p-1.5 border border-[#C6DCEB]">
                    <ColumnFilterInput
                      value={colFilters.status}
                      onChange={(v) => setColFilter('status', v)}
                      placeholder="Status..."
                      ariaLabel="Filter kolom Status PCRA"
                      align="center"
                    />
                  </th>
                  {showActionCol && <th className="no-print p-1.5 border border-[#C6DCEB]" />}
                </tr>
              )}
            </thead>
            <tbody>
              {filteredItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={showActionCol ? 16 : 15}
                    className="px-6 py-10 text-center text-xs text-slate-500 bg-white/75"
                  >
                    Belum ada baris identifikasi risiko PCRA yang sesuai filter.
                  </td>
                </tr>
              ) : (
                filteredItems.map(({ item, rowNo }, idx) => {
                  const isOdd = idx % 2 === 1;
                  const rowBg = isOdd ? 'bg-[#F2F8FC]/90' : 'bg-white/95';
                  const stickyCellBg = isOdd ? 'bg-[#F2F8FC]' : 'bg-white';
                  const rAwal = item.dampakAwal * item.probabilitasAwal;
                  const rSetelah =
                    item.dampakSetelah >= 1 && item.probabilitasSetelah >= 1
                      ? item.dampakSetelah * item.probabilitasSetelah
                      : null;

                  return (
                    <tr
                      key={item.id}
                      className={`${rowBg} hover:bg-[#E6F3FB] transition-colors group`}
                    >
                      <td
                        className={`px-2.5 py-2.5 text-center align-top font-mono text-xs font-bold text-[#003B63] border border-slate-200/90 tabular-nums sticky left-0 z-10 ${stickyCellBg} group-hover:bg-[#E6F3FB] sticky-col-print-reset`}
                      >
                        {rowNo}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-left align-top text-xs font-bold text-[#003B63] leading-snug border border-slate-200/90 sticky left-[44px] z-10 ${stickyCellBg} group-hover:bg-[#E6F3FB] sticky-col-divider sticky-col-print-reset`}
                      >
                        {item.formPemeriksaan}
                      </td>
                      <td className="px-3 py-2.5 text-left align-top text-[12.5px] leading-relaxed text-slate-900 border border-slate-200/90 whitespace-pre-line">
                        {item.identifikasiBahaya}
                      </td>
                      <td
                        className={`${lgCol} px-3 py-2.5 text-left align-top text-[12.5px] leading-relaxed text-slate-700 border border-slate-200/90 whitespace-pre-line`}
                      >
                        {item.konsekuensiDampak || '—'}
                      </td>
                      <td className="px-2 py-2.5 text-center align-middle font-mono text-xs font-bold text-[#003B63] border border-slate-200/90 tabular-nums">
                        {item.dampakAwal}
                      </td>
                      <td className="px-2 py-2.5 text-center align-middle font-mono text-xs font-bold text-[#003B63] border border-slate-200/90 tabular-nums">
                        {item.probabilitasAwal}
                      </td>
                      <td className="px-2 py-2.5 text-center align-middle border border-slate-200/90">
                        <RiskScoreCell score={rAwal} compact />
                      </td>
                      <td
                        className={`${xlCol} px-3 py-2.5 text-center align-middle text-xs text-slate-700 leading-snug border border-slate-200/90`}
                      >
                        {item.jenisPengendali || '—'}
                      </td>
                      <td
                        className={`${mdCol} px-3 py-2.5 text-left align-top text-[12.5px] leading-relaxed text-slate-800 border border-slate-200/90 whitespace-pre-line`}
                      >
                        {item.langkahPerbaikan || '—'}
                      </td>
                      <td className="px-1.5 py-2 text-center align-middle font-mono text-xs font-bold text-[#007A3D] border border-slate-200/90 tabular-nums">
                        {isPsqrm && !printOnlyMode && activeProject ? (
                          <select
                            aria-label={`Dampak Setelah Perbaikan (Residual) untuk ${item.formPemeriksaan}`}
                            value={item.dampakSetelah}
                            onChange={(e) =>
                              onUpdateResidual?.(activeProject.id, item.id, {
                                dampakSetelah: Number(e.target.value) as EvalRatingScale,
                              })
                            }
                            className="w-12 px-1 py-1 rounded-lg border border-[#86EFAC] bg-[#ECFDF3] text-[#007A3D] font-mono text-xs font-bold text-center focus:outline-none focus:border-[#009E49] cursor-pointer"
                          >
                            <option value={0}>—</option>
                            <option value={1}>1</option>
                            <option value={2}>2</option>
                            <option value={3}>3</option>
                            <option value={4}>4</option>
                            <option value={5}>5</option>
                          </select>
                        ) : (
                          <span>{item.dampakSetelah >= 1 ? item.dampakSetelah : '—'}</span>
                        )}
                      </td>
                      <td className="px-1.5 py-2 text-center align-middle font-mono text-xs font-bold text-[#007A3D] border border-slate-200/90 tabular-nums">
                        {isPsqrm && !printOnlyMode && activeProject ? (
                          <select
                            aria-label={`Probabilitas Setelah Perbaikan (Residual) untuk ${item.formPemeriksaan}`}
                            value={item.probabilitasSetelah}
                            onChange={(e) =>
                              onUpdateResidual?.(activeProject.id, item.id, {
                                probabilitasSetelah: Number(e.target.value) as EvalRatingScale,
                              })
                            }
                            className="w-12 px-1 py-1 rounded-lg border border-[#86EFAC] bg-[#ECFDF3] text-[#007A3D] font-mono text-xs font-bold text-center focus:outline-none focus:border-[#009E49] cursor-pointer"
                          >
                            <option value={0}>—</option>
                            <option value={1}>1</option>
                            <option value={2}>2</option>
                            <option value={3}>3</option>
                            <option value={4}>4</option>
                            <option value={5}>5</option>
                          </select>
                        ) : (
                          <span>{item.probabilitasSetelah >= 1 ? item.probabilitasSetelah : '—'}</span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-center align-middle border border-slate-200/90">
                        <RiskScoreCell score={rSetelah} compact />
                      </td>
                      <td
                        className={`${lgCol} px-3 py-2.5 text-left align-middle text-xs text-slate-700 leading-snug border border-slate-200/90 whitespace-pre-line`}
                      >
                        {item.pic || '—'}
                      </td>
                      <td
                        className={`${xlCol} px-3 py-2.5 text-center align-middle text-xs font-medium text-slate-700 border border-slate-200/90 whitespace-nowrap`}
                      >
                        {item.tanggalPenyelesaian || '—'}
                      </td>
                      <td className="px-2.5 py-2.5 text-center align-middle border border-slate-200/90">
                        <span
                          className={`inline-flex items-center justify-center rounded-lg border px-2 py-1 text-[11px] font-bold whitespace-nowrap ${getItemStatusStyle(
                            item.status
                          )}`}
                        >
                          {item.status}
                        </span>
                      </td>
                      {showActionCol && (
                        <td className="no-print px-2 py-2.5 text-center align-middle border border-slate-200/90">
                          {isAdmin ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditItemModal(item)}
                                title="Edit item PCRA"
                                className="p-1.5 rounded-lg text-[#005A9C] hover:bg-[#005A9C]/10 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteItem(item.id)}
                                title="Hapus item PCRA"
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openResidualModal(item)}
                              title="Isi Penilaian Setelah Perbaikan (Residual) · D × P = R"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#ECFDF3] hover:bg-[#009E49] text-[#007A3D] hover:text-white border border-[#86EFAC] text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                            >
                              <ClipboardCheck className="w-3.5 h-3.5" />
                              <span>Nilai</span>
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Item PCRA Modal (Structured like Risk Assessment All Editor Modal) */}
      {deleteConfirmOpen && activeProject && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <span className="inline-flex p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-600">
                <AlertTriangle className="w-5 h-5" />
              </span>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">Hapus proyek PCRA ini?</h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Proyek <strong className="text-slate-900">“{activeProject.namaProyek}”</strong> beserta
                  seluruh {activeProject.items?.length ?? 0} baris identifikasi risiko PCRA di dalamnya akan
                  terhapus permanen dan tidak dapat dikembalikan.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmOpen(false)}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  const nextProj = projects.find((p) => p.id !== activeProject.id);
                  onDeleteProject(activeProject.id);
                  setSelectedProjectId(nextProj?.id ?? '');
                  setDeleteConfirmOpen(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Ya, Hapus Permanen</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {itemModalOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#003B63]/35 backdrop-blur-sm flex items-center justify-center p-4 animate-ios-in"
          role="dialog"
          aria-modal="true"
        >
          <div className="fixed inset-0" aria-hidden="true" onClick={() => setItemModalOpen(false)} />
          <div className="relative z-10 w-full max-w-4xl liquid-glass-strong overflow-hidden max-h-[92vh] flex flex-col">
            <div className="h-1.5 mayapada-accent-bar shrink-0" />
            <div className="px-6 py-4 border-b border-slate-200/75 flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-base font-bold text-[#003B63]">
                  {editingItem ? 'Edit Identifikasi Risiko PCRA' : 'Tambah Identifikasi Risiko PCRA'}
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5 truncate max-w-2xl">
                  {activeProject?.namaProyek}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setItemModalOpen(false)}
                aria-label="Tutup modal PCRA"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveItem}
              className="p-6 space-y-4 overflow-y-auto ehs-scroll text-xs"
            >
              {itemError && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 border border-rose-300 px-3.5 py-2.5 flex items-start gap-2 text-rose-800 font-semibold"
                >
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{itemError}</span>
                </div>
              )}

              {/* Form Pemeriksaan & Status */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="sm:col-span-2 block">
                  <span className="font-semibold text-slate-700">FORM PEMERIKSAAN *</span>
                  <select
                    value={formPemeriksaan}
                    onChange={(e) => {
                      setFormPemeriksaan(e.target.value);
                      setItemError(null);
                    }}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
                  >
                    {FORM_PEMERIKSAAN_PRESETS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                    <option value="__CUSTOM__">Lainnya (ketik manual)...</option>
                  </select>
                  {formPemeriksaan === '__CUSTOM__' && (
                    <input
                      type="text"
                      required
                      value={customFormPemeriksaan}
                      onChange={(e) => setCustomFormPemeriksaan(e.target.value)}
                      placeholder="Tulis nama Form Pemeriksaan..."
                      className="mt-2 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
                    />
                  )}
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">STATUS</span>
                  <select
                    value={itemStatus}
                    onChange={(e) => setItemStatus(e.target.value as PcraItemStatus)}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white font-semibold focus:outline-none focus:border-[#005A9C]"
                  >
                    {ITEM_STATUS_LIST.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Identifikasi Bahaya & Konsekuensi/Dampak */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="block">
                  <span className="font-semibold text-slate-700">
                    IDENTIFIKASI BAHAYA · Daftar Bernomor *
                  </span>
                  <textarea
                    required
                    rows={4}
                    value={identifikasiBahaya}
                    onChange={(e) => {
                      setIdentifikasiBahaya(e.target.value);
                      setItemError(null);
                    }}
                    placeholder={
                      '1. Sebaran partikulat debu konstruksi dari pembongkaran partisi...\n2. Potensi masuknya debu ke saluran ventilasi HVAC...'
                    }
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">
                    KONSEKUENSI / DAMPAK · Daftar Bernomor
                  </span>
                  <textarea
                    rows={4}
                    value={konsekuensiDampak}
                    onChange={(e) => setKonsekuensiDampak(e.target.value)}
                    placeholder={
                      '1. Penurunan kualitas udara ruangan melebihi NAB debu...\n2. Gangguan kesehatan pernapasan dan kontaminasi area steril...'
                    }
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
                  />
                </label>
              </div>

              {/* Penilaian Resiko Awal (D x P = R) */}
              <div className="liquid-glass-inner p-4 space-y-2.5">
                <div className="font-bold text-[#003B63]">
                  Penilaian Resiko Awal · D (Dampak) × P (Probabilitas) = R (Risiko)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                  <label className="block">
                    <span className="font-semibold text-slate-700">D · DAMPAK (1–5)</span>
                    <select
                      value={dampakAwal}
                      onChange={(e) => setDampakAwal(Number(e.target.value) as RatingScale)}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white font-semibold"
                    >
                      {SEVERITY_CRITERIA.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="font-semibold text-slate-700">P · PROBABILITAS (1–5)</span>
                    <select
                      value={probabilitasAwal}
                      onChange={(e) => setProbabilitasAwal(Number(e.target.value) as RatingScale)}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white font-semibold"
                    >
                      {LIKELIHOOD_CRITERIA.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-white border border-slate-200/80">
                    <div>
                      <div className="text-[10.5px] font-semibold text-slate-500">SKOR AWAL (R)</div>
                      <div className="text-[11px] text-slate-600">
                        Tingkat: <strong>{getRiskLevel(previewRAwal)}</strong>
                      </div>
                    </div>
                    <RiskScoreCell score={previewRAwal} />
                  </div>
                </div>
              </div>

              {/* Jenis Pengendali & Langkah Perbaikan */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-5 space-y-1.5">
                  <label className="block">
                    <span className="font-semibold text-slate-700">JENIS PENGENDALI</span>
                    <textarea
                      rows={4}
                      value={jenisPengendali}
                      onChange={(e) => setJenisPengendali(e.target.value)}
                      placeholder="Rekayasa Teknik (Engineering Control), Administrasi, APD"
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
                    />
                  </label>
                  <div className="flex flex-wrap gap-1">
                    {PENGENDALI_PRESETS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => togglePengendaliTag(tag)}
                        className="px-2 py-0.5 rounded-lg bg-[#EBF5FC] hover:bg-[#005A9C] text-[#005A9C] hover:text-white border border-[#C6DCEB] text-[10px] font-semibold transition-colors cursor-pointer"
                      >
                        + {tag.split(' (')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="md:col-span-7 block">
                  <span className="font-semibold text-slate-700">
                    LANGKAH PERBAIKAN · Daftar Bernomor
                  </span>
                  <textarea
                    rows={5}
                    value={langkahPerbaikan}
                    onChange={(e) => setLangkahPerbaikan(e.target.value)}
                    placeholder={
                      '1. Mengisolasi/menjauhkan sistem HVAC di area kerja...\n2. Memasang penghalang debu plastik/terpal rapat...\n3. Menjaga tekanan negatif dengan HEPA filter...'
                    }
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
                  />
                </label>
              </div>

              {/* Setelah Perbaikan (Residual D x P = R) — Dikunci khusus Departemen PSQRM */}
              <div className="liquid-glass-inner p-4 border border-[#B8D9EE] bg-[#F2F8FC]/75 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-bold text-[#003B63]">
                    <Lock className="w-3.5 h-3.5 text-[#005A9C] shrink-0" />
                    <span>
                      Penilaian Setelah Perbaikan (Residual) · D × P = R (Khusus Departemen PSQRM)
                    </span>
                  </div>
                  <RiskScoreCell score={previewRSetelah} compact />
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Penilaian risiko setelah perbaikan (residual) merupakan ranah{' '}
                  <strong className="text-[#003B63]">Departemen PSQRM</strong>. Admin FMSGA tidak
                  diperkenankan mengisi atau mengubah skor residual sendiri; data penilaian residual
                  yang sudah diisi PSQRM akan tetap tersimpan aman saat data risiko disimpan.
                </p>
                {previewRSetelah !== null && (
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-700 font-mono">
                    <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200/80">
                      D Setelah: <strong>{dampakSetelah}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200/80">
                      P Setelah: <strong>{probabilitasSetelah}</strong>
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200/80 font-sans">
                      Tingkat Residual: <strong>{getRiskLevel(previewRSetelah)}</strong>
                    </span>
                  </div>
                )}
              </div>

              {/* PIC & Tanggal Penyelesaian */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="md:col-span-2 block">
                  <span className="font-semibold text-slate-700">PIC PENANGGUNG JAWAB</span>
                  <input
                    type="text"
                    value={itemPic}
                    onChange={(e) => setItemPic(e.target.value)}
                    placeholder="Contoh: Kontraktor, FMSGA, PPI, HSE"
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
                  />
                </label>

                <label className="block">
                  <span className="font-semibold text-slate-700">TANGGAL PENYELESAIAN</span>
                  <input
                    type="text"
                    value={tanggalPenyelesaian}
                    onChange={(e) => setTanggalPenyelesaian(e.target.value)}
                    placeholder={`Contoh: 14 - 23 Juli ${metadata.tahun}`}
                    className="mt-1 w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white focus:outline-none focus:border-[#005A9C]"
                  />
                </label>
              </div>

              <div className="pt-3 border-t border-slate-200/75 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setItemModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white font-semibold hover:opacity-95 shadow-sm cursor-pointer"
                >
                  Simpan Risiko PCRA
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Project Info Modal */}
      {projectModalOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#003B63]/35 backdrop-blur-sm flex items-center justify-center p-4 animate-ios-in"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0"
            aria-hidden="true"
            onClick={() => setProjectModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-2xl liquid-glass-strong overflow-hidden max-h-[90vh] flex flex-col">
            <div className="h-1.5 mayapada-accent-bar shrink-0" />
            <div className="px-5 py-3.5 border-b border-slate-200/75 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#003B63]">
                  {editingProject ? 'Edit Informasi Proyek PCRA' : 'Tambah Proyek PCRA Baru'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Klasifikasi ICRA Otomatis:{' '}
                  <strong className="text-[#003B63]">{previewProjClass}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProjectModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveProjectInfo}
              className="p-5 space-y-3.5 overflow-y-auto ehs-scroll text-xs"
            >
              {projError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {projError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block">
                  <span className="font-bold text-[#003B63]">Kode Proyek</span>
                  <input
                    type="text"
                    value={projKode}
                    onChange={(e) => setProjKode(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-white border border-[#C6DCEB] px-3 py-2 font-mono"
                  />
                </label>
                <label className="sm:col-span-2 block">
                  <span className="font-bold text-[#003B63]">Nama Pekerjaan / Proyek PCRA *</span>
                  <input
                    type="text"
                    required
                    value={projNama}
                    onChange={(e) => {
                      setProjNama(e.target.value);
                      setProjError(null);
                    }}
                    placeholder="Contoh: Pekerjaan Instalasi Mesin Autoclave & Renovasi Partisi CSSD"
                    className="mt-1 w-full rounded-xl bg-white border border-[#C6DCEB] px-3 py-2"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block">
                  <span className="font-bold text-[#003B63]">Kontraktor</span>
                  <input
                    type="text"
                    value={projKontraktor}
                    onChange={(e) => setProjKontraktor(e.target.value)}
                    placeholder="PT. Nusa Daya Engineering"
                    className="mt-1 w-full rounded-xl bg-white border border-[#C6DCEB] px-3 py-2"
                  />
                </label>
                <label className="block">
                  <span className="font-bold text-[#003B63]">Pelaksanaan</span>
                  <input
                    type="text"
                    value={projPeriode}
                    onChange={(e) => setProjPeriode(e.target.value)}
                    placeholder={`14 - 22 Juli ${metadata.tahun}`}
                    className="mt-1 w-full rounded-xl bg-white border border-[#C6DCEB] px-3 py-2"
                  />
                </label>
                <label className="block">
                  <span className="font-bold text-[#003B63]">Lokasi / Area</span>
                  <input
                    type="text"
                    value={projLokasi}
                    onChange={(e) => setProjLokasi(e.target.value)}
                    placeholder="Ruang CSSD"
                    className="mt-1 w-full rounded-xl bg-white border border-[#C6DCEB] px-3 py-2"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block">
                  <span className="font-bold text-[#003B63]">Tipe Konstruksi</span>
                  <select
                    value={projTipe}
                    onChange={(e) => setProjTipe(e.target.value as PcraConstructionType)}
                    className="mt-1 w-full rounded-xl bg-white border border-[#C6DCEB] px-3 py-2"
                  >
                    {CONSTRUCTION_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.value} — {t.desc}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="font-bold text-[#003B63]">Kelompok Risiko Pasien</span>
                  <select
                    value={projPasien}
                    onChange={(e) => setProjPasien(e.target.value as PcraPatientRiskGroup)}
                    className="mt-1 w-full rounded-xl bg-white border border-[#C6DCEB] px-3 py-2"
                  >
                    {PATIENT_RISK_GROUPS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.value} ({g.desc})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="font-bold text-[#003B63]">Status Proyek</span>
                  <select
                    value={projStatus}
                    onChange={(e) => setProjStatus(e.target.value as PcraStatus)}
                    className="mt-1 w-full rounded-xl bg-white border border-[#C6DCEB] px-3 py-2"
                  >
                    {PROJECT_STATUS_LIST.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setProjectModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white font-bold shadow-sm cursor-pointer"
                >
                  Simpan Proyek PCRA
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PSQRM Residual Evaluation Modal (Penilaian Setelah Perbaikan D x P = R) */}
      {residualModalItem && isPsqrm && (
        <div
          className="no-print fixed inset-0 z-50 bg-[#003B63]/35 backdrop-blur-sm flex items-center justify-center p-4 animate-ios-in"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0"
            aria-hidden="true"
            onClick={() => setResidualModalItem(null)}
          />
          <div className="relative z-10 w-full max-w-2xl liquid-glass-strong overflow-hidden max-h-[90vh] flex flex-col">
            <div className="h-1.5 mayapada-accent-bar shrink-0" />
            <div className="px-6 py-4 border-b border-slate-200/75 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-base font-bold text-[#003B63]">
                  Penilaian Setelah Perbaikan (Residual) · D × P = R
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                  Departemen PSQRM · {residualModalItem.formPemeriksaan}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResidualModalItem(null)}
                aria-label="Tutup modal penilaian residual PCRA"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveResidualModal}
              className="p-6 space-y-4 overflow-y-auto ehs-scroll text-xs"
            >
              {/* Ringkasan Risiko & Langkah Perbaikan (Read-Only) */}
              <div className="liquid-glass-inner p-3.5 space-y-2.5 bg-white/75">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#003B63]">
                    {residualModalItem.formPemeriksaan}
                  </span>
                  <div className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
                    <span>Risiko Awal:</span>
                    <span className="font-mono font-bold text-[#003B63]">
                      {residualModalItem.dampakAwal} × {residualModalItem.probabilitasAwal}
                    </span>
                    <RiskScoreCell
                      score={residualModalItem.dampakAwal * residualModalItem.probabilitasAwal}
                      compact
                    />
                  </div>
                </div>
                <div>
                  <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                    Identifikasi Bahaya
                  </div>
                  <p className="mt-0.5 text-slate-700 whitespace-pre-line leading-relaxed">
                    {residualModalItem.identifikasiBahaya}
                  </p>
                </div>
                {residualModalItem.langkahPerbaikan && (
                  <div className="pt-2 border-t border-slate-200/70">
                    <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500">
                      Langkah Perbaikan
                    </div>
                    <p className="mt-0.5 text-slate-700 whitespace-pre-line leading-relaxed">
                      {residualModalItem.langkahPerbaikan}
                    </p>
                  </div>
                )}
              </div>

              {/* Form Penilaian Setelah Perbaikan (Residual D x P = R) */}
              <div className="liquid-glass-inner p-4 space-y-3 border border-[#86EFAC] bg-[#ECFDF3]/45">
                <div className="font-bold text-[#007A3D]">
                  Penilaian Setelah Perbaikan (Residual) · D × P = R
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                  <label className="block">
                    <span className="font-semibold text-slate-700">D · DAMPAK SETELAH (1–5)</span>
                    <select
                      value={residualDampakDraft}
                      onChange={(e) =>
                        setResidualDampakDraft(Number(e.target.value) as EvalRatingScale)
                      }
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-[#86EFAC] bg-white font-semibold focus:outline-none focus:border-[#009E49]"
                    >
                      <option value={0}>— Belum Dievaluasi</option>
                      {SEVERITY_CRITERIA.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="font-semibold text-slate-700">
                      P · PROBABILITAS SETELAH (1–5)
                    </span>
                    <select
                      value={residualProbDraft}
                      onChange={(e) =>
                        setResidualProbDraft(Number(e.target.value) as EvalRatingScale)
                      }
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-[#86EFAC] bg-white font-semibold focus:outline-none focus:border-[#009E49]"
                    >
                      <option value={0}>— Belum Dievaluasi</option>
                      {LIKELIHOOD_CRITERIA.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex items-center justify-between px-3.5 py-2 rounded-xl bg-white border border-slate-200/80">
                    <div>
                      <div className="text-[10.5px] font-semibold text-slate-500">RESIDUAL (R)</div>
                      <div className="text-[11px] text-slate-600">
                        Tingkat:{' '}
                        <strong>
                          {previewResidualModalScore !== null
                            ? getRiskLevel(previewResidualModalScore)
                            : 'Belum'}
                        </strong>
                      </div>
                    </div>
                    <RiskScoreCell score={previewResidualModalScore} />
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200/75 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResidualModalItem(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-medium cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#007A3D] to-[#009E49] text-white font-semibold hover:opacity-95 shadow-sm cursor-pointer"
                >
                  Simpan Penilaian Residual
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
