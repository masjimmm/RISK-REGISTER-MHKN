import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Database,
  FileSpreadsheet,
  HardHat,
  Layers,
  ListChecks,
  Lock,
  Menu,
  Printer,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  ActiveTab,
  ComputedHospitalRisk,
  DocumentMetadata,
  EvalRatingScale,
  EvaluationEvidenceFile,
  HospitalRiskRow,
  HospitalWorkbookState,
  PcraProjectRow,
  QualityIndicatorRow,
  ReferenceRegulation,
  RiskGroup,
  RiskLevel,
  RpnAccumulationMode,
  SemesterEvaluationEntry,
  YearlyRiskSnapshot,
} from './types/riskRegister';
import {
  DEFAULT_METADATA,
  DEFAULT_REGISTER_YEAR,
  createEmptyWorkbookState,
  createInitialSampleState,
  getCurrentYearString,
} from './data/hospitalSampleData';
import {
  computeAccumulatedEvaluationMetrics,
  computeDashboardAnalytics,
  computeHospitalRisks,
  computeYearlySnapshot,
  findDuplicateRisk,
  normalizeRiskGroupName,
} from './lib/riskEngine';
import {
  exportHospitalRiskRegisterExcel,
  exportMasterSpreadsheetExcel,
} from './lib/hospitalExcelExport';
import {
  AccessRole,
  AdminUser,
  DEFAULT_GAS_URL,
  GAS_AUTOSYNC_STORAGE_KEY,
  GAS_URL_STORAGE_KEY,
  GasSyncResult,
  SyncActionType,
  SyncLogEntry,
  createSyncLogEntry,
  fetchAdminUsers,
  fetchPcraProjects,
  findAdminByEmployeeId,
  formatGasUrlShort,
  isValidGasUrl,
  loadCachedAdminUsers,
  loadSyncLogs,
  pullWorkbookFromSheets,
  pushWorkbookToSheets,
  parseSsoSessionCredential,
  profilePhotoAction,
  resolveAccessRole,
  verifySsoLoginToken,
  saveAdminUsersToSheets,
  saveCachedAdminUsers,
  savePcraProjectsToSheets,
  saveSyncLogs,
  testGasEndpointConnection,
} from './lib/gasSync';
import { MAYAPADA_LOGO_DATA_URL } from './assets/mayapadaLogo';
import {
  DashboardQuickJumpIntent,
  HospitalDashboardView,
} from './components/HospitalDashboardView';
import { RiskAssessmentAllView } from './components/RiskAssessmentAllView';
import { ConsolidatedRiskView } from './components/ConsolidatedRiskView';
import { RiskAssessmentPriorityView } from './components/RiskAssessmentPriorityView';
import { EvalSem1PriorityView } from './components/EvalSem1PriorityView';
import { EvalSem1AllView } from './components/EvalSem1AllView';
import { EvaluasiSemesterView } from './components/EvaluasiSemesterView';
import {
  IndikatorMutuPrioritasView,
  isUntouchedLegacySeedIndicator,
} from './components/IndikatorMutuPrioritasView';
import {
  PcraView,
  createDefaultPcraProjects,
  normalizePcraProjects,
} from './components/PcraView';
import { DEFAULT_REGULATIONS, ReferensiView } from './components/ReferensiView';
import { RiskEditorModal } from './components/RiskEditorModal';
import { PinAdminModal } from './components/PinAdminModal';
import { ProfileAvatar, ProfilePhotoModal } from './components/ProfilePhotoModal';
import { SmartSearchModal } from './components/SmartSearchModal';
import { DecisionAuditModal } from './components/DecisionAuditModal';
import { PdfPreviewModal, loadSavedPdfConfig } from './components/PdfPreviewModal';
import {
  exportHospitalPdfDocument,
  mapTabToPdfScope,
  PdfSheetScope,
} from './lib/hospitalPdfExport';

const STORAGE_KEY = 'fmsga_mhk_risk_v3_84';
const SIDEBAR_STORAGE_KEY = 'hse_mhk_sidebar_collapsed_v1';
const REGULATIONS_STORAGE_KEY = 'hse_mhk_regulations_v1';
const QUALITY_INDICATORS_STORAGE_KEY = 'fmsga_mhk_indikator_mutu_v1';
const PCRA_PROJECTS_STORAGE_KEY = 'fmsga_mhk_pcra_v1';
const PCRA_SYNCED_YEARS_STORAGE_KEY = 'fmsga_mhk_pcra_synced_years_v1';
const PCRA_SEED_PROJECT_ID = 'pcra-cssd-autoclave';
const SESSION_PIN_STORAGE_KEY = 'fmsga_mhk_session_pin_v2';
const LEGACY_SESSION_PIN_STORAGE_KEY = 'fmsga_mhk_session_pin_v1';

interface StoredSession {
  pin: string;
  faceVerified: boolean;
  ssoName?: string;
  ssoEmployeeId?: string;
  userMustChange?: boolean;
}

function loadStoredSession(): StoredSession | null {
  try {
    // Sesi lama (sebelum verifikasi wajah) tidak berlaku lagi.
    sessionStorage.removeItem(LEGACY_SESSION_PIN_STORAGE_KEY);
    const raw = sessionStorage.getItem(SESSION_PIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (!parsed.pin) return null;
    const role = resolveAccessRole(parsed.pin, loadCachedAdminUsers());
    if (role === 'viewer') return null;
    // Mode Admin hanya untuk sesi yang sudah verifikasi wajah.
    if (role === 'admin' && !parsed.faceVerified) return null;
    return {
      pin: parsed.pin,
      faceVerified: Boolean(parsed.faceVerified),
      ssoName: parsed.ssoName,
      ssoEmployeeId: parsed.ssoEmployeeId,
      userMustChange: Boolean(parsed.userMustChange),
    };
  } catch {
    return null;
  }
}

interface NavItem {
  id: ActiveTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  // Warna pembeda tiap menu: ikon memakai `color`, kapsul cair memakai
  // gradien from->to mengikuti menu yang dituju. Tetap harmonis keluarga
  // biru-hijau Mayapada dengan aksen lembut, tidak norak.
  color: string;
  from: string;
  to: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3, color: '#005A9C', from: '#003B63', to: '#0077B6' },
  { id: 'consolidated', label: 'Consolidated Risk', icon: Layers, color: '#009E49', from: '#005A9C', to: '#009E49' },
  { id: 'all-risk', label: 'Risk Assessment All', icon: ListChecks, color: '#4F46E5', from: '#3730A3', to: '#6366F1' },
  { id: 'priority', label: 'Risk Assessment Priority', icon: ShieldAlert, color: '#E11D48', from: '#9F1239', to: '#F43F5E' },
  { id: 'eval-semester', label: 'Evaluasi Semester', icon: ClipboardCheck, color: '#7C3AED', from: '#5B21B6', to: '#8B5CF6' },
  { id: 'indikator-mutu', label: 'Indikator Mutu Prioritas', icon: Award, color: '#D97706', from: '#92400E', to: '#F59E0B' },
  { id: 'pcra', label: 'Risk Assessment PCRA', icon: HardHat, color: '#EA580C', from: '#9A3412', to: '#F97316' },
  { id: 'referensi', label: 'Panduan', icon: BookOpen, color: '#0F766E', from: '#134E4A', to: '#14B8A6' },
];

function sanitizeHseString(raw: unknown, fallback = ''): string {
  if (typeof raw !== 'string') return fallback;
  return raw.replace(/\bK3(?:RS|L)\b/gi, 'HSE');
}

function normalizeWorkbookState(raw: unknown): HospitalWorkbookState {
  if (!raw || typeof raw !== 'object') return createEmptyWorkbookState();
  const obj = raw as Partial<HospitalWorkbookState>;
  const rawMeta = (obj.metadata ?? {}) as Partial<DocumentMetadata>;

  const rawUnitFull = sanitizeHseString(rawMeta.unitFullName, DEFAULT_METADATA.unitFullName);
  const metadata: DocumentMetadata = {
    namaInstansi: sanitizeHseString(rawMeta.namaInstansi, DEFAULT_METADATA.namaInstansi),
    unit: sanitizeHseString(rawMeta.unit, DEFAULT_METADATA.unit),
    unitFullName:
      !rawUnitFull || rawUnitFull.includes('(')
        ? DEFAULT_METADATA.unitFullName
        : rawUnitFull,
    tahun: sanitizeHseString(rawMeta.tahun, DEFAULT_METADATA.tahun),
  };

  const risks: HospitalRiskRow[] = Array.isArray(obj.risks)
    ? obj.risks.map((r, i) => {
        const normalizedEntries: SemesterEvaluationEntry[] | undefined = Array.isArray(
          r.semesterEvaluations
        )
          ? r.semesterEvaluations.map((entry, idx) => ({
              id:
                typeof entry?.id === 'string' && entry.id.trim()
                  ? entry.id
                  : `sem-${idx + 1}`,
              periodLabel: sanitizeHseString(
                entry?.periodLabel,
                `Semester ${idx + 1} (6 Bulan)`
              ),
              implementation: sanitizeHseString(entry?.implementation, ''),
              residualSeverity:
                entry?.residualSeverity >= 1 && entry?.residualSeverity <= 5
                  ? entry.residualSeverity
                  : 0,
              residualLikelihood:
                entry?.residualLikelihood >= 1 && entry?.residualLikelihood <= 5
                  ? entry.residualLikelihood
                  : 0,
              evidences: Array.isArray(entry?.evidences)
                ? entry.evidences
                    .filter(
                      (ev): ev is EvaluationEvidenceFile =>
                        Boolean(ev) &&
                        typeof ev.name === 'string' &&
                        typeof ev.dataUrl === 'string'
                    )
                    .map((ev, evIdx) => ({
                      id:
                        typeof ev.id === 'string' && ev.id.trim()
                          ? ev.id
                          : `ev-${idx + 1}-${evIdx + 1}`,
                      name: ev.name,
                      mimeType: ev.mimeType || 'application/octet-stream',
                      size: Number(ev.size) || 0,
                      dataUrl: ev.dataUrl,
                      uploadedAt: ev.uploadedAt || new Date().toISOString(),
                    }))
                : [],
            }))
          : undefined;

        const rpnAccumulationMode: RpnAccumulationMode | undefined =
          r.rpnAccumulationMode === 'latest' || r.rpnAccumulationMode === 'sum'
            ? r.rpnAccumulationMode
            : undefined;

        return {
          uid: typeof r.uid === 'string' && r.uid.trim() ? r.uid : `fms-risk-${i + 1}`,
          riskId: sanitizeHseString(r.riskId, '').trim(),
          riskCategory: r.riskCategory || 'Hazard',
          riskGroup: normalizeRiskGroupName(r.riskGroup),
          risk: sanitizeHseString(r.risk, ''),
          penyebab: sanitizeHseString(r.penyebab, ''),
          impactDescription: sanitizeHseString(r.impactDescription, ''),
          severity: r.severity >= 1 && r.severity <= 5 ? r.severity : 1,
          likelihood: r.likelihood >= 1 && r.likelihood <= 5 ? r.likelihood : 1,
          mitigationPlan: sanitizeHseString(r.mitigationPlan, ''),
          riskOwner: sanitizeHseString(r.riskOwner, '1. FMS\n2. HSE'),
          dueDate: sanitizeHseString(r.dueDate, metadata.tahun || getCurrentYearString()),
          isPriority: Boolean(r.isPriority),
          measurement: sanitizeHseString(r.measurement, ''),
          implementationSem1: sanitizeHseString(r.implementationSem1, ''),
          evalSeveritySem1:
            r.evalSeveritySem1 >= 1 && r.evalSeveritySem1 <= 5 ? r.evalSeveritySem1 : 0,
          evalLikelihoodSem1:
            r.evalLikelihoodSem1 >= 1 && r.evalLikelihoodSem1 <= 5 ? r.evalLikelihoodSem1 : 0,
          semesterEvaluations: normalizedEntries,
          rpnAccumulationMode,
        };
      })
    : [];

  return { metadata, risks };
}

function loadInitialLocalState(): HospitalWorkbookState {
  // Risk register bersifat per tahun: aplikasi dibuka pada tahun register aktif
  // (2027, tahun yang terisi). Data lokal tahun lain tidak ditampilkan;
  // isi tahun aktif ditarik dari Sheets.
  const currentYear = DEFAULT_REGISTER_YEAR;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyWorkbookState(currentYear);
    const parsed = normalizeWorkbookState(JSON.parse(raw));
    if (parsed.metadata.tahun !== currentYear) {
      return createEmptyWorkbookState(currentYear);
    }
    return parsed;
  } catch {
    return createEmptyWorkbookState(currentYear);
  }
}

function loadInitialTab(): ActiveTab {
  // Deep-link tab, mis. https://riskregisterfmsga.my.id/?tab=pcra langsung
  // membuka Risk Assessment PCRA (tahun register aktif, 2027).
  try {
    const tab = new URLSearchParams(window.location.search).get('tab');
    if (tab && NAV_ITEMS.some((item) => item.id === tab)) {
      return tab as ActiveTab;
    }
  } catch {
    // Abaikan; jatuh ke dashboard.
  }
  return 'dashboard';
}

export default function App() {
  const [state, setState] = useState<HospitalWorkbookState>(loadInitialLocalState);
  const [activeTab, setActiveTab] = useState<ActiveTab>(loadInitialTab);

  // Jaga URL tetap mencerminkan tab aktif agar tautannya bisa disalin/dibagikan.
  useEffect(() => {
    try {
      const url = new URL(window.location.href);
      if (activeTab === 'dashboard') {
        url.searchParams.delete('tab');
      } else {
        url.searchParams.set('tab', activeTab);
      }
      window.history.replaceState(null, '', url);
    } catch {
      // Abaikan bila URL tidak bisa diubah.
    }
  }, [activeTab]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Default sidebar tertutup/ciut (ikon saja) setiap halaman pertama
  // dibuka; pengguna mengembangkannya lewat panah di tepi sidebar.
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(true);

  const navRef = useRef<HTMLElement | null>(null);
  const navItemRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const navIndicatorRef = useRef<HTMLSpanElement | null>(null);
  const [hoveredNavTab, setHoveredNavTab] = useState<ActiveTab | null>(null);
  // Keadaan animasi indikator cair: tepi atas & bawah bergerak dengan pegas
  // berbeda kekakuan, tepi depan meluncur cepat, tepi belakang menyusul
  // lebih lambat, sehingga kapsul biru-hijau memanjang seperti air tertarik
  // lalu menyusut elastis saat tiba. Ditulis langsung ke DOM (tanpa render
  // ulang React) agar tetap 60fps dan ringan.
  const navLiquidRef = useRef<{
    top: number;
    bottom: number;
    vTop: number;
    vBottom: number;
    targetTop: number;
    targetBottom: number;
    raf: number | null;
    lastTs: number;
    initialized: boolean;
  }>({
    top: 0,
    bottom: 0,
    vTop: 0,
    vBottom: 0,
    targetTop: 0,
    targetBottom: 0,
    raf: null,
    lastTs: 0,
    initialized: false,
  });

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const [admins, setAdmins] = useState<AdminUser[]>(loadCachedAdminUsers);
  const [activePin, setActivePin] = useState<string | null>(
    () => loadStoredSession()?.pin ?? null
  );
  const [userMustChange, setUserMustChange] = useState<boolean>(
    () => Boolean(loadStoredSession()?.userMustChange)
  );
  const accessRole: AccessRole = useMemo(
    () => resolveAccessRole(activePin, admins),
    [activePin, admins]
  );
  const currentAdmin = useMemo(
    () => (accessRole === 'admin' ? findAdminByEmployeeId(activePin, admins) : null),
    [accessRole, activePin, admins]
  );
  const isAdmin = accessRole === 'admin';
  const isPsqrm = accessRole === 'psqrm';
  const isUser = accessRole === 'user';
  const ssoUser = useMemo(
    () => (isUser ? parseSsoSessionCredential(activePin) : null),
    [isUser, activePin]
  );
  // User (akun ID+password / SSO HSE) boleh input/edit data seperti Admin, termasuk Hapus
  // Proyek PCRA, tetapi panel Admin & Sheets/Kelola Admin khusus Admin.
  // Foto profil per akun (User/Admin/PSQRM): tampil di kapsul nama sidebar,
  // bisa diinput/diganti/dihapus sendiri, fallback inisial bila belum ada.
  const profileIdentity = useMemo(() => {
    if (isAdmin && currentAdmin) {
      return { key: `admin:${currentAdmin.employeeId}`, name: currentAdmin.name, roleLabel: 'Admin' };
    }
    if (isUser && ssoUser) {
      return { key: `user:${ssoUser.employeeId}`, name: ssoUser.name, roleLabel: 'User' };
    }
    if (isPsqrm) {
      return { key: 'psqrm:shared', name: 'PSQRM', roleLabel: 'PSQRM' };
    }
    return null;
  }, [isAdmin, currentAdmin, isUser, ssoUser, isPsqrm]);
  const [profilePhoto, setProfilePhoto] = useState<string | null>(null);
  const [profilePhotoOpen, setProfilePhotoOpen] = useState(false);
  const [profilePhotoSaving, setProfilePhotoSaving] = useState(false);
  const canEditData = isAdmin || isUser;
  const canEvaluate = isAdmin || isPsqrm || isUser;
  // Munculkan pop-up login otomatis saat masuk / refresh web jika belum login
  const [adminModalOpen, setAdminModalOpen] = useState<boolean>(
    () =>
      loadStoredSession() === null &&
      !new URLSearchParams(window.location.search).get('sso')
  );

  // Bersihkan URL lama v1/v2/v3/v4 & selalu default ke DEFAULT_GAS_URL terverifikasi
  const [gasUrl, setGasUrl] = useState<string>(() => {
    try {
      localStorage.removeItem('hse_mhk_gas_web_app_url_v1');
      localStorage.removeItem('hse_mhk_gas_web_app_url_v2');
      localStorage.removeItem('hse_mhk_gas_web_app_url_v3');
      localStorage.removeItem('hse_mhk_gas_web_app_url_v4');
      const saved = localStorage.getItem(GAS_URL_STORAGE_KEY);
      if (saved && saved.trim() && isValidGasUrl(saved.trim())) return saved.trim();
      return DEFAULT_GAS_URL;
    } catch {
      return DEFAULT_GAS_URL;
    }
  });
  const [autoSync, setAutoSync] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(GAS_AUTOSYNC_STORAGE_KEY);
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [syncStatus, setSyncStatus] = useState<{
    state: 'idle' | 'syncing' | 'ok' | 'error';
    message?: string;
    lastSync?: string;
  }>({ state: 'idle' });
  const [syncLogs, setSyncLogs] = useState<SyncLogEntry[]>(loadSyncLogs);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRisk, setEditingRisk] = useState<HospitalRiskRow | null>(null);
  const [editorDefaultPriority, setEditorDefaultPriority] = useState(false);

  const [smartSearchOpen, setSmartSearchOpen] = useState(false);
  const [auditRisk, setAuditRisk] = useState<ComputedHospitalRisk | null>(null);
  const [highlightedUid, setHighlightedUid] = useState<string | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const [highlightedIndicatorId, setHighlightedIndicatorId] = useState<string | null>(null);
  const highlightIndicatorTimerRef = useRef<number | null>(null);

  const [jumpPresetLevel, setJumpPresetLevel] = useState<RiskLevel | 'ALL'>('ALL');
  const [jumpPresetGroup, setJumpPresetGroup] = useState<RiskGroup | 'ALL'>('ALL');
  const [jumpPresetEvalScope, setJumpPresetEvalScope] = useState<'all' | 'priority'>('all');
  const [jumpPresetEvalStatus, setJumpPresetEvalStatus] = useState<'ALL' | 'EVALUATED' | 'PENDING'>('ALL');
  const [jumpPresetNonce, setJumpPresetNonce] = useState(0);

  const [regulations, setRegulations] = useState<ReferenceRegulation[]>(() => {
    try {
      const raw = localStorage.getItem(REGULATIONS_STORAGE_KEY);
      if (!raw) return DEFAULT_REGULATIONS;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_REGULATIONS;
      return parsed.map((reg: ReferenceRegulation) => ({
        ...reg,
        category:
          String(reg.category).trim().toLowerCase() === 'renovasi konstruksi'
            ? 'Konstruksi dan Renovasi'
            : reg.category,
      }));
    } catch {
      return DEFAULT_REGULATIONS;
    }
  });

  const [qualityIndicatorsByYear, setQualityIndicatorsByYear] = useState<
    Record<string, QualityIndicatorRow[]>
  >(() => {
    try {
      const raw = localStorage.getItem(QUALITY_INDICATORS_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      const clean = (list: unknown): QualityIndicatorRow[] =>
        Array.isArray(list)
          ? list.filter(
              (item: QualityIndicatorRow) =>
                Boolean(item) && !isUntouchedLegacySeedIndicator(item)
            )
          : [];
      if (Array.isArray(parsed)) {
        return { [DEFAULT_REGISTER_YEAR]: clean(parsed) };
      }
      if (parsed && typeof parsed === 'object') {
        const byYear: Record<string, QualityIndicatorRow[]> = {};
        Object.entries(parsed as Record<string, unknown>).forEach(([yr, list]) => {
          byYear[yr] = clean(list);
        });
        return byYear;
      }
      return {};
    } catch {
      return {};
    }
  });
  const qualityIndicators = qualityIndicatorsByYear[state.metadata.tahun] ?? [];
  const setQualityIndicators = useCallback(
    (updater: (prev: QualityIndicatorRow[]) => QualityIndicatorRow[]) => {
      setQualityIndicatorsByYear((prevByYear) => ({
        ...prevByYear,
        [state.metadata.tahun]: updater(prevByYear[state.metadata.tahun] ?? []),
      }));
    },
    [state.metadata.tahun]
  );

  const [pcraProjectsByYear, setPcraProjectsByYear] = useState<
    Record<string, PcraProjectRow[]>
  >(() => {
    const currentYear = DEFAULT_REGISTER_YEAR;
    try {
      const raw = localStorage.getItem(PCRA_PROJECTS_STORAGE_KEY);
      if (!raw) return { [currentYear]: createDefaultPcraProjects(currentYear) };
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return {
          [currentYear]:
            parsed.length > 0 ? normalizePcraProjects(parsed, currentYear) : [],
        };
      }
      if (parsed && typeof parsed === 'object') {
        const byYear: Record<string, PcraProjectRow[]> = {};
        Object.entries(parsed as Record<string, unknown>).forEach(([yr, list]) => {
          byYear[yr] =
            Array.isArray(list) && list.length > 0 ? normalizePcraProjects(list, yr) : [];
        });
        return byYear;
      }
      return { [currentYear]: createDefaultPcraProjects(currentYear) };
    } catch {
      return { [currentYear]: createDefaultPcraProjects(currentYear) };
    }
  });
  const pcraProjects = pcraProjectsByYear[state.metadata.tahun] ?? [];
  const setPcraProjects = useCallback(
    (updater: (prev: PcraProjectRow[]) => PcraProjectRow[]) => {
      setPcraProjectsByYear((prevByYear) => ({
        ...prevByYear,
        [state.metadata.tahun]: updater(prevByYear[state.metadata.tahun] ?? []),
      }));
    },
    [state.metadata.tahun]
  );

  // Snapshot tren tahun pembanding diambil dari data aktual Google Sheets,
  // bukan baseline manual/localStorage.
  const [yearlySnapshots, setYearlySnapshots] = useState<Record<string, YearlyRiskSnapshot>>({});

  const [exportingExcel, setExportingExcel] = useState(false);
  const [pdfMenuOpen, setPdfMenuOpen] = useState(false);
  const [pdfPreviewOpen, setPdfPreviewOpen] = useState(false);
  const [pdfPreviewScope, setPdfPreviewScope] = useState<PdfSheetScope>('consolidated');
  const [printAllMode, setPrintAllMode] = useState(false);
  const pdfMenuRef = useRef<HTMLDivElement | null>(null);
  const autoSyncTimerRef = useRef<number | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Muat foto profil akun yang login: cache perangkat tampil duluan, lalu
  // disegarkan dari Sheets. Foto lokal yang belum sempat tersinkron (backend
  // lama) diunggah otomatis begitu backend mendukung.
  useEffect(() => {
    if (!profileIdentity || !activePin) {
      setProfilePhoto(null);
      return;
    }
    const cacheKey = `fmsga_mhk_profile_photo_${profileIdentity.key}`;
    let cached: string | null = null;
    try {
      cached = localStorage.getItem(cacheKey);
    } catch {
      cached = null;
    }
    setProfilePhoto(cached);
    let cancelled = false;
    void profilePhotoAction(gasUrl, activePin, 'get').then(async (result) => {
      if (cancelled || !result.supported || !result.ok) return;
      if (result.photo) {
        setProfilePhoto(result.photo);
        try {
          localStorage.setItem(cacheKey, result.photo);
        } catch {
          // abaikan error penyimpanan
        }
      } else if (cached) {
        const pushed = await profilePhotoAction(gasUrl, activePin, 'save', cached);
        if (!cancelled && pushed.ok && pushed.photo) setProfilePhoto(pushed.photo);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [profileIdentity, activePin, gasUrl]);

  const handleSaveProfilePhoto = useCallback(
    async (photo: string) => {
      if (!profileIdentity || !activePin) return;
      setProfilePhotoSaving(true);
      setProfilePhoto(photo);
      try {
        localStorage.setItem(`fmsga_mhk_profile_photo_${profileIdentity.key}`, photo);
      } catch {
        // abaikan error penyimpanan
      }
      const result = await profilePhotoAction(gasUrl, activePin, 'save', photo);
      setProfilePhotoSaving(false);
      setProfilePhotoOpen(false);
      showToast(
        result.ok
          ? 'Foto profil tersimpan permanen per akun.'
          : result.supported
            ? `Foto tampil di perangkat ini, tetapi gagal tersimpan ke server: ${result.message}`
            : 'Foto profil tersimpan di perangkat ini. Agar permanen lintas perangkat, redeploy Code.gs terbaru dari menu Admin & Sheets.'
      );
    },
    [profileIdentity, activePin, gasUrl, showToast]
  );

  const handleDeleteProfilePhoto = useCallback(async () => {
    if (!profileIdentity || !activePin) return;
    setProfilePhotoSaving(true);
    setProfilePhoto(null);
    try {
      localStorage.removeItem(`fmsga_mhk_profile_photo_${profileIdentity.key}`);
    } catch {
      // abaikan error penyimpanan
    }
    const result = await profilePhotoAction(gasUrl, activePin, 'delete');
    setProfilePhotoSaving(false);
    setProfilePhotoOpen(false);
    showToast(
      result.ok || !result.supported
        ? 'Foto profil dihapus. Kapsul nama kembali memakai inisial.'
        : `Foto terhapus di perangkat ini, tetapi gagal di server: ${result.message}`
    );
  }, [profileIdentity, activePin, gasUrl, showToast]);

  const notifyReadOnlyLock = useCallback(() => {
    if (isPsqrm) {
      showToast(
        'Mode PSQRM: Anda dapat mengisi Evaluasi Semester 1–2 & Penilaian Residual PCRA. Edit master data khusus Admin FMSGA.'
      );
      return;
    }
    if (isUser) {
      showToast('Mode User: input data bisa, panel Admin & pengaturan khusus Admin tidak tersedia.');
      return;
    }
    showToast('Mode Lihat Saja · Login Admin pakai nomor ID atau masukkan PIN PSQRM untuk melanjutkan.');
  }, [isPsqrm, isUser, showToast]);

  // Daftar admin dari Google Sheets (sheet "Admin Users"); sebelum Code.gs
  // terbaru ter-deploy, aplikasi memakai dua admin awal + cache lokal.
  useEffect(() => {
    let cancelled = false;
    void fetchAdminUsers(gasUrl).then((remote) => {
      if (cancelled || !remote || remote.admins.length === 0) return;
      setAdmins((prev) => {
        const merged = remote.admins.map((admin) => ({
          ...admin,
          hasFace:
            admin.hasFace ||
            Boolean(prev.find((a) => a.employeeId === admin.employeeId)?.hasFace),
        }));
        saveCachedAdminUsers(merged);
        return merged;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [gasUrl]);


  // SSO dari HSE MHKN: ?tab=pcra&sso=TOKEN (satu kali pakai). Token langsung
  // dibersihkan dari URL, diverifikasi server, lalu sesi User dibuat.
  // Gagal/kedaluwarsa/belum dikonfigurasi = kembali ke login normal.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const token = params.get('sso');
    if (!token) return;
    params.delete('sso');
    const qs = params.toString();
    window.history.replaceState(
      null,
      '',
      `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`
    );
    let cancelled = false;
    void verifySsoLoginToken(gasUrl, token).then((result) => {
      if (cancelled) return;
      if (result.ok && result.sessionToken && result.user) {
        try {
          sessionStorage.setItem(
            SESSION_PIN_STORAGE_KEY,
            JSON.stringify({
              pin: result.sessionToken,
              faceVerified: false,
              ssoName: result.user.name,
              ssoEmployeeId: result.user.employeeId,
            })
          );
        } catch {
          // ignore storage errors
        }
        setActivePin(result.sessionToken);
        setAdminModalOpen(false);
        showToast(result.message);
      } else {
        showToast(result.message);
        setAdminModalOpen(true);
      }
    });
    return () => {
      cancelled = true;
    };
    // Hanya sekali saat aplikasi dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSaveAdminUsers = useCallback(
    async (next: AdminUser[]): Promise<{ ok: boolean; message: string }> => {
      setAdmins(next);
      saveCachedAdminUsers(next);
      if (!activePin) {
        return { ok: false, message: 'Sesi Admin tidak ditemukan. Login ulang lalu coba lagi.' };
      }
      const result = await saveAdminUsersToSheets(gasUrl, activePin, next);
      if (result.ok && result.admins && result.admins.length > 0) {
        const merged = result.admins.map((admin) => ({
          ...admin,
          hasFace:
            admin.hasFace ||
            Boolean(next.find((a) => a.employeeId === admin.employeeId)?.hasFace),
        }));
        setAdmins(merged);
        saveCachedAdminUsers(merged);
        return { ok: true, message: 'Daftar admin tersimpan permanen di Google Sheets.' };
      }
      return {
        ok: false,
        message:
          'Daftar admin tersimpan di perangkat ini, tetapi belum permanen lintas perangkat. ' +
          'Salin Code.gs terbaru dari menu Admin & Sheets ke Apps Script lalu Deploy versi baru. ' +
          `(${result.message})`,
      };
    },
    [activePin, gasUrl]
  );

  const handleFaceStatusChange = useCallback((employeeId: string, hasFace: boolean) => {
    setAdmins((prev) => {
      const next = prev.map((admin) =>
        admin.employeeId === employeeId ? { ...admin, hasFace } : admin
      );
      saveCachedAdminUsers(next);
      return next;
    });
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    try {
      localStorage.setItem(REGULATIONS_STORAGE_KEY, JSON.stringify(regulations));
    } catch {
      // ignore storage quota errors
    }
  }, [regulations]);

  useEffect(() => {
    try {
      localStorage.setItem(
        QUALITY_INDICATORS_STORAGE_KEY,
        JSON.stringify(qualityIndicatorsByYear)
      );
    } catch {
      // ignore storage quota errors
    }
  }, [qualityIndicatorsByYear]);

  useEffect(() => {
    try {
      localStorage.setItem(PCRA_PROJECTS_STORAGE_KEY, JSON.stringify(pcraProjectsByYear));
    } catch {
      // ignore storage quota errors
    }
  }, [pcraProjectsByYear]);

  /* ======================== PCRA GOOGLE SHEETS SYNC ======================== */
  // PCRA tersimpan per tahun di sheet "PCRA <tahun>". Bila sheet tahun itu
  // belum pernah dibuat, data lokal perangkat diunggah (migrasi) — tidak
  // ditimpa kosong. Bila sheet sudah ada, Sheets sumber kebenaran, kecuali
  // perangkat ini belum pernah sinkron dan punya proyek lokal yang belum ada
  // di Sheets: proyek itu digabung lalu diunggah agar tidak hilang.
  const pcraProjectsByYearRef = useRef(pcraProjectsByYear);
  useEffect(() => {
    pcraProjectsByYearRef.current = pcraProjectsByYear;
  }, [pcraProjectsByYear]);
  const pcraReadyYearsRef = useRef<Set<string>>(new Set());
  const pcraPendingRef = useRef<Record<string, PcraProjectRow[]>>({});
  const pcraPullAttemptedRef = useRef<Set<string>>(new Set());

  const isPcraYearSynced = useCallback((yr: string): boolean => {
    try {
      const raw = localStorage.getItem(PCRA_SYNCED_YEARS_STORAGE_KEY);
      const list = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(list) && list.includes(yr);
    } catch {
      return false;
    }
  }, []);

  const markPcraYearSynced = useCallback((yr: string) => {
    try {
      const raw = localStorage.getItem(PCRA_SYNCED_YEARS_STORAGE_KEY);
      const list = raw ? (JSON.parse(raw) as unknown) : [];
      const years = Array.isArray(list) ? list.filter((y) => typeof y === 'string') : [];
      if (!years.includes(yr)) years.push(yr);
      localStorage.setItem(PCRA_SYNCED_YEARS_STORAGE_KEY, JSON.stringify(years));
    } catch {
      // abaikan error penyimpanan
    }
  }, []);

  const pushPcraToSheets = useCallback(
    async (yr: string, projects: PcraProjectRow[]): Promise<boolean> => {
      if (!activePin || !canEvaluate) return false;
      const result = await savePcraProjectsToSheets(gasUrl, activePin, yr, projects);
      if (result.ok) {
        markPcraYearSynced(yr);
      } else {
        showToast(`Sinkronisasi PCRA gagal: ${result.message}`);
      }
      return result.ok;
    },
    [activePin, canEvaluate, gasUrl, markPcraYearSynced, showToast]
  );

  const triggerPcraSync = useCallback(
    (yr: string, projects: PcraProjectRow[]) => {
      if (!activePin || !canEvaluate) return;
      if (!pcraReadyYearsRef.current.has(yr)) {
        pcraPendingRef.current[yr] = projects;
        return;
      }
      void pushPcraToSheets(yr, projects);
    },
    [activePin, canEvaluate, pushPcraToSheets]
  );

  useEffect(() => {
    const yr = state.metadata.tahun;
    const attemptKey = `${yr}:${activePin && canEvaluate ? 'auth' : 'viewer'}`;
    if (pcraPullAttemptedRef.current.has(attemptKey)) return;
    pcraPullAttemptedRef.current.add(attemptKey);
    let cancelled = false;
    void (async () => {
      const result = await fetchPcraProjects(gasUrl, yr);
      if (cancelled) return;
      const local = pcraProjectsByYearRef.current[yr] ?? [];
      const seedOnly = local.length === 1 && local[0].id === PCRA_SEED_PROJECT_ID;
      let finalProjects: PcraProjectRow[] | null = null;
      let shouldPush = false;

      if (result.ok && result.hasData) {
        const remote =
          result.projects.length > 0 ? normalizePcraProjects(result.projects, yr) : [];
        const remoteIds = new Set(remote.map((p) => p.id));
        const localOnly = seedOnly
          ? []
          : local.filter((p) => !remoteIds.has(p.id));
        if (!isPcraYearSynced(yr) && localOnly.length > 0) {
          finalProjects = [...localOnly, ...remote];
          shouldPush = true;
        } else {
          finalProjects = remote;
          markPcraYearSynced(yr);
        }
      } else if (result.ok && !result.hasData) {
        if (!seedOnly && local.length > 0) {
          finalProjects = local;
          shouldPush = true;
        }
      }

      if (finalProjects) {
        const pending = pcraPendingRef.current[yr];
        if (pending) {
          const pendingIds = new Set(pending.map((p) => p.id));
          finalProjects = [
            ...pending,
            ...finalProjects.filter((p) => !pendingIds.has(p.id)),
          ];
          shouldPush = true;
          delete pcraPendingRef.current[yr];
        }
        const settled = finalProjects;
        setPcraProjectsByYear((prev) => ({ ...prev, [yr]: settled }));
        pcraReadyYearsRef.current.add(yr);
        if (shouldPush && activePin && canEvaluate) {
          const ok = await pushPcraToSheets(yr, settled);
          if (ok && !isPcraYearSynced(yr)) markPcraYearSynced(yr);
        }
      } else {
        pcraReadyYearsRef.current.add(yr);
        const pending = pcraPendingRef.current[yr];
        if (pending) {
          delete pcraPendingRef.current[yr];
          if (activePin && canEvaluate) void pushPcraToSheets(yr, pending);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    state.metadata.tahun,
    gasUrl,
    activePin,
    canEvaluate,
    isPcraYearSynced,
    markPcraYearSynced,
    pushPcraToSheets,
  ]);

  // Tren dashboard: tarik data aktual tahun pembanding (tahun terpilih - 1)
  // dari Google Sheets setiap tahun yang dibuka berubah.
  useEffect(() => {
    const currentYearNum = Number.parseInt(state.metadata.tahun, 10);
    if (!currentYearNum) return;
    const prevYear = String(currentYearNum - 1);
    let cancelled = false;
    void (async () => {
      const result = await pullWorkbookFromSheets(gasUrl, undefined, prevYear, {
        fallbackLatest: false,
      });
      if (cancelled) return;
      if (result.ok && result.data) {
        const snapshot = computeYearlySnapshot(prevYear, result.data.risks ?? []);
        setYearlySnapshots((prev) => ({ ...prev, [prevYear]: snapshot }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [state.metadata.tahun, gasUrl]);

  useEffect(() => {
    if (!pdfMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (pdfMenuRef.current && !pdfMenuRef.current.contains(e.target as Node)) {
        setPdfMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [pdfMenuOpen]);

  useEffect(() => {
    const onAfterPrint = () => setPrintAllMode(false);
    window.addEventListener('afterprint', onAfterPrint);
    return () => window.removeEventListener('afterprint', onAfterPrint);
  }, []);

  const computedRisks = useMemo(() => computeHospitalRisks(state.risks), [state.risks]);
  const analytics = useMemo(() => computeDashboardAnalytics(computedRisks), [computedRisks]);
  const visibleNavItems = NAV_ITEMS;

  const normalizedNavTab: ActiveTab =
    activeTab === 'eval-all' || activeTab === 'eval-priority' ? 'eval-semester' : activeTab;
  const activeNav =
    visibleNavItems.find((n) => n.id === normalizedNavTab) ?? visibleNavItems[0] ?? NAV_ITEMS[0];
  // Penunjuk menu biru-hijau seperti air tertarik: kapsul mengalir ke menu
  // yang di-hover/diklik, memanjang elastis selama berpindah, lalu menyusut
  // halus saat tiba; kursor pergi, kapsul mengalir balik ke menu aktif.
  const moveNavIndicator = useCallback((tabId: ActiveTab, immediate = false) => {
    const btn = navItemRefs.current.get(tabId);
    const nav = navRef.current;
    const el = navIndicatorRef.current;
    if (!btn || !nav || !el) return;
    const navItem = NAV_ITEMS.find((n) => n.id === tabId);
    if (navItem) {
      el.style.setProperty('--nav-from', navItem.from);
      el.style.setProperty('--nav-to', navItem.to);
    }
    const top =
      btn.getBoundingClientRect().top - nav.getBoundingClientRect().top + nav.scrollTop;
    const anim = navLiquidRef.current;
    anim.targetTop = top;
    anim.targetBottom = top + btn.offsetHeight;

    const paint = () => {
      const targetHeight = Math.max(anim.targetBottom - anim.targetTop, 8);
      // Tinggi normal kapsul persis setinggi baris menu. Saat berpindah,
      // kapsul memanjang elastis seperti cairan tertarik (maks +32px,
      // menyempit + sedikit blur saat melaju, lalu menyusut halus saat
      // tiba). Kapsul selalu di lapisan bawah (z-0) dan teks menu di atasnya
      // (z-10), jadi regangan ini tidak pernah menutupi teks tetangga.
      const rawHeight = Math.max(anim.bottom - anim.top, 8);
      const height = Math.min(rawHeight, targetHeight + 32);
      const center = (anim.top + anim.bottom) / 2;
      const stretch = height / targetHeight;
      const squeeze = Math.max(0.9, 1 - Math.max(0, stretch - 1) * 0.16);
      const blur = Math.min(1.1, Math.max(0, stretch - 1) * 1.6);
      el.style.top = `${center - height / 2}px`;
      el.style.height = `${height}px`;
      el.style.transform = `scaleX(${squeeze.toFixed(4)})`;
      el.style.filter = blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : '';
      el.style.opacity = stretch > 1.05 ? '0.94' : '1';
    };

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (immediate || reduced || !anim.initialized) {
      anim.top = anim.targetTop;
      anim.bottom = anim.targetBottom;
      anim.vTop = 0;
      anim.vBottom = 0;
      anim.initialized = true;
      if (anim.raf !== null) cancelAnimationFrame(anim.raf);
      anim.raf = null;
      paint();
      return;
    }
    if (anim.raf !== null) return; // loop berjalan, target baru saja diperbarui
    anim.lastTs = 0;
    const step = (ts: number) => {
      const dt = anim.lastTs ? Math.min((ts - anim.lastTs) / 1000, 0.032) : 1 / 60;
      anim.lastTs = ts;
      const movingDown =
        (anim.targetTop + anim.targetBottom) / 2 >= (anim.top + anim.bottom) / 2;
      // Tepi depan kaku & cepat meluncur, tepi belakang lunak & jauh
      // menyusul: kapsul benar-benar tertarik memanjang seperti cairan,
      // bukan sekadar kapsul bulat yang berpindah tempat.
      const kTop = movingDown ? 120 : 340;
      const kBottom = movingDown ? 340 : 120;
      const cTop = movingDown ? 20 : 30;
      const cBottom = movingDown ? 30 : 20;
      anim.vTop += ((anim.targetTop - anim.top) * kTop - anim.vTop * cTop) * dt;
      anim.vBottom += ((anim.targetBottom - anim.bottom) * kBottom - anim.vBottom * cBottom) * dt;
      anim.top += anim.vTop * dt;
      anim.bottom += anim.vBottom * dt;
      paint();
      const settled =
        Math.abs(anim.targetTop - anim.top) < 0.4 &&
        Math.abs(anim.targetBottom - anim.bottom) < 0.4 &&
        Math.abs(anim.vTop) < 6 &&
        Math.abs(anim.vBottom) < 6;
      if (settled) {
        anim.top = anim.targetTop;
        anim.bottom = anim.targetBottom;
        anim.vTop = 0;
        anim.vBottom = 0;
        anim.raf = null;
        paint();
        return;
      }
      anim.raf = requestAnimationFrame(step);
    };
    anim.raf = requestAnimationFrame(step);
  }, []);

  useEffect(() => {
    const target = hoveredNavTab ?? normalizedNavTab;
    moveNavIndicator(target);
    // Ukur ulang setelah transisi ciut/mengembang sidebar selesai.
    const t = window.setTimeout(() => moveNavIndicator(target), 480);
    const onResize = () => moveNavIndicator(target, true);
    window.addEventListener('resize', onResize);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', onResize);
    };
  }, [normalizedNavTab, hoveredNavTab, sidebarCollapsed, moveNavIndicator]);

  const prevYearKey = String(
    (Number.parseInt(state.metadata.tahun, 10) || new Date().getFullYear()) - 1
  );

  /* ======================== GOOGLE SHEETS SYNC HANDLERS ======================== */

  const appendSyncLog = useCallback(
    (
      action: SyncActionType,
      url: string,
      result: GasSyncResult,
      fallbackYear?: string
    ) => {
      const entry = createSyncLogEntry({
        action,
        status: result.ok ? 'ok' : 'error',
        message: result.message,
        riskCount: result.riskCount,
        tahun: result.detectedYear || fallbackYear,
        availableYears: result.availableYears,
        httpStatus: result.httpStatus,
        durationMs: result.durationMs,
        urlShort: formatGasUrlShort(url),
      });
      setSyncLogs((prev) => {
        const next = [entry, ...prev].slice(0, 20);
        saveSyncLogs(next);
        return next;
      });
    },
    []
  );

  const handleClearSyncLogs = useCallback(() => {
    setSyncLogs([]);
    saveSyncLogs([]);
    showToast('Riwayat log sinkronisasi dibersihkan.');
  }, [showToast]);

  const triggerAutoSync = useCallback(
    (nextState: HospitalWorkbookState, options?: { confirmEmpty?: boolean }) => {
      if (!canEvaluate || !activePin || !autoSync || !isValidGasUrl(gasUrl)) return;
      if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current);
      autoSyncTimerRef.current = window.setTimeout(async () => {
        setSyncStatus((prev) => ({
          state: 'syncing',
          message: `Auto-Sync ${nextState.risks.length} risiko ke Google Sheets...`,
          lastSync: prev.lastSync,
        }));
        const result = await pushWorkbookToSheets(gasUrl, activePin, nextState, options);
        const usedUrl = result.resolvedUrl || gasUrl;
        appendSyncLog('AUTO_SYNC', usedUrl, result, nextState.metadata.tahun);
        if (result.ok) {
          if (result.resolvedUrl && result.resolvedUrl !== gasUrl) {
            setGasUrl(result.resolvedUrl);
            try {
              localStorage.setItem(GAS_URL_STORAGE_KEY, result.resolvedUrl);
            } catch {
              // ignore
            }
          }
          setSyncStatus({
            state: 'ok',
            message: result.message,
            lastSync: result.timestamp,
          });
          showToast(
            `Auto-Sync berhasil: ${nextState.risks.length} risiko tersimpan di Google Sheets.`
          );
        } else {
          setSyncStatus({ state: 'error', message: result.message });
          showToast(`Auto-Sync gagal: ${result.message}`);
        }
      }, 700);
    },
    [canEvaluate, activePin, autoSync, gasUrl, appendSyncLog, showToast]
  );

  const handleSaveGasUrl = useCallback(
    (url: string) => {
      const clean = url.trim() || DEFAULT_GAS_URL;
      setGasUrl(clean);
      try {
        localStorage.setItem(GAS_URL_STORAGE_KEY, clean);
      } catch {
        // ignore
      }
      showToast(
        url.trim()
          ? 'URL Web App Google Apps Script disimpan.'
          : 'URL Web App dikembalikan ke koneksi cloud default terverifikasi.'
      );
    },
    [showToast]
  );

  const handleToggleAutoSync = useCallback(
    (enabled: boolean) => {
      setAutoSync(enabled);
      try {
        localStorage.setItem(GAS_AUTOSYNC_STORAGE_KEY, String(enabled));
      } catch {
        // ignore
      }
      showToast(
        enabled
          ? 'Auto-Sync Google Sheets diaktifkan.'
          : 'Auto-Sync Google Sheets dinonaktifkan.'
      );
    },
    [showToast]
  );

  const handlePushToSheets = useCallback(async () => {
    if (!activePin) return;
    setSyncStatus((prev) => ({
      state: 'syncing',
      message: `Mengirim ${state.risks.length} risiko (5 sheet Tahun ${state.metadata.tahun}) ke Google Sheets...`,
      lastSync: prev.lastSync,
    }));
    const result = await pushWorkbookToSheets(gasUrl, activePin, state);
    const usedUrl = result.resolvedUrl || gasUrl;
    appendSyncLog('PUSH', usedUrl, result, state.metadata.tahun);
    if (result.ok) {
      if (result.resolvedUrl && result.resolvedUrl !== gasUrl) {
        setGasUrl(result.resolvedUrl);
        try {
          localStorage.setItem(GAS_URL_STORAGE_KEY, result.resolvedUrl);
        } catch {
          // ignore
        }
      }
      setSyncStatus({
        state: 'ok',
        message: result.message,
        lastSync: result.timestamp,
      });
      showToast(result.message);
    } else {
      setSyncStatus({ state: 'error', message: result.message });
      showToast(result.message);
    }
  }, [activePin, gasUrl, state, appendSyncLog, showToast]);

  const pullFromGoogleSheets = useCallback(
    async (options?: {
      silent?: boolean;
      targetYear?: string;
      force?: boolean;
      fallbackLatest?: boolean;
      actionType?: SyncActionType;
    }) => {
      const targetUrl = (gasUrl || DEFAULT_GAS_URL).trim();
      const yearToPull = options?.targetYear || state.metadata.tahun;
      const isForce = Boolean(options?.force);
      const shouldFallbackLatest = false; // per tahun: tahun kosong tetap kosong, jangan jatuh ke tahun lain
      const actionType: SyncActionType =
        options?.actionType ||
        (isForce ? 'FORCE_PULL' : options?.silent ? 'AUTO_PULL' : 'MANUAL_PULL');

      setSyncStatus((prev) => ({
        state: 'syncing',
        message: isForce
          ? 'Memaksa tarik data terbaru (anti-cache) dari Google Sheets...'
          : `Menyinkronkan data Tahun ${yearToPull} dari Google Sheets...`,
        lastSync: prev.lastSync,
      }));

      const result = await pullWorkbookFromSheets(targetUrl, activePin, yearToPull, {
        fallbackLatest: shouldFallbackLatest,
      });
      const usedUrl = result.resolvedUrl || targetUrl;
      appendSyncLog(actionType, usedUrl, result, result.detectedYear || yearToPull);

      if (result.ok && result.data) {
        if (result.resolvedUrl && result.resolvedUrl !== gasUrl) {
          setGasUrl(result.resolvedUrl);
          try {
            localStorage.setItem(GAS_URL_STORAGE_KEY, result.resolvedUrl);
          } catch {
            // ignore
          }
        }
        const pulledRisks = Array.isArray(result.data.risks) ? result.data.risks : [];
        if (pulledRisks.length === 0) {
          // Tahun ini memang kosong di Sheets: tampilkan kosong, bukan data tahun lain/lokal.
          setState((prev) =>
            normalizeWorkbookState({
              metadata: result.data?.metadata || { ...prev.metadata, tahun: yearToPull },
              risks: [],
            })
          );
        }
        if (pulledRisks.length > 0) {
          setState((prev) => {
            const localExtraSemByKey = new Map<string, HospitalRiskRow['semesterEvaluations']>();
            prev.risks.forEach((existing) => {
              if (
                Array.isArray(existing.semesterEvaluations) &&
                existing.semesterEvaluations.length > 1
              ) {
                localExtraSemByKey.set(
                  existing.risk.trim().toLowerCase(),
                  existing.semesterEvaluations.slice(1)
                );
              }
            });

            // Risk ID diketik manual PSQRM; bila backend Sheets belum mengembalikannya,
            // pertahankan nilai lokal agar tidak hilang saat pull.
            const localRiskIdByKey = new Map<string, string>();
            prev.risks.forEach((existing) => {
              const rid = (existing.riskId || '').trim();
              if (rid) localRiskIdByKey.set(existing.risk.trim().toLowerCase(), rid);
            });

            const mergedRisks = pulledRisks.map((pulledRaw) => {
              const pulled: HospitalRiskRow = (pulledRaw.riskId || '').trim()
                ? pulledRaw
                : {
                    ...pulledRaw,
                    riskId:
                      localRiskIdByKey.get(pulledRaw.risk.trim().toLowerCase()) || '',
                  };
              const hasPulledMulti =
                Array.isArray(pulled.semesterEvaluations) &&
                pulled.semesterEvaluations.length > 1;
              if (hasPulledMulti) return pulled;
              const extraSem = localExtraSemByKey.get(pulled.risk.trim().toLowerCase());
              if (!extraSem || extraSem.length === 0) return pulled;
              return {
                ...pulled,
                semesterEvaluations: [
                  {
                    id: 'sem-1',
                    periodLabel: 'Semester 1 (6 Bulan)',
                    implementation: pulled.implementationSem1 || '',
                    residualSeverity: pulled.evalSeveritySem1 || 0,
                    residualLikelihood: pulled.evalLikelihoodSem1 || 0,
                    evidences: [],
                  },
                  ...extraSem,
                ],
              };
            });

            return normalizeWorkbookState({
              metadata: result.data?.metadata || { ...prev.metadata, tahun: yearToPull },
              risks: mergedRisks,
            });
          });
        }
        setSyncStatus({
          state: 'ok',
          message:
            pulledRisks.length > 0
              ? result.message
              : `Terhubung ke Google Sheets (belum ada data Tahun ${yearToPull}).`,
          lastSync: result.timestamp,
        });
        if (!options?.silent) {
          showToast(
            pulledRisks.length > 0
              ? result.message
              : `Tahun ${yearToPull} masih kosong.`
          );
        }
      } else {
        setSyncStatus((prev) => ({
          state: 'error',
          message: result.message,
          lastSync: prev.lastSync,
        }));
        if (!options?.silent) {
          showToast(result.message);
        }
      }
    },
    [activePin, gasUrl, state.metadata.tahun, appendSyncLog, showToast]
  );

  const handlePullFromSheets = useCallback(async () => {
    await pullFromGoogleSheets({
      silent: false,
      fallbackLatest: false,
      actionType: 'MANUAL_PULL',
    });
  }, [pullFromGoogleSheets]);

  const handleForcePullFromSheets = useCallback(async () => {
    await pullFromGoogleSheets({
      silent: false,
      force: true,
      actionType: 'FORCE_PULL',
    });
  }, [pullFromGoogleSheets]);

  const handleTestGasUrl = useCallback(
    async (candidateUrl: string): Promise<GasSyncResult> => {
      const target = (candidateUrl || DEFAULT_GAS_URL).trim();
      const result = await testGasEndpointConnection(target);
      appendSyncLog('TEST_URL', target, result);
      return result;
    },
    [appendSyncLog]
  );

  const initialPullDoneRef = useRef(false);
  useEffect(() => {
    if (initialPullDoneRef.current) return;
    initialPullDoneRef.current = true;
    void pullFromGoogleSheets({ silent: true, force: true, actionType: 'AUTO_PULL' });
  }, [pullFromGoogleSheets]);

  // Sinkronisasi latar belakang saat pengguna kembali membuka tab (throttled 45 detik)
  const lastFocusPullRef = useRef<number>(Date.now());
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      if (editorOpen) return;
      const now = Date.now();
      if (now - lastFocusPullRef.current < 45000) return;
      lastFocusPullRef.current = now;
      void pullFromGoogleSheets({ silent: true, actionType: 'AUTO_PULL' });
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [editorOpen, pullFromGoogleSheets]);

  /* ======================== ADMIN DATA MUTATIONS ======================== */

  const yearOptions = useMemo(() => {
    const baseYear = new Date().getFullYear();
    const set = new Set<string>();
    for (let y = baseYear - 2; y <= baseYear + 5; y += 1) {
      set.add(String(y));
    }
    if (state.metadata.tahun && /^\d{4}$/.test(state.metadata.tahun)) {
      set.add(state.metadata.tahun);
    }
    return Array.from(set).sort();
  }, [state.metadata.tahun]);

  const handleChangeYear = useCallback(
    (nextYear: string) => {
      const cleaned = nextYear.replace(/[^0-9]/g, '').slice(0, 4);
      if (!cleaned) return;
      setState((prev) => {
        if (prev.metadata.tahun === cleaned) return prev;
        // Kosongkan dulu: isi tahun sebelumnya tidak boleh tampil di tahun tujuan.
        return createEmptyWorkbookState(cleaned);
      });
      void pullFromGoogleSheets({
        silent: true,
        targetYear: cleaned,
        fallbackLatest: false,
      });
      showToast(`Tahun aktif diubah ke ${cleaned}.`);
    },
    [pullFromGoogleSheets, showToast]
  );

  const handleSaveRisk = useCallback(
    (saved: HospitalRiskRow) => {
      const isUpdatingExisting = state.risks.some((r) => r.uid === saved.uid);
      if (!canEditData && !(isPsqrm && isUpdatingExisting)) {
        notifyReadOnlyLock();
        return;
      }
      const dup = findDuplicateRisk(state.risks, saved);
      if (dup) {
        showToast(
          `Duplikat ditolak: risiko serupa sudah terdaftar di Risk Group "${dup.riskGroup}".`
        );
        return;
      }
      setState((prev) => {
        const existing = prev.risks.find((r) => r.uid === saved.uid);
        // Risk ID hanya boleh diketik/diubah manual oleh PSQRM.
        // Admin (dan mode lain) hanya melihat: nilai lama dipertahankan apa adanya,
        // risk baru dari Admin selalu kosong sampai PSQRM mengisinya.
        // Due Date selalu sama dengan tahun register yang sedang dibuka.
        const sanitizedSaved = normalizeWorkbookState({
          metadata: prev.metadata,
          risks: [saved],
        }).risks[0];
        const guarded: HospitalRiskRow = isPsqrm
          ? { ...sanitizedSaved, dueDate: prev.metadata.tahun, riskId: (sanitizedSaved.riskId || '').trim() }
          : { ...sanitizedSaved, dueDate: prev.metadata.tahun, riskId: (existing?.riskId || '').trim() };
        const nextState: HospitalWorkbookState = {
          ...prev,
          risks: existing
            ? prev.risks.map((r) => (r.uid === saved.uid ? guarded : r))
            : [...prev.risks, guarded],
        };
        triggerAutoSync(nextState);
        return nextState;
      });
      showToast('Data risiko berhasil disimpan.');
    },
    [canEditData, isPsqrm, state.risks, notifyReadOnlyLock, triggerAutoSync, showToast]
  );

  // Edit Risk ID langsung di sel tabel: khusus PSQRM, diketik manual.
  const handleSaveRiskId = useCallback(
    (row: HospitalRiskRow, riskId: string) => {
      if (!isPsqrm) {
        notifyReadOnlyLock();
        return;
      }
      const nextRiskId = riskId.trim();
      setState((prev) => {
        const existing = prev.risks.find((r) => r.uid === row.uid);
        if (!existing || (existing.riskId || '').trim() === nextRiskId) return prev;
        const nextState: HospitalWorkbookState = {
          ...prev,
          risks: prev.risks.map((r) =>
            r.uid === row.uid ? { ...r, riskId: nextRiskId } : r
          ),
        };
        triggerAutoSync(nextState);
        return nextState;
      });
      showToast(
        nextRiskId
          ? `Risk ID "${nextRiskId}" tersimpan dan disinkronkan.`
          : 'Risk ID dikosongkan dan disinkronkan.'
      );
    },
    [isPsqrm, notifyReadOnlyLock, triggerAutoSync, showToast]
  );

  const handleTogglePriority = useCallback(
    (uid: string) => {
      if (!canEditData) {
        notifyReadOnlyLock();
        return;
      }
      let nextPriority = false;
      setState((prev) => {
        const nextState: HospitalWorkbookState = {
          ...prev,
          risks: prev.risks.map((r) => {
            if (r.uid !== uid) return r;
            nextPriority = !r.isPriority;
            return { ...r, isPriority: nextPriority };
          }),
        };
        triggerAutoSync(nextState);
        return nextState;
      });
      showToast(
        nextPriority
          ? 'Ditandai sebagai Risk Priority & terhubung ke Indikator Mutu Prioritas.'
          : 'Dikeluarkan dari Risk Priority & Indikator Mutu Prioritas.'
      );
    },
    [canEditData, notifyReadOnlyLock, triggerAutoSync, showToast]
  );

  const handleDeleteRisk = useCallback(
    (uid: string) => {
      if (!canEditData) {
        notifyReadOnlyLock();
        return;
      }
      const target = state.risks.find((r) => r.uid === uid);
      const isLastRisk = state.risks.length === 1 && Boolean(target);
      if (
        isLastRisk &&
        !window.confirm(
          `Ini risk terakhir Tahun ${state.metadata.tahun}. Menghapusnya akan mengosongkan register Tahun ${state.metadata.tahun} secara permanen di Google Sheets. Lanjutkan?`
        )
      ) {
        return;
      }
      setState((prev) => {
        const nextState: HospitalWorkbookState = {
          ...prev,
          risks: prev.risks.filter((r) => r.uid !== uid),
        };
        triggerAutoSync(nextState, isLastRisk ? { confirmEmpty: true } : undefined);
        return nextState;
      });
      showToast('Baris risiko dihapus.');
    },
    [canEditData, notifyReadOnlyLock, state.risks, state.metadata.tahun, triggerAutoSync, showToast]
  );

  const handleUpdateSemesterEvaluation = useCallback(
    (
      uid: string,
      semester: 1 | 2,
      patch: {
        implementationSem1?: string;
        evalSeveritySem1?: EvalRatingScale;
        evalLikelihoodSem1?: EvalRatingScale;
      }
    ) => {
      if (!isPsqrm) {
        if (isAdmin || isUser) {
          showToast(
            'Evaluasi risiko merupakan ranah Departemen PSQRM. Admin/User tidak diperkenankan mengisi evaluasi sendiri.'
          );
        } else {
          showToast('Mode Lihat Saja · Masukkan PIN Departemen PSQRM untuk mengisi evaluasi.');
        }
        return;
      }
      setState((prev) => {
        const nextState: HospitalWorkbookState = {
          ...prev,
          risks: prev.risks.map((r) => {
            if (r.uid !== uid) return r;

            const existingEntries: SemesterEvaluationEntry[] =
              Array.isArray(r.semesterEvaluations) && r.semesterEvaluations.length > 0
                ? r.semesterEvaluations.map((e) => ({ ...e }))
                : [
                    {
                      id: 'sem-1',
                      periodLabel: 'Semester 1 (6 Bulan)',
                      implementation: r.implementationSem1 || '',
                      residualSeverity: r.evalSeveritySem1 || 0,
                      residualLikelihood: r.evalLikelihoodSem1 || 0,
                      evidences: [],
                    },
                  ];

            const targetIdx = semester === 1 ? 0 : 1;
            while (existingEntries.length <= targetIdx) {
              const nextNum = existingEntries.length + 1;
              existingEntries.push({
                id: `sem-${nextNum}`,
                periodLabel: `Semester ${nextNum} (6 Bulan)`,
                implementation: '',
                residualSeverity: 0,
                residualLikelihood: 0,
                evidences: [],
              });
            }

            existingEntries[targetIdx] = {
              ...existingEntries[targetIdx],
              ...(patch.implementationSem1 !== undefined
                ? { implementation: patch.implementationSem1 }
                : {}),
              ...(patch.evalSeveritySem1 !== undefined
                ? { residualSeverity: patch.evalSeveritySem1 }
                : {}),
              ...(patch.evalLikelihoodSem1 !== undefined
                ? { residualLikelihood: patch.evalLikelihoodSem1 }
                : {}),
            };

            const synced = computeAccumulatedEvaluationMetrics(
              r.severity * r.likelihood,
              existingEntries,
              r.rpnAccumulationMode ?? 'sum'
            );

            return {
              ...r,
              semesterEvaluations: existingEntries,
              implementationSem1: synced.combinedImplementation,
              evalSeveritySem1: synced.latestSeverity,
              evalLikelihoodSem1: synced.latestLikelihood,
            };
          }),
        };
        triggerAutoSync(nextState);
        return nextState;
      });
    },
    [isPsqrm, isAdmin, isUser, showToast, triggerAutoSync]
  );

  const handleApplyDecisionRecommendation = useCallback(
    (
      uid: string,
      patch: Partial<
        Pick<
          HospitalRiskRow,
          'riskCategory' | 'riskGroup' | 'severity' | 'likelihood' | 'isPriority'
        >
      >
    ) => {
      if (!canEditData) {
        notifyReadOnlyLock();
        return;
      }
      setState((prev) => {
        const nextState: HospitalWorkbookState = {
          ...prev,
          risks: prev.risks.map((r) => (r.uid === uid ? { ...r, ...patch } : r)),
        };
        triggerAutoSync(nextState);
        return nextState;
      });
      showToast('Rekomendasi kalibrasi AI berhasil diterapkan ke data risiko.');
    },
    [canEditData, notifyReadOnlyLock, triggerAutoSync, showToast]
  );

  const handleJumpToRisk = useCallback((target: ComputedHospitalRisk) => {
    setSmartSearchOpen(false);
    setActiveTab(target.isPriority ? 'priority' : 'all-risk');
    setHighlightedUid(target.uid);
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => setHighlightedUid(null), 4500);
  }, []);

  const handleDashboardQuickJump = useCallback((intent: DashboardQuickJumpIntent) => {
    const resolvedTab: ActiveTab =
      intent.tab === 'eval-all' || intent.tab === 'eval-priority'
        ? 'eval-semester'
        : intent.tab;

    setActiveTab(resolvedTab);
    if (resolvedTab === 'all-risk') {
      setJumpPresetLevel(intent.level ?? 'ALL');
      setJumpPresetGroup(intent.group ?? 'ALL');
      setJumpPresetNonce((n) => n + 1);
    } else if (resolvedTab === 'eval-semester') {
      const nextScope: 'all' | 'priority' =
        intent.evalScope ??
        (intent.tab === 'eval-priority' || intent.tab === 'priority' ? 'priority' : 'all');
      setJumpPresetEvalScope(nextScope);
      if (intent.evalStatus) {
        setJumpPresetEvalStatus(intent.evalStatus);
      }
      setJumpPresetNonce((n) => n + 1);
    }
    if (intent.highlightUid) {
      setHighlightedUid(intent.highlightUid);
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = window.setTimeout(() => setHighlightedUid(null), 4500);
    }
  }, []);

  const handleAddRegulation = useCallback(
    (reg: ReferenceRegulation) => {
      if (!canEditData && !isPsqrm) {
        notifyReadOnlyLock();
        return;
      }
      setRegulations((prev) => [reg, ...prev]);
      showToast('Pedoman / aturan baru berhasil ditambahkan.');
    },
    [canEditData, isPsqrm, notifyReadOnlyLock, showToast]
  );

  const handleUpdateRegulation = useCallback(
    (reg: ReferenceRegulation) => {
      if (!canEditData) {
        notifyReadOnlyLock();
        return;
      }
      setRegulations((prev) => prev.map((item) => (item.id === reg.id ? reg : item)));
      showToast('Pedoman / aturan berhasil diperbarui.');
    },
    [canEditData, notifyReadOnlyLock, showToast]
  );

  const handleDeleteRegulation = useCallback(
    (id: string) => {
      if (!canEditData) {
        notifyReadOnlyLock();
        return;
      }
      setRegulations((prev) => prev.filter((item) => item.id !== id));
      showToast('Pedoman / aturan dihapus.');
    },
    [canEditData, notifyReadOnlyLock, showToast]
  );

  const handleSaveQualityIndicator = useCallback(
    (item: QualityIndicatorRow) => {
      if (!canEditData) {
        const isExistingOrLinked =
          Boolean(item.linkedRiskUid) || qualityIndicators.some((x) => x.id === item.id);
        if (!isPsqrm || !isExistingOrLinked) {
          notifyReadOnlyLock();
          return;
        }
      }
      setQualityIndicators((prev) => {
        const matchIdx = prev.findIndex(
          (x) =>
            x.id === item.id ||
            (Boolean(item.linkedRiskUid) && x.linkedRiskUid === item.linkedRiskUid)
        );
        if (matchIdx >= 0) {
          return prev.map((x, idx) => (idx === matchIdx ? item : x));
        }
        return [item, ...prev];
      });
      showToast('Indikator mutu prioritas berhasil disimpan.');
    },
    [canEditData, isPsqrm, qualityIndicators, notifyReadOnlyLock, showToast]
  );

  const handleDeleteQualityIndicator = useCallback(
    (id: string) => {
      if (!canEditData) {
        notifyReadOnlyLock();
        return;
      }
      setQualityIndicators((prev) => prev.filter((x) => x.id !== id));
      showToast('Indikator mutu manual dihapus.');
    },
    [canEditData, notifyReadOnlyLock, showToast]
  );

  const handleLinkRiskAsPriority = useCallback(
    (uid: string) => {
      if (!canEditData) {
        notifyReadOnlyLock();
        return;
      }
      setState((prev) => {
        const nextState: HospitalWorkbookState = {
          ...prev,
          risks: prev.risks.map((r) => (r.uid === uid ? { ...r, isPriority: true } : r)),
        };
        triggerAutoSync(nextState);
        return nextState;
      });
      showToast('Risiko ditandai sebagai Priority dan terhubung ke Indikator Mutu Prioritas.');
    },
    [canEditData, notifyReadOnlyLock, triggerAutoSync, showToast]
  );

  const handleUnlinkPriorityRisk = useCallback(
    (uid: string) => {
      if (!canEditData) {
        notifyReadOnlyLock();
        return;
      }
      setState((prev) => {
        const nextState: HospitalWorkbookState = {
          ...prev,
          risks: prev.risks.map((r) => (r.uid === uid ? { ...r, isPriority: false } : r)),
        };
        triggerAutoSync(nextState);
        return nextState;
      });
      showToast('Risiko dikeluarkan dari Priority & Indikator Mutu Prioritas.');
    },
    [canEditData, notifyReadOnlyLock, triggerAutoSync, showToast]
  );

  const handleOpenLinkedRiskFromIndicator = useCallback((uid: string) => {
    setActiveTab('priority');
    setHighlightedUid(uid);
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => setHighlightedUid(null), 4500);
  }, []);

  const handleLinkOrOpenQualityIndicator = useCallback(
    (risk: ComputedHospitalRisk) => {
      if (!risk.isPriority) {
        if (!canEditData) {
          notifyReadOnlyLock();
          return;
        }
        setState((prev) => {
          const nextState: HospitalWorkbookState = {
            ...prev,
            risks: prev.risks.map((r) => (r.uid === risk.uid ? { ...r, isPriority: true } : r)),
          };
          triggerAutoSync(nextState);
          return nextState;
        });
        showToast('Risiko ditandai sebagai Priority & ditambahkan ke Indikator Mutu Prioritas.');
      }
      setActiveTab('indikator-mutu');
      setHighlightedIndicatorId(risk.uid);
      if (highlightIndicatorTimerRef.current) {
        window.clearTimeout(highlightIndicatorTimerRef.current);
      }
      highlightIndicatorTimerRef.current = window.setTimeout(
        () => setHighlightedIndicatorId(null),
        4500
      );
    },
    [canEditData, notifyReadOnlyLock, triggerAutoSync, showToast]
  );

  const handleSavePcraProject = useCallback(
    (item: PcraProjectRow) => {
      if (!canEditData) {
        notifyReadOnlyLock();
        return;
      }
      const prev = pcraProjects;
      {
        const existingProject = prev.find((x) => x.id === item.id);
        const existingItemMap = new Map((existingProject?.items ?? []).map((it) => [it.id, it]));
        // Preserve PSQRM's Penilaian Setelah Perbaikan (Residual) scores on Admin saves
        const sanitizedProject: PcraProjectRow = {
          ...item,
          items: (item.items ?? []).map((it) => {
            const prevIt = existingItemMap.get(it.id);
            return {
              ...it,
              dampakSetelah: prevIt ? prevIt.dampakSetelah : 0,
              probabilitasSetelah: prevIt ? prevIt.probabilitasSetelah : 0,
            };
          }),
        };
        const nextProjects = existingProject
          ? prev.map((x) => (x.id === item.id ? sanitizedProject : x))
          : [sanitizedProject, ...prev];
        setPcraProjects(() => nextProjects);
        triggerPcraSync(state.metadata.tahun, nextProjects);
      }
      showToast('Kajian Risk Assessment PCRA berhasil disimpan.');
    },
    [canEditData, notifyReadOnlyLock, showToast, pcraProjects, state.metadata.tahun, triggerPcraSync]
  );

  const handleUpdatePcraResidual = useCallback(
    (
      projectId: string,
      itemId: string,
      patch: { dampakSetelah?: EvalRatingScale; probabilitasSetelah?: EvalRatingScale }
    ) => {
      if (!isPsqrm) {
        if (isAdmin || isUser) {
          showToast(
            'Penilaian Setelah Perbaikan (Residual) PCRA merupakan ranah Departemen PSQRM. Admin/User tidak diperkenankan mengisi sendiri.'
          );
        } else {
          showToast(
            'Mode Lihat Saja · Masukkan PIN Departemen PSQRM untuk mengisi penilaian residual PCRA.'
          );
        }
        return;
      }
      const nextProjects = pcraProjects.map((proj) => {
          if (proj.id !== projectId) return proj;
          return {
            ...proj,
            items: (proj.items ?? []).map((it) =>
              it.id === itemId
                ? {
                    ...it,
                    ...(patch.dampakSetelah !== undefined
                      ? { dampakSetelah: patch.dampakSetelah }
                      : {}),
                    ...(patch.probabilitasSetelah !== undefined
                      ? { probabilitasSetelah: patch.probabilitasSetelah }
                      : {}),
                  }
                : it
            ),
          };
      });
      setPcraProjects(() => nextProjects);
      triggerPcraSync(state.metadata.tahun, nextProjects);
      showToast('Penilaian Setelah Perbaikan (Residual) PCRA berhasil diperbarui PSQRM.');
    },
    [isPsqrm, isAdmin, isUser, showToast, pcraProjects, state.metadata.tahun, triggerPcraSync]
  );

  const handleDeletePcraProject = useCallback(
    (id: string) => {
      if (!canEditData) {
        notifyReadOnlyLock();
        return;
      }
      const nextProjects = pcraProjects.filter((x) => x.id !== id);
      setPcraProjects(() => nextProjects);
      triggerPcraSync(state.metadata.tahun, nextProjects);
      showToast('Kajian Risk Assessment PCRA dihapus.');
    },
    [canEditData, notifyReadOnlyLock, showToast, pcraProjects, state.metadata.tahun, triggerPcraSync]
  );

  /* ======================== BACKUP UTILITIES ======================== */

  const handleExportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `Risk_Assessment_FMSGA_${state.metadata.tahun}_${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('File cadangan JSON berhasil diunduh.');
  }, [state, showToast]);

  const handleImportJson = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result ?? ''));
          const next = normalizeWorkbookState(parsed);
          setState(next);
          triggerAutoSync(next);
          showToast('Data JSON berhasil dimuat.');
        } catch {
          showToast('File JSON tidak valid.');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    },
    [triggerAutoSync, showToast]
  );

  const handleLoadSampleData = useCallback(() => {
    const sample = createInitialSampleState(state.metadata.tahun);
    setState(sample);
    triggerAutoSync(sample);
    showToast('86 data risiko resmi FMSGA Rumah Sakit berhasil dimuat.');
  }, [state.metadata.tahun, triggerAutoSync, showToast]);

  const handleClearWorkbook = useCallback(() => {
    if (
      state.risks.length > 0 &&
      !window.confirm(
        `Kosongkan seluruh ${state.risks.length} risiko Tahun ${state.metadata.tahun} secara permanen di Google Sheets?`
      )
    ) {
      return;
    }
    const empty = createEmptyWorkbookState(state.metadata.tahun);
    setState(empty);
    triggerAutoSync(empty, { confirmEmpty: true });
    showToast('Data lembar kerja berhasil dikosongkan.');
  }, [state.metadata.tahun, state.risks.length, triggerAutoSync, showToast]);

  /* ======================== EXCEL & PDF EXPORTS ======================== */

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      await exportHospitalRiskRegisterExcel(state);
      showToast('Ekspor Excel 5 sheet resmi berhasil diunduh.');
    } catch (err) {
      console.error('Excel export failed:', err);
      showToast('Gagal mengekspor Excel. Coba ulangi.');
    } finally {
      setExportingExcel(false);
    }
  };

  const handleDownloadMasterExcel = async () => {
    try {
      await exportMasterSpreadsheetExcel(state, gasUrl);
      showToast('Excel Master siap unggah ke Google Sheets berhasil diunduh.');
    } catch (err) {
      console.error('Master Excel export failed:', err);
      showToast('Gagal membuat Excel Master. Coba ulangi.');
    }
  };

  const handleOpenPdfPreview = (scope: PdfSheetScope) => {
    setPdfMenuOpen(false);
    setPdfPreviewScope(scope);
    setPdfPreviewOpen(true);
  };

  const handleInstantDownloadFullPdf = useCallback(() => {
    try {
      const config = loadSavedPdfConfig(state.metadata);
      exportHospitalPdfDocument({
        scope: 'full',
        config,
        risks: computedRisks,
        analytics,
      });
      showToast('Laporan PDF lengkap 5 sheet berhasil diunduh.');
    } catch (err) {
      console.error('Instant full PDF download failed:', err);
      showToast('Gagal mengunduh PDF lengkap. Coba buka Pratinjau PDF.');
    }
  }, [state.metadata, computedRisks, analytics, showToast]);

  const handlePrintCurrentSheet = () => {
    setPdfMenuOpen(false);
    setPrintAllMode(false);
    window.setTimeout(() => window.print(), 120);
  };

  const handlePrintFullReport = () => {
    setPdfMenuOpen(false);
    setPrintAllMode(true);
    window.setTimeout(() => window.print(), 220);
  };

  return (
    <div className="min-h-screen flex text-slate-900">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#003B63]/35 backdrop-blur-xs lg:hidden no-print"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`no-print fixed lg:sticky top-3 bottom-3 left-3 lg:top-3 lg:bottom-auto lg:left-auto lg:m-3 lg:h-[calc(100vh-24px)] z-40 shrink-0 liquid-glass-sidebar glassy-sidebar flex flex-col justify-between sidebar-slide w-[260px] max-w-[calc(100vw-24px)] ${
          sidebarCollapsed ? 'lg:w-[76px]' : 'lg:w-[264px]'
        } ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-[calc(100%+24px)] lg:translate-x-0'}`}
      >
        <button
          type="button"
          onClick={toggleSidebarCollapsed}
          title={sidebarCollapsed ? 'Perluas sidebar' : 'Perkecil sidebar'}
          aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Perkecil sidebar'}
          className="sidebar-collapse-arrow no-print hidden lg:inline-flex items-center justify-center rounded-full liquid-glass-strong text-[#003B63] cursor-pointer"
        >
          {sidebarCollapsed ? <ChevronRight className="sidebar-hover-icon w-4 h-4" /> : <ChevronLeft className="sidebar-hover-icon w-4 h-4" />}
        </button>
        <div className="flex flex-col min-h-0 flex-1 min-w-0">
          <div
            className={`border-b border-white/75 sidebar-slide ${
              sidebarCollapsed ? 'lg:px-2 lg:py-3.5 px-4 py-4' : 'px-4 py-4'
            }`}
          >
            {sidebarCollapsed && (
              <div className="hidden lg:flex flex-col items-center gap-2.5">
                <div
                  title={`${state.metadata.namaInstansi} · Risk Register FMSGA`}
                  className="w-12 h-12 rounded-2xl bg-white/90 border border-white shadow-sm flex items-center justify-center shrink-0 mayapada-logo-stage"
                >
                  <div className="w-[40px] h-[36px] overflow-hidden flex items-center">
                    <img
                      src={MAYAPADA_LOGO_DATA_URL}
                      width={1122}
                      height={329}
                      alt="Mayapada Hospital"
                      className="h-[36px] w-auto max-w-none object-left select-none mayapada-logo-animated"
                    />
                  </div>
                </div>
              </div>
            )}

            <div className={sidebarCollapsed ? 'lg:hidden block' : 'block'}>
              <div className="flex items-start justify-between gap-2">
                <div className="mayapada-logo-stage min-w-0">
                  <img
                    src={MAYAPADA_LOGO_DATA_URL}
                      width={1122}
                      height={329}
                    alt="Logo Mayapada Hospital"
                    className="h-12 sm:h-[52px] max-w-[186px] w-auto object-contain select-none mayapada-logo-animated"
                  />
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-label="Tutup navigasi"
                    className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-white/70 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="mt-2.5 overflow-hidden whitespace-nowrap">
                <div className="text-[10.5px] font-extrabold tracking-wider text-[#005A9C] uppercase truncate">
                  {state.metadata.namaInstansi}
                </div>
                <div className="mt-0.5 text-[15px] font-bold text-[#003B63] tracking-tight truncate">
                  Risk Register FMSGA
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 font-medium">
                  <span>Tahun :</span>
                  <select
                    aria-label="Ubah Tahun"
                    value={state.metadata.tahun}
                    onChange={(e) => handleChangeYear(e.target.value)}
                    className="bg-white/80 border border-[#B8D9EE] rounded-lg px-1.5 py-0.5 text-[11px] font-bold text-[#003B63] focus:outline-none cursor-pointer"
                  >
                    {yearOptions.map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          <nav
            ref={navRef}
            aria-label="Menu Utama"
            onPointerLeave={() => setHoveredNavTab(null)}
            className={`relative space-y-1.5 flex-1 ${sidebarCollapsed ? 'glassy-nav-collapsed' : ''} ${
              sidebarCollapsed
                ? 'lg:p-2 lg:overflow-visible p-3 overflow-y-auto ehs-scroll'
                : 'p-3 overflow-y-auto ehs-scroll'
            }`}
          >
            <span
              ref={navIndicatorRef}
              aria-hidden="true"
              className="glassy-nav-indicator pointer-events-none absolute z-0 rounded-full"
              style={{ opacity: 0 }}
            />
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const active = normalizedNavTab === item.id;
              // Teks putih mengikuti kapsul cair: menu yang sedang ditunjuk
              // kursor (atau aktif bila kursor pergi) yang berwarna putih.
              const covered = (hoveredNavTab ?? normalizedNavTab) === item.id;
              return (
                <div key={item.id} className="relative z-10 group/nav">
                  <button
                    ref={(el) => {
                      if (el) navItemRefs.current.set(item.id, el);
                      else navItemRefs.current.delete(item.id);
                    }}
                    type="button"
                    title={sidebarCollapsed ? item.label : undefined}
                    aria-current={active ? 'page' : undefined}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse' || e.pointerType === 'pen') {
                        setHoveredNavTab(item.id);
                      }
                    }}
                    onFocus={() => setHoveredNavTab(item.id)}
                    onBlur={() => setHoveredNavTab(null)}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`sidebar-hover-btn sidebar-nav-btn relative z-10 w-full flex items-center rounded-full text-left text-xs font-semibold ios-ease cursor-pointer ${
                      sidebarCollapsed
                        ? 'sidebar-hover-btn-collapsed lg:justify-center lg:px-0 lg:w-12 lg:h-11 lg:mx-auto gap-2.5 px-3 py-2.5'
                        : 'gap-2.5 px-3 py-2.5'
                    } ${
                      covered
                        ? 'text-white'
                        : 'text-slate-700 hover:text-[#003B63]'
                    }`}
                  >
                    <span
                      className="shrink-0 inline-flex"
                      style={{ color: covered ? '#ffffff' : item.color }}
                    >
                      <Icon className="sidebar-hover-icon w-4 h-4 shrink-0" />
                    </span>
                    <span
                      className={`overflow-hidden whitespace-nowrap truncate sidebar-slide ${
                        sidebarCollapsed ? 'lg:hidden' : 'inline'
                      }`}
                    >
                      {item.label}
                    </span>
                  </button>

                  {sidebarCollapsed && (
                    <span
                      role="tooltip"
                      className="sidebar-hover-tooltip hidden lg:block pointer-events-none absolute left-[62px] top-1/2 z-50 px-3 py-1.5 rounded-xl liquid-glass-strong text-[11.5px] font-semibold text-[#003B63] whitespace-nowrap shadow-lg"
                    >
                      {item.label}
                    </span>
                  )}
                </div>
              );
            })}
          </nav>
        </div>

        <div
          className={`border-t border-white/75 flex items-center sidebar-slide ${
            sidebarCollapsed
              ? 'lg:justify-center lg:p-2.5 justify-between p-3.5 gap-2'
              : 'justify-between p-3.5 gap-2'
          }`}
        >
          <div className="relative group/admin">
            <div
              className={`sidebar-hover-btn inline-flex items-center rounded-full text-xs font-semibold ios-ease shadow-sm border ${
                sidebarCollapsed
                  ? 'sidebar-hover-btn-collapsed lg:w-11 lg:h-10 lg:px-0 lg:justify-center gap-2 px-2 py-1.5'
                  : 'gap-2 pl-1.5 pr-3.5 py-1.5'
              } ${
                isAdmin || isUser
                  ? 'bg-white/90 border-[#009E49]/45 text-[#003B63]'
                  : isPsqrm
                    ? 'bg-white/90 border-[#005A9C]/45 text-[#003B63]'
                    : 'bg-white/75 border-white/90 text-slate-700'
              }`}
            >
              {profileIdentity ? (
                <button
                  type="button"
                  onClick={() => setProfilePhotoOpen(true)}
                  title="Foto profil — klik untuk input/ganti foto"
                  aria-label={`Foto profil ${profileIdentity.name}, klik untuk input atau ganti foto`}
                  className="relative shrink-0 rounded-full cursor-pointer hover:scale-105 transition-transform"
                >
                  <ProfileAvatar
                    photo={profilePhoto}
                    name={profileIdentity.name}
                    sizeClass={sidebarCollapsed ? 'w-8 h-8 text-[10px] lg:w-8 lg:h-8' : 'w-7 h-7 text-[10px]'}
                  />
                  <span
                    aria-hidden="true"
                    className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
                      isPsqrm ? 'bg-[#005A9C]' : 'bg-[#009E49]'
                    }`}
                  />
                </button>
              ) : (
                <Lock className="sidebar-hover-icon w-3.5 h-3.5 text-slate-500 shrink-0 ml-2" />
              )}
              <button
                type="button"
                onClick={() => setAdminModalOpen(true)}
                aria-label="Pengaturan Akses Admin & PSQRM"
                className={`overflow-hidden whitespace-nowrap text-ellipsis max-w-[150px] cursor-pointer hover:text-[#003B63] ${
                  sidebarCollapsed ? 'lg:hidden' : 'inline'
                }`}
              >
                {isAdmin ? currentAdmin?.name || 'Admin' : isUser ? ssoUser?.name || 'User' : isPsqrm ? 'PSQRM' : 'Login'}
              </button>
            </div>

            {sidebarCollapsed && (
              <span
                role="tooltip"
                className="sidebar-hover-tooltip hidden lg:block pointer-events-none absolute left-[58px] top-1/2 z-50 px-3 py-1.5 rounded-xl liquid-glass-strong text-[11.5px] font-semibold text-[#003B63] whitespace-nowrap shadow-lg"
              >
                {profileIdentity
                  ? `${profileIdentity.name} · ${profileIdentity.roleLabel} · klik foto untuk ganti`
                  : 'Login Admin / PSQRM'}
              </span>
            )}
          </div>

          <span
            className={`text-[10.5px] font-mono text-slate-500 tabular-nums overflow-hidden whitespace-nowrap ${
              sidebarCollapsed ? 'lg:hidden' : 'inline'
            }`}
          >
            {analytics.totalRisks} Risiko
          </span>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="no-print sticky top-0 z-30 liquid-glass-header px-3 md:px-6 py-2.5 md:py-3 flex items-center justify-between gap-2 md:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 rounded-xl bg-white/75 border border-white/90 text-[#003B63] cursor-pointer shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            <div className="hidden md:flex items-center gap-1.5 text-xs text-slate-500 truncate">
              <span className="font-bold text-[#003B63] whitespace-nowrap">
                {state.metadata.namaInstansi}
              </span>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-[#005A9C] truncate">{activeNav.label}</span>
            </div>

            <label
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/85 border border-[#B8D9EE] text-[#003B63] text-xs font-semibold shadow-xs shrink-0"
              title="Ubah tahun berjalan"
            >
              <Calendar className="w-3.5 h-3.5 text-[#005A9C] shrink-0" />
              <span className="text-[11px] text-slate-500 font-medium">Tahun</span>
              <select
                aria-label="Pilih Tahun Aktif"
                value={state.metadata.tahun}
                onChange={(e) => handleChangeYear(e.target.value)}
                className="bg-transparent text-xs font-bold text-[#003B63] focus:outline-none cursor-pointer pr-0.5"
              >
                {yearOptions.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </label>

            {isValidGasUrl(gasUrl) && (
              <button
                type="button"
                disabled={syncStatus.state === 'syncing'}
                onClick={() => void handleForcePullFromSheets()}
                title={
                  syncStatus.message
                    ? `${syncStatus.message} — Klik untuk paksa tarik data terbaru (anti-cache) dari Google Sheets`
                    : 'Paksa Tarik Data Google Sheets (anti-cache)'
                }
                aria-label="Paksa Tarik Data Google Sheets"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold shadow-2xs shrink-0 transition-all cursor-pointer disabled:opacity-60 ${
                  syncStatus.state === 'syncing'
                    ? 'bg-sky-50/95 border-sky-300 text-[#005A9C]'
                    : syncStatus.state === 'error'
                      ? 'bg-red-50/95 border-red-300 text-[#B91C1C] hover:bg-red-100/80'
                      : 'bg-emerald-50/95 border-emerald-300/90 text-[#15803D] hover:bg-emerald-100/85'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    syncStatus.state === 'syncing'
                      ? 'bg-[#005A9C] animate-pulse'
                      : syncStatus.state === 'error'
                        ? 'bg-[#DC2626]'
                        : 'bg-[#009E49]'
                  }`}
                  aria-hidden="true"
                />
                <RefreshCw
                  className={`w-3.5 h-3.5 shrink-0 ${
                    syncStatus.state === 'syncing' ? 'animate-spin' : ''
                  }`}
                />
                <span className="whitespace-nowrap">
                  {syncStatus.state === 'syncing' ? 'Sync...' : 'Sync'}
                </span>
                <span className="hidden sm:inline px-1.5 py-0.5 rounded-md bg-white/80 text-[10px] font-mono font-bold tabular-nums text-[#003B63] border border-black/5">
                  {analytics.totalRisks}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSmartSearchOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/85 hover:bg-white border border-[#B8D9EE] text-[#003B63] text-xs font-semibold shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#005A9C]" />
              <span className="hidden sm:inline">Pencarian Cerdas</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                onClick={() => setAdminModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/85 hover:bg-white border border-[#009E49]/40 text-[#003B63] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 text-[#009E49]" />
                <span className="hidden md:inline">Admin &amp; Sheets</span>
              </button>
            )}

            {isPsqrm && (
              <button
                type="button"
                onClick={() => setAdminModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/85 hover:bg-white border border-[#005A9C]/40 text-[#003B63] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ClipboardCheck className="w-3.5 h-3.5 text-[#005A9C]" />
                <span className="hidden md:inline">Portal PSQRM</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleExportExcel()}
              disabled={exportingExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#009E49] hover:bg-[#007A3D] text-white text-xs font-semibold shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {exportingExcel ? 'Mengekspor...' : 'Ekspor Excel'}
              </span>
            </button>

            <div className="relative" ref={pdfMenuRef}>
              <button
                type="button"
                onClick={() => setPdfMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] hover:opacity-95 text-white text-xs font-semibold shadow-sm transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Ekspor PDF</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-80" />
              </button>

              {pdfMenuOpen && (
                <div className="absolute right-0 mt-2 w-68 liquid-glass-strong p-1.5 z-50 animate-ios-in">
                  <button
                    type="button"
                    onClick={() => handleOpenPdfPreview(mapTabToPdfScope(activeTab))}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-[#003B63] hover:bg-[#005A9C]/10 transition-colors cursor-pointer"
                  >
                    <div>Pratinjau &amp; Unduh Sheet Aktif PDF</div>
                    <div className="text-[10.5px] font-normal text-slate-500">
                      Edit kop, 3 TTD, &amp; unduh PDF vektor · {activeNav.label}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenPdfPreview('full')}
                    className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-[#003B63] hover:bg-[#005A9C]/10 transition-colors cursor-pointer"
                  >
                    <div>Pratinjau &amp; Unduh Semua 5 Sheet PDF</div>
                    <div className="text-[10.5px] font-normal text-slate-500">
                      Laporan lengkap 5 Sheet Resmi · A4 Landscape
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main
          className={`flex-1 p-3 sm:p-4 md:p-6 w-full min-w-0 mx-auto ${
            printAllMode ? 'no-print' : ''
          }`}
        >
          {activeTab === 'dashboard' && (
            <HospitalDashboardView
              metadata={state.metadata}
              risks={computedRisks}
              analytics={analytics}
              previousYearSnapshot={yearlySnapshots[prevYearKey]}
              isAdmin={canEditData}
              onRequireAdmin={notifyReadOnlyLock}
              onInstantDownloadFullPdf={handleInstantDownloadFullPdf}
              onOpenFullPdfPreview={() => handleOpenPdfPreview('full')}
              onNavigateTab={setActiveTab}
              onQuickJump={handleDashboardQuickJump}
            />
          )}

          {activeTab === 'consolidated' && (
            <ConsolidatedRiskView metadata={state.metadata} analytics={analytics} />
          )}

          {activeTab === 'all-risk' && (
            <RiskAssessmentAllView
              metadata={state.metadata}
              risks={computedRisks}
              isAdmin={canEditData}
              isPsqrm={isPsqrm}
              canEditRisk={canEditData || isPsqrm}
              highlightedUid={highlightedUid}
              presetLevel={jumpPresetLevel}
              presetGroup={jumpPresetGroup}
              presetNonce={jumpPresetNonce}
              onAddRisk={() => {
                setEditingRisk(null);
                setEditorDefaultPriority(false);
                setEditorOpen(true);
              }}
              onEditRisk={(row) => {
                setEditingRisk(row);
                setEditorDefaultPriority(row.isPriority);
                setEditorOpen(true);
              }}
              onSaveRiskId={handleSaveRiskId}
              onAuditRisk={(row) => setAuditRisk(row)}
              onTogglePriority={handleTogglePriority}
              onLinkOrOpenQualityIndicator={handleLinkOrOpenQualityIndicator}
              onDeleteRisk={handleDeleteRisk}
              onRequireAdmin={notifyReadOnlyLock}
            />
          )}

          {activeTab === 'priority' && (
            <RiskAssessmentPriorityView
              metadata={state.metadata}
              risks={computedRisks}
              isAdmin={canEditData}
              canEditRisk={canEditData || isPsqrm}
              highlightedUid={highlightedUid}
              onAddPriorityRisk={() => {
                setEditingRisk(null);
                setEditorDefaultPriority(true);
                setEditorOpen(true);
              }}
              onEditRisk={(row) => {
                setEditingRisk(row);
                setEditorDefaultPriority(true);
                setEditorOpen(true);
              }}
              onAuditRisk={(row) => setAuditRisk(row)}
              onRequireAdmin={notifyReadOnlyLock}
            />
          )}

          {(activeTab === 'eval-semester' ||
            activeTab === 'eval-all' ||
            activeTab === 'eval-priority') && (
            <EvaluasiSemesterView
              metadata={state.metadata}
              risks={computedRisks}
              isAdmin={isPsqrm}
              presetScope={jumpPresetEvalScope}
              presetStatus={jumpPresetEvalStatus}
              presetNonce={jumpPresetNonce}
              onUpdateEvalSemester={handleUpdateSemesterEvaluation}
              onEditRisk={
                isPsqrm
                  ? (row) => {
                      setEditingRisk(row);
                      setEditorDefaultPriority(row.isPriority);
                      setEditorOpen(true);
                    }
                  : undefined
              }
              readOnlyLabel={isAdmin ? 'Khusus Departemen PSQRM' : 'Mode Lihat Saja'}
              onRequireAdmin={() =>
                showToast(
                  isAdmin
                    ? 'Evaluasi risiko merupakan ranah Departemen PSQRM. Admin FMSGA tidak diperkenankan mengisi evaluasi sendiri.'
                    : 'Mode Lihat Saja · Masukkan PIN Departemen PSQRM untuk mengisi evaluasi.'
                )
              }
            />
          )}

          {activeTab === 'indikator-mutu' && (
            <IndikatorMutuPrioritasView
              metadata={state.metadata}
              risks={computedRisks}
              indicators={qualityIndicators}
              isAdmin={canEditData}
              canEditIndicator={canEditData || isPsqrm}
              highlightedIndicatorId={highlightedIndicatorId}
              onSaveIndicator={handleSaveQualityIndicator}
              onDeleteIndicator={handleDeleteQualityIndicator}
              onLinkRiskAsPriority={handleLinkRiskAsPriority}
              onUnlinkPriorityRisk={handleUnlinkPriorityRisk}
              onOpenLinkedRisk={handleOpenLinkedRiskFromIndicator}
              onRequireAdmin={notifyReadOnlyLock}
            />
          )}

          {activeTab === 'pcra' && (
            <PcraView
              metadata={state.metadata}
              projects={pcraProjects}
              isAdmin={canEditData}
              isPsqrm={isPsqrm}
              onSaveProject={handleSavePcraProject}
              onDeleteProject={handleDeletePcraProject}
              onUpdateResidual={handleUpdatePcraResidual}
              onRequireAdmin={notifyReadOnlyLock}
            />
          )}

          {activeTab === 'referensi' && (
            <ReferensiView
              metadata={state.metadata}
              regulations={regulations}
              isAdmin={canEditData}
              canAddRegulation={canEditData || isPsqrm}
              onAddRegulation={handleAddRegulation}
              onUpdateRegulation={handleUpdateRegulation}
              onDeleteRegulation={handleDeleteRegulation}
              onRequireAdmin={notifyReadOnlyLock}
            />
          )}
        </main>

        {printAllMode && (
          <div className="hidden print-only p-2 space-y-6">
            <div>
              <HospitalDashboardView
                metadata={state.metadata}
                risks={computedRisks}
                analytics={analytics}
                previousYearSnapshot={yearlySnapshots[prevYearKey]}
                onNavigateTab={() => {}}
              />
            </div>

            <div className="print-page-break">
              <RiskAssessmentAllView
                metadata={state.metadata}
                risks={computedRisks}
                isAdmin={false}
                onAddRisk={() => {}}
                onEditRisk={() => {}}
                onTogglePriority={() => {}}
                onDeleteRisk={() => {}}
                onRequireAdmin={() => {}}
                printOnlyMode
              />
            </div>

            <div className="print-page-break">
              <ConsolidatedRiskView
                metadata={state.metadata}
                analytics={analytics}
                printOnlyMode
              />
            </div>

            <div className="print-page-break">
              <RiskAssessmentPriorityView
                metadata={state.metadata}
                risks={computedRisks}
                isAdmin={false}
                onAddPriorityRisk={() => {}}
                onEditRisk={() => {}}
                onRequireAdmin={() => {}}
                printOnlyMode
              />
            </div>

            <div className="print-page-break">
              <EvalSem1PriorityView
                metadata={state.metadata}
                risks={computedRisks}
                isAdmin={false}
                onUpdateEval={() => {}}
                onRequireAdmin={() => {}}
                printOnlyMode
              />
            </div>

            <div className="print-page-break">
              <EvalSem1AllView
                metadata={state.metadata}
                risks={computedRisks}
                isAdmin={false}
                onUpdateEval={() => {}}
                onRequireAdmin={() => {}}
                printOnlyMode
              />
            </div>
          </div>
        )}
      </div>

      <RiskEditorModal
        open={editorOpen}
        initialRisk={editingRisk}
        existingRisks={state.risks}
        defaultPriority={editorDefaultPriority}
        defaultYear={state.metadata.tahun}
        allowEvaluationEdit={isPsqrm}
        allowRiskIdEdit={isPsqrm}
        onClose={() => setEditorOpen(false)}
        onSave={handleSaveRisk}
      />

      <SmartSearchModal
        open={smartSearchOpen}
        risks={computedRisks}
        onClose={() => setSmartSearchOpen(false)}
        onSelectRisk={handleJumpToRisk}
        onAuditRisk={(row) => {
          setSmartSearchOpen(false);
          setAuditRisk(row);
        }}
      />

      <DecisionAuditModal
        open={auditRisk !== null}
        risk={auditRisk}
        isAdmin={canEditData}
        onClose={() => setAuditRisk(null)}
        onApplyRecommendation={handleApplyDecisionRecommendation}
        onRequireAdmin={notifyReadOnlyLock}
      />

      <PinAdminModal
        open={adminModalOpen}
        onClose={() => setAdminModalOpen(false)}
        isAdmin={isAdmin}
        accessRole={accessRole}
        ssoUserName={ssoUser?.name || null}
        userMustChange={userMustChange}
        onUserPasswordChanged={() => {
          setUserMustChange(false);
          try {
            const raw = sessionStorage.getItem(SESSION_PIN_STORAGE_KEY);
            if (raw) {
              const parsed = JSON.parse(raw);
              parsed.userMustChange = false;
              sessionStorage.setItem(SESSION_PIN_STORAGE_KEY, JSON.stringify(parsed));
            }
          } catch { /* ignore */ }
        }}
        activePin={activePin}
        admins={admins}
        currentAdmin={currentAdmin}
        onSaveAdminUsers={handleSaveAdminUsers}
        onFaceStatusChange={handleFaceStatusChange}
        gasUrl={gasUrl}
        autoSync={autoSync}
        syncStatus={syncStatus}
        syncLogs={syncLogs}
        psqrmSummary={{
          totalRisks: analytics.totalRisks,
          priorityRisks: analytics.priorityRisks,
          highRisks: analytics.highCount,
          sem1Evaluated: computedRisks.filter((r) => {
            const e1 = Array.isArray(r.semesterEvaluations) ? r.semesterEvaluations[0] : undefined;
            const s = e1 ? e1.residualSeverity : r.evalSeveritySem1;
            const l = e1 ? e1.residualLikelihood : r.evalLikelihoodSem1;
            return s >= 1 && l >= 1;
          }).length,
          sem2Evaluated: computedRisks.filter((r) => {
            const e2 = Array.isArray(r.semesterEvaluations) ? r.semesterEvaluations[1] : undefined;
            return Boolean(e2 && e2.residualSeverity >= 1 && e2.residualLikelihood >= 1);
          }).length,
        }}
        onNavigateTab={setActiveTab}
        onUnlockSuccess={(pin, role, faceVerified, user) => {
          try {
            sessionStorage.setItem(
              SESSION_PIN_STORAGE_KEY,
JSON.stringify({
                pin,
                faceVerified: Boolean(faceVerified),
                ssoName: user?.name,
                ssoEmployeeId: user?.employeeId,
                userMustChange: Boolean(user?.mustChange),
              })
            );
          } catch {
            // ignore storage errors
          }
          setActivePin(pin);
          setUserMustChange(Boolean(user?.mustChange));
          setAdminModalOpen(role === 'user' && Boolean(user?.mustChange));
          void pullFromGoogleSheets({ silent: true, force: true, actionType: 'AUTO_PULL' });
          if (role === 'user') {
            showToast(
              user?.mustChange
                ? `Selamat datang, ${user.name}. Mode User aktif — segera ganti password awal Anda.`
                : `Selamat datang, ${user?.name || 'User'}. Mode User aktif.`
            );
          } else if (role === 'psqrm') {
            setActiveTab('dashboard');
            showToast(
              'Mode Departemen PSQRM aktif. Akses Dashboard, Consolidated Risk, Evaluasi Semester, dan PCRA terbuka.'
            );
          } else {
            const loggedAdmin = findAdminByEmployeeId(pin, admins);
            showToast(
              loggedAdmin
                ? `Selamat datang, ${loggedAdmin.name}. Mode Admin FMSGA aktif.`
                : 'Mode Admin FMSGA aktif. Pengisian evaluasi tetap dikhususkan untuk PSQRM.'
            );
          }
        }}
        onLogout={() => {
          const wasPsqrm = accessRole === 'psqrm';
          const wasUser = accessRole === 'user';
          try {
            sessionStorage.removeItem(SESSION_PIN_STORAGE_KEY);
          } catch {
            // ignore storage errors
          }
          setActivePin(null);
          setUserMustChange(false);
          setSyncStatus({ state: 'idle' });
          showToast(
            wasPsqrm
              ? 'Keluar dari Mode Departemen PSQRM. Aplikasi kembali ke Mode Lihat Saja.'
              : wasUser
                ? 'Keluar dari Mode User. Aplikasi kembali ke Mode Lihat Saja.'
                : 'Keluar dari Mode Admin. Aplikasi kembali ke Mode Lihat Saja.'
          );
        }}
        onSaveGasUrl={handleSaveGasUrl}
        onTestGasUrl={handleTestGasUrl}
        onClearSyncLogs={handleClearSyncLogs}
        onToggleAutoSync={handleToggleAutoSync}
        onPushToSheets={handlePushToSheets}
        onPullFromSheets={handlePullFromSheets}
        onForcePullFromSheets={handleForcePullFromSheets}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onDownloadMasterExcel={handleDownloadMasterExcel}
        onLoadSampleData={handleLoadSampleData}
        onClearWorkbook={handleClearWorkbook}
      />

      {profileIdentity && (
        <ProfilePhotoModal
          open={profilePhotoOpen}
          name={profileIdentity.name}
          roleLabel={profileIdentity.roleLabel}
          photo={profilePhoto}
          saving={profilePhotoSaving}
          onClose={() => setProfilePhotoOpen(false)}
          onSave={(photo) => void handleSaveProfilePhoto(photo)}
          onDelete={() => void handleDeleteProfilePhoto()}
        />
      )}

      <PdfPreviewModal
        open={pdfPreviewOpen}
        initialScope={pdfPreviewScope}
        metadata={state.metadata}
        risks={computedRisks}
        analytics={analytics}
        onClose={() => setPdfPreviewOpen(false)}
        onToast={showToast}
        onBrowserPrintCurrent={handlePrintCurrentSheet}
        onBrowserPrintFull={handlePrintFullReport}
      />

      {toast && (
        <div
          role="status"
          className="no-print fixed bottom-5 right-5 z-50 liquid-glass-strong px-4 py-2.5 flex items-center gap-2 text-xs font-semibold text-[#003B63] animate-ios-in"
        >
          <CheckCircle2 className="w-4 h-4 text-[#009E49] shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
