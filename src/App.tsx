import { BrowserRouter, Link, Route, Routes } from 'react-router';
import { AccessPage } from './pages/AccessPage';
import { AuditPage } from './pages/AuditPage';
import { DashboardPage } from './pages/DashboardPage';
import { LocationsPage } from './pages/LocationsPage';
import { PermanentPage } from './pages/PermanentPage';
import { ProtectionPage } from './pages/ProtectionPage';
import { RecordPage } from './pages/RecordPage';
import { RegisterPage } from './pages/RegisterPage';
import { RetentionPage } from './pages/RetentionPage';
import { SettingsPage } from './pages/SettingsPage';
import { UploadPage } from './pages/UploadPage';
import { VerificationPage } from './pages/VerificationPage';
import { AppProvider } from './ui/app-state';
import { EmptyState, PageHeader } from './ui/kit';
import { Shell } from './ui/Shell';

function Splash(error: string | null) {
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      {error ? (
        <div role="alert" className="max-w-md">
          <h1 className="text-lg font-semibold">ARSIKA tidak bisa membuka penyimpanan browser</h1>
          <p className="mt-2 text-muted">
            Data arsip disimpan di IndexedDB. Pastikan browser tidak dalam mode privat dan penyimpanan tidak diblokir, lalu muat ulang.
          </p>
          <p className="mt-2 text-xs text-muted">{error}</p>
        </div>
      ) : (
        <p className="text-muted">Menyiapkan ARSIKA…</p>
      )}
    </div>
  );
}

function NotFound() {
  return (
    <>
      <PageHeader title="Halaman tidak ditemukan" />
      <EmptyState title="Alamat ini tidak ada di ARSIKA">
        <Link to="/" className="text-link hover:underline">
          Kembali ke dasbor
        </Link>
      </EmptyState>
    </>
  );
}

export function App() {
  return (
    <AppProvider fallback={Splash}>
      <BrowserRouter>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<DashboardPage />} />
            <Route path="unggah" element={<UploadPage />} />
            <Route path="arsip" element={<RegisterPage />} />
            <Route path="arsip/:id" element={<RecordPage />} />
            <Route path="verifikasi" element={<VerificationPage />} />
            <Route path="lokasi" element={<LocationsPage />} />
            <Route path="retensi" element={<RetentionPage />} />
            <Route path="permanen" element={<PermanentPage />} />
            <Route path="perlindungan" element={<ProtectionPage />} />
            <Route path="audit" element={<AuditPage />} />
            <Route path="akses" element={<AccessPage />} />
            <Route path="pengaturan" element={<SettingsPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
