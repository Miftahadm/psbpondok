import React, { useState } from 'react';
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
  Camera
} from 'lucide-react';
import { SantriApplicant, UploadedDocumentMeta } from '../types';
import {
  getAccessToken,
  ensurePSBDriveFolder,
  uploadFileToDrive,
  uploadApplicantDossierToDrive
} from '../services/googleDriveService';
import {
  lookupSantriApplicant,
  registerSantriApplicant,
  updateSantriApplicant
} from '../services/psbApiService';
import {
  DocumentCameraStudioModal,
  PasFotoBgColor
} from './DocumentCameraStudioModal';

export type ModalMode = 'pendaftaran' | 'edit' | 'cek' | null;

interface RegistrationModalProps {
  mode: ModalMode;
  onClose: () => void;
  driveFolderName: string;
  onApplicantSaved: (applicant: SantriApplicant) => void;
}

const REQUIRED_DOCS: {
  docType: UploadedDocumentMeta['docType'];
  label: string;
  hint: string;
}[] = [
  {
    docType: 'foto',
    label: 'Pas Foto Santri (Kemeja Putih / Kerudung Putih)',
    hint: 'SD: Background Merah · SMP/SMA: Background Biru (JPG/PNG)'
  },
  {
    docType: 'akta',
    label: 'Akta Kelahiran',
    hint: 'Format PDF atau JPG/PNG jelas terbaca'
  },
  {
    docType: 'kk',
    label: 'Kartu Keluarga (KK)',
    hint: 'Format PDF atau JPG/PNG terbaru'
  },
  {
    docType: 'ktp_ortu',
    label: 'KTP Orang Tua / Wali',
    hint: 'Format PDF atau JPG/PNG'
  },
  {
    docType: 'rapor',
    label: 'Rapor Terakhir',
    hint: 'Halaman nilai semester terakhir (PDF/JPG)'
  }
];

const STAGE_NAMES = [
  { id: 1, title: '1. Data Masuk', desc: 'Formulir & berkas diterima sistem' },
  { id: 2, title: '2. Verifikasi', desc: 'Pemeriksaan validitas berkas oleh panitia' },
  { id: 3, title: '3. Ujian', desc: 'Pelaksanaan ujian seleksi santri baru' },
  { id: 4, title: '4. Penilaian', desc: 'Rekapitulasi nilai tes akademik & Al-Qur’an' },
  { id: 5, title: '5. Pengumuman', desc: 'Keputusan akhir kelulusan PSB' }
];

export const RegistrationModal: React.FC<RegistrationModalProps> = ({
  mode,
  onClose,
  driveFolderName,
  onApplicantSaved
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [foundApplicant, setFoundApplicant] = useState<SantriApplicant | null>(null);

  // Registration / Edit Form State
  const [fullName, setFullName] = useState('');
  const [nik, setNik] = useState('');
  const [nisn, setNisn] = useState('');
  const [gender, setGender] = useState<'Putra' | 'Putri'>('Putra');
  const [level, setLevel] = useState<'SD / MI' | 'SMP / MTs' | 'SMA / MA'>('SMP / MTs');
  const [birthPlace, setBirthPlace] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [parentName, setParentName] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [email, setEmail] = useState('');
  const [previousSchool, setPreviousSchool] = useState('');
  const [address, setAddress] = useState('');
  const [documents, setDocuments] = useState<UploadedDocumentMeta[]>([]);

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
  const [confirmOverwriteModal, setConfirmOverwriteModal] = useState(false);

  if (!mode) return null;

  const populateFormFromApplicant = (app: SantriApplicant) => {
    setFullName(app.fullName);
    setNik(app.nik);
    setNisn(app.nisn);
    setGender(app.gender);
    setLevel(app.level);
    setBirthPlace(app.birthPlace);
    setBirthDate(app.birthDate);
    setParentName(app.parentName);
    setWhatsapp(app.whatsapp);
    setEmail(app.email);
    setPreviousSchool(app.previousSchool);
    setAddress(app.address);
    setDocuments(app.documents || []);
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
    setUploadingDocType(docType);
    setSubmitError(null);

    try {
      const file =
        docType === 'foto' ? rawFile : await resizeDocumentImageAuto(rawFile, 1280);

      // Persist Base64 Data URL so Admin can sync this document to Google Drive anytime
      const localDataUrl = await fileToDataUrl(file);

      let driveFileId: string | undefined;
      let driveWebViewLink: string | undefined;

      const token = await getAccessToken();
      if (token) {
        try {
          const folder = await ensurePSBDriveFolder(driveFolderName);
          const bgTag = bgColorUsed ? `_BG_${bgColorUsed.toUpperCase()}` : '';
          const safeName = `${docType.toUpperCase()}${bgTag}_${(fullName || 'Santri').replace(/\s+/g, '_')}_${file.name}`;
          const uploaded = await uploadFileToDrive(file, folder.id, safeName);
          driveFileId = uploaded.id;
          driveWebViewLink =
            uploaded.webViewLink || `https://drive.google.com/file/d/${uploaded.id}/view`;
        } catch (driveErr) {
          console.warn('Direct Drive upload deferred to Admin Panel sync:', driveErr);
        }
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

      setDocuments((prev) => [
        ...prev.filter((d) => d.docType !== docType),
        newDocMeta
      ]);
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
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const payload = {
        fullName,
        nik,
        nisn,
        gender,
        level,
        birthPlace,
        birthDate,
        parentName,
        whatsapp,
        email,
        previousSchool,
        address,
        documents
      };

      const isEdit = mode === 'edit' && foundApplicant;
      let savedApplicant: SantriApplicant = isEdit
        ? await updateSantriApplicant(foundApplicant.id, payload)
        : await registerSantriApplicant(payload);

      // Also sync JSON dossier to Google Drive if Admin Drive is currently connected
      const token = await getAccessToken();
      if (token) {
        try {
          const folder = await ensurePSBDriveFolder(driveFolderName);
          const dossierFile = await uploadApplicantDossierToDrive(savedApplicant, folder.id);
          savedApplicant = await updateSantriApplicant(savedApplicant.id, {
            driveDossierFileId: dossierFile.id,
            driveDossierLink:
              dossierFile.webViewLink || `https://drive.google.com/file/d/${dossierFile.id}/view`
          });
        } catch (driveErr) {
          console.warn('Dossier Drive sync skipped:', driveErr);
        }
      }

      setRegisteredResult(savedApplicant);
      onApplicantSaved(savedApplicant);
    } catch (err: any) {
      setSubmitError(err.message || 'Terjadi kesalahan saat mengirim formulir.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'edit' && foundApplicant) {
      // Mandatory explicit confirmation before mutating/overwriting existing record & Google Drive dossier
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
              {mode === 'pendaftaran' && 'Formulir Pendaftaran Santri - Santriwati Baru 2027–2028'}
              {mode === 'edit' && 'Edit Formulir & Pembaruan Berkas Santri'}
              {mode === 'cek' && 'Cek Status Pendaftaran & Kelulusan PSB'}
            </h2>
            <p className="text-xs text-[#E5C158] mt-0.5">
              Pondok Pesantren Trubus Iman · Terintegrasi Repositori Google Drive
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
          {/* Lookup Bar for 'edit' or 'cek' */}
          {(mode === 'cek' || mode === 'edit') && !registeredResult && (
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
                  PSB-TI-2027-0001 (Muhammad Azzam)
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
                  PSB-TI-2027-0002 (Aisyah Humaira)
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
              <div className="p-5 rounded-xl bg-white border border-stone-200 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-stone-200">
                  <div>
                    <div className="text-xs text-stone-500 font-medium">
                      Nomor Pendaftaran Resmi
                    </div>
                    <div className="text-xl font-bold font-mono-tabular text-[#0B4F32]">
                      {foundApplicant.registrationNumber}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <span className="font-semibold text-stone-700">
                      Status Verifikasi: <strong className="text-[#0B4F32]">{foundApplicant.verificationStatus}</strong>
                    </span>
                    <span>·</span>
                    <span className="font-semibold text-stone-700">
                      Hasil Seleksi: <strong className="text-[#9A7409]">{foundApplicant.graduationStatus}</strong>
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
                    <div className="font-medium text-stone-800">{foundApplicant.parentName}</div>
                  </div>
                  <div>
                    <div className="text-xs text-stone-500">Asal Sekolah</div>
                    <div className="font-medium text-stone-800">{foundApplicant.previousSchool || '-'}</div>
                  </div>
                  <div>
                    <div className="text-xs text-stone-500">Nilai Ujian Seleksi</div>
                    <div className="font-mono-tabular font-bold text-[#0B4F32]">
                      {foundApplicant.examScore !== undefined ? `${foundApplicant.examScore} / 100` : 'Belum Ujian'}
                    </div>
                  </div>
                </div>
              </div>

              {/* 5-Stage Progress Tracker synced with database */}
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-[#0B4F32]">
                  Posisi Tahapan Seleksi Santri (Real-Time Database Sync)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                  {STAGE_NAMES.map((st) => {
                    const isPassed = foundApplicant.currentStage >= st.id;
                    const isCurrent = foundApplicant.currentStage === st.id;
                    return (
                      <div
                        key={st.id}
                        className={`p-3.5 rounded-xl border transition-all ${
                          isCurrent
                            ? 'bg-[#0B4F32] text-white border-[#C59B27] shadow-md'
                            : isPassed
                            ? 'bg-emerald-50/70 border-emerald-300 text-[#0B4F32]'
                            : 'bg-stone-50 border-stone-200 text-stone-400'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-bold">{st.title}</span>
                          {isPassed && (
                            <CheckCircle2
                              className={`w-4 h-4 ${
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
                    );
                  })}
                </div>
              </div>

              {/* Uploaded Documents list */}
              <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-[#0B4F32]">
                    Berkas Persyaratan Terunggah ({foundApplicant.documents.length}/5)
                  </h4>
                  {foundApplicant.driveDossierLink && (
                    <a
                      href={foundApplicant.driveDossierLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-semibold text-[#0B4F32] hover:underline flex items-center gap-1"
                    >
                      <span>Buka Arsip Google Drive</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
                {foundApplicant.documents.length === 0 ? (
                  <p className="text-xs text-stone-500">Belum ada berkas yang diunggah.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {foundApplicant.documents.map((doc, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-lg bg-white border border-stone-200 flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2 truncate">
                          <FileText className="w-4 h-4 text-[#0B4F32] shrink-0" />
                          <div className="truncate">
                            <div className="font-semibold text-stone-800 truncate">{doc.label}</div>
                            <div className="text-stone-500 truncate">{doc.fileName}</div>
                          </div>
                        </div>
                        {doc.driveWebViewLink && (
                          <a
                            href={doc.driveWebViewLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#0B4F32] font-semibold hover:underline flex items-center gap-1 shrink-0 ml-2"
                          >
                            <span>Drive</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* REGISTRATION SUCCESS SCREEN */}
          {registeredResult && (
            <div className="p-6 rounded-xl bg-emerald-50/70 border border-emerald-300 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#0B4F32] text-[#E5C158] flex items-center justify-center mx-auto">
                <UserCheck className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-xl font-bold text-[#0B4F32]">
                  Alhamdulillah, Data Pendaftaran Berhasil Tersimpan!
                </h3>
                <p className="text-sm text-stone-600">
                  Simpan Nomor Pendaftaran di bawah ini untuk melakukan <strong>Cek PSB</strong> atau <strong>Edit Formulir</strong>.
                </p>
              </div>
              <div className="inline-block px-6 py-3 rounded-xl bg-white border-2 border-[#C59B27] shadow-xs">
                <div className="text-xs text-stone-500">Nomor Pendaftaran Santri</div>
                <div className="text-2xl font-extrabold font-mono-tabular text-[#0B4F32]">
                  {registeredResult.registrationNumber}
                </div>
              </div>
              {registeredResult.driveDossierLink && (
                <div>
                  <a
                    href={registeredResult.driveDossierLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B4F32] underline"
                  >
                    <CloudUpload className="w-4 h-4" />
                    <span>Lihat Berkas Formulir di Google Drive</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2.5 rounded-lg bg-[#0B4F32] text-white text-sm font-semibold hover:bg-[#083b25] transition-colors"
                >
                  Selesai & Kembali ke Halaman Utama
                </button>
              </div>
            </div>
          )}

          {/* FORM FOR 'pendaftaran' OR ('edit' once applicant found) */}
          {!registeredResult &&
            (mode === 'pendaftaran' || (mode === 'edit' && foundApplicant)) && (
              <form onSubmit={handleSubmitForm} className="space-y-6">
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
                        onChange={(e) => setNik(e.target.value)}
                        placeholder="16 digit NIK pada Kartu Keluarga"
                        className="w-full px-3.5 py-2 text-sm font-mono-tabular rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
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
                          <option value="Putri">Santriah Putri</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Jenjang *
                        </label>
                        <select
                          value={level}
                          onChange={(e) =>
                            setLevel(e.target.value as 'SD / MI' | 'SMP / MTs' | 'SMA / MA')
                          }
                          className="w-full px-3 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                        >
                          <option value="SD / MI">SD / MI</option>
                          <option value="SMP / MTs">SMP / MTs</option>
                          <option value="SMA / MA">SMA / MA</option>
                        </select>
                      </div>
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
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Sekolah Asal *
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
                  </div>
                </div>

                {/* Data Wali Santri */}
                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-[#0B4F32] border-b border-stone-200 pb-2">
                    B. Data Orang Tua / Wali & Kontak Notifikasi
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Nama Orang Tua / Wali *
                      </label>
                      <input
                        type="text"
                        required
                        value={parentName}
                        onChange={(e) => setParentName(e.target.value)}
                        placeholder="Nama Ayah / Ibu / Wali"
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
                        Alamat E-mail
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="wali@email.com"
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Alamat Lengkap Domisili *
                      </label>
                      <textarea
                        rows={2}
                        required
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Jalan, RT/RW, Desa/Kelurahan, Kecamatan, Kabupaten/Kota"
                        className="w-full px-3.5 py-2 text-sm rounded-lg border border-stone-300 focus:outline-none focus:border-[#0B4F32]"
                      />
                    </div>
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
                    {REQUIRED_DOCS.map((item) => {
                      const existingDoc = documents.find((d) => d.docType === item.docType);
                      const isUploading = uploadingDocType === item.docType;
                      const isPasFoto = item.docType === 'foto';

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
                                  <span>Background Biru (SMP/SMA)</span>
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
                                  <span>Lihat di Drive</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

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

        {/* Mandatory Confirmation Modal before overwriting existing record/Google Drive file */}
        {confirmOverwriteModal && (
          <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/60 p-4">
            <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl border border-stone-200 space-y-4">
              <div className="flex items-center gap-3 text-[#0B4F32]">
                <Edit3 className="w-6 h-6 text-[#C59B27] shrink-0" />
                <h4 className="font-bold text-base">Konfirmasi Pembaruan Data & Google Drive</h4>
              </div>
              <p className="text-xs text-stone-600 leading-relaxed">
                Apakah Anda yakin ingin memperbarui formulir pendaftaran atas nama{' '}
                <strong>{fullName}</strong> ({foundApplicant?.registrationNumber}) dan menimpa arsip
                formulir pada repositori Google Drive?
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
