import React, { useEffect, useRef, useState } from 'react';
import { IdCard, Loader2, ShieldCheck, X } from 'lucide-react';
import {
  AdminUser,
  UserAccount,
  fetchAdminUsers,
  fetchFaceDescriptor,
  findAdminByEmployeeId,
  loginUserAccount,
  saveFaceDescriptorToSheets,
} from '../lib/gasSync';
import {
  FaceModelProgress,
  clearLocalFaceDescriptor,
  getFaceModelProgress,
  loadLocalFaceDescriptor,
  preloadFaceModels,
  saveLocalFaceDescriptor,
  subscribeFaceModelProgress,
} from '../lib/faceAuth';
import { GlassyPinLoginCard } from './GlassyPinLoginCard';
import { FaceAuthStep } from './FaceAuthStep';

interface AdminLoginCardProps {
  admins: AdminUser[];
  gasUrl: string;
  onUnlockSuccess: (
    pin: string,
    role: 'admin' | 'psqrm' | 'user',
    faceVerified?: boolean,
    user?: UserAccount
  ) => void;
  onFaceStatusChange: (employeeId: string, hasFace: boolean) => void;
  onClose: () => void;
}

// Ingatan login Admin terakhir di perangkat/browser ini: hanya ID, nama, dan
// waktu login sukses. Berlaku 1 jam; verifikasi wajah tetap wajib setiap login.
const LAST_ADMIN_LOGIN_KEY = 'risk-register:last-admin-login';
const LAST_ADMIN_LOGIN_TTL_MS = 60 * 60 * 1000;

interface LastAdminLogin {
  employeeId: string;
  name: string;
  loginAt: number;
}

function readLastAdminLogin(): LastAdminLogin | null {
  try {
    const raw = window.localStorage.getItem(LAST_ADMIN_LOGIN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastAdminLogin>;
    if (
      typeof parsed.employeeId !== 'string' ||
      !/^\d{4,12}$/.test(parsed.employeeId) ||
      typeof parsed.name !== 'string' ||
      typeof parsed.loginAt !== 'number' ||
      Date.now() - parsed.loginAt > LAST_ADMIN_LOGIN_TTL_MS ||
      parsed.loginAt > Date.now()
    ) {
      window.localStorage.removeItem(LAST_ADMIN_LOGIN_KEY);
      return null;
    }
    return { employeeId: parsed.employeeId, name: parsed.name, loginAt: parsed.loginAt };
  } catch {
    return null;
  }
}

function saveLastAdminLogin(admin: AdminUser) {
  try {
    const value: LastAdminLogin = {
      employeeId: admin.employeeId,
      name: admin.name,
      loginAt: Date.now(),
    };
    window.localStorage.setItem(LAST_ADMIN_LOGIN_KEY, JSON.stringify(value));
  } catch {
    // localStorage tidak tersedia: login tetap berjalan normal.
  }
}

function clearLastAdminLogin() {
  try {
    window.localStorage.removeItem(LAST_ADMIN_LOGIN_KEY);
  } catch {
    // abaikan
  }
}

// Cache descriptor wajah terdaftar di perangkat ini (hanya 128 angka, bukan
// foto) agar kamera langsung tampil tanpa menunggu panggilan Apps Script.
// Data terbaru tetap diambil di latar dan menggantikan cache bila berubah.
const FACE_DESCRIPTOR_CACHE_PREFIX = 'risk-register:face-descriptor-cache:';

function loadCachedFaceDescriptor(employeeId: string): number[] | null {
  try {
    const raw = window.localStorage.getItem(FACE_DESCRIPTOR_CACHE_PREFIX + employeeId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { descriptor?: unknown };
    const descriptor = parsed.descriptor;
    return Array.isArray(descriptor) &&
      descriptor.length === 128 &&
      descriptor.every((n) => typeof n === 'number' && Number.isFinite(n))
      ? (descriptor as number[])
      : null;
  } catch {
    return null;
  }
}

function saveCachedFaceDescriptor(employeeId: string, descriptor: number[]) {
  try {
    window.localStorage.setItem(
      FACE_DESCRIPTOR_CACHE_PREFIX + employeeId,
      JSON.stringify({ descriptor, cachedAt: Date.now() })
    );
  } catch {
    // localStorage penuh/tidak tersedia: login tetap berjalan normal.
  }
}

function clearCachedFaceDescriptor(employeeId: string) {
  try {
    window.localStorage.removeItem(FACE_DESCRIPTOR_CACHE_PREFIX + employeeId);
  } catch {
    // abaikan
  }
}

interface FaceStepState {
  admin: AdminUser;
  mode: 'enroll' | 'verify';
  storedDescriptor: number[] | null;
  // Descriptor berasal dari perangkat ini (backend belum redeploy / belum
  // terunggah ke Sheets).
  localOnly: boolean;
  faceSupported: boolean;
}

export function AdminLoginCard({
  admins,
  gasUrl,
  onUnlockSuccess,
  onFaceStatusChange,
  onClose,
}: AdminLoginCardProps) {
  const [tab, setTab] = useState<'admin' | 'user' | 'psqrm'>('admin');
  const [employeeId, setEmployeeId] = useState('');
  const [userId, setUserId] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userError, setUserError] = useState('');
  const [userChecking, setUserChecking] = useState(false);
  const [showForgot, setShowForgot] = useState(false);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);
  const [faceStep, setFaceStep] = useState<FaceStepState | null>(null);
  const [modelProgress, setModelProgress] = useState<FaceModelProgress>(
    getFaceModelProgress()
  );
  const inputRef = useRef<HTMLInputElement | null>(null);
  // Admin terakhir yang login sukses < 1 jam lalu di perangkat ini: langsung
  // ke verifikasi wajah tanpa ketik nomor ID lagi.
  const [rememberedAdmin, setRememberedAdmin] = useState<LastAdminLogin | null>(
    () => readLastAdminLogin()
  );
  const autoStartRef = useRef(false);
  const flowTokenRef = useRef(0);

  // Preload model wajah sejak modal Login dibuka agar saat klik Lanjut
  // Verifikasi Wajah model sudah siap (atau hampir siap).
  useEffect(() => {
    preloadFaceModels();
    return subscribeFaceModelProgress(setModelProgress);
  }, []);

  useEffect(() => {
    if (tab === 'admin' && !faceStep) {
      const id = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 60);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [tab, faceStep]);

  const startFaceFlow = async (clean: string): Promise<boolean> => {
    const token = flowTokenRef.current;
    const knownAdmin = findAdminByEmployeeId(clean, admins);
    if (!knownAdmin) {
      setError('Nomor ID tidak terdaftar sebagai Admin. Periksa kembali nomor di ID card Anda.');
      return false;
    }
    setError('');
    // Jalur cepat: descriptor terdaftar sudah tersimpan di perangkat ini,
    // jadi kamera langsung tampil tanpa menunggu jaringan. Keadaan terbaru
    // dari Sheets diambil di latar; bila descriptor berubah, langkah wajah
    // diperbarui, dan bila admin/wajah sudah tidak terdaftar, cache dibuang
    // dan alur dihentikan.
    const cachedDescriptor = loadCachedFaceDescriptor(clean) || loadLocalFaceDescriptor(clean);
    if (cachedDescriptor) {
      setFaceStep({
        admin: knownAdmin,
        mode: 'verify',
        storedDescriptor: cachedDescriptor,
        localOnly: false,
        faceSupported: true,
      });
      void (async () => {
        const [remote, fetched] = await Promise.all([
          fetchAdminUsers(gasUrl).catch(() => null),
          fetchFaceDescriptor(gasUrl, clean).catch(() => null),
        ]);
        if (token !== flowTokenRef.current) return;
        if (!remote) return; // offline: tetap verifikasi terhadap cache
        const remoteAdmin = findAdminByEmployeeId(clean, remote.admins);
        if (!remoteAdmin || (remote.faceSupported && !remoteAdmin.hasFace)) {
          clearCachedFaceDescriptor(clean);
          setFaceStep(null);
          setRememberedAdmin(null);
          setError(
            'Akun Admin atau data wajah Anda sudah tidak terdaftar. Login ulang dengan nomor ID, atau hubungi Admin FMSGA.'
          );
          return;
        }
        if (fetched?.ok && fetched.descriptor) {
          saveCachedFaceDescriptor(clean, fetched.descriptor);
          setFaceStep((current) =>
            current && current.admin.employeeId === clean && current.mode === 'verify'
              ? { ...current, admin: remoteAdmin, storedDescriptor: fetched.descriptor }
              : current
          );
        }
      })();
      return true;
    }
    // Belum ada cache: ambil keadaan terbaru dari Sheets. Descriptor diambil
    // paralel (spekulatif) agar kamera tidak menunggu dua panggilan Apps
    // Script bergantian; hasilnya hanya dipakai bila memang terdaftar.
    const descriptorPromise = fetchFaceDescriptor(gasUrl, clean).catch(() => null);
    const remote = await fetchAdminUsers(gasUrl);
    if (token !== flowTokenRef.current) return false;
    const faceSupported = Boolean(remote?.faceSupported);
    const remoteAdmin = remote ? findAdminByEmployeeId(clean, remote.admins) : null;
    const admin = remoteAdmin || knownAdmin;
    const localDescriptor = loadLocalFaceDescriptor(clean);

    if (faceSupported && admin.hasFace) {
      const fetched = (await descriptorPromise) || { ok: false, descriptor: null };
      if (token !== flowTokenRef.current) return false;
      if (!fetched.ok || !fetched.descriptor) {
        setError(
          'Wajah Anda sudah terdaftar tetapi data wajah gagal diambil dari Google Sheets. Periksa koneksi lalu coba lagi; pendaftaran ulang tidak dibuka agar wajah terdaftar tidak tertimpa.'
        );
        return false;
      }
      saveCachedFaceDescriptor(clean, fetched.descriptor);
      setFaceStep({
        admin,
        mode: 'verify',
        storedDescriptor: fetched.descriptor,
        localOnly: false,
        faceSupported,
      });
      return true;
    }

    if (localDescriptor) {
      // Wajah terdaftar di perangkat ini (backend belum redeploy atau
      // belum terunggah). Verifikasi terhadap data lokal.
      setFaceStep({
        admin,
        mode: 'verify',
        storedDescriptor: localDescriptor,
        localOnly: true,
        faceSupported,
      });
      return true;
    }

    setFaceStep({
      admin,
      mode: 'enroll',
      storedDescriptor: null,
      localOnly: !faceSupported,
      faceSupported,
    });
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setChecking(true);
    try {
      await startFaceFlow(employeeId.replace(/\D/g, ''));
    } finally {
      setChecking(false);
    }
  };

  const handleUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserChecking(true);
    setUserError('');
    try {
      const result = await loginUserAccount(gasUrl, userId.replace(/\D/g, ''), userPassword);
      if (result.ok && result.sessionToken && result.user) {
        onUnlockSuccess(result.sessionToken, 'user', false, result.user);
        return;
      }
      setUserError(result.message);
    } finally {
      setUserChecking(false);
    }
  };

  const handleSwitchAccount = () => {
    // Batalkan alur otomatis yang mungkin masih berjalan, hapus ingatan
    // 1 jam, dan kembali ke input nomor ID.
    flowTokenRef.current += 1;
    clearLastAdminLogin();
    setRememberedAdmin(null);
    setFaceStep(null);
    setEmployeeId('');
    setError('');
    setChecking(false);
  };

  const handleSwitchToUser = () => {
    handleSwitchAccount();
    setTab('user');
  };

  // Login sukses < 1 jam lalu di perangkat ini: langsung mulai langkah
  // Face Recognition untuk admin terakhir (wajah tetap wajib).
  useEffect(() => {
    if (!rememberedAdmin || autoStartRef.current) return;
    autoStartRef.current = true;
    setEmployeeId(rememberedAdmin.employeeId);
    setChecking(true);
    void (async () => {
      try {
        const ok = await startFaceFlow(rememberedAdmin.employeeId);
        if (!ok && flowTokenRef.current === 0) {
          // Admin terakhir tidak lagi terdaftar / data wajah gagal diambil:
          // tampilkan form ID agar bisa login manual.
          setRememberedAdmin(null);
        }
      } finally {
        setChecking(false);
      }
    })();
    // Hanya sekali saat kartu login dibuka.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Return tab PSQRM diletakkan SETELAH semua hooks di atas: bila return ini
  // sebelum useEffect ingatan login 1 jam, hooks yang terpanggil berkurang
  // saat tab PSQRM aktif dan React melempar error #300.
  if (tab === 'psqrm') {
    return (
      <>
        <GlassyPinLoginCard onUnlockSuccess={onUnlockSuccess} onClose={onClose} />
        <button
          type="button"
          onClick={() => setTab('admin')}
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-white/90 border border-[#B8D9EE] text-[#003B63] text-xs font-semibold shadow-lg cursor-pointer"
        >
          &larr; Login Admin pakai Nomor ID + Wajah
        </button>
      </>
    );
  }

  const handleFaceVerified = async (descriptor: number[]): Promise<string | null> => {
    if (!faceStep) return null;
    const { admin, mode, localOnly, faceSupported } = faceStep;

    if (mode === 'verify') {
      if (localOnly && faceSupported && faceStep.storedDescriptor) {
        // Backend kini siap: unggah descriptor lokal agar permanen lintas
        // perangkat. Bila gagal, login tetap lanjut dengan data lokal.
        const uploaded = await saveFaceDescriptorToSheets(
          gasUrl,
          admin.employeeId,
          admin.employeeId,
          faceStep.storedDescriptor
        );
        if (uploaded.ok) {
          clearLocalFaceDescriptor(admin.employeeId);
          onFaceStatusChange(admin.employeeId, true);
        }
      }
      if (faceStep.storedDescriptor) {
        saveCachedFaceDescriptor(admin.employeeId, faceStep.storedDescriptor);
      }
      saveLastAdminLogin(admin);
      onUnlockSuccess(admin.employeeId, 'admin', true);
      return null;
    }

    // Pendaftaran wajah pertama kali.
    if (faceSupported) {
      const saved = await saveFaceDescriptorToSheets(
        gasUrl,
        admin.employeeId,
        admin.employeeId,
        descriptor
      );
      if (saved.ok) {
        saveCachedFaceDescriptor(admin.employeeId, descriptor);
        clearLocalFaceDescriptor(admin.employeeId);
        onFaceStatusChange(admin.employeeId, true);
        saveLastAdminLogin(admin);
        onUnlockSuccess(admin.employeeId, 'admin', true);
        return null;
      }
      saveLocalFaceDescriptor(admin.employeeId, descriptor);
      onFaceStatusChange(admin.employeeId, true);
      return `Wajah terdaftar, tetapi gagal disimpan ke Google Sheets (${saved.message}). Sementara tersimpan di perangkat ini saja; login berikutnya di perangkat ini tetap memakai wajah tersebut.`;
    }

    saveLocalFaceDescriptor(admin.employeeId, descriptor);
    onFaceStatusChange(admin.employeeId, true);
    return 'Wajah terdaftar di perangkat ini. Backend Apps Script belum di-redeploy untuk data wajah, jadi pendaftaran belum permanen lintas perangkat. Setelah Code.gs terbaru ter-deploy, data wajah otomatis terunggah ke Google Sheets pada login berikutnya.';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#003B63]/35 backdrop-blur-sm animate-ios-in no-print">
      <div className="fixed inset-0" aria-hidden="true" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-login-title"
        className="relative z-10 w-full max-w-sm liquid-glass-strong overflow-hidden max-h-[94vh] overflow-y-auto"
      >
        <div className="h-1.5 mayapada-accent-bar" />
        <div className="p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#009E49]/12 border border-[#009E49]/30 flex items-center justify-center text-[#009E49]">
                <IdCard className="w-5 h-5" />
              </div>
              <div>
                <h2 id="admin-login-title" className="text-sm font-bold text-[#003B63]">
                  Login Admin
                </h2>
                <p className="text-[11px] text-slate-500">
                  Nomor ID karyawan, lalu verifikasi wajah
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup login"
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100/80 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {faceStep ? (
            <>
            <FaceAuthStep
              adminName={faceStep.admin.name}
              mode={faceStep.mode}
              storedDescriptor={faceStep.storedDescriptor}
              localOnlyWarning={faceStep.localOnly}
              onVerified={handleFaceVerified}
              onNoticeDone={() => {
                saveLastAdminLogin(faceStep.admin);
                onUnlockSuccess(faceStep.admin.employeeId, 'admin', true);
              }}
              onCancel={() => setFaceStep(null)}
            />
            <button
              type="button"
              onClick={handleSwitchAccount}
              className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#C6DCEB] text-[#003B63] text-xs font-semibold cursor-pointer hover:bg-[#F2F8FC]"
            >
              Bukan saya / Ganti akun
            </button>
            <button
              type="button"
              onClick={handleSwitchToUser}
              className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#C6DCEB] text-[#003B63] text-xs font-semibold cursor-pointer hover:bg-[#F2F8FC]"
            >
              Login sebagai User (ID + Password)
            </button>
            </>
          ) : rememberedAdmin && checking ? (
            <div className="space-y-3 text-center">
              <Loader2 className="w-6 h-6 animate-spin text-[#009E49] mx-auto" />
              <p className="text-xs text-slate-600 leading-relaxed">
                Menyiapkan verifikasi wajah untuk{' '}
                <strong className="text-[#003B63]">{rememberedAdmin.name}</strong>.
                Anda login di perangkat ini kurang dari 1 jam lalu, jadi nomor ID
                tidak perlu diketik lagi — verifikasi wajah tetap wajib.
              </p>
              <button
                type="button"
                onClick={handleSwitchAccount}
                className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#C6DCEB] text-[#003B63] text-xs font-semibold cursor-pointer hover:bg-[#F2F8FC]"
              >
                Bukan saya / Ganti akun
              </button>
              <button
                type="button"
                onClick={handleSwitchToUser}
                className="w-full px-4 py-2.5 rounded-xl bg-white border border-[#C6DCEB] text-[#003B63] text-xs font-semibold cursor-pointer hover:bg-[#F2F8FC]"
              >
                Login sebagai User (ID + Password)
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100/80 border border-slate-200/70 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setTab('admin');
                    preloadFaceModels();
                  }}
                  className={`px-3 py-2 rounded-lg cursor-pointer ${tab === 'admin' ? 'bg-white text-[#003B63] shadow-sm' : 'text-slate-500 hover:text-[#003B63]'}`}
                >
                  Admin
                </button>
                <button
                  type="button"
                  onClick={() => setTab('user')}
                  className={`px-3 py-2 rounded-lg cursor-pointer ${tab === 'user' ? 'bg-white text-[#003B63] shadow-sm' : 'text-slate-500 hover:text-[#003B63]'}`}
                >
                  User
                </button>
                <button
                  type="button"
                  onClick={() => setTab('psqrm')}
                  className="px-3 py-2 rounded-lg text-slate-500 hover:text-[#003B63] cursor-pointer"
                >
                  PSQRM
                </button>
              </div>

              {tab === 'user' ? (
                <form onSubmit={(e) => void handleUserSubmit(e)} className="space-y-3">
                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold text-[#003B63]">NOMOR ID KARYAWAN</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="username"
                      spellCheck={false}
                      maxLength={12}
                      value={userId}
                      onChange={(e) => { setUserId(e.target.value.replace(/\D/g, '')); if (userError) setUserError(''); }}
                      placeholder="Nomor ID karyawan"
                      className="w-full px-4 py-3 rounded-xl border border-[#C6DCEB] bg-white font-mono text-base tracking-[0.2em] text-center text-[#003B63] focus:outline-none focus:border-[#005A9C]"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-[11px] font-bold text-[#003B63]">PASSWORD</span>
                    <input
                      type="password"
                      autoComplete="current-password"
                      value={userPassword}
                      onChange={(e) => { setUserPassword(e.target.value); if (userError) setUserError(''); }}
                      placeholder="Password"
                      className="w-full px-4 py-3 rounded-xl border border-[#C6DCEB] bg-white text-base text-center text-[#003B63] focus:outline-none focus:border-[#005A9C]"
                    />
                  </label>
                  {userError && (
                    <div role="alert" className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-[11px] font-medium text-[#B91C1C] leading-relaxed">
                      {userError}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={userId.length < 4 || !userPassword || userChecking}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-[#007A3D] to-[#009E49] hover:opacity-95 text-white text-sm font-bold shadow-sm cursor-pointer disabled:opacity-45"
                  >
                    {userChecking ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                    <span>{userChecking ? 'Memeriksa...' : 'Login sebagai User'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowForgot((v) => !v)}
                    className="w-full text-[11px] font-semibold text-[#005A9C] hover:underline cursor-pointer"
                  >
                    Lupa password?
                  </button>
                  {showForgot && (
                    <p className="text-[11px] leading-relaxed text-slate-500 text-center">
                      Minta reset password ke Admin FMSGA. Admin mereset lewat panel
                      Kelola User dan memberikan password acak baru, yang wajib
                      diganti setelah login.
                    </p>
                  )}
                  <p className="text-[11px] leading-relaxed text-slate-500 text-center">
                    Password awal diberikan oleh Admin dan wajib diganti setelah login
                    pertama. User dapat input data seperti Admin, tanpa panel Admin.
                  </p>
                </form>
              ) : (
              <>
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
                <label className="block space-y-1.5">
                  <span className="text-[11px] font-bold text-[#003B63]">NOMOR ID KARYAWAN</span>
                  <input
                    ref={inputRef}
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={12}
                    value={employeeId}
                    onChange={(e) => {
                      setEmployeeId(e.target.value.replace(/\D/g, ''));
                      if (error) setError('');
                      preloadFaceModels();
                    }}
                    placeholder="Contoh: 2600026"
                    className="w-full px-4 py-3 rounded-xl border border-[#C6DCEB] bg-white font-mono text-base tracking-[0.2em] text-center text-[#003B63] focus:outline-none focus:border-[#005A9C]"
                  />
                </label>

                {error && (
                  <div
                    role="alert"
                    className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-[11px] font-medium text-[#B91C1C] leading-relaxed"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={employeeId.length < 4 || checking}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-[#007A3D] to-[#009E49] hover:opacity-95 text-white text-sm font-bold shadow-sm cursor-pointer disabled:opacity-45"
                >
                  {checking ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-4 h-4" />
                  )}
                  <span>{checking ? 'Memeriksa nomor ID...' : 'Lanjut Verifikasi Wajah'}</span>
                </button>

                {modelProgress.state === 'loading' && (
                  <div className="space-y-1" role="status">
                    <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-[#009E49] transition-all duration-300"
                        style={{ width: `${modelProgress.percent}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 text-center">
                      Menyiapkan model wajah {modelProgress.percent}% — sekali saja,
                      login berikutnya instan dari cache.
                    </p>
                  </div>
                )}
                {modelProgress.state === 'ready' && (
                  <p className="text-[11px] font-semibold text-[#15803D] text-center" role="status">
                    Model wajah siap.
                  </p>
                )}
                {modelProgress.state === 'error' && (
                  <p className="text-[11px] font-medium text-amber-800 text-center" role="status">
                    Model wajah gagal dimuat. Periksa koneksi, lalu ketik ulang nomor ID
                    atau klik Lanjut untuk mencoba lagi.
                  </p>
                )}
              </form>

              <p className="text-[11px] leading-relaxed text-slate-500 text-center">
                Setelah nomor ID terverifikasi, kamera akan dibuka untuk pendaftaran
                wajah pertama kali atau verifikasi wajah. Admin baru dapat ditambahkan
                oleh Admin yang sudah terdaftar melalui menu Kelola Admin.
              </p>
              </>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
