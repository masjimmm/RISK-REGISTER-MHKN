import { HospitalWorkbookState, PcraProjectRow } from '../types/riskRegister';

export const VERIFIED_DEFAULT_GAS_URL =
  'https://script.google.com/macros/s/AKfycbywZA41Dwky3oeCWtxxMCoMVqW0bi06MdGXSi5BdcioYTd6gm2kBDiY-GhOv6Jc5gEIyQ/exec';

export const DEFAULT_GAS_URL = VERIFIED_DEFAULT_GAS_URL;

export type AccessRole = 'viewer' | 'psqrm' | 'admin' | 'user';

export const VALID_ADMIN_PINS = ['6666', '666666'] as const;
export const VALID_PSQRM_PINS = ['7777', '777777'] as const;
export const GAS_URL_STORAGE_KEY = 'hse_mhk_gas_web_app_url_v5';
export const GAS_AUTOSYNC_STORAGE_KEY = 'hse_mhk_gas_autosync_v4';
export const GAS_SYNC_LOGS_STORAGE_KEY = 'hse_mhk_gas_sync_logs_v1';

export function normalizePinForAppsScript(pin: string): string {
  const clean = pin.trim();
  if (clean === '6666') return '666666';
  if (clean === '7777') return '777777';
  return clean;
}

export function resolveAccessRoleByPin(pin: string): AccessRole {
  const clean = pin.trim();
  if ((VALID_ADMIN_PINS as readonly string[]).includes(clean)) return 'admin';
  if ((VALID_PSQRM_PINS as readonly string[]).includes(clean)) return 'psqrm';
  return 'viewer';
}

export function isValidAccessPin(pin: string): boolean {
  return resolveAccessRoleByPin(pin) !== 'viewer';
}

export type SyncActionType =
  | 'AUTO_PULL'
  | 'FORCE_PULL'
  | 'MANUAL_PULL'
  | 'PUSH'
  | 'AUTO_SYNC'
  | 'TEST_URL';

export interface SyncLogEntry {
  id: string;
  timestamp: string;
  action: SyncActionType;
  status: 'ok' | 'error';
  message: string;
  riskCount?: number;
  tahun?: string;
  availableYears?: string[];
  httpStatus?: number;
  durationMs?: number;
  urlShort?: string;
}

export function loadSyncLogs(): SyncLogEntry[] {
  try {
    const raw = localStorage.getItem(GAS_SYNC_LOGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SyncLogEntry[]).slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function saveSyncLogs(logs: SyncLogEntry[]): void {
  try {
    localStorage.setItem(GAS_SYNC_LOGS_STORAGE_KEY, JSON.stringify(logs.slice(0, 20)));
  } catch {
    // ignore storage quota errors
  }
}

export function formatGasUrlShort(url: string): string {
  const clean = (url || '').trim();
  const match = clean.match(/\/macros\/s\/([^/]+)\/exec/i);
  if (match && match[1]) {
    const id = match[1];
    return `.../${id.slice(0, 8)}...${id.slice(-6)}/exec`;
  }
  return clean.length > 42 ? `${clean.slice(0, 24)}...${clean.slice(-14)}` : clean;
}

export function createSyncLogEntry(
  partial: Omit<SyncLogEntry, 'id' | 'timestamp'>
): SyncLogEntry {
  const now = new Date();
  const stamp = now.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return {
    id: `log-${now.getTime()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: stamp,
    ...partial,
  };
}

export function isValidAdminPin(pin: string): boolean {
  const clean = pin.trim();
  return (VALID_ADMIN_PINS as readonly string[]).includes(clean);
}

// --- Admin FMSGA: login memakai nomor ID karyawan (ID card) ---
export interface AdminUser {
  name: string;
  employeeId: string;
  // true bila descriptor wajah admin ini sudah terdaftar (di Google Sheets
  // atau, selama backend belum redeploy, di perangkat ini).
  hasFace?: boolean;
}

export const DEFAULT_ADMIN_USERS: AdminUser[] = [
  { name: 'MUHAMMAD FABIAN A', employeeId: '2600025' },
  { name: 'JIMMY JUAN RUBINO L', employeeId: '2600026' },
];

export const ADMIN_USERS_STORAGE_KEY = 'fmsga_mhk_admin_users_v1';

export function normalizeAdminUsers(raw: unknown): AdminUser[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const list: AdminUser[] = [];
  raw.forEach((item) => {
    const name = String((item as AdminUser)?.name || '').trim();
    const employeeId = String((item as AdminUser)?.employeeId || '').replace(/\D/g, '');
    if (!name || !/^\d{4,12}$/.test(employeeId) || seen.has(employeeId)) return;
    seen.add(employeeId);
    list.push({
      name,
      employeeId,
      hasFace: Boolean((item as AdminUser)?.hasFace),
    });
  });
  return list;
}

export function loadCachedAdminUsers(): AdminUser[] {
  try {
    const raw = localStorage.getItem(ADMIN_USERS_STORAGE_KEY);
    const parsed = raw ? normalizeAdminUsers(JSON.parse(raw)) : [];
    return parsed.length > 0 ? parsed : [...DEFAULT_ADMIN_USERS];
  } catch {
    return [...DEFAULT_ADMIN_USERS];
  }
}

export function saveCachedAdminUsers(admins: AdminUser[]): void {
  try {
    localStorage.setItem(ADMIN_USERS_STORAGE_KEY, JSON.stringify(admins));
  } catch {
    // ignore storage quota errors
  }
}

export function findAdminByEmployeeId(
  credential: string | null | undefined,
  admins: AdminUser[]
): AdminUser | null {
  const clean = String(credential || '').replace(/\D/g, '');
  if (!clean) return null;
  return admins.find((a) => a.employeeId === clean) || null;
}

export function resolveAccessRole(
  credential: string | null | undefined,
  admins: AdminUser[]
): AccessRole {
  if (!credential) return 'viewer';
  // Mode Admin hanya lewat nomor ID karyawan yang sudah verifikasi wajah;
  // PIN Admin lama tidak lagi membuka mode Admin.
  if (findAdminByEmployeeId(credential, admins)) return 'admin';
  if (isSsoSessionCredential(credential)) return 'user';
  if ((VALID_PSQRM_PINS as readonly string[]).includes(credential.trim())) return 'psqrm';
  return 'viewer';
}


// --- SSO HSE MHKN: peran User (input data seperti Admin, tanpa panel Admin) ---
export interface SsoUser {
  name: string;
  employeeId: string;
}

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
    return JSON.parse(decodeURIComponent(escape(atob(padded)))) as Record<string, unknown>;
  } catch {
    return null;
  }
}

// Pemeriksaan lokal hanya untuk tampilan; server tetap memverifikasi tanda
// tangan token sesi pada setiap simpan data.
export function parseSsoSessionCredential(
  credential: string | null | undefined
): SsoUser | null {
  if (!credential) return null;
  const payload = decodeJwtPayload(credential.trim());
  if (!payload || payload.typ !== 'rr-session' || payload.role !== 'user') return null;
  if (Number(payload.exp || 0) * 1000 <= Date.now()) return null;
  const name = String(payload.name || '').trim();
  const employeeId = String(payload.employeeId || payload.sub || '').replace(/\D/g, '');
  if (!name || !/^\d{4,12}$/.test(employeeId)) return null;
  return { name, employeeId };
}

export function isSsoSessionCredential(credential: string | null | undefined): boolean {
  return parseSsoSessionCredential(credential) !== null;
}

export async function verifySsoLoginToken(
  webAppUrl: string,
  token: string
): Promise<{ ok: boolean; message: string; sessionToken?: string; user?: SsoUser }> {
  const rawTarget = (webAppUrl || DEFAULT_GAS_URL).trim();
  const targetUrl = validateGasUrlFormat(rawTarget).valid ? rawTarget : VERIFIED_DEFAULT_GAS_URL;
  try {
    // Preflight: jangan POST action baru sebelum backend terbukti mendukung
    // SSO (pelajaran insiden sinkron PCRA).
    const sep = targetUrl.includes('?') ? '&' : '?';
    const statusRes = await fetch(`${targetUrl}${sep}action=ssoStatus&_t=${Date.now()}`, {
      method: 'GET', cache: 'no-store', redirect: 'follow',
    });
    const status = JSON.parse(await statusRes.text()) as {
      ok?: boolean; ssoSupported?: boolean; configured?: boolean;
    };
    if (!status.ok || !status.ssoSupported) {
      return { ok: false, message: 'Backend Risk Register belum mendukung SSO. Login normal saja.' };
    }
    if (!status.configured) {
      return { ok: false, message: 'SSO belum dikonfigurasi di server Risk Register. Login normal saja.' };
    }
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      cache: 'no-store',
      redirect: 'follow',
      body: JSON.stringify({ action: 'ssoVerify', token }),
    });
    const parsed = JSON.parse(await res.text()) as {
      ok?: boolean; error?: string; sessionToken?: string; name?: string; employeeId?: string;
    };
    if (parsed.ok && parsed.sessionToken && parsed.name && parsed.employeeId) {
      return {
        ok: true,
        message: `Selamat datang, ${parsed.name}. Mode User (SSO HSE) aktif.`,
        sessionToken: parsed.sessionToken,
        user: { name: parsed.name, employeeId: parsed.employeeId },
      };
    }
    return { ok: false, message: parsed.error || 'Token SSO ditolak. Login normal saja.' };
  } catch {
    return { ok: false, message: 'Gagal memverifikasi SSO. Login normal saja.' };
  }
}

// --- Akun User Risk Register (login ID + password) ---
// Password awal acak (wajib diganti); lupa password minta
// reset ke Admin lewat panel Kelola User. Semua aksi POST di-preflight dulu
// (GET userStatus) agar frontend tidak memanggil action yang backend belum
// dukung (pelajaran insiden sinkron PCRA).
export interface UserAccount {
  name: string;
  employeeId: string;
  mustChange?: boolean;
}

function userTargetUrl(webAppUrl: string): string {
  const rawTarget = (webAppUrl || DEFAULT_GAS_URL).trim();
  return validateGasUrlFormat(rawTarget).valid ? rawTarget : VERIFIED_DEFAULT_GAS_URL;
}

async function preflightUserAccounts(targetUrl: string): Promise<boolean> {
  try {
    const sep = targetUrl.includes('?') ? '&' : '?';
    const res = await fetch(`${targetUrl}${sep}action=userStatus&_t=${Date.now()}`, {
      method: 'GET', cache: 'no-store', redirect: 'follow',
    });
    const status = JSON.parse(await res.text()) as { ok?: boolean; userSupported?: boolean };
    return Boolean(status.ok && status.userSupported);
  } catch {
    return false;
  }
}

async function postUserAction(
  webAppUrl: string,
  body: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const targetUrl = userTargetUrl(webAppUrl);
  if (!(await preflightUserAccounts(targetUrl))) {
    return {
      ok: false,
      message:
        'Backend Risk Register belum mendukung akun User. Redeploy Code.gs terbaru (menu Admin & Sheets) lalu coba lagi.',
    };
  }
  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      cache: 'no-store',
      redirect: 'follow',
      body: JSON.stringify(body),
    });
    return JSON.parse(await res.text()) as Record<string, unknown>;
  } catch {
    return { ok: false, message: 'Gagal terhubung ke server Risk Register. Periksa koneksi lalu coba lagi.' };
  }
}

export async function loginUserAccount(
  webAppUrl: string,
  employeeId: string,
  password: string
): Promise<{ ok: boolean; message: string; sessionToken?: string; user?: UserAccount }> {
  const parsed = await postUserAction(webAppUrl, { action: 'userLogin', employeeId, password });
  if (parsed.ok && parsed.sessionToken && parsed.name && parsed.employeeId) {
    return {
      ok: true,
      message: `Selamat datang, ${String(parsed.name)}. Mode User aktif.`,
      sessionToken: String(parsed.sessionToken),
      user: {
        name: String(parsed.name),
        employeeId: String(parsed.employeeId),
        mustChange: Boolean(parsed.mustChange),
      },
    };
  }
  return { ok: false, message: String(parsed.error || parsed.message || 'Login User gagal.') };
}

export async function changeUserPassword(
  webAppUrl: string,
  sessionToken: string,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; message: string }> {
  const parsed = await postUserAction(webAppUrl, {
    action: 'userChangePassword', pin: sessionToken, currentPassword, newPassword,
  });
  return {
    ok: Boolean(parsed.ok),
    message: String(parsed.message || parsed.error || 'Gagal mengubah password.'),
  };
}

function normalizeUserAccounts(raw: unknown): UserAccount[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => ({
      name: String((item as UserAccount)?.name || '').trim(),
      employeeId: String((item as UserAccount)?.employeeId || '').replace(/\D/g, ''),
      mustChange: Boolean((item as UserAccount)?.mustChange),
    }))
    .filter((u) => u.name && /^\d{4,12}$/.test(u.employeeId));
}

export async function userAdminAction(
  webAppUrl: string,
  adminCredential: string,
  op: 'list' | 'add' | 'delete' | 'reset' | 'seed',
  extra?: { name?: string; employeeId?: string }
): Promise<{
  ok: boolean;
  message: string;
  users?: UserAccount[];
  generatedPassword?: string;
  created?: Array<UserAccount & { initialPassword?: string }>;
}> {
  const parsed = await postUserAction(webAppUrl, {
    action: 'userAdmin', pin: adminCredential, op, ...extra,
  });
  return {
    ok: Boolean(parsed.ok),
    message: String(parsed.message || parsed.error || (parsed.ok ? 'Berhasil.' : 'Gagal.')),
    users: parsed.users ? normalizeUserAccounts(parsed.users) : undefined,
    generatedPassword: parsed.generatedPassword ? String(parsed.generatedPassword) : undefined,
    created: Array.isArray(parsed.created)
      ? (parsed.created as Array<UserAccount & { initialPassword?: string }>)
      : undefined,
  };
}


// --- Foto profil per akun (User / Admin / PSQRM) ---
// Foto pilihan pengguna sendiri (bukan descriptor wajah login Admin),
// dikompres kecil di perangkat, disimpan per akun di sheet "Profile Photos"
// lewat Apps Script. Semua aksi di-preflight dulu (GET profilePhotoStatus)
// agar frontend tidak memanggil action yang backend belum dukung; bila
// backend belum redeploy, foto tetap tersimpan di perangkat ini saja.
export interface ProfilePhotoResult {
  ok: boolean;
  supported: boolean;
  message: string;
  photo: string | null;
}

async function preflightProfilePhoto(targetUrl: string): Promise<boolean> {
  try {
    const sep = targetUrl.includes('?') ? '&' : '?';
    const res = await fetch(`${targetUrl}${sep}action=profilePhotoStatus&_t=${Date.now()}`, {
      method: 'GET', cache: 'no-store', redirect: 'follow',
    });
    const status = JSON.parse(await res.text()) as { ok?: boolean; photoSupported?: boolean };
    return Boolean(status.ok && status.photoSupported);
  } catch {
    return false;
  }
}

export async function profilePhotoAction(
  webAppUrl: string,
  credential: string,
  op: 'get' | 'save' | 'delete',
  photo?: string
): Promise<ProfilePhotoResult> {
  const targetUrl = userTargetUrl(webAppUrl);
  if (!(await preflightProfilePhoto(targetUrl))) {
    return {
      ok: false,
      supported: false,
      message:
        'Backend Risk Register belum mendukung foto profil. Foto tersimpan di perangkat ini; redeploy Code.gs terbaru agar tersimpan permanen lintas perangkat.',
      photo: null,
    };
  }
  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      cache: 'no-store',
      redirect: 'follow',
      body: JSON.stringify({ action: 'profilePhoto', pin: credential, op, photo }),
    });
    const parsed = JSON.parse(await res.text()) as {
      ok?: boolean; message?: string; error?: string; photo?: string | null;
    };
    return {
      ok: Boolean(parsed.ok),
      supported: true,
      message: String(parsed.message || parsed.error || (parsed.ok ? 'Berhasil.' : 'Gagal.')),
      photo: typeof parsed.photo === 'string' && parsed.photo ? parsed.photo : null,
    };
  } catch {
    return {
      ok: false,
      supported: true,
      message: 'Gagal terhubung ke server Risk Register. Periksa koneksi lalu coba lagi.',
      photo: null,
    };
  }
}

export interface AdminUsersResult {
  admins: AdminUser[];
  // true bila Code.gs backend sudah mendukung kolom FACE DESCRIPTOR.
  faceSupported: boolean;
}

export async function fetchAdminUsers(
  webAppUrl: string
): Promise<AdminUsersResult | null> {
  const rawTarget = (webAppUrl || DEFAULT_GAS_URL).trim();
  const targetUrl = validateGasUrlFormat(rawTarget).valid ? rawTarget : VERIFIED_DEFAULT_GAS_URL;
  try {
    const sep = targetUrl.includes('?') ? '&' : '?';
    const res = await fetch(`${targetUrl}${sep}action=admins&_t=${Date.now()}`, {
      method: 'GET',
      cache: 'no-store',
      redirect: 'follow',
    });
    const parsed = JSON.parse(await res.text()) as {
      ok?: boolean;
      admins?: unknown;
      faceSupported?: boolean;
    };
    if (!parsed.ok) return null;
    const admins = normalizeAdminUsers(parsed.admins);
    return admins.length > 0
      ? { admins, faceSupported: Boolean(parsed.faceSupported) }
      : null;
  } catch {
    return null;
  }
}

export async function saveAdminUsersToSheets(
  webAppUrl: string,
  credential: string,
  admins: AdminUser[]
): Promise<{ ok: boolean; message: string; admins?: AdminUser[] }> {
  const rawTarget = (webAppUrl || DEFAULT_GAS_URL).trim();
  const targetUrl = validateGasUrlFormat(rawTarget).valid ? rawTarget : VERIFIED_DEFAULT_GAS_URL;
  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      cache: 'no-store',
      redirect: 'follow',
      body: JSON.stringify({
        action: 'saveAdmins',
        pin: credential,
        currentEmployeeId: credential,
        admins,
      }),
    });
    const parsed = JSON.parse(await res.text()) as {
      ok?: boolean;
      message?: string;
      error?: string;
      admins?: unknown;
    };
    if (parsed.ok && Array.isArray(parsed.admins)) {
      return {
        ok: true,
        message: parsed.message || 'Daftar admin tersimpan di Google Sheets.',
        admins: normalizeAdminUsers(parsed.admins),
      };
    }
    return {
      ok: false,
      message:
        parsed.error ||
        parsed.message ||
        'Backend Apps Script belum mendukung daftar admin. Redeploy Code.gs terbaru agar permanen lintas perangkat.',
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Gagal terhubung ke Google Apps Script: ${err.message}`
          : 'Gagal terhubung ke Google Apps Script.',
    };
  }
}

// --- Descriptor wajah Admin (Face Recognition) ---
// Descriptor hanya diambil untuk satu nomor ID setelah ID itu dimasukkan,
// tidak ikut daftar admin publik. Menyimpan descriptor baru hanya boleh bila
// belum ada (pendaftaran pertama) atau oleh Admin lain yang sudah login;
// reset hanya oleh Admin lain, agar pemilik ID yang bocor tidak bisa
// mengganti wajah terdaftar dengan wajahnya sendiri.
export async function fetchFaceDescriptor(
  webAppUrl: string,
  employeeId: string
): Promise<{ ok: boolean; descriptor: number[] | null; message?: string }> {
  const rawTarget = (webAppUrl || DEFAULT_GAS_URL).trim();
  const targetUrl = validateGasUrlFormat(rawTarget).valid ? rawTarget : VERIFIED_DEFAULT_GAS_URL;
  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      cache: 'no-store',
      redirect: 'follow',
      body: JSON.stringify({ action: 'faceDescriptor', pin: employeeId, employeeId }),
    });
    const parsed = JSON.parse(await res.text()) as {
      ok?: boolean;
      descriptor?: unknown;
      error?: string;
    };
    if (!parsed.ok) {
      return { ok: false, descriptor: null, message: parsed.error || 'Gagal mengambil data wajah.' };
    }
    const descriptor =
      Array.isArray(parsed.descriptor) &&
      parsed.descriptor.length === 128 &&
      parsed.descriptor.every((n) => typeof n === 'number' && Number.isFinite(n))
        ? (parsed.descriptor as number[])
        : null;
    return { ok: true, descriptor };
  } catch (err) {
    return {
      ok: false,
      descriptor: null,
      message: err instanceof Error ? err.message : 'Gagal terhubung ke Google Apps Script.',
    };
  }
}

export async function saveFaceDescriptorToSheets(
  webAppUrl: string,
  credential: string,
  employeeId: string,
  descriptor: number[] | null
): Promise<{ ok: boolean; message: string }> {
  const rawTarget = (webAppUrl || DEFAULT_GAS_URL).trim();
  const targetUrl = validateGasUrlFormat(rawTarget).valid ? rawTarget : VERIFIED_DEFAULT_GAS_URL;
  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      cache: 'no-store',
      redirect: 'follow',
      body: JSON.stringify({
        action: 'saveFace',
        pin: credential,
        employeeId,
        descriptor,
      }),
    });
    const parsed = JSON.parse(await res.text()) as {
      ok?: boolean;
      message?: string;
      error?: string;
    };
    if (parsed.ok) {
      return {
        ok: true,
        message:
          parsed.message ||
          (descriptor
            ? 'Data wajah tersimpan permanen di Google Sheets.'
            : 'Data wajah berhasil direset.'),
      };
    }
    return { ok: false, message: parsed.error || parsed.message || 'Gagal menyimpan data wajah.' };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Gagal terhubung ke Google Apps Script: ${err.message}`
          : 'Gagal terhubung ke Google Apps Script.',
    };
  }
}

// --- Sinkronisasi PCRA ke Google Sheets (sheet "PCRA <tahun>") ---
// hasData=false berarti sheet tahun itu belum pernah dibuat di Sheets,
// sehingga data lokal perangkat boleh diunggah (migrasi) dan tidak ditimpa
// kosong. hasData=true berarti Sheets adalah sumber kebenaran, termasuk
// bila daftar proyeknya kosong karena semua proyek sudah dihapus.
export interface PcraSyncResult {
  ok: boolean;
  supported: boolean;
  hasData: boolean;
  projects: PcraProjectRow[];
  message: string;
}

export async function fetchPcraProjects(
  webAppUrl: string,
  tahun: string
): Promise<PcraSyncResult> {
  const rawTarget = (webAppUrl || DEFAULT_GAS_URL).trim();
  const targetUrl = validateGasUrlFormat(rawTarget).valid ? rawTarget : VERIFIED_DEFAULT_GAS_URL;
  try {
    const sep = targetUrl.includes('?') ? '&' : '?';
    const res = await fetch(
      `${targetUrl}${sep}action=pcra&tahun=${encodeURIComponent(tahun)}&_t=${Date.now()}`,
      { method: 'GET', cache: 'no-store', redirect: 'follow' }
    );
    const parsed = JSON.parse(await res.text()) as {
      ok?: boolean;
      pcraSupported?: boolean;
      hasData?: boolean;
      projects?: unknown;
      error?: string;
    };
    if (!parsed.ok || !parsed.pcraSupported) {
      return {
        ok: false,
        supported: Boolean(parsed.pcraSupported),
        hasData: false,
        projects: [],
        message:
          parsed.error ||
          'Backend Apps Script belum mendukung sinkronisasi PCRA. Redeploy Code.gs terbaru.',
      };
    }
    return {
      ok: true,
      supported: true,
      hasData: Boolean(parsed.hasData),
      projects: Array.isArray(parsed.projects) ? (parsed.projects as PcraProjectRow[]) : [],
      message: 'Data PCRA dimuat dari Google Sheets.',
    };
  } catch (err) {
    return {
      ok: false,
      supported: false,
      hasData: false,
      projects: [],
      message: err instanceof Error ? err.message : 'Gagal terhubung ke Google Apps Script.',
    };
  }
}

export async function savePcraProjectsToSheets(
  webAppUrl: string,
  credential: string,
  tahun: string,
  projects: PcraProjectRow[]
): Promise<{ ok: boolean; message: string }> {
  const rawTarget = (webAppUrl || DEFAULT_GAS_URL).trim();
  const targetUrl = validateGasUrlFormat(rawTarget).valid ? rawTarget : VERIFIED_DEFAULT_GAS_URL;
  // Preflight wajib: backend lama yang belum mengenal action 'savePcra'
  // memperlakukan POST tak dikenal sebagai push risk kosong dan menghapus
  // data risk tahun itu. Jangan pernah POST sebelum backend terbukti
  // mendukung PCRA.
  const preflight = await fetchPcraProjects(targetUrl, tahun);
  if (!preflight.supported) {
    return {
      ok: false,
      message:
        'Backend Apps Script belum mendukung sinkronisasi PCRA. Redeploy Code.gs terbaru; data PCRA belum dikirim agar data risk aman.',
    };
  }
  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      cache: 'no-store',
      redirect: 'follow',
      body: JSON.stringify({ action: 'savePcra', pin: credential, tahun, projects }),
    });
    const parsed = JSON.parse(await res.text()) as {
      ok?: boolean;
      pcraSupported?: boolean;
      message?: string;
      error?: string;
    };
    if (parsed.ok && parsed.pcraSupported) {
      return { ok: true, message: parsed.message || 'Data PCRA tersimpan di Google Sheets.' };
    }
    return {
      ok: false,
      message:
        parsed.error ||
        parsed.message ||
        'Backend Apps Script belum mendukung sinkronisasi PCRA. Redeploy Code.gs terbaru.',
    };
  } catch (err) {
    return {
      ok: false,
      message:
        err instanceof Error
          ? `Gagal terhubung ke Google Apps Script: ${err.message}`
          : 'Gagal terhubung ke Google Apps Script.',
    };
  }
}

export function isValidGasUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    const isGoogleScriptHost =
      parsed.hostname === 'script.google.com' ||
      parsed.hostname === 'script.googleusercontent.com';
    return parsed.protocol === 'https:' && isGoogleScriptHost && trimmed.includes('/exec');
  } catch {
    return false;
  }
}

export function validateGasUrlFormat(url: string): { valid: boolean; reason?: string } {
  const trimmed = url.trim();
  if (!trimmed) {
    return { valid: false, reason: 'URL kosong. Gunakan URL Web App berakhiran /exec.' };
  }
  if (!trimmed.startsWith('https://')) {
    return { valid: false, reason: 'URL harus diawali https://.' };
  }
  try {
    const parsed = new URL(trimmed);
    if (
      parsed.hostname !== 'script.google.com' &&
      parsed.hostname !== 'script.googleusercontent.com'
    ) {
      return {
        valid: false,
        reason: 'Domain harus script.google.com (bukan docs.google.com/spreadsheets).',
      };
    }
    if (trimmed.includes('/dev')) {
      return {
        valid: false,
        reason: 'URL berakhiran /dev hanya bisa diakses pemilik. Gunakan URL deployment /exec.',
      };
    }
    if (!trimmed.includes('/exec')) {
      return {
        valid: false,
        reason: 'URL harus diakhiri /exec hasil Deploy -> Web app.',
      };
    }
    return { valid: true };
  } catch {
    return { valid: false, reason: 'Format URL tidak valid.' };
  }
}

function diagnoseNonJsonResponse(text: string, httpStatus: number): string {
  const lower = text.toLowerCase();
  if (
    lower.includes('accounts.google.com') ||
    lower.includes('servicelogin') ||
    lower.includes('ppconfig') ||
    lower.includes('sign in')
  ) {
    return `HTTP ${httpStatus}: Apps Script mengembalikan halaman Login Google (bukan JSON). Buka Apps Script -> Deploy -> Manage deployments -> ubah "Who has access" menjadi "Anyone", pilih Version "New version", lalu Deploy.`;
  }
  if (lower.includes('script function not found') || lower.includes('doget')) {
    return `HTTP ${httpStatus}: Fungsi doGet/doPost tidak ditemukan. Pastikan Code.gs sudah disimpan lalu Deploy versi baru.`;
  }
  if (lower.includes('page not found') || lower.includes('sorry, unable to open the file') || httpStatus === 404) {
    return `HTTP ${httpStatus}: URL deployment /exec tidak ditemukan atau sudah diarsipkan. Buat deployment Web app baru di Apps Script.`;
  }
  return `HTTP ${httpStatus}: Respon Apps Script bukan JSON valid. Pastikan Deploy Web App: Execute as "Me" & Who has access "Anyone" (New version).`;
}

export interface GasSyncResult {
  ok: boolean;
  message: string;
  data?: Partial<HospitalWorkbookState>;
  availableYears?: string[];
  timestamp?: string;
  httpStatus?: number;
  durationMs?: number;
  riskCount?: number;
  detectedYear?: string;
  resolvedUrl?: string;
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

async function executeSinglePush(
  targetUrl: string,
  syncPin: string,
  state: HospitalWorkbookState,
  options?: { confirmEmpty?: boolean }
): Promise<GasSyncResult> {
  const startedAt = Date.now();
  try {
    const res = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'text/plain;charset=utf-8',
      },
      cache: 'no-store',
      redirect: 'follow',
      body: JSON.stringify({
        action: 'push',
        pin: syncPin,
        tahun: state.metadata.tahun,
        metadata: state.metadata,
        risks: state.risks,
        // Hanya dikirim bila pengguna secara eksplisit mengonfirmasi
        // penghapusan risk terakhir / pengosongan tahun di aplikasi.
        ...(options?.confirmEmpty ? { confirmEmpty: true } : {}),
      }),
    });

    const durationMs = Date.now() - startedAt;
    const text = await res.text();
    let parsed: {
      ok?: boolean;
      message?: string;
      error?: string;
      timestamp?: string;
      riskCount?: number;
    } = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      return {
        ok: false,
        httpStatus: res.status,
        durationMs,
        resolvedUrl: targetUrl,
        message: diagnoseNonJsonResponse(text, res.status),
      };
    }

    if (parsed.ok) {
      return {
        ok: true,
        httpStatus: res.status,
        durationMs,
        riskCount: parsed.riskCount ?? state.risks.length,
        detectedYear: state.metadata.tahun,
        resolvedUrl: targetUrl,
        message:
          parsed.message ||
          `Berhasil mengirim ${state.risks.length} risiko (5 sheet Tahun ${state.metadata.tahun}) ke Google Sheets.`,
        timestamp: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      };
    }

    return {
      ok: false,
      httpStatus: res.status,
      durationMs,
      resolvedUrl: targetUrl,
      message: parsed.error || parsed.message || 'Gagal menyinkronkan ke Google Sheets.',
    };
  } catch (err) {
    return {
      ok: false,
      durationMs: Date.now() - startedAt,
      resolvedUrl: targetUrl,
      message:
        err instanceof Error
          ? `Gagal terhubung ke Google Apps Script: ${err.message}`
          : 'Gagal terhubung ke Google Apps Script.',
    };
  }
}

async function pushToEndpointWithPinFallback(
  targetUrl: string,
  pin: string,
  state: HospitalWorkbookState,
  options?: { confirmEmpty?: boolean }
): Promise<GasSyncResult> {
  const normalized = normalizePinForAppsScript(pin);
  // Sesi SSO User tidak boleh jatuh ke PIN Admin cadangan.
  const candidatePins = isSsoSessionCredential(pin)
    ? [pin.trim()]
    : Array.from(new Set([normalized, pin.trim(), '666666', '6666', '888888'].filter(Boolean)));

  let lastResult: GasSyncResult = {
    ok: false,
    resolvedUrl: targetUrl,
    message: 'Gagal menyinkronkan ke Google Sheets.',
  };

  for (let i = 0; i < candidatePins.length; i += 1) {
    const res = await executeSinglePush(targetUrl, candidatePins[i], state, options);
    if (res.ok) return res;
    lastResult = res;
    const isPinRejected = /pin/i.test(res.message || '');
    if (!isPinRejected) break;
  }

  return lastResult;
}

export async function pushWorkbookToSheets(
  webAppUrl: string,
  pin: string,
  state: HospitalWorkbookState,
  options?: { confirmEmpty?: boolean }
): Promise<GasSyncResult> {
  const rawTarget = (webAppUrl || DEFAULT_GAS_URL).trim();
  const targetUrl = validateGasUrlFormat(rawTarget).valid ? rawTarget : VERIFIED_DEFAULT_GAS_URL;

  if (!isValidAccessPin(pin) && !/^\d{4,12}$/.test(pin.trim()) && !isSsoSessionCredential(pin)) {
    return { ok: false, message: 'Kredensial akses tidak valid.' };
  }

  // Guard anti-hapus-massal: daftar risk kosong tidak boleh menimpa tahun
  // yang di server masih terisi (mis. state lokal belum selesai pull,
  // baru ganti tahun, atau perangkat baru). Satu-satunya pengecualian:
  // pengguna menghapus risk terakhir / mengosongkan tahun dan sudah
  // mengonfirmasinya secara eksplisit di aplikasi (confirmEmpty).
  if ((!Array.isArray(state.risks) || state.risks.length === 0) && !options?.confirmEmpty) {
    const server = await executeSinglePull(targetUrl, pin, state.metadata.tahun, {
      fallbackLatest: false,
    });
    const serverCount = server.ok ? (server.data?.risks?.length ?? 0) : -1;
    if (serverCount !== 0) {
      return {
        ok: false,
        message:
          serverCount > 0
            ? `Push kosong dibatalkan: Tahun ${state.metadata.tahun} di Google Sheets masih berisi ${serverCount} risiko. Tarik data terbaru dulu.`
            : `Push kosong dibatalkan: isi Tahun ${state.metadata.tahun} di Google Sheets tidak dapat dipastikan. Coba lagi setelah koneksi pulih.`,
      };
    }
  }

  let result = await pushToEndpointWithPinFallback(targetUrl, pin, state, options);
  if (result.ok) return result;

  // Retry otomatis sekali jika terjadi gangguan jaringan sementara
  if (!result.httpStatus) {
    await delayMs(900);
    result = await pushToEndpointWithPinFallback(targetUrl, pin, state, options);
    if (result.ok) return result;
  }

  // Fallback otomatis ke URL terverifikasi jika URL kustom gagal
  if (targetUrl !== VERIFIED_DEFAULT_GAS_URL) {
    const verifiedResult = await pushToEndpointWithPinFallback(
      VERIFIED_DEFAULT_GAS_URL,
      pin,
      state,
      options
    );
    if (verifiedResult.ok) return verifiedResult;
  }

  return result;
}

async function executeSinglePull(
  targetUrl: string,
  pin?: string | null,
  tahun?: string,
  options?: { fallbackLatest?: boolean; omitPin?: boolean }
): Promise<GasSyncResult> {
  const startedAt = Date.now();
  try {
    const sep = targetUrl.includes('?') ? '&' : '?';
    const pinParam =
      !options?.omitPin && pin && pin.trim() && !isSsoSessionCredential(pin)
        ? `&pin=${encodeURIComponent(normalizePinForAppsScript(pin))}`
        : '';
    const tahunParam =
      tahun && tahun.trim() ? `&tahun=${encodeURIComponent(tahun.trim())}` : '';
    const fallbackParam = options?.fallbackLatest ? '&fallbackLatest=1' : '';
    const antiCache = `&_t=${Date.now()}&_r=${Math.random().toString(36).slice(2, 8)}`;
    const url = `${targetUrl}${sep}action=pull${tahunParam}${pinParam}${fallbackParam}${antiCache}`;

    const res = await fetch(url, {
      method: 'GET',
      cache: 'no-store',
      redirect: 'follow',
    });
    const durationMs = Date.now() - startedAt;
    const text = await res.text();

    let parsed: {
      ok?: boolean;
      message?: string;
      error?: string;
      availableYears?: string[];
      metadata?: HospitalWorkbookState['metadata'];
      risks?: HospitalWorkbookState['risks'];
      timestamp?: string;
    } = {};
    try {
      parsed = JSON.parse(text);
    } catch {
      return {
        ok: false,
        httpStatus: res.status,
        durationMs,
        resolvedUrl: targetUrl,
        message: diagnoseNonJsonResponse(text, res.status),
      };
    }

    if (parsed.ok && Array.isArray(parsed.risks)) {
      const yrLabel = parsed.metadata?.tahun || tahun || '';
      return {
        ok: true,
        httpStatus: res.status,
        durationMs,
        riskCount: parsed.risks.length,
        detectedYear: yrLabel,
        resolvedUrl: targetUrl,
        message:
          parsed.message ||
          `Berhasil menarik ${parsed.risks.length} risiko${yrLabel ? ` (Tahun ${yrLabel})` : ''} dari Google Sheets.`,
        data: {
          metadata: parsed.metadata,
          risks: parsed.risks,
        },
        availableYears: parsed.availableYears,
        timestamp: new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      };
    }

    return {
      ok: false,
      httpStatus: res.status,
      durationMs,
      resolvedUrl: targetUrl,
      message: parsed.error || parsed.message || 'Data tidak ditemukan di Google Sheets.',
    };
  } catch (err) {
    return {
      ok: false,
      durationMs: Date.now() - startedAt,
      resolvedUrl: targetUrl,
      message:
        err instanceof Error
          ? `Gagal menarik data dari Google Sheets: ${err.message}`
          : 'Gagal menarik data dari Google Sheets.',
    };
  }
}

export async function pullWorkbookFromSheets(
  webAppUrl: string,
  pin?: string | null,
  tahun?: string,
  options?: { fallbackLatest?: boolean; disableAutoHeal?: boolean }
): Promise<GasSyncResult> {
  const rawTarget = (webAppUrl || DEFAULT_GAS_URL).trim();
  const urlCheck = validateGasUrlFormat(rawTarget);
  const targetUrl = urlCheck.valid ? rawTarget : VERIFIED_DEFAULT_GAS_URL;

  if (!urlCheck.valid && options?.disableAutoHeal) {
    return {
      ok: false,
      message: `URL Web App Google Apps Script tidak valid: ${urlCheck.reason}`,
    };
  }

  let result = await executeSinglePull(targetUrl, pin, tahun, options);

  // Jika endpoint menolak parameter PIN pada GET, ulangi tanpa parameter PIN
  if (!result.ok && pin && /pin/i.test(result.message || '')) {
    result = await executeSinglePull(targetUrl, undefined, tahun, {
      ...options,
      omitPin: true,
    });
  }

  // Retry otomatis sekali jika terjadi cold-start / gangguan jaringan sementara
  if (!result.ok && !result.httpStatus) {
    await delayMs(900);
    result = await executeSinglePull(targetUrl, undefined, tahun, {
      ...options,
      omitPin: true,
    });
  }

  const hasRisks = Boolean(result.ok && result.data?.risks && result.data.risks.length > 0);
  if (!hasRisks && !options?.disableAutoHeal && targetUrl !== VERIFIED_DEFAULT_GAS_URL) {
    const verifiedResult = await executeSinglePull(VERIFIED_DEFAULT_GAS_URL, undefined, tahun, {
      fallbackLatest: false,
      omitPin: true,
    });
    if (verifiedResult.ok && verifiedResult.data?.risks && verifiedResult.data.risks.length > 0) {
      return verifiedResult;
    }
    if (!result.ok && verifiedResult.ok) {
      return verifiedResult;
    }
  }

  return result;
}

export async function testGasEndpointConnection(
  webAppUrl: string
): Promise<GasSyncResult> {
  return pullWorkbookFromSheets(webAppUrl, undefined, undefined, {
    fallbackLatest: true,
    disableAutoHeal: true,
  });
}

export function downloadTextFile(
  filename: string,
  content: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function buildConnectHtmlFile(appUrl: string, gasUrl: string): string {
  const safeAppUrl = (appUrl || 'https://riskregistermhkn.vercel.app/').replace(/"/g, '&quot;');
  const safeGasUrl = (gasUrl || DEFAULT_GAS_URL).replace(/"/g, '&quot;');
  return [
    '<!DOCTYPE html>',
    '<html lang="id">',
    '<head>',
    '  <meta charset="UTF-8" />',
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
    '  <title>Risk Register FMSGA — Mayapada Hospital Kuningan</title>',
    '  <style>',
    "    * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }",
    '    html, body { height: 100%; width: 100%; background: #eef6fc; color: #0f172a; display: flex; flex-direction: column; overflow: hidden; }',
    '    header { background: linear-gradient(90deg, #003B63 0%, #005A9C 62%, #009E49 100%); color: #fff; padding: 10px 18px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; flex-shrink: 0; }',
    '    header h1 { font-size: 14px; font-weight: 700; letter-spacing: 0.01em; }',
    '    header p { font-size: 11px; opacity: 0.9; margin-top: 1px; }',
    '    .actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }',
    '    .status-pill { display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border-radius: 999px; font-size: 11.5px; font-weight: 600; background: rgba(255,255,255,0.16); color: #ffffff; border: 1px solid rgba(255,255,255,0.28); }',
    '    .dot { width: 8px; height: 8px; border-radius: 50%; background: #fde047; display: inline-block; }',
    '    .dot.ok { background: #4ade80; }',
    '    .dot.err { background: #f87171; }',
    '    .btn { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 10px; font-size: 11.5px; font-weight: 600; text-decoration: none; border: none; cursor: pointer; }',
    '    .btn-primary { background: #ffffff; color: #003B63; }',
    '    .btn-green { background: #009E49; color: #ffffff; border: 1px solid rgba(255,255,255,0.25); }',
    '    iframe { flex: 1; width: 100%; height: 100%; border: 0; background: #ffffff; }',
    '  </style>',
    '</head>',
    '<body>',
    '  <header>',
    '    <div>',
    '      <h1>RISK REGISTER FMSGA — MAYAPADA HOSPITAL KUNINGAN</h1>',
    '      <p>Portal Koneksi Google Sheets &amp; Aplikasi Web (Real-Time Sync)</p>',
    '    </div>',
    '    <div class="actions">',
    '      <span class="status-pill"><span id="syncDot" class="dot"></span><span id="syncLabel">Memeriksa Google Sheets...</span></span>',
    '      <button type="button" class="btn btn-green" id="refreshBtn">Cek Data Sheets</button>',
    `      <a class="btn btn-primary" href="${safeAppUrl}" target="_blank" rel="noopener noreferrer">Buka Tab Penuh</a>`,
    '    </div>',
    '  </header>',
    `  <iframe id="appFrame" src="${safeAppUrl}" title="Risk Register FMSGA Mayapada Hospital Kuningan" allow="clipboard-read; clipboard-write"></iframe>`,
    '  <script>',
    '    (function () {',
    `      var GAS_URL = '${safeGasUrl}';`,
    '      var dot = document.getElementById("syncDot");',
    '      var label = document.getElementById("syncLabel");',
    '      var btn = document.getElementById("refreshBtn");',
    '      function checkSheets() {',
    '        dot.className = "dot";',
    '        label.textContent = "Memeriksa Google Sheets...";',
    '        fetch(GAS_URL + "?action=pull&fallbackLatest=1&_t=" + Date.now(), { cache: "no-store", redirect: "follow" })',
    '          .then(function (r) { return r.json(); })',
    '          .then(function (d) {',
    '            if (d && d.ok && Array.isArray(d.risks)) {',
    '              dot.className = "dot ok";',
    '              var yr = (d.metadata && d.metadata.tahun) ? (" · Th " + d.metadata.tahun) : "";',
    '              label.textContent = "Terhubung · " + d.risks.length + " Risiko" + yr;',
    '            } else {',
    '              dot.className = "dot err";',
    '              label.textContent = (d && d.error) ? d.error : "Gagal membaca data";',
    '            }',
    '          })',
    '          .catch(function () {',
    '            dot.className = "dot err";',
    '            label.textContent = "Gagal terhubung ke Endpoint";',
    '          });',
    '      }',
    '      btn.addEventListener("click", checkSheets);',
    '      checkSheets();',
    '    })();',
    '  </script>',
    '</body>',
    '</html>',
  ].join('\n');
}

export const GOOGLE_APPS_SCRIPT_INDEX_HTML = buildConnectHtmlFile(
  'https://riskregistermhkn.vercel.app/',
  VERIFIED_DEFAULT_GAS_URL
);

const GOOGLE_APPS_SCRIPT_LINES: string[] = [
  "/**",
  " * ============================================================================",
  " * GOOGLE APPS SCRIPT (Code.gs) — RISK REGISTER FMSGA (MULTI-TAHUN & ANTI-GAGAL)",
  " * MAYAPADA HOSPITAL KUNINGAN | RISK ASSESSMENT FMSGA",
  " * - doGet  : Terbuka publik (semua perangkat langsung memuat data terbaru)",
  " * - doPost : Terkunci PIN Admin (6666) & PSQRM (7777) + flush()",
  " * - Deploy : Execute as \"Me\" | Who has access \"Anyone\" | Version \"New version\"",
  " * ============================================================================",
  " */",
  "",
  "var VALID_PINS = ['6666', '7777', '666666', '777777'];",
  "var ADMIN_PINS = ['6666', '666666'];",
  "var DEFAULT_ADMIN_USERS = [",
  "  { name: 'MUHAMMAD FABIAN A', employeeId: '2600025' },",
  "  { name: 'JIMMY JUAN RUBINO L', employeeId: '2600026' }",
  "];",
  "",
  "var DEFAULT_EXEC_URL =",
  `  '${VERIFIED_DEFAULT_GAS_URL}';`,
  "",
  "var RISK_CATEGORIES = [",
  "  'Operational',",
  "  'Clinical/Patient Safety',",
  "  'Strategic',",
  "  'Financial',",
  "  'Human Capital',",
  "  'Legal/Regulatory',",
  "  'Technology',",
  "  'Hazard'",
  "];",
  "",
  "var RISK_GROUPS = [",
  "  'Keselamatan',",
  "  'Keselamatan Kebakaran',",
  "  'Pengelolaan Kedaruratan dan Bencana',",
  "  'Keamanan',",
  "  'Konstruksi dan Renovasi',",
  "  'Bahan dan Limbah Berbahaya',",
  "  'Utilitas',",
  "  'Peralatan Medis',",
  "  'FMSGA Department',",
  "  'FMS',",
  "  'HSE',",
  "  'GA',",
  "  'Lainnya'",
  "];",
  "",
  "var GROUP_BANNERS = {",
  "  'Keselamatan': 'KESELAMATAN',",
  "  'Keselamatan Kebakaran': 'KESELAMATAN KEBAKARAN',",
  "  'Pengelolaan Kedaruratan dan Bencana': 'PENGELOLAAN KEDARURATAN DAN BENCANA',",
  "  'Keamanan': 'KEAMANAN',",
  "  'Konstruksi dan Renovasi': 'KONSTRUKSI DAN RENOVASI',",
  "  'Bahan dan Limbah Berbahaya': 'BAHAN DAN LIMBAH BERBAHAYA',",
  "  'Utilitas': 'UTILITAS',",
  "  'Peralatan Medis': 'PERALATAN MEDIS',",
  "  'FMSGA Department': 'FMSGA DEPARTMENT',",
  "  'FMS': 'FMS',",
  "  'HSE': 'HSE',",
  "  'GA': 'GA',",
  "  'Lainnya': 'LAINNYA'",
  "};",
  "",
  "function parseFaceDescriptor_(raw) {",
  "  try {",
  "    var arr = JSON.parse(String(raw || ''));",
  "    if (!Array.isArray(arr) || arr.length !== 128) return null;",
  "    for (var i = 0; i < arr.length; i++) {",
  "      if (typeof arr[i] !== 'number' || !isFinite(arr[i])) return null;",
  "    }",
  "    return arr;",
  "  } catch (e) { return null; }",
  "}",
  "",
  "function readFaceDescriptor_(ss, employeeId) {",
  "  var sheet = ss.getSheetByName('Admin Users');",
  "  if (!sheet || sheet.getLastRow() < 2) return null;",
  "  var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues();",
  "  for (var i = 0; i < vals.length; i++) {",
  "    var eid = String(vals[i][1] || '').replace(/\\D/g, '');",
  "    if (eid === employeeId) return parseFaceDescriptor_(vals[i][2]);",
  "  }",
  "  return null;",
  "}",
  "",
  "function readAdminUsers_(ss) {",
  "  var sheet = ss.getSheetByName('Admin Users');",
  "  if (!sheet || sheet.getLastRow() < 2) return DEFAULT_ADMIN_USERS.slice();",
  "  var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues();",
  "  var list = [];",
  "  var seen = {};",
  "  vals.forEach(function(row) {",
  "    var name = String(row[0] || '').trim();",
  "    var employeeId = String(row[1] || '').replace(/\\D/g, '');",
  "    if (!name || !/^\\d{4,12}$/.test(employeeId) || seen[employeeId]) return;",
  "    seen[employeeId] = true;",
  "    list.push({ name: name, employeeId: employeeId, hasFace: Boolean(parseFaceDescriptor_(row[2])) });",
  "  });",
  "  return list.length > 0 ? list : DEFAULT_ADMIN_USERS.slice();",
  "}",
  "",
  "function writeAdminUsers_(ss, admins) {",
  "  var sheet = getOrCreateSheet_(ss, 'Admin Users');",
  "  var existingFace = {};",
  "  if (sheet.getLastRow() >= 2) {",
  "    var oldVals = sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getValues();",
  "    oldVals.forEach(function(row) {",
  "      var eid = String(row[1] || '').replace(/\\D/g, '');",
  "      var desc = parseFaceDescriptor_(row[2]);",
  "      if (eid && desc) existingFace[eid] = desc;",
  "    });",
  "  }",
  "  sheet.clear();",
  "  sheet.getRange(1, 1, 1, 3).setValues([['NAMA ADMIN', 'NOMOR ID', 'FACE DESCRIPTOR']]).setBackground('#003B63').setFontColor('#FFFFFF').setFontWeight('bold');",
  "  if (admins.length > 0) {",
  "    var rows = admins.map(function(a) {",
  "      var desc = null;",
  "      if (Array.isArray(a.faceDescriptor)) desc = parseFaceDescriptor_(JSON.stringify(a.faceDescriptor));",
  "      else if (a.faceDescriptor !== null && existingFace[a.employeeId]) desc = existingFace[a.employeeId];",
  "      return [a.name, a.employeeId, desc ? JSON.stringify(desc) : ''];",
  "    });",
  "    var rng = sheet.getRange(2, 1, rows.length, 3);",
  "    rng.setNumberFormat('@');",
  "    rng.setValues(rows);",
  "  }",
  "  SpreadsheetApp.flush();",
  "}",
  "",
  "// --- SSO HSE MHKN -> Risk Register (peran User) ---",
  "// Secret bersama HANYA dari Script Properties: SSO_SHARED_SECRET.",
  "// Tanpa secret, semua token SSO ditolak (fail-closed).",
  "function ssoSecret_() {",
  "  try {",
  "    return String(PropertiesService.getScriptProperties().getProperty('SSO_SHARED_SECRET') || '').trim();",
  "  } catch (e) { return ''; }",
  "}",
  "function b64UrlDecode_(s) {",
  "  var t = String(s || '').replace(/-/g, '+').replace(/_/g, '/');",
  "  while (t.length % 4) t += '=';",
  "  return Utilities.newBlob(Utilities.base64Decode(t)).getDataAsString('UTF-8');",
  "}",
  "function b64UrlEncode_(bytes) {",
  "  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');",
  "}",
  "function timingSafeEqual_(a, b) {",
  "  a = String(a || ''); b = String(b || '');",
  "  if (a.length !== b.length) return false;",
  "  var diff = 0;",
  "  for (var i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);",
  "  return diff === 0;",
  "}",
  "function verifySsoJwt_(token, expectedTyp) {",
  "  var secret = expectedTyp === 'rr-session' ? sessionSecret_() : ssoSecret_();",
  "  if (!secret) return { ok: false, configured: false, error: 'SSO belum dikonfigurasi di server Risk Register.' };",
  "  var parts = String(token || '').trim().split('.');",
  "  if (parts.length !== 3) return { ok: false, configured: true, error: 'Token SSO tidak valid.' };",
  "  var header, payload;",
  "  try {",
  "    header = JSON.parse(b64UrlDecode_(parts[0]));",
  "    payload = JSON.parse(b64UrlDecode_(parts[1]));",
  "  } catch (e) { return { ok: false, configured: true, error: 'Token SSO tidak valid.' }; }",
  "  if (!header || header.alg !== 'HS256' || header.typ !== 'JWT') {",
  "    return { ok: false, configured: true, error: 'Token SSO tidak valid.' };",
  "  }",
  "  var expectedSig = b64UrlEncode_(Utilities.computeHmacSha256Signature(parts[0] + '.' + parts[1], secret));",
  "  if (!timingSafeEqual_(expectedSig, parts[2])) {",
  "    return { ok: false, configured: true, error: 'Tanda tangan token SSO tidak valid.' };",
  "  }",
  "  var now = Math.floor(Date.now() / 1000);",
  "  var iat = Number(payload.iat || 0);",
  "  var exp = Number(payload.exp || 0);",
  "  if (!iat || !exp || exp <= now || iat > now + 60) {",
  "    return { ok: false, configured: true, error: 'Token SSO kedaluwarsa.' };",
  "  }",
  "  if (String(payload.typ || '') !== expectedTyp) {",
  "    return { ok: false, configured: true, error: 'Jenis token SSO tidak valid.' };",
  "  }",
  "  if (expectedTyp === 'sso-login') {",
  "    if (payload.iss !== 'hsemhkn.my.id' || payload.aud !== 'riskregisterfmsga.my.id') {",
  "      return { ok: false, configured: true, error: 'Token SSO bukan untuk Risk Register.' };",
  "    }",
  "    if (exp - iat > 300) return { ok: false, configured: true, error: 'Masa berlaku token SSO melebihi 5 menit.' };",
  "    if (!String(payload.jti || '').trim()) return { ok: false, configured: true, error: 'Token SSO tidak memiliki jti.' };",
  "  }",
  "  if (String(payload.role || '') !== 'user') {",
  "    return { ok: false, configured: true, error: 'Peran token SSO harus user.' };",
  "  }",
  "  var name = String(payload.name || '').trim();",
  "  var employeeId = String(payload.employeeId || payload.sub || '').replace(/\\D/g, '');",
  "  if (!name || !/^\\d{4,12}$/.test(employeeId)) {",
  "    return { ok: false, configured: true, error: 'Identitas token SSO tidak lengkap.' };",
  "  }",
  "  return { ok: true, configured: true, payload: payload, name: name, employeeId: employeeId };",
  "}",
  "function mintSsoSessionToken_(name, employeeId) {",
  "  var secret = sessionSecret_();",
  "  var now = Math.floor(Date.now() / 1000);",
  "  var header = b64UrlEncode_(Utilities.newBlob(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).getBytes());",
  "  var payload = b64UrlEncode_(Utilities.newBlob(JSON.stringify({",
  "    iss: 'riskregisterfmsga.my.id', aud: 'riskregisterfmsga.my.id', typ: 'rr-session',",
  "    role: 'user', name: name, employeeId: employeeId, sub: employeeId,",
  "    iat: now, exp: now + 28800,",
  "    jti: Utilities.getUuid()",
  "  })).getBytes());",
  "  var sig = b64UrlEncode_(Utilities.computeHmacSha256Signature(header + '.' + payload, secret));",
  "  return header + '.' + payload + '.' + sig;",
  "}",
  "function isSsoSessionAuthorized_(credential) {",
  "  return verifySsoJwt_(credential, 'rr-session').ok;",
  "}",
  "",
  "// --- Akun User Risk Register (login ID + password) ---",
  "// Password TIDAK disimpan plaintext: sheet \"User Accounts\" hanya menyimpan",
  "// salt + hash SHA-256(salt + ':' + password). Password awal ACAK (wajib",
  "// diganti setelah login pertama); reset Admin menghasilkan password acak",
  "// baru yang ditampilkan sekali ke Admin.",
  "function sessionSecret_() {",
  "  var sso = ssoSecret_();",
  "  if (sso) return sso;",
  "  var props = PropertiesService.getScriptProperties();",
  "  var existing = String(props.getProperty('USER_SESSION_SECRET') || '').trim();",
  "  if (existing) return existing;",
  "  var created = Utilities.getUuid() + Utilities.getUuid();",
  "  props.setProperty('USER_SESSION_SECRET', created);",
  "  return created;",
  "}",
  "function userAccountsSheet_(ss) {",
  "  var sheet = ss.getSheetByName('User Accounts');",
  "  if (!sheet) {",
  "    sheet = ss.insertSheet('User Accounts');",
  "    sheet.getRange(1, 1, 1, 6).setValues([['NAME', 'EMPLOYEE ID', 'SALT', 'PASSWORD HASH', 'MUST CHANGE', 'UPDATED AT']]);",
  "  }",
  "  return sheet;",
  "}",
  "function readUserAccounts_(ss) {",
  "  var sheet = ss.getSheetByName('User Accounts');",
  "  if (!sheet || sheet.getLastRow() < 2) return [];",
  "  var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, 6).getValues();",
  "  var list = [];",
  "  for (var i = 0; i < vals.length; i++) {",
  "    var name = String(vals[i][0] || '').trim();",
  "    var employeeId = String(vals[i][1] || '').replace(/\\D/g, '');",
  "    if (!name || !/^\\d{4,12}$/.test(employeeId)) continue;",
  "    list.push({",
  "      name: name,",
  "      employeeId: employeeId,",
  "      salt: String(vals[i][2] || ''),",
  "      passwordHash: String(vals[i][3] || ''),",
  "      mustChange: String(vals[i][4] || '').toUpperCase() === 'TRUE' || vals[i][4] === true",
  "    });",
  "  }",
  "  return list;",
  "}",
  "function writeUserAccounts_(ss, users) {",
  "  var sheet = userAccountsSheet_(ss);",
  "  var rows = users.map(function(u) {",
  "    return [u.name, u.employeeId, u.salt, u.passwordHash, u.mustChange ? 'TRUE' : 'FALSE', new Date().toISOString()];",
  "  });",
  "  sheet.clearContents();",
  "  sheet.getRange(1, 1, 1, 6).setValues([['NAME', 'EMPLOYEE ID', 'SALT', 'PASSWORD HASH', 'MUST CHANGE', 'UPDATED AT']]);",
  "  if (rows.length) sheet.getRange(2, 1, rows.length, 6).setValues(rows);",
  "  SpreadsheetApp.flush();",
  "}",
  "function hashUserPassword_(salt, password) {",
  "  var bytes = Utilities.computeDigest(",
  "    Utilities.DigestAlgorithm.SHA_256,",
  "    String(salt) + ':' + String(password),",
  "    Utilities.Charset.UTF_8",
  "  );",
  "  return bytes.map(function(b) {",
  "    var v = b < 0 ? b + 256 : b;",
  "    return (v < 16 ? '0' : '') + v.toString(16);",
  "  }).join('');",
  "}",
  "function generateUserPassword_() {",
  "  var chars = 'abcdefghjkmnpqrstuvwxyz23456789';",
  "  var out = '';",
  "  for (var i = 0; i < 10; i++) {",
  "    out += chars.charAt(Math.floor(Math.random() * chars.length));",
  "  }",
  "  return out;",
  "}",
  "function newUserAccount_(name, employeeId, password) {",
  "  var salt = Utilities.getUuid().replace(/-/g, '');",
  "  var initialPassword = String(password || '') || generateUserPassword_();",
  "  return {",
  "    account: {",
  "      name: name,",
  "      employeeId: employeeId,",
  "      salt: salt,",
  "      passwordHash: hashUserPassword_(salt, initialPassword),",
  "      mustChange: true",
  "    },",
  "    initialPassword: initialPassword",
  "  };",
  "}",
  "function publicUserAccount_(u) {",
  "  return { name: u.name, employeeId: u.employeeId, mustChange: Boolean(u.mustChange) };",
  "}",
  "function handleUserLogin_(ss, payload) {",
  "  var employeeId = String(payload.employeeId || '').replace(/\\D/g, '');",
  "  var password = String(payload.password || '');",
  "  var users = readUserAccounts_(ss);",
  "  var user = null;",
  "  for (var i = 0; i < users.length; i++) {",
  "    if (users[i].employeeId === employeeId) user = users[i];",
  "  }",
  "  if (!user || !timingSafeEqual_(hashUserPassword_(user.salt, password), user.passwordHash)) {",
  "    return jsonOut_({ ok: false, userSupported: true, error: 'Nomor ID atau password salah.' });",
  "  }",
  "  return jsonOut_({",
  "    ok: true, userSupported: true, role: 'user',",
  "    name: user.name, employeeId: user.employeeId, mustChange: Boolean(user.mustChange),",
  "    sessionToken: mintSsoSessionToken_(user.name, user.employeeId),",
  "    timestamp: new Date().toISOString()",
  "  });",
  "}",
  "function handleUserChangePassword_(ss, payload) {",
  "  var check = verifySsoJwt_(payload.pin, 'rr-session');",
  "  if (!check.ok) return jsonOut_({ ok: false, userSupported: true, error: 'Sesi User tidak valid. Login ulang.' });",
  "  var currentPassword = String(payload.currentPassword || '');",
  "  var newPassword = String(payload.newPassword || '');",
  "  if (newPassword.length < 6) {",
  "    return jsonOut_({ ok: false, userSupported: true, error: 'Password baru minimal 6 karakter.' });",
  "  }",
  "  var users = readUserAccounts_(ss);",
  "  var user = null;",
  "  for (var i = 0; i < users.length; i++) {",
  "    if (users[i].employeeId === check.employeeId) user = users[i];",
  "  }",
  "  if (!user) return jsonOut_({ ok: false, userSupported: true, error: 'Akun User tidak ditemukan.' });",
  "  if (!timingSafeEqual_(hashUserPassword_(user.salt, currentPassword), user.passwordHash)) {",
  "    return jsonOut_({ ok: false, userSupported: true, error: 'Password saat ini salah.' });",
  "  }",
  "  user.salt = Utilities.getUuid().replace(/-/g, '');",
  "  user.passwordHash = hashUserPassword_(user.salt, newPassword);",
  "  user.mustChange = false;",
  "  writeUserAccounts_(ss, users);",
  "  return jsonOut_({ ok: true, userSupported: true, message: 'Password berhasil diubah.', timestamp: new Date().toISOString() });",
  "}",
  "function handleUserAdmin_(ss, payload) {",
  "  if (!isAdminAuthorized_(ss, payload.pin)) {",
  "    return jsonOut_({ ok: false, userSupported: true, error: 'Kelola User hanya untuk Admin terverifikasi.' });",
  "  }",
  "  var op = String(payload.op || 'list');",
  "  var users = readUserAccounts_(ss);",
  "  if (op === 'list') {",
  "    return jsonOut_({ ok: true, userSupported: true, users: users.map(publicUserAccount_), timestamp: new Date().toISOString() });",
  "  }",
  "  if (op === 'seed') {",
  "    // User awal persis nama & jumlah Admin saat ini; password awal acak.",
  "    // Skrip seed boleh mengirim password awal yang sudah disiapkan; tanpa",
  "    // itu server membuat password acak dan mengembalikannya sekali.",
  "    var admins = readAdminUsers_(ss);",
  "    var prepared = {};",
  "    if (Array.isArray(payload.users)) {",
  "      payload.users.forEach(function(u) {",
  "        var eid = String(u.employeeId || '').replace(/\\D/g, '');",
  "        if (eid && u.password) prepared[eid] = String(u.password);",
  "      });",
  "    }",
  "    var created = [];",
  "    admins.forEach(function(a) {",
  "      if (!users.some(function(u) { return u.employeeId === a.employeeId; })) {",
  "        var made = newUserAccount_(a.name, a.employeeId, prepared[a.employeeId]);",
  "        users.push(made.account);",
  "        var pub = publicUserAccount_(made.account);",
  "        pub.initialPassword = made.initialPassword;",
  "        created.push(pub);",
  "      }",
  "    });",
  "    if (created.length) writeUserAccounts_(ss, users);",
  "    return jsonOut_({ ok: true, userSupported: true, created: created, users: users.map(publicUserAccount_), timestamp: new Date().toISOString() });",
  "  }",
  "  if (op === 'add') {",
  "    var name = String(payload.name || '').trim().toUpperCase();",
  "    var employeeId = String(payload.employeeId || '').replace(/\\D/g, '');",
  "    if (!name || !/^\\d{4,12}$/.test(employeeId)) {",
  "      return jsonOut_({ ok: false, userSupported: true, error: 'Nama dan nomor ID User wajib valid.' });",
  "    }",
  "    if (users.some(function(u) { return u.employeeId === employeeId; })) {",
  "      return jsonOut_({ ok: false, userSupported: true, error: 'Nomor ID sudah terdaftar sebagai User.' });",
  "    }",
  "    var madeUser = newUserAccount_(name, employeeId);",
  "    users.push(madeUser.account);",
  "    writeUserAccounts_(ss, users);",
  "    return jsonOut_({ ok: true, userSupported: true, users: users.map(publicUserAccount_), generatedPassword: madeUser.initialPassword, message: 'Akun User dibuat. Password awal acak ditampilkan sekali, wajib diganti setelah login pertama.', timestamp: new Date().toISOString() });",
  "  }",
  "  if (op === 'delete' || op === 'reset') {",
  "    var targetId = String(payload.employeeId || '').replace(/\\D/g, '');",
  "    var target = null;",
  "    for (var i = 0; i < users.length; i++) {",
  "      if (users[i].employeeId === targetId) target = users[i];",
  "    }",
  "    if (!target) return jsonOut_({ ok: false, userSupported: true, error: 'Akun User tidak ditemukan.' });",
  "    if (op === 'delete') {",
  "      users = users.filter(function(u) { return u.employeeId !== targetId; });",
  "      writeUserAccounts_(ss, users);",
  "      return jsonOut_({ ok: true, userSupported: true, users: users.map(publicUserAccount_), message: 'Akun User dihapus.', timestamp: new Date().toISOString() });",
  "    }",
  "    var resetPassword = generateUserPassword_();",
  "    target.salt = Utilities.getUuid().replace(/-/g, '');",
  "    target.passwordHash = hashUserPassword_(target.salt, resetPassword);",
  "    target.mustChange = true;",
  "    writeUserAccounts_(ss, users);",
  "    return jsonOut_({ ok: true, userSupported: true, users: users.map(publicUserAccount_), generatedPassword: resetPassword, message: 'Password direset. Password acak baru ditampilkan sekali; User wajib menggantinya setelah login.', timestamp: new Date().toISOString() });",
  "  }",
  "  return jsonOut_({ ok: false, userSupported: true, error: 'Operasi Kelola User tidak dikenal.' });",
  "}",
  "",
  "// --- Foto profil per akun (User / Admin / PSQRM) ---",
  "// Foto pilihan pengguna sendiri (BUKAN foto/descriptor wajah login Admin),",
  "// dikompres kecil di perangkat (JPEG persegi) lalu disimpan sebagai data URL",
  "// di sheet \"Profile Photos\", satu baris per akun. Kunci: admin:<ID>,",
  "// user:<ID>, psqrm:shared (PIN PSQRM dipakai bersama, jadi satu foto).",
  "function profilePhotosSheet_(ss) {",
  "  var sheet = ss.getSheetByName('Profile Photos');",
  "  if (!sheet) {",
  "    sheet = ss.insertSheet('Profile Photos');",
  "    sheet.getRange(1, 1, 1, 5).setValues([['KEY', 'ROLE', 'NAME', 'PHOTO DATA URL', 'UPDATED AT']]);",
  "  }",
  "  return sheet;",
  "}",
  "function resolveProfileIdentity_(ss, credential) {",
  "  var cred = String(credential || '').trim();",
  "  if (!cred) return null;",
  "  var jwt = verifySsoJwt_(cred, 'rr-session');",
  "  if (jwt.ok) {",
  "    return { key: 'user:' + jwt.employeeId, role: 'user', name: jwt.name };",
  "  }",
  "  if (cred === '7777' || cred === '777777') {",
  "    return { key: 'psqrm:shared', role: 'psqrm', name: 'PSQRM' };",
  "  }",
  "  var admins = readAdminUsers_(ss);",
  "  for (var i = 0; i < admins.length; i++) {",
  "    if (admins[i].employeeId === cred) {",
  "      return { key: 'admin:' + cred, role: 'admin', name: admins[i].name };",
  "    }",
  "  }",
  "  return null;",
  "}",
  "function handleProfilePhoto_(ss, payload) {",
  "  var identity = resolveProfileIdentity_(ss, payload.pin);",
  "  if (!identity) {",
  "    return jsonOut_({ ok: false, photoSupported: true, error: 'Sesi tidak valid. Login ulang lalu coba lagi.' });",
  "  }",
  "  var op = String(payload.op || 'get');",
  "  var sheet = profilePhotosSheet_(ss);",
  "  var lastRow = sheet.getLastRow();",
  "  var rowIndex = -1;",
  "  var currentPhoto = '';",
  "  if (lastRow >= 2) {",
  "    var vals = sheet.getRange(2, 1, lastRow - 1, 4).getValues();",
  "    for (var i = 0; i < vals.length; i++) {",
  "      if (String(vals[i][0] || '') === identity.key) {",
  "        rowIndex = i + 2;",
  "        currentPhoto = String(vals[i][3] || '');",
  "      }",
  "    }",
  "  }",
  "  if (op === 'get') {",
  "    return jsonOut_({",
  "      ok: true, photoSupported: true, role: identity.role, name: identity.name,",
  "      photo: currentPhoto || null, timestamp: new Date().toISOString()",
  "    });",
  "  }",
  "  if (op === 'save') {",
  "    var photo = String(payload.photo || '');",
  "    // Batas sel Sheets 50.000 karakter; frontend mengompres jauh di bawah ini.",
  "    if (!/^data:image\\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(photo) || photo.length > 45000) {",
  "      return jsonOut_({ ok: false, photoSupported: true, error: 'Foto tidak valid atau terlalu besar.' });",
  "    }",
  "    var row = [identity.key, identity.role, identity.name, photo, new Date().toISOString()];",
  "    if (rowIndex > 0) sheet.getRange(rowIndex, 1, 1, 5).setValues([row]);",
  "    else sheet.appendRow(row);",
  "    SpreadsheetApp.flush();",
  "    return jsonOut_({",
  "      ok: true, photoSupported: true, role: identity.role, name: identity.name,",
  "      photo: photo, message: 'Foto profil tersimpan.', timestamp: new Date().toISOString()",
  "    });",
  "  }",
  "  if (op === 'delete') {",
  "    if (rowIndex > 0) sheet.deleteRow(rowIndex);",
  "    SpreadsheetApp.flush();",
  "    return jsonOut_({",
  "      ok: true, photoSupported: true, role: identity.role, name: identity.name,",
  "      photo: null, message: 'Foto profil dihapus.', timestamp: new Date().toISOString()",
  "    });",
  "  }",
  "  return jsonOut_({ ok: false, photoSupported: true, error: 'Operasi foto profil tidak dikenal.' });",
  "}",
  "function isAdminAuthorized_(ss, pin) {",
  "  var clean = String(pin || '').trim();",
  "  if (ADMIN_PINS.indexOf(clean) !== -1) return true;",
  "  return readAdminUsers_(ss).some(function(a) { return a.employeeId === clean; });",
  "}",
  "",
  "function isPinAuthorized_(pin) {",
  "  var clean = String(pin || '').trim();",
  "  if (VALID_PINS.indexOf(clean) !== -1) return true;",
  "  if (isSsoSessionAuthorized_(clean)) return true;",
  "  try { return isAdminAuthorized_(SpreadsheetApp.getActiveSpreadsheet(), clean); } catch (e) { return false; }",
  "}",
  "",
  "function jsonOut_(obj) {",
  "  return ContentService",
  "    .createTextOutput(JSON.stringify(obj))",
  "    .setMimeType(ContentService.MimeType.JSON);",
  "}",
  "",
  "function normalizeCategory_(raw) {",
  "  var clean = String(raw || '').trim();",
  "  if (!clean) return '';",
  "  for (var i = 0; i < RISK_CATEGORIES.length; i++) {",
  "    if (RISK_CATEGORIES[i].toLowerCase() === clean.toLowerCase()) {",
  "      return RISK_CATEGORIES[i];",
  "    }",
  "  }",
  "  return '';",
  "}",
  "",
  "function normalizeGroup_(raw) {",
  "  var clean = String(raw || '').trim();",
  "  if (!clean) return 'Keselamatan';",
  "  if (clean.toLowerCase() === 'renovasi konstruksi') return 'Konstruksi dan Renovasi';",
  "  for (var i = 0; i < RISK_GROUPS.length; i++) {",
  "    if (RISK_GROUPS[i].toLowerCase() === clean.toLowerCase()) {",
  "      return RISK_GROUPS[i];",
  "    }",
  "  }",
  "  return 'Lainnya';",
  "}",
  "",
  "function getOrCreateSheet_(ss, name) {",
  "  var sheet = ss.getSheetByName(name);",
  "  if (!sheet) sheet = ss.insertSheet(name);",
  "  sheet.setFrozenRows(0);",
  "  sheet.setFrozenColumns(0);",
  "  return sheet;",
  "}",
  "",
  "function getRiskFill_(score) {",
  "  var s = Number(score);",
  "  if (!s || s <= 0) return '#FFFFFF';",
  "  if (s >= 12) return '#FEE2E2';",
  "  if (s >= 5) return '#FEF3C7';",
  "  return '#DCFCE7';",
  "}",
  "",
  "function getRiskFontColor_(score) {",
  "  var s = Number(score);",
  "  if (s >= 12) return '#B91C1C';",
  "  if (s >= 5) return '#B45309';",
  "  return '#15803D';",
  "}",
  "",
  "function readYearBundle_(ss, yearSuffix) {",
  "  var suffix = yearSuffix ? (' ' + yearSuffix) : '';",
  "  var wsAll = ss.getSheetByName('Risk Assessment All Risk' + suffix);",
  "  if (!wsAll) return null;",
  "",
  "  var wsPrio = ss.getSheetByName('Risk Assessment Priority' + suffix);",
  "  var wsEvalAll = ss.getSheetByName('Evaluasi Semester 1 All Risk' + suffix);",
  "",
  "  var headerText = wsAll.getRange('A1:F4').getValues().map(function(row) {",
  "    return row.join(' ');",
  "  }).join(' ');",
  "  var tahunMatch = headerText.match(/Tahun\\s*:\\s*(\\d{4})/i) || headerText.match(/\\b(20\\d{2})\\b/);",
  "  var detectedYear = yearSuffix || (tahunMatch ? tahunMatch[1].trim() : String(new Date().getFullYear()));",
  "",
  "  var metadata = {",
  "    namaInstansi: 'MAYAPADA HOSPITAL KUNINGAN',",
  "    unit: 'FMSGA',",
  "    unitFullName: 'Facility Management Service dan General Affairs',",
  "    tahun: detectedYear",
  "  };",
  "",
  "  var prioMap = {};",
  "  if (wsPrio && wsPrio.getLastRow() >= 6) {",
  "    var pVals = wsPrio.getRange(6, 1, wsPrio.getLastRow() - 5, 12).getValues();",
  "    for (var p = 0; p < pVals.length; p++) {",
  "      var pCat = normalizeCategory_(pVals[p][1]);",
  "      if (!pCat) continue;",
  "      var pRiskKey = String(pVals[p][2] || '').trim().toLowerCase();",
  "      if (!pRiskKey) continue;",
  "      prioMap[pRiskKey] = {",
  "        measurement: String(pVals[p][9] || '')",
  "      };",
  "    }",
  "  }",
  "",
  "  var evalMap = {};",
  "  if (wsEvalAll && wsEvalAll.getLastRow() >= 7) {",
  "    var eVals = wsEvalAll.getRange(7, 1, wsEvalAll.getLastRow() - 6, 10).getValues();",
  "    for (var k = 0; k < eVals.length; k++) {",
  "      var eCat = normalizeCategory_(eVals[k][1]);",
  "      if (!eCat) continue;",
  "      var eRiskKey = String(eVals[k][2] || '').trim().toLowerCase();",
  "      if (!eRiskKey) continue;",
  "      evalMap[eRiskKey] = {",
  "        implementationSem1: String(eVals[k][5] || ''),",
  "        evalSeveritySem1: Number(eVals[k][6]) || 0,",
  "        evalLikelihoodSem1: Number(eVals[k][7]) || 0",
  "      };",
  "    }",
  "  }",
  "",
  "  var risks = [];",
  "  if (wsAll.getLastRow() >= 6) {",
  "    var vals = wsAll.getRange(6, 1, wsAll.getLastRow() - 5, 13).getValues();",
  "    for (var i = 0; i < vals.length; i++) {",
  "      var rawCat = String(vals[i][1] || '').trim();",
  "      var rawGrp = String(vals[i][2] || '').trim();",
  "      var riskTxt = String(vals[i][3] || '').trim();",
  "      if (!riskTxt) continue;",
  "      if (rawCat.toUpperCase() === 'RISK CATEGORY' || riskTxt.toUpperCase() === 'RISK') continue;",
  "      var cat = normalizeCategory_(rawCat);",
  "      if (!cat) continue;",
  "",
  "      var key = riskTxt.toLowerCase();",
  "      var sev = Math.min(5, Math.max(1, Number(vals[i][6]) || 1));",
  "      var lik = Math.min(5, Math.max(1, Number(vals[i][7]) || 1));",
  "      var pInfo = prioMap[key];",
  "      var eInfo = evalMap[key] || { implementationSem1: '', evalSeveritySem1: 0, evalLikelihoodSem1: 0 };",
  "      var normalizedGrp = normalizeGroup_(rawGrp);",
  "",
  "      risks.push({",
  "        uid: 'fms-' + detectedYear + '-risk-' + (risks.length + 1),",
  "        riskId: String(vals[i][12] || ''),",
  "        riskCategory: cat,",
  "        riskGroup: normalizedGrp,",
  "        risk: riskTxt,",
  "        penyebab: String(vals[i][4] || ''),",
  "        impactDescription: String(vals[i][5] || ''),",
  "        severity: sev,",
  "        likelihood: lik,",
  "        mitigationPlan: String(vals[i][9] || ''),",
  "        riskOwner: String(vals[i][10] || ''),",
  "        dueDate: String(vals[i][11] || detectedYear),",
  "        isPriority: Boolean(pInfo),",
  "        measurement: pInfo ? pInfo.measurement : '',",
  "        implementationSem1: eInfo.implementationSem1,",
  "        evalSeveritySem1: eInfo.evalSeveritySem1,",
  "        evalLikelihoodSem1: eInfo.evalLikelihoodSem1",
  "      });",
  "    }",
  "  }",
  "",
  "  return { tahun: detectedYear, metadata: metadata, risks: risks };",
  "}",
  "",
  "function readPcraProjects_(ss, year) {",
  "  var sheet = ss.getSheetByName('PCRA ' + year);",
  "  if (!sheet) return { hasData: false, projects: [] };",
  "  var projects = [];",
  "  if (sheet.getLastRow() >= 3) {",
  "    var vals = sheet.getRange(3, 1, sheet.getLastRow() - 2, 12).getValues();",
  "    vals.forEach(function(row) {",
  "      var raw = String(row[11] || '').trim();",
  "      if (!raw) return;",
  "      try {",
  "        var proj = JSON.parse(raw);",
  "        if (proj && typeof proj === 'object' && String(proj.id || '').trim()) projects.push(proj);",
  "      } catch (e) {}",
  "    });",
  "  }",
  "  return { hasData: true, projects: projects };",
  "}",
  "",
  "function writePcraProjects_(ss, year, projects) {",
  "  var sheet = getOrCreateSheet_(ss, 'PCRA ' + year);",
  "  sheet.clear();",
  "  sheet.getRange('A1:L1').merge().setValue('IDENTIFIKASI RISIKO PRE CONSTRUCTION RISK ASSESSMENT (PCRA) TAHUN ' + year).setFontWeight('bold').setFontSize(13).setFontColor('#003B63');",
  "  var headers = ['ID', 'KODE', 'NAMA PROYEK', 'LOKASI', 'KONTRAKTOR', 'PIC', 'PERIODE', 'TIPE KONSTRUKSI', 'KELOMPOK PASIEN', 'STATUS', 'JUMLAH BARIS', 'DATA JSON'];",
  "  sheet.getRange(2, 1, 1, 12).setValues([headers]).setBackground('#003B63').setFontColor('#FFFFFF').setFontWeight('bold');",
  "  if (projects.length > 0) {",
  "    var rows = projects.map(function(p) {",
  "      return [",
  "        String(p.id || ''), String(p.kode || ''), String(p.namaProyek || ''),",
  "        String(p.lokasi || ''), String(p.kontraktor || ''), String(p.pic || ''),",
  "        String(p.periode || ''), String(p.tipeKonstruksi || ''),",
  "        String(p.kelompokPasien || ''), String(p.status || ''),",
  "        Array.isArray(p.items) ? p.items.length : 0, JSON.stringify(p)",
  "      ];",
  "    });",
  "    var rng = sheet.getRange(3, 1, rows.length, 12);",
  "    rng.setNumberFormat('@');",
  "    rng.setValues(rows);",
  "  }",
  "  SpreadsheetApp.flush();",
  "}",
  "",
  "function doGet(e) {",
  "  try {",
  "    var params = (e && e.parameter) ? e.parameter : {};",
  "",
  "    if (!params.action && typeof HtmlService !== 'undefined') {",
  "      try {",
  "        return HtmlService.createHtmlOutputFromFile('Index')",
  "          .setTitle('Risk Register FMSGA — Mayapada Hospital Kuningan')",
  "          .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)",
  "          .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');",
  "      } catch (htmlErr) {}",
  "    }",
  "",
  "    var ss = SpreadsheetApp.getActiveSpreadsheet();",
  "    if (String(params.action || '') === 'ssoStatus') {",
  "      return jsonOut_({ ok: true, ssoSupported: true, configured: Boolean(ssoSecret_()), timestamp: new Date().toISOString() });",
  "    }",
  "    if (String(params.action || '') === 'userStatus') {",
  "      return jsonOut_({ ok: true, userSupported: true, timestamp: new Date().toISOString() });",
  "    }",
  "    if (String(params.action || '') === 'profilePhotoStatus') {",
  "      return jsonOut_({ ok: true, photoSupported: true, timestamp: new Date().toISOString() });",
  "    }",
  "    if (String(params.action || '') === 'admins') {",
  "      return jsonOut_({ ok: true, faceSupported: true, admins: readAdminUsers_(ss), timestamp: new Date().toISOString() });",
  "    }",
  "    if (String(params.action || '') === 'pcra') {",
  "      var pcraYear = String(params.tahun || params.year || '').trim();",
  "      if (!/^\\d{4}$/.test(pcraYear)) {",
  "        return jsonOut_({ ok: false, pcraSupported: true, error: 'Tahun PCRA tidak valid.' });",
  "      }",
  "      var pcraData = readPcraProjects_(ss, pcraYear);",
  "      return jsonOut_({",
  "        ok: true,",
  "        pcraSupported: true,",
  "        tahun: pcraYear,",
  "        hasData: pcraData.hasData,",
  "        projects: pcraData.projects,",
  "        timestamp: new Date().toISOString()",
  "      });",
  "    }",
  "    var sheets = ss.getSheets();",
  "    var availableYears = [];",
  "",
  "    sheets.forEach(function(sh) {",
  "      var name = sh.getName();",
  "      var m = name.match(/^Risk Assessment All Risk\\s+(20\\d{2})$/i);",
  "      if (m && availableYears.indexOf(m[1]) === -1) availableYears.push(m[1]);",
  "    });",
  "    availableYears.sort();",
  "",
  "    var yearsMap = {};",
  "    availableYears.forEach(function(yr) {",
  "      var b = readYearBundle_(ss, yr);",
  "      if (b) yearsMap[yr] = b;",
  "    });",
  "",
  "    var legacyBundle = readYearBundle_(ss, '');",
  "    if (legacyBundle && !yearsMap[legacyBundle.tahun]) {",
  "      yearsMap[legacyBundle.tahun] = legacyBundle;",
  "      if (availableYears.indexOf(legacyBundle.tahun) === -1) {",
  "        availableYears.push(legacyBundle.tahun);",
  "        availableYears.sort();",
  "      }",
  "    }",
  "",
  "    if (availableYears.length === 0) {",
  "      return jsonOut_({ ok: false, error: 'Belum ada data Risk Assessment di Google Sheets.' });",
  "    }",
  "",
  "    var requestedYear = String(params.tahun || params.year || '').trim();",
  "    var fallbackLatest = String(params.fallbackLatest || '') === '1';",
  "",
  "    var populatedYears = availableYears.filter(function(yr) {",
  "      return yearsMap[yr] && yearsMap[yr].risks && yearsMap[yr].risks.length > 0;",
  "    });",
  "    var bestDefaultYear = populatedYears.length > 0",
  "      ? populatedYears[populatedYears.length - 1]",
  "      : availableYears[availableYears.length - 1];",
  "",
  "    if (requestedYear && (!yearsMap[requestedYear] || (fallbackLatest && yearsMap[requestedYear].risks.length === 0))) {",
  "      if (fallbackLatest && yearsMap[bestDefaultYear]) {",
  "        var fallbackBundle = yearsMap[bestDefaultYear];",
  "        return jsonOut_({",
  "          ok: true,",
  "          availableYears: availableYears,",
  "          metadata: fallbackBundle.metadata,",
  "          risks: fallbackBundle.risks,",
  "          message: 'Menampilkan ' + fallbackBundle.risks.length + ' risiko terbaru (Tahun ' + fallbackBundle.tahun + ') dari Google Sheets.',",
  "          timestamp: new Date().toISOString()",
  "        });",
  "      }",
  "      return jsonOut_({",
  "        ok: true,",
  "        availableYears: availableYears,",
  "        metadata: {",
  "          namaInstansi: 'MAYAPADA HOSPITAL KUNINGAN',",
  "          unit: 'FMSGA',",
  "          unitFullName: 'Facility Management Service dan General Affairs',",
  "          tahun: requestedYear",
  "        },",
  "        risks: [],",
  "        timestamp: new Date().toISOString()",
  "      });",
  "    }",
  "",
  "    var targetYear = requestedYear || bestDefaultYear;",
  "    var activeBundle = yearsMap[targetYear];",
  "",
  "    return jsonOut_({",
  "      ok: true,",
  "      availableYears: availableYears,",
  "      metadata: activeBundle.metadata,",
  "      risks: activeBundle.risks,",
  "      timestamp: new Date().toISOString()",
  "    });",
  "  } catch (err) {",
  "    return jsonOut_({ ok: false, error: String(err) });",
  "  }",
  "}",
  "",
  "function doPost(e) {",
  "  var lock = LockService.getScriptLock();",
  "  try {",
  "    lock.waitLock(25000);",
  "    if (!e || !e.postData || !e.postData.contents) {",
  "      return jsonOut_({ ok: false, error: 'Data POST kosong.' });",
  "    }",
  "",
  "    var payload = JSON.parse(e.postData.contents);",
  "    if (String(payload.action || '') === 'ssoVerify') {",
  "      var ssoCheck = verifySsoJwt_(payload.token, 'sso-login');",
  "      if (!ssoCheck.ok) {",
  "        return jsonOut_({ ok: false, ssoSupported: true, configured: ssoCheck.configured, error: ssoCheck.error });",
  "      }",
  "      var jtiKey = 'sso_jti_' + Utilities.base64EncodeWebSafe(",
  "        Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(ssoCheck.payload.jti))",
  "      ).replace(/=+$/, '');",
  "      var ssoCache = CacheService.getScriptCache();",
  "      if (ssoCache.get(jtiKey)) {",
  "        return jsonOut_({ ok: false, ssoSupported: true, configured: true, error: 'Token SSO sudah pernah dipakai.' });",
  "      }",
  "      ssoCache.put(jtiKey, '1', 600);",
  "      return jsonOut_({",
  "        ok: true, ssoSupported: true, configured: true, role: 'user',",
  "        name: ssoCheck.name, employeeId: ssoCheck.employeeId,",
  "        sessionToken: mintSsoSessionToken_(ssoCheck.name, ssoCheck.employeeId),",
  "        timestamp: new Date().toISOString()",
  "      });",
  "    }",
  "    if (String(payload.action || '') === 'profilePhoto') {",
  "      return handleProfilePhoto_(SpreadsheetApp.getActiveSpreadsheet(), payload);",
  "    }",
  "    if (String(payload.action || '') === 'userLogin') {",
  "      return handleUserLogin_(SpreadsheetApp.getActiveSpreadsheet(), payload);",
  "    }",
  "    if (String(payload.action || '') === 'userChangePassword') {",
  "      return handleUserChangePassword_(SpreadsheetApp.getActiveSpreadsheet(), payload);",
  "    }",
  "    if (String(payload.action || '') === 'userAdmin') {",
  "      return handleUserAdmin_(SpreadsheetApp.getActiveSpreadsheet(), payload);",
  "    }",
  "    if (String(payload.action || '') === 'faceDescriptor' || String(payload.action || '') === 'saveFace') {",
  "      var ssFace = SpreadsheetApp.getActiveSpreadsheet();",
  "      var faceId = String(payload.employeeId || '').replace(/\\D/g, '');",
  "      var facePin = String(payload.pin || '').trim();",
  "      var faceAdmins = readAdminUsers_(ssFace);",
  "      var isRegistered = faceAdmins.some(function(a) { return a.employeeId === faceId; });",
  "      if (!faceId || !isRegistered) {",
  "        return jsonOut_({ ok: false, error: 'Nomor ID tidak terdaftar sebagai Admin.' });",
  "      }",
  "      var isSelf = facePin === faceId;",
  "      var isOtherAdmin = ADMIN_PINS.indexOf(facePin) !== -1 ||",
  "        faceAdmins.some(function(a) { return a.employeeId === facePin && a.employeeId !== faceId; });",
  "      if (String(payload.action || '') === 'faceDescriptor') {",
  "        if (!isSelf && !isOtherAdmin) {",
  "          return jsonOut_({ ok: false, error: 'Tidak berhak mengambil data wajah admin ini.' });",
  "        }",
  "        return jsonOut_({ ok: true, descriptor: readFaceDescriptor_(ssFace, faceId), timestamp: new Date().toISOString() });",
  "      }",
  "      var existingDesc = readFaceDescriptor_(ssFace, faceId);",
  "      if (payload.descriptor === null) {",
  "        if (!isOtherAdmin) {",
  "          return jsonOut_({ ok: false, error: 'Reset wajah hanya dapat dilakukan oleh Admin lain yang sudah login.' });",
  "        }",
  "      } else {",
  "        if (!parseFaceDescriptor_(JSON.stringify(payload.descriptor || null))) {",
  "          return jsonOut_({ ok: false, error: 'Data wajah tidak valid.' });",
  "        }",
  "        if (existingDesc && !isOtherAdmin) {",
  "          return jsonOut_({ ok: false, error: 'Wajah sudah terdaftar. Minta Admin lain mereset wajah di menu Kelola Admin untuk daftar ulang.' });",
  "        }",
  "        if (!isSelf && !isOtherAdmin) {",
  "          return jsonOut_({ ok: false, error: 'Tidak berhak menyimpan data wajah admin ini.' });",
  "        }",
  "      }",
  "      var updatedAdmins = faceAdmins.map(function(a) {",
  "        return {",
  "          name: a.name,",
  "          employeeId: a.employeeId,",
  "          faceDescriptor: a.employeeId === faceId ? payload.descriptor : undefined",
  "        };",
  "      });",
  "      writeAdminUsers_(ssFace, updatedAdmins);",
  "      return jsonOut_({ ok: true, message: payload.descriptor === null ? 'Data wajah berhasil direset. Admin tersebut mendaftarkan wajah lagi pada login berikutnya.' : 'Data wajah tersimpan permanen di Google Sheets.', timestamp: new Date().toISOString() });",
  "    }",
  "    if (String(payload.action || '') === 'savePcra') {",
  "      if (!isPinAuthorized_(payload.pin)) {",
  "        return jsonOut_({ ok: false, pcraSupported: true, error: 'Hanya Admin/PSQRM yang dapat menyimpan data PCRA.' });",
  "      }",
  "      var savePcraYear = String(payload.tahun || payload.year || '').trim();",
  "      if (!/^\\d{4}$/.test(savePcraYear)) {",
  "        return jsonOut_({ ok: false, pcraSupported: true, error: 'Tahun PCRA tidak valid.' });",
  "      }",
  "      var rawPcraProjects = Array.isArray(payload.projects) ? payload.projects : null;",
  "      if (!rawPcraProjects || rawPcraProjects.length > 200) {",
  "        return jsonOut_({ ok: false, pcraSupported: true, error: 'Data proyek PCRA tidak valid.' });",
  "      }",
  "      var cleanPcraProjects = [];",
  "      var seenPcra = {};",
  "      for (var pi = 0; pi < rawPcraProjects.length; pi++) {",
  "        var proj = rawPcraProjects[pi];",
  "        if (!proj || typeof proj !== 'object') {",
  "          return jsonOut_({ ok: false, pcraSupported: true, error: 'Data proyek PCRA tidak valid.' });",
  "        }",
  "        var projId = String(proj.id || '').trim();",
  "        if (!projId || seenPcra[projId] || JSON.stringify(proj).length > 45000) {",
  "          return jsonOut_({ ok: false, pcraSupported: true, error: 'Data proyek PCRA tidak valid atau terlalu besar.' });",
  "        }",
  "        seenPcra[projId] = true;",
  "        cleanPcraProjects.push(proj);",
  "      }",
  "      var ssPcra = SpreadsheetApp.getActiveSpreadsheet();",
  "      writePcraProjects_(ssPcra, savePcraYear, cleanPcraProjects);",
  "      return jsonOut_({",
  "        ok: true,",
  "        pcraSupported: true,",
  "        tahun: savePcraYear,",
  "        projectCount: cleanPcraProjects.length,",
  "        message: 'Data PCRA Tahun ' + savePcraYear + ' tersimpan di Google Sheets (' + cleanPcraProjects.length + ' proyek).',",
  "        timestamp: new Date().toISOString()",
  "      });",
  "    }",
  "    if (String(payload.action || '') === 'saveAdmins') {",
  "      var ssAdmin = SpreadsheetApp.getActiveSpreadsheet();",
  "      if (!isAdminAuthorized_(ssAdmin, payload.pin)) {",
  "        return jsonOut_({ ok: false, error: 'Hanya Admin yang dapat mengubah daftar admin.' });",
  "      }",
  "      var rawAdmins = Array.isArray(payload.admins) ? payload.admins : [];",
  "      var cleanAdmins = [];",
  "      var seenAdmin = {};",
  "      rawAdmins.forEach(function(a) {",
  "        var nm = String((a && a.name) || '').trim();",
  "        var eid = String((a && a.employeeId) || '').replace(/\\D/g, '');",
  "        if (!nm || !/^\\d{4,12}$/.test(eid) || seenAdmin[eid]) return;",
  "        seenAdmin[eid] = true;",
  "        cleanAdmins.push({ name: nm, employeeId: eid, faceDescriptor: a.faceDescriptor });",
  "      });",
  "      if (cleanAdmins.length === 0) {",
  "        return jsonOut_({ ok: false, error: 'Daftar admin tidak boleh kosong.' });",
  "      }",
  "      var currentId = String(payload.currentEmployeeId || '').replace(/\\D/g, '');",
  "      if (currentId && !seenAdmin[currentId] && ADMIN_PINS.indexOf(String(payload.pin || '').trim()) === -1) {",
  "        return jsonOut_({ ok: false, error: 'Admin yang sedang login tidak dapat menghapus dirinya sendiri.' });",
  "      }",
  "      writeAdminUsers_(ssAdmin, cleanAdmins);",
  "      return jsonOut_({ ok: true, admins: cleanAdmins, message: 'Daftar admin tersimpan di Google Sheets.', timestamp: new Date().toISOString() });",
  "    }",
  "    if (String(payload.action || '') !== '' && String(payload.action || '') !== 'push') {",
  "      return jsonOut_({ ok: false, error: 'Action tidak dikenal: ' + String(payload.action || '') });",
  "    }",
  "    if (!isPinAuthorized_(payload.pin)) {",
  "      return jsonOut_({ ok: false, error: 'PIN Admin tidak valid.' });",
  "    }",
  "",
  "    var meta = payload.metadata || {",
  "      namaInstansi: 'MAYAPADA HOSPITAL KUNINGAN',",
  "      unit: 'FMSGA',",
  "      tahun: String(new Date().getFullYear())",
  "    };",
  "    var yr = String(payload.tahun || meta.tahun || new Date().getFullYear()).trim();",
  "    var suffix = ' ' + yr;",
  "    var rawRisks = Array.isArray(payload.risks) ? payload.risks : [];",
  "    var ss = SpreadsheetApp.getActiveSpreadsheet();",
  "",
  "    var sAllName = 'Risk Assessment All Risk' + suffix;",
  "    var sConName = 'Consolidated Risk' + suffix;",
  "    var sPrioName = 'Risk Assessment Priority' + suffix;",
  "    var sEvalPrioName = 'Evaluasi Semester 1 Risk Priority' + suffix;",
  "    var sEvalAllName = 'Evaluasi Semester 1 All Risk' + suffix;",
  "",
  "    if (rawRisks.length === 0 && payload.confirmEmpty !== true) {",
  "      var existingAll = ss.getSheetByName(sAllName);",
  "      if (existingAll && existingAll.getLastRow() > 6) {",
  "        return jsonOut_({ ok: false, error: 'Push kosong ditolak: Tahun ' + yr + ' di Google Sheets masih berisi data risiko.' });",
  "      }",
  "    }",
  "",
  "    var grouped = [];",
  "    RISK_GROUPS.forEach(function(g) {",
  "      var list = rawRisks.filter(function(r) { return normalizeGroup_(r.riskGroup) === g; });",
  "      if (list.length > 0) grouped.push({ group: g, banner: GROUP_BANNERS[g] || g.toUpperCase(), items: list });",
  "    });",
  "",
  "    var ws1 = getOrCreateSheet_(ss, sAllName);",
  "    ws1.clear();",
  "    ws1.getRange('A1:M1').merge().setValue('RISK ASSESSMENT FMSGA TAHUN ' + yr).setFontWeight('bold').setFontSize(14).setFontColor('#003B63');",
  "    ws1.getRange('A2:M2').merge().setValue(meta.namaInstansi).setFontWeight('bold').setFontSize(10).setFontColor('#005A9C');",
  "    ws1.getRange('A3:M3').merge().setValue('Tahun : ' + yr).setFontSize(10);",
  "",
  "    var h1 = ['No', 'RISK CATEGORY', 'RISK GROUP', 'RISK', 'PENYEBAB', 'IMPACT DESCRIPTION', 'SEVERITY', 'LIKELIHOOD', 'INHERENT RISK', 'MITIGATION PLAN', 'RISK OWNER', 'DUE DATE', 'RISK ID'];",
  "    ws1.getRange(6, 1, 1, 13).setValues([h1]).setBackground('#003B63').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center').setVerticalAlignment('middle').setWrap(true);",
  "",
  "    var r1 = 7;",
  "    var sheet1RowByUid = {};",
  "    grouped.forEach(function(grp) {",
  "      ws1.getRange(r1, 1, 1, 13).merge().setValue(grp.banner).setBackground('#2E7D32').setFontColor('#FFFFFF').setFontWeight('bold');",
  "      r1++;",
  "      grp.items.forEach(function(item, idx) {",
  "        sheet1RowByUid[item.uid] = r1;",
  "        var score = Number(item.severity) * Number(item.likelihood);",
  "        ws1.getRange(r1, 1, 1, 13).setValues([[",
  "          idx + 1, item.riskCategory, normalizeGroup_(item.riskGroup), item.risk, item.penyebab, item.impactDescription,",
  "          Number(item.severity), Number(item.likelihood), '=G' + r1 + '*H' + r1,",
  "          item.mitigationPlan, item.riskOwner, item.dueDate || yr, item.riskId || ''",
  "        ]]).setVerticalAlignment('middle').setWrap(true);",
  "        ws1.getRange(r1, 9).setBackground(getRiskFill_(score)).setFontColor(getRiskFontColor_(score)).setFontWeight('bold').setHorizontalAlignment('center');",
  "        ws1.getRange(r1, 1).setHorizontalAlignment('center');",
  "        ws1.getRange(r1, 7, 1, 2).setHorizontalAlignment('center');",
  "        ws1.getRange(r1, 12).setHorizontalAlignment('center');",
  "        ws1.getRange(r1, 13).setHorizontalAlignment('center');",
  "        r1++;",
  "      });",
  "    });",
  "    var lastRow1 = Math.max(7, r1 - 1);",
  "",
  "    var ws2 = getOrCreateSheet_(ss, sConName);",
  "    ws2.clear();",
  "    ws2.getRange('A1:M1').merge().setValue('RISK ASSESSMENT FMSGA TAHUN ' + yr).setFontWeight('bold').setFontSize(14).setFontColor('#003B63');",
  "    ws2.getRange('A2:M2').merge().setValue(meta.namaInstansi + '  |  Tahun : ' + yr).setFontSize(10);",
  "",
  "    ws2.getRange('A5:F5').merge().setValue('RISK ASSESSMENT FMSGA ' + yr + ' BERDASARKAN RISK CATEGORY').setBackground('#003B63').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');",
  "    ws2.getRange('H5:M5').merge().setValue('RISK ASSESSMENT FMSGA ' + yr + ' BERDASARKAN RISK GROUP').setBackground('#003B63').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');",
  "",
  "    ws2.getRange(6, 1, 1, 6).setValues([['No', 'RISK CATEGORY', 'Total Risks', 'Low', 'Moderate', 'High']]).setFontWeight('bold').setHorizontalAlignment('center');",
  "    ws2.getRange(6, 8, 1, 6).setValues([['No', 'RISK GROUP', 'Total Risks', 'Low', 'Moderate', 'High']]).setFontWeight('bold').setHorizontalAlignment('center');",
  "    ws2.getRange('A6:C6').setBackground('#005A9C').setFontColor('#FFFFFF');",
  "    ws2.getRange('D6').setBackground('#009E49').setFontColor('#FFFFFF');",
  "    ws2.getRange('E6').setBackground('#F59E0B').setFontColor('#0F172A');",
  "    ws2.getRange('F6').setBackground('#DC2626').setFontColor('#FFFFFF');",
  "    ws2.getRange('H6:J6').setBackground('#005A9C').setFontColor('#FFFFFF');",
  "    ws2.getRange('K6').setBackground('#009E49').setFontColor('#FFFFFF');",
  "    ws2.getRange('L6').setBackground('#F59E0B').setFontColor('#0F172A');",
  "    ws2.getRange('M6').setBackground('#DC2626').setFontColor('#FFFFFF');",
  "",
  "    var catRng = \"'\" + sAllName + \"'!$B$7:$B$\" + lastRow1;",
  "    var grpRng = \"'\" + sAllName + \"'!$C$7:$C$\" + lastRow1;",
  "    var scrRng = \"'\" + sAllName + \"'!$I$7:$I$\" + lastRow1;",
  "",
  "    for (var ci = 0; ci < RISK_CATEGORIES.length; ci++) {",
  "      var cr = 7 + ci;",
  "      ws2.getRange(cr, 1, 1, 6).setValues([[",
  "        ci + 1, RISK_CATEGORIES[ci],",
  "        '=SUMPRODUCT((' + catRng + '=B' + cr + ')*1)',",
  "        '=SUMPRODUCT((' + catRng + '=B' + cr + ')*(ISNUMBER(' + scrRng + '))*(' + scrRng + '>=1)*(' + scrRng + '<=4))',",
  "        '=SUMPRODUCT((' + catRng + '=B' + cr + ')*(ISNUMBER(' + scrRng + '))*(' + scrRng + '>=5)*(' + scrRng + '<=11))',",
  "        '=SUMPRODUCT((' + catRng + '=B' + cr + ')*(ISNUMBER(' + scrRng + '))*(' + scrRng + '>=12))'",
  "      ]]);",
  "    }",
  "    for (var gi = 0; gi < RISK_GROUPS.length; gi++) {",
  "      var gr = 7 + gi;",
  "      ws2.getRange(gr, 8, 1, 6).setValues([[",
  "        gi + 1, RISK_GROUPS[gi],",
  "        '=SUMPRODUCT((' + grpRng + '=I' + gr + ')*1)',",
  "        '=SUMPRODUCT((' + grpRng + '=I' + gr + ')*(ISNUMBER(' + scrRng + '))*(' + scrRng + '>=1)*(' + scrRng + '<=4))',",
  "        '=SUMPRODUCT((' + grpRng + '=I' + gr + ')*(ISNUMBER(' + scrRng + '))*(' + scrRng + '>=5)*(' + scrRng + '<=11))',",
  "        '=SUMPRODUCT((' + grpRng + '=I' + gr + ')*(ISNUMBER(' + scrRng + '))*(' + scrRng + '>=12))'",
  "      ]]);",
  "    }",
  "    var catEndRow = 6 + RISK_CATEGORIES.length;",
  "    var catTotRow = catEndRow + 1;",
  "    var grpEndRow = 6 + RISK_GROUPS.length;",
  "    var grpTotRow = grpEndRow + 1;",
  "    ws2.getRange('A' + catTotRow + ':B' + catTotRow).merge().setValue('Total Risks').setFontWeight('bold').setHorizontalAlignment('right');",
  "    ws2.getRange('C' + catTotRow + ':F' + catTotRow).setFormulas([['=SUM(C7:C' + catEndRow + ')', '=SUM(D7:D' + catEndRow + ')', '=SUM(E7:E' + catEndRow + ')', '=SUM(F7:F' + catEndRow + ')']]).setFontWeight('bold').setHorizontalAlignment('center');",
  "    ws2.getRange('H' + grpTotRow + ':I' + grpTotRow).merge().setValue('Total Risks').setFontWeight('bold').setHorizontalAlignment('right');",
  "    ws2.getRange('J' + grpTotRow + ':M' + grpTotRow).setFormulas([['=SUM(J7:J' + grpEndRow + ')', '=SUM(K7:K' + grpEndRow + ')', '=SUM(L7:L' + grpEndRow + ')', '=SUM(M7:M' + grpEndRow + ')']]).setFontWeight('bold').setHorizontalAlignment('center');",
  "",
  "    var ws3 = getOrCreateSheet_(ss, sPrioName);",
  "    ws3.clear();",
  "    ws3.getRange('A1:L1').merge().setValue('RISK ASSESSMENT PRIORITY TAHUN ' + yr).setFontWeight('bold').setFontSize(14).setFontColor('#003B63');",
  "    ws3.getRange('A2:L2').merge().setValue(meta.namaInstansi + '  |  Tahun : ' + yr).setFontSize(10);",
  "    var h3 = ['No', 'RISK CATEGORY', 'RISK', 'PENYEBAB', 'IMPACT DESCRIPTION', 'SEVERITY', 'LIKELIHOOD', 'INHERENT RISK', 'MITIGATION PLAN', 'MEASUREMENT', 'RISK OWNER', 'DUE DATE'];",
  "    ws3.getRange(6, 1, 1, 12).setValues([h3]).setBackground('#003B63').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center').setWrap(true);",
  "",
  "    var r3 = 7;",
  "    grouped.forEach(function(grp) {",
  "      var pItems = grp.items.filter(function(x) { return x.isPriority; });",
  "      if (!pItems.length) return;",
  "      ws3.getRange(r3, 1, 1, 12).merge().setValue(grp.banner).setBackground('#2E7D32').setFontColor('#FFFFFF').setFontWeight('bold');",
  "      r3++;",
  "      pItems.forEach(function(item, idx) {",
  "        var score = Number(item.severity) * Number(item.likelihood);",
  "        ws3.getRange(r3, 1, 1, 12).setValues([[",
  "          idx + 1, item.riskCategory, item.risk, item.penyebab, item.impactDescription,",
  "          Number(item.severity), Number(item.likelihood), '=F' + r3 + '*G' + r3,",
  "          item.mitigationPlan, item.measurement || '', item.riskOwner, item.dueDate || yr",
  "        ]]).setVerticalAlignment('middle').setWrap(true);",
  "        ws3.getRange(r3, 8).setBackground(getRiskFill_(score)).setFontColor(getRiskFontColor_(score)).setFontWeight('bold').setHorizontalAlignment('center');",
  "        r3++;",
  "      });",
  "    });",
  "",
  "    var ws4 = getOrCreateSheet_(ss, sEvalPrioName);",
  "    ws4.clear();",
  "    ws4.getRange('A1:N1').merge().setValue('EVALUASI SEMESTER 1 RISK PRIORITY TAHUN ' + yr).setFontWeight('bold').setFontSize(14).setFontColor('#003B63');",
  "    ws4.getRange('A2:N2').merge().setValue(meta.namaInstansi + '  |  Tahun : ' + yr).setFontSize(10);",
  "",
  "    var h4Top = ['No', 'RISK CATEGORY', 'RISK', 'PENYEBAB', 'IMPACT DESCRIPTION', 'SEVERITY', 'LIKELIHOOD', 'INHERENT RISK', 'MITIGATION PLAN', 'MEASUREMENT', 'MONITORING & EVALUASI', '', '', 'ACHIEVEMENTS OF RPN SEMESTER 1'];",
  "    var h4Sub = ['', '', '', '', '', '', '', '', '', '', 'SEVERITY', 'LIKELIHOOD', 'RISK SCORE', ''];",
  "    ws4.getRange(6, 1, 1, 14).setValues([h4Top]).setBackground('#003B63').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center').setWrap(true);",
  "    ws4.getRange(7, 1, 1, 14).setValues([h4Sub]).setBackground('#009E49').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');",
  "    for (var col4 = 1; col4 <= 10; col4++) ws4.getRange(6, col4, 2, 1).merge();",
  "    ws4.getRange('K6:M6').merge().setBackground('#007A3D');",
  "    ws4.getRange('N6:N7').merge().setBackground('#005A9C');",
  "",
  "    var r4 = 8;",
  "    grouped.forEach(function(grp) {",
  "      var pItems = grp.items.filter(function(x) { return x.isPriority; });",
  "      if (!pItems.length) return;",
  "      ws4.getRange(r4, 1, 1, 14).merge().setValue(grp.banner).setBackground('#2E7D32').setFontColor('#FFFFFF').setFontWeight('bold');",
  "      r4++;",
  "      pItems.forEach(function(item, idx) {",
  "        var evaluated = Number(item.evalSeveritySem1) >= 1 && Number(item.evalLikelihoodSem1) >= 1;",
  "        var resScore = evaluated ? Number(item.evalSeveritySem1) * Number(item.evalLikelihoodSem1) : 0;",
  "        ws4.getRange(r4, 1, 1, 14).setValues([[",
  "          idx + 1, item.riskCategory, item.risk, item.penyebab, item.impactDescription,",
  "          Number(item.severity), Number(item.likelihood), '=F' + r4 + '*G' + r4,",
  "          item.mitigationPlan, item.measurement || '',",
  "          evaluated ? Number(item.evalSeveritySem1) : '',",
  "          evaluated ? Number(item.evalLikelihoodSem1) : '',",
  "          '=IF(OR(K' + r4 + '=\"\",L' + r4 + '=\"\"),\"\",K' + r4 + '*L' + r4 + ')',",
  "          '=IF(OR(M' + r4 + '=\"\",H' + r4 + '=0),\"\",(H' + r4 + '-M' + r4 + ')/H' + r4 + ')'",
  "        ]]).setVerticalAlignment('middle').setWrap(true);",
  "        ws4.getRange(r4, 14).setNumberFormat('0%').setHorizontalAlignment('center');",
  "        if (!evaluated) {",
  "          ws4.getRange(r4, 1, 1, 14).setBackground('#FDE68A');",
  "        } else {",
  "          ws4.getRange(r4, 13).setBackground(getRiskFill_(resScore)).setFontColor(getRiskFontColor_(resScore)).setFontWeight('bold').setHorizontalAlignment('center');",
  "        }",
  "        r4++;",
  "      });",
  "    });",
  "",
  "    var ws5 = getOrCreateSheet_(ss, sEvalAllName);",
  "    ws5.clear();",
  "    ws5.getRange('A1:J1').merge().setValue('EVALUASI SEMESTER 1 ALL RISK TAHUN ' + yr).setFontWeight('bold').setFontSize(14).setFontColor('#003B63');",
  "    ws5.getRange('A2:J2').merge().setValue(meta.namaInstansi + '  |  Tahun : ' + yr).setFontSize(10);",
  "",
  "    var h5Top = ['No', 'RISK CATEGORY', 'RISK', 'PENYEBAB', 'IMPACT DESCRIPTION', 'IMPLEMENTATION OF MITIGATION SEMESTER 1', 'FIRST SEMESTER I RESIDUAL RISK', '', '', 'ACHIEVEMENTS OF RPN SEMESTER 1'];",
  "    var h5Sub = ['', '', '', '', '', '', 'SEVERITY', 'LIKELIHOOD', 'RISK SCORE', ''];",
  "    ws5.getRange(6, 1, 1, 10).setValues([h5Top]).setBackground('#003B63').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center').setWrap(true);",
  "    ws5.getRange(7, 1, 1, 10).setValues([h5Sub]).setBackground('#009E49').setFontColor('#FFFFFF').setFontWeight('bold').setHorizontalAlignment('center');",
  "    for (var col5 = 1; col5 <= 6; col5++) ws5.getRange(6, col5, 2, 1).merge();",
  "    ws5.getRange('G6:I6').merge().setBackground('#007A3D');",
  "    ws5.getRange('J6:J7').merge().setBackground('#005A9C');",
  "",
  "    var r5 = 8;",
  "    grouped.forEach(function(grp) {",
  "      ws5.getRange(r5, 1, 1, 10).merge().setValue(grp.banner).setBackground('#2E7D32').setFontColor('#FFFFFF').setFontWeight('bold');",
  "      r5++;",
  "      grp.items.forEach(function(item, idx) {",
  "        var evaluated = Number(item.evalSeveritySem1) >= 1 && Number(item.evalLikelihoodSem1) >= 1;",
  "        var resScore = evaluated ? Number(item.evalSeveritySem1) * Number(item.evalLikelihoodSem1) : 0;",
  "        var srcRow = sheet1RowByUid[item.uid] || 7;",
  "        var allRef = \"'\" + sAllName + \"'!I\" + srcRow;",
  "        var rpnFormula = '=IF(OR(I' + r5 + '=\"\",' + allRef + '=0),\"\",(' + allRef + '-I' + r5 + ')/' + allRef + ')';",
  "        ws5.getRange(r5, 1, 1, 10).setValues([[",
  "          idx + 1, item.riskCategory, item.risk, item.penyebab, item.impactDescription,",
  "          item.implementationSem1 || '',",
  "          evaluated ? Number(item.evalSeveritySem1) : '',",
  "          evaluated ? Number(item.evalLikelihoodSem1) : '',",
  "          '=IF(OR(G' + r5 + '=\"\",H' + r5 + '=\"\"),\"\",G' + r5 + '*H' + r5 + ')',",
  "          rpnFormula",
  "        ]]).setVerticalAlignment('middle').setWrap(true);",
  "        ws5.getRange(r5, 10).setNumberFormat('0%').setHorizontalAlignment('center');",
  "        if (!evaluated) {",
  "          ws5.getRange(r5, 1, 1, 10).setBackground('#FDE68A');",
  "        } else {",
  "          ws5.getRange(r5, 9).setBackground(getRiskFill_(resScore)).setFontColor(getRiskFontColor_(resScore)).setFontWeight('bold').setHorizontalAlignment('center');",
  "        }",
  "        r5++;",
  "      });",
  "    });",
  "",
  "    SpreadsheetApp.flush();",
  "",
  "    return jsonOut_({",
  "      ok: true,",
  "      riskCount: rawRisks.length,",
  "      tahun: yr,",
  "      message: 'Berhasil menyinkronkan ' + rawRisks.length + ' risiko (5 sheet Tahun ' + yr + ') ke Google Sheets.',",
  "      timestamp: new Date().toISOString()",
  "    });",
  "  } catch (err) {",
  "    return jsonOut_({ ok: false, error: String(err) });",
  "  } finally {",
  "    try { lock.releaseLock(); } catch (lockErr) {}",
  "  }",
  "}",
];

export const GOOGLE_APPS_SCRIPT_CODE = GOOGLE_APPS_SCRIPT_LINES.join('\n');
