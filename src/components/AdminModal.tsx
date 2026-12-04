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
  RefreshCw,
  FileText,
  CloudUpload,
  FolderOpen,
  KeyRound
} from 'lucide-react';
import { PSBConfig, SantriApplicant, UploadedDocumentMeta } from '../types';
import {
  googleSignIn,
  googleLogout,
  getAccessToken,
  getConnectedAdminEmail,
  connectWithManualAccessToken,
  ensurePSBDriveFolder,
  listPSBDriveFiles,
  uploadFileToDrive,
  syncApplicantAndDocumentsToDrive,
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
  const [syncingApplicantId, setSyncingApplicantId] = useState<string | null>(null);
  const [driveStatusMsg, setDriveStatusMsg] = useState<string | null>(null);
  const [driveErrorMsg, setDriveErrorMsg] = useState<string | null>(null);
  const [showManualTokenInput, setShowManualTokenInput] = useState(false);
  const [manualTokenValue, setManualTokenValue] = useState('');

  // Destructive / Mutating Operation Confirmation Modal State
  const [fileToDelete, setFileToDelete] = useState<DriveFileItem | null>(null);
  const [applicantToDelete, setApplicantToDelete] = useState<SantriApplicant | null>(null);

  useEffect(() => {
    setDraftConfig(config);
    if (config.driveConfig.connectedAdminEmail && !driveUserEmail) {
      setDriveUserEmail(config.driveConfig.connectedAdminEmail);
    }
  }, [config]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab, isOpen]);

  useEffect(() => {
    getAccessToken().then((t) => {
      setDriveToken(t);
      const email = getConnectedAdminEmail();
      if (email) setDriveUserEmail(email);
    });
  }, [isOpen]);

  const fetchApplicants = async (pwd: string): Promise<SantriApplicant[]> => {
    setLoadingApplicants(true);
    try {
      const list = await fetchAllApplicants(pwd);
      setApplicants(list);
      return list;
    } catch (err) {
      console.error('Failed loading applicants:', err);
      return applicants;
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
      await fetchApplicants(passwordInput.trim());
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

  /**
   * Synchronizes all applicants and their requirement documents to the specified Google Drive folder.
   */
  const syncApplicantsListToFolder = async (
    currentApplicants: SantriApplicant[],
    folderId: string,
    folderName: string,
    forceReupload = false
  ) => {
    let totalUploadedFiles = 0;
    const updatedList: SantriApplicant[] = [];

    for (const app of currentApplicants) {
      const { updatedApplicant, uploadedFilesCount } = await syncApplicantAndDocumentsToDrive(
        app,
        folderId,
        forceReupload
      );
      totalUploadedFiles += uploadedFilesCount;
      const savedApp = await updateSantriApplicant(
        app.id,
        {
          documents: updatedApplicant.documents,
          driveDossierFileId: updatedApplicant.driveDossierFileId,
          driveDossierLink: updatedApplicant.driveDossierLink
        },
        passwordInput || '2011'
      );
      updatedList.push(savedApp);
    }

    setApplicants(updatedList);
    const files = await listPSBDriveFiles(folderId);
    setDriveFiles(files);

    return {
      totalApplicants: updatedList.length,
      totalUploadedFiles,
      folderName
    };
  };

  const finalizeDriveConnection = async (email: string, accessToken: string) => {
    setDriveToken(accessToken);
    setDriveUserEmail(email);

    // 1. Automatically find or create the PSB folder in Admin's Google Drive
    const folder = await ensurePSBDriveFolder(draftConfig.driveConfig.folderName);

    // 2. Load latest applicants and automatically store their requirement documents to Google Drive
    const currentList =
      applicants.length > 0 ? applicants : await fetchApplicants(passwordInput || '2011');

    const syncSummary = await syncApplicantsListToFolder(
      currentList,
      folder.id,
      folder.name,
      false
    );

    const nowIso = new Date().toISOString();
    const updatedCfg: PSBConfig = {
      ...draftConfig,
      driveConfig: {
        ...draftConfig.driveConfig,
        folderId: folder.id,
        folderName: folder.name,
        connectedAdminEmail: email,
        lastSyncedAt: nowIso
      }
    };
    setDraftConfig(updatedCfg);
    await updatePSBConfig(updatedCfg, passwordInput || '2011');
    onConfigUpdated(updatedCfg);

    setDriveStatusMsg(
      `Alhamdulillah! Akun Google Drive Admin (${email}) berhasil terhubung ke folder "${folder.name}". Sebanyak ${syncSummary.totalUploadedFiles} berkas persyaratan & formulir dari ${syncSummary.totalApplicants} santri telah tersimpan di Google Drive.`
    );
  };

  const handleGoogleDriveLogin = async () => {
    setLoadingDrive(true);
    setDriveStatusMsg(null);
    setDriveErrorMsg(null);
    try {
      const result = await googleSignIn();
      if (result) {
        const email = result.user.email || 'Admin Google Drive';
        await finalizeDriveConnection(email, result.accessToken);
      }
    } catch (err: any) {
      setDriveErrorMsg(err.message || 'Gagal menghubungkan akun Google Drive.');
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleConnectManualToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoadingDrive(true);
    setDriveStatusMsg(null);
    setDriveErrorMsg(null);
    try {
      const res = await connectWithManualAccessToken(manualTokenValue);
      await finalizeDriveConnection(res.email, res.accessToken);
      setManualTokenValue('');
      setShowManualTokenInput(false);
    } catch (err: any) {
      setDriveErrorMsg(err.message || 'Access Token tidak valid.');
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleRefreshDriveFiles = async () => {
    setLoadingDrive(true);
    setDriveStatusMsg(null);
    setDriveErrorMsg(null);
    try {
      const folder = await ensurePSBDriveFolder(draftConfig.driveConfig.folderName);
      if (folder.id !== draftConfig.driveConfig.folderId) {
        const updatedCfg: PSBConfig = {
          ...draftConfig,
          driveConfig: {
            ...draftConfig.driveConfig,
            folderId: folder.id,
            folderName: folder.name
          }
        };
        setDraftConfig(updatedCfg);
        await updatePSBConfig(updatedCfg, passwordInput || '2011');
        onConfigUpdated(updatedCfg);
      }
      const files = await listPSBDriveFiles(folder.id);
      setDriveFiles(files);
      setDriveStatusMsg(`Memuat ${files.length} berkas dari folder Google Drive "${folder.name}".`);
    } catch (err: any) {
      if (err.message === 'NEEDS_AUTH') {
        setDriveToken(null);
      } else {
        setDriveErrorMsg(err.message || 'Gagal memuat daftar berkas Google Drive.');
      }
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleSyncAllApplicantsToDrive = async (forceReupload = false) => {
    setLoadingDrive(true);
    setDriveStatusMsg(null);
    setDriveErrorMsg(null);
    try {
      const folder = await ensurePSBDriveFolder(draftConfig.driveConfig.folderName);
      const currentList =
        applicants.length > 0 ? applicants : await fetchApplicants(passwordInput || '2011');

      const summary = await syncApplicantsListToFolder(
        currentList,
        folder.id,
        folder.name,
        forceReupload
      );

      const updatedCfg: PSBConfig = {
        ...draftConfig,
        driveConfig: {
          ...draftConfig.driveConfig,
          folderId: folder.id,
          folderName: folder.name,
          lastSyncedAt: new Date().toISOString()
        }
      };
      setDraftConfig(updatedCfg);
      await updatePSBConfig(updatedCfg, passwordInput || '2011');
      onConfigUpdated(updatedCfg);

      setDriveStatusMsg(
        `Alhamdulillah! Berhasil menyimpan ${summary.totalUploadedFiles} berkas persyaratan (Pas Foto, KK, Akta, KTP, Rapor) & arsip formulir dari ${summary.totalApplicants} santri ke folder Google Drive "${folder.name}".`
      );
    } catch (err: any) {
      if (err.message === 'NEEDS_AUTH') {
        setDriveToken(null);
        setDriveErrorMsg('Sesi Google Drive belum aktif. Silakan klik tombol Sign in with Google terlebih dahulu.');
      } else {
        setDriveErrorMsg(err.message || 'Gagal menyinkronkan berkas ke Google Drive.');
      }
    } finally {
      setLoadingDrive(false);
    }
  };

  const handleSyncSingleApplicantToDrive = async (applicant: SantriApplicant) => {
    setSyncingApplicantId(applicant.id);
    setDriveStatusMsg(null);
    setDriveErrorMsg(null);
    try {
      const folder = await ensurePSBDriveFolder(draftConfig.driveConfig.folderName);
      const { updatedApplicant, uploadedFilesCount } = await syncApplicantAndDocumentsToDrive(
        applicant,
        folder.id,
        true
      );
      const saved = await updateSantriApplicant(
        applicant.id,
        {
          documents: updatedApplicant.documents,
          driveDossierFileId: updatedApplicant.driveDossierFileId,
          driveDossierLink: updatedApplicant.driveDossierLink
        },
        passwordInput || '2011'
      );
      setApplicants((prev) => prev.map((a) => (a.id === applicant.id ? saved : a)));

      const files = await listPSBDriveFiles(folder.id);
      setDriveFiles(files);
      setDriveStatusMsg(
        `Berhasil menyimpan ${uploadedFilesCount} berkas milik ${applicant.fullName} (${applicant.registrationNumber}) ke folder Google Drive "${folder.name}".`
      );
    } catch (err: any) {
      if (err.message === 'NEEDS_AUTH') {
        setDriveToken(null);
        setDriveErrorMsg('Silakan hubungkan akun Google Drive Admin terlebih dahulu.');
      } else {
        setDriveErrorMsg(err.message || 'Gagal mengunggah berkas santri ke Google Drive.');
      }
    } finally {
      setSyncingApplicantId(null);
    }
  };

  /**
   * Allows the Admin to directly upload a file from their device into the Google Drive repository folder,
   * optionally attaching it to a specific santri's documents list.
   */
  const handleManualDriveUpload = async (
    fileList: FileList | null,
    targetApplicant?: SantriApplicant,
    docType: UploadedDocumentMeta['docType'] = 'lainnya'
  ) => {
    if (!fileList || fileList.length === 0) return;
    const file = fileList[0];

    setLoadingDrive(true);
    setDriveStatusMsg(null);
    setDriveErrorMsg(null);
    try {
      const folder = await ensurePSBDriveFolder(draftConfig.driveConfig.folderName);
      const customFileName = targetApplicant
        ? `${targetApplicant.registrationNumber}_${targetApplicant.fullName.replace(/[^a-zA-Z0-9_-]/g, '_')}_${docType.toUpperCase()}_${file.name}`
        : file.name;

      const uploaded = await uploadFileToDrive(file, folder.id, customFileName);
      const viewLink =
        uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`;

      if (targetApplicant) {
        const newDoc: UploadedDocumentMeta = {
          docType,
          label: `Berkas ${docType.toUpperCase()} (${file.name})`,
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type || 'application/octet-stream',
          driveFileId: uploaded.id,
          driveWebViewLink: viewLink,
          uploadedAt: new Date().toISOString()
        };
        const updatedDocs = [...(targetApplicant.documents || []), newDoc];
        const saved = await updateSantriApplicant(
          targetApplicant.id,
          { documents: updatedDocs },
          passwordInput || '2011'
        );
        setApplicants((prev) =>
          prev.map((a) => (a.id === targetApplicant.id ? saved : a))
        );
      }

      const files = await listPSBDriveFiles(folder.id);
      setDriveFiles(files);
      setDriveStatusMsg(
        `Berkas "${customFileName}" berhasil disimpan ke folder Google Drive "${folder.name}".`
      );
    } catch (err: any) {
      if (err.message === 'NEEDS_AUTH') {
        setDriveToken(null);
        setDriveErrorMsg('Silakan hubungkan akun Google Drive Admin terlebih dahulu.');
      } else {
        setDriveErrorMsg(err.message || 'Gagal mengunggah berkas ke Google Drive.');
      }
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
      setDriveErrorMsg(err.message || 'Gagal menghapus berkas dari Google Drive.');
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
                Akses Terautentikasi · Integrasi Google Drive Panitia PSB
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
                  fetchApplicants(passwordInput || '2011');
                  if (driveToken) handleRefreshDriveFiles();
                }}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
                  activeTab === 'drive'
                    ? 'bg-[#0B4F32] text-white shadow-xs'
                    : 'bg-white text-stone-700 border border-stone-200 hover:border-[#0B4F32]'
                }`}
              >
                <HardDrive className="w-3.5 h-3.5" />
                <span>2. Koneksi Akun Google Drive Panitia PSB</span>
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
                        placeholder="https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png"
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

          {/* TAB 2: KONEKSI AKUN GOOGLE DRIVE PANITIA PSB */}
          {activeTab === 'drive' && isAuthenticated && (
            <div className="space-y-6">
              {/* Primary Connection Card */}
              <div className="p-5 rounded-xl bg-[#F6F5F0] border-2 border-[#0B4F32]/25 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="text-base font-extrabold text-[#0B4F32]">
                        Koneksi Akun Google Drive Panitia PSB
                      </h3>
                      <span
                        className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
                          driveToken
                            ? 'bg-emerald-100 text-[#0B4F32] border border-emerald-300'
                            : 'bg-amber-100 text-amber-800 border border-amber-300'
                        }`}
                      >
                        {driveToken ? '● Terhubung & Aktif' : '○ Belum Terhubung'}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 max-w-2xl leading-relaxed">
                      Hubungkan akun Google Drive Admin untuk menyimpan berkas persyaratan santri
                      (Pas Foto, Kartu Keluarga, Akta Kelahiran, KTP Orang Tua/Wali, Rapor Terakhir)
                      dan arsip formulir pendaftaran secara otomatis dengan izin pengguna.
                    </p>

                    {(driveUserEmail || draftConfig.driveConfig.folderId) && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs">
                        {driveUserEmail && (
                          <span className="font-semibold text-[#0B4F32]">
                            Akun Admin: <strong>{driveUserEmail}</strong>
                          </span>
                        )}
                        <span className="text-stone-600">
                          Folder Repositori:{' '}
                          <strong className="font-mono-tabular text-[#0B4F32]">
                            {draftConfig.driveConfig.folderName}
                          </strong>
                        </span>
                        {draftConfig.driveConfig.folderId && (
                          <a
                            href={`https://drive.google.com/drive/folders/${draftConfig.driveConfig.folderId}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-[#0B4F32] underline hover:text-[#06301E]"
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                            <span>Buka Folder di Google Drive</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Connection & Sync Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {!driveToken ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <GoogleSignInButton
                          onClick={handleGoogleDriveLogin}
                          disabled={loadingDrive}
                          label={loadingDrive ? 'Menghubungkan...' : 'Sign in with Google'}
                        />
                        <button
                          type="button"
                          onClick={() => setShowManualTokenInput((prev) => !prev)}
                          className="px-3 py-2 rounded-lg bg-white border border-stone-300 text-xs font-semibold text-stone-700 hover:border-[#0B4F32] flex items-center gap-1.5"
                          title="Gunakan Access Token jika popup login diblokir browser"
                        >
                          <KeyRound className="w-3.5 h-3.5 text-[#0B4F32]" />
                          <span>Opsi Token</span>
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSyncAllApplicantsToDrive(false)}
                          disabled={loadingDrive}
                          className="px-4 py-2 rounded-lg bg-[#0B4F32] text-white text-xs font-semibold hover:bg-[#083b25] flex items-center gap-1.5 shadow-2xs cursor-pointer"
                        >
                          {loadingDrive ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <FolderSync className="w-4 h-4 text-[#E5C158]" />
                          )}
                          <span>Simpan Semua Berkas Santri ke Drive</span>
                        </button>

                        <label className="cursor-pointer px-3.5 py-2 rounded-lg bg-white border border-[#0B4F32] text-[#0B4F32] hover:bg-emerald-50 text-xs font-semibold flex items-center gap-1.5">
                          <CloudUpload className="w-3.5 h-3.5" />
                          <span>Unggah Berkas ke Drive</span>
                          <input
                            type="file"
                            className="hidden"
                            onChange={(e) => {
                              handleManualDriveUpload(e.target.files);
                              e.target.value = '';
                            }}
                          />
                        </label>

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
                            setDriveStatusMsg('Koneksi akun Google Drive Admin telah diputuskan.');
                          }}
                          className="px-3 py-2 rounded-lg border border-red-200 bg-red-50 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          Putuskan Akun
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Folder Name Configuration Bar */}
                <div className="pt-3 border-t border-stone-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-xs font-bold text-[#0B4F32]">
                      Nama Folder Penyimpanan di Google Drive Admin:
                    </label>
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
                      placeholder="PSB_Trubus_Iman_2027_2028"
                      className="px-3 py-1.5 text-xs font-mono-tabular rounded-lg bg-white border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                    />
                    {driveToken && (
                      <button
                        type="button"
                        onClick={handleRefreshDriveFiles}
                        disabled={loadingDrive}
                        className="px-3 py-1.5 rounded-lg bg-[#0B4F32] text-white text-xs font-semibold hover:bg-[#083b25]"
                      >
                        Terapkan Folder
                      </button>
                    )}
                  </div>
                  {draftConfig.driveConfig.lastSyncedAt && (
                    <span className="text-[11px] text-stone-500">
                      Sinkronisasi Terakhir:{' '}
                      {new Date(draftConfig.driveConfig.lastSyncedAt).toLocaleString('id-ID')}
                    </span>
                  )}
                </div>

                {/* Optional Manual OAuth Access Token Input (if popup is blocked in embedded iframe) */}
                {showManualTokenInput && !driveToken && (
                  <form
                    onSubmit={handleConnectManualToken}
                    className="p-3.5 rounded-xl bg-white border border-stone-200 space-y-2"
                  >
                    <div className="text-xs font-bold text-[#0B4F32]">
                      Hubungkan dengan Access Token OAuth Google Drive (Alternatif jika Popup Diblokir)
                    </div>
                    <p className="text-[11px] text-stone-500">
                      Jika browser Anda memblokir jendela popup login Google, Anda dapat memasukkan
                      OAuth 2.0 Access Token (dengan scope <code>drive.file</code>) secara langsung:
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={manualTokenValue}
                        onChange={(e) => setManualTokenValue(e.target.value)}
                        placeholder="ya29.a0..."
                        className="flex-1 px-3 py-1.5 text-xs font-mono-tabular rounded-lg border border-stone-300"
                      />
                      <button
                        type="submit"
                        disabled={loadingDrive}
                        className="px-4 py-1.5 rounded-lg bg-[#0B4F32] text-white text-xs font-semibold hover:bg-[#083b25]"
                      >
                        Hubungkan Token
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {/* Status & Error Alerts */}
              {driveStatusMsg && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-xs font-semibold text-[#0B4F32] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{driveStatusMsg}</span>
                </div>
              )}

              {driveErrorMsg && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{driveErrorMsg}</span>
                </div>
              )}

              {/* Section 1: Per-Santri Document Storage & Sync Table */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-[#0B4F32]">
                      A. Penyimpanan Berkas Persyaratan Santri ke Google Drive ({applicants.length} Santri)
                    </h4>
                    <p className="text-xs text-stone-500">
                      Setiap berkas persyaratan yang diunggah calon santri (Pas Foto, KK, Akta, KTP Wali, Rapor) dapat langsung disimpan dan dibuka di Google Drive Admin.
                    </p>
                  </div>
                  {driveToken && (
                    <button
                      type="button"
                      onClick={() => handleSyncAllApplicantsToDrive(true)}
                      disabled={loadingDrive}
                      className="px-3.5 py-1.5 rounded-lg bg-white border border-[#0B4F32] text-[#0B4F32] hover:bg-emerald-50 text-xs font-semibold flex items-center gap-1.5"
                    >
                      <FolderSync className="w-3.5 h-3.5" />
                      <span>Unggah Ulang Semua Berkas ke Drive</span>
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto rounded-xl border border-stone-200">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-stone-100 text-stone-700 border-b border-stone-200">
                        <th className="py-2.5 px-3.5 font-bold">No. PSB & Nama Santri</th>
                        <th className="py-2.5 px-3.5 font-bold">
                          Berkas Persyaratan Santri (Status Google Drive)
                        </th>
                        <th className="py-2.5 px-3.5 font-bold">Arsip Formulir</th>
                        <th className="py-2.5 px-3.5 font-bold text-right">Simpan ke Google Drive</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-stone-200">
                      {applicants.map((app) => {
                        const isSyncingThis = syncingApplicantId === app.id;
                        const syncedDocsCount = (app.documents || []).filter(
                          (d) => Boolean(d.driveFileId || d.driveWebViewLink)
                        ).length;

                        return (
                          <tr key={app.id} className="hover:bg-stone-50">
                            <td className="py-3 px-3.5 align-top">
                              <div className="font-mono-tabular font-bold text-[#0B4F32]">
                                {app.registrationNumber}
                              </div>
                              <div className="font-bold text-stone-900">{app.fullName}</div>
                              <div className="text-[11px] text-stone-500">
                                {app.level} ({app.gender})
                              </div>
                            </td>

                            <td className="py-3 px-3.5 align-top">
                              <div className="space-y-1.5">
                                <div className="text-[11px] font-semibold text-stone-600">
                                  Tersimpan di Drive: {syncedDocsCount} / {(app.documents || []).length} berkas
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {(app.documents || []).map((doc, idx) => (
                                    <div
                                      key={idx}
                                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] ${
                                        doc.driveWebViewLink
                                          ? 'bg-emerald-50 border-emerald-300 text-[#0B4F32]'
                                          : 'bg-stone-50 border-stone-200 text-stone-700'
                                      }`}
                                    >
                                      <FileText className="w-3 h-3 shrink-0" />
                                      <span className="font-semibold">{doc.label}</span>
                                      {doc.driveWebViewLink ? (
                                        <a
                                          href={doc.driveWebViewLink}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="underline font-bold inline-flex items-center gap-0.5 ml-1"
                                        >
                                          <span>Drive</span>
                                          <ExternalLink className="w-2.5 h-2.5" />
                                        </a>
                                      ) : (
                                        <span className="text-amber-700 font-medium">
                                          (Belum disinkron)
                                        </span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              </div>
                            </td>

                            <td className="py-3 px-3.5 align-top">
                              {app.driveDossierLink ? (
                                <a
                                  href={app.driveDossierLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[#0B4F32] font-bold hover:underline"
                                >
                                  <span>Formulir JSON</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              ) : (
                                <span className="text-stone-400">Belum tersimpan</span>
                              )}
                            </td>

                            <td className="py-3 px-3.5 align-top text-right">
                              <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                                {driveToken ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleSyncSingleApplicantToDrive(app)}
                                      disabled={isSyncingThis || loadingDrive}
                                      className="px-3 py-1.5 rounded-lg bg-[#0B4F32] text-white text-xs font-semibold hover:bg-[#083b25] inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      {isSyncingThis ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <CloudUpload className="w-3.5 h-3.5 text-[#E5C158]" />
                                      )}
                                      <span>Simpan Berkas ke Drive</span>
                                    </button>
                                    <label
                                      className="cursor-pointer px-2.5 py-1.5 rounded-lg bg-white border border-stone-300 hover:border-[#0B4F32] text-[#0B4F32] text-xs font-semibold inline-flex items-center gap-1"
                                      title="Unggah berkas persyaratan tambahan untuk santri ini langsung ke Google Drive"
                                    >
                                      <Upload className="w-3 h-3" />
                                      <span>+ Berkas</span>
                                      <input
                                        type="file"
                                        className="hidden"
                                        onChange={(e) => {
                                          handleManualDriveUpload(e.target.files, app, 'lainnya');
                                          e.target.value = '';
                                        }}
                                      />
                                    </label>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={handleGoogleDriveLogin}
                                    disabled={loadingDrive}
                                    className="px-3 py-1.5 rounded-lg bg-[#C59B27] text-[#06301E] text-xs font-bold hover:bg-[#b0891e]"
                                  >
                                    Hubungkan Drive Dulu
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Section 2: Raw Drive Files List inside Repository Folder */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-[#0B4F32]">
                    B. Daftar Berkas di Dalam Folder Google Drive Admin ({driveFiles.length} File)
                  </h4>
                </div>

                {!driveToken ? (
                  <div className="p-8 rounded-xl border border-dashed border-stone-300 text-center text-xs text-stone-500">
                    Silakan klik tombol <strong>Sign in with Google</strong> di atas untuk
                    menghubungkan akun Google Drive Admin dan menyimpan seluruh berkas persyaratan
                    santri.
                  </div>
                ) : driveFiles.length === 0 ? (
                  <div className="p-8 rounded-xl border border-dashed border-stone-300 text-center text-xs text-stone-500">
                    Folder Google Drive masih kosong. Klik tombol{' '}
                    <strong>Simpan Semua Berkas Santri ke Drive</strong> untuk mengunggah seluruh
                    berkas persyaratan dan arsip pendaftar.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-stone-200">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-stone-100 text-stone-700 border-b border-stone-200">
                          <th className="py-2.5 px-4 font-bold">Nama Berkas di Google Drive</th>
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
                                    <span>Buka di Drive</span>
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
