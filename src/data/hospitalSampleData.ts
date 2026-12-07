import { DocumentMetadata, HospitalRiskRow, HospitalWorkbookState } from '../types/riskRegister';

export const DEFAULT_METADATA: DocumentMetadata = {
  namaInstansi: 'MAYAPADA HOSPITAL KUNINGAN',
  unit: 'FMS',
  unitFullName: 'Facility Management Service dan General Affairs',
  tahun: '2026',
};

export const SAMPLE_HOSPITAL_RISKS: HospitalRiskRow[] = [
  // ===================== KESELAMATAN (8 Skenario) =====================
  {
    uid: 'fms-risk-001',
    riskCategory: 'Hazard',
    riskGroup: 'Keselamatan',
    risk: 'Risiko pertumbuhan jamur di area yang lembab pada furniture dan dinding ruangan karena sistem tata udara HVAC yang tidak baik',
    penyebab: 'Kelembaban ruangan melebihi standar (>60% RH) akibat pengaturan suhu/RH AHU tidak optimal dan keterlambatan pembersihan ducting serta filter HVAC.',
    impactDescription:
      '1. Penurunan kualitas udara dalam ruangan (IAQ) yang memicu gangguan pernapasan bagi pasien, pengunjung, dan staf.\n2. Kerusakan pada furniture, plafon, dan dinding ruangan perawatan.\n3. Risiko peningkatan infeksi terkait layanan kesehatan (HAIs).',
    severity: 1,
    likelihood: 5,
    mitigationPlan:
      '1. Melakukan pemantauan suhu dan kelembaban harian menggunakan thermo-hygrometer terkalibrasi.\n2. Pelaksanaan preventive maintenance (PM) AHU, pembersihan coil, dan penggantian filter HVAC berkala.\n3. Pemasangan dehumidifier pada area berisiko lembab dan pembersihan dinding anti-jamur bersama Housekeeping.',
    riskOwner: '1. FMS\n2. HSE\n3. Housekeeping / GA',
    dueDate: '2026',
    isPriority: true,
    measurement:
      '1. Kepatuhan pelaksanaan PM HVAC sesuai jadwal tahunan.\n2. Kepatuhan parameter kelembaban ruangan 40–60% RH.\nTarget 100%\nNumerator : Jumlah ruangan dengan kelembaban sesuai standar (40–60% RH) & PM HVAC terlaksana tepat waktu\nDenominator : Total ruangan yang dipantau & jadwal PM HVAC bulanan',
    implementationSem1: '100%',
    evalSeveritySem1: 1,
    evalLikelihoodSem1: 3,
  },
  {
    uid: 'fms-risk-002',
    riskCategory: 'Hazard',
    riskGroup: 'Keselamatan',
    risk: 'Risiko kecelakaan akibat petugas FMS tidak memakai APD saat bekerja',
    penyebab: 'Kurangnya kesadaran kepatuhan keselamatan kerja, ketergesaan saat pekerjaan perbaikan darurat, serta supervisi penggunaan APD di area mekanikal/elektrikal belum konsisten.',
    impactDescription:
      '1. Cedera fisik pada petugas (luka gores, kejatuhan material, tersengat listrik, atau iritasi mata).\n2. Kehilangan hari kerja (Lost Time Injury) dan terganggunya respon pemeliharaan fasilitas.\n3. Peningkatan biaya pengobatan dan klaim kecelakaan kerja.',
    severity: 3,
    likelihood: 2,
    mitigationPlan:
      '1. Mewajibkan penggunaan APD lengkap sesuai jenis pekerjaan (helm safety, sepatu safety, sarung tangan isolasi, kacamata pelindung, full body harness untuk pekerjaan ketinggian).\n2. Penerapan Permit to Work (PTW) & safety briefing sebelum pekerjaan berisiko tinggi.\n3. Inspeksi kepatuhan APD mingguan oleh HSE dan Supervisor FMS.',
    riskOwner: '1. FMS\n2. HSE',
    dueDate: '2026',
    isPriority: true,
    measurement:
      '1. Persentase kepatuhan penggunaan APD petugas FMS saat bekerja.\nTarget 100%\nNumerator : Jumlah observasi petugas FMS yang menggunakan APD lengkap sesuai standar\nDenominator : Total observasi aktivitas kerja petugas FMS',
    implementationSem1: '100%',
    evalSeveritySem1: 2,
    evalLikelihoodSem1: 2,
  },
  {
    uid: 'fms-risk-003',
    riskCategory: 'Hazard',
    riskGroup: 'Keselamatan',
    risk: 'Risiko kekerasan pada petugas rumah sakit',
    penyebab: 'Ketidakpuasan pasien/keluarga terhadap waktu tunggu atau kondisi klinis, kurangnya sistem peringatan dini (panic button), serta kontrol akses area rawan belum optimal.',
    impactDescription:
      '1. Cedera fisik maupun trauma psikologis pada petugas kesehatan dan staf frontliner.\n2. Terganggunya pelayanan pasien lain dan rasa aman di lingkungan rumah sakit.\n3. Kerusakan properti rumah sakit dan potensi risiko reputasi.',
    severity: 3,
    likelihood: 2,
    mitigationPlan:
      '1. Pemasangan dan uji fungsi berkala tombol panic button di IGD, kasir, admission, dan nurse station.\n2. Aktivasi prosedur Code Grey dan pelatihan de-eskalasi konflik bagi staf frontliner & security.\n3. Pengaturan akses kontrol pintu khusus staf serta penempatan petugas keamanan 24/7 di area berisiko tinggi.',
    riskOwner: '1. Security / GA\n2. HSE\n3. Keperawatan & Front Office',
    dueDate: '2026',
    isPriority: true,
    measurement:
      '1. Zero insiden kekerasan fisik terhadap petugas & kesiapan respon Code Grey < 3 menit.\nTarget 100%\nNumerator : Jumlah uji respon Code Grey & inspeksi fungsi panic button yang memenuhi standar\nDenominator : Total jadwal simulasi Code Grey & pengecekan panic button',
    implementationSem1: '90%',
    evalSeveritySem1: 3,
    evalLikelihoodSem1: 1,
  },
  {
    uid: 'fms-risk-004',
    riskCategory: 'Hazard',
    riskGroup: 'Keselamatan',
    risk: 'Risiko terbentur pintu otomatis IGD dan lobby',
    penyebab: 'Sensor gerak/safety beam pintu otomatis kurang responsif, kecepatan penutupan daun pintu terlalu cepat, atau kurangnya marka stiker keselamatan pada kaca pintu.',
    impactDescription:
      '1. Pasien, pengunjung, atau petugas terbentur/terjepit daun pintu otomatis saat melintas.\n2. Kerusakan brankar/kursi roda maupun rel motor pintu otomatis.\n3. Keluhan pasien dan keluarga terkait kenyamanan akses masuk.',
    severity: 1,
    likelihood: 3,
    mitigationPlan:
      '1. Kalibrasi rutin sensor gerak dan safety beam pintu otomatis IGD serta Lobby Utama setiap bulan.\n2. Penyesuaian kecepatan buka-tutup pintu agar aman bagi pengguna kursi roda dan brankar.\n3. Pemasangan stiker penanda kaca (safety marking) sejajar pandangan mata.',
    riskOwner: '1. FMS\n2. HSE',
    dueDate: '2026',
    isPriority: false,
    measurement:
      '1. Kepatuhan pemeriksaan & kalibrasi sensor pintu otomatis IGD dan Lobby.\nTarget 100%\nNumerator : Jumlah pemeriksaan pintu otomatis yang lolos uji sensor & kecepatan\nDenominator : Total jadwal pemeriksaan bulanan pintu otomatis',
    implementationSem1: '100%',
    evalSeveritySem1: 1,
    evalLikelihoodSem1: 2,
  },
  {
    uid: 'fms-risk-005',
    riskCategory: 'Clinical/Patient Safety',
    riskGroup: 'Keselamatan',
    risk: 'Risiko pasien atau pengunjung kepleset karena hujan di lobby karena kebocoran kanopi',
    penyebab: 'Sealant sambungan kanopi kaca lobby mengalami pelapukan dan saluran talang air hujan tersumbat sehingga air hujan merembes ke lantai lobby saat hujan deras.',
    impactDescription:
      '1. Pasien, lansia, ibu hamil, atau pengunjung terpeleset dan mengalami cedera jatuh (fraktur/luka memar).\n2. Insiden keselamatan pasien (IKP) dan klaim komplain layanan rumah sakit.\n3. Hambatan alur keluar-masuk drop-off lobby utama.',
    severity: 5,
    likelihood: 1,
    mitigationPlan:
      '1. Perbaikan waterproofing, penggantian sealant kanopi, dan pembersihan rutin talang air sebelum musim hujan.\n2. Pemasangan keset anti-slip (matting) berdaya serap tinggi serta papan peringatan "Lantai Licin" saat hujan.\n3. Siaga petugas Housekeeping untuk pengeringan lantai lobby secara kontinu saat hujan.',
    riskOwner: '1. FMS\n2. Housekeeping / GA\n3. HSE',
    dueDate: '2026',
    isPriority: true,
    measurement:
      '1. Zero insiden terpeleset di area lobby akibat kebocoran kanopi.\nTarget 100%\nNumerator : Jumlah inspeksi kanopi & area drop-off lobby yang bebas kebocoran dan terpasang anti-slip\nDenominator : Total inspeksi fasilitas mingguan & pasca hujan',
    implementationSem1: '100%',
    evalSeveritySem1: 3,
    evalLikelihoodSem1: 1,
  },
  {
    uid: 'fms-risk-006',
    riskCategory: 'Hazard',
    riskGroup: 'Keselamatan',
    risk: 'Sling Gondola Putus karena kerusakan pada sensor berat',
    penyebab: 'Kerusakan overload weight sensor, korosi/keausan wire rope sling gondola, atau keterlambatan riksa uji berkala peralatan angkat-angkut.',
    impactDescription:
      '1. Potensi kecelakaan fatal (jatuh dari ketinggian) pada operator pembersih kaca fasad.\n2. Kerusakan parah pada fasad gedung dan risiko material jatuh ke area publik bawah.\n3. Penghentian operasional area sekitar gedung serta sanksi hukum ketenagakerjaan.',
    severity: 2,
    likelihood: 1,
    mitigationPlan:
      '1. Pelaksanaan riksa uji K3 berkala (sertifikasi Disnaker/PJK3) untuk unit gondola, sling baja, dan overload sensor.\n2. Checklist pra-operasi wajib sebelum gondola dioperasikan & pengujian beban maksimum.\n3. Wajib penggunaan full body harness dengan lifeline independen serta barikade area bawah fasad.',
    riskOwner: '1. FMS\n2. HSE\n3. Vendor Fasilitas',
    dueDate: '2026',
    isPriority: false,
    measurement:
      '1. Sertifikasi riksa uji gondola masih berlaku dan 100% lulus checklist pra-operasi.\nTarget 100%\nNumerator : Jumlah operasi gondola yang lulus checklist sensor berat & sling\nDenominator : Total aktivitas pengoperasian gondola',
    implementationSem1: '',
    evalSeveritySem1: 0,
    evalLikelihoodSem1: 0,
  },
  {
    uid: 'fms-risk-007',
    riskCategory: 'Hazard',
    riskGroup: 'Keselamatan',
    risk: 'Petugas beresiko terpapar radiasi',
    penyebab: 'Kebocoran proteksi ruang radiologi, ketidakpatuhan penggunaan apron timbal/TLD badge, atau kalibrasi peralatan sinar-X/CT-Scan tidak sesuai jadwal BAPETEN.',
    impactDescription:
      '1. Paparan radiasi pengion melebihi Nilai Batas Dosis (NBD) yang berdampak pada kesehatan jangka panjang petugas.\n2. Ketidakpatuhan terhadap regulasi BAPETEN dan potensi pencabutan izin operasional alat radiologi.\n3. Penurunan rasa aman tenaga radiografer dan staf pendukung.',
    severity: 4,
    likelihood: 1,
    mitigationPlan:
      '1. Monitoring dosis radiasi personal (TLD badge) berkala setiap triwulan dan evaluasi oleh PPR (Petugas Proteksi Radiasi).\n2. Uji kesesuaian pesawat sinar-X dan uji paparan kebocoran ruangan radiologi sesuai ketentuan BAPETEN.\n3. Penyediaan dan inspeksi kelayakan apron timbal, thyroid shield, serta lampu indikator peringatan radiasi.',
    riskOwner: '1. Radiologi (PPR)\n2. HSE\n3. FMS / Elektromedis',
    dueDate: '2026',
    isPriority: false,
    measurement:
      '1. 100% hasil evaluasi TLD petugas di bawah Nilai Batas Dosis (NBD) & izin BAPETEN aktif.\nTarget 100%\nNumerator : Jumlah petugas radiasi dengan dosis di bawah NBD\nDenominator : Total petugas pekerja radiasi aktif',
    implementationSem1: '100%',
    evalSeveritySem1: 4,
    evalLikelihoodSem1: 1,
  },
  {
    uid: 'fms-risk-008',
    riskCategory: 'Hazard',
    riskGroup: 'Keselamatan',
    risk: 'Risiko tertarik oleh medan magnet di Radiologi',
    penyebab: 'Benda feromagnetik (tabung oksigen non-MRI, kursi roda logam, alat kerja FMS, atau aksesori logam) terbawa masuk ke Zona IV MRI akibat screening pra-masuk tidak ketat.',
    impactDescription:
      '1. Efek proyektil benda logam yang dapat mencederai pasien maupun petugas secara fatal.\n2. Kerusakan magnet MRI (quench darurat) dengan biaya perbaikan dan downtime layanan sangat tinggi.\n3. Kegagalan keselamatan pasien di instalasi Radiologi.',
    severity: 5,
    likelihood: 1,
    mitigationPlan:
      '1. Penerapan pembagian 4 Zona Keselamatan MRI, akses kartu terbatas, dan pemasangan ferromagnetic detector di pintu masuk ruang MRI.\n2. Screening formulir & pemeriksaan fisik wajib bagi pasien, keluarga, serta petugas FMS/Housekeeping sebelum masuk ruang MRI.\n3. Penyediaan peralatan medis dan perkakas kerja khusus MRI-safe (non-feromagnetik) serta rambu bahaya medan magnet tinggi.',
    riskOwner: '1. Radiologi\n2. HSE\n3. FMS',
    dueDate: '2026',
    isPriority: true,
    measurement:
      '1. Zero insiden benda feromagnetik masuk ke Zona IV MRI.\nTarget 100%\nNumerator : Jumlah prosedur & akses petugas ke ruang MRI yang melalui screening ketat tanpa temuan logam\nDenominator : Total akses pasien & petugas ke ruang MRI',
    implementationSem1: '100%',
    evalSeveritySem1: 5,
    evalLikelihoodSem1: 1,
  },

  // ===================== KEAMANAN (2 Skenario) =====================
  {
    uid: 'fms-risk-009',
    riskCategory: 'Hazard',
    riskGroup: 'Keamanan',
    risk: 'Risiko serangan teroris karena tidak ada alat pendeteksi bom',
    penyebab: 'Belum tersedianya perangkat pendeteksi bahan peledak/metal detector di seluruh pintu masuk kendaraan dan lobi serta keterbatasan pemeriksaan barang bawaan pengunjung.',
    impactDescription:
      '1. Ancaman keselamatan jiwa massal terhadap pasien, pengunjung, dan seluruh karyawan rumah sakit.\n2. Kerusakan total infrastruktur gedung dan terhentinya operasional rumah sakit.\n3. Kepanikan massal dan krisis reputasi institusi.',
    severity: 5,
    likelihood: 1,
    mitigationPlan:
      '1. Pengadaan dan penggunaan Inspection Mirror (under-vehicle mirror) serta Handheld Metal Detector (HHMD) di pintu masuk kendaraan dan lobby.\n2. Pemantauan CCTV 24 jam pada seluruh titik akses perimeter dan area parkir.\n3. Koordinasi protokol keamanan tanggap ancaman bom (Code Black) bersama Kepolisian setempat dan pelatihan rutin petugas keamanan.',
    riskOwner: '1. Security / GA\n2. HSE\n3. FMS',
    dueDate: '2026',
    isPriority: true,
    measurement:
      '1. Kesiapsiagaan pemeriksaan keamanan akses masuk dan pelaksanaan simulasi Code Black.\nTarget 100%\nNumerator : Jumlah titik akses utama dengan pemeriksaan HHMD/mirror & CCTV aktif 24 jam\nDenominator : Total titik akses utama rumah sakit',
    implementationSem1: '',
    evalSeveritySem1: 0,
    evalLikelihoodSem1: 0,
  },
  {
    uid: 'fms-risk-010',
    riskCategory: 'Hazard',
    riskGroup: 'Keamanan',
    risk: 'Pasien melarikan diri',
    penyebab: 'Pengawasan pasien berisiko tinggi (pasien psikiatri, demensia, atau rawat inap tertentu) belum optimal, akses keluar tangga darurat/parkir kurang terkontrol, serta respon koordinasi antar unit lambat.',
    impactDescription:
      '1. Ancaman keselamatan jiwa pasien di luar pengawasan medis rumah sakit.\n2. Tuntutan hukum dan keluhan berat dari keluarga pasien.\n3. Kerugian finansial dan penurunan citra mutu pelayanan rumah sakit.',
    severity: 5,
    likelihood: 1,
    mitigationPlan:
      '1. Identifikasi dini pasien berisiko melarikan diri saat asesmen awal dan pemasangan gelang identitas/monitoring khusus.\n2. Pengamanan akses pintu keluar lantai rawat inap, integrasi alarm pintu tangga darurat, dan pemantauan CCTV 24/7.\n3. Sosialisasi dan simulasi alur tanggap cepat pencarian pasien hilang bersama Security dan Keperawatan.',
    riskOwner: '1. Security / GA\n2. Keperawatan\n3. HSE',
    dueDate: '2026',
    isPriority: true,
    measurement:
      '1. Zero kejadian pasien melarikan diri (elopement) dari area rawat inap & IGD.\nTarget 100%\nNumerator : Jumlah hari operasional tanpa kejadian pasien melarikan diri\nDenominator : Total hari operasional rumah sakit dalam semester',
    implementationSem1: '95%',
    evalSeveritySem1: 3,
    evalLikelihoodSem1: 1,
  },

  // ===================== BAHAN DAN LIMBAH BERBAHAYA (B3) (1 Skenario) =====================
  {
    uid: 'fms-risk-011',
    riskCategory: 'Hazard',
    riskGroup: 'Bahan dan Limbah Berbahaya',
    risk: 'Kurangnya kesadaran dan kedisiplinan petugas (pihak ke-3) terhadap kepatuhan keselamatan kerja & penggunaan APD limbah B3',
    penyebab: 'Tingginya turnover petugas outsource pengangkut limbah B3, kurangnya induksi HSE berkala, dan belum optimalnya pengawasan penggunaan APD saat pemilahan serta pengangkutan ke TPS B3.',
    impactDescription:
      '1. Paparan infeksius, tertusuk jarum (NSI), atau tumpahan bahan kimia berbahaya bagi petugas dan lingkungan.\n2. Pencemaran lingkungan sekitar TPS B3 dan temuan audit lingkungan (KLHK/Dinas LH).\n3. Potensi sanksi administratif dan teguran akreditasi rumah sakit.',
    severity: 2,
    likelihood: 3,
    mitigationPlan:
      '1. Pelaksanaan induksi HSE wajib dan refreshment training pengelolaan limbah B3 serta penggunaan spill kit bagi seluruh petugas pihak ke-3.\n2. Penyediaan APD khusus limbah B3 (sarung tangan nitrile/heavy duty, apron tahan cairan, sepatu boots, masker, kacamata goggle) dan inspeksi kepatuhan harian.\n3. Evaluasi kinerja keselamatan kerja (KPI HSE) sebagai syarat perpanjangan kontrak vendor pihak ke-3.',
    riskOwner: '1. Kesling / HSE\n2. GA / Vendor Outsource\n3. FMS',
    dueDate: '2026',
    isPriority: true,
    measurement:
      '1. Kepatuhan penggunaan APD limbah B3 oleh petugas pihak ke-3.\nTarget 100%\nNumerator : Jumlah observasi petugas limbah B3 pihak ke-3 yang patuh menggunakan APD lengkap\nDenominator : Total observasi pengelolaan & pengangkutan limbah B3',
    implementationSem1: '100%',
    evalSeveritySem1: 2,
    evalLikelihoodSem1: 2,
  },

  // ===================== UTILITAS (1 Skenario) =====================
  {
    uid: 'fms-risk-012',
    riskCategory: 'Operational',
    riskGroup: 'Utilitas',
    risk: 'Risiko pasokan gas medis habis karena monitoring dan check list tidak berjalan dengan baik',
    penyebab: 'Pemeriksaan tekanan manifold sentral gas medis (O2, N2O, Vacuum, Compressed Air) tidak dilakukan sesuai jadwal shift, alarm tekanan rendah tidak terpantau, atau keterlambatan pemesanan ulang ke vendor.',
    impactDescription:
      '1. Terhentinya suplai oksigen pada pasien kritis di ICU, NICU, Kamar Operasi (OK), dan IGD yang berakibat fatal.\n2. Insiden keselamatan pasien kategori sentinel dan tuntutan hukum.\n3. Terganggunya seluruh layanan tindakan bedah dan rawat intensif.',
    severity: 5,
    likelihood: 3,
    mitigationPlan:
      '1. Penerapan checklist monitoring tekanan sentral gas medis per shift (3x sehari) dan digital logbook terverifikasi Supervisor FMS.\n2. Uji fungsi berkala master alarm & area alarm gas medis serta sistem auto-changeover manifold sekunder/cadangan.\n3. Penetapan batas minimum reorder stock (buffer minimal 3 hari operasional) dan perjanjian SLA pengiriman darurat 24 jam dengan pemasok gas medis.',
    riskOwner: '1. FMS\n2. HSE\n3. Procurement & Farmasi',
    dueDate: '2026',
    isPriority: true,
    measurement:
      '1. Ketersediaan pasokan gas medis 24/7 tanpa kekosongan & kepatuhan checklist per shift.\nTarget 100%\nNumerator : Jumlah shift dengan monitoring gas medis terlaksana lengkap & tekanan dalam batas aman\nDenominator : Total shift operasional dalam periode evaluasi',
    implementationSem1: '100%',
    evalSeveritySem1: 4,
    evalLikelihoodSem1: 1,
  },

  // ===================== PERALATAN MEDIS (1 Skenario) =====================
  {
    uid: 'fms-risk-013',
    riskCategory: 'Clinical/Patient Safety',
    riskGroup: 'Peralatan Medis',
    risk: 'Kegagalan fungsi peralatan medis life support akibat keterlambatan kalibrasi & preventive maintenance',
    penyebab: 'Penjadwalan kalibrasi eksternal BPFK/institusi terakreditasi belum terintegrasi dengan jadwal pemakaian alat di unit kritis, serta keterbatasan unit backup saat alat ditarik untuk preventive maintenance.',
    impactDescription:
      '1. Ketidakakuratan pembacaan atau kegagalan fungsi ventilator, defibrilator, syringe pump, dan patient monitor saat kondisi gawat darurat.\n2. Risiko cedera serius atau kematian pasien (sentinel event).\n3. Temuan mayor pada survei akreditasi rumah sakit terkait pengelolaan peralatan medis.',
    severity: 5,
    likelihood: 3,
    mitigationPlan:
      '1. Pemetaan inventaris seluruh alat medis life support beserta pengingat otomatis H-30 sebelum jatuh tempo kalibrasi & PM.\n2. Penyiapan unit cadangan (backup) untuk peralatan life support utama saat jadwal kalibrasi/PM berlangsung.\n3. Verifikasi stiker laik pakai, sertifikat kalibrasi aktif, dan uji fungsi harian oleh pengguna unit kritis bersama Elektromedis.',
    riskOwner: '1. Elektromedis / FMS\n2. Keperawatan (ICU/OK/IGD)\n3. HSE',
    dueDate: '2026',
    isPriority: true,
    measurement:
      '1. Persentase peralatan medis life support yang terkalibrasi aktif & terlaksana PM tepat waktu.\nTarget 100%\nNumerator : Jumlah alat medis life support berstiker laik pakai (kalibrasi & PM tepat waktu)\nDenominator : Total inventaris peralatan medis life support aktif',
    implementationSem1: '90%',
    evalSeveritySem1: 5,
    evalLikelihoodSem1: 1,
  },
];

export function createInitialSampleState(): HospitalWorkbookState {
  return {
    metadata: { ...DEFAULT_METADATA },
    risks: SAMPLE_HOSPITAL_RISKS.map((r) => ({ ...r })),
  };
}

export function createEmptyWorkbookState(): HospitalWorkbookState {
  return {
    metadata: { ...DEFAULT_METADATA },
    risks: [],
  };
}
