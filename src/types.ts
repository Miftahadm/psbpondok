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

export interface InfoLinkItem {
  id: string;
  title: string;
  url: string;
  description: string;
  thumbnailUrl: string;
}

export interface GalleryItem {
  id: string;
  imageUrl: string;
  description?: string;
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
  gallery?: GalleryItem[];
  announcements: AnnouncementCardData[];
  timeline: TimelineStage[];
  infoLinks?: InfoLinkItem[];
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
  birthPlace: string;
  birthDate: string;
  parentName: string;
  whatsapp: string;
  email: string;
  address: string;
  previousSchool: string;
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
  graduationStatus: 'Belum Ditentukan' | 'Lulus Seleksi' | 'Cadangan' | 'Tidak Lulus';
  documents: UploadedDocumentMeta[];
  driveDossierFileId?: string;
  driveDossierLink?: string;
  createdAt: string;
  updatedAt: string;
}

export type WhatsAppProviderMode = 'manual_wa_me' | 'meta_cloud_api' | 'custom_gateway';

export interface WhatsAppApiPublicConfig {
  providerMode: WhatsAppProviderMode;
  apiUrl: string;
  phoneNumberId: string;
  senderName: string;
  hasApiToken: boolean;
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


