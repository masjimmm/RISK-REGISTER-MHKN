import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ClipboardCheck,
  CloudDownload,
  CloudUpload,
  Code2,
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  GitBranch,
  History,
  Link2,
  Loader2,
  LogOut,
  RefreshCw,
  ScanFace,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  AccessRole,
  AdminUser,
  DEFAULT_GAS_URL,
  GOOGLE_APPS_SCRIPT_CODE,
  GasSyncResult,
  SyncActionType,
  SyncLogEntry,
  VERIFIED_DEFAULT_GAS_URL,
  buildConnectHtmlFile,
  downloadTextFile,
  UserAccount,
  changeUserPassword,
  isValidGasUrl,
  saveFaceDescriptorToSheets,
  userAdminAction,
  validateGasUrlFormat,
} from '../lib/gasSync';
import { clearLocalFaceDescriptor, loadLocalFaceDescriptor } from '../lib/faceAuth';
import { ActiveTab } from '../types/riskRegister';
import { AdminLoginCard } from './AdminLoginCard';

interface PinAdminModalProps {
  open: boolean;
  onClose: () => void;
  isAdmin: boolean;
  accessRole: AccessRole;
  ssoUserName?: string | null;
  userMustChange?: boolean;
  onUserPasswordChanged?: () => void;
  activePin: string | null;
  admins: AdminUser[];
  currentAdmin: AdminUser | null;
  onSaveAdminUsers: (
    admins: AdminUser[]
  ) => Promise<{ ok: boolean; message: string }>;
  onFaceStatusChange: (employeeId: string, hasFace: boolean) => void;
  gasUrl: string;
  autoSync: boolean;
  syncStatus: {
    state: 'idle' | 'syncing' | 'ok' | 'error';
    message?: string;
    lastSync?: string;
  };
  syncLogs: SyncLogEntry[];
  psqrmSummary?: {
    totalRisks: number;
    priorityRisks: number;
    highRisks: number;
    sem1Evaluated: number;
    sem2Evaluated: number;
  };
  onNavigateTab?: (tab: ActiveTab) => void;
  onUnlockSuccess: (
    pin: string,
    role: 'admin' | 'psqrm' | 'user',
    faceVerified?: boolean,
    user?: UserAccount
  ) => void;
  onLogout: () => void;
  onSaveGasUrl: (url: string) => void;
  onTestGasUrl: (url: string) => Promise<GasSyncResult>;
  onClearSyncLogs: () => void;
  onToggleAutoSync: (enabled: boolean) => void;
  onPushToSheets: () => Promise<void>;
  onPullFromSheets: () => Promise<void>;
  onForcePullFromSheets: () => Promise<void>;
  onExportJson: () => void;
  onImportJson: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onDownloadMasterExcel: () => Promise<void>;
  onLoadSampleData?: () => void;
  onClearWorkbook?: () => void;
}

const ACTION_LABELS: Record<SyncActionType, string> = {
  AUTO_PULL: 'Auto-Pull',
  FORCE_PULL: 'Paksa Tarik',
  MANUAL_PULL: 'Tarik Manual',
  PUSH: 'Kirim Manual',
  AUTO_SYNC: 'Auto-Sync',
  TEST_URL: 'Tes URL',
};

export function PinAdminModal({
  open,
  onClose,
  isAdmin,
  accessRole,
  ssoUserName,
  userMustChange,
  onUserPasswordChanged,
  activePin,
  admins,
  currentAdmin,
  onSaveAdminUsers,
  onFaceStatusChange,
  gasUrl,
  autoSync,
  syncStatus,
  syncLogs,
  psqrmSummary,
  onNavigateTab,
  onUnlockSuccess,
  onLogout,
  onSaveGasUrl,
  onTestGasUrl,
  onClearSyncLogs,
  onToggleAutoSync,
  onPushToSheets,
  onPullFromSheets,
  onForcePullFromSheets,
  onExportJson,
  onImportJson,
  onDownloadMasterExcel,
}: PinAdminModalProps) {
  const [urlDraft, setUrlDraft] = useState(gasUrl || DEFAULT_GAS_URL);
  const [urlSavedFeedback, setUrlSavedFeedback] = useState(false);
  const [testingUrl, setTestingUrl] = useState(false);
  const [testResult, setTestResult] = useState<GasSyncResult | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [downloadingMaster, setDownloadingMaster] = useState(false);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminId, setNewAdminId] = useState('');
  const [adminSaving, setAdminSaving] = useState(false);
  const [adminFeedback, setAdminFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [userAccounts, setUserAccounts] = useState<UserAccount[]>([]);
  const [userAccountsLoading, setUserAccountsLoading] = useState(false);
  const [userSaving, setUserSaving] = useState(false);
  const [userFeedback, setUserFeedback] = useState<{ ok: boolean; message: string } | null>(null);
  const [newUserName, setNewUserName] = useState('');
  const [newUserId, setNewUserId] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<{ ok: boolean; message: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setUrlSavedFeedback(false);
      setTestResult(null);
      return;
    }
    setUrlDraft(gasUrl || DEFAULT_GAS_URL);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, gasUrl, onClose]);

  useEffect(() => {
    if (!open || !isAdmin || !activePin) return;
    let cancelled = false;
    setUserAccountsLoading(true);
    void userAdminAction(gasUrl, activePin, 'list').then((result) => {
      if (cancelled) return;
      setUserAccountsLoading(false);
      if (result.ok && result.users) setUserAccounts(result.users);
      else setUserFeedback({ ok: false, message: result.message });
    });
    return () => { cancelled = true; };
  }, [open, isAdmin, activePin, gasUrl]);

  if (!open) return null;

  const urlFormatCheck = validateGasUrlFormat(urlDraft);

  const handleSaveUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveGasUrl(urlDraft.trim());
    setUrlSavedFeedback(true);
    window.setTimeout(() => setUrlSavedFeedback(false), 2200);
  };

  const handleTestEndpointClick = async () => {
    setTestingUrl(true);
    setTestResult(null);
    try {
      const result = await onTestGasUrl(urlDraft.trim());
      setTestResult(result);
    } finally {
      setTestingUrl(false);
    }
  };

  const handleResetDefaultUrl = () => {
    setUrlDraft(VERIFIED_DEFAULT_GAS_URL);
    onSaveGasUrl(VERIFIED_DEFAULT_GAS_URL);
    setTestResult(null);
    setUrlSavedFeedback(true);
    window.setTimeout(() => setUrlSavedFeedback(false), 2200);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = GOOGLE_APPS_SCRIPT_CODE;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2500);
    }
  };

  const handleDownloadMasterExcelClick = async () => {
    setDownloadingMaster(true);
    try {
      await onDownloadMasterExcel();
    } finally {
      setDownloadingMaster(false);
    }
  };

  const handleDownloadGsFile = () => {
    downloadTextFile('Code.gs', GOOGLE_APPS_SCRIPT_CODE, 'text/javascript;charset=utf-8');
  };

  const handleDownloadHtmlFile = () => {
    const appOrigin =
      typeof window !== 'undefined' && window.location.origin
        ? window.location.origin
        : 'https://riskregistermhkn.vercel.app/';
    const htmlContent = buildConnectHtmlFile(appOrigin, urlDraft.trim() || gasUrl);
    downloadTextFile(
      'Connect_Risk_Register_FMSGA.html',
      htmlContent,
      'text/html;charset=utf-8'
    );
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newAdminName.trim().toUpperCase();
    const employeeId = newAdminId.replace(/\D/g, '');
    if (!name) {
      setAdminFeedback({ ok: false, message: 'Nama admin wajib diisi.' });
      return;
    }
    if (!/^\d{4,12}$/.test(employeeId)) {
      setAdminFeedback({ ok: false, message: 'Nomor ID harus berupa angka (contoh 7 digit pada ID card).' });
      return;
    }
    if (admins.some((a) => a.employeeId === employeeId)) {
      setAdminFeedback({ ok: false, message: `Nomor ID ${employeeId} sudah terdaftar sebagai admin.` });
      return;
    }
    setAdminSaving(true);
    try {
      const result = await onSaveAdminUsers([...admins, { name, employeeId }]);
      setAdminFeedback(result);
      if (result.ok) {
        setNewAdminName('');
        setNewAdminId('');
      }
    } finally {
      setAdminSaving(false);
    }
  };

  const handleRemoveAdmin = async (target: AdminUser) => {
    if (admins.length <= 1) {
      setAdminFeedback({ ok: false, message: 'Admin terakhir tidak dapat dihapus.' });
      return;
    }
    if (currentAdmin && target.employeeId === currentAdmin.employeeId) {
      setAdminFeedback({ ok: false, message: 'Anda tidak dapat menghapus diri sendiri.' });
      return;
    }
    if (!window.confirm(`Hapus admin ${target.name} (${target.employeeId})?`)) return;
    setAdminSaving(true);
    try {
      const result = await onSaveAdminUsers(
        admins.filter((a) => a.employeeId !== target.employeeId)
      );
      setAdminFeedback(result);
    } finally {
      setAdminSaving(false);
    }
  };

  const handleResetFace = async (target: AdminUser) => {
    if (currentAdmin && target.employeeId === currentAdmin.employeeId) {
      setAdminFeedback({
        ok: false,
        message: 'Reset wajah sendiri harus dilakukan oleh Admin lain yang sudah login.',
      });
      return;
    }
    if (
      !window.confirm(
        `Reset data wajah ${target.name} (${target.employeeId})? Admin tersebut harus mendaftarkan wajah lagi pada login berikutnya.`
      )
    ) {
      return;
    }
    setAdminSaving(true);
    try {
      const result = activePin
        ? await saveFaceDescriptorToSheets(gasUrl, activePin, target.employeeId, null)
        : { ok: false, message: 'Sesi Admin tidak ditemukan.' };
      if (result.ok) {
        clearLocalFaceDescriptor(target.employeeId);
        onFaceStatusChange(target.employeeId, false);
        setAdminFeedback({ ok: true, message: result.message });
        return;
      }
      if (loadLocalFaceDescriptor(target.employeeId)) {
        clearLocalFaceDescriptor(target.employeeId);
        onFaceStatusChange(target.employeeId, false);
        setAdminFeedback({
          ok: false,
          message:
            'Data wajah di perangkat ini sudah direset, tetapi backend Apps Script belum di-redeploy untuk data wajah sehingga reset belum permanen lintas perangkat.',
        });
        return;
      }
      setAdminFeedback({ ok: false, message: result.message });
    } finally {
      setAdminSaving(false);
    }
  };


  const applyUserResult = (result: {
    ok: boolean;
    message: string;
    users?: UserAccount[];
    generatedPassword?: string;
    created?: Array<UserAccount & { initialPassword?: string }>;
  }) => {
    if (result.users) setUserAccounts(result.users);
    let message = result.message;
    if (result.generatedPassword) {
      message += ` Password baru (tampil sekali, catat sekarang): ${result.generatedPassword}`;
    }
    if (result.created && result.created.length > 0) {
      message +=
        ' Password awal (tampil sekali, catat sekarang): ' +
        result.created.map((u) => `${u.name}: ${u.initialPassword || '-'}`).join(' · ');
    }
    setUserFeedback({ ok: result.ok, message });
  };

  const handleSeedUsers = async () => {
    if (!activePin) return;
    setUserSaving(true);
    try {
      const result = await userAdminAction(gasUrl, activePin, 'seed');
      applyUserResult({
        ...result,
        message: result.ok
          ? 'User awal dibuat persis daftar Admin dengan password awal acak.'
          : result.message,
      });
    } finally { setUserSaving(false); }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePin) return;
    const name = newUserName.trim().toUpperCase();
    const employeeId = newUserId.replace(/\D/g, '');
    if (!name || !/^\d{4,12}$/.test(employeeId)) {
      setUserFeedback({ ok: false, message: 'Nama dan nomor ID User wajib valid.' });
      return;
    }
    setUserSaving(true);
    try {
      const result = await userAdminAction(gasUrl, activePin, 'add', { name, employeeId });
      applyUserResult(result);
      if (result.ok) { setNewUserName(''); setNewUserId(''); }
    } finally { setUserSaving(false); }
  };

  const handleDeleteUser = async (target: UserAccount) => {
    if (!activePin) return;
    if (!window.confirm(`Hapus akun User ${target.name} (${target.employeeId})?`)) return;
    setUserSaving(true);
    try {
      applyUserResult(await userAdminAction(gasUrl, activePin, 'delete', { employeeId: target.employeeId }));
    } finally { setUserSaving(false); }
  };

  const handleResetUserPassword = async (target: UserAccount) => {
    if (!activePin) return;
    if (!window.confirm(`Reset password ${target.name}? Password acak baru akan ditampilkan sekali.`)) return;
    setUserSaving(true);
    try {
      applyUserResult(await userAdminAction(gasUrl, activePin, 'reset', { employeeId: target.employeeId }));
    } finally { setUserSaving(false); }
  };

  const handleChangeOwnPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePin) return;
    if (newPassword.length < 6) {
      setPasswordFeedback({ ok: false, message: 'Password baru minimal 6 karakter.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ ok: false, message: 'Konfirmasi password baru tidak sama.' });
      return;
    }
    setPasswordSaving(true);
    try {
      const result = await changeUserPassword(gasUrl, activePin, currentPassword, newPassword);
      setPasswordFeedback(result);
      if (result.ok) {
        setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
        onUserPasswordChanged?.();
      }
    } finally { setPasswordSaving(false); }
  };

  const hasValidUrl = isValidGasUrl(gasUrl);
  const isBusy = syncStatus.state === 'syncing';

  if (accessRole === 'viewer') {
    return createPortal(
      <AdminLoginCard
        admins={admins}
        gasUrl={gasUrl}
        onUnlockSuccess={onUnlockSuccess}
        onFaceStatusChange={onFaceStatusChange}
        onClose={onClose}
      />,
      document.body
    );
  }


  if (accessRole === 'user') {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#003B63]/35 backdrop-blur-sm animate-ios-in no-print">
        <div className="fixed inset-0" aria-hidden="true" onClick={onClose} />
        <div role="dialog" aria-modal="true" className="relative z-10 w-full max-w-md liquid-glass-strong overflow-hidden">
          <div className="h-1.5 mayapada-accent-bar" />
          <div className="p-6 space-y-4 text-xs">
            <div>
              <h2 className="text-sm font-bold text-[#003B63]">Mode User</h2>
              <p className="text-slate-500 mt-1">
                {ssoUserName || 'Pengguna'} — Anda dapat melihat, menambah, dan
                mengedit data risk serta PCRA. Panel Admin &amp; Sheets, Kelola Admin,
                dan pengaturan khusus Admin tidak tersedia untuk peran User.
              </p>
            </div>

            {userMustChange && (
              <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-800">
                Password Anda masih password awal. Segera ganti di bawah ini.
              </div>
            )}
            <form onSubmit={(e) => void handleChangeOwnPassword(e)} className="space-y-2">
              <div className="font-bold text-[#003B63]">Ubah Password</div>
              <input type="password" autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder="Password saat ini" className="w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white text-[11.5px] focus:outline-none focus:border-[#005A9C]" />
              <input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Password baru (minimal 6 karakter)" className="w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white text-[11.5px] focus:outline-none focus:border-[#005A9C]" />
              <input type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Ulangi password baru" className="w-full px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white text-[11.5px] focus:outline-none focus:border-[#005A9C]" />
              {passwordFeedback && (
                <div role="status" className={`px-3 py-2 rounded-xl text-[11px] font-medium border ${passwordFeedback.ok ? 'bg-emerald-50 text-[#15803D] border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
                  {passwordFeedback.message}
                </div>
              )}
              <button type="submit" disabled={passwordSaving || !currentPassword || !newPassword} className="w-full px-3 py-2 rounded-xl bg-[#009E49] hover:bg-[#007A3D] text-white font-semibold cursor-pointer disabled:opacity-50">
                {passwordSaving ? 'Menyimpan...' : 'Simpan Password Baru'}
              </button>
            </form>
            <div className="flex gap-2">
              <button type="button" onClick={onClose} className="flex-1 px-3 py-2 rounded-xl bg-[#005A9C] text-white font-semibold cursor-pointer">
                Lanjut Input Data
              </button>
              <button type="button" onClick={() => { onLogout(); onClose(); }} className="flex-1 px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer">
                Keluar
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (accessRole === 'psqrm' && !isAdmin) {
    const total = psqrmSummary?.totalRisks ?? 0;
    const priority = psqrmSummary?.priorityRisks ?? 0;
    const high = psqrmSummary?.highRisks ?? 0;
    const sem1 = psqrmSummary?.sem1Evaluated ?? 0;
    const sem2 = psqrmSummary?.sem2Evaluated ?? 0;

    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#003B63]/35 backdrop-blur-sm animate-ios-in no-print">
        <div className="fixed inset-0" aria-hidden="true" onClick={onClose} />

        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="psqrm-portal-title"
          className="relative z-10 w-full max-w-2xl liquid-glass-strong overflow-hidden max-h-[90vh] flex flex-col"
        >
          <div className="h-1.5 mayapada-accent-bar shrink-0" />

          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200/75 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-[#005A9C]/12 border border-[#005A9C]/30 flex items-center justify-center text-[#005A9C] shrink-0">
                <ClipboardCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 id="psqrm-portal-title" className="text-sm font-bold text-[#003B63]">
                  Portal Departemen PSQRM &mdash; Review &amp; Evaluasi Risiko
                </h2>
                <div className="text-[11px] text-slate-500 font-mono">
                  Akses Evaluasi
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup portal PSQRM"
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-5 overflow-y-auto ehs-scroll text-xs">
            {/* Ringkasan Pengecekan PSQRM */}
            <section className="space-y-2.5">
              <div className="font-bold text-[#003B63]">Ringkasan Pengecekan Risk Register</div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div className="liquid-glass-inner p-3 text-center">
                  <div className="font-mono text-lg font-extrabold text-[#003B63] tabular-nums">{total}</div>
                  <div className="text-[10.5px] font-semibold text-slate-500">Total Risiko</div>
                </div>
                <div className="liquid-glass-inner p-3 text-center">
                  <div className="font-mono text-lg font-extrabold text-[#005A9C] tabular-nums">{priority}</div>
                  <div className="text-[10.5px] font-semibold text-slate-500">Prioritas</div>
                </div>
                <div className="liquid-glass-inner p-3 text-center">
                  <div className="font-mono text-lg font-extrabold text-[#DC2626] tabular-nums">{high}</div>
                  <div className="text-[10.5px] font-semibold text-slate-500">High Risk</div>
                </div>
                <div className="liquid-glass-inner p-3 text-center">
                  <div className="font-mono text-lg font-extrabold text-[#009E49] tabular-nums">{sem1}/{total}</div>
                  <div className="text-[10.5px] font-semibold text-slate-500">Eval Sem 1</div>
                </div>
                <div className="liquid-glass-inner p-3 text-center col-span-2 sm:col-span-1">
                  <div className="font-mono text-lg font-extrabold text-[#007A3D] tabular-nums">{sem2}/{total}</div>
                  <div className="text-[10.5px] font-semibold text-slate-500">Eval Sem 2</div>
                </div>
              </div>
            </section>

            {/* Navigasi Cepat Evaluasi */}
            {onNavigateTab && (
              <section className="space-y-2.5">
                <div className="font-bold text-[#003B63]">Menu Departemen PSQRM</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateTab('dashboard');
                      onClose();
                    }}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#C6DCEB] text-[#003B63] font-semibold cursor-pointer"
                  >
                    <span>Dashboard</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#005A9C] shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateTab('consolidated');
                      onClose();
                    }}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#C6DCEB] text-[#003B63] font-semibold cursor-pointer"
                  >
                    <span>Consolidated Risk</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#005A9C] shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateTab('all-risk');
                      onClose();
                    }}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#C6DCEB] text-[#003B63] font-semibold cursor-pointer"
                  >
                    <span>Risk Assessment All</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#005A9C] shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateTab('priority');
                      onClose();
                    }}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#C6DCEB] text-[#003B63] font-semibold cursor-pointer"
                  >
                    <span>Risk Assessment Priority</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#005A9C] shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateTab('eval-semester');
                      onClose();
                    }}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] hover:opacity-95 text-white font-semibold shadow-sm cursor-pointer"
                  >
                    <span>Evaluasi Semester</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateTab('pcra');
                      onClose();
                    }}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-[#007A3D] to-[#009E49] hover:opacity-95 text-white font-semibold shadow-sm cursor-pointer"
                  >
                    <span>Risk Assessment PCRA (Residual)</span>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateTab('indikator-mutu');
                      onClose();
                    }}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#C6DCEB] text-[#003B63] font-semibold cursor-pointer"
                  >
                    <span>Indikator Mutu Prioritas</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#005A9C] shrink-0" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigateTab('referensi');
                      onClose();
                    }}
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#C6DCEB] text-[#003B63] font-semibold cursor-pointer"
                  >
                    <span>Panduan &amp; Referensi</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#005A9C] shrink-0" />
                  </button>
                </div>
              </section>
            )}

            {/* Info Hak Akses */}
            <div className="liquid-glass-inner p-4 border-[#B8D9EE] space-y-2.5">
              <div className="text-xs font-bold text-[#003B63]">
                Hak Akses Departemen PSQRM
              </div>
              <ul className="space-y-1.5 text-[11.5px] text-slate-600 leading-relaxed list-disc pl-4 marker:text-[#005A9C]">
                <li>
                  Memeriksa data <strong className="text-slate-800">Risk Register</strong> serta
                  mengekspor laporan <strong className="text-slate-800">PDF / Excel</strong>.
                </li>
                <li>
                  Mengisi dan memperbarui{' '}
                  <strong className="text-slate-800">Evaluasi Semester 1 &amp; 2</strong>.
                </li>
                <li>
                  Mengisi{' '}
                  <strong className="text-slate-800">
                    Penilaian Setelah Perbaikan (Residual · D × P = R)
                  </strong>{' '}
                  pada menu <strong className="text-slate-800">Risk Assessment PCRA</strong>.
                </li>
              </ul>
              <p className="pt-2 border-t border-slate-200/75 text-[11px] text-slate-500 leading-relaxed">
                <strong className="text-slate-600">Catatan:</strong> Pengubahan master data risiko,
                penghapusan baris, dan konfigurasi Apps Script dikunci khusus untuk{' '}
                <strong className="text-[#003B63]">Admin FMSGA</strong>.
              </p>
            </div>
          </div>

          {/* Footer Logout */}
          <div className="px-6 py-3.5 border-t border-slate-200/75 bg-white/55 flex items-center justify-between gap-3 shrink-0">
            <span className="text-[11px] text-slate-500">
              Keluar dari sesi PSQRM untuk kembali ke Mode Lihat Saja.
            </span>
            <button
              type="button"
              onClick={() => {
                onLogout();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-red-50 border border-slate-200 hover:border-red-200 text-slate-700 hover:text-[#B91C1C] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar Mode PSQRM</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#003B63]/35 backdrop-blur-sm animate-ios-in no-print">
      <div className="fixed inset-0" aria-hidden="true" onClick={onClose} />

      {/* ============ UNLOCKED STATE: ADMIN & GOOGLE SHEETS DATABASE PANEL ============ */}
      <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-db-title"
          className="relative z-10 w-full max-w-3xl liquid-glass-strong overflow-hidden max-h-[92vh] flex flex-col"
        >
          <div className="h-1.5 mayapada-accent-bar shrink-0" />

          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200/75 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-[#009E49]/12 border border-[#009E49]/30 flex items-center justify-center text-[#009E49] shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 id="admin-db-title" className="text-sm font-bold text-[#003B63]">
                  Pengaturan Admin &amp; Database Google Sheets
                </h2>
                <div className="text-[11px] text-slate-500 font-mono">
                  {currentAdmin
                    ? `${currentAdmin.name} · ID ${currentAdmin.employeeId} · Mode Edit Aktif`
                    : `Mode Edit Aktif · PIN Terverifikasi ${activePin ? '••••' + activePin.slice(-2) : 'OK'}`}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pengaturan admin"
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-6 overflow-y-auto ehs-scroll text-xs">
            {/* Kelola Admin: login memakai nomor ID card */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-[#003B63] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#009E49]" />
                  <span>Kelola Admin</span>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  {admins.length} admin terdaftar
                </span>
              </div>

              <div className="liquid-glass-inner p-3.5 space-y-3">
                <p className="text-[11.5px] text-slate-600 leading-relaxed">
                  Admin login memakai <strong>nomor ID pada ID card</strong> lalu wajib{' '}
                  <strong>verifikasi wajah</strong>. Admin baru mendaftarkan wajahnya pada
                  login pertama. Bila wajah seorang Admin gagal dikenali, Admin lain dapat
                  mereset wajahnya di sini agar ia dapat daftar ulang.
                </p>

                <ul className="space-y-1.5">
                  {admins.map((admin) => {
                    const isSelf =
                      currentAdmin !== null && admin.employeeId === currentAdmin.employeeId;
                    return (
                      <li
                        key={admin.employeeId}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/85 border border-slate-200/80"
                      >
                        <span className="min-w-0">
                          <span className="block font-bold text-[#003B63] truncate">
                            {admin.name}
                            {isSelf && (
                              <span className="ml-2 px-1.5 py-0.5 rounded-md bg-emerald-100 text-[#15803D] text-[10px] font-bold">
                                Anda
                              </span>
                            )}
                          </span>
                          <span className="block font-mono text-[11px] text-slate-500">
                            ID {admin.employeeId}
                          </span>
                          <span
                            className={`mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                              admin.hasFace || loadLocalFaceDescriptor(admin.employeeId)
                                ? 'bg-emerald-100 text-[#15803D]'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            <ScanFace className="w-3 h-3" />
                            {admin.hasFace || loadLocalFaceDescriptor(admin.employeeId)
                              ? 'Wajah terdaftar'
                              : 'Wajah belum terdaftar'}
                          </span>
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={
                            adminSaving ||
                            isSelf ||
                            !(admin.hasFace || loadLocalFaceDescriptor(admin.employeeId))
                          }
                          onClick={() => void handleResetFace(admin)}
                          title={
                            isSelf
                              ? 'Reset wajah sendiri harus oleh Admin lain'
                              : 'Reset wajah agar admin ini daftar ulang'
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-amber-50 border border-slate-200 hover:border-amber-200 text-slate-600 hover:text-amber-800 text-[11px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <ScanFace className="w-3.5 h-3.5" />
                          <span>Reset Wajah</span>
                        </button>
                        <button
                          type="button"
                          disabled={adminSaving || isSelf || admins.length <= 1}
                          onClick={() => void handleRemoveAdmin(admin)}
                          title={
                            isSelf
                              ? 'Tidak dapat menghapus diri sendiri'
                              : admins.length <= 1
                                ? 'Admin terakhir tidak dapat dihapus'
                                : 'Hapus admin'
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-red-50 border border-slate-200 hover:border-red-200 text-slate-600 hover:text-[#B91C1C] text-[11px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Hapus</span>
                        </button>
                        </span>
                      </li>
                    );
                  })}
                </ul>

                <form onSubmit={handleAddAdmin} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    placeholder="Nama admin baru"
                    className="flex-1 px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white text-[11.5px] focus:outline-none focus:border-[#005A9C]"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={12}
                    value={newAdminId}
                    onChange={(e) => setNewAdminId(e.target.value.replace(/\D/g, ''))}
                    placeholder="Nomor ID"
                    className="sm:w-36 px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white font-mono text-[11.5px] focus:outline-none focus:border-[#005A9C]"
                  />
                  <button
                    type="submit"
                    disabled={adminSaving}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#009E49] hover:bg-[#007A3D] text-white font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {adminSaving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <UserPlus className="w-3.5 h-3.5" />
                    )}
                    <span>Tambah Admin</span>
                  </button>
                </form>

                {adminFeedback && (
                  <div
                    role="status"
                    className={`px-3 py-2 rounded-xl text-[11px] font-medium border ${
                      adminFeedback.ok
                        ? 'bg-emerald-50 text-[#15803D] border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {adminFeedback.message}
                  </div>
                )}
              </div>
            </section>

            {/* Kelola User: akun login ID + password (password awal acak) */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-[#003B63] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#009E49]" />
                  <span>Kelola User</span>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  {userAccounts.length} user terdaftar
                </span>
              </div>
              <div className="liquid-glass-inner p-3.5 space-y-3">
                <p className="text-[11.5px] text-slate-600 leading-relaxed">
                  User login memakai <strong>nomor ID karyawan + password</strong>, dapat
                  input data seperti Admin tanpa panel Admin. Password awal acak dan
                  wajib diganti setelah login pertama. Lupa password: reset di
                  sini, password acak baru ditampilkan sekali.
                </p>
                {userAccountsLoading ? (
                  <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Memuat daftar User...
                  </p>
                ) : userAccounts.length === 0 ? (
                  <div className="space-y-2">
                    <p className="text-[11px] text-slate-500">
                      Belum ada akun User. Buat user awal persis nama dan jumlah Admin saat ini.
                    </p>
                    <button
                      type="button"
                      disabled={userSaving}
                      onClick={() => void handleSeedUsers()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#009E49] hover:bg-[#007A3D] text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Buat User Awal dari Daftar Admin</span>
                    </button>
                  </div>
                ) : (
                  <ul className="space-y-1.5">
                    {userAccounts.map((user) => (
                      <li
                        key={user.employeeId}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/85 border border-slate-200/80"
                      >
                        <span className="min-w-0">
                          <span className="block font-bold text-[#003B63] truncate">{user.name}</span>
                          <span className="block font-mono text-[11px] text-slate-500">ID {user.employeeId}</span>
                          {user.mustChange && (
                            <span className="mt-1 inline-flex px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">
                              Password awal belum diganti
                            </span>
                          )}
                        </span>
                        <span className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={userSaving}
                            onClick={() => void handleResetUserPassword(user)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-amber-50 border border-slate-200 text-slate-600 hover:text-amber-800 text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Reset Password</span>
                          </button>
                          <button
                            type="button"
                            disabled={userSaving}
                            onClick={() => void handleDeleteUser(user)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-red-50 border border-slate-200 text-slate-600 hover:text-[#B91C1C] text-[11px] font-semibold cursor-pointer disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                <form onSubmit={handleAddUser} className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="Nama user baru"
                    className="flex-1 px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white text-[11.5px] focus:outline-none focus:border-[#005A9C]"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={12}
                    value={newUserId}
                    onChange={(e) => setNewUserId(e.target.value.replace(/\D/g, ''))}
                    placeholder="Nomor ID"
                    className="sm:w-36 px-3 py-2 rounded-xl border border-[#C6DCEB] bg-white font-mono text-[11.5px] focus:outline-none focus:border-[#005A9C]"
                  />
                  <button
                    type="submit"
                    disabled={userSaving}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#009E49] hover:bg-[#007A3D] text-white font-semibold whitespace-nowrap cursor-pointer disabled:opacity-50"
                  >
                    {userSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                    <span>Tambah User</span>
                  </button>
                </form>
                {userFeedback && (
                  <div role="status" className={`px-3 py-2 rounded-xl text-[11px] font-medium border ${userFeedback.ok ? 'bg-emerald-50 text-[#15803D] border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
                    {userFeedback.message}
                  </div>
                )}
              </div>
            </section>

            {/* 1. Download Excel Master & Paket Connect Spreadsheet */}
            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-[#003B63] flex items-center gap-1.5">
                  <FileSpreadsheet className="w-4 h-4 text-[#009E49]" />
                  <span>1. Download Excel Master &amp; Paket Connect Spreadsheet</span>
                </div>
                <span className="text-[11px] font-semibold text-[#009E49]">
                  Siap Unggah ke Google Sheets
                </span>
              </div>

              <div className="liquid-glass-inner p-3.5 space-y-3 border-[#B8DEC9]/90 bg-gradient-to-br from-emerald-50/55 via-white/80 to-sky-50/55">
                <p className="text-[11.5px] text-slate-600 leading-relaxed">
                  Unduh <strong>Excel Master (.xlsx)</strong> berisi seluruh 5 sheet resmi berformula
                  aktif + lembar <strong>Panduan &amp; Kode Sync</strong>, lalu unggah ke Google Drive
                  &rarr; <strong>Buka dengan Google Sheets</strong> dan masukkan{' '}
                  <strong>Code.gs</strong> agar data langsung sinkron 2 arah lintas perangkat.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={downloadingMaster}
                    onClick={() => void handleDownloadMasterExcelClick()}
                    className="sm:col-span-3 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#007A3D] to-[#009E49] hover:opacity-95 text-white font-bold shadow-sm transition-opacity cursor-pointer disabled:opacity-60"
                  >
                    {downloadingMaster ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        <span>Menyiapkan Excel Master...</span>
                      </>
                    ) : (
                      <>
                        <FileSpreadsheet className="w-4 h-4 shrink-0" />
                        <span>Download Excel Master (.xlsx) — Siap Connect Sheets</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadGsFile}
                    className="sm:col-span-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#C6DCEB] text-[#003B63] font-semibold transition-colors cursor-pointer"
                  >
                    <Code2 className="w-3.5 h-3.5 text-[#005A9C] shrink-0" />
                    <span>Unduh Code.gs</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadHtmlFile}
                    className="sm:col-span-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#C6DCEB] text-[#003B63] font-semibold transition-colors cursor-pointer"
                  >
                    <FileCode2 className="w-3.5 h-3.5 text-[#005A9C] shrink-0" />
                    <span>Unduh File HTML</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="sm:col-span-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#C6DCEB] text-[#003B63] font-semibold transition-colors cursor-pointer"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#009E49] shrink-0" />
                        <span className="text-[#009E49]">Code.gs Disalin!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#005A9C] shrink-0" />
                        <span>Salin Code.gs</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </section>

            {/* 2. GAS_WEB_APP_URL Input, Validasi Live, Sync Controls & Log Diagnostics */}
            <section className="space-y-3 pt-4 border-t border-slate-200/75">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-[#003B63] flex items-center gap-1.5">
                  <Link2 className="w-3.5 h-3.5 text-[#005A9C]" />
                  <span>2. Validasi URL Web App Google Apps Script (/exec) &amp; Sinkronisasi</span>
                </div>
                <span
                  className={`text-[11px] font-semibold ${
                    hasValidUrl ? 'text-[#009E49]' : 'text-amber-700'
                  }`}
                >
                  {hasValidUrl ? 'Terkonfigurasi' : 'Perlu Diperbaiki'}
                </span>
              </div>

              <form onSubmit={handleSaveUrlSubmit} className="space-y-2">
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={urlDraft}
                    onChange={(e) => {
                      setUrlDraft(e.target.value);
                      if (testResult) setTestResult(null);
                    }}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className={`flex-1 px-3 py-2 rounded-xl border bg-white font-mono text-[11.5px] focus:outline-none ${
                      urlFormatCheck.valid
                        ? 'border-[#C6DCEB] focus:border-[#005A9C]'
                        : 'border-red-300 focus:border-red-500'
                    }`}
                  />
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      type="submit"
                      disabled={!urlFormatCheck.valid}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#005A9C] hover:bg-[#003B63] text-white font-semibold whitespace-nowrap cursor-pointer disabled:opacity-45"
                    >
                      {urlSavedFeedback ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Tersimpan</span>
                        </>
                      ) : (
                        <span>Simpan URL</span>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={!urlFormatCheck.valid || testingUrl}
                      onClick={() => void handleTestEndpointClick()}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#005A9C]/40 text-[#003B63] font-semibold whitespace-nowrap cursor-pointer disabled:opacity-45"
                    >
                      {testingUrl ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#005A9C]" />
                      ) : (
                        <Activity className="w-3.5 h-3.5 text-[#009E49]" />
                      )}
                      <span>{testingUrl ? 'Menguji...' : 'Tes & Validasi URL'}</span>
                    </button>
                  </div>
                </div>

                {!urlFormatCheck.valid && urlFormatCheck.reason && (
                  <div className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-[11px] text-[#B91C1C] flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{urlFormatCheck.reason}</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleResetDefaultUrl}
                      className="underline font-semibold whitespace-nowrap cursor-pointer"
                    >
                      Pakai URL Default
                    </button>
                  </div>
                )}

                {urlDraft.trim() !== VERIFIED_DEFAULT_GAS_URL && (
                  <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
                    <span>URL berbeda dari default terverifikasi aplikasi.</span>
                    <button
                      type="button"
                      onClick={handleResetDefaultUrl}
                      className="text-[#005A9C] hover:underline font-semibold cursor-pointer"
                    >
                      Reset ke URL Default Terverifikasi
                    </button>
                  </div>
                )}

                {testResult && (
                  <div
                    className={`p-3 rounded-xl border text-[11px] space-y-1 ${
                      testResult.ok
                        ? 'bg-emerald-50/90 border-emerald-200 text-[#15803D]'
                        : 'bg-red-50/90 border-red-200 text-[#B91C1C]'
                    }`}
                  >
                    <div className="font-bold flex items-center gap-1.5">
                      {testResult.ok ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>
                        {testResult.ok
                          ? `Endpoint Valid · Terbaca ${testResult.riskCount ?? 0} risiko di Google Sheets`
                          : 'Validasi Endpoint Gagal'}
                      </span>
                      {typeof testResult.durationMs === 'number' && (
                        <span className="ml-auto font-mono text-[10px] opacity-80">
                          {testResult.httpStatus ? `HTTP ${testResult.httpStatus} · ` : ''}
                          {testResult.durationMs} ms
                        </span>
                      )}
                    </div>
                    <div className="leading-relaxed">{testResult.message}</div>
                    {testResult.ok && testResult.availableYears && testResult.availableYears.length > 0 && (
                      <div className="font-mono text-[10.5px] opacity-90">
                        Tahun tersedia di Spreadsheet: {testResult.availableYears.join(', ')}
                        {testResult.detectedYear ? ` · Aktif: ${testResult.detectedYear}` : ''}
                      </div>
                    )}
                  </div>
                )}
              </form>

              {/* Two-Way Sync Buttons + Anti-Cache Force Pull + Auto-Sync Toggle */}
              <div className="liquid-glass-inner p-3.5 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={!hasValidUrl || isBusy}
                    onClick={() => void onPushToSheets()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#009E49] hover:bg-[#007A3D] text-white font-semibold transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <CloudUpload className="w-4 h-4 shrink-0" />
                    <span>{isBusy ? 'Menyinkronkan...' : 'Kirim ke Sheets'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!hasValidUrl || isBusy}
                    onClick={() => void onPullFromSheets()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#005A9C]/35 text-[#003B63] font-semibold transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <CloudDownload className="w-4 h-4 text-[#005A9C] shrink-0" />
                    <span>Tarik Tahun Aktif</span>
                  </button>

                  <button
                    type="button"
                    disabled={!hasValidUrl || isBusy}
                    onClick={() => void onForcePullFromSheets()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#003B63] hover:bg-[#005A9C] text-white font-semibold transition-colors cursor-pointer disabled:opacity-45"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isBusy ? 'animate-spin' : ''}`} />
                    <span>Paksa Tarik (Anti-Cache)</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/75">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={autoSync}
                      onChange={(e) => onToggleAutoSync(e.target.checked)}
                      className="w-4 h-4 accent-[#009E49] rounded"
                    />
                    <span className="font-semibold text-slate-700">
                      Auto-Sync otomatis setiap Admin menambah/mengubah data
                    </span>
                  </label>
                  {syncStatus.lastSync && (
                    <span className="text-[11px] font-mono text-slate-500">
                      Terakhir: {syncStatus.lastSync}
                    </span>
                  )}
                </div>

                {syncStatus.message && (
                  <div
                    className={`px-3 py-2 rounded-xl text-[11px] font-medium ${
                      syncStatus.state === 'error'
                        ? 'bg-red-50 text-[#B91C1C] border border-red-200'
                        : syncStatus.state === 'ok'
                          ? 'bg-emerald-50 text-[#15803D] border border-emerald-200'
                          : 'bg-sky-50 text-[#005A9C] border border-sky-200'
                    }`}
                  >
                    {syncStatus.message}
                  </div>
                )}
              </div>

              {/* Riwayat Log Sinkronisasi Terakhir (Diagnostik Perangkat) */}
              <div className="liquid-glass-inner p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-[#003B63] flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5 text-[#005A9C]" />
                    <span>Riwayat Log Sinkronisasi Terakhir ({syncLogs.length})</span>
                  </div>
                  {syncLogs.length > 0 && (
                    <button
                      type="button"
                      onClick={onClearSyncLogs}
                      className="text-[11px] text-slate-500 hover:text-[#B91C1C] font-semibold cursor-pointer"
                    >
                      Bersihkan Log
                    </button>
                  )}
                </div>

                {syncLogs.length === 0 ? (
                  <div className="text-[11px] text-slate-500 py-2">
                    Belum ada log sinkronisasi. Klik <strong>Tes &amp; Validasi URL</strong> atau{' '}
                    <strong>Paksa Tarik (Anti-Cache)</strong> untuk melihat diagnosa koneksi perangkat ini.
                  </div>
                ) : (
                  <div className="max-h-44 overflow-y-auto ehs-scroll space-y-1.5 pr-1">
                    {syncLogs.map((log) => (
                      <div
                        key={log.id}
                        className={`p-2 rounded-xl border text-[11px] flex flex-col gap-0.5 ${
                          log.status === 'ok'
                            ? 'bg-white/85 border-emerald-200/80'
                            : 'bg-red-50/70 border-red-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                                log.status === 'ok'
                                  ? 'bg-emerald-100 text-[#15803D]'
                                  : 'bg-red-100 text-[#B91C1C]'
                              }`}
                            >
                              {log.status === 'ok' ? 'OK' : 'GAGAL'}
                            </span>
                            <span className="font-bold text-[#003B63]">
                              {ACTION_LABELS[log.action]}
                            </span>
                            {typeof log.riskCount === 'number' && (
                              <span className="font-mono text-[10.5px] font-semibold text-[#005A9C]">
                                {log.riskCount} risiko
                              </span>
                            )}
                            {log.tahun && (
                              <span className="font-mono text-[10px] text-slate-500">
                                · Th {log.tahun}
                              </span>
                            )}
                          </div>
                          <div className="font-mono text-[10px] text-slate-500 flex items-center gap-1.5">
                            {typeof log.durationMs === 'number' && <span>{log.durationMs}ms</span>}
                            <span>{log.timestamp}</span>
                          </div>
                        </div>
                        <div
                          className={`leading-snug ${
                            log.status === 'ok' ? 'text-slate-600' : 'text-[#B91C1C]'
                          }`}
                        >
                          {log.message}
                        </div>
                        {log.urlShort && (
                          <div className="font-mono text-[9.5px] text-slate-400 truncate">
                            Endpoint: {log.urlShort}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* 3. Kode Google Apps Script (Code.gs) + Panduan Berurutan Apps Script -> GitHub -> Vercel */}
            <section className="space-y-3 pt-4 border-t border-slate-200/75">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold text-[#003B63] flex items-center gap-1.5">
                  <Code2 className="w-3.5 h-3.5 text-[#005A9C]" />
                  <span>3. Kode Google Apps Script (Code.gs) &amp; Panduan Apps Script &rarr; GitHub &rarr; Vercel</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleDownloadGsFile}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#F2F8FC] border border-[#C6DCEB] text-[#003B63] text-[11px] font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5 text-[#005A9C]" />
                    <span>Unduh .gs</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyCode()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white text-[11px] font-semibold hover:opacity-95 cursor-pointer"
                  >
                    {copiedCode ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Kode Disalin!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Salin Kode Apps Script</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <pre className="p-3 rounded-xl bg-[#0F172A] text-slate-100 font-mono text-[10.5px] leading-relaxed max-h-52 overflow-auto ehs-scroll border border-slate-700 select-all">
                <code>{GOOGLE_APPS_SCRIPT_CODE}</code>
              </pre>

              {/* Panduan Berurutan: Apps Script -> GitHub -> Vercel */}
              <div className="liquid-glass-inner p-3.5 text-[11px] text-slate-600 space-y-2.5 border-[#B8D9EE]">
                <div className="font-bold text-[#003B63] flex items-center gap-1.5">
                  <GitBranch className="w-3.5 h-3.5 text-[#005A9C]" />
                  <span>Panduan Berurutan: Apps Script &rarr; GitHub &rarr; Vercel (Pasti Sinkron Semua Laptop)</span>
                </div>
                <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
                  <li>
                    <strong>Tahap 1 — Apps Script (Google Sheets):</strong> Buka Google Sheets master Anda &rarr;{' '}
                    <strong>Extensions &rarr; Apps Script</strong> &rarr; hapus semua isi <code>Code.gs</code> lama &rarr; tempel kode di atas &rarr; klik <strong>Save</strong>. Lalu klik <strong>Deploy &rarr; Manage deployments &rarr; Edit (ikon pensil)</strong> &rarr; Version: <strong>New version</strong> &rarr; Execute as: <strong>Me</strong> &rarr; Who has access: <strong>Anyone</strong> &rarr; klik <strong>Deploy</strong> &rarr; salin URL <code>/exec</code>.
                  </li>
                  <li>
                    <strong>Tahap 2 — Validasi Koneksi di Web App:</strong> Tempel URL <code>/exec</code> di kolom nomor 2 &rarr; klik <strong>Simpan URL</strong> &rarr; klik <strong>Tes &amp; Validasi URL</strong>. Pastikan status hijau muncul (contoh: <code>Endpoint Valid · Terbaca 96 risiko</code>).
                  </li>
                  <li>
                    <strong>Tahap 3 — Sinkron Kode ke GitHub:</strong> Jika URL <code>/exec</code> Anda berubah, perbarui konstanta <code>VERIFIED_DEFAULT_GAS_URL</code> di <code>src/lib/gasSync.ts</code>, lalu <strong>commit &amp; push</strong> perubahan ke repository GitHub Anda.
                  </li>
                  <li>
                    <strong>Tahap 4 — Deploy Otomatis Vercel:</strong> Vercel akan otomatis mem-build ulang setiap ada push ke GitHub (atau bisa pasang Environment Variable <code>VITE_GAS_WEB_APP_URL</code> di Vercel &rarr; Settings &rarr; Environment Variables lalu <strong>Redeploy</strong>). Setelah live, buka di laptop/HP mana pun — data langsung menarik jumlah risiko terbaru otomatis, atau klik tombol <strong>Paksa Tarik Data Google Sheets</strong> di header atas!
                  </li>
                </ol>
              </div>
            </section>

            {/* 4. Utilitas Backup & Reset Data */}
            <section className="space-y-2.5 pt-4 border-t border-slate-200/75">
              <div className="font-bold text-[#003B63]">4. Utilitas Backup &amp; Data Lokal</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onExportJson}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F2F8FC] border border-slate-200 text-[#003B63] font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#005A9C]" />
                  <span>Simpan JSON</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-1.5 px-3 py-2 bg-white hover:bg-[#F2F8FC] border border-slate-200 text-[#003B63] font-semibold rounded-xl transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#005A9C]" />
                  <span>Muat JSON</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={onImportJson}
                  className="hidden"
                />
              </div>
            </section>
          </div>

          {/* Footer Logout */}
          <div className="px-6 py-3.5 border-t border-slate-200/75 bg-white/55 flex items-center justify-between gap-3 shrink-0">
            <span className="text-[11px] text-slate-500">
              Keluar untuk mengunci kembali panel ini ke Mode Lihat Saja.
            </span>
            <button
              type="button"
              onClick={() => {
                onLogout();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white hover:bg-red-50 border border-slate-200 hover:border-red-200 text-slate-700 hover:text-[#B91C1C] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar Mode Admin</span>
            </button>
          </div>
      </div>
    </div>
  );
}
