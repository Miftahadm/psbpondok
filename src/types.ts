export interface TimelineStage {
  id: number;
  numberLabel: string;
  title: string;
  dateRange: string;
  description: string;
  iconName:
    | 'inbox'
    | 'badge-check'
    | 'credit-card'
    | 'hourglass'
    | 'clipboard-list'
    | 'megaphone';
  isActive: boolean;
}

export interface AnnouncementCardData {
  id: string;
  badgeText: string;
  dateText: string;
  title: string;
  arabicGreeting?: string;
  content: string;
  checklist?: string[];
  variant: 'opening' | 'closing';
}

export interface RequiredDocumentConfig {
  docType: string;
  label: string;
  hint: string;
  isPasFoto?: boolean;
}

export interface FormConfig {
  formTitle: string;
  formSubtitle: string;
  availableLevels: string[];
  requiredDocuments: RequiredDocumentConfig[];
  agreementEnabled?: boolean;
  agreementTitle?: string;
  agreementCheckLabel?: string;
  agreementStatementText?: string;
}

export interface SocialLinksConfig {
  whatsappUrl: string;
  instagramUrl: string;
  instagramLabel?: string;
  youtubeUrl: string;
  youtubeLabel?: string;
  facebookUrl: string;
  facebookLabel?: string;
  tiktokUrl?: string;
  tiktokLabel?: string;
  showWhatsapp?: boolean;
  showInstagram?: boolean;
  showYoutube?: boolean;
  showFacebook?: boolean;
  showTiktok?: boolean;
}

export interface ExamScoreBreakdown {
  quran?: number;
  academic?: number;
  studentInterview?: number;
  parentInterview?: number;
  quranTahfizh?: number;
  akademik?: number;
  wawancaraSantri?: number;
  wawancaraWali?: number;
  finalScore?: number;
  recommendation?: 'Lulus Seleksi' | 'Cadangan' | 'Tidak Lulus' | 'Belum Ditentukan';
  notes?: string;
  gradedBy?: string;
  gradedAt?: string;
}

export interface InterviewAssignment {
  room?: string;
  sessionTime?: string;
  interviewDate?: string;
  examinerName?: string;
  attended?: boolean;
  attendedAt?: string;
  attendedBy?: string;
}

export interface UniformSizes {
  seragamHarian?: string;
  olahraga?: string;
  rompiSholat?: string;
  peciOrKerudung?: string;
  peciAtauKerudung?: string;
}

export interface ReRegistrationInfo {
  status: 'Belum Bayar' | 'Cicilan' | 'Lunas';
  totalFee: number;
  paidAmount: number;
  proofUrl?: string;
  verifiedByBendahara?: boolean;
  verifiedAt?: string;
  verifiedByName?: string;
  asramaRoom?: string;
  uniformSizes?: UniformSizes;
  submittedAt?: string;
  notes?: string;
}

export type StaffRole =
  | 'admin_utama'
  | 'verifikator'
  | 'bendahara'
  | 'penguji'
  | 'pimpinan';

export interface StaffAccountPublic {
  id: string;
  username: string;
  fullName: string;
  role: StaffRole;
  isActive: boolean;
  createdAt: string;
  lastLoginAt?: string;
}

export interface StaffSessionInfo {
  role: StaffRole;
  userId: string;
  username: string;
  fullName: string;
}

export interface AuditLogEntry {
  id: string;
  actorName: string;
  actorRole: StaffRole | 'public' | 'system';
  action: string;
  target?: string;
  details?: string;
  createdAt: string;
}

export interface PSBConfig {
  institutionName: string;
  institutionSubtitle: string;
  academicYear: string;
  logoUrl: string;
  heroHeading: string;
  heroSubheading: string;
  registrationOpenDate: string; // ISO string
  registrationCloseDate: string; // ISO string
  isRegistrationOpen: boolean;
  announcements: AnnouncementCardData[];
  timeline: TimelineStage[];
  contact: {
    address: string;
    email: string;
    phone: string;
    whatsapp: string;
    website: string;
    contactPersons?: { name: string; phone: string }[];
    mapsEmbedUrl: string;
    mapsExternalUrl: string;
  };
  socialLinks?: SocialLinksConfig;
  formConfig?: FormConfig;
  driveConfig: {
    folderId: string;
    folderName: string;
    connectedAdminEmail: string;
    lastSyncedAt: string;
  };
  updatedAt?: string;
}

export interface UploadedDocumentMeta {
  docType: string;
  label: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  driveFileId?: string;
  driveWebViewLink?: string;
  uploadedAt: string;
  localDataUrl?: string;
}

export interface SantriApplicant {
  id: string;
  registrationNumber: string;
  fullName: string;
  nik: string;
  nisn: string;
  gender: 'Putra' | 'Putri';
  level: string;
  targetClass?: string;
  birthPlace: string;
  birthDate: string;
  parentName: string;
  whatsapp: string;
  email: string;
  address: string;
  city?: string;
  province?: string;
  previousSchool: string;
  previousSchoolNpsn?: string;
  previousSchoolAddress?: string;
  fatherName?: string;
  fatherBirthPlace?: string;
  fatherBirthDate?: string;
  fatherProfession?: string;
  fatherEducation?: string;
  fatherIncome?: string;
  motherName?: string;
  motherBirthPlace?: string;
  motherBirthDate?: string;
  motherProfession?: string;
  motherEducation?: string;
  motherIncome?: string;
  organization?: string;
  angketTujuan?: string;
  angketKemauan?: string;
  angketPernahPondok?: string;
  angketPernahUjian?: string;
  angketSaudara?: string;
  angketPenanggungJawab?: string;
  angketPenyakitDahulu?: string;
  angketPenyakitMenular?: string;
  angketBelumDiterima?: string;
  healthPenyakitTertentu?: string;
  healthRawatInap?: string;
  healthRawatInapKapan?: string;
  healthDiagnosa?: string;
  healthOperasi?: string;
  healthAlergi?: string;
  healthKulit?: string;
  healthEpilepsi?: string;
  healthPengobatan?: string;
  healthObatRutin?: string;
  healthRiwayatMenular?: string;
  healthPenyakitBawaan?: string;
  healthGigi?: string;
  bsiVaNumber?: string;
  examQueueNumber?: string;
  paymentProofUrl?: string;
  isPaymentVerified?: boolean;
  waSentStatus?: 'Belum Dikirim' | 'Antrean' | 'Sudah Dikirim' | 'Gagal';
  waSentAt?: string;
  waLastTemplate?: string;
  waLastError?: string;
  agreementAccepted?: boolean;
  agreementAcceptedAt?: string;
  agreementStatementSnapshot?: string;
  currentStage: 1 | 2 | 3 | 4 | 5 | 6;
  verificationStatus: 'Menunggu Verifikasi' | 'Terverifikasi' | 'Perlu Perbaikan';
  examScore?: number;
  examScores?: ExamScoreBreakdown;
  interview?: InterviewAssignment;
  reRegistration?: ReRegistrationInfo;
  graduationStatus: 'Belum Ditentukan' | 'Lulus Seleksi' | 'Cadangan' | 'Tidak Lulus';
  documents: UploadedDocumentMeta[];
  driveDossierFileId?: string;
  driveDossierLink?: string;
  createdAt: string;
  updatedAt: string;
}

export type WhatsAppProviderMode = 'manual_wa_me' | 'meta_cloud_api' | 'custom_gateway';

export interface WhatsAppAutoEventsConfig {
  onRegister: boolean;
  onDocRevision: boolean;
  onAdm300Verified: boolean;
  onGraduated: boolean;
  onReRegVerified: boolean;
}

export interface WhatsAppApiPublicConfig {
  providerMode: WhatsAppProviderMode;
  apiUrl: string;
  phoneNumberId: string;
  senderName: string;
  hasApiToken: boolean;
  autoEvents?: WhatsAppAutoEventsConfig;
}

export interface WhatsAppQueueItem {
  id: string;
  applicantId: string;
  registrationNumber: string;
  recipientName: string;
  whatsapp: string;
  templateName: string;
  message: string;
  status: 'Antrean' | 'Sudah Dikirim' | 'Gagal';
  error?: string;
  queuedAt: string;
  sentAt?: string;
}

export interface PersistenceMetaSummary {
  schemaVersion?: number;
  lastSavedAt?: string;
  backupCount?: number;
  supabaseRemoteConfigured?: boolean;
  totalApplicants?: number;
  totalWaQueue?: number;
  appliedMigrationsCount?: number;
  currentWebVersion?: string;
  totalVersionLogs?: number;
  liveRevision?: number;
  buildFingerprint?: string;
}

export type WebVersionCategory =
  | 'Pembaruan Sistem'
  | 'Pembaruan Fitur'
  | 'Konfigurasi Admin'
  | 'Keamanan & Data'
  | 'Perbaikan';

export type WebVersionSource =
  | 'system_release'
  | 'auto_build'
  | 'auto_config'
  | 'manual_admin';

export interface WebVersionEntry {
  id: string;
  versionTag: string;
  title: string;
  category: WebVersionCategory;
  summary: string;
  changes: string[];
  source: WebVersionSource;
  buildFingerprint?: string;
  recordedAt: string;
  recordedBy: string;
}
