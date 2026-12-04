import React, { useState, useEffect } from 'react';
import {
  X,
  Lock,
  ShieldCheck,
  Save,
  FolderSync,
  Trash2,
  ExternalLink,
  Loader2,
  CheckCircle2,
  Users,
  Settings,
  HardDrive,
  Upload,
  LogOut,
  AlertTriangle,
  RefreshCw
} from 'lucide-react';
import { PSBConfig, SantriApplicant } from '../types';
import {
  googleSignIn,
  googleLogout,
  getAccessToken,
  ensurePSBDriveFolder,
  listPSBDriveFiles,
  uploadApplicantDossierToDrive,
  deleteDriveFile,
  DriveFileItem
} from '../services/googleDriveService';
import {
  verifyAdminPassword,
  updatePSBConfig,
  fetchAllApplicants,
  updateSantriApplicant,
  removeSantriApplicant
} from '../services/psbApiService';
import { GoogleSignInButton } from './GoogleSignInButton';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: PSBConfig;
  onConfigUpdated: (newConfig: PSBConfig) => void;
  initialTab?: 'konten' | 'drive' | 'santri';
}

export const AdminModal: React.FC<AdminModalProps> = ({
  isOpen,
  onClose,
  config,
  onConfigUpdated,
  initialTab = 'konten'
}) => {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [activeTab, setActiveTab] = useState<'konten' | 'drive' | 'santri'>(
    initialTab
  );

  // Editable Config State
  const [draftConfig, setDraftConfig] = useState<PSBConfig>(config);
  const [isSavingConfig, setIsSavingConfig] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  // Applicants Management State
  const [applicants, setApplicants] = useState<SantriApplicant[]>([]);
  const [loadingApplicants, setLoadingApplicants] = useState(false);

  // Google Drive State
  const [driveToken, setDriveToken] = useState<string | null>(null);
  const [driveUserEmail, setDriveUserEmail] = useState<string>(
    config.driveConfig.connectedAdminEmail || ''
  );
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [loadingDrive, setLoadingDrive] = useState(false);
  const [driveStatusMsg, setDriveStatusMsg] = useState<string | null>(null);

  // Destructive / Mutating Operation Confirmation Modal State
  const [fileToDelete, setFileToDelete] = useState<DriveFileItem | null>(null);
  const [applicantToDelete, setApplicantToDelete] = useState<SantriApplicant | null>(null);

  useEffect(() => {
    setDraftConfig(config);
  }, [config]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  useEffect(() => {
    getAccessToken().then((t) => setDriveToken(t));
  }, [isOpen]);

  const fetchApplicants = async (pwd: string) => {
    setLoadingApplicants(true);
    try {
      const list = await fetchAllApplicants(pwd);
      setApplicants(list);
    } catch (err) {
      console.error('Failed loading applicants:', err);
    } finally {
      setLoadingApplicants(false);
    }
  };

  if (!isOpen) return null;

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsVerifying(true);
    setAuthError(null);

    try {
      const isValid = await verifyAdminPassword(passwordInput);
      if (!isValid) {
        throw new Error('Kode otorisasi salah. Akses ditolak.');
      }

      setIsAuthenticated(true);
      fetchApplicants(passwordInput.trim());
    } catch (err: any) {
      setAuthError(err.message || 'Gagal memverifikasi password.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleLogoFileUpload = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraftConfig((prev) => ({ ...prev, logoUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingConfig(true);
    setSaveMessage(null);

    try {
      const saved = await updatePSBConfig(draftConfig, passwordInput || '2011');
      onConfigUpdated(saved);
      setSaveMessage('Alhamdulillah, perubahan konfigurasi & jadwal PSB berhasil disimpan!');
    } catch (err: any) {
      setSaveMessage(`Error: ${err.message}`);
    } finally {
      setIsSavingConfig(false);
    }
  };

  const handleGoogleDriveLogin = async () => {
    setLoadingDrive(true);
    setDriveStatusMsg(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setDriveToken(result.accessToken);
        const email = result.user.email || 'Admin Google Drive';
        setDriveUserEmail(email);

        // Automatically initialize PSB folder in Google Drive
        const folder = await ensurePSBDriveFolder(draftConfig.driveConfig.folderName);
        const updatedCfg: PSBConfig = {
          ...draftConfig,
          driveConfig: {
            ...draftConfig.driveConfig,
            folderId: folder.id,
            folderName: folder.name,
            connectedAdminEmail: email,
            lastSyncedAt: new Date().toISOString()
          }
        };
        setDraftConfig(updatedCfg);
        await updatePSBConfig(updatedCfg, passwordInput || '2011');
        onConfigUpdated(updatedCfg);

        const files = await listPSBDriveFiles(folder.id);
        setDriveFiles(files);
        setDriveStatusMsg(
          `Terhubung ke Google Drive (${email}). Folder repositori "${folder.name}" siap digunakan.`
        );
      }
    } catch (err: any) {
      setDriveStatusMsg(err.message || 'Gagal menghubungkan akun Google Drive.');
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleRefreshDriveFiles = async () => {
    setLoadingDrive(true);
    setDriveStatusMsg(null);
    try {
      const folder = await ensurePSBDriveFolder(draftConfig.driveConfig.folderName);
      const files = await listPSBDriveFiles(folder.id);
      setDriveFiles(files);
      setDriveStatusMsg(`Memuat ${files.length} berkas dari folder "${folder.name}".`);
    } catch (err: any) {
      if (err.message === 'NEEDS_AUTH') {
        setDriveToken(null);
      }
      setDriveStatusMsg(err.message || 'Gagal memuat daftar berkas Google Drive.');
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleSyncAllApplicantsToDrive = async () => {
    setLoadingDrive(true);
    setDriveStatusMsg(null);
    try {
      const folder = await ensurePSBDriveFolder(draftConfig.driveConfig.folderName);
      let count = 0;
      for (const app of applicants) {
        await uploadApplicantDossierToDrive(app, folder.id);
        count++;
      }
      const files = await listPSBDriveFiles(folder.id);
      setDriveFiles(files);
      setDriveStatusMsg(
        `Berhasil menyinkronkan ${count} arsip formulir pendaftar santri ke folder Google Drive "${folder.name}".`
      );
    } catch (err: any) {
      setDriveStatusMsg(err.message || 'Gagal menyinkronkan data ke Google Drive.');
    } finally {
      setLoadingDrive(false);
    }
  };

  const confirmAndDeleteDriveFile = async () => {
    if (!fileToDelete) return;
    setLoadingDrive(true);
    try {
      await deleteDriveFile(fileToDelete.id);
      setDriveFiles((prev) => prev.filter((f) => f.id !== fileToDelete.id));
      setDriveStatusMsg(`Berkas "${fileToDelete.name}" berhasil dihapus dari Google Drive.`);
    } catch (err: any) {
      setDriveStatusMsg(err.message || 'Gagal menghapus berkas dari Google Drive.');
    } finally {
      setFileToDelete(null);
      setLoadingDrive(false);
    }
  };

  const handleUpdateApplicantStage = async (
    applicantId: string,
    updates: Partial<SantriApplicant>
  ) => {
    try {
      const updated = await updateSantriApplicant(
        applicantId,
        updates,
        passwordInput || '2011'
      );
      setApplicants((prev) =>
        prev.map((a) => (a.id === applicantId ? updated : a))
      );
    } catch (err) {
      console.error('Error updating applicant:', err);
    }
  };

  const confirmAndDeleteApplicant = async () => {
    if (!applicantToDelete) return;
    try {
      await removeSantriApplicant(applicantToDelete.id, passwordInput || '2011');
      setApplicants((prev) => prev.filter((a) => a.id !== applicantToDelete.id));
    } catch (err) {
      console.error('Error deleting applicant:', err);
    } finally {
      setApplicantToDelete(null);
    }
  };

  // Show Secret Password Prompt if not authenticated
  if (!isAuthenticated) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-stone-200 overflow-hidden">
          <div className="bg-islamic-pattern px-6 py-5 text-white border-b-2 border-[#C59B27] flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#C59B27] text-[#06301E] flex items-center justify-center">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-base">Otorisasi Admin Rahasia</h3>
                <p className="text-xs text-[#E5C158]">Pintu Masuk Logo · PSB Trubus Iman</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleVerifyPassword} className="p-6 space-y-4">
            <p className="text-xs text-stone-600 leading-relaxed">
              Anda mengakses pintu masuk administrator melalui klik pada logo{' '}
              <strong>Pondok Pesantren Trubus Iman</strong>. Masukkan kode sandi otorisasi untuk
              mengelola konten, jadwal, dan koneksi Google Drive.
            </p>
            <div>
              <label className="block text-xs font-bold text-[#0B4F32] mb-1.5">
                Kode Password Administrator
              </label>
              <input
                type="password"
                autoFocus
                required
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="Masukkan password admin"
                className="w-full px-4 py-2.5 text-center text-lg font-mono-tabular tracking-widest rounded-xl border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
              />
            </div>

            {authError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 text-center font-medium">
                {authError}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isVerifying}
                className="px-5 py-2 rounded-lg bg-[#0B4F32] text-white text-xs font-semibold hover:bg-[#083b25] flex items-center gap-1.5"
              >
                {isVerifying ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-[#E5C158]" />
                )}
                <span>Buka Panel Admin</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-6xl bg-white rounded-2xl shadow-2xl border border-stone-200 overflow-hidden my-auto max-h-[93vh] flex flex-col">
        {/* Top Bar */}
        <div className="bg-islamic-pattern px-6 py-4 text-white border-b-2 border-[#C59B27] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#C59B27] text-[#06301E] flex items-center justify-center font-bold">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold">
                Panel Administrasi PSB · {draftConfig.institutionName}
              </h2>
              <p className="text-xs text-[#E5C158]">
                Akses Terautentikasi · Integrasi Google Drive
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {isAuthenticated && (
              <button
                type="button"
                onClick={() => {
                  setIsAuthenticated(false);
                  setPasswordInput('');
                  onClose();
                }}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Kunci Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 py-2.5 bg-[#F6F5F0] border-b border-stone-200 flex flex-wrap items-center gap-2 shrink-0">
          {isAuthenticated && (
            <>
              <button
                type="button"
                onClick={() => setActiveTab('konten')}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  activeTab === 'konten'
                    ? 'bg-[#0B4F32] text-white shadow-xs'
                    : 'bg-white text-stone-700 border border-stone-200 hover:border-[#0B4F32]'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>1. Identitas, Logo, Countdown & Timeline</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('drive');
                  if (driveToken) handleRefreshDriveFiles();
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  activeTab === 'drive'
                    ? 'bg-[#0B4F32] text-white shadow-xs'
                    : 'bg-white text-stone-700 border border-stone-200 hover:border-[#0B4F32]'
                }`}
              >
                <HardDrive className="w-3.5 h-3.5" />
                <span>2. Repositori Google Drive (OAuth)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('santri');
                  fetchApplicants(passwordInput || '2011');
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  activeTab === 'santri'
                    ? 'bg-[#0B4F32] text-white shadow-xs'
                    : 'bg-white text-stone-700 border border-stone-200 hover:border-[#0B4F32]'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>3. Data Santri Pendaftar ({applicants.length})</span>
              </button>
            </>
          )}
        </div>

        {/* Tab Content */}
        <div className="p-6 overflow-y-auto flex-1 space-y-6">
          {/* TAB 1: KONTEN, LOGO, COUNTDOWN & TIMELINE */}
          {activeTab === 'konten' && isAuthenticated && (
            <form onSubmit={handleSaveConfig} className="space-y-6">
              {saveMessage && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-xs font-semibold text-[#0B4F32] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{saveMessage}</span>
                </div>
              )}

              {/* Identitas & Logo */}
              <div className="p-5 rounded-xl bg-stone-50 border border-stone-200 space-y-4">
                <h3 className="text-sm font-bold text-[#0B4F32]">
                  A. Identitas Pesantren & Pembaruan Logo
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Nama Pondok Pesantren
                    </label>
                    <input
                      type="text"
                      value={draftConfig.institutionName}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, institutionName: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg bg-white border border-stone-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Sub-judul / Tagline
                    </label>
                    <input
                      type="text"
                      value={draftConfig.institutionSubtitle}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, institutionSubtitle: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg bg-white border border-stone-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Tahun Ajaran
                    </label>
                    <input
                      type="text"
                      value={draftConfig.academicYear}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, academicYear: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg bg-white border border-stone-300"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      URL Logo Kustom (atau Unggah File Gambar)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={draftConfig.logoUrl}
                        onChange={(e) =>
                          setDraftConfig({ ...draftConfig, logoUrl: e.target.value })
                        }
                        placeholder="Kosongkan untuk memakai Lambang Resmi Trubus Iman SVG"
                        className="flex-1 px-3 py-2 text-sm rounded-lg bg-white border border-stone-300"
                      />
                      <label className="cursor-pointer px-3.5 py-2 rounded-lg bg-[#0B4F32] text-white text-xs font-semibold flex items-center gap-1.5 shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Upload Logo</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleLogoFileUpload(e.target.files)}
                        />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Status Pendaftaran Header
                    </label>
                    <select
                      value={draftConfig.isRegistrationOpen ? 'open' : 'closed'}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          isRegistrationOpen: e.target.value === 'open'
                        })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg bg-white border border-stone-300"
                    >
                      <option value="open">Dibuka (Aktif)</option>
                      <option value="closed">Ditutup</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Countdown Timer Synchronized Target Dates */}
              <div className="p-5 rounded-xl bg-stone-50 border border-stone-200 space-y-4">
                <h3 className="text-sm font-bold text-[#0B4F32]">
                  B. Sinkronisasi Database Countdown Timer & Banner Hero
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Judul Utama Banner Hero
                    </label>
                    <input
                      type="text"
                      value={draftConfig.heroHeading}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, heroHeading: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg bg-white border border-stone-300"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Waktu Penutupan Countdown (ISO / WITA)
                    </label>
                    <input
                      type="text"
                      value={draftConfig.registrationCloseDate}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          registrationCloseDate: e.target.value
                        })
                      }
                      placeholder="2026-12-16T23:59:59+08:00"
                      className="w-full px-3 py-2 text-sm font-mono-tabular rounded-lg bg-white border border-stone-300"
                    />
                  </div>
                </div>
              </div>

              {/* 5 Tahap Timeline Editor */}
              <div className="p-5 rounded-xl bg-stone-50 border border-stone-200 space-y-4">
                <h3 className="text-sm font-bold text-[#0B4F32]">
                  C. Sinkronisasi 5 Tahap Alur Pendaftaran (Timeline)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                  {draftConfig.timeline.map((stage, idx) => (
                    <div
                      key={stage.id}
                      className="p-3 rounded-xl bg-white border border-stone-200 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-[#0B4F32]">{stage.title}</span>
                        <label className="flex items-center gap-1 text-[11px] text-stone-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={stage.isActive}
                            onChange={(e) => {
                              const next = [...draftConfig.timeline];
                              next[idx] = { ...stage, isActive: e.target.checked };
                              setDraftConfig({ ...draftConfig, timeline: next });
                            }}
                          />
                          <span>Aktif</span>
                        </label>
                      </div>
                      <input
                        type="text"
                        value={stage.dateRange}
                        onChange={(e) => {
                          const next = [...draftConfig.timeline];
                          next[idx] = { ...stage, dateRange: e.target.value };
                          setDraftConfig({ ...draftConfig, timeline: next });
                        }}
                        className="w-full px-2.5 py-1.5 text-xs rounded border border-stone-300"
                        placeholder="Rentang Tanggal"
                      />
                      <input
                        type="text"
                        value={stage.description}
                        onChange={(e) => {
                          const next = [...draftConfig.timeline];
                          next[idx] = { ...stage, description: e.target.value };
                          setDraftConfig({ ...draftConfig, timeline: next });
                        }}
                        className="w-full px-2.5 py-1.5 text-xs rounded border border-stone-300"
                        placeholder="Keterangan"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isSavingConfig}
                  className="px-6 py-2.5 rounded-lg bg-[#0B4F32] text-white text-sm font-semibold hover:bg-[#083b25] flex items-center gap-2"
                >
                  {isSavingConfig ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4 text-[#E5C158]" />
                  )}
                  <span>Simpan Perubahan ke Database</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: GOOGLE DRIVE REPOSITORY INTEGRATION */}
          {activeTab === 'drive' && isAuthenticated && (
            <div className="space-y-6">
              <div className="p-5 rounded-xl bg-[#F6F5F0] border border-stone-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <h3 className="text-base font-bold text-[#0B4F32]">
                    Koneksi Akun Google Drive Panitia PSB
                  </h3>
                  <p className="text-xs text-stone-600 max-w-2xl">
                    Hubungkan akun Google Drive Admin untuk menyimpan berkas persyaratan santri
                    (Pas Foto, KK, Akta Kelahiran, KTP Wali, Rapor) dan arsip JSON pendaftaran
                    secara otomatis dengan izin pengguna.
                  </p>
                  {driveUserEmail && (
                    <p className="text-xs font-semibold text-[#0B4F32] pt-1">
                      Akun Terdaftar: {driveUserEmail} · Folder:{' '}
                      <span className="font-mono-tabular">{draftConfig.driveConfig.folderName}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!driveToken ? (
                    <GoogleSignInButton
                      onClick={handleGoogleDriveLogin}
                      disabled={loadingDrive}
                      label="Sign in with Google"
                    />
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={handleSyncAllApplicantsToDrive}
                        disabled={loadingDrive}
                        className="px-4 py-2 rounded-lg bg-[#0B4F32] text-white text-xs font-semibold hover:bg-[#083b25] flex items-center gap-1.5"
                      >
                        {loadingDrive ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <FolderSync className="w-4 h-4 text-[#E5C158]" />
                        )}
                        <span>Sinkronkan Semua Data Santri ke Drive</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleRefreshDriveFiles}
                        disabled={loadingDrive}
                        className="px-3 py-2 rounded-lg bg-white border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-100 flex items-center gap-1"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Muat Ulang</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await googleLogout();
                          setDriveToken(null);
                          setDriveFiles([]);
                        }}
                        className="px-3 py-2 rounded-lg border border-red-200 bg-red-50 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        Putuskan Akun
                      </button>
                    </>
                  )}
                </div>
              </div>

              {driveStatusMsg && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-xs font-medium text-[#0B4F32]">
                  {driveStatusMsg}
                </div>
              )}

              {/* Drive Files List */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-[#0B4F32]">
                    Daftar Berkas di Folder Google Drive ({driveFiles.length})
                  </h4>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-stone-600">Nama Folder Repositori:</label>
                    <input
                      type="text"
                      value={draftConfig.driveConfig.folderName}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          driveConfig: {
                            ...draftConfig.driveConfig,
                            folderName: e.target.value
                          }
                        })
                      }
                      className="px-2.5 py-1 text-xs font-mono-tabular rounded border border-stone-300"
                    />
                  </div>
                </div>

                {!driveToken ? (
                  <div className="p-8 rounded-xl border border-dashed border-stone-300 text-center text-xs text-stone-500">
                    Silakan klik tombol <strong>Sign in with Google</strong> di atas untuk melihat
                    dan mengelola berkas pendaftaran santri di Google Drive Anda.
                  </div>
                ) : driveFiles.length === 0 ? (
                  <div className="p-8 rounded-xl border border-dashed border-stone-300 text-center text-xs text-stone-500">
                    Folder Google Drive masih kosong. Klik tombol{' '}
                    <strong>Sinkronkan Semua Data Santri ke Drive</strong> untuk mengunggah arsip
                    pendaftar.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-stone-200">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-stone-100 text-stone-700 border-b border-stone-200">
                          <th className="py-2.5 px-4 font-bold">Nama Berkas</th>
                          <th className="py-2.5 px-4 font-bold">Tipe MIME</th>
                          <th className="py-2.5 px-4 font-bold">Waktu Unggah</th>
                          <th className="py-2.5 px-4 font-bold text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-200">
                        {driveFiles.map((file) => (
                          <tr key={file.id} className="hover:bg-stone-50">
                            <td className="py-2.5 px-4 font-semibold text-stone-900">
                              {file.name}
                            </td>
                            <td className="py-2.5 px-4 font-mono-tabular text-stone-500">
                              {file.mimeType}
                            </td>
                            <td className="py-2.5 px-4 font-mono-tabular text-stone-500">
                              {file.createdTime
                                ? new Date(file.createdTime).toLocaleString('id-ID')
                                : '-'}
                            </td>
                            <td className="py-2.5 px-4 text-right">
                              <div className="inline-flex items-center gap-3">
                                {file.webViewLink && (
                                  <a
                                    href={file.webViewLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[#0B4F32] font-semibold hover:underline inline-flex items-center gap-1"
                                  >
                                    <span>Buka</span>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setFileToDelete(file)}
                                  className="text-red-600 hover:text-red-800 font-semibold inline-flex items-center gap-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Hapus</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: DATA PENDAFTAR SANTRI */}
          {activeTab === 'santri' && isAuthenticated && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#0B4F32]">
                  Manajemen Data Calon Santri & Tahap Kelulusan ({applicants.length} Pendaftar)
                </h3>
                {loadingApplicants && <Loader2 className="w-4 h-4 animate-spin text-[#0B4F32]" />}
              </div>

              <div className="overflow-x-auto rounded-xl border border-stone-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-stone-100 text-stone-700 border-b border-stone-200">
                      <th className="py-3 px-3 font-bold">No. PSB</th>
                      <th className="py-3 px-3 font-bold">Nama Santri</th>
                      <th className="py-3 px-3 font-bold">Jenjang</th>
                      <th className="py-3 px-3 font-bold">Tahap Timeline (1-5)</th>
                      <th className="py-3 px-3 font-bold">Status Verifikasi</th>
                      <th className="py-3 px-3 font-bold">Nilai Ujian</th>
                      <th className="py-3 px-3 font-bold">Status Kelulusan</th>
                      <th className="py-3 px-3 font-bold text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-200">
                    {applicants.map((app) => (
                      <tr key={app.id} className="hover:bg-stone-50">
                        <td className="py-2.5 px-3 font-mono-tabular font-bold text-[#0B4F32]">
                          {app.registrationNumber}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-stone-900">{app.fullName}</div>
                          <div className="text-stone-500">
                            Wali: {app.parentName} · {app.whatsapp}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-medium">
                          {app.level} ({app.gender})
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={app.currentStage}
                            onChange={(e) =>
                              handleUpdateApplicantStage(app.id, {
                                currentStage: Number(e.target.value) as 1 | 2 | 3 | 4 | 5
                              })
                            }
                            className="px-2 py-1 rounded border border-stone-300 bg-white font-semibold"
                          >
                            <option value={1}>1. Data Masuk</option>
                            <option value={2}>2. Verifikasi</option>
                            <option value={3}>3. Ujian</option>
                            <option value={4}>4. Penilaian</option>
                            <option value={5}>5. Pengumuman</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={app.verificationStatus}
                            onChange={(e) =>
                              handleUpdateApplicantStage(app.id, {
                                verificationStatus: e.target
                                  .value as SantriApplicant['verificationStatus']
                              })
                            }
                            className="px-2 py-1 rounded border border-stone-300 bg-white"
                          >
                            <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
                            <option value="Terverifikasi">Terverifikasi</option>
                            <option value="Perlu Perbaikan">Perlu Perbaikan</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-3">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={app.examScore ?? ''}
                            onChange={(e) =>
                              handleUpdateApplicantStage(app.id, {
                                examScore: e.target.value ? Number(e.target.value) : undefined
                              })
                            }
                            placeholder="-"
                            className="w-16 px-2 py-1 rounded border border-stone-300 font-mono-tabular text-center"
                          />
                        </td>
                        <td className="py-2.5 px-3">
                          <select
                            value={app.graduationStatus}
                            onChange={(e) =>
                              handleUpdateApplicantStage(app.id, {
                                graduationStatus: e.target
                                  .value as SantriApplicant['graduationStatus']
                              })
                            }
                            className="px-2 py-1 rounded border border-stone-300 bg-white font-semibold text-[#0B4F32]"
                          >
                            <option value="Belum Ditentukan">Belum Ditentukan</option>
                            <option value="Lulus Seleksi">Lulus Seleksi</option>
                            <option value="Cadangan">Cadangan</option>
                            <option value="Tidak Lulus">Tidak Lulus</option>
                          </select>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => setApplicantToDelete(app)}
                            className="text-red-600 hover:text-red-800 font-semibold"
                          >
                            Hapus
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>

        {/* Mandatory Confirmation Modal before deleting a Google Drive file */}
        {fileToDelete && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl border border-stone-200 space-y-4">
              <div className="flex items-center gap-3 text-red-700">
                <AlertTriangle className="w-6 h-6 shrink-0" />
                <h4 className="font-bold text-base">Konfirmasi Hapus Berkas Google Drive</h4>
              </div>
              <p className="text-xs text-stone-600 leading-relaxed">
                Apakah Anda yakin ingin menghapus berkas{' '}
                <strong>&quot;{fileToDelete.name}&quot;</strong> secara permanen dari repositori
                Google Drive? Tindakan ini tidak dapat dibatalkan.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFileToDelete(null)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={confirmAndDeleteDriveFile}
                  className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                >
                  Ya, Hapus dari Google Drive
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Mandatory Confirmation Modal before deleting an applicant record */}
        {applicantToDelete && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl border border-stone-200 space-y-4">
              <div className="flex items-center gap-3 text-red-700">
                <AlertTriangle className="w-6 h-6 shrink-0" />
                <h4 className="font-bold text-base">Konfirmasi Hapus Data Pendaftar</h4>
              </div>
              <p className="text-xs text-stone-600 leading-relaxed">
                Apakah Anda yakin ingin menghapus data pendaftaran santri atas nama{' '}
                <strong>{applicantToDelete.fullName}</strong> (
                {applicantToDelete.registrationNumber})?
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setApplicantToDelete(null)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={confirmAndDeleteApplicant}
                  className="px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700"
                >
                  Ya, Hapus Data
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
