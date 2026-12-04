export interface TimelineStage {
  id: number;
  numberLabel: string;
  title: string;
  dateRange: string;
  description: string;
  iconName: 'inbox' | 'badge-check' | 'hourglass' | 'clipboard-list' | 'megaphone';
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
    mapsEmbedUrl: string;
    mapsExternalUrl: string;
  };
  driveConfig: {
    folderId: string;
    folderName: string;
    connectedAdminEmail: string;
    lastSyncedAt: string;
  };
}

export interface UploadedDocumentMeta {
  docType: 'foto' | 'akta' | 'kk' | 'ktp_ortu' | 'rapor' | 'lainnya';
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
  level: 'SD / MI' | 'SMP / MTs' | 'SMA / MA';
  birthPlace: string;
  birthDate: string;
  parentName: string;
  whatsapp: string;
  email: string;
  address: string;
  previousSchool: string;
  currentStage: 1 | 2 | 3 | 4 | 5;
  verificationStatus: 'Menunggu Verifikasi' | 'Terverifikasi' | 'Perlu Perbaikan';
  examScore?: number;
  graduationStatus: 'Belum Ditentukan' | 'Lulus Seleksi' | 'Cadangan' | 'Tidak Lulus';
  documents: UploadedDocumentMeta[];
  driveDossierFileId?: string;
  driveDossierLink?: string;
  createdAt: string;
  updatedAt: string;
}
