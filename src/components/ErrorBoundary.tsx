import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi kesalahan pada aplikasi.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    let readable = 'Terjadi gangguan sinkronisasi atau izin akses data.';
    try {
      const parsed = JSON.parse(this.state.message) as { error?: string };
      if (parsed?.error) {
        readable = parsed.error.includes('permission')
          ? 'Akses tulis ditolak. Pastikan Anda masuk menggunakan akun Admin terdaftar.'
          : parsed.error;
      }
    } catch {
      if (this.state.message) readable = this.state.message;
    }

    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="liquid-glass-strong max-w-md w-full p-6 space-y-4 text-center">
          <div className="w-11 h-11 rounded-2xl bg-red-50 border border-red-200 text-[#DC2626] flex items-center justify-center mx-auto">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h1 className="text-base font-bold text-[#003B63]">
              Terjadi Kendala Aplikasi
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">{readable}</p>
          </div>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-[#003B63] to-[#005A9C] text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Muat Ulang Halaman</span>
          </button>
        </div>
      </div>
    );
  }
}
