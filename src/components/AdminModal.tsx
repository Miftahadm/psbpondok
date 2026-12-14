import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Lock,
  ShieldCheck,
  Save,
  Users,
  Calendar,
  FileText,
  Trash2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  ExternalLink,
  Plus,
  Upload,
  Edit3,
  Globe,
  MapPin,
  Share2,
  Megaphone,
  ListChecks,
  FileDown,
  Image as ImageIcon,
  MessageCircle,
  Clock,
  Search,
  Filter,
  Send,
  Settings,
  FileSpreadsheet,
  ChevronLeft,
  ChevronRight,
  Database,
  Download,
  RefreshCw,
  History,
  GitBranch,
  BarChart3,
  Award,
  Shirt,
  LogOut,
  UserCheck
} from 'lucide-react';
import {
  AnnouncementCardData,
  FormConfig,
  PersistenceMetaSummary,
  PSBConfig,
  RequiredDocumentConfig,
  SantriApplicant,
  SocialLinksConfig,
  StaffRole,
  StaffSessionInfo,
  TimelineStage,
  WebVersionCategory,
  WebVersionEntry,
  WhatsAppApiPublicConfig,
  WhatsAppAutoEventsConfig,
  WhatsAppProviderMode,
  WhatsAppQueueItem
} from '../types';
import {
  verifyStaffLogin,
  getAdminSessionInfo,
  clearAdminSession,
  fetchPSBConfigBundle,
  updatePSBConfigWithStatus,
  fetchAllApplicants,
  updateSantriApplicant,
  removeSantriApplicant,
  registerSantriApplicant,
  syncFullStateToCloud,
  DEFAULT_ADMIN_PIN,
  DEFAULT_PSB_CONFIG,
  fetchWhatsAppConfig,
  saveWhatsAppConfig,
  fetchWhatsAppQueue,
  enqueueWhatsAppBroadcast,
  processWhatsAppQueue,
  markApplicantWhatsAppSent,
  deleteWhatsAppQueueItem,
  fetchPersistenceMeta,
  exportFullDatabaseBackup,
  restoreFullDatabaseBackup,
  fetchWebVersions,
  addWebVersionEntry,
  deleteWebVersionEntry,
  diagnoseSupabaseCrossDeviceSync,
  SupabaseDiagnoseSummary
} from '../services/psbApiService';
import {
  DEFAULT_SUPABASE_BUCKET,
  isCloudSupabaseConfigured,
  SUPABASE_ADMIN_ACCOUNT,
  uploadFileToSupabase
} from '../services/supabaseStorageService';
import {
  PRIMARY_ADMIN_EMAIL,
  signInFirebaseAdminWithGoogle,
  signOutFirebaseUser,
  subscribeFirebaseAuthState
} from '../firebase';
import {
  canCurrentUserWriteAdminFirestore,
  saveFirestorePortalConfig,
  subscribeToFirestoreApplicants,
  syncAllAdminStateToFirestore
} from '../services/firestoreSyncService';
import { subscribeToRealtimeSync } from '../services/realtimeSyncService';
import {
  downloadGraduationLetterPdf,
  downloadAgreementStatementPdf,
  downloadCompleteDossierPdf,
  downloadBothRegistrationJpegs,
  buildGraduationWhatsAppUrl,
  downloadBulkApplicantsExcel,
  downloadBulkApplicantsPdf
} from '../services/documentGeneratorService';
import {
  toWitaDateTimeLocal,
  fromWitaDateTimeLocal,
  getRegistrationCountdownState,
  getScheduleAccessTermsSummary,
  syncConfigWithScheduleDates
} from '../utils/registrationSchedule';
import { AdminAnalyticsTab } from './admin/AdminAnalyticsTab';
import { AdminSelectionTab } from './admin/AdminSelectionTab';
import { AdminReRegistrationTab } from './admin/AdminReRegistrationTab';
import { AdminStaffAuditTab } from './admin/AdminStaffAuditTab';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: PSBConfig;
  persistenceMeta?: PersistenceMetaSummary;
  onConfigUpdated: (newConfig: PSBConfig) => void;
  onPersistenceMetaUpdated?: (meta: PersistenceMetaSummary) => void;
}

export const AdminModal: React.FC<AdminModalProps> = ({
  isOpen,
  onClose,
  config,
  persistenceMeta,
  onConfigUpdated,
  onPersistenceMetaUpdated
}) => {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [authMode, setAuthMode] = useState<'pin' | 'staff'>('pin');
  const [staffUsername, setStaffUsername] = useState('');
  const [sessionInfo, setSessionInfo] = useState<StaffSessionInfo | null>(() =>
    getAdminSessionInfo()
  );

  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [activeTab, setActiveTab] = useState<
    | 'analytics'
    | 'identitas'
    | 'pengumuman'
    | 'formulir'
    | 'profil_maps'
    | 'applicants'
    | 'selection'
    | 'reregistration'
    | 'staff_audit'
    | 'versi_web'
  >('analytics');

  const [draftConfig, setDraftConfig] = useState<PSBConfig>(config);
  const [autoSyncScheduleInfo, setAutoSyncScheduleInfo] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{
    type: 'success' | 'warning' | 'error';
    text: string;
  } | null>(null);

  const [applicants, setApplicants] = useState<SantriApplicant[]>([]);
  const [loadingApplicants, setLoadingApplicants] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  // Search, Filter, Pagination & Bulk Export state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterLevel, setFilterLevel] = useState('ALL');
  const [filterGender, setFilterGender] = useState('ALL');
  const [filterStage, setFilterStage] = useState('ALL');
  const [filterGraduation, setFilterGraduation] = useState('ALL');
  const [filterAdm300, setFilterAdm300] = useState('ALL');
  const [filterWaStatus, setFilterWaStatus] = useState('ALL');
  const [filterDocCompleteness, setFilterDocCompleteness] = useState<
    'ALL' | 'INCOMPLETE' | 'COMPLETE'
  >('ALL');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedApplicantIds, setSelectedApplicantIds] = useState<string[]>([]);
  const [exportingBulkPdf, setExportingBulkPdf] = useState(false);

  // WhatsApp Official API & Queue state
  const [showWaQueuePanel, setShowWaQueuePanel] = useState(false);
  const [showWaConfigForm, setShowWaConfigForm] = useState(false);
  const [waConfig, setWaConfig] = useState<WhatsAppApiPublicConfig>({
    providerMode: 'manual_wa_me',
    apiUrl: '',
    phoneNumberId: '',
    senderName: 'Panitia PSB Trubus Iman',
    hasApiToken: false,
    autoEvents: {
      onRegister: true,
      onDocRevision: true,
      onAdm300Verified: true,
      onGraduated: true,
      onReRegVerified: true
    }
  });
  const [waTokenInput, setWaTokenInput] = useState('');
  const [waQueue, setWaQueue] = useState<WhatsAppQueueItem[]>([]);
  const [waTemplate, setWaTemplate] = useState('Pengumuman Kelulusan & BSI-VA');
  const [waCustomMessage, setWaCustomMessage] = useState('');
  const [waBusy, setWaBusy] = useState(false);
  const [waNotice, setWaNotice] = useState<string | null>(null);

  // Add / Edit Santri Modal state inside Tab 6
  const [showSantriForm, setShowSantriForm] = useState(false);
  const [editingSantriId, setEditingSantriId] = useState<string | null>(null);
  const [santriForm, setSantriForm] = useState({
    fullName: '',
    nik: '',
    nisn: '',
    gender: 'Putra' as 'Putra' | 'Putri',
    level: 'MTs',
    targetClass: '',
    birthPlace: '',
    birthDate: '',
    parentName: '',
    whatsapp: '',
    email: '',
    address: '',
    city: '',
    province: '',
    previousSchool: '',
    previousSchoolNpsn: '',
    previousSchoolAddress: '',
    fatherName: '',
    fatherBirthPlace: '',
    fatherBirthDate: '',
    fatherProfession: '',
    fatherEducation: '',
    fatherIncome: '',
    motherName: '',
    motherBirthPlace: '',
    motherBirthDate: '',
    motherProfession: '',
    motherEducation: '',
    motherIncome: '',
    organization: 'Tidak Ada',
    angketTujuan: '',
    angketKemauan: '',
    angketPernahPondok: '',
    angketPernahUjian: '',
    angketSaudara: '',
    angketPenanggungJawab: '',
    angketPenyakitDahulu: '',
    angketPenyakitMenular: '',
    angketBelumDiterima: '',
    healthPenyakitTertentu: 'Tidak',
    healthRawatInap: 'Tidak',
    healthRawatInapKapan: '-',
    healthDiagnosa: '-',
    healthOperasi: 'Tidak',
    healthAlergi: 'Tidak',
    healthKulit: 'Tidak',
    healthEpilepsi: 'Tidak',
    healthPengobatan: 'Tidak',
    healthObatRutin: 'Tidak',
    healthRiwayatMenular: 'Tidak',
    healthPenyakitBawaan: 'Tidak',
    healthGigi: 'Tidak',
    bsiVaNumber: ''
  });
  const [savingSantri, setSavingSantri] = useState(false);

  // Helper state for new Education Level input in Tab 3
  const [newLevelInput, setNewLevelInput] = useState('');

  // Helper state for Google Maps location query generator in Tab 5
  const [mapsSearchQuery, setMapsSearchQuery] = useState(
    'Pondok Pesantren Trubus Iman Paser Kalimantan Timur'
  );

  // Ketahanan Data & Backup Database state
  const [backupMeta, setBackupMeta] = useState<PersistenceMetaSummary | undefined>(persistenceMeta);
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupNotice, setBackupNotice] = useState<string | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [diagnosingSupabase, setDiagnosingSupabase] = useState(false);
  const [supabaseDiagnose, setSupabaseDiagnose] = useState<SupabaseDiagnoseSummary | null>(null);
  const [syncingCloud, setSyncingCloud] = useState(false);

  // Firebase Firestore Cloud Online Auth state
  const [firebaseCloudReady, setFirebaseCloudReady] = useState(false);
  const [firebaseCloudEmail, setFirebaseCloudEmail] = useState<string | null>(null);
  const [connectingFirebaseCloud, setConnectingFirebaseCloud] = useState(false);
  const [firebaseCloudError, setFirebaseCloudError] = useState<string | null>(null);

  const lastAppliedConfigRef = useRef<PSBConfig>(config);
  const wasUnlockedOpenRef = useRef<boolean>(false);

  // Versi Web & Log Pembaruan state
  const [webVersions, setWebVersions] = useState<WebVersionEntry[]>([]);
  const [currentWebVersion, setCurrentWebVersion] = useState<string>(
    persistenceMeta?.currentWebVersion || 'v2027.9.2'
  );
  const [serverBuildFp, setServerBuildFp] = useState<string>('auto');
  const [loadingVersions, setLoadingVersions] = useState(false);
  const [versionFilterCategory, setVersionFilterCategory] = useState<string>('ALL');
  const [versionSearch, setVersionSearch] = useState('');
  const [showNewVersionForm, setShowNewVersionForm] = useState(false);
  const [newVerTag, setNewVerTag] = useState('');
  const [newVerTitle, setNewVerTitle] = useState('');
  const [newVerCategory, setNewVerCategory] = useState<WebVersionCategory>('Pembaruan Fitur');
  const [newVerSummary, setNewVerSummary] = useState('');
  const [newVerChangesText, setNewVerChangesText] = useState('');
  const [savingVersion, setSavingVersion] = useState(false);
  const [versionNotice, setVersionNotice] = useState<string | null>(null);
  const [staffAuditRefreshTick, setStaffAuditRefreshTick] = useState(0);

  useEffect(() => {
    setBackupMeta(persistenceMeta);
  }, [persistenceMeta]);

  useEffect(() => {
    const unsub = subscribeFirebaseAuthState(({ user }) => {
      setFirebaseCloudEmail(user?.email || null);
      if (!user) {
        setFirebaseCloudReady(false);
        return;
      }
      void canCurrentUserWriteAdminFirestore().then((ok) => {
        setFirebaseCloudReady(ok);
        if (!ok && user.email) {
          setFirebaseCloudError(
            `Akun ${user.email} belum terdaftar sebagai Admin Cloud. Gunakan akun Google ${PRIMARY_ADMIN_EMAIL}.`
          );
        } else {
          setFirebaseCloudError(null);
        }
      });
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    const isNowUnlockedOpen = Boolean(isOpen && isUnlocked);
    const justOpenedOrUnlocked = isNowUnlockedOpen && !wasUnlockedOpenRef.current;
    wasUnlockedOpenRef.current = isNowUnlockedOpen;

    let hasUnsavedLocalEdits = false;
    try {
      hasUnsavedLocalEdits =
        isNowUnlockedOpen &&
        JSON.stringify(draftConfig) !== JSON.stringify(lastAppliedConfigRef.current);
    } catch {
      hasUnsavedLocalEdits = false;
    }

    if (hasUnsavedLocalEdits && !justOpenedOrUnlocked) {
      return;
    }

    const normalizedIncoming: PSBConfig = {
      ...config,
      socialLinks: {
        ...DEFAULT_PSB_CONFIG.socialLinks!,
        ...(config.socialLinks || {})
      },
      formConfig: {
        ...DEFAULT_PSB_CONFIG.formConfig!,
        ...(config.formConfig || {}),
        availableLevels:
          config.formConfig?.availableLevels && config.formConfig.availableLevels.length > 0
            ? config.formConfig.availableLevels
            : DEFAULT_PSB_CONFIG.formConfig!.availableLevels,
        requiredDocuments:
          config.formConfig?.requiredDocuments &&
          config.formConfig.requiredDocuments.length > 0
            ? config.formConfig.requiredDocuments
            : DEFAULT_PSB_CONFIG.formConfig!.requiredDocuments
      }
    };
    lastAppliedConfigRef.current = normalizedIncoming;
    setDraftConfig(normalizedIncoming);
  }, [config, isOpen, isUnlocked]);

  useEffect(() => {
    if (!isUnlocked) return;
    if (activeTab === 'identitas') {
      fetchPersistenceMeta(passwordInput || DEFAULT_ADMIN_PIN).then((meta) => {
        if (meta) {
          setBackupMeta(meta);
          if (meta.currentWebVersion) setCurrentWebVersion(meta.currentWebVersion);
          onPersistenceMetaUpdated?.(meta);
        }
      });
    }
    if (
      ['analytics', 'applicants', 'selection', 'reregistration'].includes(activeTab)
    ) {
      loadApplicants();
    }
    if (activeTab === 'applicants') {
      loadWhatsAppState();
    }
    if (activeTab === 'versi_web') {
      loadWebVersions();
    }
  }, [isUnlocked, activeTab]);

  useEffect(() => {
    if (!isOpen || !isUnlocked) return;

    fetchPSBConfigBundle()
      .then((bundle) => {
        onConfigUpdated(bundle.config);
        if (bundle.persistenceMeta) {
          setBackupMeta(bundle.persistenceMeta);
          onPersistenceMetaUpdated?.(bundle.persistenceMeta);
        }
      })
      .catch(() => {
        // ignore offline fallback
      });

    void loadWebVersions();

    const unsubscribe = subscribeToRealtimeSync((event) => {
      if (event.scope === 'applicants' || event.scope === 'all') {
        void loadApplicants(true);
        setStaffAuditRefreshTick((n) => n + 1);
      }
      if (event.scope === 'config' || event.scope === 'all') {
        fetchPSBConfigBundle()
          .then((bundle) => {
            onConfigUpdated(bundle.config);
            if (bundle.persistenceMeta) {
              setBackupMeta(bundle.persistenceMeta);
              onPersistenceMetaUpdated?.(bundle.persistenceMeta);
            }
          })
          .catch(() => {});
        setStaffAuditRefreshTick((n) => n + 1);
      }
      if (event.scope === 'versions' || event.scope === 'all') {
        void loadWebVersions();
      }
      if (event.scope === 'wa' || event.scope === 'all') {
        void loadWhatsAppState();
      }
      if (event.scope === 'staff') {
        setStaffAuditRefreshTick((n) => n + 1);
      }
    });

    return () => {
      unsubscribe();
    };
  }, [isOpen, isUnlocked]);

  useEffect(() => {
    if (!isOpen || !isUnlocked || !firebaseCloudReady) return;
    const unsubApps = subscribeToFirestoreApplicants(() => {
      void loadApplicants(true);
    });
    return () => {
      unsubApps();
    };
  }, [isOpen, isUnlocked, firebaseCloudReady]);

  useEffect(() => {
    setCurrentPage(1);
  }, [
    searchQuery,
    filterLevel,
    filterGender,
    filterStage,
    filterGraduation,
    filterAdm300,
    filterWaStatus,
    filterDocCompleteness,
    pageSize
  ]);

  if (!isOpen) return null;

  const loadApplicants = async (silent = false) => {
    if (!silent) setLoadingApplicants(true);
    try {
      const list = await fetchAllApplicants(passwordInput || DEFAULT_ADMIN_PIN);
      setApplicants(list);
    } catch {
      // ignore
    } finally {
      if (!silent) setLoadingApplicants(false);
    }
  };

  const loadWhatsAppState = async () => {
    try {
      const [cfgRes, queueRes] = await Promise.all([
        fetchWhatsAppConfig(passwordInput || DEFAULT_ADMIN_PIN),
        fetchWhatsAppQueue(passwordInput || DEFAULT_ADMIN_PIN)
      ]);
      setWaConfig(cfgRes);
      setWaQueue(queueRes);
    } catch {
      // ignore
    }
  };

  const getDefaultTabForRole = (role: StaffRole) => {
    if (role === 'penguji') return 'selection' as const;
    if (role === 'bendahara') return 'reregistration' as const;
    if (role === 'verifikator') return 'applicants' as const;
    return 'analytics' as const;
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifying(true);
    setAuthError(null);
    try {
      const res = await verifyStaffLogin(
        passwordInput,
        authMode === 'staff' ? staffUsername : undefined
      );
      if (res.authenticated && res.session) {
        setSessionInfo(res.session);
        setIsUnlocked(true);
        setActiveTab(getDefaultTabForRole(res.session.role));
      } else {
        setAuthError(
          res.error || 'Kode otorisasi atau akun staf tidak valid. Silakan periksa kembali.'
        );
      }
    } catch (err: any) {
      setAuthError(err.message || 'Gagal memverifikasi otorisasi masuk.');
    } finally {
      setVerifying(false);
    }
  };

  const handleLogout = () => {
    clearAdminSession();
    setSessionInfo(null);
    setIsUnlocked(false);
    setPasswordInput('');
    setStaffUsername('');
    setAuthError(null);
  };

  const handleConnectFirebaseCloud = async (alsoSaveConfig = true) => {
    setConnectingFirebaseCloud(true);
    setFirebaseCloudError(null);
    try {
      const user = await signInFirebaseAdminWithGoogle();
      setFirebaseCloudEmail(user?.email || null);
      const allowed = await canCurrentUserWriteAdminFirestore();
      setFirebaseCloudReady(allowed);
      if (!allowed) {
        const msg = `Akun ${user?.email || 'terpilih'} bukan Admin Cloud (${PRIMARY_ADMIN_EMAIL}). Silakan pilih akun Google ${PRIMARY_ADMIN_EMAIL}.`;
        setFirebaseCloudError(msg);
        setBackupNotice(msg);
        return;
      }
      const syncRes = await syncAllAdminStateToFirestore({
        config: draftConfig,
        applicants,
        waQueue,
        versions: webVersions
      });
      if (alsoSaveConfig && syncRes.ok) {
        await saveFirestorePortalConfig(draftConfig);
        onConfigUpdated(draftConfig);
        setSaveMessage({
          type: 'success',
          text: `Cloud Online aktif (${user.email})! Seluruh perubahan & data (${syncRes.syncedApplicants} santri) tersimpan online dan langsung sinkron ke semua perangkat.`
        });
      }
      setBackupNotice(
        syncRes.ok
          ? `Cloud Online Firebase aktif (${user.email}) · ${syncRes.syncedApplicants} data santri tersinkron lintas perangkat.`
          : syncRes.error || 'Gagal menyinkronkan ke Cloud Online.'
      );
    } catch (err: any) {
      const errMsg = err?.message || 'Login Google dibatalkan atau gagal.';
      setFirebaseCloudError(errMsg);
      setBackupNotice(errMsg);
    } finally {
      setConnectingFirebaseCloud(false);
    }
  };

  const handleDisconnectFirebaseCloud = async () => {
    await signOutFirebaseUser();
    setFirebaseCloudReady(false);
    setFirebaseCloudEmail(null);
  };

  const handleSyncCloudNow = async () => {
    setSyncingCloud(true);
    setBackupNotice(null);
    try {
      const ok = await syncFullStateToCloud(draftConfig);
      if (ok) {
        setBackupNotice(
          `Sinkronisasi penuh ke Cloud Online (${firebaseCloudEmail || draftConfig.driveConfig?.connectedAdminEmail || SUPABASE_ADMIN_ACCOUNT}) berhasil untuk semua perangkat.`
        );
      } else {
        setBackupNotice(
          `Cloud Online belum terhubung. Klik "Hubungkan Cloud Online (${PRIMARY_ADMIN_EMAIL})" di atas agar sinkron di semua perangkat.`
        );
      }
    } finally {
      setSyncingCloud(false);
    }
  };

  const loadWebVersions = async () => {
    setLoadingVersions(true);
    try {
      const bundle = await fetchWebVersions(passwordInput || DEFAULT_ADMIN_PIN);
      setWebVersions(bundle.versions);
      setCurrentWebVersion(bundle.currentVersion);
      setServerBuildFp(bundle.buildFingerprint);
    } catch {
      // ignore
    } finally {
      setLoadingVersions(false);
    }
  };

  const handleCreateWebVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVerTitle.trim()) return;
    setSavingVersion(true);
    setVersionNotice(null);
    try {
      const changesList = newVerChangesText
        .split('\n')
        .map((line) => line.replace(/^[-•*]\s*/, '').trim())
        .filter(Boolean);
      const res = await addWebVersionEntry(
        {
          versionTag: newVerTag.trim() || undefined,
          title: newVerTitle.trim(),
          category: newVerCategory,
          summary: newVerSummary.trim() || newVerTitle.trim(),
          changes: changesList.length > 0 ? changesList : [newVerTitle.trim()]
        },
        passwordInput || DEFAULT_ADMIN_PIN
      );
      setWebVersions(res.versions);
      setCurrentWebVersion(res.currentVersion);
      if (res.persistenceMeta) {
        setBackupMeta(res.persistenceMeta);
        onPersistenceMetaUpdated?.(res.persistenceMeta);
      }
      setNewVerTag('');
      setNewVerTitle('');
      setNewVerSummary('');
      setNewVerChangesText('');
      setShowNewVersionForm(false);
      setVersionNotice(`Catatan update ${res.entry.versionTag} berhasil disimpan permanen.`);
    } catch (err: any) {
      setVersionNotice(`Gagal menyimpan catatan versi: ${err.message}`);
    } finally {
      setSavingVersion(false);
    }
  };

  const handleDeleteWebVersion = async (id: string) => {
    try {
      const res = await deleteWebVersionEntry(id, passwordInput || DEFAULT_ADMIN_PIN);
      setWebVersions(res.versions);
      setCurrentWebVersion(res.currentVersion);
      setVersionNotice('Catatan versi berhasil dihapus.');
    } catch (err: any) {
      setVersionNotice(`Tidak dapat menghapus: ${err.message}`);
    }
  };

  const applySchedulePatch = (
    patch: Partial<
      Pick<PSBConfig, 'registrationOpenDate' | 'registrationCloseDate' | 'isRegistrationOpen'>
    >,
    forceText = false
  ) => {
    setDraftConfig((prev) => {
      const next: PSBConfig = { ...prev, ...patch };
      return autoSyncScheduleInfo || forceText
        ? syncConfigWithScheduleDates(prev, next, new Date(), { forceSyncText: forceText })
        : next;
    });
  };

  const handleSaveConfig = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingConfig(true);
    setSaveMessage(null);
    try {
      const configToSave = autoSyncScheduleInfo
        ? syncConfigWithScheduleDates(
            lastAppliedConfigRef.current || config,
            draftConfig,
            new Date()
          )
        : draftConfig;
      const result = await updatePSBConfigWithStatus(
        configToSave,
        passwordInput || DEFAULT_ADMIN_PIN
      );
      lastAppliedConfigRef.current = result.config;
      setDraftConfig(result.config);
      onConfigUpdated(result.config);
      void loadWebVersions();

      if (result.firestoreSaved || result.cloudSaved) {
        setSaveMessage({
          type: 'success',
          text: result.firestoreSaved
            ? 'Perubahan berhasil disimpan ke Cloud Online (Firebase Firestore) dan langsung aktif di semua perangkat!'
            : 'Perubahan berhasil disimpan ke Cloud dan langsung aktif di semua perangkat!'
        });
        setTimeout(() => setSaveMessage(null), 5000);
      } else if (result.serverSaved) {
        setSaveMessage({
          type: 'success',
          text: 'Perubahan tersimpan di server & tersinkron ke semua perangkat aktif!'
        });
        setTimeout(() => setSaveMessage(null), 5000);
      } else {
        setSaveMessage({
          type: 'warning',
          text: `Perubahan baru tersimpan lokal di browser ini. Hubungkan Akun Google Admin (${PRIMARY_ADMIN_EMAIL}) di atas agar tersimpan online di semua perangkat.`
        });
      }
    } catch (err: any) {
      setSaveMessage({
        type: 'error',
        text: `Gagal menyimpan: ${err.message}`
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleExportDatabaseBackup = async () => {
    setBackupBusy(true);
    setBackupNotice(null);
    try {
      const res = await exportFullDatabaseBackup(passwordInput || DEFAULT_ADMIN_PIN);
      const freshMeta = await fetchPersistenceMeta(passwordInput || DEFAULT_ADMIN_PIN);
      if (freshMeta) {
        setBackupMeta(freshMeta);
        onPersistenceMetaUpdated?.(freshMeta);
      }
      setBackupNotice(
        `Cadangan lengkap (${res.fileName}, ${res.totalApplicants} pendaftar) berhasil diunduh dan snapshot server diperbarui.`
      );
    } catch (err: any) {
      setBackupNotice(`Gagal mengekspor cadangan: ${err.message}`);
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreDatabaseFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBackupBusy(true);
    setBackupNotice(null);
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText);
      const res = await restoreFullDatabaseBackup(parsed, restoreMode, passwordInput || DEFAULT_ADMIN_PIN);
      lastAppliedConfigRef.current = res.config;
      setDraftConfig(res.config);
      onConfigUpdated(res.config);
      setApplicants(res.applicants);
      setWaQueue(res.waQueue);
      if (res.persistenceMeta) {
        setBackupMeta(res.persistenceMeta);
        onPersistenceMetaUpdated?.(res.persistenceMeta);
      }
      setBackupNotice(
        res.mode === 'replace'
          ? `Pemulihan penuh berhasil! Total ${res.applicants.length} data santri & konfigurasi dipulihkan dari cadangan.`
          : `Penggabungan berhasil! ${res.addedApplicants} pendaftar baru ditambahkan tanpa menimpa data yang sudah ada.`
      );
    } catch (err: any) {
      setBackupNotice(`Gagal memulihkan cadangan: ${err.message}`);
    } finally {
      setBackupBusy(false);
    }
  };

  const compressImageFileForWeb = (
    file: File,
    maxDimension = 1280,
    quality = 0.82
  ): Promise<{ file: File; dataUrl: string }> => {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!rawDataUrl || file.type === 'image/svg+xml' || !file.type.startsWith('image/')) {
          resolve({ file, dataUrl: rawDataUrl });
          return;
        }
        const img = new Image();
        img.onload = () => {
          const width = img.naturalWidth || img.width;
          const height = img.naturalHeight || img.height;
          if (!width || !height) {
            resolve({ file, dataUrl: rawDataUrl });
            return;
          }
          const scale = Math.min(1, maxDimension / Math.max(width, height));
          const targetW = Math.max(1, Math.round(width * scale));
          const targetH = Math.max(1, Math.round(height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve({ file, dataUrl: rawDataUrl });
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const outputMime =
            file.type === 'image/png' && file.size <= 300000 && scale === 1
              ? 'image/png'
              : 'image/jpeg';
          const compressedDataUrl = canvas.toDataURL(outputMime, quality);
          if (compressedDataUrl.length >= rawDataUrl.length && file.size <= 450000) {
            resolve({ file, dataUrl: rawDataUrl });
            return;
          }
          canvas.toBlob(
            (blob) => {
              if (!blob) {
                resolve({ file, dataUrl: compressedDataUrl });
                return;
              }
              const ext = outputMime === 'image/png' ? '.png' : '.jpg';
              const nextName = file.name.replace(/\.[^.]+$/, '') + ext;
              const nextFile = new File([blob], nextName, { type: outputMime });
              resolve({ file: nextFile, dataUrl: compressedDataUrl });
            },
            outputMime,
            quality
          );
        };
        img.onerror = () => resolve({ file, dataUrl: rawDataUrl });
        img.src = rawDataUrl;
      };
      reader.onerror = () => resolve({ file, dataUrl: '' });
      reader.readAsDataURL(file);
    });
  };

  const handleLogoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const prepared = await compressImageFileForWeb(file, 512, 0.85);
    if (!prepared.dataUrl) return;
    setDraftConfig((prev) => ({ ...prev, logoUrl: prepared.dataUrl }));
    try {
      const uploaded = await uploadFileToSupabase(
        prepared.file,
        draftConfig.driveConfig.folderName || DEFAULT_SUPABASE_BUCKET,
        'Logo_Institusi'
      );
      if (uploaded.webViewLink && !uploaded.webViewLink.startsWith('data:')) {
        setDraftConfig((prev) => ({ ...prev, logoUrl: uploaded.webViewLink! }));
      }
    } catch {
      // keep compressed dataUrl fallback
    }
  };

  // --- TAB 1: TIMELINE CRUD ---
  const handleAddTimelineStage = () => {
    const nextNum = draftConfig.timeline.length + 1;
    const newStage: TimelineStage = {
      id: Date.now(),
      numberLabel: `${nextNum}. Tahap Baru`,
      title: `${nextNum}. Tahap Baru`,
      dateRange: 'Jadwal Tahap Baru',
      description: 'Keterangan tahap seleksi pendaftaran',
      iconName: 'clipboard-list',
      isActive: false
    };
    setDraftConfig({
      ...draftConfig,
      timeline: [...draftConfig.timeline, newStage]
    });
  };

  const handleUpdateTimelineStage = (idx: number, patch: Partial<TimelineStage>) => {
    const next = [...draftConfig.timeline];
    next[idx] = { ...next[idx], ...patch };
    setDraftConfig({ ...draftConfig, timeline: next });
  };

  const handleDeleteTimelineStage = (idx: number) => {
    const next = draftConfig.timeline.filter((_, i) => i !== idx);
    setDraftConfig({ ...draftConfig, timeline: next });
  };

  // --- TAB 2: PENGUMUMAN CRUD ---
  const handleAddAnnouncement = () => {
    const newItem: AnnouncementCardData = {
      id: `announcement-${Date.now()}`,
      badgeText: 'INFORMASI PSB',
      dateText: 'Desember 2026',
      title: 'Pengumuman Baru Pondok Pesantren Trubus Iman',
      arabicGreeting: 'بسم الله الرحمن الرحيم',
      content: 'Tulis isi informasi atau pengumuman penting bagi calon santri dan wali santri di sini.',
      checklist: ['Persyaratan atau poin penting 1', 'Persyaratan atau poin penting 2'],
      variant: 'opening'
    };
    setDraftConfig({
      ...draftConfig,
      announcements: [...draftConfig.announcements, newItem]
    });
  };

  const handleUpdateAnnouncement = (
    idx: number,
    patch: Partial<AnnouncementCardData>
  ) => {
    const next = [...draftConfig.announcements];
    next[idx] = { ...next[idx], ...patch };
    setDraftConfig({ ...draftConfig, announcements: next });
  };

  const handleDeleteAnnouncement = (idx: number) => {
    const next = draftConfig.announcements.filter((_, i) => i !== idx);
    setDraftConfig({ ...draftConfig, announcements: next });
  };

  const handleAddChecklistItem = (annIdx: number) => {
    const next = [...draftConfig.announcements];
    const list = [...(next[annIdx].checklist || []), 'Poin persyaratan baru'];
    next[annIdx] = { ...next[annIdx], checklist: list };
    setDraftConfig({ ...draftConfig, announcements: next });
  };

  const handleUpdateChecklistItem = (
    annIdx: number,
    itemIdx: number,
    value: string
  ) => {
    const next = [...draftConfig.announcements];
    const list = [...(next[annIdx].checklist || [])];
    list[itemIdx] = value;
    next[annIdx] = { ...next[annIdx], checklist: list };
    setDraftConfig({ ...draftConfig, announcements: next });
  };

  const handleDeleteChecklistItem = (annIdx: number, itemIdx: number) => {
    const next = [...draftConfig.announcements];
    const list = (next[annIdx].checklist || []).filter((_, i) => i !== itemIdx);
    next[annIdx] = { ...next[annIdx], checklist: list };
    setDraftConfig({ ...draftConfig, announcements: next });
  };

  // --- TAB 3: FORMULIR PENDAFTARAN CRUD ---
  const currentFormConfig: FormConfig =
    draftConfig.formConfig || DEFAULT_PSB_CONFIG.formConfig!;

  const updateFormConfig = (patch: Partial<FormConfig>) => {
    setDraftConfig({
      ...draftConfig,
      formConfig: {
        ...currentFormConfig,
        ...patch
      }
    });
  };

  const handleAddEducationLevel = () => {
    const cleaned = newLevelInput.trim();
    if (!cleaned) return;
    if (currentFormConfig.availableLevels.includes(cleaned)) {
      setNewLevelInput('');
      return;
    }
    updateFormConfig({
      availableLevels: [...currentFormConfig.availableLevels, cleaned]
    });
    setNewLevelInput('');
  };

  const handleUpdateEducationLevel = (idx: number, val: string) => {
    const next = [...currentFormConfig.availableLevels];
    next[idx] = val;
    updateFormConfig({ availableLevels: next });
  };

  const handleDeleteEducationLevel = (idx: number) => {
    const next = currentFormConfig.availableLevels.filter((_, i) => i !== idx);
    updateFormConfig({ availableLevels: next });
  };

  const handleAddRequiredDocument = () => {
    const newDoc: RequiredDocumentConfig = {
      docType: `berkas_${Date.now().toString().slice(-4)}`,
      label: 'Berkas Persyaratan Baru',
      hint: 'Format PDF atau JPG/PNG jelas terbaca',
      isPasFoto: false
    };
    updateFormConfig({
      requiredDocuments: [...currentFormConfig.requiredDocuments, newDoc]
    });
  };

  const handleUpdateRequiredDocument = (
    idx: number,
    patch: Partial<RequiredDocumentConfig>
  ) => {
    const next = [...currentFormConfig.requiredDocuments];
    next[idx] = { ...next[idx], ...patch };
    updateFormConfig({ requiredDocuments: next });
  };

  const handleDeleteRequiredDocument = (idx: number) => {
    const next = currentFormConfig.requiredDocuments.filter((_, i) => i !== idx);
    updateFormConfig({ requiredDocuments: next });
  };

  // --- TAB 5: PROFIL, SOSIAL MEDIA & GOOGLE MAPS ---
  const currentSocialLinks: SocialLinksConfig =
    draftConfig.socialLinks || DEFAULT_PSB_CONFIG.socialLinks!;

  const updateSocialLinks = (patch: Partial<SocialLinksConfig>) => {
    setDraftConfig({
      ...draftConfig,
      socialLinks: {
        ...currentSocialLinks,
        ...patch
      }
    });
  };

  const handleApplyMapsQuery = () => {
    const q = encodeURIComponent(mapsSearchQuery.trim() || draftConfig.institutionName);
    setDraftConfig({
      ...draftConfig,
      contact: {
        ...draftConfig.contact,
        mapsEmbedUrl: `https://www.google.com/maps?q=${q}&output=embed`,
        mapsExternalUrl: `https://maps.google.com/?q=${q}`
      }
    });
  };

  // --- TAB 6: DATA SANTRI CRUD & ACTIONS (PDF, WA, JPEG) ---
  const handleUpdateApplicantField = async (
    id: string,
    updates: Partial<SantriApplicant>
  ) => {
    try {
      const updated = await updateSantriApplicant(id, updates, passwordInput || DEFAULT_ADMIN_PIN);
      setApplicants((prev) => prev.map((a) => (a.id === id ? updated : a)));
    } catch {
      // ignore
    }
  };

  const handleDeleteApplicant = async (id: string) => {
    try {
      await removeSantriApplicant(id, passwordInput || DEFAULT_ADMIN_PIN);
      setApplicants((prev) => prev.filter((a) => a.id !== id));
      setConfirmDeleteId(null);
    } catch {
      // ignore
    }
  };

  const handleOpenAddSantri = () => {
    setEditingSantriId(null);
    const nextNum = String(applicants.length + 1).padStart(4, '0');
    setSantriForm({
      fullName: '',
      nik: '',
      nisn: '',
      gender: 'Putra',
      level: currentFormConfig.availableLevels[0] || 'MTs',
      targetClass: '',
      birthPlace: '',
      birthDate: '',
      parentName: '',
      whatsapp: '',
      email: '',
      address: '',
      city: '',
      province: '',
      previousSchool: '',
      previousSchoolNpsn: '',
      previousSchoolAddress: '',
      fatherName: '',
      fatherBirthPlace: '',
      fatherBirthDate: '',
      fatherProfession: '',
      fatherEducation: '',
      fatherIncome: '',
      motherName: '',
      motherBirthPlace: '',
      motherBirthDate: '',
      motherProfession: '',
      motherEducation: '',
      motherIncome: '',
      organization: 'Tidak Ada',
      angketTujuan: '',
      angketKemauan: '',
      angketPernahPondok: '',
      angketPernahUjian: '',
      angketSaudara: '',
      angketPenanggungJawab: 'ORANG TUA KANDUNG',
      angketPenyakitDahulu: '',
      angketPenyakitMenular: '',
      angketBelumDiterima: '',
      healthPenyakitTertentu: 'Tidak',
      healthRawatInap: 'Tidak',
      healthRawatInapKapan: '-',
      healthDiagnosa: '-',
      healthOperasi: 'Tidak',
      healthAlergi: 'Tidak',
      healthKulit: 'Tidak',
      healthEpilepsi: 'Tidak',
      healthPengobatan: 'Tidak',
      healthObatRutin: 'Tidak',
      healthRiwayatMenular: 'Tidak',
      healthPenyakitBawaan: 'Tidak',
      healthGigi: 'Tidak',
      bsiVaNumber: `90012027${nextNum}`
    });
    setShowSantriForm(true);
  };

  const handleOpenEditSantri = (applicant: SantriApplicant) => {
    setEditingSantriId(applicant.id);
    setSantriForm({
      fullName: applicant.fullName,
      nik: applicant.nik,
      nisn: applicant.nisn,
      gender: applicant.gender,
      level: applicant.level,
      targetClass: applicant.targetClass || '',
      birthPlace: applicant.birthPlace,
      birthDate: applicant.birthDate,
      parentName: applicant.parentName,
      whatsapp: applicant.whatsapp,
      email: applicant.email,
      address: applicant.address,
      city: applicant.city || '',
      province: applicant.province || '',
      previousSchool: applicant.previousSchool,
      previousSchoolNpsn: applicant.previousSchoolNpsn || '',
      previousSchoolAddress: applicant.previousSchoolAddress || '',
      fatherName: applicant.fatherName || '',
      fatherBirthPlace: applicant.fatherBirthPlace || '',
      fatherBirthDate: applicant.fatherBirthDate || '',
      fatherProfession: applicant.fatherProfession || '',
      fatherEducation: applicant.fatherEducation || '',
      fatherIncome: applicant.fatherIncome || '',
      motherName: applicant.motherName || '',
      motherBirthPlace: applicant.motherBirthPlace || '',
      motherBirthDate: applicant.motherBirthDate || '',
      motherProfession: applicant.motherProfession || '',
      motherEducation: applicant.motherEducation || '',
      motherIncome: applicant.motherIncome || '',
      organization: applicant.organization || 'Tidak Ada',
      angketTujuan: applicant.angketTujuan || '',
      angketKemauan: applicant.angketKemauan || '',
      angketPernahPondok: applicant.angketPernahPondok || '',
      angketPernahUjian: applicant.angketPernahUjian || '',
      angketSaudara: applicant.angketSaudara || '',
      angketPenanggungJawab: applicant.angketPenanggungJawab || 'ORANG TUA KANDUNG',
      angketPenyakitDahulu: applicant.angketPenyakitDahulu || '',
      angketPenyakitMenular: applicant.angketPenyakitMenular || '',
      angketBelumDiterima: applicant.angketBelumDiterima || '',
      healthPenyakitTertentu: applicant.healthPenyakitTertentu || 'Tidak',
      healthRawatInap: applicant.healthRawatInap || 'Tidak',
      healthRawatInapKapan: applicant.healthRawatInapKapan || '-',
      healthDiagnosa: applicant.healthDiagnosa || '-',
      healthOperasi: applicant.healthOperasi || 'Tidak',
      healthAlergi: applicant.healthAlergi || 'Tidak',
      healthKulit: applicant.healthKulit || 'Tidak',
      healthEpilepsi: applicant.healthEpilepsi || 'Tidak',
      healthPengobatan: applicant.healthPengobatan || 'Tidak',
      healthObatRutin: applicant.healthObatRutin || 'Tidak',
      healthRiwayatMenular: applicant.healthRiwayatMenular || 'Tidak',
      healthPenyakitBawaan: applicant.healthPenyakitBawaan || 'Tidak',
      healthGigi: applicant.healthGigi || 'Tidak',
      bsiVaNumber: applicant.bsiVaNumber || '900120270001'
    });
    setShowSantriForm(true);
  };

  const handleSaveSantriForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!santriForm.fullName || !santriForm.nik) return;
    setSavingSantri(true);
    try {
      if (editingSantriId) {
        const updated = await updateSantriApplicant(
          editingSantriId,
          santriForm,
          passwordInput || DEFAULT_ADMIN_PIN
        );
        setApplicants((prev) =>
          prev.map((a) => (a.id === editingSantriId ? updated : a))
        );
      } else {
        const created = await registerSantriApplicant(santriForm, passwordInput || DEFAULT_ADMIN_PIN);
        setApplicants((prev) => [created, ...prev]);
      }
      setShowSantriForm(false);
      setEditingSantriId(null);
    } catch {
      // ignore
    } finally {
      setSavingSantri(false);
    }
  };

  const handleDownloadPdfAction = async (applicant: SantriApplicant) => {
    setBusyActionId(`pdf-${applicant.id}`);
    try {
      await downloadGraduationLetterPdf(applicant, draftConfig);
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDownloadCompleteFormPdfAction = async (applicant: SantriApplicant) => {
    setBusyActionId(`form-pdf-${applicant.id}`);
    try {
      await downloadCompleteDossierPdf(applicant, draftConfig);
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDownloadJpegPairAction = async (applicant: SantriApplicant) => {
    setBusyActionId(`jpeg-${applicant.id}`);
    try {
      await downloadBothRegistrationJpegs(applicant, draftConfig);
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDownloadAgreementPdfAction = async (applicant: SantriApplicant) => {
    setBusyActionId(`agree-pdf-${applicant.id}`);
    try {
      await downloadAgreementStatementPdf(applicant, draftConfig);
    } finally {
      setBusyActionId(null);
    }
  };

  const getMissingDocsForApplicant = (a: SantriApplicant): RequiredDocumentConfig[] => {
    const reqs = currentFormConfig.requiredDocuments || [];
    const uploadedTypes = new Set((a.documents || []).map((d) => d.docType));
    return reqs.filter((r) => !uploadedTypes.has(r.docType));
  };

  const incompleteDocApplicantsCount = applicants.filter(
    (a) => getMissingDocsForApplicant(a).length > 0
  ).length;

  // --- TAB 6 COMPUTED FILTER, SEARCH & PAGINATION ---
  const filteredApplicants = applicants.filter((a) => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      const match =
        a.registrationNumber.toLowerCase().includes(q) ||
        a.fullName.toLowerCase().includes(q) ||
        a.nik.toLowerCase().includes(q) ||
        (a.nisn || '').toLowerCase().includes(q) ||
        (a.whatsapp || '').toLowerCase().includes(q) ||
        (a.parentName || '').toLowerCase().includes(q) ||
        (a.previousSchool || '').toLowerCase().includes(q) ||
        (a.examQueueNumber || '').toLowerCase().includes(q);
      if (!match) return false;
    }
    if (filterLevel !== 'ALL' && a.level !== filterLevel) return false;
    if (filterGender !== 'ALL' && a.gender !== filterGender) return false;
    if (filterStage !== 'ALL' && String(a.currentStage) !== filterStage) return false;
    if (filterGraduation !== 'ALL' && a.graduationStatus !== filterGraduation) return false;

    const hasAdmDoc =
      Boolean(a.paymentProofUrl) ||
      (a.documents || []).some((d) => d.docType === 'bukti_transfer_adm');
    if (filterAdm300 === 'VERIFIED' && !a.isPaymentVerified) return false;
    if (filterAdm300 === 'UPLOADED_ONLY' && (!hasAdmDoc || a.isPaymentVerified)) return false;
    if (filterAdm300 === 'MISSING' && hasAdmDoc) return false;

    const currentWa = a.waSentStatus || 'Belum Dikirim';
    if (filterWaStatus !== 'ALL' && currentWa !== filterWaStatus) return false;

    if (filterDocCompleteness !== 'ALL') {
      const missingCount = getMissingDocsForApplicant(a).length;
      if (filterDocCompleteness === 'INCOMPLETE' && missingCount === 0) return false;
      if (filterDocCompleteness === 'COMPLETE' && missingCount > 0) return false;
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filteredApplicants.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedApplicants = filteredApplicants.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const staffRole: StaffRole = sessionInfo?.role || 'admin_utama';
  const isMainAdmin = staffRole === 'admin_utama';
  const isReadOnlyRole = staffRole === 'pimpinan';
  const canEditBiodata = staffRole === 'admin_utama' || staffRole === 'verifikator';
  const canEditPayment = staffRole === 'admin_utama' || staffRole === 'bendahara';
  const canEditVerification =
    staffRole === 'admin_utama' || staffRole === 'verifikator' || staffRole === 'bendahara';
  const canEditExam = staffRole === 'admin_utama' || staffRole === 'penguji';
  const canEditWa =
    staffRole === 'admin_utama' || staffRole === 'verifikator' || staffRole === 'bendahara';
  const canDeleteApplicant = staffRole === 'admin_utama';

  const canViewTab = (tab: typeof activeTab): boolean => {
    if (isMainAdmin) return true;
    if (tab === 'analytics') return true;
    if (tab === 'applicants') return ['verifikator', 'bendahara', 'pimpinan'].includes(staffRole);
    if (tab === 'selection') return ['verifikator', 'penguji'].includes(staffRole);
    if (tab === 'reregistration') return staffRole === 'bendahara';
    if (tab === 'staff_audit') return staffRole === 'pimpinan';
    return false;
  };

  const toggleSelectApplicant = (id: string) => {
    setSelectedApplicantIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllOnPage = () => {
    const pageIds = paginatedApplicants.map((a) => a.id);
    const allSelected =
      pageIds.length > 0 && pageIds.every((id) => selectedApplicantIds.includes(id));
    if (allSelected) {
      setSelectedApplicantIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedApplicantIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const handleExportExcel = () => {
    const targetList =
      selectedApplicantIds.length > 0
        ? applicants.filter((a) => selectedApplicantIds.includes(a.id))
        : filteredApplicants;
    downloadBulkApplicantsExcel(targetList, draftConfig);
  };

  const handleExportBulkPdf = async () => {
    const targetList =
      selectedApplicantIds.length > 0
        ? applicants.filter((a) => selectedApplicantIds.includes(a.id))
        : filteredApplicants;
    setExportingBulkPdf(true);
    try {
      await downloadBulkApplicantsPdf(targetList, draftConfig);
    } finally {
      setExportingBulkPdf(false);
    }
  };

  const handleEnqueueSelectedWa = async (idsOverride?: string[]) => {
    const targetIds =
      idsOverride && idsOverride.length > 0
        ? idsOverride
        : selectedApplicantIds.length > 0
        ? selectedApplicantIds
        : filteredApplicants
            .filter((a) => (a.waSentStatus || 'Belum Dikirim') !== 'Sudah Dikirim')
            .map((a) => a.id);

    if (targetIds.length === 0) {
      setWaNotice('Pilih santri atau pastikan ada santri yang belum menerima informasi WhatsApp.');
      return;
    }
    setWaBusy(true);
    try {
      const res = await enqueueWhatsAppBroadcast(
        {
          applicantIds: targetIds,
          templateName: waTemplate,
          customMessage: waCustomMessage
        },
        passwordInput || DEFAULT_ADMIN_PIN
      );
      setWaQueue(res.queue);
      setApplicants(res.applicants);
      setSelectedApplicantIds([]);
      setShowWaQueuePanel(true);
      setWaNotice(`${res.addedCount} pesan ditambahkan ke Antrean WhatsApp.`);
    } catch (err: any) {
      setWaNotice(err?.message || 'Gagal memasukkan pesan ke antrean.');
    } finally {
      setWaBusy(false);
    }
  };

  const handleProcessWaQueue = async (markManualSent = false) => {
    setWaBusy(true);
    try {
      const res = await processWhatsAppQueue({ markManualSent }, passwordInput || DEFAULT_ADMIN_PIN);
      setWaQueue(res.queue);
      setApplicants(res.applicants);
      setWaNotice(
        `Proses antrean selesai: ${res.sentCount} Sudah Dikirim, ${res.failedCount} Gagal.`
      );
    } catch (err: any) {
      setWaNotice(err?.message || 'Gagal memproses pengiriman antrean WhatsApp.');
    } finally {
      setWaBusy(false);
    }
  };

  const handleSaveWaGatewayConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaBusy(true);
    try {
      const saved = await saveWhatsAppConfig(
        {
          providerMode: waConfig.providerMode,
          apiUrl: waConfig.apiUrl,
          phoneNumberId: waConfig.phoneNumberId,
          senderName: waConfig.senderName,
          apiToken: waTokenInput.trim() || undefined,
          autoEvents: waConfig.autoEvents
        },
        passwordInput || DEFAULT_ADMIN_PIN
      );
      setWaConfig(saved);
      setWaTokenInput('');
      setShowWaConfigForm(false);
      setWaNotice('Konfigurasi WhatsApp API Resmi & Auto-Event berhasil disimpan di server.');
    } catch (err: any) {
      setWaNotice(err?.message || 'Gagal menyimpan pengaturan WhatsApp API.');
    } finally {
      setWaBusy(false);
    }
  };

  const handleMarkRowWaStatus = async (
    applicantId: string,
    status: 'Sudah Dikirim' | 'Belum Dikirim',
    queueItemId?: string
  ) => {
    try {
      const res = await markApplicantWhatsAppSent(
        applicantId,
        { status, templateName: waTemplate, queueItemId },
        passwordInput || DEFAULT_ADMIN_PIN
      );
      setApplicants((prev) => prev.map((a) => (a.id === applicantId ? res.applicant : a)));
      if (res.queue.length > 0) setWaQueue(res.queue);
    } catch {
      // fallback local update
      setApplicants((prev) =>
        prev.map((a) =>
          a.id === applicantId
            ? {
                ...a,
                waSentStatus: status,
                waSentAt: status === 'Sudah Dikirim' ? new Date().toISOString() : undefined
              }
            : a
        )
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl max-w-7xl w-full overflow-hidden shadow-2xl border border-[#C59B27]/40 my-8">
        {/* Top Bar */}
        <div className="bg-[#06301E] text-white px-6 py-4 flex items-center justify-between border-b-2 border-[#C59B27]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#C59B27]/20 border border-[#C59B27] flex items-center justify-center text-[#E5C158]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#E5C158]">
                {isUnlocked
                  ? `${sessionInfo?.fullName || 'Panitia PSB'} · Peran: ${staffRole.replace('_', ' ').toUpperCase()}`
                  : 'Akses Tersembunyi Panitia PSB'}
              </span>
              <h3 className="text-lg font-bold">
                Panel Administrasi PSB Pondok Pesantren Trubus Iman
              </h3>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isUnlocked && (
              firebaseCloudReady ? (
                <button
                  type="button"
                  onClick={handleDisconnectFirebaseCloud}
                  className="px-3 py-1.5 rounded-lg bg-emerald-700/80 hover:bg-emerald-700 border border-emerald-400/50 text-[11px] font-bold text-white inline-flex items-center gap-1.5 transition cursor-pointer"
                  title="Cloud Online Firebase Aktif (Klik untuk ganti akun Google)"
                >
                  <Globe className="w-3.5 h-3.5 text-[#E5C158]" />
                  <span>Cloud Online: {firebaseCloudEmail || PRIMARY_ADMIN_EMAIL}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={connectingFirebaseCloud}
                  onClick={() => void handleConnectFirebaseCloud(true)}
                  className="px-3 py-1.5 rounded-lg bg-[#C59B27] hover:bg-[#b58c1f] text-[#06301E] text-xs font-extrabold inline-flex items-center gap-1.5 transition cursor-pointer shadow-sm disabled:opacity-60"
                  title="Hubungkan Akun Google Admin agar perubahan tersimpan online di semua perangkat"
                >
                  {connectingFirebaseCloud ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Globe className="w-3.5 h-3.5" />
                  )}
                  <span>Aktifkan Cloud Online (Google Admin)</span>
                </button>
              )
            )}
            {isUnlocked && (
              <button
                type="button"
                onClick={handleLogout}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-[#E5C158] inline-flex items-center gap-1.5 transition cursor-pointer"
                title="Keluar sesi panitia"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Auth Gate */}
        {!isUnlocked ? (
          <div className="p-8 max-w-md mx-auto">
            <form onSubmit={handleUnlock} className="text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[#0B4F32]/10 border border-[#0B4F32]/20 flex items-center justify-center mx-auto text-[#0B4F32]">
                <Lock className="w-7 h-7" />
              </div>

              <div>
                <h4 className="text-xl font-bold text-gray-900">
                  Otorisasi Panitia &amp; Staf PSB
                </h4>
                <p className="text-xs text-gray-500 mt-1">
                  Masuk sebagai Admin Utama (PIN) atau menggunakan Akun Staf Panitia (Verifikator, Bendahara, Penguji, Pimpinan).
                </p>
              </div>

              {/* Login Mode Switcher */}
              <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-stone-100 border border-stone-200 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('pin');
                    setAuthError(null);
                  }}
                  className={`py-2 rounded-lg transition cursor-pointer ${
                    authMode === 'pin'
                      ? 'bg-[#0B4F32] text-white shadow-2xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  PIN Admin Utama
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('staff');
                    setAuthError(null);
                  }}
                  className={`py-2 rounded-lg transition cursor-pointer ${
                    authMode === 'staff'
                      ? 'bg-[#0B4F32] text-white shadow-2xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  Akun Staf Panitia
                </button>
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium flex items-center gap-2 justify-center text-left">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              {authMode === 'staff' && (
                <div>
                  <input
                    type="text"
                    required
                    value={staffUsername}
                    onChange={(e) => setStaffUsername(e.target.value)}
                    placeholder="Username Staf (mis. bendahara1)"
                    className="w-full text-center font-semibold text-sm px-4 py-2.5 rounded-xl border border-gray-300 focus:ring-2 focus:ring-[#0B4F32] focus:border-[#0B4F32] outline-none"
                  />
                </div>
              )}

              <div>
                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder={authMode === 'staff' ? 'Masukkan PIN Staf...' : 'Masukkan PIN Admin...'}
                  autoFocus
                  className="w-full text-center tracking-widest text-lg font-bold px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-[#0B4F32] focus:border-[#0B4F32] outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={verifying}
                className="w-full py-3 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white font-bold text-sm shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {verifying ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                Buka Panel Administrasi
              </button>
            </form>
          </div>
        ) : (
          <div>
            {/* Navigation Tabs (Role-Gated) */}
            <div className="bg-gray-50 px-6 pt-3 border-b border-gray-200 flex flex-wrap gap-1.5">
              {canViewTab('analytics') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('analytics')}
                  className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'analytics'
                      ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                      : 'text-gray-500 border-transparent hover:text-gray-800'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  Analitik
                </button>
              )}

              {canViewTab('applicants') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('applicants')}
                  className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'applicants'
                      ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                      : 'text-gray-500 border-transparent hover:text-gray-800'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  Data Santri &amp; WA ({applicants.length})
                </button>
              )}

              {canViewTab('selection') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('selection')}
                  className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'selection'
                      ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                      : 'text-gray-500 border-transparent hover:text-gray-800'
                  }`}
                >
                  <Award className="w-3.5 h-3.5" />
                  Ujian, Ruang &amp; QR
                </button>
              )}

              {canViewTab('reregistration') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('reregistration')}
                  className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'reregistration'
                      ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                      : 'text-gray-500 border-transparent hover:text-gray-800'
                  }`}
                >
                  <Shirt className="w-3.5 h-3.5" />
                  Daftar Ulang &amp; Seragam
                </button>
              )}

              {canViewTab('identitas') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('identitas')}
                  className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'identitas'
                      ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                      : 'text-gray-500 border-transparent hover:text-gray-800'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  Identitas &amp; Alur
                </button>
              )}

              {canViewTab('pengumuman') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('pengumuman')}
                  className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'pengumuman'
                      ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                      : 'text-gray-500 border-transparent hover:text-gray-800'
                  }`}
                >
                  <Megaphone className="w-3.5 h-3.5" />
                  Pengumuman
                </button>
              )}

              {canViewTab('formulir') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('formulir')}
                  className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'formulir'
                      ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                      : 'text-gray-500 border-transparent hover:text-gray-800'
                  }`}
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  Formulir
                </button>
              )}

              {canViewTab('profil_maps') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('profil_maps')}
                  className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'profil_maps'
                      ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                      : 'text-gray-500 border-transparent hover:text-gray-800'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  Profil &amp; Maps
                </button>
              )}

              {canViewTab('staff_audit') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('staff_audit')}
                  className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'staff_audit'
                      ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                      : 'text-gray-500 border-transparent hover:text-gray-800'
                  }`}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  {isMainAdmin ? 'Staf & Audit Log' : 'Audit Log'}
                </button>
              )}

              {canViewTab('versi_web') && (
                <button
                  type="button"
                  onClick={() => setActiveTab('versi_web')}
                  className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 cursor-pointer ${
                    activeTab === 'versi_web'
                      ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                      : 'text-gray-500 border-transparent hover:text-gray-800'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Versi Web</span>
                  <span className="px-1.5 py-0.2 rounded bg-emerald-100 text-[#0B4F32] text-[10px] font-extrabold">
                    {currentWebVersion}
                  </span>
                </button>
              )}
            </div>

            {/* Notification Banner */}
            {saveMessage && (
              <div
                className={`mx-6 mt-4 p-3.5 rounded-xl border text-xs font-semibold flex flex-wrap items-center justify-between gap-2.5 ${
                  saveMessage.type === 'warning'
                    ? 'bg-amber-50 border-amber-300 text-amber-900'
                    : saveMessage.type === 'error'
                    ? 'bg-red-50 border-red-200 text-red-800'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <div className="flex items-start gap-2.5 flex-1">
                  {saveMessage.type === 'warning' ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
                  ) : saveMessage.type === 'error' ? (
                    <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
                  )}
                  <span className="leading-relaxed">{saveMessage.text}</span>
                </div>
                {saveMessage.type === 'warning' && !firebaseCloudReady && (
                  <button
                    type="button"
                    disabled={connectingFirebaseCloud}
                    onClick={() => void handleConnectFirebaseCloud(true)}
                    className="px-3.5 py-1.5 rounded-lg bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {connectingFirebaseCloud ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Globe className="w-3.5 h-3.5 text-[#E5C158]" />
                    )}
                    <span>Hubungkan Google Cloud &amp; Simpan Online</span>
                  </button>
                )}
              </div>
            )}

            {/* TAB ANALYTICS */}
            {activeTab === 'analytics' && (
              <AdminAnalyticsTab
                applicants={applicants}
                config={draftConfig}
              />
            )}

            {/* TAB 1: IDENTITAS, JADWAL & ALUR PSB */}
            {activeTab === 'identitas' && (
              <form
                onSubmit={handleSaveConfig}
                className="p-6 max-h-[72vh] overflow-y-auto space-y-6"
              >
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Nama Pondok Pesantren
                    </label>
                    <input
                      type="text"
                      value={draftConfig.institutionName}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, institutionName: e.target.value })
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Sub-Judul / Slogan Pondok Pesantren
                    </label>
                    <input
                      type="text"
                      value={draftConfig.institutionSubtitle}
                      onChange={(e) =>
                        setDraftConfig({
                          ...draftConfig,
                          institutionSubtitle: e.target.value
                        })
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Tahun Ajaran
                    </label>
                    <input
                      type="text"
                      value={draftConfig.academicYear}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, academicYear: e.target.value })
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Judul Utama Banner (Hero Heading)
                    </label>
                    <input
                      type="text"
                      value={draftConfig.heroHeading}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, heroHeading: e.target.value })
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Sub-Judul Banner (Hero Subheading)
                    </label>
                    <input
                      type="text"
                      value={draftConfig.heroSubheading}
                      onChange={(e) =>
                        setDraftConfig({ ...draftConfig, heroSubheading: e.target.value })
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      URL Logo / Unggah Logo Baru (Otomatis Tersimpan ke Supabase)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={draftConfig.logoUrl}
                        onChange={(e) =>
                          setDraftConfig({ ...draftConfig, logoUrl: e.target.value })
                        }
                        placeholder="https://... atau unggah file"
                        className="flex-1 px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                      />
                      <label className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold cursor-pointer flex items-center gap-1.5 shrink-0 border border-gray-300">
                        <Upload className="w-3.5 h-3.5" />
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleLogoFileUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                  <div className="md:col-span-2 p-4 rounded-2xl border-2 border-[#C59B27]/60 bg-[#FDF8E7]/60 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C59B27]/30 pb-2.5">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-[#0B4F32]" />
                        <h4 className="text-sm font-extrabold text-[#0B4F32]">
                          Pengaturan Hitung Mundur Pendaftaran (WITA)
                        </h4>
                      </div>
                      <select
                        value={draftConfig.isRegistrationOpen ? 'open' : 'closed'}
                        onChange={(e) =>
                          applySchedulePatch({
                            isRegistrationOpen: e.target.value === 'open'
                          })
                        }
                        className="px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white font-bold text-[#0B4F32]"
                      >
                        <option value="open">Aktifkan Jadwal Hitung Mundur Otomatis</option>
                        <option value="closed">Tutup Pendaftaran Manual (Pendaftaran Berakhir)</option>
                      </select>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Waktu Mulai Pendaftaran */}
                      <div className="p-3 rounded-xl bg-white border border-gray-200 space-y-1.5">
                        <label className="block text-xs font-extrabold text-[#0B4F32]">
                          1. Waktu Mulai Pendaftaran (WITA)
                        </label>
                        <input
                          type="datetime-local"
                          value={toWitaDateTimeLocal(draftConfig.registrationOpenDate)}
                          onChange={(e) => {
                            if (!e.target.value) return;
                            applySchedulePatch({
                              registrationOpenDate: fromWitaDateTimeLocal(e.target.value)
                            });
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-mono font-bold text-gray-900 bg-white focus:border-[#0B4F32] outline-none"
                        />
                        <p className="text-[11px] text-gray-600 leading-relaxed">
                          Sebelum waktu ini tiba, aplikasi tetap dapat dibuka publik namun{' '}
                          <strong>tidak bisa input data (kecuali Admin)</strong>, dan dashboard
                          menampilkan <strong>hitung mundur mulai pendaftaran</strong>.
                        </p>
                      </div>

                      {/* Waktu Berakhir Pendaftaran */}
                      <div className="p-3 rounded-xl bg-white border border-gray-200 space-y-1.5">
                        <label className="block text-xs font-extrabold text-[#0B4F32]">
                          2. Waktu Berakhir Pendaftaran (WITA)
                        </label>
                        <input
                          type="datetime-local"
                          value={toWitaDateTimeLocal(draftConfig.registrationCloseDate)}
                          onChange={(e) => {
                            if (!e.target.value) return;
                            applySchedulePatch({
                              registrationCloseDate: fromWitaDateTimeLocal(e.target.value)
                            });
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-mono font-bold text-gray-900 bg-white focus:border-[#0B4F32] outline-none"
                        />
                        <p className="text-[11px] text-gray-600 leading-relaxed">
                          Muncul otomatis menggantikan hitung mundur mulai ketika pendaftaran sudah
                          dimulai. Setelah melewati waktu ini, tampilan dashboard menjadi{' '}
                          <strong>"Pendaftaran Berakhir"</strong>.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/90 border border-[#C59B27]/40 text-xs">
                      <label className="flex items-center gap-2 font-semibold text-gray-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={autoSyncScheduleInfo}
                          onChange={(e) => setAutoSyncScheduleInfo(e.target.checked)}
                          className="rounded text-[#0B4F32]"
                        />
                        <span>
                          Otomatis perbarui tanggal &amp; ketentuan pada Pengumuman, Alur
                          Pendaftaran, Mekanisme, &amp; Modal Formulir
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => applySchedulePatch({}, true)}
                        className="px-2.5 py-1 rounded-lg bg-[#0B4F32]/10 hover:bg-[#0B4F32]/20 text-[#0B4F32] font-bold text-[11px] cursor-pointer"
                      >
                        Sinkronkan Teks Jadwal Sekarang
                      </button>
                    </div>

                    {/* Live Preview of Dashboard Countdown Behavior */}
                    {(() => {
                      const previewState = getRegistrationCountdownState(draftConfig, new Date());
                      const previewTerms = getScheduleAccessTermsSummary(draftConfig, previewState);
                      const openMs = new Date(draftConfig.registrationOpenDate).getTime();
                      const closeMs = new Date(draftConfig.registrationCloseDate).getTime();
                      const invalidRange = !isNaN(openMs) && !isNaN(closeMs) && closeMs <= openMs;

                      return (
                        <div className="space-y-2">
                          {invalidRange && (
                            <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold flex items-center gap-2">
                              <AlertCircle className="w-4 h-4 shrink-0" />
                              <span>
                                Perhatian: Waktu Berakhir Pendaftaran harus lebih lambat daripada
                                Waktu Mulai Pendaftaran.
                              </span>
                            </div>
                          )}
                          <div className="p-3 rounded-xl bg-[#06301E] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <div className="space-y-0.5">
                              <div className="text-[10px] uppercase tracking-wider text-emerald-200 font-bold">
                                Preview Tampilan &amp; Ketentuan Saat Ini ({previewState.countdownLabel})
                              </div>
                              <div className="font-mono font-extrabold text-[#E5C158] text-sm">
                                {previewState.countdownText}
                              </div>
                              <div className="text-[11px] text-emerald-100/90">
                                Info Periode Otomatis: <strong>{previewState.dateRangeReadableWita}</strong>{' '}
                                · {previewTerms.modeBadge}
                              </div>
                            </div>
                            <span
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold shrink-0 ${
                                previewState.canPublicInput
                                  ? 'bg-emerald-600 text-white'
                                  : previewState.phase === 'upcoming'
                                  ? 'bg-amber-400 text-[#06301E]'
                                  : 'bg-red-600 text-white'
                              }`}
                            >
                              {previewState.canPublicInput
                                ? '✓ Publik Dapat Input Data'
                                : previewState.phase === 'upcoming'
                                ? '🔒 Publik Terkunci (Hanya Lihat · Admin Bebas)'
                                : '🔒 Pendaftaran Berakhir (Admin Bebas)'}
                            </span>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Timeline Stages CRUD */}
                <div className="border-t border-gray-200 pt-5">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h4 className="text-sm font-bold text-[#0B4F32]">
                        Kelola Alur Pendaftaran (Timeline Tahapan Seleksi)
                      </h4>
                      <p className="text-xs text-gray-500">
                        Tambah, ubah, atau hapus tahapan seleksi pada halaman utama.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddTimelineStage}
                      className="px-3.5 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Tahap Alur
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {draftConfig.timeline.map((stage, idx) => (
                      <div
                        key={stage.id}
                        className="p-3.5 rounded-xl border border-gray-200 bg-gray-50/70 space-y-2 relative"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            value={stage.title}
                            onChange={(e) =>
                              handleUpdateTimelineStage(idx, {
                                title: e.target.value,
                                numberLabel: e.target.value
                              })
                            }
                            className="font-bold text-xs text-[#0B4F32] bg-white px-2.5 py-1.5 rounded-lg border border-gray-200 w-full"
                            placeholder="Judul Tahap"
                          />
                          <button
                            type="button"
                            onClick={() => handleDeleteTimelineStage(idx)}
                            className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition shrink-0"
                            title="Hapus Tahap"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <input
                          type="text"
                          value={stage.dateRange}
                          onChange={(e) =>
                            handleUpdateTimelineStage(idx, { dateRange: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs bg-white"
                          placeholder="Rentang Tanggal / Jadwal"
                        />
                        <input
                          type="text"
                          value={stage.description}
                          onChange={(e) =>
                            handleUpdateTimelineStage(idx, { description: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs bg-white"
                          placeholder="Keterangan singkat"
                        />

                        <div className="flex items-center justify-between pt-1">
                          <select
                            value={stage.iconName}
                            onChange={(e) =>
                              handleUpdateTimelineStage(idx, {
                                iconName: e.target.value as TimelineStage['iconName']
                              })
                            }
                            className="text-[11px] px-2 py-1 rounded border border-gray-200 bg-white text-gray-700"
                          >
                            <option value="inbox">Ikon Kotak Masuk</option>
                            <option value="badge-check">Ikon Verifikasi</option>
                            <option value="credit-card">Ikon Transfer (adm. PSB 300)</option>
                            <option value="hourglass">Ikon Jam Pasir</option>
                            <option value="clipboard-list">Ikon Penilaian</option>
                            <option value="megaphone">Ikon Pengumuman</option>
                          </select>

                          <label className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-600 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={stage.isActive}
                              onChange={(e) =>
                                handleUpdateTimelineStage(idx, {
                                  isActive: e.target.checked
                                })
                              }
                              className="rounded text-[#0B4F32]"
                            />
                            Tahap Aktif
                          </label>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* PENYIMPANAN CLOUD ONLINE & CADANGAN DATA */}
                <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Database className="w-4 h-4 text-[#0B4F32]" />
                      <h5 className="text-xs font-extrabold text-[#0B4F32] uppercase tracking-wider">
                        Penyimpanan Cloud Online (Semua Perangkat) &amp; Cadangan Data
                      </h5>
                    </div>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                        firebaseCloudReady ||
                        isCloudSupabaseConfigured() ||
                        backupMeta?.supabaseRemoteConfigured
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : 'bg-amber-100 text-amber-900 border-amber-300'
                      }`}
                    >
                      {firebaseCloudReady
                        ? `Cloud Online Aktif · ${firebaseCloudEmail || PRIMARY_ADMIN_EMAIL}`
                        : isCloudSupabaseConfigured() || backupMeta?.supabaseRemoteConfigured
                        ? `Supabase Terhubung · ${SUPABASE_ADMIN_ACCOUNT}`
                        : `Klik Hubungkan Google Admin (${PRIMARY_ADMIN_EMAIL})`}
                    </span>
                  </div>

                  {firebaseCloudError && (
                    <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-900 font-medium">
                      {firebaseCloudError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                    <div className="p-2.5 rounded-lg bg-white border border-emerald-200">
                      <div className="text-stone-500">Total Santri</div>
                      <div className="font-extrabold text-[#0B4F32]">
                        {backupMeta?.totalApplicants ?? applicants.length} Data
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-emerald-200">
                      <div className="text-stone-500">Antrean WA</div>
                      <div className="font-extrabold text-[#0B4F32]">
                        {backupMeta?.totalWaQueue ?? waQueue.length} Pesan
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-emerald-200">
                      <div className="text-stone-500">Terakhir Disimpan</div>
                      <div className="font-bold text-stone-700 truncate">
                        {backupMeta?.lastSavedAt
                          ? new Date(backupMeta.lastSavedAt).toLocaleString('id-ID')
                          : 'Aktif'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={connectingFirebaseCloud}
                      onClick={() => void handleConnectFirebaseCloud(true)}
                      className="px-3 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                    >
                      {connectingFirebaseCloud ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Globe className="w-3.5 h-3.5 text-[#E5C158]" />
                      )}
                      <span>
                        {firebaseCloudReady
                          ? 'Sinkronkan Cloud Online (Firebase)'
                          : `Hubungkan Cloud Online (${PRIMARY_ADMIN_EMAIL})`}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={diagnosingSupabase}
                      onClick={async () => {
                        setDiagnosingSupabase(true);
                        try {
                          const diag = await diagnoseSupabaseCrossDeviceSync(
                            passwordInput || DEFAULT_ADMIN_PIN
                          );
                          setSupabaseDiagnose(diag);
                        } finally {
                          setDiagnosingSupabase(false);
                        }
                      }}
                      className="px-3 py-2 rounded-xl bg-white hover:bg-stone-50 text-[#0B4F32] border border-emerald-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                    >
                      {diagnosingSupabase ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Database className="w-3.5 h-3.5" />
                      )}
                      <span>Cek Koneksi Supabase (Opsional)</span>
                    </button>

                    <button
                      type="button"
                      disabled={syncingCloud}
                      onClick={handleSyncCloudNow}
                      className="px-3 py-2 rounded-xl bg-white hover:bg-emerald-100/60 text-[#0B4F32] border border-emerald-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                    >
                      {syncingCloud ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3.5 h-3.5" />
                      )}
                      <span>Sinkronkan Sekarang</span>
                    </button>

                    <button
                      type="button"
                      disabled={backupBusy}
                      onClick={handleExportDatabaseBackup}
                      className="px-3 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                    >
                      {backupBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5 text-[#E5C158]" />
                      )}
                      <span>Unduh Backup (.json)</span>
                    </button>

                    <div className="flex items-center gap-1.5 ml-auto">
                      <select
                        value={restoreMode}
                        onChange={(e) =>
                          setRestoreMode(e.target.value as 'merge' | 'replace')
                        }
                        className="px-2.5 py-2 rounded-xl border border-emerald-300 bg-white text-xs font-semibold text-stone-700"
                        title="Pilih metode pemulihan file cadangan"
                      >
                        <option value="merge">Gabungkan Data Baru</option>
                        <option value="replace">Pulihkan Penuh</option>
                      </select>

                      <label className="px-3 py-2 rounded-xl bg-white hover:bg-emerald-100/60 text-[#0B4F32] border border-[#0B4F32]/50 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Restore (.json)</span>
                        <input
                          type="file"
                          accept=".json,application/json"
                          onChange={handleRestoreDatabaseFile}
                          className="hidden"
                          disabled={backupBusy}
                        />
                      </label>
                    </div>
                  </div>

                  {supabaseDiagnose && (
                    <div
                      className={`p-2.5 rounded-lg border text-xs font-medium ${
                        supabaseDiagnose.overallReady
                          ? 'bg-white border-emerald-300 text-emerald-900'
                          : 'bg-amber-50 border-amber-300 text-amber-900'
                      }`}
                    >
                      {supabaseDiagnose.recommendation}
                    </div>
                  )}

                  {backupNotice && (
                    <div className="p-2.5 rounded-lg bg-white border border-[#C59B27] text-xs font-semibold text-[#0B4F32] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#0B4F32] shrink-0" />
                      <span>{backupNotice}</span>
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-3 border-t border-gray-200">
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="px-6 py-2.5 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white font-bold text-sm shadow-md transition flex items-center gap-2"
                  >
                    {savingConfig ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    Simpan &amp; Sinkronkan Online
                  </button>
                </div>
              </form>
            )}

            {/* TAB UJIAN, PEMBAGIAN RUANG & QR */}
            {activeTab === 'selection' && canViewTab('selection') && (
              <AdminSelectionTab
                applicants={applicants}
                config={draftConfig}
                adminPassword={passwordInput || DEFAULT_ADMIN_PIN}
                onApplicantsChanged={(next) => setApplicants(next)}
                canManageRooms={['admin_utama', 'penguji', 'verifikator'].includes(staffRole)}
                canGrade={canEditExam}
                canDecideGraduation={canEditExam}
                canScanQr={['admin_utama', 'penguji', 'verifikator'].includes(staffRole)}
              />
            )}

            {/* TAB DAFTAR ULANG, CICILAN & SERAGAM */}
            {activeTab === 'reregistration' && canViewTab('reregistration') && (
              <AdminReRegistrationTab
                applicants={applicants}
                adminPassword={passwordInput || DEFAULT_ADMIN_PIN}
                onApplicantUpdated={(updated) =>
                  setApplicants((prev) => prev.map((a) => (a.id === updated.id ? updated : a)))
                }
                canVerifyFinance={canEditPayment}
              />
            )}

            {/* TAB MANAJEMEN STAF & AUDIT LOG */}
            {activeTab === 'staff_audit' && canViewTab('staff_audit') && (
              <AdminStaffAuditTab
                sessionRole={staffRole}
                adminPassword={passwordInput || DEFAULT_ADMIN_PIN}
                refreshSignal={staffAuditRefreshTick}
              />
            )}

            {/* TAB 2: KELOLA PENGUMUMAN (ADD / EDIT / DELETE) */}
            {activeTab === 'pengumuman' && (
              <form
                onSubmit={handleSaveConfig}
                className="p-6 max-h-[72vh] overflow-y-auto space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 pb-4">
                  <div>
                    <h4 className="text-base font-bold text-[#0B4F32]">
                      Manajemen Kartu Pengumuman PSB
                    </h4>
                    <p className="text-xs text-gray-500">
                      Tambah kartu pengumuman baru, ubah isi rincian persyaratan, atau hapus
                      pengumuman.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddAnnouncement}
                    className="px-4 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                  >
                    <Plus className="w-4 h-4" />
                    Tambah Kartu Pengumuman Baru
                  </button>
                </div>

                {draftConfig.announcements.length === 0 ? (
                  <div className="p-8 text-center rounded-2xl border border-dashed border-gray-300 text-gray-500 text-sm">
                    Belum ada kartu pengumuman. Klik tombol &ldquo;Tambah Kartu Pengumuman
                    Baru&rdquo; di atas.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {draftConfig.announcements.map((ann, idx) => (
                      <div
                        key={ann.id}
                        className={`p-5 rounded-2xl border-2 space-y-3.5 ${
                          ann.variant === 'opening'
                            ? 'border-[#0B4F32]/30 bg-emerald-50/20'
                            : 'border-red-300 bg-red-50/20'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-extrabold text-gray-700">
                              Kartu Pengumuman #{idx + 1}
                            </span>
                            <select
                              value={ann.variant}
                              onChange={(e) =>
                                handleUpdateAnnouncement(idx, {
                                  variant: e.target.value as 'opening' | 'closing'
                                })
                              }
                              className="text-xs px-2.5 py-1 rounded-lg border border-gray-300 bg-white font-semibold"
                            >
                              <option value="opening">Tema Hijau (Pembukaan / Info)</option>
                              <option value="closing">Tema Merah (Penutupan / Penting)</option>
                            </select>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDeleteAnnouncement(idx)}
                            className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold flex items-center gap-1 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Hapus
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-gray-600 mb-1">
                              Label Badge
                            </label>
                            <input
                              type="text"
                              value={ann.badgeText}
                              onChange={(e) =>
                                handleUpdateAnnouncement(idx, { badgeText: e.target.value })
                              }
                              className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs font-bold bg-white"
                              placeholder="PEMBUKAAN PENDAFTARAN"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-gray-600 mb-1">
                              Tanggal Pengumuman
                            </label>
                            <input
                              type="text"
                              value={ann.dateText}
                              onChange={(e) =>
                                handleUpdateAnnouncement(idx, { dateText: e.target.value })
                              }
                              className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                              placeholder="16 November 2026"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-bold text-gray-600 mb-1">
                              Judul Pengumuman
                            </label>
                            <input
                              type="text"
                              value={ann.title}
                              onChange={(e) =>
                                handleUpdateAnnouncement(idx, { title: e.target.value })
                              }
                              className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs font-bold bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-gray-600 mb-1">
                              Salam / Kalimat Arab (Opsional)
                            </label>
                            <input
                              type="text"
                              value={ann.arabicGreeting || ''}
                              onChange={(e) =>
                                handleUpdateAnnouncement(idx, {
                                  arabicGreeting: e.target.value
                                })
                              }
                              className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                              placeholder="بسم الله الرحمن الرحيم"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-gray-600 mb-1">
                            Isi Paragraf Pengumuman
                          </label>
                          <textarea
                            rows={3}
                            value={ann.content}
                            onChange={(e) =>
                              handleUpdateAnnouncement(idx, { content: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white"
                          />
                        </div>

                        {/* Checklist Items inside Announcement */}
                        <div className="bg-white p-3 rounded-xl border border-gray-200 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-gray-700">
                              Daftar Rincian / Persyaratan ({(ann.checklist || []).length})
                            </span>
                            <button
                              type="button"
                              onClick={() => handleAddChecklistItem(idx)}
                              className="text-[11px] font-bold text-[#0B4F32] hover:underline flex items-center gap-1"
                            >
                              <Plus className="w-3 h-3" />
                              Tambah Baris
                            </button>
                          </div>

                          <div className="space-y-1.5">
                            {(ann.checklist || []).map((item, itemIdx) => (
                              <div key={itemIdx} className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={item}
                                  onChange={(e) =>
                                    handleUpdateChecklistItem(idx, itemIdx, e.target.value)
                                  }
                                  className="flex-1 px-2.5 py-1 rounded-lg border border-gray-200 text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleDeleteChecklistItem(idx, itemIdx)}
                                  className="p-1 text-red-500 hover:bg-red-50 rounded"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex justify-end pt-3 border-t border-gray-200">
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="px-6 py-2.5 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white font-bold text-sm shadow-md transition flex items-center gap-2"
                  >
                    {savingConfig ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    Simpan Pengumuman &amp; Sinkronkan Online
                  </button>
                </div>
              </form>
            )}

            {/* TAB 3: KELOLA FORMULIR PENDAFTARAN SANTRI - SANTRIWATI BARU 2027-2028 */}
            {activeTab === 'formulir' && (
              <form
                onSubmit={handleSaveConfig}
                className="p-6 max-h-[72vh] overflow-y-auto space-y-6"
              >
                <div className="border-b border-gray-200 pb-4">
                  <h4 className="text-base font-bold text-[#0B4F32]">
                    Pengaturan Formulir Pendaftaran Santri - Santriwati Baru 2027–2028
                  </h4>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Sesuaikan judul formulir, pilihan jenjang pendidikan, serta daftar berkas
                    persyaratan yang wajib diunggah calon santri.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Judul Modal Formulir Pendaftaran
                    </label>
                    <input
                      type="text"
                      value={currentFormConfig.formTitle}
                      onChange={(e) => updateFormConfig({ formTitle: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-gray-700 mb-1">
                      Sub-Judul Modal Formulir Pendaftaran
                    </label>
                    <input
                      type="text"
                      value={currentFormConfig.formSubtitle}
                      onChange={(e) => updateFormConfig({ formSubtitle: e.target.value })}
                      className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                </div>

                {/* Pilihan Jenjang Pendidikan CRUD */}
                <div className="p-4 rounded-2xl border border-gray-200 bg-gray-50/60 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h5 className="text-xs font-bold text-[#0B4F32] uppercase tracking-wider">
                        Pilihan Jenjang Pendidikan ({currentFormConfig.availableLevels.length})
                      </h5>
                      <p className="text-[11px] text-gray-500">
                        Daftar pilihan jenjang pada dropdown formulir pendaftaran santri baru.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newLevelInput}
                        onChange={(e) => setNewLevelInput(e.target.value)}
                        placeholder="Contoh: Tahfizh Takhassus"
                        className="px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                      />
                      <button
                        type="button"
                        onClick={handleAddEducationLevel}
                        className="px-3 py-1.5 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Tambah Jenjang
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {currentFormConfig.availableLevels.map((lvl, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-2 bg-white p-2 rounded-xl border border-gray-200"
                      >
                        <input
                          type="text"
                          value={lvl}
                          onChange={(e) => handleUpdateEducationLevel(idx, e.target.value)}
                          className="flex-1 px-2.5 py-1 text-xs font-bold text-gray-800 border border-transparent focus:border-gray-300 rounded-lg outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleDeleteEducationLevel(idx)}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition"
                          title="Hapus Jenjang"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Daftar Berkas Persyaratan CRUD */}
                <div className="p-4 rounded-2xl border border-gray-200 bg-gray-50/60 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h5 className="text-xs font-bold text-[#0B4F32] uppercase tracking-wider">
                        Daftar Unggah Berkas Persyaratan (
                        {currentFormConfig.requiredDocuments.length})
                      </h5>
                      <p className="text-[11px] text-gray-500">
                        Tambah, edit, atau hapus kolom unggah berkas persyaratan pada formulir. Semua
                        berkas yang diunggah santri otomatis tersimpan ke Supabase.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddRequiredDocument}
                      className="px-3.5 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Kolom Berkas Baru
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {currentFormConfig.requiredDocuments.map((doc, idx) => (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl bg-white border border-gray-200 space-y-2.5 shadow-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold text-[#0B4F32] uppercase">
                            Berkas #{idx + 1}
                          </span>
                          <div className="flex items-center gap-3">
                            <label className="flex items-center gap-1.5 text-[11px] font-semibold text-gray-600 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(doc.isPasFoto)}
                                onChange={(e) =>
                                  handleUpdateRequiredDocument(idx, {
                                    isPasFoto: e.target.checked
                                  })
                                }
                                className="rounded text-[#0B4F32]"
                              />
                              Fitur Pas Foto (Latar Merah/Biru)
                            </label>
                            <button
                              type="button"
                              onClick={() => handleDeleteRequiredDocument(idx)}
                              className="p-1 text-red-600 hover:bg-red-50 rounded-lg"
                              title="Hapus Berkas"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-gray-500 mb-0.5">
                            Nama Berkas Persyaratan
                          </label>
                          <input
                            type="text"
                            value={doc.label}
                            onChange={(e) =>
                              handleUpdateRequiredDocument(idx, { label: e.target.value })
                            }
                            className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-bold"
                            placeholder="Contoh: Akta Kelahiran"
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold text-gray-500 mb-0.5">
                              Keterangan / Petunjuk Format
                            </label>
                            <input
                              type="text"
                              value={doc.hint}
                              onChange={(e) =>
                                handleUpdateRequiredDocument(idx, { hint: e.target.value })
                              }
                              className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs"
                              placeholder="Format PDF atau JPG/PNG"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-gray-500 mb-0.5">
                              Kode Berkas
                            </label>
                            <input
                              type="text"
                              value={doc.docType}
                              onChange={(e) =>
                                handleUpdateRequiredDocument(idx, { docType: e.target.value })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs font-mono"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Formulir Digital Ceklis Pernyataan Persetujuan Kesediaan Belajar (Dikelola Admin & Auto-PDF) */}
                  <div className="mt-4 p-4 rounded-xl bg-white border-2 border-[#C59B27]/60 space-y-3 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2.5">
                      <div>
                        <h6 className="text-xs font-extrabold text-[#0B4F32] uppercase tracking-wider flex items-center gap-1.5">
                          <FileText className="w-3.5 h-3.5 text-[#C59B27]" />
                          Formulir Digital Pernyataan Persetujuan Kesediaan Belajar (Auto-PDF)
                        </h6>
                        <p className="text-[11px] text-gray-500 mt-0.5">
                          Pernyataan ini muncul di bagian Daftar Unggah Berkas Persyaratan. Ketika
                          pendaftar menceklis & mengklik kirim, sistem otomatis mengunduh file PDF
                          Surat Pernyataan Resmi ke perangkat mereka.
                        </p>
                      </div>
                      <label className="flex items-center gap-2 text-xs font-bold text-[#0B4F32] cursor-pointer bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
                        <input
                          type="checkbox"
                          checked={currentFormConfig.agreementEnabled ?? true}
                          onChange={(e) =>
                            updateFormConfig({ agreementEnabled: e.target.checked })
                          }
                          className="rounded text-[#0B4F32]"
                        />
                        <span>Aktif &amp; Wajib Diceklis</span>
                      </label>
                    </div>

                    <div className="space-y-2.5">
                      <div>
                        <label className="block text-[10px] font-bold text-gray-500 mb-0.5">
                          Judul Kartu Pernyataan pada Formulir
                        </label>
                        <input
                          type="text"
                          value={
                            currentFormConfig.agreementTitle ??
                            DEFAULT_PSB_CONFIG.formConfig!.agreementTitle ??
                            ''
                          }
                          onChange={(e) => updateFormConfig({ agreementTitle: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs font-bold"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-gray-500 mb-0.5">
                          Isi Pernyataan Resmi Kesediaan Belajar di Pondok Pesantren Trubus Iman
                          (Tampil di Formulir &amp; Tercetak pada PDF Resmi)
                        </label>
                        <textarea
                          rows={6}
                          value={
                            currentFormConfig.agreementStatementText ??
                            DEFAULT_PSB_CONFIG.formConfig!.agreementStatementText ??
                            ''
                          }
                          onChange={(e) =>
                            updateFormConfig({ agreementStatementText: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs leading-relaxed"
                          placeholder="Tuliskan poin-poin pernyataan kesediaan belajar dan penyerahan pendidikan santri kepada Pondok Pesantren Trubus Iman..."
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-gray-500 mb-0.5">
                          Teks Label Kotak Ceklis Persetujuan
                        </label>
                        <input
                          type="text"
                          value={
                            currentFormConfig.agreementCheckLabel ??
                            DEFAULT_PSB_CONFIG.formConfig!.agreementCheckLabel ??
                            ''
                          }
                          onChange={(e) =>
                            updateFormConfig({ agreementCheckLabel: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-gray-300 text-xs font-semibold"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end pt-3 border-t border-gray-200">
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="px-6 py-2.5 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white font-bold text-sm shadow-md transition flex items-center gap-2"
                  >
                    {savingConfig ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    Simpan Pengaturan Formulir &amp; Sinkronkan Online
                  </button>
                </div>
              </form>
            )}

            {/* TAB 5: PROFIL APLIKASI, TOMBOL SOSIAL MEDIA & GOOGLE MAPS */}
            {activeTab === 'profil_maps' && (
              <form
                onSubmit={handleSaveConfig}
                className="p-6 max-h-[72vh] overflow-y-auto space-y-6"
              >
                {/* Section A: Informasi Pondok Pesantren Trubus Iman */}
                <div className="space-y-4">
                  <div className="border-b border-gray-200 pb-2">
                    <h4 className="text-sm font-bold text-[#0B4F32] flex items-center gap-2">
                      <MapPin className="w-4 h-4" />
                      Informasi Kontak & Profil Pondok Pesantren Trubus Iman
                    </h4>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="md:col-span-2">
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        Alamat Lengkap Pondok Pesantren
                      </label>
                      <input
                        type="text"
                        value={draftConfig.contact.address}
                        onChange={(e) =>
                          setDraftConfig({
                            ...draftConfig,
                            contact: { ...draftConfig.contact, address: e.target.value }
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        Nomor Telepon Resmi
                      </label>
                      <input
                        type="text"
                        value={draftConfig.contact.phone}
                        onChange={(e) =>
                          setDraftConfig({
                            ...draftConfig,
                            contact: { ...draftConfig.contact, phone: e.target.value }
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        Nomor WhatsApp Panitia PSB
                      </label>
                      <input
                        type="text"
                        value={draftConfig.contact.whatsapp}
                        onChange={(e) =>
                          setDraftConfig({
                            ...draftConfig,
                            contact: { ...draftConfig.contact, whatsapp: e.target.value }
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        Alamat E-mail Resmi
                      </label>
                      <input
                        type="text"
                        value={draftConfig.contact.email}
                        placeholder="Kosongkan jika tidak ditampilkan"
                        onChange={(e) =>
                          setDraftConfig({
                            ...draftConfig,
                            contact: { ...draftConfig.contact, email: e.target.value }
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-gray-700 mb-1">
                        Domain Website Resmi
                      </label>
                      <input
                        type="text"
                        value={draftConfig.contact.website}
                        onChange={(e) =>
                          setDraftConfig({
                            ...draftConfig,
                            contact: { ...draftConfig.contact, website: e.target.value }
                          })
                        }
                        className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-sm"
                      />
                    </div>

                    {/* Daftar Informasi & Narahubung */}
                    <div className="md:col-span-2 p-3.5 rounded-xl bg-gray-50 border border-gray-200 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="block text-xs font-bold text-[#0B4F32]">
                          Informasi dan Narahubung Resmi
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            const list = draftConfig.contact.contactPersons || [];
                            setDraftConfig({
                              ...draftConfig,
                              contact: {
                                ...draftConfig.contact,
                                contactPersons: [...list, { name: 'Narahubung Baru', phone: '' }]
                              }
                            });
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#0B4F32] hover:bg-[#083B25] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Tambah Narahubung</span>
                        </button>
                      </div>
                      <div className="space-y-2">
                        {(draftConfig.contact.contactPersons || []).map((cp, idx) => (
                          <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                            <input
                              type="text"
                              value={cp.name}
                              onChange={(e) => {
                                const next = [...(draftConfig.contact.contactPersons || [])];
                                next[idx] = { ...next[idx], name: e.target.value };
                                setDraftConfig({
                                  ...draftConfig,
                                  contact: { ...draftConfig.contact, contactPersons: next }
                                });
                              }}
                              placeholder="Nama Narahubung (misal: Ustadz Miftah)"
                              className="sm:col-span-6 px-3 py-1.5 rounded-lg border border-gray-300 text-xs bg-white"
                            />
                            <input
                              type="text"
                              value={cp.phone}
                              onChange={(e) => {
                                const next = [...(draftConfig.contact.contactPersons || [])];
                                next[idx] = { ...next[idx], phone: e.target.value };
                                setDraftConfig({
                                  ...draftConfig,
                                  contact: { ...draftConfig.contact, contactPersons: next }
                                });
                              }}
                              placeholder="Nomor HP/WA (misal: 0815-3292-0683)"
                              className="sm:col-span-5 px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-mono bg-white"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const next = (draftConfig.contact.contactPersons || []).filter(
                                  (_, i) => i !== idx
                                );
                                setDraftConfig({
                                  ...draftConfig,
                                  contact: { ...draftConfig.contact, contactPersons: next }
                                });
                              }}
                              className="sm:col-span-1 p-1.5 rounded-lg text-red-600 hover:bg-red-50 flex items-center justify-center cursor-pointer"
                              title="Hapus Narahubung"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section B: Media Sosial Resmi & Tombol Floating (Facebook, Instagram, YouTube, TikTok, WhatsApp) */}
                <div className="p-4 rounded-2xl border border-gray-200 bg-gray-50/70 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold text-[#0B4F32] flex items-center gap-2">
                        <Share2 className="w-4 h-4" />
                        Pengaturan Media Sosial Resmi (Facebook, Instagram, YouTube, TikTok &
                        WhatsApp)
                      </h4>
                      <p className="text-xs text-gray-500">
                        Atur nama akun resmi, tautan URL, serta aktifkan/nonaktifkan tampilan tombol
                        sosial media di footer dan sisi kanan layar.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {/* Facebook */}
                    <div className="p-3 rounded-xl bg-white border border-gray-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-blue-600">
                          Facebook Resmi
                        </span>
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={currentSocialLinks.showFacebook !== false}
                            onChange={(e) =>
                              updateSocialLinks({ showFacebook: e.target.checked })
                            }
                            className="rounded text-[#0B4F32]"
                          />
                          Tampilkan
                        </label>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-gray-500 mb-0.5">
                            Nama Akun Facebook
                          </label>
                          <input
                            type="text"
                            value={
                              currentSocialLinks.facebookLabel ?? 'Pesantren Trubus Iman Paser'
                            }
                            onChange={(e) =>
                              updateSocialLinks({ facebookLabel: e.target.value })
                            }
                            placeholder="Pesantren Trubus Iman Paser"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-gray-500 mb-0.5">
                            Link Facebook
                          </label>
                          <input
                            type="text"
                            value={currentSocialLinks.facebookUrl}
                            onChange={(e) => updateSocialLinks({ facebookUrl: e.target.value })}
                            placeholder="https://www.facebook.com/ponpestrubusiman"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Instagram */}
                    <div className="p-3 rounded-xl bg-white border border-gray-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-pink-600">
                          Instagram Resmi
                        </span>
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={currentSocialLinks.showInstagram !== false}
                            onChange={(e) =>
                              updateSocialLinks({ showInstagram: e.target.checked })
                            }
                            className="rounded text-[#0B4F32]"
                          />
                          Tampilkan
                        </label>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-gray-500 mb-0.5">
                            Nama Akun Instagram
                          </label>
                          <input
                            type="text"
                            value={currentSocialLinks.instagramLabel ?? '@trubus.iman'}
                            onChange={(e) =>
                              updateSocialLinks({ instagramLabel: e.target.value })
                            }
                            placeholder="@trubus.iman"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-gray-500 mb-0.5">
                            Link Instagram
                          </label>
                          <input
                            type="text"
                            value={currentSocialLinks.instagramUrl}
                            onChange={(e) => updateSocialLinks({ instagramUrl: e.target.value })}
                            placeholder="https://www.instagram.com/trubus.iman"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    {/* YouTube */}
                    <div className="p-3 rounded-xl bg-white border border-gray-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-red-600">
                          YouTube Resmi
                        </span>
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={currentSocialLinks.showYoutube !== false}
                            onChange={(e) =>
                              updateSocialLinks({ showYoutube: e.target.checked })
                            }
                            className="rounded text-[#0B4F32]"
                          />
                          Tampilkan
                        </label>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-gray-500 mb-0.5">
                            Nama Kanal YouTube
                          </label>
                          <input
                            type="text"
                            value={
                              currentSocialLinks.youtubeLabel ?? 'Ponpes Trubus Iman - Official'
                            }
                            onChange={(e) =>
                              updateSocialLinks({ youtubeLabel: e.target.value })
                            }
                            placeholder="Ponpes Trubus Iman - Official"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-gray-500 mb-0.5">
                            Link YouTube
                          </label>
                          <input
                            type="text"
                            value={currentSocialLinks.youtubeUrl}
                            onChange={(e) => updateSocialLinks({ youtubeUrl: e.target.value })}
                            placeholder="https://youtube.com/@ponpestrubusiman2"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    {/* TikTok */}
                    <div className="p-3 rounded-xl bg-white border border-gray-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-stone-900">
                          TikTok Resmi
                        </span>
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={currentSocialLinks.showTiktok !== false}
                            onChange={(e) =>
                              updateSocialLinks({ showTiktok: e.target.checked })
                            }
                            className="rounded text-[#0B4F32]"
                          />
                          Tampilkan
                        </label>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-gray-500 mb-0.5">
                            Nama Akun TikTok
                          </label>
                          <input
                            type="text"
                            value={currentSocialLinks.tiktokLabel ?? '@ponpestrubusiman'}
                            onChange={(e) =>
                              updateSocialLinks({ tiktokLabel: e.target.value })
                            }
                            placeholder="@ponpestrubusiman"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-gray-500 mb-0.5">
                            Link TikTok
                          </label>
                          <input
                            type="text"
                            value={
                              currentSocialLinks.tiktokUrl ??
                              'https://www.tiktok.com/@ponpestrubusiman'
                            }
                            onChange={(e) => updateSocialLinks({ tiktokUrl: e.target.value })}
                            placeholder="https://www.tiktok.com/@ponpestrubusiman"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    {/* WhatsApp */}
                    <div className="md:col-span-2 p-3 rounded-xl bg-white border border-gray-200 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-emerald-700">
                          Tombol WhatsApp (WA Panitia PSB)
                        </span>
                        <label className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={currentSocialLinks.showWhatsapp !== false}
                            onChange={(e) =>
                              updateSocialLinks({ showWhatsapp: e.target.checked })
                            }
                            className="rounded text-[#0B4F32]"
                          />
                          Tampilkan
                        </label>
                      </div>
                      <input
                        type="text"
                        value={currentSocialLinks.whatsappUrl}
                        onChange={(e) => updateSocialLinks({ whatsappUrl: e.target.value })}
                        placeholder="https://wa.me/6281532920683"
                        className="w-full px-3 py-1.5 rounded-lg border border-gray-300 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Section C: Pengaturan Google Maps Pondok Pesantren Trubus Iman */}
                <div className="p-4 rounded-2xl border border-gray-200 bg-gray-50/70 space-y-4">
                  <div>
                    <h4 className="text-sm font-bold text-[#0B4F32]">
                      Pengaturan Peta Lokasi Google Maps Pondok Pesantren Trubus Iman
                    </h4>
                    <p className="text-xs text-gray-500">
                      Ketik nama tempat atau alamat untuk menghasilkan peta Google Maps secara
                      otomatis, atau masukkan URL Embed & URL Eksternal Google Maps.
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={mapsSearchQuery}
                      onChange={(e) => setMapsSearchQuery(e.target.value)}
                      placeholder="Ketik nama lokasi / alamat pesantren..."
                      className="flex-1 min-w-[240px] px-3.5 py-2 rounded-xl border border-gray-300 text-xs bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleApplyMapsQuery}
                      className="px-4 py-2 rounded-xl bg-[#C59B27] hover:bg-[#b0891e] text-[#06301E] font-bold text-xs transition"
                    >
                      Atur Peta Otomatis dari Nama Lokasi
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">
                        URL Google Maps Embed (Iframe)
                      </label>
                      <input
                        type="text"
                        value={draftConfig.contact.mapsEmbedUrl}
                        onChange={(e) =>
                          setDraftConfig({
                            ...draftConfig,
                            contact: { ...draftConfig.contact, mapsEmbedUrl: e.target.value }
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">
                        URL Tombol &ldquo;Buka di Maps&rdquo; (Tautan Eksternal)
                      </label>
                      <input
                        type="text"
                        value={draftConfig.contact.mapsExternalUrl}
                        onChange={(e) =>
                          setDraftConfig({
                            ...draftConfig,
                            contact: {
                              ...draftConfig.contact,
                              mapsExternalUrl: e.target.value
                            }
                          })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white font-mono"
                      />
                    </div>
                  </div>

                  {/* Live Preview Google Maps */}
                  <div className="rounded-xl overflow-hidden border border-gray-300 h-48 bg-gray-200">
                    <iframe
                      title="Preview Peta Lokasi Pondok Pesantren Trubus Iman"
                      src={draftConfig.contact.mapsEmbedUrl}
                      className="w-full h-full border-0"
                      loading="lazy"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-3 border-t border-gray-200">
                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="px-6 py-2.5 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white font-bold text-sm shadow-md transition flex items-center gap-2"
                  >
                    {savingConfig ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4" />
                    )}
                    Simpan Profil, Sosmed &amp; Maps Online
                  </button>
                </div>
              </form>
            )}

            {/* TAB 6: MANAJEMEN DATA CALON SANTRI - SANTRIWATI & STATUS KELULUSAN */}
            {activeTab === 'applicants' && (
              <div className="p-6 max-h-[72vh] overflow-y-auto space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-gray-900">
                      Manajemen Data Calon Santri - Santriwati & Status Kelulusan
                    </h4>
                    <p className="text-xs text-gray-500">
                      {isReadOnlyRole
                        ? 'Mode Pimpinan (Hanya-Baca): Anda dapat memantau, memfilter, dan mengekspor rekap data pendaftar.'
                        : 'Pencarian, Filter Berkas Belum Lengkap, Ekspor Massal (Excel/PDF), serta Antrean WhatsApp Resmi.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {canEditWa && (
                      <button
                        type="button"
                        onClick={() => setShowWaQueuePanel((prev) => !prev)}
                        className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition cursor-pointer ${
                          showWaQueuePanel
                            ? 'bg-[#25D366] text-white border-[#1ebe5a]'
                            : 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100'
                        }`}
                      >
                        <Send className="w-3.5 h-3.5" />
                        Antrean WA Massal ({waQueue.filter((q) => q.status === 'Antrean').length})
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleExportExcel}
                      disabled={filteredApplicants.length === 0}
                      className="px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
                      title="Ekspor data santri terfilter atau terpilih ke format Microsoft Excel (.xls)"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      Ekspor Excel ({selectedApplicantIds.length || filteredApplicants.length})
                    </button>
                    <button
                      type="button"
                      onClick={handleExportBulkPdf}
                      disabled={exportingBulkPdf || filteredApplicants.length === 0}
                      className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer disabled:opacity-50"
                      title="Ekspor rekap data santri terfilter atau terpilih ke PDF multi-halaman"
                    >
                      {exportingBulkPdf ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FileDown className="w-3.5 h-3.5" />
                      )}
                      Ekspor PDF Massal
                    </button>
                    {canEditBiodata && (
                      <button
                        type="button"
                        onClick={handleOpenAddSantri}
                        className="px-3 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Tambah Santri
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void loadApplicants();
                        void loadWhatsAppState();
                        void syncFullStateToCloud(draftConfig);
                      }}
                      className="px-3 py-2 rounded-xl border border-gray-300 text-xs font-bold text-gray-700 hover:bg-gray-100"
                    >
                      Segarkan
                    </button>
                  </div>
                </div>

                {/* SEARCH & FILTER BAR */}
                <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative flex-1 min-w-[240px]">
                      <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari Nama, No. Pendaftaran, No. Tes, NIK, NISN, WA, atau Sekolah Asal..."
                        className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-300 text-xs bg-white focus:border-[#0B4F32] outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-gray-600">
                      <Filter className="w-3.5 h-3.5 text-[#0B4F32]" />
                      <span>Filter:</span>
                    </div>
                    <select
                      value={filterLevel}
                      onChange={(e) => setFilterLevel(e.target.value)}
                      className="px-2.5 py-2 rounded-xl border border-gray-300 text-xs bg-white font-semibold"
                    >
                      <option value="ALL">Semua Jenjang</option>
                      {currentFormConfig.availableLevels.map((lvl) => (
                        <option key={lvl} value={lvl}>
                          {lvl}
                        </option>
                      ))}
                    </select>
                    <select
                      value={filterGender}
                      onChange={(e) => setFilterGender(e.target.value)}
                      className="px-2.5 py-2 rounded-xl border border-gray-300 text-xs bg-white font-semibold"
                    >
                      <option value="ALL">Putra & Putri</option>
                      <option value="Putra">Putra</option>
                      <option value="Putri">Putri</option>
                    </select>
                    <select
                      value={filterStage}
                      onChange={(e) => setFilterStage(e.target.value)}
                      className="px-2.5 py-2 rounded-xl border border-gray-300 text-xs bg-white font-semibold"
                    >
                      <option value="ALL">Semua Tahap (1-6)</option>
                      <option value="1">1. Data Masuk</option>
                      <option value="2">2. Verifikasi</option>
                      <option value="3">3. Upload adm. PSB 300</option>
                      <option value="4">4. Ujian</option>
                      <option value="5">5. Penilaian</option>
                      <option value="6">6. Pengumuman</option>
                    </select>
                    <select
                      value={filterGraduation}
                      onChange={(e) => setFilterGraduation(e.target.value)}
                      className="px-2.5 py-2 rounded-xl border border-gray-300 text-xs bg-white font-semibold"
                    >
                      <option value="ALL">Semua Kelulusan</option>
                      <option value="Belum Ditentukan">Belum Ditentukan</option>
                      <option value="Lulus Seleksi">Lulus Seleksi</option>
                      <option value="Cadangan">Cadangan</option>
                      <option value="Tidak Lulus">Tidak Lulus</option>
                    </select>
                    <select
                      value={filterAdm300}
                      onChange={(e) => setFilterAdm300(e.target.value)}
                      className="px-2.5 py-2 rounded-xl border border-gray-300 text-xs bg-white font-semibold"
                    >
                      <option value="ALL">Semua Adm. 300</option>
                      <option value="VERIFIED">✓ Adm. 300 Terverifikasi</option>
                      <option value="UPLOADED_ONLY">Menunggu Ceklis Admin</option>
                      <option value="MISSING">Belum Upload Adm. 300</option>
                    </select>
                    <select
                      value={filterWaStatus}
                      onChange={(e) => setFilterWaStatus(e.target.value)}
                      className="px-2.5 py-2 rounded-xl border border-gray-300 text-xs bg-white font-semibold"
                    >
                      <option value="ALL">Semua Status WA</option>
                      <option value="Belum Dikirim">WA Belum Dikirim</option>
                      <option value="Antrean">WA Dalam Antrean</option>
                      <option value="Sudah Dikirim">✓ WA Sudah Dikirim</option>
                      <option value="Gagal">WA Gagal</option>
                    </select>
                    <select
                      value={filterDocCompleteness}
                      onChange={(e) =>
                        setFilterDocCompleteness(
                          e.target.value as 'ALL' | 'INCOMPLETE' | 'COMPLETE'
                        )
                      }
                      className="px-2.5 py-2 rounded-xl border border-gray-300 text-xs bg-white font-semibold"
                    >
                      <option value="ALL">Semua Kelengkapan Berkas</option>
                      <option value="INCOMPLETE">
                        Berkas Belum Lengkap ({incompleteDocApplicantsCount})
                      </option>
                      <option value="COMPLETE">✓ Berkas Wajib Lengkap</option>
                    </select>
                    <button
                      type="button"
                      onClick={() =>
                        setFilterDocCompleteness((prev) =>
                          prev === 'INCOMPLETE' ? 'ALL' : 'INCOMPLETE'
                        )
                      }
                      className={`px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                        filterDocCompleteness === 'INCOMPLETE'
                          ? 'bg-amber-600 text-white border-amber-700'
                          : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
                      }`}
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Berkas Belum Lengkap ({incompleteDocApplicantsCount})</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-600">
                    <div>
                      Menampilkan <strong>{filteredApplicants.length}</strong> dari{' '}
                      <strong>{applicants.length}</strong> pendaftar ·{' '}
                      <span className="text-emerald-700 font-bold">
                        Sudah Dikirim WA:{' '}
                        {applicants.filter((a) => a.waSentStatus === 'Sudah Dikirim').length}
                      </span>{' '}
                      ·{' '}
                      <span className="text-amber-700 font-bold">
                        Belum Dikirim:{' '}
                        {
                          applicants.filter(
                            (a) => (a.waSentStatus || 'Belum Dikirim') === 'Belum Dikirim'
                          ).length
                        }
                      </span>
                    </div>
                    {selectedApplicantIds.length > 0 && canEditWa && (
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#0B4F32]">
                          {selectedApplicantIds.length} santri dipilih
                        </span>
                        <button
                          type="button"
                          onClick={() => handleEnqueueSelectedWa()}
                          className="px-2.5 py-1 rounded-lg bg-[#25D366] text-white font-bold hover:bg-[#1ebe5a] cursor-pointer"
                        >
                          + Masukkan Antrean WA
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedApplicantIds([])}
                          className="text-gray-500 underline"
                        >
                          Batal Pilih
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* PANEL ANTREAN PESAN MASSAL & INTEGRASI WHATSAPP API RESMI */}
                {showWaQueuePanel && (
                  <div className="p-4 rounded-2xl border-2 border-emerald-300 bg-emerald-50/40 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-200 pb-2.5">
                      <div>
                        <h5 className="text-sm font-bold text-[#06301E] flex items-center gap-2">
                          <MessageCircle className="w-4 h-4 text-[#25D366]" />
                          Antrean Pesan Massal & Integrasi WhatsApp API Resmi
                        </h5>
                        <p className="text-[11px] text-gray-600">
                          Mode Aktif:{' '}
                          <strong>
                            {waConfig.providerMode === 'meta_cloud_api'
                              ? 'Meta WhatsApp Cloud API Resmi'
                              : waConfig.providerMode === 'custom_gateway'
                              ? 'Gateway WhatsApp HTTPS Resmi'
                              : 'Mode Semi-Otomatis (Antrean + wa.me)'}
                          </strong>{' '}
                          {waConfig.hasApiToken && '· Token API Tersimpan Aman di Server'}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setShowWaConfigForm((prev) => !prev)}
                          className="px-3 py-1.5 rounded-xl border border-gray-300 bg-white text-xs font-bold text-gray-700 flex items-center gap-1 hover:bg-gray-100"
                        >
                          <Settings className="w-3.5 h-3.5" />
                          Pengaturan WhatsApp API Resmi
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowWaQueuePanel(false)}
                          className="px-2.5 py-1.5 rounded-xl text-xs font-bold text-gray-500 hover:text-gray-800"
                        >
                          Tutup
                        </button>
                      </div>
                    </div>

                    {waNotice && (
                      <div className="p-2.5 rounded-xl bg-white border border-emerald-200 text-xs font-semibold text-emerald-800">
                        {waNotice}
                      </div>
                    )}

                    {showWaConfigForm && isMainAdmin && (
                      <form
                        onSubmit={handleSaveWaGatewayConfig}
                        className="p-3.5 rounded-xl bg-white border border-gray-200 space-y-3"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                          <div>
                            <label className="block text-[11px] font-bold text-gray-700 mb-1">
                              Provider WhatsApp
                            </label>
                            <select
                              value={waConfig.providerMode}
                              onChange={(e) =>
                                setWaConfig({
                                  ...waConfig,
                                  providerMode: e.target.value as WhatsAppProviderMode
                                })
                              }
                              className="w-full px-2.5 py-2 rounded-lg border border-gray-300 text-xs font-semibold"
                            >
                              <option value="manual_wa_me">Semi-Otomatis (Antrean & wa.me)</option>
                              <option value="meta_cloud_api">Meta WhatsApp Cloud API Resmi</option>
                              <option value="custom_gateway">Gateway WhatsApp HTTPS Resmi</option>
                            </select>
                          </div>
                          {waConfig.providerMode === 'meta_cloud_api' && (
                            <div>
                              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                                Meta Phone Number ID
                              </label>
                              <input
                                type="text"
                                value={waConfig.phoneNumberId}
                                onChange={(e) =>
                                  setWaConfig({ ...waConfig, phoneNumberId: e.target.value })
                                }
                                placeholder="123456789012345"
                                className="w-full px-2.5 py-2 rounded-lg border border-gray-300 text-xs font-mono"
                              />
                            </div>
                          )}
                          {waConfig.providerMode === 'custom_gateway' && (
                            <div>
                              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                                Endpoint Gateway HTTPS
                              </label>
                              <input
                                type="url"
                                value={waConfig.apiUrl}
                                onChange={(e) =>
                                  setWaConfig({ ...waConfig, apiUrl: e.target.value })
                                }
                                placeholder="https://api.gateway-wa.id/send"
                                className="w-full px-2.5 py-2 rounded-lg border border-gray-300 text-xs font-mono"
                              />
                            </div>
                          )}
                          <div>
                            <label className="block text-[11px] font-bold text-gray-700 mb-1">
                              Bearer Token API {waConfig.hasApiToken ? '(Tersimpan)' : ''}
                            </label>
                            <input
                              type="password"
                              value={waTokenInput}
                              onChange={(e) => setWaTokenInput(e.target.value)}
                              placeholder={
                                waConfig.hasApiToken
                                  ? '•••••••• (isi untuk ganti token)'
                                  : 'Masukkan Token API Resmi...'
                              }
                              className="w-full px-2.5 py-2 rounded-lg border border-gray-300 text-xs"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={waBusy}
                            className="px-3.5 py-2 rounded-lg bg-[#0B4F32] text-white text-xs font-bold hover:bg-[#083B25] cursor-pointer"
                          >
                            Simpan Pengaturan API
                          </button>
                        </div>

                        {/* Auto-Event Triggers */}
                        <div className="pt-2.5 border-t border-gray-100 space-y-1.5">
                          <div className="text-[11px] font-bold text-[#0B4F32]">
                            Pemicu Notifikasi WhatsApp Otomatis (Event-Based Auto Queue / Send):
                          </div>
                          <div className="flex flex-wrap gap-3 text-[11px] text-gray-700">
                            {(
                              [
                                ['onRegister', 'Saat Pendaftaran Baru'],
                                ['onDocRevision', 'Saat Status Berkas Perlu Perbaikan'],
                                ['onAdm300Verified', 'Saat Adm. 300 Terverifikasi'],
                                ['onGraduated', 'Saat Keputusan Kelulusan Ditetapkan'],
                                ['onReRegVerified', 'Saat Daftar Ulang Disahkan Bendahara']
                              ] as Array<[keyof WhatsAppAutoEventsConfig, string]>
                            ).map(([eventKey, eventLabel]) => {
                              const currentEvents: WhatsAppAutoEventsConfig = {
                                onRegister: true,
                                onDocRevision: true,
                                onAdm300Verified: true,
                                onGraduated: true,
                                onReRegVerified: true,
                                ...(waConfig.autoEvents || {})
                              };
                              return (
                                <label
                                  key={eventKey}
                                  className="inline-flex items-center gap-1.5 font-semibold cursor-pointer"
                                >
                                  <input
                                    type="checkbox"
                                    checked={Boolean(currentEvents[eventKey])}
                                    onChange={(e) =>
                                      setWaConfig({
                                        ...waConfig,
                                        autoEvents: {
                                          ...currentEvents,
                                          [eventKey]: e.target.checked
                                        }
                                      })
                                    }
                                    className="accent-[#0B4F32]"
                                  />
                                  <span>{eventLabel}</span>
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      </form>
                    )}

                    <div className="flex flex-wrap items-end gap-2.5">
                      <div className="min-w-[220px]">
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Template Pesan WhatsApp
                        </label>
                        <select
                          value={waTemplate}
                          onChange={(e) => setWaTemplate(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-semibold bg-white"
                        >
                          <option value="Pengumuman Kelulusan & BSI-VA">
                            Pengumuman Kelulusan & BSI-VA
                          </option>
                          <option value="Pengingat Adm. PSB 300">
                            Pengingat Upload Adm. PSB 300
                          </option>
                          <option value="Jadwal Ujian Seleksi">
                            Jadwal & Nomor Urut Ujian Seleksi
                          </option>
                          <option value="Pesan Khusus">Pesan Khusus (Custom Variabel)</option>
                        </select>
                      </div>
                      {waTemplate === 'Pesan Khusus' && (
                        <input
                          type="text"
                          value={waCustomMessage}
                          onChange={(e) => setWaCustomMessage(e.target.value)}
                          placeholder="Gunakan {{nama}}, {{noreg}}, {{status}}, {{bsiva}}..."
                          className="flex-1 min-w-[220px] px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white"
                        />
                      )}
                      <button
                        type="button"
                        disabled={waBusy}
                        onClick={() => handleEnqueueSelectedWa()}
                        className="px-3.5 py-2 rounded-xl bg-[#0B4F32] text-white text-xs font-bold hover:bg-[#083B25] cursor-pointer"
                      >
                        {selectedApplicantIds.length > 0
                          ? `Antrekan ${selectedApplicantIds.length} Santri Terpilih`
                          : 'Antrekan Semua yg Belum Dikirim'}
                      </button>
                      <button
                        type="button"
                        disabled={waBusy || waQueue.filter((q) => q.status === 'Antrean').length === 0}
                        onClick={() =>
                          handleProcessWaQueue(waConfig.providerMode === 'manual_wa_me')
                        }
                        className="px-3.5 py-2 rounded-xl bg-[#25D366] text-white text-xs font-bold hover:bg-[#1ebe5a] cursor-pointer disabled:opacity-50"
                      >
                        {waConfig.providerMode === 'manual_wa_me'
                          ? 'Tandai Semua Antrean Sudah Dikirim'
                          : 'Kirim Antrean via WhatsApp API Resmi'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const remaining = await deleteWhatsAppQueueItem(
                            'clear-completed',
                            passwordInput || DEFAULT_ADMIN_PIN
                          );
                          setWaQueue(remaining);
                        }}
                        className="px-3 py-2 rounded-xl border border-gray-300 bg-white text-xs font-bold text-gray-700 hover:bg-gray-100"
                      >
                        Bersihkan Selesai
                      </button>
                    </div>

                    {waQueue.length > 0 && (
                      <div className="max-h-48 overflow-y-auto rounded-xl border border-gray-200 bg-white divide-y divide-gray-100 text-xs">
                        {waQueue.slice(0, 20).map((q) => {
                          const rawDigits = (q.whatsapp || '').replace(/\D/g, '');
                          const phone62 = rawDigits.startsWith('0')
                            ? `62${rawDigits.slice(1)}`
                            : rawDigits.startsWith('62')
                            ? rawDigits
                            : `62${rawDigits}`;
                          return (
                            <div
                              key={q.id}
                              className="px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div>
                                <span className="font-bold text-gray-900">{q.recipientName}</span>{' '}
                                <span className="font-mono text-[11px] text-gray-500">
                                  ({q.whatsapp}) · {q.templateName}
                                </span>
                                {q.error && (
                                  <div className="text-[10px] text-red-600">{q.error}</div>
                                )}
                              </div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    q.status === 'Sudah Dikirim'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : q.status === 'Gagal'
                                      ? 'bg-red-100 text-red-700'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {q.status}
                                </span>
                                {q.status !== 'Sudah Dikirim' && (
                                  <a
                                    href={`https://wa.me/${phone62}?text=${encodeURIComponent(
                                      q.message
                                    )}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() =>
                                      handleMarkRowWaStatus(q.applicantId, 'Sudah Dikirim', q.id)
                                    }
                                    className="px-2 py-1 rounded bg-[#25D366] text-white text-[10px] font-bold"
                                  >
                                    Kirim via wa.me
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Inline Modal Form for Add / Edit Santri */}
                {showSantriForm && (
                  <form
                    onSubmit={handleSaveSantriForm}
                    className="p-5 rounded-2xl border-2 border-[#0B4F32]/30 bg-emerald-50/30 space-y-4"
                  >
                    <div className="flex items-center justify-between border-b border-emerald-200 pb-2.5">
                      <h5 className="text-sm font-bold text-[#0B4F32]">
                        {editingSantriId
                          ? 'Edit Biodata Calon Santri - Santriwati'
                          : 'Tambah Calon Santri - Santriwati Baru'}
                      </h5>
                      <button
                        type="button"
                        onClick={() => setShowSantriForm(false)}
                        className="text-xs font-bold text-gray-500 hover:text-gray-800"
                      >
                        Tutup Form
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Nama Lengkap Santri *
                        </label>
                        <input
                          type="text"
                          required
                          value={santriForm.fullName}
                          onChange={(e) =>
                            setSantriForm({ ...santriForm, fullName: e.target.value })
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          NIK (16 Digit) *
                        </label>
                        <input
                          type="text"
                          required
                          value={santriForm.nik}
                          onChange={(e) =>
                            setSantriForm({ ...santriForm, nik: e.target.value })
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          NISN
                        </label>
                        <input
                          type="text"
                          value={santriForm.nisn}
                          onChange={(e) =>
                            setSantriForm({ ...santriForm, nisn: e.target.value })
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Jenis Kelamin
                        </label>
                        <select
                          value={santriForm.gender}
                          onChange={(e) =>
                            setSantriForm({
                              ...santriForm,
                              gender: e.target.value as 'Putra' | 'Putri'
                            })
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                        >
                          <option value="Putra">Putra (Santri)</option>
                          <option value="Putri">Putri (Santriwati)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Jenjang Pendidikan
                        </label>
                        <select
                          value={santriForm.level}
                          onChange={(e) =>
                            setSantriForm({ ...santriForm, level: e.target.value })
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                        >
                          {currentFormConfig.availableLevels.map((lvl) => (
                            <option key={lvl} value={lvl}>
                              {lvl}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Asal Sekolah
                        </label>
                        <input
                          type="text"
                          value={santriForm.previousSchool}
                          onChange={(e) =>
                            setSantriForm({
                              ...santriForm,
                              previousSchool: e.target.value
                            })
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Nama Orang Tua / Wali
                        </label>
                        <input
                          type="text"
                          value={santriForm.parentName}
                          onChange={(e) =>
                            setSantriForm({ ...santriForm, parentName: e.target.value })
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Nomor WhatsApp Aktif
                        </label>
                        <input
                          type="text"
                          value={santriForm.whatsapp}
                          onChange={(e) =>
                            setSantriForm({ ...santriForm, whatsapp: e.target.value })
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Nomor Rekening BSI-VA
                        </label>
                        <input
                          type="text"
                          value={santriForm.bsiVaNumber}
                          onChange={(e) =>
                            setSantriForm({ ...santriForm, bsiVaNumber: e.target.value })
                          }
                          placeholder="Contoh: 900120270001"
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs font-mono bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Kelas yang Dituju
                        </label>
                        <input
                          type="text"
                          value={santriForm.targetClass}
                          onChange={(e) =>
                            setSantriForm({ ...santriForm, targetClass: e.target.value })
                          }
                          placeholder={`Contoh: KELAS 7 ${santriForm.level}`}
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Kota / Kabupaten
                        </label>
                        <input
                          type="text"
                          value={santriForm.city}
                          onChange={(e) =>
                            setSantriForm({ ...santriForm, city: e.target.value })
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Provinsi
                        </label>
                        <input
                          type="text"
                          value={santriForm.province}
                          onChange={(e) =>
                            setSantriForm({ ...santriForm, province: e.target.value })
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Nama Ayah
                        </label>
                        <input
                          type="text"
                          value={santriForm.fatherName}
                          onChange={(e) =>
                            setSantriForm({ ...santriForm, fatherName: e.target.value })
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Nama Ibu
                        </label>
                        <input
                          type="text"
                          value={santriForm.motherName}
                          onChange={(e) =>
                            setSantriForm({ ...santriForm, motherName: e.target.value })
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          NPSN Sekolah Asal
                        </label>
                        <input
                          type="text"
                          value={santriForm.previousSchoolNpsn}
                          onChange={(e) =>
                            setSantriForm({ ...santriForm, previousSchoolNpsn: e.target.value })
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Alamat Domisili
                        </label>
                        <input
                          type="text"
                          value={santriForm.address}
                          onChange={(e) =>
                            setSantriForm({ ...santriForm, address: e.target.value })
                          }
                          className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowSantriForm(false)}
                        className="px-4 py-1.5 rounded-xl border border-gray-300 text-xs font-bold text-gray-700 bg-white"
                      >
                        Batal
                      </button>
                      <button
                        type="submit"
                        disabled={savingSantri}
                        className="px-5 py-1.5 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        {savingSantri ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        Simpan Data Santri ke Supabase
                      </button>
                    </div>
                  </form>
                )}

                {loadingApplicants ? (
                  <div className="py-12 text-center text-gray-500 flex items-center justify-center gap-2">
                    <Loader2 className="w-5 h-5 animate-spin text-[#0B4F32]" />
                    <span>Memuat data pendaftar...</span>
                  </div>
                ) : filteredApplicants.length === 0 ? (
                  <div className="py-12 text-center text-gray-500 text-xs">
                    Tidak ada data calon santri yang sesuai dengan kata kunci pencarian atau filter.
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="overflow-x-auto border border-gray-200 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#0B4F32] text-white">
                            <th className="p-3 w-8 text-center">
                              <input
                                type="checkbox"
                                checked={
                                  paginatedApplicants.length > 0 &&
                                  paginatedApplicants.every((a) =>
                                    selectedApplicantIds.includes(a.id)
                                  )
                                }
                                onChange={toggleSelectAllOnPage}
                                title="Pilih semua pada halaman ini"
                                className="w-4 h-4 accent-[#C59B27] cursor-pointer"
                              />
                            </th>
                            <th className="p-3 font-bold">No. Reg & Nama</th>
                            <th className="p-3 font-bold">Jenjang</th>
                            <th className="p-3 font-bold">Rekening BSI-VA</th>
                            <th className="p-3 font-bold">Berkas Supabase</th>
                            <th className="p-3 font-bold">Tahap Seleksi (1-6)</th>
                            <th className="p-3 font-bold">Status Verifikasi</th>
                            <th className="p-3 font-bold">Nilai Ujian</th>
                            <th className="p-3 font-bold">Kelulusan</th>
                            <th className="p-3 font-bold">Status Kirim WA</th>
                            <th className="p-3 font-bold text-center">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {paginatedApplicants.map((applicant) => (
                            <tr
                              key={applicant.id}
                              className={`hover:bg-gray-50 ${
                                selectedApplicantIds.includes(applicant.id) ? 'bg-emerald-50/40' : ''
                              }`}
                            >
                              <td className="p-3 text-center">
                                <input
                                  type="checkbox"
                                  checked={selectedApplicantIds.includes(applicant.id)}
                                  onChange={() => toggleSelectApplicant(applicant.id)}
                                  className="w-4 h-4 accent-[#0B4F32] cursor-pointer"
                                />
                              </td>
                              <td className="p-3">
                                <div className="font-mono font-bold text-[#0B4F32]">
                                  {applicant.registrationNumber}
                                </div>
                                {applicant.examQueueNumber ? (
                                  <div className="inline-flex items-center gap-1 px-2 py-0.5 my-0.5 rounded bg-[#0B4F32] text-[#E5C158] font-mono text-[10px] font-extrabold">
                                    No. Urut Tes: {applicant.examQueueNumber}
                                  </div>
                                ) : (
                                  <div className="text-[10px] text-amber-700 font-semibold">
                                    Belum Upload Adm. PSB 300
                                  </div>
                                )}
                                <div className="font-bold text-gray-900">{applicant.fullName}</div>
                                <div className="text-gray-500">
                                  NIK: {applicant.nik} · WA: {applicant.whatsapp}
                                </div>
                              </td>
                            <td className="p-3 font-semibold">
                              {applicant.level}
                              <div className="text-gray-500 font-normal">{applicant.gender}</div>
                            </td>
                            <td className="p-3">
                              <input
                                type="text"
                                disabled={!canEditBiodata && !canEditPayment}
                                value={applicant.bsiVaNumber ?? ''}
                                placeholder="90012027xxxx"
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setApplicants((prev) =>
                                    prev.map((a) =>
                                      a.id === applicant.id ? { ...a, bsiVaNumber: val } : a
                                    )
                                  );
                                }}
                                onBlur={(e) =>
                                  handleUpdateApplicantField(applicant.id, {
                                    bsiVaNumber: e.target.value
                                  })
                                }
                                className="w-32 px-2.5 py-1.5 rounded-lg border border-gray-300 font-mono text-xs font-bold text-[#0B4F32] bg-white focus:border-[#0B4F32] outline-none disabled:bg-gray-100"
                              />
                            </td>
                            <td className="p-3">
                              <div className="flex flex-col gap-1">
                                <span className="inline-flex items-center gap-1 font-semibold text-gray-700">
                                  <FileText className="w-3.5 h-3.5 text-[#0B4F32]" />
                                  {applicant.documents?.length || 0} Berkas
                                </span>
                                {(() => {
                                  const missingDocs = getMissingDocsForApplicant(applicant);
                                  return missingDocs.length > 0 ? (
                                    <span
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 text-[10px] font-bold w-fit"
                                      title={missingDocs.map((m) => m.label).join(', ')}
                                    >
                                      Kurang {missingDocs.length}: {missingDocs.map((m) => m.docType).join(', ')}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold w-fit">
                                      ✓ Berkas Wajib Lengkap
                                    </span>
                                  );
                                })()}
                                {(() => {
                                  const transferDoc = applicant.documents?.find(
                                    (d) => d.docType === 'bukti_transfer_adm'
                                  );
                                  const transferLink =
                                    applicant.paymentProofUrl ||
                                    transferDoc?.driveWebViewLink ||
                                    transferDoc?.localDataUrl;
                                  return transferLink ? (
                                    <a
                                      href={transferLink}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 hover:bg-amber-200 text-[10px] font-extrabold border border-amber-300 w-fit"
                                      title="Lihat Bukti Transfer Adm. PSB Rp 300.000 (BSI 7177124359)"
                                    >
                                      Bukti Adm. PSB 300 <ExternalLink className="w-2.5 h-2.5" />
                                    </a>
                                  ) : null;
                                })()}
                                {applicant.driveDossierLink && (
                                  <a
                                    href={applicant.driveDossierLink}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[11px] text-emerald-700 hover:underline flex items-center gap-1 font-semibold"
                                  >
                                    Dossier Supabase <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                                {applicant.documents?.map((doc, dIdx) =>
                                  doc.driveWebViewLink ? (
                                    <a
                                      key={dIdx}
                                      href={doc.driveWebViewLink}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-[10px] text-blue-600 hover:underline flex items-center gap-0.5 truncate max-w-[140px]"
                                      title={doc.label}
                                    >
                                      • {doc.label}{' '}
                                      <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                    </a>
                                  ) : null
                                )}
                                {applicant.agreementAccepted && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold w-fit">
                                    ✓ Pernyataan Belajar Disetujui
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="p-3">
                              <div className="flex flex-col gap-1.5">
                                <select
                                  disabled={isReadOnlyRole}
                                  value={applicant.currentStage}
                                  onChange={(e) => {
                                    const nextStage = Number(e.target.value) as
                                      | 1
                                      | 2
                                      | 3
                                      | 4
                                      | 5
                                      | 6;
                                    handleUpdateApplicantField(applicant.id, {
                                      currentStage: nextStage,
                                      isPaymentVerified:
                                        nextStage >= 4 ? true : applicant.isPaymentVerified
                                    });
                                  }}
                                  className="px-2 py-1.5 rounded-lg border border-gray-300 bg-white font-semibold disabled:bg-gray-100"
                                >
                                  <option value={1}>1. Data Masuk</option>
                                  <option value={2}>2. Verifikasi</option>
                                  <option value={3}>3. Upload adm. PSB 300</option>
                                  <option value={4}>4. Ujian (✓ Adm. 300)</option>
                                  <option value={5}>5. Penilaian</option>
                                  <option value={6}>6. Pengumuman</option>
                                </select>

                                {/* Tombol Ceklis Verifikasi Bukti Transfer Adm. PSB 300 & Pelaksanaan Ujian */}
                                <button
                                  type="button"
                                  disabled={!canEditPayment}
                                  onClick={() => {
                                    const nextVerified = !applicant.isPaymentVerified;
                                    const nextStage: 1 | 2 | 3 | 4 | 5 | 6 = nextVerified
                                      ? (Math.max(applicant.currentStage, 4) as
                                          | 1
                                          | 2
                                          | 3
                                          | 4
                                          | 5
                                          | 6)
                                      : applicant.currentStage === 4
                                        ? 3
                                        : applicant.currentStage;
                                    handleUpdateApplicantField(applicant.id, {
                                      isPaymentVerified: nextVerified,
                                      currentStage: nextStage,
                                      verificationStatus: nextVerified
                                        ? 'Terverifikasi'
                                        : applicant.verificationStatus
                                    });
                                  }}
                                  title="Klik untuk memverifikasi bukti transfer Adm. PSB 300.000 dengan tanda ceklis selesai pada tahap '3. Upload adm. PSB 300' dan '4. Ujian — Pelaksanaan ujian seleksi santri baru'"
                                  className={`px-2 py-1 rounded-lg text-[10px] font-extrabold flex items-center gap-1 transition cursor-pointer border disabled:opacity-60 ${
                                    applicant.isPaymentVerified || applicant.currentStage >= 4
                                      ? 'bg-emerald-700 text-white border-emerald-800 shadow-2xs'
                                      : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300'
                                  }`}
                                >
                                  <CheckCircle2
                                    className={`w-3.5 h-3.5 shrink-0 ${
                                      applicant.isPaymentVerified || applicant.currentStage >= 4
                                        ? 'text-[#E5C158]'
                                        : 'text-amber-600'
                                    }`}
                                  />
                                  <span>
                                    {applicant.isPaymentVerified || applicant.currentStage >= 4
                                      ? '✓ Adm. 300 & Ujian Selesai'
                                      : 'Ceklis Verifikasi Adm. 300'}
                                  </span>
                                </button>
                              </div>
                            </td>
                            <td className="p-3">
                              <select
                                disabled={!canEditVerification}
                                value={applicant.verificationStatus}
                                onChange={(e) => {
                                  const nextVerif = e.target
                                    .value as SantriApplicant['verificationStatus'];
                                  handleUpdateApplicantField(applicant.id, {
                                    verificationStatus: nextVerif,
                                    currentStage:
                                      nextVerif === 'Terverifikasi' && applicant.currentStage < 2
                                        ? 2
                                        : applicant.currentStage
                                  });
                                }}
                                className="px-2 py-1.5 rounded-lg border border-gray-300 bg-white font-semibold disabled:bg-gray-100"
                              >
                                <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
                                <option value="Terverifikasi">Terverifikasi</option>
                                <option value="Perlu Perbaikan">Perlu Perbaikan</option>
                              </select>
                            </td>
                            <td className="p-3">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                disabled={!canEditExam}
                                value={applicant.examScore ?? ''}
                                placeholder="0-100"
                                onChange={(e) => {
                                  const scoreVal =
                                    e.target.value === '' ? undefined : Number(e.target.value);
                                  handleUpdateApplicantField(applicant.id, {
                                    examScore: scoreVal,
                                    currentStage:
                                      scoreVal !== undefined && applicant.currentStage < 5
                                        ? 5
                                        : applicant.currentStage
                                  });
                                }}
                                className="w-16 px-2 py-1.5 rounded-lg border border-gray-300 text-center font-bold disabled:bg-gray-100"
                              />
                            </td>
                            <td className="p-3">
                              <select
                                disabled={!canEditExam}
                                value={applicant.graduationStatus}
                                onChange={(e) => {
                                  const gradVal = e.target
                                    .value as SantriApplicant['graduationStatus'];
                                  handleUpdateApplicantField(applicant.id, {
                                    graduationStatus: gradVal,
                                    currentStage:
                                      gradVal !== 'Belum Ditentukan' ? 6 : applicant.currentStage
                                  });
                                }}
                                className="px-2 py-1.5 rounded-lg border border-gray-300 bg-white font-bold disabled:bg-gray-100"
                              >
                                <option value="Belum Ditentukan">Belum Ditentukan</option>
                                <option value="Lulus Seleksi">Lulus Seleksi</option>
                                <option value="Cadangan">Cadangan</option>
                                <option value="Tidak Lulus">Tidak Lulus</option>
                              </select>
                            </td>
                              <td className="p-3">
                                <div className="flex flex-col gap-1 min-w-[115px]">
                                  <button
                                    type="button"
                                    disabled={!canEditWa}
                                    onClick={() =>
                                      handleMarkRowWaStatus(
                                        applicant.id,
                                        applicant.waSentStatus === 'Sudah Dikirim'
                                          ? 'Belum Dikirim'
                                          : 'Sudah Dikirim'
                                      )
                                    }
                                    title="Klik untuk menandai Sudah Dikirim / Belum Dikirim"
                                    className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border text-left transition cursor-pointer disabled:opacity-60 ${
                                      applicant.waSentStatus === 'Sudah Dikirim'
                                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                        : applicant.waSentStatus === 'Antrean'
                                        ? 'bg-amber-100 text-amber-800 border-amber-300'
                                        : applicant.waSentStatus === 'Gagal'
                                        ? 'bg-red-100 text-red-700 border-red-300'
                                        : 'bg-gray-100 text-gray-700 border-gray-300 hover:bg-gray-200'
                                    }`}
                                  >
                                    {applicant.waSentStatus === 'Sudah Dikirim'
                                      ? '✓ Sudah Dikirim'
                                      : applicant.waSentStatus === 'Antrean'
                                      ? '⏳ Antrean'
                                      : applicant.waSentStatus === 'Gagal'
                                      ? '✕ Gagal'
                                      : 'Belum Dikirim'}
                                  </button>
                                  {applicant.waSentAt && applicant.waSentStatus === 'Sudah Dikirim' && (
                                    <span className="text-[9px] text-gray-500">
                                      {new Date(applicant.waSentAt).toLocaleDateString('id-ID', {
                                        day: '2-digit',
                                        month: 'short',
                                        hour: '2-digit',
                                        minute: '2-digit'
                                      })}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="p-3 text-center">
                                {confirmDeleteId === applicant.id ? (
                                  <div className="flex items-center justify-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteApplicant(applicant.id)}
                                      className="px-2 py-1 rounded bg-red-600 text-white text-[10px] font-bold hover:bg-red-700"
                                    >
                                      Hapus
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="px-2 py-1 rounded bg-gray-200 text-gray-700 text-[10px] font-bold hover:bg-gray-300"
                                    >
                                      Batal
                                    </button>
                                  </div>
                                ) : (
                                  <div className="flex flex-wrap items-center justify-center gap-1 min-w-[210px]">
                                    {/* Tombol Formulir PDF: Unduh Dossier Lengkap 9 Halaman */}
                                    <button
                                      type="button"
                                      disabled={busyActionId === `form-pdf-${applicant.id}`}
                                      onClick={() => handleDownloadCompleteFormPdfAction(applicant)}
                                      title="Unduh PDF Formulir Pendaftaran Lengkap & Lampiran Berkas (9 Halaman)"
                                      className="px-2 py-1 rounded-lg bg-[#06301E] hover:bg-[#0B4F32] text-[#E5C158] border border-[#C59B27] text-[10px] font-extrabold flex items-center gap-1 shadow-2xs transition cursor-pointer"
                                    >
                                      {busyActionId === `form-pdf-${applicant.id}` ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <FileDown className="w-3 h-3" />
                                      )}
                                      <span>Formulir PDF</span>
                                    </button>

                                    {/* Tombol PDF: Unduh Surat Kelulusan Resmi PDF + Foto + Data */}
                                    <button
                                      type="button"
                                      disabled={busyActionId === `pdf-${applicant.id}`}
                                      onClick={() => handleDownloadPdfAction(applicant)}
                                      title="Unduh PDF Surat Kelulusan Resmi disertai Data & Foto Santri"
                                      className="px-2 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[10px] font-extrabold flex items-center gap-1 shadow-2xs transition cursor-pointer"
                                    >
                                      {busyActionId === `pdf-${applicant.id}` ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <FileDown className="w-3 h-3" />
                                      )}
                                      <span>PDF</span>
                                    </button>

                                    {/* Tombol PDF Pernyataan Kesediaan Belajar */}
                                    <button
                                      type="button"
                                      disabled={busyActionId === `agree-pdf-${applicant.id}`}
                                      onClick={() => handleDownloadAgreementPdfAction(applicant)}
                                      title="Unduh PDF Surat Pernyataan Resmi Kesediaan Belajar & Penyerahan Pendidikan Santri"
                                      className="px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-extrabold flex items-center gap-1 shadow-2xs transition cursor-pointer"
                                    >
                                      {busyActionId === `agree-pdf-${applicant.id}` ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <FileText className="w-3 h-3" />
                                      )}
                                      <span>Pernyataan</span>
                                    </button>

                                    {/* Tombol WA: Kirim Pesan WhatsApp Informasi Data Kelulusan & Auto-Tandai Sudah Dikirim */}
                                    <a
                                      href={buildGraduationWhatsAppUrl(applicant, draftConfig)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={() => {
                                        if (canEditWa) {
                                          void handleMarkRowWaStatus(applicant.id, 'Sudah Dikirim');
                                        }
                                      }}
                                      title="Kirim Pesan WhatsApp & Tandai Status 'Sudah Dikirim'"
                                      className="px-2 py-1 rounded-lg bg-[#25D366] hover:bg-[#1ebe5a] text-white text-[10px] font-extrabold flex items-center gap-1 shadow-2xs transition"
                                    >
                                      <MessageCircle className="w-3 h-3" />
                                      <span>WA</span>
                                    </a>

                                    {/* Tombol JPEG: Unduh 2 File JPEG */}
                                    <button
                                      type="button"
                                      disabled={busyActionId === `jpeg-${applicant.id}`}
                                      onClick={() => handleDownloadJpegPairAction(applicant)}
                                      title="Unduh 2 File JPEG: (1) Formulir Resmi Pendaftaran + Foto & (2) Kartu Tes Masuk + Foto"
                                      className="px-2 py-1 rounded-lg bg-[#0B4F32] hover:bg-[#083B25] text-white text-[10px] font-extrabold flex items-center gap-1 shadow-2xs transition cursor-pointer"
                                    >
                                      {busyActionId === `jpeg-${applicant.id}` ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <ImageIcon className="w-3 h-3 text-[#E5C158]" />
                                      )}
                                      <span>JPEG</span>
                                    </button>

                                    {canEditBiodata && (
                                      <button
                                        type="button"
                                        onClick={() => handleOpenEditSantri(applicant)}
                                        className="p-1.5 rounded-lg text-[#0B4F32] hover:bg-emerald-50 transition"
                                        title="Edit Biodata Santri"
                                      >
                                        <Edit3 className="w-3.5 h-3.5" />
                                      </button>
                                    )}

                                    {canDeleteApplicant && (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(applicant.id)}
                                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition"
                                        title="Hapus Data Santri"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* PAGINATION BAR */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs">
                      <div className="flex items-center gap-2 text-gray-600">
                        <span>Tampilkan</span>
                        <select
                          value={pageSize}
                          onChange={(e) => setPageSize(Number(e.target.value))}
                          className="px-2 py-1 rounded-lg border border-gray-300 bg-white font-bold"
                        >
                          <option value={10}>10</option>
                          <option value={25}>25</option>
                          <option value={50}>50</option>
                          <option value={100}>100</option>
                        </select>
                        <span>baris per halaman</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-gray-600">
                          Halaman <strong>{safePage}</strong> dari <strong>{totalPages}</strong>
                        </span>
                        <button
                          type="button"
                          disabled={safePage <= 1}
                          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                          className="p-1.5 rounded-lg border border-gray-300 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={safePage >= totalPages}
                          onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                          className="p-1.5 rounded-lg border border-gray-300 hover:bg-gray-100 disabled:opacity-40 cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 7: VERSI WEB & CATATAN PERUBAHAN / UPDATE APLIKASI */}
            {activeTab === 'versi_web' && (
              <div className="p-6 max-h-[72vh] overflow-y-auto space-y-5">
                {/* Header & Summary Banner */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 pb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <GitBranch className="w-4 h-4 text-[#0B4F32]" />
                      <h4 className="text-base font-bold text-[#0B4F32]">
                        Versi Web &amp; Log Pembaruan Aplikasi
                      </h4>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#0B4F32] text-[#E5C158] text-xs font-extrabold">
                        {currentWebVersion}
                      </span>
                    </div>
                    <p className="text-xs text-gray-500 mt-0.5">
                      Catatan lengkap seluruh pembaruan fitur, deteksi build otomatis, serta
                      riwayat perubahan pengaturan web oleh Panitia PSB secara permanen.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => loadWebVersions()}
                      className="px-3 py-2 rounded-xl border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${loadingVersions ? 'animate-spin' : ''}`} />
                      <span>Muat Ulang</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowNewVersionForm((v) => !v)}
                      className="px-3.5 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <Plus className="w-4 h-4 text-[#E5C158]" />
                      <span>Tambah Catatan Update</span>
                    </button>
                  </div>
                </div>

                {/* Info Stats Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200">
                    <div className="text-[11px] text-gray-500">Versi Web Saat Ini</div>
                    <div className="text-sm font-extrabold text-[#0B4F32] mt-0.5">
                      {currentWebVersion}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200">
                    <div className="text-[11px] text-gray-500">Build Fingerprint Server</div>
                    <div className="text-sm font-mono font-bold text-[#9A7409] mt-0.5">
                      {serverBuildFp}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                    <div className="text-[11px] text-gray-500">Total Catatan Perubahan</div>
                    <div className="text-sm font-extrabold text-gray-800 mt-0.5">
                      {webVersions.length} Catatan
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-stone-50 border border-stone-200">
                    <div className="text-[11px] text-gray-500">Skema Ketahanan Data</div>
                    <div className="text-sm font-extrabold text-[#0B4F32] mt-0.5">
                      Skema v{backupMeta?.schemaVersion ?? 4} (Tetap)
                    </div>
                  </div>
                </div>

                {versionNotice && (
                  <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-[#0B4F32] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>{versionNotice}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setVersionNotice(null)}
                      className="text-xs font-bold hover:underline"
                    >
                      Tutup
                    </button>
                  </div>
                )}

                {/* Form Tambah Catatan Versi Manual */}
                {showNewVersionForm && (
                  <form
                    onSubmit={handleCreateWebVersion}
                    className="p-4 rounded-xl bg-[#FDF8E7] border border-[#C59B27] space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <h5 className="text-xs font-extrabold text-[#0B4F32] uppercase tracking-wider">
                        Catat Pembaruan / Versi Baru Aplikasi
                      </h5>
                      <button
                        type="button"
                        onClick={() => setShowNewVersionForm(false)}
                        className="text-xs text-gray-500 hover:text-gray-800 font-bold"
                      >
                        Batal
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Nomor Versi (Opsional)
                        </label>
                        <input
                          type="text"
                          value={newVerTag}
                          onChange={(e) => setNewVerTag(e.target.value)}
                          placeholder="Otomatis jika dikosongkan (mis. v2027.8.1)"
                          className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-xs"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Kategori Perubahan
                        </label>
                        <select
                          value={newVerCategory}
                          onChange={(e) =>
                            setNewVerCategory(e.target.value as WebVersionCategory)
                          }
                          className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-xs font-semibold"
                        >
                          <option value="Pembaruan Fitur">Pembaruan Fitur</option>
                          <option value="Pembaruan Sistem">Pembaruan Sistem</option>
                          <option value="Konfigurasi Admin">Konfigurasi Admin</option>
                          <option value="Keamanan & Data">Keamanan &amp; Data</option>
                          <option value="Perbaikan">Perbaikan</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Judul Pembaruan *
                        </label>
                        <input
                          type="text"
                          required
                          value={newVerTitle}
                          onChange={(e) => setNewVerTitle(e.target.value)}
                          placeholder="Contoh: Pembukaan Pendaftaran PSB 2027"
                          className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-xs"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">
                        Ringkasan Pembaruan
                      </label>
                      <input
                        type="text"
                        value={newVerSummary}
                        onChange={(e) => setNewVerSummary(e.target.value)}
                        placeholder="Penjelasan singkat mengenai perubahan atau update ini..."
                        className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-gray-700 mb-1">
                        Detail Poin Perubahan (Satu poin per baris)
                      </label>
                      <textarea
                        rows={3}
                        value={newVerChangesText}
                        onChange={(e) => setNewVerChangesText(e.target.value)}
                        placeholder={'Pembaruan jadwal seleksi PSB\nPenambahan informasi biaya daftar ulang di pengumuman'}
                        className="w-full px-3 py-2 rounded-lg border border-gray-300 bg-white text-xs"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingVersion}
                        className="px-4 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {savingVersion ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5 text-[#E5C158]" />
                        )}
                        <span>Simpan Catatan ke Versi Web</span>
                      </button>
                    </div>
                  </form>
                )}

                {/* Filter & Search Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-gray-50 p-3 rounded-xl border border-gray-200">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={versionSearch}
                      onChange={(e) => setVersionSearch(e.target.value)}
                      placeholder="Cari versi, judul perubahan, atau deskripsi..."
                      className="w-full pl-8 pr-3 py-2 rounded-lg border border-gray-300 bg-white text-xs"
                    />
                  </div>
                  <select
                    value={versionFilterCategory}
                    onChange={(e) => setVersionFilterCategory(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-gray-300 bg-white text-xs font-bold text-gray-700"
                  >
                    <option value="ALL">Semua Kategori ({webVersions.length})</option>
                    <option value="Pembaruan Sistem">Pembaruan Sistem</option>
                    <option value="Pembaruan Fitur">Pembaruan Fitur</option>
                    <option value="Konfigurasi Admin">Konfigurasi Admin</option>
                    <option value="Keamanan & Data">Keamanan &amp; Data</option>
                    <option value="Perbaikan">Perbaikan</option>
                  </select>
                </div>

                {/* Changelog List */}
                {loadingVersions ? (
                  <div className="py-10 text-center text-gray-500 text-xs flex items-center justify-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0B4F32]" />
                    <span>Memuat riwayat versi web...</span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {webVersions
                      .filter((v) => {
                        if (versionFilterCategory !== 'ALL' && v.category !== versionFilterCategory) {
                          return false;
                        }
                        if (versionSearch.trim()) {
                          const q = versionSearch.toLowerCase();
                          const blob = `${v.versionTag} ${v.title} ${v.summary} ${(v.changes || []).join(' ')}`.toLowerCase();
                          return blob.includes(q);
                        }
                        return true;
                      })
                      .map((entry, idx) => {
                        const isLatest = idx === 0 && versionFilterCategory === 'ALL' && !versionSearch.trim();
                        const sourceLabel =
                          entry.source === 'auto_build'
                            ? 'Otomatis Build'
                            : entry.source === 'auto_config'
                            ? 'Perubahan Admin'
                            : entry.source === 'manual_admin'
                            ? 'Catatan Manual'
                            : 'Rilis Sistem';
                        return (
                          <div
                            key={entry.id}
                            className={`rounded-xl border p-4 space-y-2.5 transition ${
                              isLatest
                                ? 'bg-emerald-50/40 border-[#0B4F32]/50 shadow-2xs'
                                : 'bg-white border-gray-200'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`px-2.5 py-0.5 rounded-lg text-xs font-mono font-extrabold ${
                                    isLatest
                                      ? 'bg-[#0B4F32] text-[#E5C158]'
                                      : 'bg-stone-100 text-stone-800 border border-stone-300'
                                  }`}
                                >
                                  {entry.versionTag}
                                </span>
                                {isLatest && (
                                  <span className="px-2 py-0.5 rounded-full bg-[#E5C158] text-[#06301E] text-[10px] font-extrabold">
                                    Versi Aktif Terbaru
                                  </span>
                                )}
                                <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-[#0B4F32] text-[10px] font-bold">
                                  {entry.category}
                                </span>
                                <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 text-[10px] font-semibold">
                                  {sourceLabel}
                                </span>
                                {entry.buildFingerprint && (
                                  <span className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-[#9A7409] text-[10px] font-mono">
                                    build:{entry.buildFingerprint}
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                <span className="text-[11px] text-gray-500">
                                  {new Date(entry.recordedAt).toLocaleString('id-ID', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })}
                                </span>
                                {(entry.source === 'manual_admin' || entry.source === 'auto_config') && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteWebVersion(entry.id)}
                                    title="Hapus catatan ini"
                                    className="p-1 rounded text-red-500 hover:bg-red-50 transition cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <div>
                              <h5 className="text-sm font-extrabold text-[#0B4F32]">
                                {entry.title}
                              </h5>
                              <p className="text-xs text-gray-600 mt-0.5 leading-relaxed">
                                {entry.summary}
                              </p>
                            </div>

                            {Array.isArray(entry.changes) && entry.changes.length > 0 && (
                              <ul className="space-y-1 pt-1 border-t border-gray-100">
                                {entry.changes.map((chg, cIdx) => (
                                  <li
                                    key={cIdx}
                                    className="text-xs text-gray-700 flex items-start gap-2"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0B4F32] shrink-0 mt-0.5" />
                                    <span>{chg}</span>
                                  </li>
                                ))}
                              </ul>
                            )}

                            <div className="text-[10px] text-gray-400">
                              Dicatat oleh: <strong className="text-gray-600">{entry.recordedBy}</strong>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
