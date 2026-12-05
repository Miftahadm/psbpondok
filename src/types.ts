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

export interface TeacherAccountPublic {
  id: string;
  username: string;
  fullName: string;
  subjectSpecialty: string;
  homeroomClass?: string;
  createdAt: string;
}

export interface ActiveStudentRecord {
  id: string;
  applicantId?: string;
  nis: string;
  registrationNumber: string;
  fullName: string;
  gender: 'Putra' | 'Putri';
  level: string;
  className: string;
  dormitoryRoom: string;
  halaqahName: string;
  parentName: string;
  whatsapp: string;
  photoUrl?: string;
  status: 'Aktif' | 'Cuti' | 'Mutasi';
  enrolledAt: string;
  updatedAt: string;
}

export type AttendanceStatus = 'Hadir' | 'Izin' | 'Sakit' | 'Alpha';

export interface AttendanceRecord {
  id: string;
  date: string; // YYYY-MM-DD (WITA)
  sessionName: 'KBM Pagi' | 'Halaqah Tahfizh' | 'KBM Siang' | 'Sholat Berjamaah';
  className: string;
  studentId: string;
  studentName: string;
  status: AttendanceStatus;
  notes?: string;
  recordedBy: string;
  updatedAt: string;
}

export interface TeachingScheduleItem {
  id: string;
  day: 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu';
  timeSlot: string;
  subject: string;
  className: string;
  teacherId?: string;
  teacherName: string;
  room: string;
}

export interface AcademicGradeRecord {
  id: string;
  semester: string;
  studentId: string;
  studentName: string;
  className: string;
  subject: string;
  taskScore: number;
  midtermScore: number;
  finalScore: number;
  averageScore: number;
  predicate: 'A' | 'B' | 'C' | 'D';
  teacherNotes?: string;
  recordedBy: string;
  updatedAt: string;
}

export interface TahfizhLogRecord {
  id: string;
  date: string; // YYYY-MM-DD (WITA)
  studentId: string;
  studentName: string;
  halaqahName: string;
  category: 'Ziyadah (Hafalan Baru)' | "Muraja'ah (Mengulang)";
  juzNumber: number;
  surahAndVerses: string;
  fluencyGrade: 'Mumtaz' | 'Jayyid Jiddan' | 'Jayyid' | 'Maqbul';
  tajwidScore: number;
  teacherNotes?: string;
  recordedBy: string;
  createdAt: string;
}

export interface AcademicOverviewPayload {
  students: ActiveStudentRecord[];
  attendance: AttendanceRecord[];
  schedules: TeachingScheduleItem[];
  grades: AcademicGradeRecord[];
  tahfizhLogs: TahfizhLogRecord[];
  classes: string[];
}

