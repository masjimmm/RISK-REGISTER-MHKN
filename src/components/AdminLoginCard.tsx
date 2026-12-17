import React, { useEffect, useRef, useState } from 'react';
import { IdCard, ShieldCheck, X } from 'lucide-react';
import { AdminUser, findAdminByEmployeeId } from '../lib/gasSync';
import { GlassyPinLoginCard } from './GlassyPinLoginCard';

interface AdminLoginCardProps {
  admins: AdminUser[];
  onUnlockSuccess: (pin: string, role: 'admin' | 'psqrm') => void;
  onClose: () => void;
}

export function AdminLoginCard({ admins, onUnlockSuccess, onClose }: AdminLoginCardProps) {
  const [tab, setTab] = useState<'admin' | 'psqrm'>('admin');
  const [employeeId, setEmployeeId] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (tab === 'admin') {
      const id = window.setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 60);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [tab]);

  if (tab === 'psqrm') {
    return (
      <>
        <GlassyPinLoginCard onUnlockSuccess={onUnlockSuccess} onClose={onClose} />
        <button
          type="button"
          onClick={() => setTab('admin')}
          className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-white/90 border border-[#B8D9EE] text-[#003B63] text-xs font-semibold shadow-lg cursor-pointer"
        >
          &larr; Login Admin pakai Nomor ID
        </button>
      </>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = employeeId.replace(/\D/g, '');
    const admin = findAdminByEmployeeId(clean, admins);
    if (!admin) {
      setError('Nomor ID tidak terdaftar sebagai Admin. Periksa kembali nomor di ID card Anda.');
      return;
    }
    setError('');
    onUnlockSuccess(admin.employeeId, 'admin');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#003B63]/35 backdrop-blur-sm animate-ios-in no-print">
      <div className="fixed inset-0" aria-hidden="true" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-login-title"
        className="relative z-10 w-full max-w-sm liquid-glass-strong overflow-hidden"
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
                  Masukkan nomor ID pada ID card Anda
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

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100/80 border border-slate-200/70 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setTab('admin')}
              className="px-3 py-2 rounded-lg bg-white text-[#003B63] shadow-sm cursor-pointer"
            >
              Admin
            </button>
            <button
              type="button"
              onClick={() => setTab('psqrm')}
              className="px-3 py-2 rounded-lg text-slate-500 hover:text-[#003B63] cursor-pointer"
            >
              PSQRM
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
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
                }}
                placeholder="Contoh: 2600026"
                className="w-full px-4 py-3 rounded-xl border border-[#C6DCEB] bg-white font-mono text-base tracking-[0.2em] text-center text-[#003B63] focus:outline-none focus:border-[#005A9C]"
              />
            </label>

            {error && (
              <div
                role="alert"
                className="px-3 py-2 rounded-xl bg-red-50 border border-red-200 text-[11px] font-medium text-[#B91C1C]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={employeeId.length < 4}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-[#007A3D] to-[#009E49] hover:opacity-95 text-white text-sm font-bold shadow-sm cursor-pointer disabled:opacity-45"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Masuk sebagai Admin</span>
            </button>
          </form>

          <p className="text-[11px] leading-relaxed text-slate-500 text-center">
            Admin baru dapat ditambahkan oleh Admin yang sudah terdaftar melalui menu
            Kelola Admin.
          </p>
        </div>
      </div>
    </div>
  );
}
