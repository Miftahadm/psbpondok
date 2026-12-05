import React, { useState, useEffect } from 'react';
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
  Link2,
  FileDown,
  Image as ImageIcon,
  MessageCircle,
  Clock,
  Search,
  Filter,
  Send,
  Settings,
  GraduationCap,
  UserCheck,
  CalendarDays,
  BookOpen,
  FileSpreadsheet,
  LogOut,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import {
  AnnouncementCardData,
  FormConfig,
  GalleryItem,
  InfoLinkItem,
  PSBConfig,
  RequiredDocumentConfig,
  SantriApplicant,
  SocialLinksConfig,
  TeacherAccountPublic,
  TimelineStage,
  WhatsAppApiPublicConfig,
  WhatsAppProviderMode,
  WhatsAppQueueItem
} from '../types';
import {
  verifyAdminPassword,
  updatePSBConfig,
  fetchAllApplicants,
  updateSantriApplicant,
  removeSantriApplicant,
  registerSantriApplicant,
  DEFAULT_PSB_CONFIG,
  checkTeacherStatus,
  bootstrapFirstTeacher,
  loginTeacher,
  logoutStaffSession,
  fetchWhatsAppConfig,
  saveWhatsAppConfig,
  fetchWhatsAppQueue,
  enqueueWhatsAppBroadcast,
  processWhatsAppQueue,
  markApplicantWhatsAppSent,
  deleteWhatsAppQueueItem
} from '../services/psbApiService';
import {
  DEFAULT_SUPABASE_BUCKET,
  uploadFileToSupabase
} from '../services/supabaseStorageService';
import {
  downloadGraduationLetterPdf,
  downloadBothRegistrationJpegs,
  buildGraduationWhatsAppUrl,
  downloadBulkApplicantsExcel,
  downloadBulkApplicantsPdf
} from '../services/documentGeneratorService';
import {
  toWitaDateTimeLocal,
  fromWitaDateTimeLocal,
  getRegistrationCountdownState
} from '../utils/registrationSchedule';
import {
  GuruModuleTab,
  TeacherAcademicModules
} from './TeacherAcademicModules';

interface AdminModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: PSBConfig;
  onConfigUpdated: (newConfig: PSBConfig) => void;
}

export const AdminModal: React.FC<AdminModalProps> = ({
  isOpen,
  onClose,
  config,
  onConfigUpdated
}) => {
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [authMode, setAuthMode] = useState<'admin' | 'teacher'>('admin');
  const [authRole, setAuthRole] = useState<'admin' | 'teacher'>('admin');
  const [teacherProfile, setTeacherProfile] = useState<TeacherAccountPublic | null>(null);
  const [hasTeachers, setHasTeachers] = useState<boolean>(true);
  const [teacherLoginForm, setTeacherLoginForm] = useState({
    username: '',
    password: '',
    fullName: '',
    subjectSpecialty: 'Tahfizh & Akademik',
    homeroomClass: ''
  });

  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const [activeTab, setActiveTab] = useState<
    | 'identitas'
    | 'galeri'
    | 'pengumuman'
    | 'formulir'
    | 'info_tautan'
    | 'profil_maps'
    | 'applicants'
    | GuruModuleTab
  >('identitas');

  const [draftConfig, setDraftConfig] = useState<PSBConfig>(config);
  const [savingConfig, setSavingConfig] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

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
    hasApiToken: false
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
    level: 'SMP / MTs',
    birthPlace: '',
    birthDate: '',
    parentName: '',
    whatsapp: '',
    email: '',
    address: '',
    previousSchool: '',
    bsiVaNumber: ''
  });
  const [savingSantri, setSavingSantri] = useState(false);

  // Helper state for new Education Level input in Tab 3
  const [newLevelInput, setNewLevelInput] = useState('');

  // Helper state for Google Maps location query generator in Tab 5
  const [mapsSearchQuery, setMapsSearchQuery] = useState(
    'Pondok Pesantren Trubus Iman Paser Kalimantan Timur'
  );

  useEffect(() => {
    setDraftConfig({
      ...config,
      gallery: Array.isArray(config.gallery)
        ? config.gallery
        : DEFAULT_PSB_CONFIG.gallery || [],
      infoLinks: Array.isArray(config.infoLinks)
        ? config.infoLinks
        : DEFAULT_PSB_CONFIG.infoLinks || [],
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
    });
  }, [config]);

  useEffect(() => {
    if (isOpen && !isUnlocked) {
      checkTeacherStatus().then((st) => setHasTeachers(st.hasTeachers));
    }
  }, [isOpen, isUnlocked]);

  useEffect(() => {
    if (isUnlocked && authRole === 'admin' && activeTab === 'applicants') {
      loadApplicants();
      loadWhatsAppState();
    }
  }, [isUnlocked, authRole, activeTab]);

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
    pageSize
  ]);

  if (!isOpen) return null;

  const loadApplicants = async () => {
    setLoadingApplicants(true);
    try {
      const list = await fetchAllApplicants(passwordInput || '2011');
      setApplicants(list);
    } catch {
      // ignore
    } finally {
      setLoadingApplicants(false);
    }
  };

  const loadWhatsAppState = async () => {
    try {
      const [cfgRes, queueRes] = await Promise.all([
        fetchWhatsAppConfig(passwordInput || '2011'),
        fetchWhatsAppQueue(passwordInput || '2011')
      ]);
      setWaConfig(cfgRes);
      setWaQueue(queueRes);
    } catch {
      // ignore
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setVerifying(true);
    setAuthError(null);
    try {
      if (authMode === 'admin') {
        const ok = await verifyAdminPassword(passwordInput);
        if (ok) {
          setAuthRole('admin');
          setTeacherProfile(null);
          setIsUnlocked(true);
          setActiveTab('identitas');
        } else {
          setAuthError('Kode akses admin tidak valid. Masukkan kode otorisasi yang benar.');
        }
      } else {
        let profile: TeacherAccountPublic;
        if (!hasTeachers) {
          profile = await bootstrapFirstTeacher(teacherLoginForm);
          setHasTeachers(true);
        } else {
          profile = await loginTeacher(teacherLoginForm.username, teacherLoginForm.password);
        }
        setAuthRole('teacher');
        setTeacherProfile(profile);
        setIsUnlocked(true);
        setActiveTab('guru_induk');
      }
    } catch (err: any) {
      setAuthError(err.message || 'Gagal memverifikasi otorisasi masuk.');
    } finally {
      setVerifying(false);
    }
  };

  const handleLogoutStaff = () => {
    logoutStaffSession();
    setIsUnlocked(false);
    setPasswordInput('');
    setTeacherLoginForm((prev) => ({ ...prev, password: '' }));
    setTeacherProfile(null);
    setAuthError(null);
  };

  const handleSaveConfig = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingConfig(true);
    setSaveMessage(null);
    try {
      const updated = await updatePSBConfig(draftConfig, passwordInput || '2011');
      onConfigUpdated(updated);
      setSaveMessage(
        'Seluruh perubahan konfigurasi & tampilan berhasil disimpan otomatis ke Supabase!'
      );
      setTimeout(() => setSaveMessage(null), 4000);
    } catch (err: any) {
      setSaveMessage(`Gagal menyimpan: ${err.message}`);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const dataUrl = reader.result;
        setDraftConfig((prev) => ({ ...prev, logoUrl: dataUrl }));
        try {
          const uploaded = await uploadFileToSupabase(
            file,
            draftConfig.driveConfig.folderName || DEFAULT_SUPABASE_BUCKET,
            'Logo_Institusi'
          );
          if (uploaded.webViewLink) {
            setDraftConfig((prev) => ({ ...prev, logoUrl: uploaded.webViewLink! }));
          }
        } catch {
          // keep dataUrl fallback
        }
      }
    };
    reader.readAsDataURL(file);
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

  // --- GALERI CRUD (Gambar & Deskripsi Opsional) ---
  const currentGallery: GalleryItem[] =
    draftConfig.gallery || DEFAULT_PSB_CONFIG.gallery || [];

  const handleAddGalleryItem = () => {
    const newItem: GalleryItem = {
      id: `galeri-${Date.now()}`,
      imageUrl:
        draftConfig.logoUrl ||
        'https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png',
      description: ''
    };
    setDraftConfig({
      ...draftConfig,
      gallery: [...currentGallery, newItem]
    });
  };

  const handleUpdateGalleryItem = (idx: number, patch: Partial<GalleryItem>) => {
    const next = [...currentGallery];
    next[idx] = { ...next[idx], ...patch };
    setDraftConfig({
      ...draftConfig,
      gallery: next
    });
  };

  const handleDeleteGalleryItem = (idx: number) => {
    const next = currentGallery.filter((_, i) => i !== idx);
    setDraftConfig({
      ...draftConfig,
      gallery: next
    });
  };

  const handleGalleryImageUpload = (
    idx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const dataUrl = reader.result;
        handleUpdateGalleryItem(idx, { imageUrl: dataUrl });
        try {
          const uploaded = await uploadFileToSupabase(
            file,
            draftConfig.driveConfig.folderName || DEFAULT_SUPABASE_BUCKET,
            `Galeri_${idx + 1}_${file.name}`
          );
          if (uploaded.webViewLink) {
            handleUpdateGalleryItem(idx, { imageUrl: uploaded.webViewLink });
          }
        } catch {
          // keep dataUrl fallback
        }
      }
    };
    reader.readAsDataURL(file);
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

  // --- TAB 4: INFO TAUTAN CRUD (Link/Tautan, Deskripsi, & Gambar Kecil Thumbnail) ---
  const currentInfoLinks: InfoLinkItem[] =
    draftConfig.infoLinks || DEFAULT_PSB_CONFIG.infoLinks || [];

  const handleAddInfoLink = () => {
    const newItem: InfoLinkItem = {
      id: `infolink-${Date.now()}`,
      title: 'Judul Info Tautan Baru',
      url: 'https://trubusiman.sch.id',
      description: 'Tuliskan deskripsi singkat mengenai info tautan ini.',
      thumbnailUrl:
        draftConfig.logoUrl ||
        'https://trubusiman.sch.id/wp-content/uploads/2023/02/Desain-tanpa-judul.png'
    };
    setDraftConfig({
      ...draftConfig,
      infoLinks: [...currentInfoLinks, newItem]
    });
  };

  const handleUpdateInfoLink = (idx: number, patch: Partial<InfoLinkItem>) => {
    const next = [...currentInfoLinks];
    next[idx] = { ...next[idx], ...patch };
    setDraftConfig({
      ...draftConfig,
      infoLinks: next
    });
  };

  const handleDeleteInfoLink = (idx: number) => {
    const next = currentInfoLinks.filter((_, i) => i !== idx);
    setDraftConfig({
      ...draftConfig,
      infoLinks: next
    });
  };

  const handleInfoLinkThumbnailUpload = (
    idx: number,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const dataUrl = reader.result;
        handleUpdateInfoLink(idx, { thumbnailUrl: dataUrl });
        try {
          const uploaded = await uploadFileToSupabase(
            file,
            draftConfig.driveConfig.folderName || DEFAULT_SUPABASE_BUCKET,
            `Thumbnail_Tautan_${idx + 1}_${file.name}`
          );
          if (uploaded.webViewLink) {
            handleUpdateInfoLink(idx, { thumbnailUrl: uploaded.webViewLink });
          }
        } catch {
          // keep dataUrl fallback
        }
      }
    };
    reader.readAsDataURL(file);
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
      const updated = await updateSantriApplicant(id, updates, passwordInput || '2011');
      setApplicants((prev) => prev.map((a) => (a.id === id ? updated : a)));
    } catch {
      // ignore
    }
  };

  const handleDeleteApplicant = async (id: string) => {
    try {
      await removeSantriApplicant(id, passwordInput || '2011');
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
      level: currentFormConfig.availableLevels[0] || 'SMP / MTs',
      birthPlace: '',
      birthDate: '',
      parentName: '',
      whatsapp: '',
      email: '',
      address: '',
      previousSchool: '',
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
      birthPlace: applicant.birthPlace,
      birthDate: applicant.birthDate,
      parentName: applicant.parentName,
      whatsapp: applicant.whatsapp,
      email: applicant.email,
      address: applicant.address,
      previousSchool: applicant.previousSchool,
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
          passwordInput || '2011'
        );
        setApplicants((prev) =>
          prev.map((a) => (a.id === editingSantriId ? updated : a))
        );
      } else {
        const created = await registerSantriApplicant(santriForm, passwordInput || '2011');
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

  const handleDownloadJpegPairAction = async (applicant: SantriApplicant) => {
    setBusyActionId(`jpeg-${applicant.id}`);
    try {
      await downloadBothRegistrationJpegs(applicant, draftConfig);
    } finally {
      setBusyActionId(null);
    }
  };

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
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filteredApplicants.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedApplicants = filteredApplicants.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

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
        passwordInput || '2011'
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
      const res = await processWhatsAppQueue({ markManualSent }, passwordInput || '2011');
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
          apiToken: waTokenInput.trim() || undefined
        },
        passwordInput || '2011'
      );
      setWaConfig(saved);
      setWaTokenInput('');
      setShowWaConfigForm(false);
      setWaNotice('Konfigurasi WhatsApp API Resmi berhasil disimpan di server.');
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
        passwordInput || '2011'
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
              {isUnlocked && authRole === 'teacher' ? (
                <GraduationCap className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#E5C158]">
                {isUnlocked
                  ? authRole === 'teacher'
                    ? `Portal Akademik Guru · ${teacherProfile?.fullName || 'Ustadz/Ustadzah'}`
                    : 'Administrator Panitia PSB (Akses Penuh)'
                  : 'Portal Terintegrasi Panitia PSB & Guru Pondok Pesantren'}
              </span>
              <h3 className="text-lg font-bold">
                Panel Administrasi PSB & Akademik Trubus Iman
              </h3>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {isUnlocked && (
              <button
                type="button"
                onClick={handleLogoutStaff}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-red-500/80 text-white text-xs font-bold flex items-center gap-1.5 transition"
                title="Keluar & Ganti Akun (Admin / Guru)"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar Akun</span>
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

        {/* Auth Gate: Dual Mode (Admin Panitia PSB & Login Khusus Guru) */}
        {!isUnlocked ? (
          <div className="p-8 max-w-md mx-auto space-y-5">
            <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('admin');
                  setAuthError(null);
                }}
                className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  authMode === 'admin'
                    ? 'bg-[#0B4F32] text-white shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <ShieldCheck className="w-4 h-4" />
                Admin Panitia PSB
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('teacher');
                  setAuthError(null);
                }}
                className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                  authMode === 'teacher'
                    ? 'bg-[#0B4F32] text-white shadow-sm'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                <GraduationCap className="w-4 h-4" />
                Login Khusus Guru
              </button>
            </div>

            <form onSubmit={handleUnlock} className="text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-[#0B4F32]/10 border border-[#0B4F32]/20 flex items-center justify-center mx-auto text-[#0B4F32]">
                {authMode === 'admin' ? (
                  <Lock className="w-7 h-7" />
                ) : (
                  <GraduationCap className="w-7 h-7" />
                )}
              </div>

              <div>
                <h4 className="text-xl font-bold text-gray-900">
                  {authMode === 'admin'
                    ? 'Otorisasi Admin Panitia PSB'
                    : !hasTeachers
                    ? 'Aktivasi Akun Guru Pertama'
                    : 'Login Khusus Guru / Ustadz'}
                </h4>
                <p className="text-xs text-gray-500 mt-1">
                  {authMode === 'admin'
                    ? 'Masukkan kode keamanan admin untuk mengelola seluruh fitur PSB, antrean WA, Data Induk & Guru.'
                    : !hasTeachers
                    ? 'Belum ada akun guru terdaftar. Daftarkan akun Guru / Musyrif pertama untuk mengelola Presensi, Jadwal, Rapor & Tahfizh.'
                    : 'Masuk untuk mengakses Data Induk Santri Aktif, Presensi, Jadwal Mengajar, Rapor & Mutaba’ah Tahfizh.'}
                </p>
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium flex items-center gap-2 justify-center text-left">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              {authMode === 'admin' ? (
                <div>
                  <input
                    type="password"
                    value={passwordInput}
                    onChange={(e) => setPasswordInput(e.target.value)}
                    placeholder="Masukkan Password Admin..."
                    autoFocus
                    className="w-full text-center tracking-widest text-lg font-bold px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-[#0B4F32] focus:border-[#0B4F32] outline-none"
                  />
                </div>
              ) : (
                <div className="space-y-2.5 text-left">
                  {!hasTeachers && (
                    <>
                      <div>
                        <label className="block text-[11px] font-bold text-gray-700 mb-1">
                          Nama Lengkap Ustadz / Guru *
                        </label>
                        <input
                          type="text"
                          required
                          value={teacherLoginForm.fullName}
                          onChange={(e) =>
                            setTeacherLoginForm({ ...teacherLoginForm, fullName: e.target.value })
                          }
                          placeholder="Contoh: Ust. Ahmad Fauzi, Lc."
                          className="w-full px-3.5 py-2 rounded-xl border border-gray-300 text-xs"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-bold text-gray-700 mb-1">
                            Bidang / Mapel
                          </label>
                          <input
                            type="text"
                            value={teacherLoginForm.subjectSpecialty}
                            onChange={(e) =>
                              setTeacherLoginForm({
                                ...teacherLoginForm,
                                subjectSpecialty: e.target.value
                              })
                            }
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-gray-700 mb-1">
                            Wali Kelas
                          </label>
                          <input
                            type="text"
                            value={teacherLoginForm.homeroomClass}
                            onChange={(e) =>
                              setTeacherLoginForm({
                                ...teacherLoginForm,
                                homeroomClass: e.target.value
                              })
                            }
                            placeholder="VII-A SMP Putra"
                            className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs"
                          />
                        </div>
                      </div>
                    </>
                  )}
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      Username Guru *
                    </label>
                    <input
                      type="text"
                      required
                      value={teacherLoginForm.username}
                      onChange={(e) =>
                        setTeacherLoginForm({ ...teacherLoginForm, username: e.target.value })
                      }
                      placeholder="Contoh: ustadz.ahmad"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-gray-700 mb-1">
                      Password Guru *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={teacherLoginForm.password}
                      onChange={(e) =>
                        setTeacherLoginForm({ ...teacherLoginForm, password: e.target.value })
                      }
                      placeholder="Minimal 6 karakter..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-gray-300 text-sm"
                    />
                  </div>
                </div>
              )}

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
                {authMode === 'admin'
                  ? 'Buka Kunci Panel Admin'
                  : !hasTeachers
                  ? 'Aktivasi & Masuk Portal Guru'
                  : 'Masuk Portal Guru'}
              </button>
            </form>
          </div>
        ) : (
          <div>
            {/* Navigation Tabs */}
            <div className="bg-gray-50 px-6 pt-3 border-b border-gray-200 flex flex-wrap gap-1.5">
              {authRole === 'admin' && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveTab('identitas')}
                    className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
                      activeTab === 'identitas'
                        ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                        : 'text-gray-500 border-transparent hover:text-gray-800'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    1. Identitas & Alur PSB
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('galeri')}
                    className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
                      activeTab === 'galeri'
                        ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                        : 'text-gray-500 border-transparent hover:text-gray-800'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Galeri ({currentGallery.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('pengumuman')}
                    className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
                      activeTab === 'pengumuman'
                        ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                        : 'text-gray-500 border-transparent hover:text-gray-800'
                    }`}
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                    2. Pengumuman
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('formulir')}
                    className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
                      activeTab === 'formulir'
                        ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                        : 'text-gray-500 border-transparent hover:text-gray-800'
                    }`}
                  >
                    <ListChecks className="w-3.5 h-3.5" />
                    3. Formulir
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('info_tautan')}
                    className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
                      activeTab === 'info_tautan'
                        ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                        : 'text-gray-500 border-transparent hover:text-gray-800'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    4. Info Tautan
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('profil_maps')}
                    className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
                      activeTab === 'profil_maps'
                        ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                        : 'text-gray-500 border-transparent hover:text-gray-800'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    5. Profil & Maps
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveTab('applicants')}
                    className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
                      activeTab === 'applicants'
                        ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                        : 'text-gray-500 border-transparent hover:text-gray-800'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    6. Data Santri & WA ({applicants.length})
                  </button>
                </>
              )}

              {/* Modul Guru & Integrasi Data Induk Santri Aktif */}
              <button
                type="button"
                onClick={() => setActiveTab('guru_induk')}
                className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
                  activeTab === 'guru_induk'
                    ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                    : 'text-emerald-800/75 border-transparent hover:text-[#0B4F32]'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                Data Induk Santri
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('guru_presensi')}
                className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
                  activeTab === 'guru_presensi'
                    ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                    : 'text-emerald-800/75 border-transparent hover:text-[#0B4F32]'
                }`}
              >
                <UserCheck className="w-3.5 h-3.5" />
                Presensi
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('guru_jadwal')}
                className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
                  activeTab === 'guru_jadwal'
                    ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                    : 'text-emerald-800/75 border-transparent hover:text-[#0B4F32]'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" />
                Jadwal Mengajar
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('guru_rapor')}
                className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
                  activeTab === 'guru_rapor'
                    ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                    : 'text-emerald-800/75 border-transparent hover:text-[#0B4F32]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                Rapor Akademik
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('guru_tahfizh')}
                className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
                  activeTab === 'guru_tahfizh'
                    ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                    : 'text-emerald-800/75 border-transparent hover:text-[#0B4F32]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Mutaba&apos;ah Tahfizh
              </button>

              {authRole === 'admin' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('guru_akun')}
                  className={`px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition flex items-center gap-1.5 ${
                    activeTab === 'guru_akun'
                      ? 'bg-white text-[#0B4F32] border-[#0B4F32]'
                      : 'text-emerald-800/75 border-transparent hover:text-[#0B4F32]'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Akun Guru
                </button>
              )}
            </div>

            {/* Notification Banner */}
            {saveMessage && (
              <div className="mx-6 mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                <span>{saveMessage}</span>
              </div>
            )}

            {/* TAB 1: IDENTITAS, JADWAL & ALUR PSB */}
            {authRole === 'admin' && activeTab === 'identitas' && (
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
                          setDraftConfig({
                            ...draftConfig,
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
                            setDraftConfig({
                              ...draftConfig,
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
                            setDraftConfig({
                              ...draftConfig,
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

                    {/* Live Preview of Dashboard Countdown Behavior */}
                    {(() => {
                      const previewState = getRegistrationCountdownState(draftConfig, new Date());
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
                                Preview Tampilan Dashboard Saat Ini ({previewState.countdownLabel})
                              </div>
                              <div className="font-mono font-extrabold text-[#E5C158] text-sm">
                                {previewState.countdownText}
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
                    Simpan Perubahan ke Supabase
                  </button>
                </div>
              </form>
            )}

            {/* TAB GALERI: KELOLA GALERI (INPUT GAMBAR & DESKRIPSI OPSIONAL) */}
            {authRole === 'admin' && activeTab === 'galeri' && (
              <form
                onSubmit={handleSaveConfig}
                className="p-6 max-h-[72vh] overflow-y-auto space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 pb-4">
                  <div>
                    <h4 className="text-base font-bold text-[#0B4F32]">
                      Pengaturan Galeri Pondok Pesantren Trubus Iman
                    </h4>
                    <p className="text-xs text-gray-500">
                      Tambah, edit, atau hapus foto/gambar galeri beserta deskripsinya (opsional).
                      Galeri ini ditampilkan di dashboard utama tepat di atas bagian Pengumuman.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddGalleryItem}
                    className="px-4 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                  >
                    <Plus className="w-4 h-4" />
                    Tambah Gambar Galeri
                  </button>
                </div>

                {currentGallery.length === 0 ? (
                  <div className="p-8 text-center rounded-2xl border border-dashed border-gray-300 text-gray-500 text-sm">
                    Belum ada foto pada Galeri. Klik tombol &ldquo;Tambah Gambar Galeri&rdquo; di
                    atas untuk menambahkan gambar.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {currentGallery.map((item, idx) => (
                      <div
                        key={item.id}
                        className="p-4 rounded-2xl border border-gray-200 bg-gray-50/70 space-y-3 flex flex-col justify-between"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-[#0B4F32] uppercase tracking-wider">
                              Galeri #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteGalleryItem(idx)}
                              className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold flex items-center gap-1 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Hapus
                            </button>
                          </div>

                          {/* Image Preview */}
                          <div className="w-full h-40 rounded-xl border border-gray-200 bg-stone-100 overflow-hidden flex items-center justify-center">
                            {item.imageUrl ? (
                              <img
                                src={item.imageUrl}
                                alt={item.description || `Galeri ${idx + 1}`}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="text-center text-gray-400 space-y-1">
                                <ImageIcon className="w-8 h-8 mx-auto" />
                                <span className="text-[11px] block">Belum ada gambar</span>
                              </div>
                            )}
                          </div>

                          {/* Input Gambar (URL atau Upload File) */}
                          <div className="space-y-1.5">
                            <label className="block text-[11px] font-bold text-gray-700">
                              Input Gambar (URL Gambar atau Upload File) *
                            </label>
                            <div className="flex gap-1.5">
                              <input
                                type="text"
                                value={item.imageUrl}
                                onChange={(e) =>
                                  handleUpdateGalleryItem(idx, { imageUrl: e.target.value })
                                }
                                placeholder="https://... atau klik Upload"
                                className="flex-1 px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs bg-white"
                              />
                              <label className="px-2.5 py-1.5 rounded-lg bg-[#0B4F32] hover:bg-[#083B25] text-white text-[11px] font-bold cursor-pointer flex items-center gap-1 shrink-0">
                                <Upload className="w-3 h-3 text-[#E5C158]" />
                                Upload
                                <input
                                  type="file"
                                  accept="image/*"
                                  onChange={(e) => handleGalleryImageUpload(idx, e)}
                                  className="hidden"
                                />
                              </label>
                            </div>
                          </div>

                          {/* Input Deskripsi (Opsional) */}
                          <div>
                            <label className="block text-[11px] font-bold text-gray-700 mb-1">
                              Deskripsi Gambar <span className="text-gray-400 font-normal">(Opsional)</span>
                            </label>
                            <textarea
                              rows={2}
                              value={item.description || ''}
                              onChange={(e) =>
                                handleUpdateGalleryItem(idx, { description: e.target.value })
                              }
                              placeholder="Tulis keterangan/deskripsi gambar (boleh dikosongkan)..."
                              className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                            />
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
                    Simpan Galeri ke Supabase
                  </button>
                </div>
              </form>
            )}

            {/* TAB 2: KELOLA PENGUMUMAN (ADD / EDIT / DELETE) */}
            {authRole === 'admin' && activeTab === 'pengumuman' && (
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
                    Simpan Pengumuman ke Supabase
                  </button>
                </div>
              </form>
            )}

            {/* TAB 3: KELOLA FORMULIR PENDAFTARAN SANTRI - SANTRIWATI BARU 2027-2028 */}
            {authRole === 'admin' && activeTab === 'formulir' && (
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
                    Simpan Pengaturan Formulir ke Supabase
                  </button>
                </div>
              </form>
            )}

            {/* TAB 4: KELOLA INFO TAUTAN (LINK/TAUTAN, DESKRIPSI, & GAMBAR KECIL THUMBNAIL) */}
            {authRole === 'admin' && activeTab === 'info_tautan' && (
              <form
                onSubmit={handleSaveConfig}
                className="p-6 max-h-[72vh] overflow-y-auto space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 pb-4">
                  <div>
                    <h4 className="text-base font-bold text-[#0B4F32]">
                      Manajemen Info Tautan (Link, Deskripsi & Gambar Kecil Thumbnail)
                    </h4>
                    <p className="text-xs text-gray-500">
                      Tambah, edit, atau hapus daftar Info Tautan penting beserta deskripsi dan
                      gambar kecil (thumbnail) yang tampil pada halaman utama aplikasi PSB.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddInfoLink}
                    className="px-4 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
                  >
                    <Plus className="w-4 h-4" />
                    Tambah Info Tautan Baru
                  </button>
                </div>

                {currentInfoLinks.length === 0 ? (
                  <div className="p-8 text-center rounded-2xl border border-dashed border-gray-300 text-gray-500 text-sm">
                    Belum ada Info Tautan. Klik tombol &ldquo;Tambah Info Tautan Baru&rdquo; di atas.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {currentInfoLinks.map((item, idx) => (
                      <div
                        key={item.id}
                        className="p-4 rounded-2xl border border-gray-200 bg-gray-50/70 space-y-3 flex flex-col justify-between"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-[#0B4F32] uppercase tracking-wider">
                              Info Tautan #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteInfoLink(idx)}
                              className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold flex items-center gap-1 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Hapus
                            </button>
                          </div>

                          {/* Thumbnail Preview + Input */}
                          <div className="flex items-start gap-3 bg-white p-3 rounded-xl border border-gray-200">
                            <div className="w-16 h-16 rounded-xl border border-gray-200 bg-stone-100 overflow-hidden shrink-0 flex items-center justify-center">
                              {item.thumbnailUrl ? (
                                <img
                                  src={item.thumbnailUrl}
                                  alt={item.title}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <ImageIcon className="w-6 h-6 text-gray-400" />
                              )}
                            </div>
                            <div className="flex-1 space-y-1.5">
                              <label className="block text-[11px] font-bold text-gray-600">
                                Gambar Kecil / Thumbnail Tampilan (URL atau Upload File)
                              </label>
                              <div className="flex gap-1.5">
                                <input
                                  type="text"
                                  value={item.thumbnailUrl}
                                  onChange={(e) =>
                                    handleUpdateInfoLink(idx, { thumbnailUrl: e.target.value })
                                  }
                                  placeholder="https://... atau upload gambar"
                                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs"
                                />
                                <label className="px-2.5 py-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-[11px] font-bold cursor-pointer flex items-center gap-1 shrink-0 border border-gray-300">
                                  <Upload className="w-3 h-3" />
                                  Upload
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) => handleInfoLinkThumbnailUpload(idx, e)}
                                    className="hidden"
                                  />
                                </label>
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="block text-[11px] font-bold text-gray-600 mb-1">
                                Judul Tautan
                              </label>
                              <input
                                type="text"
                                value={item.title}
                                onChange={(e) =>
                                  handleUpdateInfoLink(idx, { title: e.target.value })
                                }
                                placeholder="Contoh: Brosur Resmi PSB 2027"
                                className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs font-bold bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-gray-600 mb-1">
                                Link / Tautan Tujuan (URL)
                              </label>
                              <input
                                type="text"
                                value={item.url}
                                onChange={(e) =>
                                  handleUpdateInfoLink(idx, { url: e.target.value })
                                }
                                placeholder="https://..."
                                className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs font-mono bg-white"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-gray-600 mb-1">
                              Deskripsi Info Tautan
                            </label>
                            <textarea
                              rows={2}
                              value={item.description}
                              onChange={(e) =>
                                handleUpdateInfoLink(idx, { description: e.target.value })
                              }
                              placeholder="Deskripsi singkat tautan..."
                              className="w-full px-3 py-1.5 rounded-xl border border-gray-300 text-xs bg-white"
                            />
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
                    Simpan Info Tautan ke Supabase
                  </button>
                </div>
              </form>
            )}

            {/* TAB 5: PROFIL APLIKASI, TOMBOL SOSIAL MEDIA & GOOGLE MAPS */}
            {authRole === 'admin' && activeTab === 'profil_maps' && (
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
                        placeholder="https://wa.me/6285645375707"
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
                    Simpan Profil, Sosmed & Maps ke Supabase
                  </button>
                </div>
              </form>
            )}

            {/* TAB 6: MANAJEMEN DATA CALON SANTRI - SANTRIWATI & STATUS KELULUSAN */}
            {authRole === 'admin' && activeTab === 'applicants' && (
              <div className="p-6 max-h-[72vh] overflow-y-auto space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-gray-900">
                      Manajemen Data Calon Santri - Santriwati & Status Kelulusan
                    </h4>
                    <p className="text-xs text-gray-500">
                      Pencarian, Filter, Paginasi, Ekspor Massal (Excel/PDF), Integrasi Data Induk
                      Santri Lulus, serta Antrean WhatsApp Resmi & Status Kirim.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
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
                    <button
                      type="button"
                      onClick={handleOpenAddSantri}
                      className="px-3 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah Santri
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        loadApplicants();
                        loadWhatsAppState();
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
                    {selectedApplicantIds.length > 0 && (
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

                    {showWaConfigForm && (
                      <form
                        onSubmit={handleSaveWaGatewayConfig}
                        className="p-3.5 rounded-xl bg-white border border-gray-200 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
                      >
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
                            passwordInput || '2011'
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
                                className="w-32 px-2.5 py-1.5 rounded-lg border border-gray-300 font-mono text-xs font-bold text-[#0B4F32] bg-white focus:border-[#0B4F32] outline-none"
                              />
                            </td>
                            <td className="p-3">
                              <div className="flex flex-col gap-1">
                                <span className="inline-flex items-center gap-1 font-semibold text-gray-700">
                                  <FileText className="w-3.5 h-3.5 text-[#0B4F32]" />
                                  {applicant.documents?.length || 0} Berkas
                                </span>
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
                              </div>
                            </td>
                            <td className="p-3">
                              <div className="flex flex-col gap-1.5">
                                <select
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
                                  className="px-2 py-1.5 rounded-lg border border-gray-300 bg-white font-semibold"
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
                                  className={`px-2 py-1 rounded-lg text-[10px] font-extrabold flex items-center gap-1 transition cursor-pointer border ${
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
                                className="px-2 py-1.5 rounded-lg border border-gray-300 bg-white font-semibold"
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
                                className="w-16 px-2 py-1.5 rounded-lg border border-gray-300 text-center font-bold"
                              />
                            </td>
                            <td className="p-3">
                              <select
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
                                className="px-2 py-1.5 rounded-lg border border-gray-300 bg-white font-bold"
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
                                    onClick={() =>
                                      handleMarkRowWaStatus(
                                        applicant.id,
                                        applicant.waSentStatus === 'Sudah Dikirim'
                                          ? 'Belum Dikirim'
                                          : 'Sudah Dikirim'
                                      )
                                    }
                                    title="Klik untuk menandai Sudah Dikirim / Belum Dikirim"
                                    className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border text-left transition cursor-pointer ${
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

                                    {/* Tombol WA: Kirim Pesan WhatsApp Informasi Data Kelulusan & Auto-Tandai Sudah Dikirim */}
                                    <a
                                      href={buildGraduationWhatsAppUrl(applicant, draftConfig)}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={() =>
                                        handleMarkRowWaStatus(applicant.id, 'Sudah Dikirim')
                                      }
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

                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditSantri(applicant)}
                                      className="p-1.5 rounded-lg text-[#0B4F32] hover:bg-emerald-50 transition"
                                      title="Edit Biodata Santri"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(applicant.id)}
                                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition"
                                      title="Hapus Data Santri"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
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

            {/* MODUL AKADEMIK GURU & INTEGRASI DATA INDUK SANTRI AKTIF */}
            {(activeTab === 'guru_induk' ||
              activeTab === 'guru_presensi' ||
              activeTab === 'guru_jadwal' ||
              activeTab === 'guru_rapor' ||
              activeTab === 'guru_tahfizh' ||
              activeTab === 'guru_akun') && (
              <TeacherAcademicModules
                activeSubTab={activeTab}
                staffRole={authRole}
                teacherProfile={teacherProfile}
                adminPassword={passwordInput || '2011'}
                config={draftConfig}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
