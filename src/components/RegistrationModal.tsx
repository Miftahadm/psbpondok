import React, { useEffect, useState } from 'react';
import {
  X,
  CheckCircle2,
  Search,
  Upload,
  FileText,
  ExternalLink,
  Loader2,
  CloudUpload,
  AlertCircle,
  UserCheck,
  Edit3,
  Camera,
  FileDown,
  Image as ImageIcon,
  CreditCard,
  Lock,
  Clock,
  Calendar,
  Award,
  Shirt,
  ShieldAlert
} from 'lucide-react';
import {
  FormConfig,
  PersistenceMetaSummary,
  PSBConfig,
  RequiredDocumentConfig,
  SantriApplicant,
  UniformSizes,
  UploadedDocumentMeta
} from '../types';
import {
  getPublicInputRestrictionReason,
  getRegistrationCountdownState,
  getScheduleAccessTermsSummary,
  RegistrationCountdownState
} from '../utils/registrationSchedule';
import {
  ensureSupabaseBucket,
  uploadFileToSupabase,
  uploadApplicantDossierToSupabase
} from '../services/supabaseStorageService';
import { subscribeToRealtimeSync } from '../services/realtimeSyncService';
import {
  checkDuplicateNik,
  computeDefaultTotalFee,
  fetchPSBConfigBundle,
  generateNextExamQueueNumber,
  getAdminSessionInfo,
  lookupSantriApplicant,
  registerSantriApplicant,
  submitPublicReRegistration,
  syncApplicantsWithCloud,
  updateSantriApplicant
} from '../services/psbApiService';
import {
  downloadBothRegistrationJpegs,
  downloadRegistrationFormJpeg,
  downloadEntranceTestCardJpeg,
  downloadGraduationLetterPdf,
  downloadAgreementStatementPdf,
  downloadCompleteDossierPdf,
  PONDOK_ADM_BSI_NUMBER,
  PONDOK_ADM_BSI_HOLDER
} from '../services/documentGeneratorService';
import {
  DocumentCameraStudioModal,
  PasFotoBgColor
} from './DocumentCameraStudioModal';

export type ModalMode = 'pendaftaran' | 'edit' | 'cek' | null;

interface RegistrationModalProps {
  mode: ModalMode;
  onClose: () => void;
  onSwitchMode?: (nextMode: ModalMode) => void;
  driveFolderName: string;
  formConfig?: FormConfig;
  config?: PSBConfig;
  scheduleState?: RegistrationCountdownState;
  onConfigRefreshed?: (cfg: PSBConfig, meta?: PersistenceMetaSummary) => void;
  onApplicantSaved: (applicant: SantriApplicant) => void;
}

const DEFAULT_REQUIRED_DOCS: RequiredDocumentConfig[] = [
  {
    docType: 'foto',
    label: 'Pas Foto 3x4 (2 Lembar · Kemeja/Kerudung Putih)',
    hint: 'MTs / MA: Background Biru · SD: Background Merah (JPG/PNG)',
    isPasFoto: true
  },
  {
    docType: 'akta',
    label: 'Fotokopi Akta Kelahiran Anak (1 Lembar)',
    hint: 'Format PDF atau JPG/PNG jelas terbaca'
  },
  {
    docType: 'kk',
    label: 'Fotokopi Kartu Keluarga (KK) (1 Lembar)',
    hint: 'Format PDF atau JPG/PNG terbaru'
  },
  {
    docType: 'ktp_ortu',
    label: 'Fotokopi KTP (Orang Tua/Wali) & KIA (1 Lembar)',
    hint: 'Unggah KTP Orang Tua/Wali & KIA anak (PDF atau JPG/PNG)'
  },
  {
    docType: 'rapor',
    label: 'Surat Keterangan Lulus (SKL) / Rapor Sekolah Sebelumnya',
    hint: 'SKL dari sekolah sebelumnya atau halaman rapor terakhir (PDF/JPG/PNG)'
  },
  {
    docType: 'surat_sehat',
    label: 'Surat Kesehatan (Rumah Sakit, Klinik, atau Puskesmas)',
    hint: 'Surat keterangan sehat dari Rumah Sakit, Klinik, atau Puskesmas (PDF/JPG/PNG)'
  }
];

const DEFAULT_AGREEMENT_TITLE =
  'Formulir Digital Pernyataan Persetujuan Kesediaan Belajar di Pondok Pesantren Trubus Iman';
const DEFAULT_AGREEMENT_CHECK_LABEL =
  'Saya selaku Orang Tua / Wali dan Calon Santri menyetujui seluruh isi pernyataan di atas, bersedia belajar dan tinggal di Pondok Pesantren Trubus Iman, serta menyerahkan pendidikan santri sepenuhnya kepada pihak Pondok Pesantren.';
const DEFAULT_AGREEMENT_STATEMENT_TEXT = [
  'Dengan memohon ridho Allah Subhanahu wa Ta’ala, kami selaku Orang Tua / Wali dari calon santri tersebut di atas dengan penuh kesadaran dan keikhlasan menyatakan:',
  '1. Menyetujui dan bersedia agar putra/putri kami belajar serta mengikuti seluruh program pendidikan dan pembinaan kepesantrenan di Pondok Pesantren Trubus Iman hingga selesai.',
  '2. Menyerahkan sepenuhnya pendidikan akademik, keagamaan, tahfizhul Qur’an, pembinaan akhlak, serta penegakan disiplin putra/putri kami kepada Pimpinan dan Dewan Guru Pondok Pesantren Trubus Iman.',
  '3. Sanggup mematuhi seluruh peraturan, tata tertib, norma kesantrian, dan ketentuan administrasi yang ditetapkan oleh Pondok Pesantren Trubus Iman.',
  '4. Menerima segala kebijakan dan keputusan pembinaan Pimpinan Pondok Pesantren Trubus Iman demi kebaikan, keselamatan, dan keberkahan pendidikan putra/putri kami.'
].join('\n');

const STAGE_NAMES = [
  { id: 1, title: '1. Data Masuk', desc: 'Formulir & berkas diterima sistem' },
  { id: 2, title: '2. Verifikasi', desc: 'Pemeriksaan validitas berkas oleh panitia' },
  {
    id: 3,
    title: '3. Upload adm. PSB 300',
    desc: 'Upload bukti transfer Rp 300.000 & terbit Nomor Urut Tes'
  },
  { id: 4, title: '4. Ujian', desc: 'Pelaksanaan ujian seleksi santri baru' },
  { id: 5, title: '5. Penilaian', desc: 'Rekapitulasi nilai tes akademik & Al-Qur’an' },
  { id: 6, title: '6. Pengumuman', desc: 'Keputusan akhir kelulusan PSB' }
];

export const RegistrationModal: React.FC<RegistrationModalProps> = ({
  mode,
  onClose,
  onSwitchMode,
  driveFolderName,
  formConfig,
  config,
  scheduleState,
  onConfigRefreshed,
  onApplicantSaved
}) => {
  const activeStaffSession = getAdminSessionInfo();
  const hasAdminInputBypass = Boolean(
    activeStaffSession &&
      (activeStaffSession.role === 'admin_utama' || activeStaffSession.role === 'verifikator')
  );
  const effectiveScheduleState =
    scheduleState || (config ? getRegistrationCountdownState(config, new Date()) : undefined);
  const isPublicWindowOpen = effectiveScheduleState ? effectiveScheduleState.canPublicInput : true;
  const canPublicInput = isPublicWindowOpen || hasAdminInputBypass;
  const accessTerms =
    config && effectiveScheduleState
      ? getScheduleAccessTermsSummary(config, effectiveScheduleState)
      : null;
  const lockReasonMessage =
    (config && getPublicInputRestrictionReason(config, new Date())) ||
    (effectiveScheduleState?.phase === 'upcoming'
      ? `Waktu mulai pendaftaran belum tiba (dibuka mulai ${effectiveScheduleState.openDateFormattedWita}). Aplikasi saat ini hanya dapat dilihat oleh publik dan belum dapat menerima input data (kecuali Admin).`
      : 'Pendaftaran Berakhir. Penginputan data oleh publik telah ditutup (kecuali Admin).');
  const activeRequiredDocs =
    formConfig?.requiredDocuments && formConfig.requiredDocuments.length > 0
      ? formConfig.requiredDocuments
      : DEFAULT_REQUIRED_DOCS;
  const agreementEnabled = formConfig?.agreementEnabled ?? true;
  const activeAgreementTitle = formConfig?.agreementTitle || DEFAULT_AGREEMENT_TITLE;
  const activeAgreementCheckLabel =
    formConfig?.agreementCheckLabel || DEFAULT_AGREEMENT_CHECK_LABEL;
  const activeAgreementText =
    formConfig?.agreementStatementText || DEFAULT_AGREEMENT_STATEMENT_TEXT;
  const activeLevels =
    formConfig?.availableLevels && formConfig.availableLevels.length > 0
      ? formConfig.availableLevels
      : ['MTs', 'MA', 'SD / MI'];
  const synchronizedStages = STAGE_NAMES.map((st, idx) => {
    const timelineItem = config?.timeline?.[idx];
    return {
      id: st.id,
      title: timelineItem?.title || st.title,
      desc: timelineItem?.description || timelineItem?.dateRange || st.desc
    };
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [foundApplicant, setFoundApplicant] = useState<SantriApplicant | null>(null);

  // Registration / Edit Form State
  const [fullName, setFullName] = useState('');
  const [nik, setNik] = useState('');
  const [nisn, setNisn] = useState('');
  const [gender, setGender] = useState<'Putra' | 'Putri'>('Putra');
  const [level, setLevel] = useState<string>(activeLevels[0] || 'MTs');
  const [targetClass, setTargetClass] = useState('');
  const [birthPlace, setBirthPlace] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [parentName, setParentName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [previousSchool, setPreviousSchool] = useState('');
  const [previousSchoolNpsn, setPreviousSchoolNpsn] = useState('');
  const [previousSchoolAddress, setPreviousSchoolAddress] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [province, setProvince] = useState('');

  // Data Diri Orang Tua & Organisasi
  const [fatherName, setFatherName] = useState('');
  const [fatherBirthPlace, setFatherBirthPlace] = useState('');
  const [fatherBirthDate, setFatherBirthDate] = useState('');
  const [fatherProfession, setFatherProfession] = useState('');
  const [fatherEducation, setFatherEducation] = useState('');
  const [fatherIncome, setFatherIncome] = useState('');
  const [motherName, setMotherName] = useState('');
  const [motherBirthPlace, setMotherBirthPlace] = useState('');
  const [motherBirthDate, setMotherBirthDate] = useState('');
  const [motherProfession, setMotherProfession] = useState('');
  const [motherEducation, setMotherEducation] = useState('');
  const [motherIncome, setMotherIncome] = useState('');
  const [organization, setOrganization] = useState('Tidak Ada');

  // Angket Data Tambahan (Rows 34-42)
  const [angketTujuan, setAngketTujuan] = useState('');
  const [angketKemauan, setAngketKemauan] = useState('');
  const [angketPernahPondok, setAngketPernahPondok] = useState('');
  const [angketPernahUjian, setAngketPernahUjian] = useState('');
  const [angketSaudara, setAngketSaudara] = useState('');
  const [angketPenanggungJawab, setAngketPenanggungJawab] = useState('ORANG TUA KANDUNG');
  const [angketPenyakitDahulu, setAngketPenyakitDahulu] = useState('');
  const [angketPenyakitMenular, setAngketPenyakitMenular] = useState('');
  const [angketBelumDiterima, setAngketBelumDiterima] = useState('');

  // Formulir Kesehatan (Rows 43, 47, 48, 49, 50, 53, 54, 55, 59, 61, 63, 64, 65)
  const [healthPenyakitTertentu, setHealthPenyakitTertentu] = useState('Tidak');
  const [healthRawatInap, setHealthRawatInap] = useState('Tidak');
  const [healthRawatInapKapan, setHealthRawatInapKapan] = useState('-');
  const [healthDiagnosa, setHealthDiagnosa] = useState('-');
  const [healthOperasi, setHealthOperasi] = useState('Tidak');
  const [healthAlergi, setHealthAlergi] = useState('Tidak');
  const [healthKulit, setHealthKulit] = useState('Tidak');
  const [healthEpilepsi, setHealthEpilepsi] = useState('Tidak');
  const [healthPengobatan, setHealthPengobatan] = useState('Tidak');
  const [healthObatRutin, setHealthObatRutin] = useState('Tidak');
  const [healthRiwayatMenular, setHealthRiwayatMenular] = useState('Tidak');
  const [healthPenyakitBawaan, setHealthPenyakitBawaan] = useState('Tidak');
  const [healthGigi, setHealthGigi] = useState('Tidak');

  const [documents, setDocuments] = useState<UploadedDocumentMeta[]>([]);
  const [agreementAccepted, setAgreementAccepted] = useState(false);

  // Submission & Camera Studio State
  const [pasFotoBgColor, setPasFotoBgColor] = useState<PasFotoBgColor>('biru');
  const [studioModalState, setStudioModalState] = useState<{
    isOpen: boolean;
    docType: UploadedDocumentMeta['docType'];
    docLabel: string;
    mode: 'camera' | 'file';
    initialFile?: File | null;
  } | null>(null);
  const [uploadingDocType, setUploadingDocType] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [registeredResult, setRegisteredResult] = useState<SantriApplicant | null>(null);
  const [generatedJpegs, setGeneratedJpegs] = useState<{
    formJpegUrl: string;
    testCardJpegUrl: string;
  } | null>(null);
  const [confirmOverwriteModal, setConfirmOverwriteModal] = useState(false);

  // Duplicate NIK & Re-Registration State
  const [nikDupInfo, setNikDupInfo] = useState<{
    exists: boolean;
    applicantSummary?: {
      registrationNumber: string;
      fullNameMasked: string;
      level: string;
      gender: string;
    };
  } | null>(null);
  const [reRegPaidAmount, setReRegPaidAmount] = useState('');
  const [reRegNotes, setReRegNotes] = useState('');
  const [reRegProofUrl, setReRegProofUrl] = useState('');
  const [reRegUniformSizes, setReRegUniformSizes] = useState<UniformSizes>({});
  const [reRegSaving, setReRegSaving] = useState(false);
  const [reRegMessage, setReRegMessage] = useState<string | null>(null);
  const [reRegError, setReRegError] = useState<string | null>(null);

  useEffect(() => {
    if (!mode) return;
    if (mode === 'pendaftaran' && !activeLevels.includes(level)) {
      setLevel(activeLevels[0] || 'MTs');
    }
    setNikDupInfo(null);
    let active = true;
    fetchPSBConfigBundle()
      .then((bundle) => {
        if (active) {
          onConfigRefreshed?.(bundle.config, bundle.persistenceMeta);
        }
      })
      .catch(() => {
        // ignore offline warning
      });
    void syncApplicantsWithCloud();
    return () => {
      active = false;
    };
  }, [mode]);

  useEffect(() => {
    if (!mode) return;
    const unsubscribe = subscribeToRealtimeSync((event) => {
      if (event.scope === 'config' || event.scope === 'all') {
        fetchPSBConfigBundle()
          .then((bundle) => {
            onConfigRefreshed?.(bundle.config, bundle.persistenceMeta);
          })
          .catch(() => {
            // ignore offline error
          });
      }
      if (
        (event.scope === 'applicants' || event.scope === 'wa' || event.scope === 'all') &&
        mode === 'cek' &&
        foundApplicant?.registrationNumber
      ) {
        lookupSantriApplicant(foundApplicant.registrationNumber)
          .then((fresh) => {
            setFoundApplicant(fresh);
          })
          .catch(() => {
            // ignore background lookup error
          });
      }
    });
    return () => {
      unsubscribe();
    };
  }, [mode, foundApplicant?.registrationNumber]);

  useEffect(() => {
    if (!foundApplicant) return;
    setReRegPaidAmount(
      foundApplicant.reRegistration?.paidAmount !== undefined
        ? String(foundApplicant.reRegistration.paidAmount)
        : ''
    );
    setReRegNotes(foundApplicant.reRegistration?.notes || '');
    setReRegProofUrl(foundApplicant.reRegistration?.proofUrl || '');
    setReRegUniformSizes(foundApplicant.reRegistration?.uniformSizes || {});
    setReRegMessage(null);
    setReRegError(null);
  }, [foundApplicant?.id]);

  if (!mode) return null;

  const handleNikCheck = async (rawNik: string) => {
    if (mode !== 'pendaftaran') {
      setNikDupInfo(null);
      return;
    }
    const clean = rawNik.replace(/\D/g, '');
    if (clean.length < 16) {
      setNikDupInfo(null);
      return;
    }
    try {
      const res = await checkDuplicateNik(clean);
      setNikDupInfo(res);
    } catch {
      setNikDupInfo(null);
    }
  };

  const handleReRegistrationProofUpload = async (files: FileList | null) => {
    if (!files || files.length === 0 || !foundApplicant) return;
    setUploadingDocType('rereg_proof');
    setReRegError(null);
    try {
      const file = await resizeDocumentImageAuto(files[0], 1280);
      const localUrl = await fileToDataUrl(file);
      let finalUrl = localUrl;
      try {
        const bucket = await ensureSupabaseBucket(driveFolderName);
        const safeName = `DAFTAR_ULANG_${foundApplicant.registrationNumber}_${file.name}`;
        const uploaded = await uploadFileToSupabase(file, bucket.name, safeName);
        if (uploaded.webViewLink) finalUrl = uploaded.webViewLink;
      } catch {
        // fallback localUrl
      }
      setReRegProofUrl(finalUrl);
    } catch (err: any) {
      setReRegError(err?.message || 'Gagal mengunggah bukti pembayaran daftar ulang.');
    } finally {
      setUploadingDocType(null);
    }
  };

  const handleSubmitReRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!foundApplicant) return;
    setReRegSaving(true);
    setReRegMessage(null);
    setReRegError(null);
    try {
      const paidVal = Number(String(reRegPaidAmount || '0').replace(/\D/g, '')) || 0;
      const updated = await submitPublicReRegistration(foundApplicant.id, {
        paidAmount: paidVal,
        proofUrl: reRegProofUrl || foundApplicant.reRegistration?.proofUrl,
        uniformSizes: reRegUniformSizes,
        notes: reRegNotes,
        nikVerification: foundApplicant.nik
      });
      setFoundApplicant(updated);
      onApplicantSaved(updated);
      setReRegMessage(
        'Konfirmasi pembayaran daftar ulang & ukuran seragam berhasil disimpan. Panitia Bendahara akan segera memverifikasi.'
      );
    } catch (err: any) {
      setReRegError(err?.message || 'Gagal menyimpan data daftar ulang.');
    } finally {
      setReRegSaving(false);
    }
  };

  const populateFormFromApplicant = (app: SantriApplicant) => {
    setFullName(app.fullName);
    setNik(app.nik);
    setNisn(app.nisn);
    setGender(app.gender);
    setLevel(app.level);
    setTargetClass(app.targetClass || '');
    setBirthPlace(app.birthPlace);
    setBirthDate(app.birthDate);
    setParentName(app.parentName);
    setWhatsapp(app.whatsapp);
    setEmail(app.email);
    setPreviousSchool(app.previousSchool);
    setPreviousSchoolNpsn(app.previousSchoolNpsn || '');
    setPreviousSchoolAddress(app.previousSchoolAddress || '');
    setAddress(app.address);
    setCity(app.city || '');
    setProvince(app.province || '');

    setFatherName(app.fatherName || '');
    setFatherBirthPlace(app.fatherBirthPlace || '');
    setFatherBirthDate(app.fatherBirthDate || '');
    setFatherProfession(app.fatherProfession || '');
    setFatherEducation(app.fatherEducation || '');
    setFatherIncome(app.fatherIncome || '');
    setMotherName(app.motherName || '');
    setMotherBirthPlace(app.motherBirthPlace || '');
    setMotherBirthDate(app.motherBirthDate || '');
    setMotherProfession(app.motherProfession || '');
    setMotherEducation(app.motherEducation || '');
    setMotherIncome(app.motherIncome || '');
    setOrganization(app.organization || 'Tidak Ada');

    setAngketTujuan(app.angketTujuan || '');
    setAngketKemauan(app.angketKemauan || '');
    setAngketPernahPondok(app.angketPernahPondok || '');
    setAngketPernahUjian(app.angketPernahUjian || '');
    setAngketSaudara(app.angketSaudara || '');
    setAngketPenanggungJawab(app.angketPenanggungJawab || 'ORANG TUA KANDUNG');
    setAngketPenyakitDahulu(app.angketPenyakitDahulu || '');
    setAngketPenyakitMenular(app.angketPenyakitMenular || '');
    setAngketBelumDiterima(app.angketBelumDiterima || '');

    setHealthPenyakitTertentu(app.healthPenyakitTertentu || 'Tidak');
    setHealthRawatInap(app.healthRawatInap || 'Tidak');
    setHealthRawatInapKapan(app.healthRawatInapKapan || '-');
    setHealthDiagnosa(app.healthDiagnosa || '-');
    setHealthOperasi(app.healthOperasi || 'Tidak');
    setHealthAlergi(app.healthAlergi || 'Tidak');
    setHealthKulit(app.healthKulit || 'Tidak');
    setHealthEpilepsi(app.healthEpilepsi || 'Tidak');
    setHealthPengobatan(app.healthPengobatan || 'Tidak');
    setHealthObatRutin(app.healthObatRutin || 'Tidak');
    setHealthRiwayatMenular(app.healthRiwayatMenular || 'Tidak');
    setHealthPenyakitBawaan(app.healthPenyakitBawaan || 'Tidak');
    setHealthGigi(app.healthGigi || 'Tidak');

    setDocuments(app.documents || []);
    setAgreementAccepted(Boolean(app.agreementAccepted));
  };

  const handleLookup = async (customQuery?: string) => {
    const q = (customQuery ?? searchQuery).trim();
    if (!q) return;
    setLookupLoading(true);
    setLookupError(null);
    setFoundApplicant(null);

    try {
      const applicant = await lookupSantriApplicant(q);
      setFoundApplicant(applicant);
      if (mode === 'edit') {
        populateFormFromApplicant(applicant);
      }
    } catch (err: any) {
      setLookupError(err.message);
    } finally {
      setLookupLoading(false);
    }
  };


  const resizeDocumentImageAuto = (file: File, maxDim = 1280): Promise<File> => {
    return new Promise((resolve) => {
      if (!file.type.startsWith('image/')) {
        resolve(file);
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') {
          resolve(file);
          return;
        }
        const img = new Image();
        img.onload = () => {
          let targetW = img.width;
          let targetH = img.height;
          if (targetW > maxDim || targetH > maxDim) {
            if (targetW > targetH) {
              targetH = Math.round((targetH * maxDim) / targetW);
              targetW = maxDim;
            } else {
              targetW = Math.round((targetW * maxDim) / targetH);
              targetH = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(file);
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          canvas.toBlob(
            (blob) => {
              if (!blob) {
                resolve(file);
                return;
              }
              const resized = new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), {
                type: 'image/jpeg'
              });
              resolve(resized);
            },
            'image/jpeg',
            0.86
          );
        };
        img.onerror = () => resolve(file);
        img.src = reader.result;
      };
      reader.onerror = () => resolve(file);
      reader.readAsDataURL(file);
    });
  };

  const fileToDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          resolve(reader.result);
        } else {
          reject(new Error('Gagal membaca berkas.'));
        }
      };
      reader.onerror = () => reject(new Error('Gagal membaca berkas.'));
      reader.readAsDataURL(file);
    });
  };

  const processAndAttachFile = async (
    docType: UploadedDocumentMeta['docType'],
    label: string,
    rawFile: File,
    bgColorUsed?: PasFotoBgColor
  ) => {
    if (!canPublicInput) {
      setSubmitError(lockReasonMessage);
      return;
    }
    setUploadingDocType(docType);
    setSubmitError(null);

    try {
      const file =
        docType === 'foto' ? rawFile : await resizeDocumentImageAuto(rawFile, 1280);

      // Persist Base64 Data URL and upload directly to Supabase Storage (kaizura01@gmail.com)
      const localDataUrl = await fileToDataUrl(file);

      let driveFileId: string | undefined;
      let driveWebViewLink: string | undefined;

      // Always upload directly to Supabase Storage (kaizura01@gmail.com)
      try {
        const bucket = await ensureSupabaseBucket(driveFolderName);
        const bgTag = bgColorUsed ? `_BG_${bgColorUsed.toUpperCase()}` : '';
        const safeName = `${docType.toUpperCase()}${bgTag}_${(fullName || 'Santri').replace(/\s+/g, '_')}_${file.name}`;
        const uploaded = await uploadFileToSupabase(file, bucket.name, safeName);
        driveFileId = uploaded.id;
        driveWebViewLink = uploaded.webViewLink;
      } catch (sbErr) {
        console.warn('Direct Supabase upload deferred to Admin Panel sync:', sbErr);
      }

      const finalLabel =
        docType === 'foto' && bgColorUsed
          ? `${label} (Background ${bgColorUsed === 'merah' ? 'Merah' : 'Biru'})`
          : label;

      const newDocMeta: UploadedDocumentMeta = {
        docType,
        label: finalLabel,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || 'application/octet-stream',
        driveFileId,
        driveWebViewLink,
        localDataUrl,
        uploadedAt: new Date().toISOString()
      };

      const nextDocs = [
        ...documents.filter((d) => d.docType !== docType),
        newDocMeta
      ];
      setDocuments(nextDocs);

      // If user is uploading "adm. PSB 300" directly from "Cek Status Pendaftaran & Kelulusan PSB"
      // or from the Registration Success screen, immediately persist the transfer proof to their
      // applicant record, advance stage to "3. Upload adm. PSB 300", and assign their Nomor Urut Tes!
      const targetActiveApplicant =
        mode === 'cek' && foundApplicant ? foundApplicant : registeredResult;
      if (targetActiveApplicant && docType === 'bukti_transfer_adm') {
        const currentApplicantDocs = [
          ...(targetActiveApplicant.documents || []).filter(
            (d) => d.docType !== 'bukti_transfer_adm'
          ),
          newDocMeta
        ];
        const nextStage = Math.max(targetActiveApplicant.currentStage || 1, 3) as
          | 1
          | 2
          | 3
          | 4
          | 5
          | 6;
        const updated = await updateSantriApplicant(targetActiveApplicant.id, {
          documents: currentApplicantDocs,
          paymentProofUrl: driveWebViewLink || localDataUrl,
          examQueueNumber: targetActiveApplicant.examQueueNumber || undefined,
          currentStage: nextStage
        });
        if (foundApplicant && foundApplicant.id === updated.id) {
          setFoundApplicant(updated);
        }
        if (registeredResult && registeredResult.id === updated.id) {
          setRegisteredResult(updated);
          try {
            const jpegs = await downloadBothRegistrationJpegs(updated, config);
            setGeneratedJpegs(jpegs);
          } catch {
            // ignore auto-download error
          }
        }
        onApplicantSaved(updated);
      }
    } catch (err: any) {
      setSubmitError(err.message || 'Gagal memproses berkas.');
    } finally {
      setUploadingDocType(null);
    }
  };

  const handleFileChange = async (
    docType: UploadedDocumentMeta['docType'],
    label: string,
    fileList: FileList | null
  ) => {
    if (!fileList || fileList.length === 0) return;
    const selectedFile = fileList[0];

    // If Pas Foto is uploaded as an image, open the Red/Blue Background Studio before uploading
    if (docType === 'foto' && selectedFile.type.startsWith('image/')) {
      setStudioModalState({
        isOpen: true,
        docType,
        docLabel: label,
        mode: 'file',
        initialFile: selectedFile
      });
      return;
    }

    await processAndAttachFile(docType, label, selectedFile);
  };

  const executeSaveApplicant = async () => {
    setConfirmOverwriteModal(false);
    if (!canPublicInput) {
      setSubmitError(lockReasonMessage);
      return;
    }
    if (mode === 'pendaftaran' && nikDupInfo?.exists) {
      setSubmitError(
        `NIK ini sudah terdaftar atas nama ${nikDupInfo.applicantSummary?.fullNameMasked || 'calon santri'} (${nikDupInfo.applicantSummary?.registrationNumber || ''}). Gunakan menu Edit Formulir atau Cek PSB.`
      );
      return;
    }
    if (agreementEnabled && !agreementAccepted) {
      setSubmitError(
        'Mohon centang kotak persetujuan Formulir Digital Pernyataan Kesediaan Belajar di Pondok Pesantren Trubus Iman sebelum mengirim formulir.'
      );
      return;
    }
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const agreedTimestamp = agreementAccepted ? new Date().toISOString() : undefined;
      const effectiveParentName =
        parentName.trim() || fatherName.trim() || motherName.trim();
      const payload = {
        fullName,
        nik,
        nisn,
        gender,
        level,
        targetClass: targetClass.trim() || undefined,
        birthPlace,
        birthDate,
        parentName: effectiveParentName,
        whatsapp,
        email,
        previousSchool,
        previousSchoolNpsn: previousSchoolNpsn.trim() || undefined,
        previousSchoolAddress: previousSchoolAddress.trim() || undefined,
        address,
        city: city.trim() || undefined,
        province: province.trim() || undefined,
        fatherName: fatherName.trim() || undefined,
        fatherBirthPlace: fatherBirthPlace.trim() || undefined,
        fatherBirthDate: fatherBirthDate.trim() || undefined,
        fatherProfession: fatherProfession.trim() || undefined,
        fatherEducation: fatherEducation.trim() || undefined,
        fatherIncome: fatherIncome.trim() || undefined,
        motherName: motherName.trim() || undefined,
        motherBirthPlace: motherBirthPlace.trim() || undefined,
        motherBirthDate: motherBirthDate.trim() || undefined,
        motherProfession: motherProfession.trim() || undefined,
        motherEducation: motherEducation.trim() || undefined,
        motherIncome: motherIncome.trim() || undefined,
        organization: organization.trim() || undefined,
        angketTujuan: angketTujuan.trim() || undefined,
        angketKemauan: angketKemauan.trim() || undefined,
        angketPernahPondok: angketPernahPondok.trim() || undefined,
        angketPernahUjian: angketPernahUjian.trim() || undefined,
        angketSaudara: angketSaudara.trim() || undefined,
        angketPenanggungJawab: angketPenanggungJawab.trim() || undefined,
        angketPenyakitDahulu: angketPenyakitDahulu.trim() || undefined,
        angketPenyakitMenular: angketPenyakitMenular.trim() || undefined,
        angketBelumDiterima: angketBelumDiterima.trim() || undefined,
        healthPenyakitTertentu,
        healthRawatInap,
        healthRawatInapKapan: healthRawatInap === 'Ya' ? healthRawatInapKapan : '-',
        healthDiagnosa: healthRawatInap === 'Ya' ? healthDiagnosa : '-',
        healthOperasi,
        healthAlergi,
        healthKulit,
        healthEpilepsi,
        healthPengobatan,
        healthObatRutin,
        healthRiwayatMenular,
        healthPenyakitBawaan,
        healthGigi,
        documents,
        agreementAccepted: agreementEnabled ? agreementAccepted : false,
        agreementAcceptedAt: agreedTimestamp,
        agreementStatementSnapshot: agreementEnabled ? activeAgreementText : ''
      };

      const isEdit = mode === 'edit' && foundApplicant;
      let savedApplicant: SantriApplicant = isEdit
        ? await updateSantriApplicant(foundApplicant.id, payload)
        : await registerSantriApplicant(payload);

      // Always sync JSON dossier to Supabase Storage
      try {
        const bucket = await ensureSupabaseBucket(driveFolderName);
        const dossierFile = await uploadApplicantDossierToSupabase(savedApplicant, bucket.name);
        savedApplicant = await updateSantriApplicant(savedApplicant.id, {
          driveDossierFileId: dossierFile.id,
          driveDossierLink: dossierFile.webViewLink
        });
      } catch (sbErr) {
        console.warn('Dossier Supabase sync skipped:', sbErr);
      }

      setRegisteredResult(savedApplicant);
      onApplicantSaved(savedApplicant);

      // Automatically generate and download:
      // 1) File PDF Formulir Pendaftaran Lengkap + Lampiran Berkas
      // 2) File JPEG Formulir Resmi & Kartu Tes Masuk
      // 3) File PDF Surat Pernyataan Resmi Kesediaan Menyerahkan Pendidikan Santri
      try {
        await downloadCompleteDossierPdf(savedApplicant, config);
      } catch (dossierPdfErr) {
        console.warn('Auto Dossier PDF download warning:', dossierPdfErr);
      }

      try {
        const jpegs = await downloadBothRegistrationJpegs(savedApplicant, config);
        setGeneratedJpegs(jpegs);
      } catch (dlErr) {
        console.warn('Auto JPEG download warning:', dlErr);
      }

      if (agreementEnabled && agreementAccepted) {
        try {
          await new Promise((r) => setTimeout(r, 500));
          await downloadAgreementStatementPdf(savedApplicant, config);
        } catch (pdfErr) {
          console.warn('Auto Agreement PDF download warning:', pdfErr);
        }
      }
    } catch (err: any) {
      setSubmitError(err.message || 'Terjadi kesalahan saat mengirim formulir.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'edit' && foundApplicant) {
      // Mandatory explicit confirmation before mutating/overwriting existing record & Supabase Storage dossier
      setConfirmOverwriteModal(true);
      return;
    }
    await executeSaveApplicant();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-stone-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Top Modal Header */}
        <div className="bg-islamic-pattern px-6 py-4 text-white border-b-2 border-[#C59B27] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-lg sm:text-xl font-bold">
              {mode === 'pendaftaran' &&
                (formConfig?.formTitle || 'Formulir Pendaftaran Santri - Santriwati Baru 2027–2028')}
              {mode === 'edit' && 'Edit Formulir & Pembaruan Berkas Santri'}
              {mode === 'cek' && 'Cek Status Pendaftaran & Kelulusan PSB'}
            </h2>
            <p className="text-xs text-[#E5C158] mt-0.5">
              {formConfig?.formSubtitle ||
                `Pondok Pesantren Trubus Iman · Berfikir Modern, Berakhlak Al-Qur'an`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-6 flex-1">

          {/* LIVE SCHEDULE & ACCESS TERMS SUMMARY STRIP */}
          {effectiveScheduleState && accessTerms && (
            <div
              className={`p-3 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                !isPublicWindowOpen && hasAdminInputBypass
                  ? 'bg-emerald-50 border-emerald-300 text-[#0B4F32]'
                  : effectiveScheduleState.phase === 'open'
                  ? 'bg-emerald-50/70 border-emerald-200 text-[#0B4F32]'
                  : effectiveScheduleState.phase === 'upcoming'
                  ? 'bg-[#FDF8E7] border-[#C59B27]/70 text-amber-900'
                  : 'bg-red-50/80 border-red-200 text-red-800'
              }`}
            >
              <div className="space-y-0.5">
                <div className="font-extrabold">
                  {!isPublicWindowOpen && hasAdminInputBypass
                    ? `Mode Akses Admin Aktif (${activeStaffSession?.fullName}) — Bebas Input Saat Jadwal Publik Terkunci`
                    : accessTerms.modeTitle}
                </div>
                <div className="text-[11px] opacity-90">
                  Periode Pendaftaran (WITA): <strong>{accessTerms.periodText}</strong>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-white/80 border border-current/20 font-mono-tabular font-bold text-[11px] shrink-0">
                {effectiveScheduleState.countdownText}
              </span>
            </div>
          )}

          {/* PUBLIC INPUT LOCK BANNER FOR 'pendaftaran' & 'edit' WHEN BEFORE START OR AFTER END */}
          {!canPublicInput && (mode === 'pendaftaran' || mode === 'edit') && effectiveScheduleState && (
            <div
              className={`p-6 sm:p-8 rounded-2xl border-2 text-center space-y-4 ${
                effectiveScheduleState.phase === 'upcoming'
                  ? 'bg-[#FDF8E7] border-[#C59B27]'
                  : 'bg-red-50/80 border-red-300'
              }`}
            >
              <div
                className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center shadow-sm ${
                  effectiveScheduleState.phase === 'upcoming'
                    ? 'bg-[#0B4F32] text-[#E5C158]'
                    : 'bg-red-600 text-white'
                }`}
              >
                <Lock className="w-7 h-7" />
              </div>

              <div className="space-y-1.5 max-w-xl mx-auto">
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold ${
                    effectiveScheduleState.phase === 'upcoming'
                      ? 'bg-amber-500 text-white'
                      : 'bg-red-600 text-white'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{effectiveScheduleState.countdownLabel}</span>
                </span>

                <h3
                  className={`text-xl sm:text-2xl font-extrabold pt-1 ${
                    effectiveScheduleState.phase === 'upcoming' ? 'text-[#0B4F32]' : 'text-red-700'
                  }`}
                >
                  {effectiveScheduleState.phase === 'upcoming'
                    ? 'Waktu Pendaftaran Belum Dimulai'
                    : 'Pendaftaran Berakhir'}
                </h3>

                <div
                  className={`text-sm sm:text-base font-extrabold font-mono-tabular py-2 px-4 rounded-xl inline-block border ${
                    effectiveScheduleState.phase === 'upcoming'
                      ? 'bg-white border-[#C59B27] text-[#0B4F32]'
                      : 'bg-white border-red-300 text-red-700'
                  }`}
                >
                  {effectiveScheduleState.countdownText}
                </div>

                <p className="text-xs sm:text-sm text-stone-700 leading-relaxed pt-1">
                  {effectiveScheduleState.phase === 'upcoming' ? (
                    <>
                      Aplikasi PSB dapat dibuka oleh publik untuk melihat informasi, namun{' '}
                      <strong>penginputan dan perubahan data belum dapat dilakukan</strong>{' '}
                      hingga waktu mulai pendaftaran tiba pada{' '}
                      <strong>{effectiveScheduleState.openDateFormattedWita}</strong> s.d.{' '}
                      <strong>{effectiveScheduleState.closeDateFormattedWita}</strong> (kecuali oleh{' '}
                      <strong>Admin Panitia PSB</strong>).
                    </>
                  ) : (
                    <>
                      Periode pendaftaran ({effectiveScheduleState.dateRangeReadableWita}) telah
                      berakhir pada <strong>{effectiveScheduleState.closeDateFormattedWita}</strong>.
                      Penginputan dan perubahan formulir oleh publik telah ditutup (kecuali oleh{' '}
                      <strong>Admin Panitia PSB</strong>).
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                {onSwitchMode && (
                  <button
                    type="button"
                    onClick={() => onSwitchMode('cek')}
                    className="px-4 py-2.5 rounded-xl bg-[#0B4F32] hover:bg-[#083b25] text-white text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer"
                  >
                    <Search className="w-4 h-4 text-[#E5C158]" />
                    <span>Buka Cek Status PSB</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-white border border-stone-300 hover:bg-stone-50 text-stone-700 text-xs sm:text-sm font-bold cursor-pointer"
                >
                  Kembali ke Dashboard
                </button>
              </div>
            </div>
          )}

          {/* Lookup Bar for 'cek' (always available) or 'edit' (only when registration window is open) */}
          {(mode === 'cek' || (mode === 'edit' && canPublicInput)) && !registeredResult && (
            <div className="p-4 rounded-xl bg-[#F6F5F0] border border-stone-200 space-y-3">
              <label className="block text-sm font-bold text-[#0B4F32]">
                Cari Data Calon Santri (Nomor Pendaftaran / NIK / No. WhatsApp)
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleLookup()}
                  placeholder="Contoh: PSB-TI-2027-0001 atau 6401041205140001"
                  className="flex-1 px-3.5 py-2.5 text-sm rounded-lg bg-white border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                />
                <button
                  type="button"
                  onClick={() => handleLookup()}
                  disabled={lookupLoading}
                  className="px-5 py-2.5 rounded-lg bg-[#0B4F32] text-white text-sm font-semibold hover:bg-[#083b25] transition-colors flex items-center justify-center gap-2 shrink-0"
                >
                  {lookupLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Search className="w-4 h-4" />
                  )}
                  <span>Cari Data PSB</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-stone-600">
                <span>Contoh Data Demo:</span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('PSB-TI-2027-0001');
                    handleLookup('PSB-TI-2027-0001');
                  }}
                  className="underline font-mono-tabular text-[#0B4F32] hover:text-[#06301E] font-semibold"
                >
                  PSB-TI-2027-0001 (Muhammad Azzam - Belum Upload adm. PSB 300)
                </button>
                <span>·</span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('PSB-TI-2027-0002');
                    handleLookup('PSB-TI-2027-0002');
                  }}
                  className="underline font-mono-tabular text-[#0B4F32] hover:text-[#06301E] font-semibold"
                >
                  PSB-TI-2027-0002 (Aisyah Humaira - Terverifikasi)
                </button>
              </div>

              {lookupError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{lookupError}</span>
                </div>
              )}
            </div>
          )}

          {/* CEK PSB RESULT VIEW */}
          {mode === 'cek' && foundApplicant && (
            <div className="space-y-6">
              {(() => {
                const transferDocInCek = (foundApplicant.documents || []).find(
                  (d) => d.docType === 'bukti_transfer_adm'
                );
                const hasTransferProofInCek =
                  Boolean(foundApplicant.paymentProofUrl) || Boolean(transferDocInCek);
                const transferViewUrl =
                  foundApplicant.paymentProofUrl ||
                  transferDocInCek?.driveWebViewLink ||
                  transferDocInCek?.localDataUrl;
                const isAdmVerifiedByAdmin =
                  Boolean(foundApplicant.isPaymentVerified) || foundApplicant.currentStage >= 4;

                return (
                  <>
                    <div className="p-5 rounded-xl bg-white border border-stone-200 shadow-xs space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-200">
                        <div className="flex flex-wrap items-center gap-4">
                          <div>
                            <div className="text-xs text-stone-500 font-medium">
                              Nomor Pendaftaran Resmi
                            </div>
                            <div className="text-xl font-bold font-mono-tabular text-[#0B4F32]">
                              {foundApplicant.registrationNumber}
                            </div>
                          </div>
                          <div className="h-8 w-px bg-stone-200 hidden sm:block" />
                          <div>
                            <div className="text-xs text-stone-500 font-medium">
                              Nomor Urut Tes / Ujian Masuk
                            </div>
                            {foundApplicant.examQueueNumber ? (
                              <div className="text-lg font-extrabold font-mono-tabular text-[#06301E] bg-[#E5C158]/40 px-2.5 py-0.5 rounded-lg border border-[#C59B27] inline-block">
                                {foundApplicant.examQueueNumber}
                              </div>
                            ) : (
                              <div className="text-xs font-bold text-amber-700">
                                Belum Terbit (Upload di Tahap 3. adm. PSB 300)
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          <span className="font-semibold text-stone-700">
                            Status Verifikasi:{' '}
                            <strong className="text-[#0B4F32]">
                              {foundApplicant.verificationStatus}
                            </strong>
                          </span>
                          <span>·</span>
                          <span className="font-semibold text-stone-700">
                            Hasil Seleksi:{' '}
                            <strong className="text-[#9A7409]">
                              {foundApplicant.graduationStatus}
                            </strong>
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                        <div>
                          <div className="text-xs text-stone-500">Nama Lengkap Santri</div>
                          <div className="font-bold text-stone-900">{foundApplicant.fullName}</div>
                        </div>
                        <div>
                          <div className="text-xs text-stone-500">Jenjang & Kategori</div>
                          <div className="font-semibold text-stone-800">
                            {foundApplicant.level} ({foundApplicant.gender})
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-stone-500">NIK / NISN</div>
                          <div className="font-mono-tabular text-stone-800">
                            {foundApplicant.nik} / {foundApplicant.nisn}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-stone-500">Nama Orang Tua / Wali</div>
                          <div className="font-medium text-stone-800">
                            {foundApplicant.parentName}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-stone-500">Nomor Rekening BSI-VA</div>
                          <div className="font-mono-tabular font-bold text-[#0B4F32]">
                            {foundApplicant.bsiVaNumber || '900120270001'}
                          </div>
                        </div>
                        <div>
                          <div className="text-xs text-stone-500">Nilai Ujian Seleksi</div>
                          <div className="font-mono-tabular font-bold text-[#0B4F32]">
                            {foundApplicant.examScore !== undefined
                              ? `${foundApplicant.examScore} / 100`
                              : 'Belum Ujian'}
                          </div>
                        </div>
                      </div>

                      {/* Quick Download Official Documents Bar */}
                      <div className="pt-3 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0B4F32]">
                          Unduh Dokumen Resmi Pendaftaran & Kelulusan:
                        </span>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => downloadCompleteDossierPdf(foundApplicant, config)}
                            className="px-3 py-1.5 rounded-lg bg-[#06301E] hover:bg-[#0B4F32] text-[#E5C158] text-xs font-bold flex items-center gap-1.5 cursor-pointer border border-[#C59B27]"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                            <span>PDF Formulir Lengkap</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadRegistrationFormJpeg(foundApplicant, config)}
                            className="px-3 py-1.5 rounded-lg bg-[#0B4F32] hover:bg-[#083b25] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <ImageIcon className="w-3.5 h-3.5 text-[#E5C158]" />
                            <span>JPEG Formulir Resmi</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadEntranceTestCardJpeg(foundApplicant, config)}
                            className="px-3 py-1.5 rounded-lg bg-[#0B4F32] hover:bg-[#083b25] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <ImageIcon className="w-3.5 h-3.5 text-[#E5C158]" />
                            <span>JPEG Kartu Tes Masuk</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadGraduationLetterPdf(foundApplicant, config)}
                            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                            <span>PDF Surat Kelulusan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadAgreementStatementPdf(foundApplicant, config)}
                            className="px-3 py-1.5 rounded-lg bg-[#C59B27] hover:bg-[#b0891e] text-[#06301E] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                            <span>PDF Pernyataan Belajar</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* TAHAP 3: UPLOAD ADM. PSB 300 CARD INSIDE CEK STATUS PSB */}
                    <div
                      className={`p-4 sm:p-5 rounded-xl border-2 transition-all space-y-3 ${
                        hasTransferProofInCek
                          ? 'bg-emerald-50/75 border-emerald-400'
                          : 'bg-[#FDF8E7] border-[#C59B27]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0B4F32] text-[#E5C158] text-xs font-extrabold">
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>3. Upload adm. PSB 300</span>
                            </span>
                            <span className="text-xs font-extrabold text-[#0B4F32]">
                              Rekening BSI {PONDOK_ADM_BSI_NUMBER} a.n. {PONDOK_ADM_BSI_HOLDER} (Rp
                              300.000)
                            </span>
                          </div>

                          {!hasTransferProofInCek ? (
                            <p className="text-xs text-stone-700 leading-relaxed">
                              Anda belum mengunggah bukti transfer biaya administrasi PSB sebesar{' '}
                              <strong>Rp 300.000</strong>. Silakan unggah bukti transfer melalui
                              tombol <strong>adm. PSB 300</strong> atau <strong>Kamera</strong> di
                              samping untuk menyelesaikan tahap{' '}
                              <strong>3. Upload adm. PSB 300</strong> dan otomatis mendapatkan{' '}
                              <strong>Nomor Urut Tes / Ujian Masuk</strong>.
                            </p>
                          ) : (
                            <div className="text-xs text-stone-800 space-y-1">
                              <div className="font-bold text-[#0B4F32] flex flex-wrap items-center gap-2">
                                <span>
                                  ✓ Bukti Transfer Rp 300.000 Telah Diunggah (
                                  {transferDocInCek?.fileName || 'Bukti_Transfer_BSI_300rb.jpg'})
                                </span>
                                {transferViewUrl && (
                                  <a
                                    href={transferViewUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-blue-700 underline font-extrabold"
                                  >
                                    <span>Lihat Bukti Transfer</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                <span>
                                  Nomor Urut Tes / Ujian Masuk:{' '}
                                  <strong className="font-mono-tabular text-[#0B4F32] bg-white px-2 py-0.5 rounded border border-emerald-300">
                                    {foundApplicant.examQueueNumber || 'TES-2027-001'}
                                  </strong>
                                </span>
                                <span>·</span>
                                <span
                                  className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                                    isAdmVerifiedByAdmin
                                      ? 'bg-emerald-700 text-white'
                                      : 'bg-amber-100 text-amber-900 border border-amber-300'
                                  }`}
                                >
                                  {isAdmVerifiedByAdmin
                                    ? '✓ Terverifikasi Admin (Tahap 4. Ujian Aktif)'
                                    : 'Menunggu Verifikasi Admin Panitia'}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {canPublicInput ? (
                            <>
                              <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-[#0B4F32] hover:bg-[#083b25] text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-md transition-all">
                                {uploadingDocType === 'bukti_transfer_adm' ? (
                                  <Loader2 className="w-4 h-4 animate-spin text-[#E5C158]" />
                                ) : (
                                  <Upload className="w-4 h-4 text-[#E5C158]" />
                                )}
                                <span>
                                  {hasTransferProofInCek ? 'Ganti adm. PSB 300' : 'adm. PSB 300'}
                                </span>
                                <input
                                  type="file"
                                  accept=".jpg,.jpeg,.png,.pdf"
                                  className="hidden"
                                  onChange={(e) => {
                                    handleFileChange(
                                      'bukti_transfer_adm',
                                      'Bukti Transfer Adm. PSB Rp 300.000 (BSI 7177124359)',
                                      e.target.files
                                    );
                                    e.target.value = '';
                                  }}
                                />
                              </label>

                              <button
                                type="button"
                                onClick={() =>
                                  setStudioModalState({
                                    isOpen: true,
                                    docType: 'bukti_transfer_adm',
                                    docLabel:
                                      'Bukti Transfer Adm. PSB Rp 300.000 (BSI 7177124359)',
                                    mode: 'camera',
                                    initialFile: null
                                  })
                                }
                                className="px-3 py-2.5 rounded-xl bg-white border border-[#0B4F32] text-[#0B4F32] hover:bg-emerald-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                              >
                                <Camera className="w-4 h-4" />
                                <span>Kamera</span>
                              </button>
                            </>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-stone-200 text-stone-700 text-xs font-bold">
                              <Lock className="w-3.5 h-3.5" />
                              <span>
                                {effectiveScheduleState?.phase === 'upcoming'
                                  ? `Dibuka ${effectiveScheduleState.openDateFormattedWita} (Admin Only)`
                                  : 'Pendaftaran Berakhir (Admin Only)'}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* JADWAL WAWANCARA & RINCIAN NILAI SELEKSI 4-KOMPONEN */}
                    {(foundApplicant.interview?.room || foundApplicant.examScores) && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {foundApplicant.interview?.room && (
                          <div className="p-4 rounded-xl bg-white border border-stone-200 space-y-2">
                            <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-2">
                              <span className="text-xs font-extrabold text-[#0B4F32] flex items-center gap-1.5">
                                <Calendar className="w-4 h-4 text-[#C59B27]" />
                                Jadwal &amp; Ruang Wawancara
                              </span>
                              <span
                                className={`text-[10px] font-extrabold px-2 py-0.5 rounded border ${
                                  foundApplicant.interview.attended
                                    ? 'bg-emerald-50 text-[#0B4F32] border-emerald-300'
                                    : 'bg-amber-50 text-amber-800 border-amber-300'
                                }`}
                              >
                                {foundApplicant.interview.attended ? '✓ Sudah Hadir' : 'Terjadwal'}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              <div>
                                <div className="text-[10px] text-stone-500">Ruang Ujian</div>
                                <div className="font-bold text-stone-900">
                                  {foundApplicant.interview.room}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] text-stone-500">Sesi / Jam</div>
                                <div className="font-semibold text-stone-800">
                                  {foundApplicant.interview.sessionTime || '-'}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] text-stone-500">Tanggal</div>
                                <div className="font-semibold text-stone-800">
                                  {foundApplicant.interview.interviewDate || '27 Maret 2027'}
                                </div>
                              </div>
                              <div>
                                <div className="text-[10px] text-stone-500">Penguji</div>
                                <div className="font-semibold text-stone-800">
                                  {foundApplicant.interview.examinerName || 'Tim Penguji PSB'}
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        {foundApplicant.examScores && (
                          <div className="p-4 rounded-xl bg-white border border-stone-200 space-y-2">
                            <div className="flex items-center justify-between gap-2 border-b border-stone-100 pb-2">
                              <span className="text-xs font-extrabold text-[#0B4F32] flex items-center gap-1.5">
                                <Award className="w-4 h-4 text-[#C59B27]" />
                                Rincian Penilaian 4 Aspek Seleksi
                              </span>
                              <span className="text-xs font-extrabold font-mono-tabular text-[#0B4F32]">
                                Akhir: {foundApplicant.examScores.finalScore} / 100
                              </span>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                              <div className="p-2 rounded-lg bg-stone-50 border border-stone-200">
                                <div className="text-[10px] text-stone-500">Al-Qur&apos;an (35%)</div>
                                <div className="font-extrabold font-mono-tabular text-[#0B4F32]">
                                  {foundApplicant.examScores.quran}
                                </div>
                              </div>
                              <div className="p-2 rounded-lg bg-stone-50 border border-stone-200">
                                <div className="text-[10px] text-stone-500">Akademik (25%)</div>
                                <div className="font-extrabold font-mono-tabular text-[#0B4F32]">
                                  {foundApplicant.examScores.academic}
                                </div>
                              </div>
                              <div className="p-2 rounded-lg bg-stone-50 border border-stone-200">
                                <div className="text-[10px] text-stone-500">Santri (25%)</div>
                                <div className="font-extrabold font-mono-tabular text-[#0B4F32]">
                                  {foundApplicant.examScores.studentInterview}
                                </div>
                              </div>
                              <div className="p-2 rounded-lg bg-stone-50 border border-stone-200">
                                <div className="text-[10px] text-stone-500">Wali (15%)</div>
                                <div className="font-extrabold font-mono-tabular text-[#0B4F32]">
                                  {foundApplicant.examScores.parentInterview}
                                </div>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* DAFTAR ULANG, CICILAN PELUNASAN & UKURAN SERAGAM (UNTUK SANTRI LULUS SELEKSI) */}
                    {foundApplicant.graduationStatus === 'Lulus Seleksi' && (() => {
                      const totalFee =
                        foundApplicant.reRegistration?.totalFee ||
                        computeDefaultTotalFee(foundApplicant.level);
                      const verifiedPaid = foundApplicant.reRegistration?.paidAmount || 0;
                      const remainingFee = Math.max(0, totalFee - verifiedPaid);
                      const reRegStatus = foundApplicant.reRegistration?.status || 'Belum Bayar';
                      return (
                        <form
                          onSubmit={handleSubmitReRegistration}
                          className="p-4 sm:p-5 rounded-xl bg-white border-2 border-[#0B4F32]/70 space-y-4 shadow-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 pb-3">
                            <div className="flex items-center gap-2">
                              <div className="w-8 h-8 rounded-lg bg-[#0B4F32] text-[#E5C158] flex items-center justify-center">
                                <Shirt className="w-4 h-4" />
                              </div>
                              <div>
                                <h4 className="text-sm font-extrabold text-[#0B4F32]">
                                  Konfirmasi Daftar Ulang, Cicilan &amp; Ukuran Seragam
                                </h4>
                                <p className="text-[11px] text-stone-500">
                                  Selamat ananda dinyatakan Lulus Seleksi. Lengkapi konfirmasi pelunasan biaya &amp; ukuran seragam.
                                </p>
                              </div>
                            </div>
                            <span
                              className={`text-xs font-extrabold px-2.5 py-1 rounded border ${
                                reRegStatus === 'Lunas'
                                  ? 'bg-emerald-50 text-[#0B4F32] border-emerald-300'
                                  : reRegStatus === 'Cicilan'
                                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                                  : 'bg-stone-100 text-stone-700 border-stone-300'
                              }`}
                            >
                              Status: {reRegStatus}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                            <div className="p-3 rounded-lg bg-[#F6F5F0] border border-stone-200">
                              <div className="text-[10px] text-stone-500">Total Biaya Daftar Ulang ({foundApplicant.level})</div>
                              <div className="text-base font-extrabold font-mono-tabular text-[#0B4F32]">
                                Rp {totalFee.toLocaleString('id-ID')}
                              </div>
                            </div>
                            <div className="p-3 rounded-lg bg-[#F6F5F0] border border-stone-200">
                              <div className="text-[10px] text-stone-500">Tercatat Dibayar</div>
                              <div className="text-base font-extrabold font-mono-tabular text-emerald-700">
                                Rp {verifiedPaid.toLocaleString('id-ID')}
                              </div>
                            </div>
                            <div className="p-3 rounded-lg bg-[#F6F5F0] border border-stone-200">
                              <div className="text-[10px] text-stone-500">Sisa Pelunasan</div>
                              <div className="text-base font-extrabold font-mono-tabular text-[#9A7409]">
                                Rp {remainingFee.toLocaleString('id-ID')}
                              </div>
                            </div>
                          </div>

                          {foundApplicant.reRegistration?.asramaRoom && (
                            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-[#0B4F32]">
                              Penempatan Kamar Asrama: {foundApplicant.reRegistration.asramaRoom}
                              {foundApplicant.reRegistration.verifiedByBendahara
                                ? ' · ✓ Terverifikasi Bendahara'
                                : ' · Menunggu Verifikasi Bendahara'}
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div>
                              <label className="block font-bold text-stone-700 mb-1">
                                Nominal Transfer Daftar Ulang (Rp)
                              </label>
                              <input
                                type="number"
                                min={0}
                                step={50000}
                                value={reRegPaidAmount}
                                onChange={(e) => setReRegPaidAmount(e.target.value)}
                                placeholder="Contoh: 4500000 atau 9000000"
                                className="w-full px-3 py-2 rounded-lg border border-stone-300 font-mono-tabular focus:outline-none focus:border-[#0B4F32]"
                              />
                            </div>
                            <div>
                              <label className="block font-bold text-stone-700 mb-1">
                                Upload Bukti Transfer Daftar Ulang (BSI-VA {foundApplicant.bsiVaNumber || ''})
                              </label>
                              <div className="flex items-center gap-2">
                                <label className="cursor-pointer px-3 py-2 rounded-lg bg-[#0B4F32] hover:bg-[#083b25] text-white font-bold inline-flex items-center gap-1.5">
                                  {uploadingDocType === 'rereg_proof' ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Upload className="w-3.5 h-3.5 text-[#E5C158]" />
                                  )}
                                  <span>{reRegProofUrl ? 'Ganti Bukti' : 'Pilih Bukti Transfer'}</span>
                                  <input
                                    type="file"
                                    accept=".jpg,.jpeg,.png,.pdf"
                                    className="hidden"
                                    onChange={(e) => {
                                      void handleReRegistrationProofUpload(e.target.files);
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                                {reRegProofUrl && (
                                  <a
                                    href={reRegProofUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-blue-700 underline font-semibold inline-flex items-center gap-1"
                                  >
                                    Lihat Bukti <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                            <div>
                              <label className="block text-[11px] font-bold text-stone-600 mb-1">
                                Seragam Harian
                              </label>
                              <select
                                value={reRegUniformSizes.seragamHarian || ''}
                                onChange={(e) =>
                                  setReRegUniformSizes((prev) => ({
                                    ...prev,
                                    seragamHarian: e.target.value
                                  }))
                                }
                                className="w-full px-2.5 py-2 rounded-lg border border-stone-300 bg-white"
                              >
                                <option value="">Pilih Ukuran</option>
                                {['S', 'M', 'L', 'XL', 'XXL'].map((sz) => (
                                  <option key={sz} value={sz}>{sz}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-stone-600 mb-1">
                                Seragam Olahraga
                              </label>
                              <select
                                value={reRegUniformSizes.olahraga || ''}
                                onChange={(e) =>
                                  setReRegUniformSizes((prev) => ({
                                    ...prev,
                                    olahraga: e.target.value
                                  }))
                                }
                                className="w-full px-2.5 py-2 rounded-lg border border-stone-300 bg-white"
                              >
                                <option value="">Pilih Ukuran</option>
                                {['S', 'M', 'L', 'XL', 'XXL'].map((sz) => (
                                  <option key={sz} value={sz}>{sz}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-stone-600 mb-1">
                                Rompi Sholat
                              </label>
                              <select
                                value={reRegUniformSizes.rompiSholat || ''}
                                onChange={(e) =>
                                  setReRegUniformSizes((prev) => ({
                                    ...prev,
                                    rompiSholat: e.target.value
                                  }))
                                }
                                className="w-full px-2.5 py-2 rounded-lg border border-stone-300 bg-white"
                              >
                                <option value="">Pilih Ukuran</option>
                                {['S', 'M', 'L', 'XL', 'XXL'].map((sz) => (
                                  <option key={sz} value={sz}>{sz}</option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-stone-600 mb-1">
                                Peci / Kerudung
                              </label>
                              <select
                                value={reRegUniformSizes.peciOrKerudung || ''}
                                onChange={(e) =>
                                  setReRegUniformSizes((prev) => ({
                                    ...prev,
                                    peciOrKerudung: e.target.value
                                  }))
                                }
                                className="w-full px-2.5 py-2 rounded-lg border border-stone-300 bg-white"
                              >
                                <option value="">Pilih Ukuran</option>
                                {['No. 4 / S', 'No. 5 / M', 'No. 6 / M', 'No. 7 / L', 'No. 8 / XL'].map((sz) => (
                                  <option key={sz} value={sz}>{sz}</option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <input
                              type="text"
                              value={reRegNotes}
                              onChange={(e) => setReRegNotes(e.target.value)}
                              placeholder="Catatan wali santri (opsional, mis. cicilan ke-1 atau ukuran khusus)"
                              className="flex-1 px-3 py-2 text-xs rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                            />
                            <button
                              type="submit"
                              disabled={reRegSaving}
                              className="px-4 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083b25] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
                            >
                              {reRegSaving ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#E5C158]" />
                              )}
                              <span>Simpan Daftar Ulang &amp; Seragam</span>
                            </button>
                          </div>

                          {reRegMessage && (
                            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-[#0B4F32] font-semibold">
                              {reRegMessage}
                            </div>
                          )}
                          {reRegError && (
                            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
                              {reRegError}
                            </div>
                          )}
                        </form>
                      );
                    })()}

                    {/* 6-Stage Progress Tracker synced with database */}
                    <div className="space-y-3">
                      <h4 className="text-sm font-bold text-[#0B4F32]">
                        Posisi Tahapan Seleksi Santri (6 Tahap Tersinkronisasi Real-Time)
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2.5">
                        {synchronizedStages.map((st) => {
                          const isStage3Adm = st.id === 3;
                          const isStage4Ujian = st.id === 4;
                          const isStage5Penilaian = st.id === 5;
                          const isStage6Pengumuman = st.id === 6;

                          const isPassed =
                            (isStage3Adm && (hasTransferProofInCek || foundApplicant.currentStage >= 3)) ||
                            (isStage4Ujian && (isAdmVerifiedByAdmin || foundApplicant.currentStage >= 4)) ||
                            (isStage5Penilaian &&
                              (foundApplicant.currentStage >= 5 ||
                                foundApplicant.examScore !== undefined)) ||
                            (isStage6Pengumuman &&
                              (foundApplicant.currentStage >= 6 ||
                                foundApplicant.graduationStatus !== 'Belum Ditentukan')) ||
                            foundApplicant.currentStage >= st.id;

                          const isCurrent =
                            foundApplicant.currentStage === st.id ||
                            (isStage3Adm && !hasTransferProofInCek && foundApplicant.currentStage === 2);

                          return (
                            <div
                              key={st.id}
                              className={`p-3.5 rounded-xl border transition-all flex flex-col justify-between ${
                                isCurrent
                                  ? 'bg-[#0B4F32] text-white border-[#C59B27] shadow-md'
                                  : isPassed
                                  ? 'bg-emerald-50/70 border-emerald-300 text-[#0B4F32]'
                                  : 'bg-stone-50 border-stone-200 text-stone-400'
                              }`}
                            >
                              <div>
                                <div className="flex items-center justify-between mb-1 gap-1">
                                  <span className="text-xs font-extrabold">{st.title}</span>
                                  {isPassed && (
                                    <CheckCircle2
                                      className={`w-4 h-4 shrink-0 ${
                                        isCurrent ? 'text-[#E5C158]' : 'text-[#0B4F32]'
                                      }`}
                                    />
                                  )}
                                </div>
                                <p
                                  className={`text-[11px] leading-snug ${
                                    isCurrent ? 'text-emerald-100' : 'text-stone-500'
                                  }`}
                                >
                                  {st.desc}
                                </p>
                              </div>

                              {/* Synchronized Stage 3 Badge / Inline Upload Trigger */}
                              {isStage3Adm && (
                                <div className="mt-2.5 pt-2 border-t border-current/15">
                                  {hasTransferProofInCek ? (
                                    <div
                                      className={`text-[10px] font-extrabold font-mono-tabular px-2 py-0.5 rounded inline-block ${
                                        isCurrent
                                          ? 'bg-[#E5C158] text-[#06301E]'
                                          : 'bg-[#0B4F32] text-[#E5C158]'
                                      }`}
                                    >
                                      ✓ No. Tes: {foundApplicant.examQueueNumber || 'TES-2027-001'}
                                    </div>
                                  ) : canPublicInput ? (
                                    <label className="cursor-pointer inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E5C158] hover:bg-[#d4ae3f] text-[#06301E] text-[10px] font-extrabold shadow-2xs">
                                      <Upload className="w-3 h-3" />
                                      <span>Upload adm. PSB 300</span>
                                      <input
                                        type="file"
                                        accept=".jpg,.jpeg,.png,.pdf"
                                        className="hidden"
                                        onChange={(e) => {
                                          handleFileChange(
                                            'bukti_transfer_adm',
                                            'Bukti Transfer Adm. PSB Rp 300.000 (BSI 7177124359)',
                                            e.target.files
                                          );
                                          e.target.value = '';
                                        }}
                                      />
                                    </label>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-stone-500">
                                      <Lock className="w-3 h-3" />
                                      <span>
                                        {effectiveScheduleState?.phase === 'upcoming'
                                          ? 'Belum Dibuka'
                                          : 'Berakhir'}
                                      </span>
                                    </span>
                                  )}
                                </div>
                              )}

                              {/* Synchronized Stage 4 (Ujian) Admin Payment Verification Checkmark Badge */}
                              {isStage4Ujian && (
                                <div className="mt-2.5 pt-2 border-t border-current/15">
                                  {isAdmVerifiedByAdmin ? (
                                    <span
                                      className={`inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded ${
                                        isCurrent
                                          ? 'bg-[#E5C158] text-[#06301E]'
                                          : 'bg-emerald-700 text-white'
                                      }`}
                                    >
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>Bukti Transfer Terverifikasi</span>
                                    </span>
                                  ) : hasTransferProofInCek ? (
                                    <span className="text-[10px] font-semibold text-amber-700">
                                      Menunggu Ceklis Verifikasi Admin
                                    </span>
                                  ) : (
                                    <span className="text-[10px] text-stone-400">
                                      Upload adm. PSB 300 terlebih dahulu
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Uploaded Documents list */}
                    <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-bold text-[#0B4F32]">
                          Berkas Persyaratan & Bukti Transfer Terunggah (
                          {foundApplicant.documents.length} Berkas)
                        </h4>
                        {foundApplicant.driveDossierLink && (
                          <a
                            href={foundApplicant.driveDossierLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-semibold text-[#0B4F32] hover:underline flex items-center gap-1"
                          >
                            <span>Buka Arsip Supabase</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                      {foundApplicant.documents.length === 0 ? (
                        <p className="text-xs text-stone-500">Belum ada berkas yang diunggah.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {foundApplicant.documents.map((doc, idx) => {
                            const docUrl = doc.driveWebViewLink || doc.localDataUrl;
                            return (
                              <div
                                key={idx}
                                className="p-2.5 rounded-lg bg-white border border-stone-200 flex items-center justify-between text-xs"
                              >
                                <div className="flex items-center gap-2 truncate">
                                  <FileText className="w-4 h-4 text-[#0B4F32] shrink-0" />
                                  <div className="truncate">
                                    <div className="font-semibold text-stone-800 truncate">
                                      {doc.label}
                                    </div>
                                    <div className="text-stone-500 truncate">{doc.fileName}</div>
                                  </div>
                                </div>
                                {docUrl && (
                                  <a
                                    href={docUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[#0B4F32] font-semibold hover:underline flex items-center gap-1 shrink-0 ml-2"
                                  >
                                    <span>Buka Berkas</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                );
              })()}
            </div>
          )}

          {/* REGISTRATION SUCCESS SCREEN WITH AUTOMATIC JPEG DOWNLOADS & INTERACTIVE CLICKABLE DOCUMENT LINKS */}
          {registeredResult && (
            <div className="p-6 rounded-xl bg-emerald-50/70 border border-emerald-300 space-y-5">
              <div className="text-center space-y-3">
                <div className="w-12 h-12 rounded-full bg-[#0B4F32] text-[#E5C158] flex items-center justify-center mx-auto">
                  <UserCheck className="w-6 h-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-xl font-bold text-[#0B4F32]">
                    Alhamdulillah, Data Pendaftaran Tersimpan &amp; Dokumen Resmi Otomatis Diunduh!
                  </h3>
                  <p className="text-xs sm:text-sm text-stone-600">
                    Sistem secara otomatis telah mengunduh <strong>PDF Formulir Pendaftaran Lengkap &amp; Lampiran</strong>,{' '}
                    <strong>File JPEG Formulir Resmi</strong>, dan{' '}
                    <strong>File JPEG Kartu Tes Masuk PSB</strong>
                    {registeredResult.agreementAccepted && (
                      <>
                        , serta{' '}
                        <strong>
                          File PDF Surat Pernyataan Resmi Kesediaan Menyerahkan Pendidikan Santri
                        </strong>
                      </>
                    )}
                    .
                  </p>
                </div>

                <div className="inline-flex flex-wrap items-center justify-center gap-4 px-6 py-3 rounded-xl bg-white border-2 border-[#C59B27] shadow-xs">
                  <div>
                    <div className="text-xs text-stone-500">Nomor Pendaftaran Santri</div>
                    <div className="text-xl sm:text-2xl font-extrabold font-mono-tabular text-[#0B4F32]">
                      {registeredResult.registrationNumber}
                    </div>
                  </div>
                  <div className="h-8 w-px bg-stone-200 hidden sm:block" />
                  <div>
                    <div className="text-xs text-stone-500">Nomor Urut Tes / Ujian Masuk</div>
                    <div className="text-lg sm:text-xl font-extrabold font-mono-tabular text-[#06301E]">
                      {registeredResult.examQueueNumber || 'Belum Upload adm. PSB 300'}
                    </div>
                  </div>
                  <div className="h-8 w-px bg-stone-200 hidden sm:block" />
                  <div>
                    <div className="text-xs text-stone-500">Nomor Rekening BSI-VA</div>
                    <div className="text-lg sm:text-xl font-extrabold font-mono-tabular text-[#9A7409]">
                      {registeredResult.bsiVaNumber || '900120270001'}
                    </div>
                  </div>
                </div>
              </div>

              {/* If applicant hasn't uploaded adm. PSB 300 yet, allow uploading right now OR jumping to Cek Status PSB */}
              {!registeredResult.examQueueNumber && (
                <div className="p-4 rounded-xl bg-[#FDF8E7] border-2 border-[#C59B27] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="text-xs text-stone-800 space-y-1">
                    <div className="font-extrabold text-[#0B4F32]">
                      Tahap 3. Upload adm. PSB 300 (Rp 300.000 ke BSI {PONDOK_ADM_BSI_NUMBER} a.n.{' '}
                      {PONDOK_ADM_BSI_HOLDER})
                    </div>
                    <p>
                      Anda belum mengunggah bukti transfer Rp 300.000. Anda dapat mengunggahnya
                      sekarang atau kapan saja melalui menu{' '}
                      <strong>Cek Status Pendaftaran & Kelulusan PSB</strong> untuk mendapatkan
                      Nomor Urut Tes / Ujian Masuk.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <label className="cursor-pointer px-3.5 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083b25] text-white text-xs font-extrabold flex items-center gap-1.5 shadow-sm">
                      {uploadingDocType === 'bukti_transfer_adm' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5C158]" />
                      ) : (
                        <Upload className="w-3.5 h-3.5 text-[#E5C158]" />
                      )}
                      <span>adm. PSB 300</span>
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.pdf"
                        className="hidden"
                        onChange={(e) => {
                          handleFileChange(
                            'bukti_transfer_adm',
                            'Bukti Transfer Adm. PSB Rp 300.000 (BSI 7177124359)',
                            e.target.files
                          );
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {onSwitchMode && (
                      <button
                        type="button"
                        onClick={() => {
                          const regNum = registeredResult.registrationNumber;
                          setFoundApplicant(registeredResult);
                          setSearchQuery(regNum);
                          setRegisteredResult(null);
                          onSwitchMode('cek');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-white border border-[#0B4F32] text-[#0B4F32] hover:bg-emerald-50 text-xs font-bold cursor-pointer"
                      >
                        Buka di Cek Status PSB →
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Action Buttons to Re-Download Complete PDF, File 1 JPEG, File 2 JPEG & PDF Surat Pernyataan */}
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => downloadCompleteDossierPdf(registeredResult, config)}
                  className="px-4 py-2.5 rounded-xl bg-[#06301E] hover:bg-[#0B4F32] text-[#E5C158] text-xs font-extrabold flex items-center gap-2 shadow-sm border border-[#C59B27] cursor-pointer"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Unduh PDF Formulir Lengkap + Lampiran Berkas</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadRegistrationFormJpeg(registeredResult, config)}
                  className="px-4 py-2.5 rounded-xl bg-[#0B4F32] hover:bg-[#083b25] text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4 text-[#E5C158]" />
                  <span>Unduh JPEG 1: Formulir Resmi Pendaftaran (+ Foto & Link Berkas)</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadEntranceTestCardJpeg(registeredResult, config)}
                  className="px-4 py-2.5 rounded-xl bg-[#C59B27] hover:bg-[#b0891e] text-[#06301E] text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <ImageIcon className="w-4 h-4" />
                  <span>Unduh JPEG 2: Kartu Tes Masuk PSB (+ Foto Santri)</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadAgreementStatementPdf(registeredResult, config)}
                  className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer"
                >
                  <FileDown className="w-4 h-4" />
                  <span>Unduh PDF 3: Surat Pernyataan Resmi Kesediaan Belajar</span>
                </button>
              </div>

              {/* Interactive Preview of Both Downloaded JPEGs with Clickable Document Links */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                {/* Preview 1: Formulir Resmi Pendaftaran + Clickable Links Overlay */}
                <div className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[#0B4F32]">
                      1. Preview JPEG Formulir Resmi Pendaftaran
                    </span>
                    <button
                      type="button"
                      onClick={() => downloadRegistrationFormJpeg(registeredResult, config)}
                      className="text-[11px] font-bold text-[#0B4F32] underline cursor-pointer"
                    >
                      Unduh JPEG
                    </button>
                  </div>
                  {generatedJpegs?.formJpegUrl && (
                    <img
                      src={generatedJpegs.formJpegUrl}
                      alt="Formulir Resmi Pendaftaran PSB"
                      className="w-full rounded-lg border border-stone-200 shadow-2xs"
                    />
                  )}
                  {/* Direct Clickable Document Links from the Form JPEG */}
                  <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200 space-y-1.5 text-left">
                    <div className="text-[11px] font-bold text-[#0B4F32]">
                      Tautan Berkas Persyaratan pada Formulir (Klik untuk Membuka Berkas):
                    </div>
                    {registeredResult.documents && registeredResult.documents.length > 0 ? (
                      <ul className="space-y-1">
                        {registeredResult.documents.map((doc, idx) => {
                          const href = doc.driveWebViewLink || doc.localDataUrl || '#';
                          return (
                            <li key={idx} className="text-xs flex items-center justify-between gap-2">
                              <span className="font-semibold text-stone-700 truncate">
                                {idx + 1}. {doc.label}
                              </span>
                              <a
                                href={href}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-700 font-bold underline hover:text-blue-900 flex items-center gap-1 shrink-0"
                              >
                                <span>Buka Tautan Berkas</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="text-[11px] text-stone-500">
                        Tautan arsip formulir telah tercatat pada sistem Supabase.
                      </p>
                    )}
                    {registeredResult.driveDossierLink && (
                      <div className="pt-1 border-t border-emerald-200/80">
                        <a
                          href={registeredResult.driveDossierLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#0B4F32] underline"
                        >
                          <CloudUpload className="w-3.5 h-3.5" />
                          <span>Buka Arsip Dossier Formulir di Supabase</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}
                  </div>
                </div>

                {/* Preview 2: Kartu Tes Masuk PSB */}
                <div className="bg-white p-3.5 rounded-xl border border-stone-200 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[#0B4F32]">
                      2. Preview JPEG Kartu Tes Masuk PSB
                    </span>
                    <button
                      type="button"
                      onClick={() => downloadEntranceTestCardJpeg(registeredResult, config)}
                      className="text-[11px] font-bold text-[#0B4F32] underline cursor-pointer"
                    >
                      Unduh JPEG
                    </button>
                  </div>
                  {generatedJpegs?.testCardJpegUrl && (
                    <img
                      src={generatedJpegs.testCardJpegUrl}
                      alt="Kartu Tes Masuk PSB"
                      className="w-full rounded-lg border border-stone-200 shadow-2xs"
                    />
                  )}
                  <div className="p-3 rounded-lg bg-amber-50/70 border border-amber-200 text-left text-xs text-stone-700 space-y-1">
                    <div className="font-bold text-[#06301E]">
                      Petunjuk Pelaksanaan Tes Seleksi Masuk:
                    </div>
                    <p>
                      Harap mencetak atau menyimpan file JPEG <strong>Kartu Tes Masuk</strong> ini di
                      perangkat Anda untuk ditunjukkan kepada Panitia Ujian PSB Pondok Pesantren
                      Trubus Iman.
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 rounded-lg bg-[#0B4F32] text-white text-sm font-semibold hover:bg-[#083b25] transition-colors cursor-pointer"
                >
                  Selesai & Kembali ke Halaman Utama
                </button>
              </div>
            </div>
          )}

          {/* FORM FOR 'pendaftaran' OR ('edit' once applicant found) — ONLY WHEN PUBLIC INPUT IS OPEN */}
          {canPublicInput &&
            !registeredResult &&
            (mode === 'pendaftaran' || (mode === 'edit' && foundApplicant)) && (
              <form onSubmit={handleSubmitForm} className="space-y-6">
                {/* Read-only Encrypted Cloud Storage Notice */}
                <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-300 flex flex-wrap items-center justify-between gap-2 text-xs text-[#0B4F32]">
                  <div className="flex items-center gap-2 font-bold">
                    <CloudUpload className="w-4 h-4 text-[#0B4F32] shrink-0" />
                    <span>
                      Seluruh data input &amp; berkas pendaftaran calon santri baru tersimpan otomatis dan terenkripsi di sistem arsip pesantren.
                    </span>
                  </div>
                </div>

                {/* Biodata Santri */}
                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-[#0B4F32] border-b border-stone-200 pb-2">
                    A. Identitas Calon Santri - Santriwati
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Nama Lengkap Sesuai Akta *
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Masukkan nama lengkap santri"
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Nomor Induk Kependudukan (NIK) *
                      </label>
                      <input
                        type="text"
                        required
                        value={nik}
                        onChange={(e) => {
                          const val = e.target.value;
                          setNik(val);
                          if (val.replace(/\D/g, '').length >= 16) {
                            void handleNikCheck(val);
                          } else {
                            setNikDupInfo(null);
                          }
                        }}
                        onBlur={() => void handleNikCheck(nik)}
                        placeholder="16 digit NIK pada Kartu Keluarga"
                        className="w-full px-3.5 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                      {nikDupInfo?.exists && nikDupInfo.applicantSummary && (
                        <div className="mt-2 p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-[11px] text-amber-900 space-y-1.5">
                          <div className="font-extrabold flex items-center gap-1.5">
                            <ShieldAlert className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            <span>
                              NIK Sudah Terdaftar: {nikDupInfo.applicantSummary.fullNameMasked} (
                              {nikDupInfo.applicantSummary.registrationNumber})
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {onSwitchMode && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const regNum = nikDupInfo.applicantSummary!.registrationNumber;
                                    setSearchQuery(regNum);
                                    onSwitchMode('edit');
                                    void handleLookup(regNum);
                                  }}
                                  className="px-2.5 py-1 rounded bg-[#0B4F32] text-white font-bold cursor-pointer"
                                >
                                  Edit Formulir Ini
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const regNum = nikDupInfo.applicantSummary!.registrationNumber;
                                    setSearchQuery(regNum);
                                    onSwitchMode('cek');
                                    void handleLookup(regNum);
                                  }}
                                  className="px-2.5 py-1 rounded bg-white border border-amber-400 text-amber-900 font-bold cursor-pointer"
                                >
                                  Buka di Cek PSB
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        NISN
                      </label>
                      <input
                        type="text"
                        value={nisn}
                        onChange={(e) => setNisn(e.target.value)}
                        placeholder="10 digit NISN"
                        className="w-full px-3.5 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Kategori *
                        </label>
                        <select
                          value={gender}
                          onChange={(e) => setGender(e.target.value as 'Putra' | 'Putri')}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                        >
                          <option value="Putra">Santri Putra</option>
                          <option value="Putri">Santriwati Putri</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Jenjang *
                        </label>
                        <select
                          value={level}
                          onChange={(e) => setLevel(e.target.value)}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                        >
                          {activeLevels.map((lvl) => (
                            <option key={lvl} value={lvl}>
                              {lvl}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Kelas yang Dituju
                      </label>
                      <input
                        type="text"
                        value={targetClass}
                        onChange={(e) => setTargetClass(e.target.value)}
                        placeholder={`Contoh: KELAS 7 ${level}`}
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Tempat Lahir *
                      </label>
                      <input
                        type="text"
                        required
                        value={birthPlace}
                        onChange={(e) => setBirthPlace(e.target.value)}
                        placeholder="Kota/Kabupaten kelahiran"
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Tanggal Lahir *
                      </label>
                      <input
                        type="date"
                        required
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        NPSN Sekolah Asal
                      </label>
                      <input
                        type="text"
                        value={previousSchoolNpsn}
                        onChange={(e) => setPreviousSchoolNpsn(e.target.value)}
                        placeholder="8 digit NPSN sekolah asal"
                        className="w-full px-3.5 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Nama Sekolah Asal *
                      </label>
                      <input
                        type="text"
                        required
                        value={previousSchool}
                        onChange={(e) => setPreviousSchool(e.target.value)}
                        placeholder="Nama SD/MI atau SMP/MTs asal"
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Alamat Sekolah Asal
                      </label>
                      <input
                        type="text"
                        value={previousSchoolAddress}
                        onChange={(e) => setPreviousSchoolAddress(e.target.value)}
                        placeholder="Jalan, Kecamatan, Kabupaten/Kota sekolah asal"
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Kota / Kabupaten Domisili
                      </label>
                      <input
                        type="text"
                        value={city}
                        onChange={(e) => setCity(e.target.value)}
                        placeholder="Contoh: KABUPATEN PASER"
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Provinsi Domisili
                      </label>
                      <input
                        type="text"
                        value={province}
                        onChange={(e) => setProvince(e.target.value)}
                        placeholder="Contoh: KALIMANTAN TIMUR"
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Alamat Lengkap Domisili *
                      </label>
                      <textarea
                        rows={2}
                        required
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Jalan, RT/RW, Desa/Kelurahan, Kecamatan, Kabupaten/Kota, Provinsi"
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                    </div>
                  </div>
                </div>

                {/* Data Orang Tua / Wali */}
                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-[#0B4F32] border-b border-stone-200 pb-2">
                    B. Data Diri Orang Tua / Wali &amp; Kontak Notifikasi
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Nama Orang Tua / Wali Utama *
                      </label>
                      <input
                        type="text"
                        required
                        value={parentName}
                        onChange={(e) => setParentName(e.target.value)}
                        placeholder="Nama Ayah / Ibu / Wali penanggung jawab"
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Nomor WhatsApp Aktif *
                      </label>
                      <input
                        type="tel"
                        required
                        value={whatsapp}
                        onChange={(e) => setWhatsapp(e.target.value)}
                        placeholder="0812xxxxxxxx"
                        className="w-full px-3.5 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Alamat E-mail Aktif
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="wali@email.com"
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                    </div>
                  </div>

                  {/* Sub-kartu Data Ayah & Ibu (Baris 17-29 PDF) */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
                      <div className="text-xs font-extrabold text-[#0B4F32] border-b border-stone-200 pb-1.5">
                        Identitas Ayah Kandung
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-stone-700 mb-1">
                            Nama Lengkap Ayah
                          </label>
                          <input
                            type="text"
                            value={fatherName}
                            onChange={(e) => {
                              const val = e.target.value;
                              setFatherName(val);
                              if (!parentName.trim()) setParentName(val);
                            }}
                            placeholder="Nama lengkap sesuai KTP/KK"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-stone-700 mb-1">
                            Tempat Lahir Ayah
                          </label>
                          <input
                            type="text"
                            value={fatherBirthPlace}
                            onChange={(e) => setFatherBirthPlace(e.target.value)}
                            placeholder="Kota/Kabupaten"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-stone-700 mb-1">
                            Tanggal Lahir Ayah
                          </label>
                          <input
                            type="date"
                            value={fatherBirthDate}
                            onChange={(e) => setFatherBirthDate(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-stone-700 mb-1">
                            Profesi Ayah
                          </label>
                          <input
                            type="text"
                            value={fatherProfession}
                            onChange={(e) => setFatherProfession(e.target.value)}
                            placeholder="Contoh: GURU / WIRASWASTA"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-stone-700 mb-1">
                            Pendidikan Terakhir Ayah
                          </label>
                          <input
                            type="text"
                            value={fatherEducation}
                            onChange={(e) => setFatherEducation(e.target.value)}
                            placeholder="Contoh: SMA / S1/D4 / S2"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-stone-700 mb-1">
                            Penghasilan Ayah Per Bulan
                          </label>
                          <input
                            type="text"
                            value={fatherIncome}
                            onChange={(e) => setFatherIncome(e.target.value)}
                            placeholder="Contoh: 1.000.000 - 5.000.000"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
                      <div className="text-xs font-extrabold text-[#0B4F32] border-b border-stone-200 pb-1.5">
                        Identitas Ibu Kandung
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-stone-700 mb-1">
                            Nama Lengkap Ibu
                          </label>
                          <input
                            type="text"
                            value={motherName}
                            onChange={(e) => setMotherName(e.target.value)}
                            placeholder="Nama lengkap sesuai KTP/KK"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-stone-700 mb-1">
                            Tempat Lahir Ibu
                          </label>
                          <input
                            type="text"
                            value={motherBirthPlace}
                            onChange={(e) => setMotherBirthPlace(e.target.value)}
                            placeholder="Kota/Kabupaten"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-stone-700 mb-1">
                            Tanggal Lahir Ibu
                          </label>
                          <input
                            type="date"
                            value={motherBirthDate}
                            onChange={(e) => setMotherBirthDate(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-stone-700 mb-1">
                            Profesi Ibu
                          </label>
                          <input
                            type="text"
                            value={motherProfession}
                            onChange={(e) => setMotherProfession(e.target.value)}
                            placeholder="Contoh: GURU / IRT"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                          />
                        </div>
                        <div>
                          <label className="block font-semibold text-stone-700 mb-1">
                            Pendidikan Terakhir Ibu
                          </label>
                          <input
                            type="text"
                            value={motherEducation}
                            onChange={(e) => setMotherEducation(e.target.value)}
                            placeholder="Contoh: SMA / S1/D4 / S2"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block font-semibold text-stone-700 mb-1">
                            Penghasilan Ibu Per Bulan
                          </label>
                          <input
                            type="text"
                            value={motherIncome}
                            onChange={(e) => setMotherIncome(e.target.value)}
                            placeholder="Contoh: 1.000.000 - 5.000.000 atau -"
                            className="w-full px-3 py-1.5 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Organisasi Masyarakat yang Diikuti Orang Tua
                    </label>
                    <input
                      type="text"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="Contoh: Tidak Ada / NU / Muhammadiyah"
                      className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                    />
                  </div>
                </div>

                {/* Upload Berkas Persyaratan (Pilih File atau Kamera Perangkat + Ukuran Otomatis) */}
                <div className="space-y-4">
                  <div className="border-b border-stone-200 pb-2">
                    <h3 className="text-sm font-bold text-[#0B4F32]">
                      C. Unggah Berkas Persyaratan (File atau Kamera Perangkat)
                    </h3>
                    <p className="text-xs text-stone-500">
                      Unggah berkas melalui file perangkat atau ambil foto langsung via kamera (ukuran disesuaikan otomatis). Khusus Pas Foto, pilih warna background Merah atau Biru sebelum mengunggah.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {activeRequiredDocs.map((item) => {
                      const existingDoc = documents.find((d) => d.docType === item.docType);
                      const isUploading = uploadingDocType === item.docType;
                      const isPasFoto = Boolean(item.isPasFoto || item.docType === 'foto');
                      const isRaporDoc =
                        item.docType === 'rapor' || item.docType === 'rapor_sekolah';
                      const existingRapor2 = isRaporDoc
                        ? documents.find((d) => d.docType === 'rapor_2')
                        : undefined;
                      const isUploadingRapor2 = uploadingDocType === 'rapor_2';

                      return (
                        <div
                          key={item.docType}
                          className={`p-3.5 rounded-xl border transition-colors ${
                            isPasFoto ? 'sm:col-span-2' : ''
                          } ${
                            existingDoc
                              ? 'bg-emerald-50/40 border-emerald-300'
                              : 'bg-stone-50 border-stone-200'
                          }`}
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                              <div className="text-xs font-bold text-stone-800">{item.label}</div>
                              <div className="text-[11px] text-stone-500 mt-0.5">{item.hint}</div>
                            </div>

                            {/* Dual Upload Options: Pilih File & Kamera Perangkat */}
                            <div className="flex items-center gap-2 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  setStudioModalState({
                                    isOpen: true,
                                    docType: item.docType,
                                    docLabel: item.label,
                                    mode: 'camera',
                                    initialFile: null
                                  })
                                }
                                className="px-3 py-1.5 rounded-lg bg-[#0B4F32] hover:bg-[#083b25] text-white text-xs font-semibold flex items-center gap-1.5 shadow-2xs cursor-pointer"
                              >
                                <Camera className="w-3.5 h-3.5 text-[#E5C158]" />
                                <span>Kamera</span>
                              </button>

                              <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-white border border-stone-300 hover:border-[#0B4F32] text-xs font-semibold text-[#0B4F32] flex items-center gap-1.5 shadow-2xs">
                                {isUploading ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Upload className="w-3.5 h-3.5" />
                                )}
                                <span>{existingDoc ? 'Ganti File' : 'Pilih File'}</span>
                                <input
                                  type="file"
                                  accept={isPasFoto ? '.jpg,.jpeg,.png' : '.jpg,.jpeg,.png,.pdf'}
                                  className="hidden"
                                  onChange={(e) => {
                                    handleFileChange(item.docType, item.label, e.target.files);
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                            </div>
                          </div>

                          {/* Dedicated Background Color Selector (Merah & Biru) for Pas Foto Santri */}
                          {isPasFoto && (
                            <div className="mt-3 pt-3 border-t border-stone-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                              <span className="text-xs font-bold text-[#0B4F32]">
                                Pilih Warna Background Pas Foto Sebelum Upload:
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setPasFotoBgColor('merah')}
                                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                                    pasFotoBgColor === 'merah'
                                      ? 'bg-[#C8102E] text-white border-[#C8102E] shadow-2xs'
                                      : 'bg-white text-stone-700 border-stone-300 hover:border-[#C8102E]'
                                  }`}
                                >
                                  <span className="w-3 h-3 rounded-full bg-[#C8102E] border border-white" />
                                  <span>Background Merah (SD)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setPasFotoBgColor('biru')}
                                  className={`px-3 py-1.5 rounded-lg border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                                    pasFotoBgColor === 'biru'
                                      ? 'bg-[#0057B7] text-white border-[#0057B7] shadow-2xs'
                                      : 'bg-white text-stone-700 border-stone-300 hover:border-[#0057B7]'
                                  }`}
                                >
                                  <span className="w-3 h-3 rounded-full bg-[#0057B7] border border-white" />
                                  <span>Background Biru (MTs/MA)</span>
                                </button>
                              </div>
                            </div>
                          )}

                          {existingDoc && (
                            <div className="mt-2 pt-2 border-t border-emerald-200/70 flex items-center justify-between text-xs text-[#0B4F32]">
                              <span className="truncate font-medium">
                                ✓ {existingDoc.label} · {existingDoc.fileName} (
                                {Math.round(existingDoc.fileSize / 1024)} KB)
                              </span>
                              {existingDoc.driveWebViewLink && (
                                <a
                                  href={existingDoc.driveWebViewLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline font-semibold ml-2 shrink-0 flex items-center gap-0.5"
                                >
                                  <span>Lihat di Supabase</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          )}

                          {/* Optional 2nd Rapor/Tahfidz sheet slot matching Page 9 (2/2) of PDF */}
                          {isRaporDoc && (
                            <div className="mt-2.5 pt-2.5 border-t border-dashed border-stone-300 space-y-1.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] font-bold text-stone-700">
                                  Foto Rapor Lembar 2 (Opsional · Lampiran 2/2 PDF)
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setStudioModalState({
                                        isOpen: true,
                                        docType: 'rapor_2',
                                        docLabel: 'Rapor Sekolah Formal Terakhir (2/2)',
                                        mode: 'camera',
                                        initialFile: null
                                      })
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-[#0B4F32] text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                                  >
                                    <Camera className="w-3 h-3 text-[#E5C158]" />
                                    <span>Kamera (2/2)</span>
                                  </button>
                                  <label className="cursor-pointer px-2.5 py-1 rounded-lg bg-white border border-stone-300 hover:border-[#0B4F32] text-[11px] font-semibold text-[#0B4F32] flex items-center gap-1">
                                    {isUploadingRapor2 ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Upload className="w-3 h-3" />
                                    )}
                                    <span>{existingRapor2 ? 'Ganti (2/2)' : 'Pilih File (2/2)'}</span>
                                    <input
                                      type="file"
                                      accept=".jpg,.jpeg,.png,.pdf"
                                      className="hidden"
                                      onChange={(e) => {
                                        handleFileChange(
                                          'rapor_2',
                                          'Rapor Sekolah Formal Terakhir (2/2)',
                                          e.target.files
                                        );
                                        e.target.value = '';
                                      }}
                                    />
                                  </label>
                                </div>
                              </div>
                              {existingRapor2 && (
                                <div className="text-[11px] font-medium text-[#0B4F32] truncate">
                                  ✓ {existingRapor2.fileName} (
                                  {Math.round(existingRapor2.fileSize / 1024)} KB)
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Angket Data Tambahan (Baris 34-42 PDF) */}
                  <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
                    <h4 className="text-xs sm:text-sm font-extrabold text-[#0B4F32] border-b border-stone-200 pb-2">
                      D. Angket Data Tambahan Calon Santri (Pondok Pesantren Trubus Iman)
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-stone-700 mb-1">
                          34. Apa tujuan ananda belajar di Pondok Pesantren Trubus Iman?
                        </label>
                        <input
                          type="text"
                          value={angketTujuan}
                          onChange={(e) => setAngketTujuan(e.target.value)}
                          placeholder="Contoh: Memperdalam Al-Qur'an, ibadah, dan akhlak islami"
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          35. Atas kemauan siapa ananda berkeinginan belajar di pondok?
                        </label>
                        <input
                          type="text"
                          value={angketKemauan}
                          onChange={(e) => setAngketKemauan(e.target.value)}
                          placeholder="Contoh: Kemauan sendiri dan pengarahan orang tua"
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          36. Pernah belajar di pondok pesantren sebelumnya? (Jika pernah, sebutkan)
                        </label>
                        <input
                          type="text"
                          value={angketPernahPondok}
                          onChange={(e) => setAngketPernahPondok(e.target.value)}
                          placeholder="Contoh: Belum Pernah / Nama Pondok"
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          37. Pernah mengikuti ujian masuk Pondok Pesantren Trubus Iman sebelumnya?
                        </label>
                        <input
                          type="text"
                          value={angketPernahUjian}
                          onChange={(e) => setAngketPernahUjian(e.target.value)}
                          placeholder="Contoh: Belum Pernah / Tahun ..."
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          38. Saudara/i yang sedang/pernah menempuh pendidikan di Trubus Iman
                        </label>
                        <input
                          type="text"
                          value={angketSaudara}
                          onChange={(e) => setAngketSaudara(e.target.value)}
                          placeholder="Nama / Hubungan / Kelas atau Alumni tahun (atau Tidak Ada)"
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          39. Penanggung jawab biaya pendidikan ananda
                        </label>
                        <input
                          type="text"
                          value={angketPenanggungJawab}
                          onChange={(e) => setAngketPenanggungJawab(e.target.value)}
                          placeholder="Contoh: ORANG TUA KANDUNG"
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          40. Penyakit yang pernah diderita / dikeluhkan sekarang
                        </label>
                        <input
                          type="text"
                          value={angketPenyakitDahulu}
                          onChange={(e) => setAngketPenyakitDahulu(e.target.value)}
                          placeholder="Contoh: - / Tidak ada keluhan"
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          41. Riwayat penyakit menular yang pernah diderita
                        </label>
                        <input
                          type="text"
                          value={angketPenyakitMenular}
                          onChange={(e) => setAngketPenyakitMenular(e.target.value)}
                          placeholder="Contoh: Tidak Ada / Campak"
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-semibold text-stone-700 mb-1">
                          42. Rencana apabila belum diterima pada ujian masuk tahun ini
                        </label>
                        <input
                          type="text"
                          value={angketBelumDiterima}
                          onChange={(e) => setAngketBelumDiterima(e.target.value)}
                          placeholder="Contoh: Melanjutkan di lembaga pendidikan lain / mendaftar tahun depan"
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white focus:outline-none focus:border-[#0B4F32]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Formulir Kesehatan Calon Santri (Baris 43-65 PDF) */}
                  <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-3">
                    <h4 className="text-xs sm:text-sm font-extrabold text-[#0B4F32] border-b border-stone-200 pb-2">
                      E. Formulir Riwayat Kesehatan Calon Santri
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          43. Riwayat penyakit tertentu?
                        </label>
                        <select
                          value={healthPenyakitTertentu}
                          onChange={(e) => setHealthPenyakitTertentu(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white"
                        >
                          <option value="Tidak">Tidak</option>
                          <option value="Ya">Ya</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          47. Pernah menjalani rawat inap?
                        </label>
                        <select
                          value={healthRawatInap}
                          onChange={(e) => setHealthRawatInap(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white"
                        >
                          <option value="Tidak">Tidak</option>
                          <option value="Ya">Ya</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          48. Jika Ya, kapan dirawat inap?
                        </label>
                        <input
                          type="text"
                          disabled={healthRawatInap !== 'Ya'}
                          value={healthRawatInap === 'Ya' ? healthRawatInapKapan : '-'}
                          onChange={(e) => setHealthRawatInapKapan(e.target.value)}
                          placeholder="Contoh: TAHUN 2024"
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white disabled:bg-stone-100 disabled:text-stone-400"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          49. Apa diagnosa rawat inapnya?
                        </label>
                        <input
                          type="text"
                          disabled={healthRawatInap !== 'Ya'}
                          value={healthRawatInap === 'Ya' ? healthDiagnosa : '-'}
                          onChange={(e) => setHealthDiagnosa(e.target.value)}
                          placeholder="Contoh: DEMAM / DBD"
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white disabled:bg-stone-100 disabled:text-stone-400"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          50. Pernah menjalani operasi?
                        </label>
                        <select
                          value={healthOperasi}
                          onChange={(e) => setHealthOperasi(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white"
                        >
                          <option value="Tidak">Tidak</option>
                          <option value="Ya">Ya</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          53. Alergi benda/makanan (gatal, asma)?
                        </label>
                        <select
                          value={healthAlergi}
                          onChange={(e) => setHealthAlergi(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white"
                        >
                          <option value="Tidak">Tidak</option>
                          <option value="Ya">Ya</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          54. Permasalahan pada kulit?
                        </label>
                        <select
                          value={healthKulit}
                          onChange={(e) => setHealthKulit(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white"
                        >
                          <option value="Tidak">Tidak</option>
                          <option value="Ya">Ya</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          55. Mengidap epilepsi / ayan?
                        </label>
                        <select
                          value={healthEpilepsi}
                          onChange={(e) => setHealthEpilepsi(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white"
                        >
                          <option value="Tidak">Tidak</option>
                          <option value="Ya">Ya</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          59. Sedang dalam masa pengobatan?
                        </label>
                        <select
                          value={healthPengobatan}
                          onChange={(e) => setHealthPengobatan(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white"
                        >
                          <option value="Tidak">Tidak</option>
                          <option value="Ya">Ya</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          61. Obat rutin yang dikonsumsi?
                        </label>
                        <select
                          value={healthObatRutin}
                          onChange={(e) => setHealthObatRutin(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white"
                        >
                          <option value="Tidak">Tidak</option>
                          <option value="Ya">Ya</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          63. Riwayat penyakit menular tertentu?
                        </label>
                        <select
                          value={healthRiwayatMenular}
                          onChange={(e) => setHealthRiwayatMenular(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white"
                        >
                          <option value="Tidak">Tidak</option>
                          <option value="Ya">Ya</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          64. Penyakit bawaan (jantung, asma, dll)?
                        </label>
                        <select
                          value={healthPenyakitBawaan}
                          onChange={(e) => setHealthPenyakitBawaan(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white"
                        >
                          <option value="Tidak">Tidak</option>
                          <option value="Ya">Ya</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-semibold text-stone-700 mb-1">
                          65. Masalah kesehatan gigi &amp; mulut?
                        </label>
                        <select
                          value={healthGigi}
                          onChange={(e) => setHealthGigi(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white"
                        >
                          <option value="Tidak">Tidak</option>
                          <option value="Ya">Ya</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Formulir Digital Pernyataan Persetujuan Kesediaan Belajar di Pondok Pesantren Trubus Iman (Auto-Download PDF Saat Kirim) */}
                  {agreementEnabled && (
                    <div
                      className={`p-4 sm:p-5 rounded-xl border-2 transition-colors space-y-3 ${
                        agreementAccepted
                          ? 'bg-emerald-50/70 border-emerald-400'
                          : 'bg-[#FDF8E7]/85 border-[#C59B27]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-[#0B4F32] shrink-0" />
                          <h4 className="text-xs sm:text-sm font-extrabold text-[#0B4F32]">
                            {activeAgreementTitle}
                          </h4>
                        </div>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#0B4F32] text-[#E5C158] text-[10px] font-bold">
                          Otomatis Unduh PDF Resmi Setelah Kirim
                        </span>
                      </div>

                      <div className="p-3.5 rounded-lg bg-white border border-stone-200 text-xs text-stone-700 leading-relaxed whitespace-pre-line max-h-48 overflow-y-auto shadow-2xs">
                        {activeAgreementText}
                      </div>

                      <label className="flex items-start gap-2.5 cursor-pointer select-none pt-1">
                        <input
                          type="checkbox"
                          required={agreementEnabled}
                          checked={agreementAccepted}
                          onChange={(e) => setAgreementAccepted(e.target.checked)}
                          className="mt-0.5 w-4 h-4 accent-[#0B4F32] rounded shrink-0 cursor-pointer"
                        />
                        <span className="text-xs font-bold text-[#06301E] leading-relaxed">
                          {activeAgreementCheckLabel}{' '}
                          <span className="text-red-600 font-extrabold">*</span>
                        </span>
                      </label>

                      <p className="text-[11px] text-stone-600 pl-6">
                        Setelah tombol kirim diklik, file PDF{' '}
                        <strong>
                          Surat Pernyataan Resmi Kesediaan Menyerahkan Pendidikan Santri kepada
                          Pihak Pondok Pesantren
                        </strong>{' '}
                        akan otomatis terunduh ke perangkat Anda.
                      </p>
                    </div>
                  )}
                </div>

                {/* Section F: Tombol "adm. PSB 300" (Bukti Transfer Rp 300.000 ke BSI 7177124359 a.n. Pondok Pesantren Trubus Iman) */}
                {(() => {
                  const transferDoc = documents.find((d) => d.docType === 'bukti_transfer_adm');
                  const isUploadingAdm = uploadingDocType === 'bukti_transfer_adm';
                  const previewQueueNumber =
                    foundApplicant?.examQueueNumber || generateNextExamQueueNumber();

                  return (
                    <div className="space-y-3">
                      <div className="border-b border-stone-200 pb-2">
                        <h3 className="text-sm font-bold text-[#0B4F32]">
                          F. Biaya Administrasi PSB (Rp 300.000) & Nomor Urut Tes / Ujian Masuk
                        </h3>
                        <p className="text-xs text-stone-500">
                          Transfer biaya administrasi pendaftaran sebesar <strong>Rp 300.000</strong>{' '}
                          ke Rekening Pondok <strong>BSI {PONDOK_ADM_BSI_NUMBER}</strong> a.n.{' '}
                          <strong>{PONDOK_ADM_BSI_HOLDER}</strong> untuk otomatis mendapatkan Nomor
                          Urut Tes / Ujian Masuk.
                        </p>
                      </div>

                      <div
                        className={`p-4 rounded-xl border-2 transition-all ${
                          transferDoc
                            ? 'bg-emerald-50/70 border-emerald-400'
                            : 'bg-[#FDF8E7] border-[#C59B27]'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#0B4F32] text-[#E5C158] text-[11px] font-extrabold">
                                <CreditCard className="w-3.5 h-3.5" />
                                <span>REKENING PONDOK BSI: {PONDOK_ADM_BSI_NUMBER}</span>
                              </span>
                              <span className="text-xs font-extrabold text-[#0B4F32]">
                                a.n. {PONDOK_ADM_BSI_HOLDER} · Nominal: Rp 300.000
                              </span>
                            </div>

                            {transferDoc ? (
                              <div className="text-xs text-emerald-900 space-y-0.5">
                                <div className="font-bold text-[#0B4F32]">
                                  ✓ Bukti Transfer Rp 300.000 Berhasil Dilampirkan ({transferDoc.fileName})
                                </div>
                                <div>
                                  Nomor Urut Tes / Ujian Masuk Otomatis Anda:{' '}
                                  <strong className="font-mono-tabular text-sm text-[#0B4F32] bg-white px-2 py-0.5 rounded border border-emerald-300">
                                    {previewQueueNumber}
                                  </strong>
                                </div>
                              </div>
                            ) : (
                              <p className="text-xs text-stone-700 leading-relaxed">
                                Klik tombol <strong>adm. PSB 300</strong> untuk mengunggah bukti
                                transfer Rp 300.000 dan otomatis mendapatkan{' '}
                                <strong>Nomor Urut Tes / Ujian Masuk</strong>. (Bila belum sempat
                                upload sekarang, Anda juga dapat menguploadnya nanti di menu{' '}
                                <strong>Cek Status Pendaftaran & Kelulusan PSB</strong>).
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <label className="cursor-pointer px-4 py-2.5 rounded-xl bg-[#0B4F32] hover:bg-[#083b25] text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-md transition-all">
                              {isUploadingAdm ? (
                                <Loader2 className="w-4 h-4 animate-spin text-[#E5C158]" />
                              ) : (
                                <Upload className="w-4 h-4 text-[#E5C158]" />
                              )}
                              <span>adm. PSB 300</span>
                              <input
                                type="file"
                                accept=".jpg,.jpeg,.png,.pdf"
                                className="hidden"
                                onChange={(e) => {
                                  handleFileChange(
                                    'bukti_transfer_adm',
                                    'Bukti Transfer Adm. PSB Rp 300.000 (BSI 7177124359)',
                                    e.target.files
                                  );
                                  e.target.value = '';
                                }}
                              />
                            </label>

                            <button
                              type="button"
                              onClick={() =>
                                setStudioModalState({
                                  isOpen: true,
                                  docType: 'bukti_transfer_adm',
                                  docLabel: 'Bukti Transfer Adm. PSB Rp 300.000 (BSI 7177124359)',
                                  mode: 'camera',
                                  initialFile: null
                                })
                              }
                              className="px-3 py-2.5 rounded-xl bg-white border border-[#0B4F32] text-[#0B4F32] hover:bg-emerald-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Camera className="w-4 h-4" />
                              <span>Kamera</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {submitError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                    {submitError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-3 pt-2 border-t border-stone-200">
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2.5 rounded-lg border border-stone-300 text-stone-700 text-sm font-medium hover:bg-stone-100 transition-colors"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-6 py-2.5 rounded-lg bg-[#0B4F32] text-white text-sm font-semibold hover:bg-[#083b25] disabled:opacity-50 transition-colors flex items-center gap-2"
                  >
                    {isSubmitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 text-[#E5C158]" />
                    )}
                    <span>
                      {mode === 'edit'
                        ? 'Simpan Perubahan Formulir'
                        : 'Kirim Formulir Pendaftaran PSB'}
                    </span>
                  </button>
                </div>
              </form>
            )}
        </div>

        {/* Mandatory Confirmation Modal before overwriting existing record/Supabase Storage file */}
        {confirmOverwriteModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl border border-stone-200 space-y-4">
              <div className="flex items-center gap-3 text-[#0B4F32]">
                <Edit3 className="w-6 h-6 text-[#C59B27] shrink-0" />
                <h4 className="font-bold text-base">Konfirmasi Pembaruan Data & Supabase Storage</h4>
              </div>
              <p className="text-xs text-stone-600 leading-relaxed">
                Apakah Anda yakin ingin memperbarui formulir pendaftaran atas nama{' '}
                <strong>{fullName}</strong> ({foundApplicant?.registrationNumber}) dan menimpa arsip
                formulir pada sistem penyimpanan cloud pesantren?
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmOverwriteModal(false)}
                  className="px-4 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={executeSaveApplicant}
                  className="px-4 py-2 rounded-lg bg-[#0B4F32] text-white text-xs font-semibold hover:bg-[#083b25]"
                >
                  Ya, Perbarui Data
                </button>
              </div>
            </div>
          </div>
        )}
        {/* Camera & Pas Foto Red/Blue Background Studio Modal */}
        {studioModalState && (
          <DocumentCameraStudioModal
            isOpen={studioModalState.isOpen}
            docType={studioModalState.docType}
            docLabel={studioModalState.docLabel}
            initialMode={studioModalState.mode}
            initialFile={studioModalState.initialFile}
            defaultBgColor={pasFotoBgColor}
            onClose={() => setStudioModalState(null)}
            onConfirmFile={async (processedFile, bgColorUsed) => {
              if (bgColorUsed) {
                setPasFotoBgColor(bgColorUsed);
              }
              const targetDocType = studioModalState.docType;
              const targetLabel = studioModalState.docLabel;
              setStudioModalState(null);
              await processAndAttachFile(
                targetDocType,
                targetLabel,
                processedFile,
                bgColorUsed
              );
            }}
          />
        )}
      </div>
    </div>
  );
};
