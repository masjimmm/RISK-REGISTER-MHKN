import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';
import { preloadFaceModels } from './lib/faceAuth';

// Panaskan model wajah sejak halaman dibuka (modal login Admin tampil
// otomatis), paralel dengan render dan sinkronisasi data, agar verifikasi
// wajah langsung siap saat diklik.
preloadFaceModels();

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
