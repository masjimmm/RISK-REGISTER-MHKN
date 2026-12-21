import {
  DocumentMetadata,
  HospitalRiskRow,
  HospitalWorkbookState,
  RatingScale,
  RiskCategory,
  RiskGroup,
} from '../types/riskRegister';

export function getCurrentYearString(): string {
  return String(new Date().getFullYear());
}

// Tahun register aktif yang terisi data; aplikasi dibuka pada tahun ini.
export const DEFAULT_REGISTER_YEAR = '2027';

export const DEFAULT_METADATA: DocumentMetadata = {
  namaInstansi: 'MAYAPADA HOSPITAL KUNINGAN',
  unit: 'FMSGA',
  unitFullName: 'Facility Management Service dan General Affairs',
  tahun: DEFAULT_REGISTER_YEAR,
};

interface RawRiskSeed {
  cat: RiskCategory;
  grp: RiskGroup;
  risk: string;
  penyebab: string;
  impact: string[];
  s: RatingScale;
  l: RatingScale;
  mitigation?: string[];
  owners?: string[];
  priority?: boolean;
  evalS?: 0 | 1 | 2 | 3 | 4 | 5;
  evalL?: 0 | 1 | 2 | 3 | 4 | 5;
  impl?: string;
}

function buildMitigationForSeed(seed: RawRiskSeed): string[] {
  if (seed.mitigation && seed.mitigation.length > 0) return seed.mitigation;
  const text = `${seed.risk} ${seed.penyebab}`.toLowerCase();

  if (text.includes('pln') || text.includes('listrik') || text.includes('lvmdp') || text.includes('konsleting') || text.includes('kabel')) {
    return [
      'Melaksanakan inspeksi termografi, pengukuran beban, dan pemeliharaan preventif panel LVMDP serta instalasi kabel sesuai jadwal berkala.',
      'Memastikan sistem backup UPS, ATS/AMF genset, dan pendingin ruang panel berfungsi optimal dengan monitoring temperatur harian.',
      'Menerapkan penertiban instalasi terminal standar SNI, pelindung kabel anti hewan pengerat, serta koordinasi respon cepat dengan PLN.',
    ];
  }
  if (text.includes('genset') || text.includes('solar')) {
    return [
      'Menjaga stok cadangan BBM solar harian minimal 80% kapasitas tangki dengan pencatatan level tangki setiap shift.',
      'Melaksanakan pemanasan (warming up) genset mingguan, uji beban bulanan, dan servis berkala sesuai jam operasi oleh teknisi FMS.',
      'Memastikan sistem proteksi tegangan (AVR/surge arrester) dan sinkronisasi ATS-AMF teruji untuk mengantisipasi kedip/trips PLN.',
    ];
  }
  if (text.includes('gas medis') || text.includes('oksigen') || text.includes('tabung')) {
    return [
      'Menerapkan checklist monitoring tekanan sentral gas medis dan stok tabung per shift (3x sehari) terverifikasi Supervisor FMS.',
      'Memastikan sistem auto-changeover manifold sekunder, alarm tekanan rendah, rantai pengikat tabung ganda, dan buffer stok minimal 3 hari operasional.',
      'Melaksanakan inspeksi kebocoran regulator, valve, dan seal berkala serta menjaga SLA pengiriman darurat 24 jam bersama pemasok.',
    ];
  }
  if (text.includes('lpg')) {
    return [
      'Memasang dan menguji fungsi gas leak detector otomatis serta katup shut-off darurat di ruang manifold LPG lantai 10.',
      'Melakukan inspeksi rutin regulator, selang fleksibel, valve, rubber seal, dan rambu larangan sumber api sebelum operasional dapur.',
      'Menyediakan APAR CO2/Powder di area LPG serta melaksanakan pelatihan tanggap darurat kebocoran gas bagi teknisi FMS dan staf dapur.',
    ];
  }
  if (text.includes('pdam') || text.includes('air bersih') || text.includes('pompa supply')) {
    return [
      'Memastikan kapasitas Ground Water Tank (GWT) cadangan mencukupi minimal 48 jam operasional serta menyiapkan perjanjian suplai air tangki darurat.',
      'Melaksanakan checklist operasional harian pompa transfer/booster, pemeliharaan preventif valve, dan monitoring tekanan pipa distribusi.',
      'Melakukan pengujian kualitas air bersih (fisika, kimia, mikrobiologi) secara berkala di laboratorium terakreditasi sesuai standar Kemenkes.',
    ];
  }
  if (text.includes('hydrant') || text.includes('proteksi kebakaran') || text.includes('sprinkler') || text.includes('alarm') || text.includes('evakuasi') || text.includes('kebakaran')) {
    return [
      'Melaksanakan inspeksi rutin dan uji fungsi berkala pompa hydrant, sprinkler, smoke/heat detector, alarm kebakaran, dan exhaust tangga darurat.',
      'Menyediakan dan memelihara rambu jalur evakuasi bercahaya (photoluminescent), APAR terkalibrasi, serta menjaga akses bebas hambatan.',
      'Melaksanakan sosialisasi pencegahan kebakaran (Code Red), pembersihan hood/ducting dapur berkala, dan pelatihan keselamatan bagi seluruh staf.',
    ];
  }
  if (text.includes('hvac') || text.includes('jamur') || text.includes('tata udara') || text.includes('lembab')) {
    return [
      'Melakukan pemantauan suhu dan kelembaban ruangan (40–60% RH) harian menggunakan thermo-hygrometer terkalibrasi.',
      'Melaksanakan preventive maintenance (PM) AHU, exhaust fan, tekanan udara positif/negatif, dan pembersihan filter/coil sesuai jadwal terkelola.',
      'Menindaklanjuti area lembab dengan pemasangan dehumidifier serta pembersihan dinding dan furnitur anti-jamur bersama Housekeeping.',
    ];
  }
  if (text.includes('water heater')) {
    return [
      'Menyiapkan daftar suku cadang kritis (fast-moving spare parts) water heater serta evaluasi kinerja vendor pemeliharaan.',
      'Melaksanakan inspeksi berkala suhu air panas dan elemen pemanas serta memastikan unit cadangan tersedia untuk area pelayanan prioritas.',
      'Menyusun jadwal preventive maintenance rutin dan mekanisme eskalasi pengadaan cepat saat terjadi gangguan unit.',
    ];
  }
  if (text.includes('tools kit') || text.includes('labelling') || text.includes('signage')) {
    return [
      'Melaksanakan inventarisasi berkala, audit kelayakan peralatan kerja (tools kit), dan penggantian segera alat rusak atau hilang.',
      'Melakukan pemetaan dan pembaruan label/signage kontrol utilitas tahan air (listrik, air, gas medis, hydrant) di seluruh ruang mekanikal.',
      'Menerapkan logbook peminjaman alat kerja serta inspeksi kepatuhan penandaan utilitas setiap triwulan oleh tim FMS dan HSE.',
    ];
  }
  if (seed.grp === 'Bahan dan Limbah Berbahaya') {
    return [
      'Mewajibkan penggunaan APD lengkap khusus B3, menyediakan stok APD cadangan di TPS B3, serta melakukan inspeksi kepatuhan harian bagi petugas internal dan pihak ke-3.',
      'Menerapkan segregasi limbah B3 sesuai karakteristiknya, pencatatan logbook serah terima dan neraca limbah harian, serta pembaruan inventaris B3 beserta MSDS/LDKB.',
      'Melengkapi lemari penyimpanan B3 standar, spill kit, emergency eye/body washer, dan melaksanakan pelatihan pertolongan pertama paparan B3 secara berkala.',
    ];
  }
  if (seed.grp === 'Keamanan') {
    return [
      'Menerapkan pemeriksaan akses masuk ketat (HHMD/inspection mirror, penukaran ID Card Visitor, dan kartu akses elektronik pada unit IPD/Perinatologi/Office).',
      'Memastikan pemeliharaan preventif server CCTV, akses pintu elektronik, dan UPS cadangan agar pemantauan keamanan berjalan 24/7 tanpa gangguan.',
      'Melaksanakan patroli keamanan terjadwal, aktivasi protokol tanggap darurat keamanan (Code Black/Code Pink/Code Grey), serta edukasi keamanan bagi staf dan pengunjung.',
    ];
  }
  if (seed.grp === 'Pengelolaan Kedaruratan dan Bencana') {
    return [
      'Menyiapkan prosedur tanggap darurat bencana (HDP/Hospital Disaster Plan), jalur evakuasi aman, dan simulasi kedaruratan tahunan bagi seluruh karyawan.',
      'Melaksanakan pembersihan rutin saluran drainase, grease trap dapur lantai 9, pemisahan bertahap jalur pipa kitchen, dan inspeksi kebocoran pipa air.',
      'Memastikan kesiapan sistem utilitas darurat (genset backup, pompa sumpit banjir, dan stok logistik darurat) menghadapi cuaca ekstrem.',
    ];
  }
  if (seed.grp === 'Konstruksi dan Renovasi') {
    return [
      'Menerapkan dokumen PCRA dan ICRA sebelum pekerjaan dimulai, termasuk pembatas debu kedap (barikade), pengaturan jam kerja bising, dan monitoring kebisingan/getaran.',
      'Mewajibkan izin kerja (Permit to Work), induksi HSE kontraktor, penggunaan kartu akses pekerja, dan jalur mobilisasi material terpisah dari alur pasien.',
      'Melaksanakan patroli pengawasan bersama Security dan pengawas proyek kontraktor untuk menjamin keamanan material serta kepatuhan akses.',
    ];
  }
  if (seed.grp === 'Peralatan Medis' || text.includes('alat medis') || text.includes('biomedis') || text.includes('kalibrasi') || text.includes('recall')) {
    return [
      'Melaksanakan pemeliharaan preventif (PM), kalibrasi berkala oleh institusi terakreditasi, dan verifikasi stiker laik pakai sebelum alat digunakan.',
      'Menerapkan sistem pelaporan kerusakan/request terintegrasi dari unit ke tim Biomedis serta pembaruan daftar inventaris alat medis (Internal/KSO) secara berkala.',
      'Melakukan inspeksi rutin penggunaan alat medis di unit pelayanan dan menjalankan mekanisme penelusuran cepat (tracking) terhadap informasi recall alat medis.',
    ];
  }
  // Keselamatan default tailored controls
  return [
    'Melaksanakan inspeksi keselamatan fasilitas berkala (dinding, plafon, pintu, kanopi, lantai, handrail, nurse call, dan toilet) disertai tindak lanjut perbaikan segera.',
    'Mewajibkan penggunaan APD sesuai jenis pekerjaan, pemasangan rambu peringatan keselamatan/lantai licin, serta riksa uji peralatan kerja secara rutin.',
    'Meningkatkan edukasi keselamatan kerja, pelaporan insiden HSE tepat waktu, dan koordinasi lintas unit (FMS, HSE, GA, Keperawatan) untuk pencegahan cedera.',
  ];
}

function buildOwnersForSeed(seed: RawRiskSeed): string[] {
  if (seed.owners && seed.owners.length > 0) return seed.owners;
  const text = `${seed.risk} ${seed.penyebab}`.toLowerCase();
  if (seed.grp === 'Peralatan Medis' || text.includes('biomedis') || text.includes('alat medis') || text.includes('kalibrasi')) {
    return ['1. Biomedis', '2. FMS', '3. HSE'];
  }
  if (seed.grp === 'Bahan dan Limbah Berbahaya') {
    return ['1. HSE', '2. GA', '3. FMS'];
  }
  if (seed.grp === 'Keamanan') {
    return ['1. GA', '2. HSE', '3. FMS'];
  }
  if (seed.grp === 'Konstruksi dan Renovasi') {
    return ['1. FMS', '2. HSE', '3. GA'];
  }
  if (seed.grp === 'Keselamatan Kebakaran' || seed.grp === 'Pengelolaan Kedaruratan dan Bencana') {
    return ['1. FMS', '2. HSE', '3. GA'];
  }
  if (text.includes('radiasi') || text.includes('magnet') || text.includes('mri')) {
    return ['1. Radiologi', '2. HSE', '3. FMS', '4. Biomedis'];
  }
  return ['1. FMS', '2. HSE', '3. GA'];
}

function buildMeasurementForSeed(seed: RawRiskSeed): string {
  const shortRisk = seed.risk
    .replace(/^Risiko\s+/i, '')
    .replace(/\.$/, '')
    .trim();
  const focus = shortRisk.length > 90 ? `${shortRisk.slice(0, 87)}...` : shortRisk;
  return [
    `1. Kepatuhan pelaksanaan rencana mitigasi dan inspeksi berkala terkait ${focus} — Target 100%`,
    `Numerator : Jumlah inspeksi/tindak lanjut mitigasi yang terlaksana sesuai standar pada periode berjalan`,
    `Denominator : Total jadwal inspeksi/tindak lanjut mitigasi yang direncanakan pada periode berjalan`,
    '',
    `2. Tidak ada kejadian ${shortRisk.toLowerCase()} — Target 0 kejadian`,
  ].join('\n');
}

const RAW_84_RISK_SEEDS: RawRiskSeed[] = [
  // ===================== GROUP 1: SISTEM UTILITAS (26 Item) =====================
  {
    cat: 'Operational',
    grp: 'Utilitas',
    risk: 'Risiko kegagalan supply listrik PLN karena perbaikan instalasi sistem jaringan',
    penyebab: 'Perbaikan instalasi sistem jaringan',
    impact: ['Gangguan Operasional', 'Kerugian finansial'],
    s: 5,
    l: 2,
  },
  {
    cat: 'Operational',
    grp: 'Utilitas',
    risk: 'Risiko kegagalan supply listrik PLN karena gagal sistem kelistrikan di dalam gedung',
    penyebab: 'Gagal sistem kelistrikan di dalam gedung',
    impact: ['Gangguan Operasional', 'Kerugian finansial'],
    s: 5,
    l: 2,
  },
  {
    cat: 'Operational',
    grp: 'Utilitas',
    risk: 'Kegagalan supply listrik genset saat listrik PLN padam karena ketersediaan BBM Solar tidak mencukupi',
    penyebab: 'Ketersediaan BBM Solar tidak mencukupi',
    impact: [
      'Gangguan pelayanan operasional RS',
      'Dapat terjadinya code emergency seperti code purple',
      'Komplain dari pihak keluarga dan pasien',
      'Adanya indikasi pasien rujuk ke sesama Group RS atau RS terdekat',
      'Kematian pasien',
      'Depresi akut bagi keluarga pasien dan karyawan RS karena buruknya pelayanan',
      'Kerugian finansial',
      'Kerusakan pada peralatan dan equipment yang ada di RS',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Operational',
    grp: 'Utilitas',
    risk: 'Kegagalan supply listrik genset saat listrik PLN padam karena PPM maintenance dan service genset tidak berjalan secara konsisten',
    penyebab: 'PPM maintenance dan service genset tidak berjalan secara konsisten',
    impact: [
      'Gangguan pelayanan operasional RS',
      'Dapat terjadinya code emergency seperti code purple',
      'Komplain dari pihak keluarga dan pasien',
      'Adanya indikasi pasien rujuk ke sesama Group RS atau RS terdekat',
      'Kematian pasien',
      'Depresi akut bagi keluarga pasien dan karyawan RS karena buruknya pelayanan',
      'Kerugian finansial',
      'Kerusakan pada peralatan dan equipment yang ada di RS',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Operational',
    grp: 'Utilitas',
    risk: 'Kegagalan supply listrik genset saat listrik PLN padam karena seringnya terjadi trips/kedip (pemadaman sesaat tanpa informasi dari PLN) sehingga membuat sistem error',
    penyebab: 'Seringnya terjadi trips/kedip (pemadaman sesaat tanpa informasi dari PLN) sehingga membuat sistem error',
    impact: [
      'Gangguan pelayanan operasional RS',
      'Dapat terjadinya code emergency seperti code purple',
      'Komplain dari pihak keluarga dan pasien',
      'Adanya indikasi pasien rujuk ke sesama Group RS atau RS terdekat',
      'Kematian pasien',
      'Depresi akut bagi keluarga pasien dan karyawan RS karena buruknya pelayanan',
      'Kerugian finansial',
      'Kerusakan pada peralatan dan equipment yang ada di RS',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Operational',
    grp: 'Utilitas',
    risk: 'Risiko kerusakan mesin pompa supply & sistem pipa air bersih karena monitoring dan check list tidak berjalan',
    penyebab: 'Monitoring dan check list tidak berjalan',
    impact: ['Gangguan pelayanan', 'Komplain pasien, pengunjung dan karyawan'],
    s: 3,
    l: 1,
  },
  {
    cat: 'Operational',
    grp: 'Utilitas',
    risk: 'Risiko kerusakan pada sistem pompa dan instalasi pipa hydrant pemadam kebakaran karena monitoring dan check list tidak berjalan',
    penyebab: 'Monitoring dan check list tidak berjalan',
    impact: [
      'Gangguan pelayanan dan perizinan operasional',
      'Risiko penanggulangan bahaya kebakaran yang tinggi',
      'Dampak finansial',
      'Kredibilitas rumah sakit',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Operational',
    grp: 'Utilitas',
    risk: 'Risiko ketidaktersediaan tools kit yang memadai sebagai tindak lanjut untuk melakukan preventive dan corrective karena tools yang sudah ada dalam kondisi rusak dan hilang',
    penyebab: 'Tools yang sudah ada dalam kondisi rusak dan hilang',
    impact: [
      'Gangguan pelayanan',
      'Dampak finansial',
      'Kendala proses maintenance dan service alat',
      'Komplain dari pihak pasien, keluarga dan karyawan',
      'Kredibilitas rumah sakit',
    ],
    s: 3,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Utilitas',
    risk: 'Kegagalan sistem LVMDP atau panel induk karena tidak adanya monitoring sistem pendingin untuk menjaga temperatur pada sistem ruang LVMDP atau panel induk',
    penyebab: 'Tidak adanya monitoring sistem pendingin untuk menjaga temperatur pada sistem ruang LVMDP atau panel induk',
    impact: [
      'Kegagalan sistem LVMDP atau panel induk karena tidak adanya monitoring sistem pendingin untuk menjaga temperatur pada sistem ruang LVMDP atau panel induk',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Utilitas',
    risk: 'Risiko terminasi/konsleting listrik karena adanya isolasi kabel terkelupas',
    penyebab: 'Adanya isolasi kabel terkelupas',
    impact: ['Risiko terminasi/konsleting listrik karena adanya isolasi kabel terkelupas'],
    s: 5,
    l: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Utilitas',
    risk: 'Risiko terminasi/konsleting listrik karena gangguan hewan pengerat',
    penyebab: 'Gangguan hewan pengerat',
    impact: ['Risiko terminasi/konsleting listrik karena gangguan hewan pengerat'],
    s: 5,
    l: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Utilitas',
    risk: 'Risiko terminasi/konsleting listrik karena overload beban pemakaian pada suatu instalasi kabel',
    penyebab: 'Overload beban pemakaian pada suatu instalasi kabel',
    impact: ['Risiko terminasi/konsleting listrik karena overload beban pemakaian pada suatu instalasi kabel'],
    s: 5,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Utilitas',
    risk: 'Risiko sistem water heater tidak berfungsi karena kendala proses pergantian part dan unit',
    penyebab: 'Kendala proses pergantian part dan unit',
    impact: [
      'Kekurangan oksigen pada pasien',
      'Kematian pada pasien',
      'Komplain dari pasien dan keluarga pasien',
      'Gangguan operasional',
      'Gangguan medis',
      'Gangguan finansial',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Utilitas',
    risk: 'Risiko pertumbuhan jamur di area yang lembab pada furniture dan dinding ruangan karena temperatur ruangan yang lembab',
    penyebab: 'Temperatur ruangan yang lembab',
    impact: [
      'Ruangan tidak layak digunakan atau dijual',
      'Dampak finansial',
      'Gangguan medis',
      'Gangguan operasional',
      'Komplain dari pasien, keluarga dan karyawan',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Utilitas',
    risk: 'Risiko pertumbuhan jamur di area yang lembab pada furniture dan dinding ruangan karena sistem tata udara HVAC yang tidak baik/rusak',
    penyebab: 'Sistem tata udara HVAC yang tidak baik/rusak',
    impact: [
      'Ruangan tidak layak digunakan / dijual',
      'Dampak finansial',
      'Gangguan medis',
      'Gangguan operasional',
      'Komplain dari pasien, keluarga dan karyawan',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Utilitas',
    risk: 'Risiko sistem tata udara tidak berfungsi (exhaust fan, AC, sistem udara positif dan negatif) karena pelaksanaan jadwal PPM & Service tidak di-reschedule',
    penyebab: 'Pelaksanaan jadwal PPM & Service tidak di-reschedule',
    impact: [
      'Ruangan tidak layak digunakan / dijual',
      'Dampak finansial',
      'Gangguan medis',
      'Gangguan operasional',
      'Komplain dari pasien, keluarga dan karyawan',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Utilitas',
    risk: 'Risiko supply air utama mati (PDAM) karena kerusakan dari sistem valve dari PDAM',
    penyebab: 'Kerusakan dari sistem valve dari PDAM',
    impact: [
      'Tidak berfungsi sistem air ke MHKN',
      'Gangguan operasional',
      'Komplain pasien',
      'Kredibilitas Rumah Sakit',
    ],
    s: 5,
    l: 3,
    priority: true,
    impl: '100%',
    evalS: 4,
    evalL: 2,
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Utilitas',
    risk: 'Risiko kontaminasi supply air bersih karena terlewatnya pengujian kualitas air bersih',
    penyebab: 'Terlewatnya pengujian kualitas air bersih',
    impact: [
      'Gangguan medis (seperti penyakit kulit dan infeksi nosokomial, saluran pencernaan)',
      'Keracunan massal',
      'Komplain pasien',
      'Peningkatan biaya perawatan',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Utilitas',
    risk: 'Risiko pasokan gas medis habis karena monitoring dan check list terhadap sistem pasokan gas medis tidak berjalan dengan baik',
    penyebab: 'Monitoring dan check list terhadap sistem pasokan gas medis tidak berjalan dengan baik',
    impact: [
      'Kekurangan oksigen pada pasien',
      'Kematian pada pasien',
      'Komplain dari pasien dan keluarga pasien',
      'Gangguan operasional',
      'Gangguan medis',
      'Gangguan finansial',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Utilitas',
    risk: 'Risiko pasokan gas medis habis karena gangguan pada pemasok seperti keterlambatan pengiriman',
    penyebab: 'Gangguan pada pemasok seperti keterlambatan pengiriman',
    impact: [
      'Kekurangan oksigen pada pasien',
      'Kematian pada pasien',
      'Komplain dari pasien dan keluarga pasien',
      'Gangguan operasional',
      'Gangguan medis',
      'Gangguan finansial',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Utilitas',
    risk: 'Risiko pasokan gas medis habis karena kerusakan pada sistem central gas medis',
    penyebab: 'Kerusakan pada sistem central gas medis',
    impact: [
      'Kekurangan oksigen pada pasien',
      'Kematian pada pasien',
      'Komplain dari pasien dan keluarga pasien',
      'Gangguan operasional',
      'Gangguan medis',
      'Gangguan finansial',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Utilitas',
    risk: 'Risiko kerusakan pada sistem mulai pipa supply dan tabung gas medis karena monitoring dan check list terhadap sistem pasokan gas medis tidak berjalan dengan baik',
    penyebab: 'Monitoring dan check list terhadap sistem pasokan gas medis tidak berjalan dengan baik',
    impact: [
      'Kekurangan oksigen pada pasien',
      'Kematian pada pasien',
      'Komplain dari pasien dan keluarga pasien',
      'Gangguan operasional',
      'Gangguan medis',
      'Gangguan finansial',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Strategic',
    grp: 'Utilitas',
    risk: 'Risiko labelling pada tuas kontrol pada beberapa sistem utilitas tidak lengkap karena signage labelling pudar atau hilang',
    penyebab: 'Signage labelling pudar atau hilang',
    impact: [
      'Risiko penanggulangan bahaya kebakaran yang tinggi',
      'Kelayakan dan gangguan fungsi utilitas',
      'Komplain dari pihak pasien, keluarga dan karyawan',
      'Teguran dan sanksi yang akan dikeluarkan oleh dinas terkait',
      'Sistem utilitas tidak berfungsi dengan baik',
      'Keamanan dan keselamatan pasien, pengunjung dan karyawan tidak sesuai standar HSE',
    ],
    s: 4,
    l: 2,
  },
  {
    cat: 'Strategic',
    grp: 'Utilitas',
    risk: 'Risiko ketidakpatuhan pelaporan request terkait alat kesehatan dari unit kepada tim biomedis',
    penyebab: 'Ketidakpatuhan pelaporan request terkait alat kesehatan dari unit kepada tim biomedis',
    impact: [
      'Banyak alat medis yang rusak tidak tertangani',
      'Operasional terganggu',
      'Delay pengobatan',
      'Kerugian finansial',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Technology',
    grp: 'Utilitas',
    risk: 'Risiko kerusakan alat medis akibat kurangnya monitoring dari setiap unit',
    penyebab: 'Kurangnya monitoring dari setiap unit',
    impact: ['Kerugian finansial', 'Gangguan operasional', 'Keterlambatan pelayanan'],
    s: 5,
    l: 1,
  },
  {
    cat: 'Technology',
    grp: 'Utilitas',
    risk: 'Risiko kerusakan alat akibat monitoring alat tidak berjalan di unit',
    penyebab: 'Monitoring alat tidak berjalan di unit',
    impact: [
      'Alat medis tidak berfungsi dengan baik',
      'Kegagalan fungsi',
      'Pemakaian alat tidak bisa segera digunakan sehingga mengganggu operasional',
      'Diagnosis yang kurang tepat',
      'Risiko cedera pada pasien karena alat yang rusak tidak berfungsi sesuai dengan spesifikasinya',
      'Risiko cedera pada user karena alat yang rusak atau tidak berfungsi sesuai dengan spesifikasinya',
      'Kerugian finansial',
      'Menurunnya kepercayaan pasien terhadap rumah sakit (reputasi)',
    ],
    s: 3,
    l: 1,
  },

  // ===================== GROUP 2: BAHAN DAN LIMBAH BERBAHAYA (B3) (7 Item) =====================
  {
    cat: 'Hazard',
    grp: 'Bahan dan Limbah Berbahaya',
    risk: 'Petugas pengangkut limbah tidak menggunakan APD sesuai standar (berlaku untuk petugas cleaning service dan pihak ke-3 transporter Limbah B3)',
    penyebab: 'Kurangnya kesadaran dan kedisiplinan petugas (pihak ke-3) terhadap kepatuhan keselamatan kerja, serta kurangnya pengawasan lapangan',
    impact: [
      'Risiko kecelakaan kerja (tumpahan bahan kimia, kebocoran wadah)',
      'Risiko paparan B3 bagi staff cleaning service',
      'Risiko tercampurnya limbah B3 dan non B3',
    ],
    s: 2,
    l: 3,
  },
  {
    cat: 'Hazard',
    grp: 'Bahan dan Limbah Berbahaya',
    risk: 'Kesalahan penyimpanan limbah B3 di TPS Limbah B3 (penyimpanan tidak sesuai jenis keterangan limbah)',
    penyebab: 'Kurangnya pemahaman, sosialisasi, atau kelalaian petugas mengenai tata cara pemilahan (segregasi) limbah B3 sesuai dengan karakteristik jenisnya',
    impact: [
      'Meningkatkan potensi paparan bahan berbahaya',
      'Tidak sesuai dengan regulasi & berpotensi kena sanksi',
    ],
    s: 4,
    l: 3,
    priority: true,
    impl: '90%',
    evalS: 3,
    evalL: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Bahan dan Limbah Berbahaya',
    risk: 'Tidak tercatatnya limbah yang masuk pada TPS B3',
    penyebab: 'Kelalaian petugas dalam mengisi buku pencatatan (logbook) harian atau kurang disiplinnya prosedur serah terima limbah',
    impact: [
      'Ketidaksesuaian data dan hilangnya akurasi pelaporan limbah',
      'Menghambat traceability (pelacakan) limbah',
      'Berisiko menimbulkan ketidaksesuaian pada proses pengangkutan dan pemusnahan',
    ],
    s: 3,
    l: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Bahan dan Limbah Berbahaya',
    risk: 'Ketidaktersediaan alat pelindung diri di TPS bagi petugas penanganan limbah',
    penyebab: 'Tidak dilakukannya pemantauan/kontrol stok APD secara rutin di area TPS',
    impact: [
      'Paparan langsung terhadap limbah berbahaya dan beracun',
      'Meningkatkan risiko tumpahan dan insiden K3',
      'Penurunan kualitas dan keselamatan kerja',
    ],
    s: 3,
    l: 2,
  },
  {
    cat: 'Operational',
    grp: 'Bahan dan Limbah Berbahaya',
    risk: 'Inventaris bahan B3 tidak update',
    penyebab: 'Ketidakpatuhan monitoring inventaris bahan B3',
    impact: [
      'Inventarisasi tidak terupdate',
      'Risiko paparan B3 bagi staff',
      'Staf tidak mengetahui cara menangani paparan',
    ],
    s: 2,
    l: 3,
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Bahan dan Limbah Berbahaya',
    risk: 'Risiko paparan bahan kimia (B3) kepada petugas',
    penyebab: 'Ketidakpatuhan petugas dalam penanganan B3',
    impact: [
      'Meningkatkan risiko kecelakaan kerja dari tumpahan bahan kimia dan kebocoran wadah akibat belum mempunyai tempat penyimpanan B3 yang standar (bahan B3 tidak diletakkan di lemari)',
      'Terjadinya kecelakaan kerja yang serius karena tidak adanya alat emergency (body dan eye washer) saat terjadi paparan',
    ],
    s: 4,
    l: 3,
    priority: true,
    impl: '85%',
    evalS: 3,
    evalL: 2,
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Bahan dan Limbah Berbahaya',
    risk: 'Staff di rumah sakit tidak paham cara penanganan pertolongan pertama dari paparan B3',
    penyebab: 'Kurangnya sosialisasi, edukasi, atau pelatihan rutin kepada staf di unit kerja mengenai prosedur penanganan darurat dan pertolongan pertama terhadap paparan bahan B3',
    impact: [
      'Kesulitan dalam penanganan keadaan darurat',
      'Memperparah keparahan cedera',
      'Kerugian finansial',
    ],
    s: 4,
    l: 3,
  },

  // ===================== GROUP 3: KEAMANAN (7 Item) =====================
  {
    cat: 'Hazard',
    grp: 'Keamanan',
    risk: 'Risiko serangan teroris karena tidak ada alat pendeteksi bom',
    penyebab: 'Tidak ada alat pendeteksi bom',
    impact: [
      'Menimbulkan korban jiwa atau korban cedera',
      'Menimbulkan situasi yang tidak nyaman dan gaduh',
      'Terjadinya potensi kerusakan pada fasilitas dan aset rumah sakit',
      'Menimbulkan komplain pasien lain',
      'Tuntutan hukum kepada rumah sakit',
      'Kredibilitas Rumah Sakit',
      'Gangguan Operasional (kerusakan sistem utilitas)',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Keamanan',
    risk: 'Pasien melarikan diri',
    penyebab: '1. Ketidakpuasan keluarga pasien terhadap pelayanan, komunikasi, atau waktu tunggu yang lama\n2. Kendala finansial atau ketidakmampuan pasien dalam membayar biaya administrasi/perawatan rumah sakit',
    impact: [
      'Terjadinya kekerasan',
      'Kerugian finansial',
      'Menimbulkan situasi yang tidak nyaman dan gaduh',
      'Menimbulkan potensi masalah hukum',
      'Menimbulkan komplain pasien lain',
    ],
    s: 3,
    l: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Keamanan',
    risk: 'Risiko penyusup masuk ke unit IPD dan Office manajemen',
    penyebab: 'Kerusakan/tidak berfungsinya sistem pintu dan kartu akses, hilangnya kartu akses, atau kelalaian dalam memastikan penutupan pintu akses',
    impact: [
      'Kehilangan barang',
      'Kerugian finansial',
      'Menimbulkan situasi yang tidak nyaman dan gaduh',
      'Menimbulkan potensi masalah hukum',
      'Menimbulkan komplain pasien',
    ],
    s: 4,
    l: 2,
  },
  {
    cat: 'Operational',
    grp: 'Keamanan',
    risk: 'Server CCTV dan atau server akses pintu mati',
    penyebab: '1. Gangguan listrik/listrik tidak stabil\n2. Kabel server putus\n3. System error\n4. Kesalahan instalasi server CCTV dan atau akses pintu\n5. Ketidakpatuhan PPM pada instalasi server CCTV dan atau akses pintu',
    impact: [
      'Tidak terpantau area tertentu',
      'Rumah sakit tidak aman',
      'Menimbulkan potensi pencurian, dan atau gangguan keamanan lainnya',
      'Kesulitan dalam melakukan identifikasi dalam pelacakan kasus jika terjadi insiden',
      'Tuntutan hukum bagi rumah sakit',
    ],
    s: 4,
    l: 1,
  },
  {
    cat: 'Operational',
    grp: 'Keamanan',
    risk: 'Risiko tamu tidak menukar ID Card Visitor kepada security',
    penyebab: '1. Kurangnya pengawasan (skrining) oleh petugas security di pintu masuk\n2. Ketidaktahuan/ketidakpatuhan tamu terhadap tata tertib penukaran identitas',
    impact: [
      'Orang tidak berkepentingan menyusup ke area rumah sakit',
      'Menurunnya tingkat keamanan lingkungan rumah sakit',
      'Kesulitan melakukan penelusuran (investigasi) apabila terjadi insiden keamanan (seperti pencurian atau kekerasan)',
    ],
    s: 4,
    l: 3,
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Keamanan',
    risk: 'Penculikan bayi',
    penyebab: 'Kurangnya pengawasan (patroli security) di area perinatologi/kamar bayi atau pintu akses yang tidak tertutup/terjaga dengan baik',
    impact: ['Sentinel'],
    s: 5,
    l: 1,
  },
  {
    cat: 'Strategic',
    grp: 'Keamanan',
    risk: 'Risiko kehilangan barang di area parkiran',
    penyebab: 'Kurangnya kesadaran dari pengunjung dan karyawan terkait barang pribadi yang disimpan di motor',
    impact: ['Kehilangan barang', 'Kerugian finansial'],
    s: 4,
    l: 1,
  },

  // ===================== GROUP 4: KEDARURATAN DAN BENCANA (5 Item) =====================
  {
    cat: 'Hazard',
    grp: 'Pengelolaan Kedaruratan dan Bencana',
    risk: 'Risiko gempa bumi karena pergerakan lempeng tektonik',
    penyebab: 'Pergerakan lempeng tektonik',
    impact: [
      'Kerusakan bangunan dan infrastruktur rumah sakit',
      'Kebakaran',
      'Korban jiwa dan luka-luka',
      'Kerugian finansial',
      'Gangguan operasional (kerusakan sistem utilitas)',
    ],
    s: 5,
    l: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Pengelolaan Kedaruratan dan Bencana',
    risk: 'Risiko angin topan dan angin puting beliung atau badai karena faktor cuaca',
    penyebab: 'Faktor cuaca',
    impact: [
      'Kerusakan bangunan dan infrastruktur rumah sakit',
      'Kebakaran',
      'Korban jiwa dan luka-luka',
      'Kerugian finansial',
      'Gangguan operasional (kerusakan sistem utilitas)',
      'Material di ruang gedung hilang terbawa angin',
    ],
    s: 5,
    l: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Pengelolaan Kedaruratan dan Bencana',
    risk: 'Risiko banjir eksternal karena faktor alam (curah hujan tinggi, meluapnya sungai, pasang air laut atau banjir rob, tanah yang tidak mampu menyerap air, dan pendangkalan sungai), dan faktor manusia (penebangan hutan liar, pembangunan di daerah resapan air, pembuangan sampah sembarangan, dan perencanaan tata ruang seperti sistem drainase)',
    penyebab: 'Faktor alam dan faktor manusia',
    impact: [
      'Kerusakan bangunan dan infrastruktur rumah sakit',
      'Kebakaran',
      'Korban jiwa dan luka-luka',
      'Kerugian finansial',
      'Gangguan operasional (kerusakan sistem utilitas)',
      'Kerusakan lingkungan',
    ],
    s: 5,
    l: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Pengelolaan Kedaruratan dan Bencana',
    risk: 'Risiko banjir internal karena kebocoran pipa air atau saluran air, penumpukan lemak yang membeku existing dari kitchen lantai 9, sistem drainase yang kurang baik, dan instalasi jalur pipa masih tergabung (pipa pembuangan kitchen dengan pipa pembuangan umum dalam 1 jalur)',
    penyebab: 'Kebocoran pipa air atau saluran air, penumpukan lemak yang membeku existing dari kitchen lantai 9, sistem drainase yang kurang baik, dan instalasi jalur pipa masih tergabung',
    impact: [
      'Kerusakan bangunan dan infrastruktur rumah sakit',
      'Kebakaran',
      'Korban jiwa dan luka-luka',
      'Kerugian finansial',
      'Gangguan operasional (kerusakan sistem utilitas)',
      'Kerusakan lingkungan',
    ],
    s: 4,
    l: 3,
  },
  {
    cat: 'Operational',
    grp: 'Pengelolaan Kedaruratan dan Bencana',
    risk: 'Kegagalan supply listrik genset saat listrik PLN padam karena gangguan alam atau cuaca ekstrem',
    penyebab: 'Gangguan alam atau cuaca ekstrem',
    impact: [
      'Gangguan pelayanan operasional RS',
      'Dapat terjadinya code emergency seperti code purple',
      'Komplain dari pihak keluarga dan pasien',
      'Adanya indikasi pasien rujuk ke sesama Group RS atau RS terdekat',
      'Kematian pasien',
      'Depresi akut bagi keluarga pasien dan karyawan RS karena buruknya pelayanan',
      'Kerugian finansial',
      'Kerusakan pada peralatan dan equipment yang ada di RS',
    ],
    s: 5,
    l: 3,
    priority: true,
    impl: '100%',
    evalS: 4,
    evalL: 2,
  },

  // ===================== GROUP 5: KESELAMATAN KEBAKARAN (8 Item) =====================
  {
    cat: 'Hazard',
    grp: 'Keselamatan Kebakaran',
    risk: 'Risiko kebakaran karena konsleting listrik',
    penyebab: 'Penumpukan terminal yang tidak standar; overload penggunaan',
    impact: [
      'Kerusakan bangunan dan infrastruktur rumah sakit',
      'Kebakaran',
      'Korban jiwa dan luka-luka',
      'Kerugian finansial',
      'Gangguan operasional (kerusakan sistem utilitas)',
      'Kerusakan lingkungan',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan Kebakaran',
    risk: 'Risiko kebakaran karena alat utilitas (instalasi listrik, genset, chiller, UPS, R. Mesin radiologi, R. mesin cathlab, r. mesin lab)',
    penyebab: 'Panas pada area utilitas',
    impact: [
      'Kerusakan bangunan dan infrastruktur rumah sakit',
      'Kebakaran',
      'Korban jiwa dan luka-luka',
      'Kerugian finansial',
      'Gangguan operasional (kerusakan sistem utilitas)',
      'Kerusakan lingkungan',
    ],
    s: 5,
    l: 3,
    priority: true,
    impl: '100%',
    evalS: 4,
    evalL: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan Kebakaran',
    risk: 'Risiko kebakaran karena nyala api dari minyak masak di dapur',
    penyebab: 'Pembersihan belum maksimal pada hood atau ducting pada area dapur',
    impact: [
      'Kerusakan bangunan dan infrastruktur rumah sakit',
      'Kebakaran',
      'Korban jiwa dan luka-luka',
      'Kerugian finansial',
      'Gangguan operasional (kerusakan sistem utilitas)',
      'Kerusakan lingkungan',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan Kebakaran',
    risk: 'Risiko ledakan sistem utilitas karena kebocoran gas medis lantai 1',
    penyebab: '1. Pemasangan regulator yang tidak tepat atau rusak\n2. Kerusakan pada katup (valve) tabung gas medis\n3. Karet pengaman (rubber seal) yang rusak',
    impact: [
      'Kerusakan bangunan dan infrastruktur rumah sakit',
      'Kebakaran',
      'Korban jiwa dan luka-luka',
      'Kerugian finansial',
      'Gangguan operasional (kerusakan sistem utilitas)',
      'Kerusakan lingkungan',
    ],
    s: 5,
    l: 3,
    priority: true,
    impl: '100%',
    evalS: 4,
    evalL: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan Kebakaran',
    risk: 'Risiko ledakan sistem utilitas karena kebocoran gas LPG lantai 10',
    penyebab: '1. Tersenggol oleh petugas ketika sedang pemeliharaan\n2. Pemasangan regulator yang tidak tepat atau rusak\n3. Kerusakan pada katup (valve) tabung LPG\n4. Karet pengaman (rubber seal) yang rusak',
    impact: [
      'Kerusakan bangunan dan infrastruktur rumah sakit',
      'Kebakaran',
      'Korban jiwa dan luka-luka',
      'Kerugian finansial',
      'Gangguan operasional (kerusakan sistem utilitas)',
      'Kerusakan lingkungan',
    ],
    s: 5,
    l: 3,
    priority: true,
    impl: '95%',
    evalS: 4,
    evalL: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan Kebakaran',
    risk: 'Tidak ada petunjuk keselamatan (jalur evakuasi)',
    penyebab: 'Jumlah petunjuk jalur evakuasi tidak memadai',
    impact: ['Staff/pengunjung tidak mengetahui arah evakuasi', 'Terdapatnya korban jiwa'],
    s: 5,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan Kebakaran',
    risk: 'Risiko kegagalan sistem proteksi kebakaran aktif (sprinkler, smoke detector/heat detector, hydrant, alarm kebakaran, pompa hydrant, flow switch dan exhaust fan tangga darurat)',
    penyebab: '1. Tidak konsisten dalam melakukan pemeriksaan berkala\n2. Faktor lingkungan seperti debu dan binatang\n3. Flow switch dan tamper switch mengalami kegagalan',
    impact: [
      'Sistem proteksi kebakaran aktif tidak berfungsi',
      'Berisiko memperburuk kondisi kebakaran',
      'Gangguan operasional',
    ],
    s: 4,
    l: 2,
  },
  {
    cat: 'Technology',
    grp: 'Keselamatan Kebakaran',
    risk: 'Kejadian alarm palsu yang disebabkan oleh kesalahan atau kelalaian karyawan di area rumah sakit',
    penyebab: '1. Sistem detector kotor atau berdebu\n2. Perbuatan tidak aman contohnya memanaskan makanan di microwave',
    impact: ['Gangguan pelayanan'],
    s: 5,
    l: 3,
    priority: true,
    impl: '90%',
    evalS: 3,
    evalL: 2,
  },

  // ===================== GROUP 6: KESELAMATAN (19 Item) =====================
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Risiko pertumbuhan jamur di area yang lembab pada furniture dan dinding ruangan karena sistem tata udara HVAC yang tidak baik',
    penyebab: 'Sistem tata udara HVAC yang tidak baik',
    impact: [
      'Ruangan tidak layak digunakan / dijual',
      'Dampak finansial',
      'Gangguan medis',
      'Gangguan operasional',
      'Komplain dari pasien, keluarga dan karyawan',
    ],
    s: 1,
    l: 5,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Risiko kecelakaan akibat petugas FMS tidak memakai APD saat bekerja karena kurangnya kesadaran terhadap bahaya keselamatan',
    penyebab: 'Kurangnya kesadaran petugas terhadap bahaya keselamatan',
    impact: ['Kecelakaan kerja (cedera)', 'Menimbulkan korban jiwa', 'Kerugian finansial'],
    s: 3,
    l: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Risiko kekerasan pada petugas rumah sakit',
    penyebab: 'Ketidakpuasan keluarga/pasien terhadap pelayanan, komunikasi, atau waktu tunggu yang lama',
    impact: ['Cedera pada tenaga kesehatan', 'Menimbulkan korban jiwa', 'Kerugian finansial'],
    s: 3,
    l: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Risiko terbentur pintu otomatis IGD dan lobby karena ketidaktahuan tentang cara kerja pintu otomatis',
    penyebab: 'Ketidaktahuan tentang cara kerja pintu otomatis',
    impact: ['Insiden keselamatan pasien', 'Kecelakaan kerja'],
    s: 1,
    l: 3,
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Keselamatan',
    risk: 'Risiko pasien atau pengunjung terpeleset karena hujan di lobby karena masih terdapat beberapa titik kebocoran di kanopi lobby',
    penyebab: 'Terdapat beberapa titik kebocoran di area kanopi lobby utama',
    impact: [
      'Kecelakaan kerja',
      'Cedera, luka',
      'Kredibilitas rumah sakit menurun',
      'Potensi terjadinya tuntutan hukum',
    ],
    s: 5,
    l: 3,
    priority: true,
    impl: '100%',
    evalS: 3,
    evalL: 1,
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Keselamatan',
    risk: 'Risiko pasien atau pengunjung terpeleset karena hujan di lobby karena lantai licin jika terkena air',
    penyebab: 'Lantai licin',
    impact: [
      'Kecelakaan kerja',
      'Cedera, luka',
      'Kredibilitas rumah sakit menurun',
      'Potensi terjadinya tuntutan hukum',
    ],
    s: 5,
    l: 3,
    priority: true,
    impl: '100%',
    evalS: 3,
    evalL: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Risiko pasien atau pengunjung terpeleset karena hujan di lobby karena kurangnya warning sign sebagai penanda ada genangan',
    penyebab: 'Kurangnya warning sign sebagai penanda ada genangan air',
    impact: [
      'Kecelakaan kerja',
      'Cedera, luka',
      'Kredibilitas rumah sakit menurun',
      'Potensi terjadinya tuntutan hukum',
    ],
    s: 5,
    l: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Sling gondola putus karena kerusakan pada sensor berat',
    penyebab: 'Kerusakan pada sensor berat',
    impact: [
      'Kecelakaan kerja (cedera)',
      'Menimbulkan korban jiwa',
      'Kerugian finansial',
      'Gangguan operasional',
    ],
    s: 2,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Pelaporan insiden K3 yang dilaporkan tidak tepat waktu',
    penyebab: 'Karyawan tidak peduli melaporkan kejadian kecelakaan kerja',
    impact: [
      'Kecelakaan kerja',
      'Cedera, luka',
      'Kredibilitas rumah sakit menurun',
      'Potensi terjadinya tuntutan hukum',
    ],
    s: 5,
    l: 3,
    priority: true,
    impl: '90%',
    evalS: 3,
    evalL: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Petugas berisiko terpapar radiasi',
    penyebab: 'Petugas tidak menggunakan APD sesuai jenis pekerjaannya',
    impact: [
      'Kecelakaan kerja',
      'Cedera, luka',
      'Kredibilitas rumah sakit menurun',
      'Potensi terjadinya tuntutan hukum',
    ],
    s: 4,
    l: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Risiko terpapar kontaminasi spesimen',
    penyebab: 'Ketidakpatuhan staff dalam menggunakan APD',
    impact: ['Kecelakaan kerja', 'Penyakit akibat kerja'],
    s: 5,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Risiko tertarik oleh medan magnet di Radiologi',
    penyebab: '1. Staff unit lain tidak memahami tentang bahaya medan magnet di MRI\n2. Kurangnya edukasi mengenai bahaya medan magnet di ruang MRI dan zona-zona di radiologi',
    impact: [
      'Kecelakaan kerja',
      'Kerusakan fasilitas alat',
      'Kematian pasien akibat pacemaker',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Risiko infeksi atau tertimpa material dinding',
    penyebab: 'Dinding kotor, acian rusak, atau cat mengelupas',
    impact: ['Gangguan kesehatan atau cedera ringan'],
    s: 5,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Risiko kejatuhan material plafon yang rusak',
    penyebab: 'Plafon kotor, bernoda, atau rusak/lapuk',
    impact: ['Cedera pada pasien, pengunjung, atau karyawan'],
    s: 5,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Risiko terjepit pintu atau kesulitan evakuasi',
    penyebab: 'Engsel pintu rusak, kurang pelumasan, atau kotor',
    impact: ['Cedera terjepit atau terhambatnya proses evakuasi darurat'],
    s: 5,
    l: 3,
    priority: true,
    impl: '95%',
    evalS: 3,
    evalL: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Risiko terpeleset di toilet atau penyebaran infeksi',
    penyebab: 'Toilet kotor, basah, atau fasilitas rusak',
    impact: ['Cedera jatuh atau infeksi nosokomial'],
    s: 5,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Risiko pengunjung jatuh atau tersandung',
    penyebab: 'Handrail/furniture kotor atau rusak, tidak ada sign peringatan, tidak ada handrub',
    impact: ['Cedera pada pengunjung atau penyebaran infeksi'],
    s: 5,
    l: 1,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Risiko kecelakaan kerja atau paparan infeksi pada karyawan',
    penyebab: 'Ketersediaan APD tidak sesuai kebutuhan atau karyawan tidak patuh menggunakan APD',
    impact: ['Penyakit akibat kerja atau cedera pada karyawan'],
    s: 5,
    l: 3,
    priority: true,
    impl: '100%',
    evalS: 3,
    evalL: 2,
  },
  {
    cat: 'Hazard',
    grp: 'Keselamatan',
    risk: 'Risiko pasien jatuh atau tidak tertangani saat darurat',
    penyebab: 'Nurse call mati, handrail kotor/rusak, tidak ada sign peringatan, CCTV mati',
    impact: ['Cedera pada pasien atau keterlambatan penanganan medis'],
    s: 5,
    l: 1,
  },
  {
    cat: 'Human Capital',
    grp: 'Keselamatan',
    risk: 'Risiko percobaan staff bunuh diri atau menyakiti diri sendiri',
    penyebab: 'Stress kerja berat, kelelahan berat (burnout), depresi',
    impact: [
      'Cedera berat hingga fatalitas (kematian) pada staf di lingkungan rumah sakit',
      'Trauma psikologis bagi rekan kerja, pasien, dan pengunjung yang menyaksikan kejadian',
      'Gangguan operasional layanan rumah sakit dan kekosongan tenaga kerja mendadak',
      'Penurunan kredibilitas, reputasi rumah sakit, serta potensi tuntutan hukum atau investigasi ketenagakerjaan',
    ],
    s: 4,
    l: 1,
    mitigation: [
      'Melakukan skrining kesehatan mental dan pemantauan beban kerja (work-life balance) staf secara berkala',
      'Menyediakan layanan konseling psikologis internal (Employee Assistance Program) yang rahasia dan mudah diakses',
      'Melakukan pembatasan akses pintu pada area berisiko tinggi (seperti atap gedung/rooftop, ruang utilitas tertutup, dan penyimpanan bahan berbahaya)',
      'Mengadakan pelatihan manajemen stres dan kepekaan deteksi dini (mental health first aid) bagi kepala unit',
    ],
    owners: ['1. HSE', '2. HC'],
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Keselamatan',
    risk: 'Bel Code Blue tidak berfungsi',
    penyebab:
      '1. Tidak terdengarnya bel pagging\n2. Kerusakan pada modul tombol tekan (push button), putusnya jalur kabel jaringan, atau gangguan pada panel kontrol induk nurse call/paging\n3. Gangguan suplai daya listrik atau baterai cadangan (UPS) pada sistem komunikasi darurat tidak berfungsi',
    impact: [
      'Keterlambatan respons tim medis (Tim Code Blue) saat terjadi kondisi henti jantung atau kegawatdaruratan klinis pasien',
      'Meningkatnya risiko fatalitas/kematian pasien atau cedera permanen akibat hilangnya golden period penanganan',
      'Komplain dari keluarga pasien dan penurunan kepercayaan terhadap kualitas keselamatan pasien rumah sakit',
      'Potensi tuntutan hukum dan temuan ketidaksesuaian pada standar akreditasi rumah sakit (MFK)',
    ],
    s: 3,
    l: 2,
    mitigation: [
      'Melakukan simulasi pagging code blue setiap 6 bulan sekali',
      'Melaksanakan pemeliharaan preventif (PPM) berkala pada instalasi kabel, panel sentral nurse call, serta sistem paging/speaker darurat',
      'Memastikan sistem bel Code Blue terhubung dengan jalur listrik darurat (UPS dan Genset) yang selalu siap pakai',
      'Menyediakan prosedur komunikasi cadangan (seperti nomor ekstensi darurat khusus / HT / paging manual) apabila bel mengalami gangguan teknis',
    ],
    owners: ['1. FMS', '2. Unit terkait'],
  },

  // ===================== GROUP 7: KONSTRUKSI DAN RENOVASI (3 Item) =====================
  {
    cat: 'Hazard',
    grp: 'Konstruksi dan Renovasi',
    risk: 'Risiko kebisingan dan getaran karena aktivitas konstruksi dan renovasi yang menghasilkan kebisingan dan getaran',
    penyebab: 'Aktivitas konstruksi dan renovasi yang menghasilkan kebisingan dan getaran',
    impact: [
      'Pasien komplain',
      'Berdampak pada kredibilitas rumah sakit',
      'Gangguan pelayanan',
      'Perubahan alur kerja sementara',
      'Gangguan kenyamanan',
    ],
    s: 5,
    l: 3,
    priority: true,
    impl: '90%',
    evalS: 3,
    evalL: 2,
  },
  {
    cat: 'Operational',
    grp: 'Konstruksi dan Renovasi',
    risk: 'Ketidakpatuhan pekerja konstruksi terhadap alur akses yang diberikan',
    penyebab: 'Pekerja konstruksi tidak patuh terhadap alur akses yang diberikan',
    impact: ['Risiko kecelakaan kerja (cedera atau korban jiwa)', 'Menimbulkan kerugian finansial'],
    s: 5,
    l: 3,
    priority: true,
    impl: '100%',
    evalS: 3,
    evalL: 1,
  },
  {
    cat: 'Strategic',
    grp: 'Konstruksi dan Renovasi',
    risk: 'Pencurian material konstruksi dan renovasi karena kurangnya pengawasan security patroli',
    penyebab: 'Kurangnya pengawasan dari pihak kontraktor',
    impact: [
      'Kerugian material dan finansial rumah sakit',
      'Kredibilitas rumah sakit',
      'Tuntutan hukum kepada rumah sakit',
      'Rumah sakit dianggap tidak aman',
    ],
    s: 3,
    l: 1,
  },

  // ===================== GROUP 8: PERALATAN MEDIS (9 Item) =====================
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Peralatan Medis',
    risk: 'Risiko pasokan gas medis habis karena monitoring dan check list terhadap sistem pasokan gas medis tidak berjalan dengan baik',
    penyebab: 'Monitoring dan check list terhadap sistem pasokan gas medis tidak berjalan dengan baik',
    impact: [
      'Kekurangan oksigen pada pasien',
      'Kematian pada pasien',
      'Komplain dari pasien dan keluarga pasien',
      'Gangguan operasional',
      'Gangguan medis',
      'Gangguan finansial',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Peralatan Medis',
    risk: 'Risiko pasokan gas medis habis karena gangguan pada pemasok seperti keterlambatan pengiriman',
    penyebab: 'Gangguan pada pemasok seperti keterlambatan pengiriman',
    impact: [
      'Kekurangan oksigen pada pasien',
      'Kematian pada pasien',
      'Komplain dari pasien dan keluarga pasien',
      'Gangguan operasional',
      'Gangguan medis',
      'Gangguan finansial',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Peralatan Medis',
    risk: 'Risiko pasokan gas medis habis karena kerusakan pada sistem central gas medis',
    penyebab: 'Kerusakan pada sistem central gas medis',
    impact: [
      'Kekurangan oksigen pada pasien',
      'Kematian pada pasien',
      'Komplain dari pasien dan keluarga pasien',
      'Gangguan operasional',
      'Gangguan medis',
      'Gangguan finansial',
    ],
    s: 5,
    l: 1,
  },
  {
    cat: 'Technology',
    grp: 'Peralatan Medis',
    risk: 'Risiko kerusakan alat akibat monitoring alat tidak berjalan di unit',
    penyebab: 'Monitoring alat tidak berjalan di unit',
    impact: [
      'Alat medis tidak berfungsi dengan baik',
      'Kegagalan fungsi',
      'Pemakaian alat tidak bisa segera digunakan sehingga mengganggu operasional',
      'Diagnosis yang kurang tepat',
      'Risiko cedera pada pasien karena alat yang rusak tidak berfungsi sesuai dengan spesifikasinya',
      'Risiko cedera pada user karena alat yang rusak atau tidak berfungsi sesuai dengan spesifikasinya',
      'Kerugian finansial',
      'Menurunnya kepercayaan pasien terhadap rumah sakit (reputasi)',
    ],
    s: 3,
    l: 1,
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Peralatan Medis',
    risk: 'Keterlambatan kalibrasi alat medis',
    penyebab: 'Keterlambatan kalibrasi alat medis',
    impact: ['Keselamatan pasien', 'Ketidakakuratan alat medis'],
    s: 2,
    l: 1,
  },
  {
    cat: 'Operational',
    grp: 'Peralatan Medis',
    risk: 'Rantai pada tabung gas medis tidak terikat dengan baik (rantai kendur)',
    penyebab: 'Rantai pada tabung gas medis tidak terikat dengan baik',
    impact: ['Keselamatan staf pengunjung', 'Risiko meledak'],
    s: 4,
    l: 4,
    priority: true,
    impl: '100%',
    evalS: 3,
    evalL: 1,
  },
  {
    cat: 'Operational',
    grp: 'Peralatan Medis',
    risk: 'Risiko tidak terdatanya alat medis pada Daftar Inventaris (Internal/KSO)',
    penyebab: 'Tidak terdatanya alat medis pada Daftar Inventaris',
    impact: ['Kehilangan barang/aset', 'Kerugian finansial'],
    s: 3,
    l: 1,
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Peralatan Medis',
    risk: 'Tidak ada inspeksi rutin penggunaan alat medis di unit kerja',
    penyebab: 'Tidak ada inspeksi rutin penggunaan alat medis di unit kerja',
    impact: ['Keselamatan pasien'],
    s: 3,
    l: 1,
  },
  {
    cat: 'Clinical/Patient Safety',
    grp: 'Peralatan Medis',
    risk: 'Tidak terdatanya recall alat medis',
    penyebab: 'Tidak adanya alat medis yang di-recall',
    impact: ['Keselamatan pasien', 'Ketidakakuratan inventaris alat medis'],
    s: 2,
    l: 1,
  },
];

export const SAMPLE_HOSPITAL_RISKS: HospitalRiskRow[] = RAW_84_RISK_SEEDS.map((seed, index) => {
  const score = seed.s * seed.l;
  const isPriority = Boolean(seed.priority || score >= 15);
  const currentYear = getCurrentYearString();
  const mitigationLines = buildMitigationForSeed(seed);
  const ownerLines = buildOwnersForSeed(seed);

  return {
    uid: `fms-risk-${String(index + 1).padStart(3, '0')}`,
    riskCategory: seed.cat,
    riskGroup: seed.grp,
    risk: seed.risk,
    penyebab: seed.penyebab,
    impactDescription: seed.impact.map((line, i) => `${i + 1}. ${line}`).join('\n'),
    severity: seed.s,
    likelihood: seed.l,
    mitigationPlan: mitigationLines.map((line, i) => `${i + 1}. ${line}`).join('\n'),
    riskOwner: ownerLines.join('\n'),
    dueDate: currentYear,
    isPriority,
    measurement: isPriority ? buildMeasurementForSeed(seed) : '',
    implementationSem1: seed.impl ?? '',
    evalSeveritySem1: seed.evalS ?? 0,
    evalLikelihoodSem1: seed.evalL ?? 0,
  };
});

export function createInitialSampleState(tahun?: string): HospitalWorkbookState {
  const year = tahun || DEFAULT_REGISTER_YEAR;
  return {
    metadata: {
      ...DEFAULT_METADATA,
      tahun: year,
    },
    risks: SAMPLE_HOSPITAL_RISKS.map((r) => ({ ...r, dueDate: year })),
  };
}

export function createEmptyWorkbookState(tahun?: string): HospitalWorkbookState {
  const year = tahun || DEFAULT_REGISTER_YEAR;
  return {
    metadata: {
      ...DEFAULT_METADATA,
      tahun: year,
    },
    risks: [],
  };
}
