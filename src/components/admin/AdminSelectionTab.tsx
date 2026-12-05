import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  Loader2,
  QrCode,
  Search,
  Sparkles,
  Users,
  XCircle
} from 'lucide-react';
import { PSBConfig, SantriApplicant } from '../../types';
import {
  autoAssignInterviewRooms,
  updateSantriApplicant,
  verifyQrAndCheckIn
} from '../../services/psbApiService';
import { downloadInterviewAttendancePdf } from '../../services/documentGeneratorService';

interface AdminSelectionTabProps {
  applicants: SantriApplicant[];
  config: PSBConfig;
  adminPassword: string;
  onApplicantsChanged: (next: SantriApplicant[]) => void;
  canManageRooms: boolean;
  canGrade: boolean;
  canDecideGraduation: boolean;
  canScanQr: boolean;
}

export const AdminSelectionTab: React.FC<AdminSelectionTabProps> = ({
  applicants,
  config,
  adminPassword,
  onApplicantsChanged,
  canManageRooms,
  canGrade,
  canDecideGraduation,
  canScanQr
}) => {
  // Section A: Auto-assign room controls
  const [roomsInput, setRoomsInput] = useState(
    'Ruang Al-Fatihah 1, Ruang Al-Fatihah 2, Ruang Tahfizh 1, Ruang Tahfizh 2'
  );
  const [sessionsInput, setSessionsInput] = useState(
    'Sesi 1 (08.00 – 10.00 WITA), Sesi 2 (10.15 – 12.15 WITA)'
  );
  const [examinersInput, setExaminersInput] = useState(
    'Ustadz Miftah, Ustadz Mujib, Ustadzah Nisa, Dewan Penguji PSB'
  );
  const [interviewDate, setInterviewDate] = useState('2027-03-27');
  const [maxPerSlot, setMaxPerSlot] = useState(15);
  const [onlyPaidOrVerified, setOnlyPaidOrVerified] = useState(true);
  const [overwriteExisting, setOverwriteExisting] = useState(false);
  const [assigningRooms, setAssigningRooms] = useState(false);
  const [roomNotice, setRoomNotice] = useState<string | null>(null);

  // Section B: Attendance PDF download
  const [selectedPdfRoom, setSelectedPdfRoom] = useState<string>('ALL');
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Section C: QR Scanner & Check-in
  const [qrInput, setQrInput] = useState('');
  const [markAttended, setMarkAttended] = useState(true);
  const [verifyingQr, setVerifyingQr] = useState(false);
  const [qrResult, setQrResult] = useState<{
    valid: boolean;
    message: string;
    applicant?: SantriApplicant;
  } | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  // Section D: 4-Aspect Grading
  const [gradeSearch, setGradeSearch] = useState('');
  const [gradeRoomFilter, setGradeRoomFilter] = useState('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [scoreQuran, setScoreQuran] = useState<number>(80);
  const [scoreAcademic, setScoreAcademic] = useState<number>(80);
  const [scoreStudent, setScoreStudent] = useState<number>(80);
  const [scoreParent, setScoreParent] = useState<number>(80);
  const [scoreNotes, setScoreNotes] = useState('');
  const [gradDecision, setGradDecision] =
    useState<SantriApplicant['graduationStatus']>('Belum Ditentukan');
  const [savingScore, setSavingScore] = useState(false);
  const [gradeNotice, setGradeNotice] = useState<string | null>(null);

  const assignedRooms = useMemo(() => {
    const set = new Set<string>();
    applicants.forEach((a) => {
      if (a.interview?.room) set.add(a.interview.room);
    });
    return Array.from(set);
  }, [applicants]);

  const stopCamera = () => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  const handleAutoAssignRooms = async (e: React.FormEvent) => {
    e.preventDefault();
    setAssigningRooms(true);
    setRoomNotice(null);
    try {
      const splitTokens = (val: string) =>
        val
          .split(/[\n,]+/)
          .map((s) => s.trim())
          .filter(Boolean);
      const res = await autoAssignInterviewRooms(
        {
          rooms: splitTokens(roomsInput),
          sessions: splitTokens(sessionsInput),
          interviewDate,
          examiners: splitTokens(examinersInput),
          maxPerSessionRoom: maxPerSlot,
          onlyPaidOrVerified,
          overwriteExisting
        },
        adminPassword
      );
      onApplicantsChanged(res.applicants);
      setRoomNotice(`Berhasil menjadwalkan ${res.assignedCount} peserta ke ruang wawancara.`);
    } catch (err: any) {
      setRoomNotice(err?.message || 'Gagal menjadwalkan ruang wawancara.');
    } finally {
      setAssigningRooms(false);
    }
  };

  const handleDownloadRoomPdf = async () => {
    setDownloadingPdf(true);
    try {
      const list =
        selectedPdfRoom === 'ALL'
          ? applicants.filter((a) => Boolean(a.interview?.room))
          : applicants.filter((a) => a.interview?.room === selectedPdfRoom);
      await downloadInterviewAttendancePdf(
        list.length > 0 ? list : applicants,
        selectedPdfRoom === 'ALL' ? 'Semua Ruang' : selectedPdfRoom,
        config
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  const runQrVerification = async (payload: string) => {
    const clean = payload.trim();
    if (!clean) return;
    setVerifyingQr(true);
    setQrResult(null);
    try {
      const res = await verifyQrAndCheckIn(clean, markAttended, adminPassword);
      if (res.valid && res.applicant) {
        if (markAttended) {
          onApplicantsChanged(
            applicants.map((a) => (a.id === res.applicant!.id ? res.applicant! : a))
          );
        }
        setQrResult({
          valid: true,
          message: res.message || `Data ${res.applicant.fullName} terverifikasi.`,
          applicant: res.applicant
        });
      } else {
        setQrResult({
          valid: false,
          message: res.error || 'QR Code atau nomor peserta tidak valid.'
        });
      }
    } finally {
      setVerifyingQr(false);
    }
  };

  const startCameraScan = async () => {
    setCameraError(null);
    const Detector = (window as any).BarcodeDetector;
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Kamera tidak tersedia pada peramban ini. Gunakan input kode manual.');
      return;
    }
    if (!Detector) {
      setCameraError(
        'Pemindai BarcodeDetector belum didukung peramban ini. Gunakan input QR / No. Pendaftaran manual di sebelah.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 80);

      const detector = new Detector({ formats: ['qr_code'] });
      scanTimerRef.current = window.setInterval(async () => {
        if (!videoRef.current || videoRef.current.readyState < 2) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            const code = String(codes[0].rawValue);
            setQrInput(code);
            stopCamera();
            void runQrVerification(code);
          }
        } catch {
          // ignore frame detection miss
        }
      }, 450);
    } catch (err: any) {
      setCameraError(err?.message || 'Gagal membuka kamera pemindai QR.');
      stopCamera();
    }
  };

  const openGradingEditor = (a: SantriApplicant) => {
    setEditingId(a.id);
    setScoreQuran(Number(a.examScores?.quran ?? a.examScores?.quranTahfizh ?? 80));
    setScoreAcademic(Number(a.examScores?.academic ?? a.examScores?.akademik ?? 80));
    setScoreStudent(Number(a.examScores?.studentInterview ?? a.examScores?.wawancaraSantri ?? 80));
    setScoreParent(Number(a.examScores?.parentInterview ?? a.examScores?.wawancaraWali ?? 80));
    setScoreNotes(a.examScores?.notes || '');
    setGradDecision(a.graduationStatus);
    setGradeNotice(null);
  };

  const previewFinalScore =
    Math.round(
      (scoreQuran * 0.35 + scoreAcademic * 0.25 + scoreStudent * 0.25 + scoreParent * 0.15) * 10
    ) / 10;

  const previewRecommendation: 'Lulus Seleksi' | 'Cadangan' | 'Tidak Lulus' =
    previewFinalScore >= 75 ? 'Lulus Seleksi' : previewFinalScore >= 60 ? 'Cadangan' : 'Tidak Lulus';

  const handleSaveGrade = async (applicant: SantriApplicant) => {
    setSavingScore(true);
    setGradeNotice(null);
    try {
      const updated = await updateSantriApplicant(
        applicant.id,
        {
          examScores: {
            quran: scoreQuran,
            quranTahfizh: scoreQuran,
            academic: scoreAcademic,
            akademik: scoreAcademic,
            studentInterview: scoreStudent,
            wawancaraSantri: scoreStudent,
            parentInterview: scoreParent,
            wawancaraWali: scoreParent,
            finalScore: previewFinalScore,
            recommendation: previewRecommendation,
            notes: scoreNotes
          },
          examScore: Math.round(previewFinalScore),
          graduationStatus: canDecideGraduation ? gradDecision : applicant.graduationStatus,
          currentStage:
            canDecideGraduation && gradDecision !== 'Belum Ditentukan'
              ? 6
              : (Math.max(Number(applicant.currentStage) || 1, 5) as 1 | 2 | 3 | 4 | 5 | 6)
        },
        adminPassword
      );
      onApplicantsChanged(applicants.map((a) => (a.id === updated.id ? updated : a)));
      setEditingId(null);
      setGradeNotice(`Nilai 4 aspek ${updated.fullName} tersimpan (Skor Akhir: ${previewFinalScore}).`);
    } catch (err: any) {
      setGradeNotice(err?.message || 'Gagal menyimpan penilaian ujian.');
    } finally {
      setSavingScore(false);
    }
  };

  const filteredForGrading = useMemo(() => {
    return applicants.filter((a) => {
      if (gradeRoomFilter !== 'ALL' && (a.interview?.room || 'UNASSIGNED') !== gradeRoomFilter) {
        return false;
      }
      if (gradeSearch.trim()) {
        const q = gradeSearch.toLowerCase();
        const hit =
          a.fullName.toLowerCase().includes(q) ||
          a.registrationNumber.toLowerCase().includes(q) ||
          (a.examQueueNumber || '').toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [applicants, gradeRoomFilter, gradeSearch]);

  return (
    <div className="p-6 max-h-[72vh] overflow-y-auto space-y-6">
      {/* Top Grid: Room Auto-Assign + QR Verification & Attendance PDF */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Section A & B: Pembagian Ruang & Daftar Hadir PDF */}
        <div className="p-4 rounded-xl border border-stone-200 bg-white space-y-4">
          <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
            <h5 className="text-sm font-bold text-[#0B4F32] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#C59B27]" />
              Pembagian Ruang Wawancara &amp; Daftar Hadir
            </h5>
          </div>

          {canManageRooms ? (
            <form onSubmit={handleAutoAssignRooms} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  Daftar Ruangan (pisahkan koma/baris)
                </label>
                <textarea
                  rows={2}
                  value={roomsInput}
                  onChange={(e) => setRoomsInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-stone-300"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Sesi Waktu</label>
                  <input
                    type="text"
                    value={sessionsInput}
                    onChange={(e) => setSessionsInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Daftar Penguji</label>
                  <input
                    type="text"
                    value={examinersInput}
                    onChange={(e) => setExaminersInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Tanggal Ujian</label>
                  <input
                    type="date"
                    value={interviewDate}
                    onChange={(e) => setInterviewDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Maks. Peserta / Ruang-Sesi</label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={maxPerSlot}
                    onChange={(e) => setMaxPerSlot(Number(e.target.value) || 15)}
                    className="w-full px-3 py-2 rounded-lg border border-stone-300 font-mono-tabular"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="inline-flex items-center gap-1.5 font-semibold text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyPaidOrVerified}
                    onChange={(e) => setOnlyPaidOrVerified(e.target.checked)}
                    className="accent-[#0B4F32]"
                  />
                  <span>Hanya yg terverifikasi / punya No. Tes</span>
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={overwriteExisting}
                    onChange={(e) => setOverwriteExisting(e.target.checked)}
                    className="accent-[#0B4F32]"
                  />
                  <span>Timpa jadwal lama</span>
                </label>
              </div>

              <button
                type="submit"
                disabled={assigningRooms}
                className="w-full py-2.5 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {assigningRooms ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 text-[#E5C158]" />
                )}
                Bagi Ruang &amp; Sesi Wawancara Otomatis
              </button>
            </form>
          ) : (
            <p className="text-xs text-stone-500">Peran Anda tidak memiliki izin pembagian ruang.</p>
          )}

          {roomNotice && (
            <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-[#0B4F32]">
              {roomNotice}
            </div>
          )}

          {/* Unduh Daftar Hadir PDF */}
          <div className="pt-3 border-t border-stone-200 flex flex-wrap items-center gap-2 text-xs">
            <select
              value={selectedPdfRoom}
              onChange={(e) => setSelectedPdfRoom(e.target.value)}
              className="flex-1 min-w-[160px] px-3 py-2 rounded-lg border border-stone-300 bg-white font-semibold"
            >
              <option value="ALL">Semua Ruang Terjadwal ({assignedRooms.length})</option>
              {assignedRooms.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={downloadingPdf}
              onClick={() => void handleDownloadRoomPdf()}
              className="px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {downloadingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileDown className="w-3.5 h-3.5" />
              )}
              Unduh Daftar Hadir PDF
            </button>
          </div>
        </div>

        {/* Section C: Scanner QR Code & Check-In Kehadiran */}
        <div className="p-4 rounded-xl border border-stone-200 bg-white space-y-4">
          <div className="flex items-center justify-between border-b border-stone-100 pb-2.5">
            <h5 className="text-sm font-bold text-[#0B4F32] flex items-center gap-2">
              <QrCode className="w-4 h-4 text-[#C59B27]" />
              Scanner QR &amp; Verifikasi Kehadiran Ujian
            </h5>
            {canScanQr && (
              <button
                type="button"
                onClick={() => (cameraActive ? stopCamera() : void startCameraScan())}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  cameraActive
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-[#FDF8E7] border border-[#C59B27] text-[#06301E] hover:bg-[#f7ecc5]'
                }`}
              >
                <Camera className="w-3.5 h-3.5" />
                {cameraActive ? 'Hentikan Kamera' : 'Scan Kamera QR'}
              </button>
            )}
          </div>

          {cameraActive && (
            <div className="rounded-xl overflow-hidden border border-[#0B4F32] bg-black">
              <video ref={videoRef} className="w-full h-44 object-cover" muted playsInline />
            </div>
          )}
          {cameraError && (
            <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
              {cameraError}
            </div>
          )}

          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-bold text-stone-700 mb-1">
                Input Payload QR / No. Pendaftaran / No. Tes
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={qrInput}
                  onChange={(e) => setQrInput(e.target.value)}
                  placeholder="Contoh: PSBQR|TEST|PSB-TI-2027-0001|... atau PSB-TI-2027-0001"
                  className="flex-1 px-3 py-2 rounded-lg border border-stone-300 font-mono text-xs"
                />
                <button
                  type="button"
                  disabled={verifyingQr || !qrInput.trim()}
                  onClick={() => void runQrVerification(qrInput)}
                  className="px-4 py-2 rounded-lg bg-[#0B4F32] hover:bg-[#083B25] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {verifyingQr ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ClipboardCheck className="w-3.5 h-3.5 text-[#E5C158]" />
                  )}
                  Verifikasi
                </button>
              </div>
            </div>

            <label className="inline-flex items-center gap-2 font-semibold text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={markAttended}
                onChange={(e) => setMarkAttended(e.target.checked)}
                className="accent-[#0B4F32]"
              />
              <span>Sekaligus catat peserta Hadir Ujian/Wawancara (Check-In)</span>
            </label>

            {qrResult && (
              <div
                className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                  qrResult.valid
                    ? 'bg-emerald-50 border-emerald-300 text-[#06301E]'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                <div className="font-bold flex items-center gap-1.5">
                  {qrResult.valid ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                  )}
                  <span>{qrResult.message}</span>
                </div>
                {qrResult.applicant && (
                  <div className="text-[11px] text-stone-700 pl-5">
                    {qrResult.applicant.fullName} ({qrResult.applicant.level} · {qrResult.applicant.gender}) —{' '}
                    Ruang: <strong>{qrResult.applicant.interview?.room || 'Belum diatur'}</strong>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Section D: Penilaian 4 Aspek Seleksi */}
      <div className="p-4 rounded-xl border border-stone-200 bg-white space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h5 className="text-sm font-bold text-[#0B4F32] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#C59B27]" />
              Penilaian 4 Aspek Seleksi &amp; Keputusan Kelulusan
            </h5>
            <p className="text-[11px] text-stone-500">
              Bobot otomatis: Al-Qur&apos;an (35%) + Akademik (25%) + Wawancara Santri (25%) + Wawancara Wali (15%).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={gradeSearch}
                onChange={(e) => setGradeSearch(e.target.value)}
                placeholder="Cari santri / No. Tes..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-stone-300"
              />
            </div>
            <select
              value={gradeRoomFilter}
              onChange={(e) => setGradeRoomFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white font-semibold"
            >
              <option value="ALL">Semua Ruang</option>
              <option value="UNASSIGNED">Belum Dapat Ruang</option>
              {assignedRooms.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>

        {gradeNotice && (
          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-[#0B4F32]">
            {gradeNotice}
          </div>
        )}

        <div className="overflow-x-auto border border-stone-200 rounded-xl">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-[#0B4F32] text-white">
                <th className="p-3 font-bold">Peserta &amp; No. Tes</th>
                <th className="p-3 font-bold">Ruang &amp; Kehadiran</th>
                <th className="p-3 font-bold text-center">Qur&apos;an (35%)</th>
                <th className="p-3 font-bold text-center">Akademik (25%)</th>
                <th className="p-3 font-bold text-center">Santri (25%)</th>
                <th className="p-3 font-bold text-center">Wali (15%)</th>
                <th className="p-3 font-bold text-center">Nilai Akhir</th>
                <th className="p-3 font-bold">Kelulusan</th>
                <th className="p-3 font-bold text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-200">
              {filteredForGrading.map((a) => {
                const isEditing = editingId === a.id;
                const q = a.examScores?.quran ?? a.examScores?.quranTahfizh;
                const ak = a.examScores?.academic ?? a.examScores?.akademik;
                const ws = a.examScores?.studentInterview ?? a.examScores?.wawancaraSantri;
                const ww = a.examScores?.parentInterview ?? a.examScores?.wawancaraWali;
                return (
                  <React.Fragment key={a.id}>
                    <tr className="hover:bg-stone-50">
                      <td className="p-3">
                        <div className="font-bold text-stone-900">{a.fullName}</div>
                        <div className="text-[11px] font-mono-tabular text-[#0B4F32]">
                          {a.examQueueNumber || a.registrationNumber} · {a.level} ({a.gender})
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-semibold text-stone-800">
                          {a.interview?.room || <span className="text-stone-400">Belum dijadwalkan</span>}
                        </div>
                        <div className="text-[10px]">
                          {a.interview?.attended ? (
                            <span className="text-emerald-700 font-bold">✓ Hadir (QR Check-In)</span>
                          ) : (
                            <span className="text-stone-500">
                              {a.interview?.sessionTime || 'Menunggu hadir'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3 text-center font-mono-tabular font-bold">{q ?? '-'}</td>
                      <td className="p-3 text-center font-mono-tabular font-bold">{ak ?? '-'}</td>
                      <td className="p-3 text-center font-mono-tabular font-bold">{ws ?? '-'}</td>
                      <td className="p-3 text-center font-mono-tabular font-bold">{ww ?? '-'}</td>
                      <td className="p-3 text-center font-mono-tabular font-extrabold text-[#0B4F32]">
                        {a.examScores?.finalScore ?? a.examScore ?? '-'}
                      </td>
                      <td className="p-3 font-bold">
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] ${
                            a.graduationStatus === 'Lulus Seleksi'
                              ? 'bg-emerald-100 text-emerald-800'
                              : a.graduationStatus === 'Cadangan'
                              ? 'bg-amber-100 text-amber-800'
                              : a.graduationStatus === 'Tidak Lulus'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-stone-100 text-stone-600'
                          }`}
                        >
                          {a.graduationStatus}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        {canGrade && (
                          <button
                            type="button"
                            onClick={() => (isEditing ? setEditingId(null) : openGradingEditor(a))}
                            className="px-3 py-1.5 rounded-lg bg-[#0B4F32] hover:bg-[#083B25] text-white text-[11px] font-bold cursor-pointer"
                          >
                            {isEditing ? 'Tutup' : 'Input Nilai'}
                          </button>
                        )}
                      </td>
                    </tr>
                    {isEditing && (
                      <tr className="bg-[#FDF8E7]/60">
                        <td colSpan={9} className="p-4">
                          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 items-end">
                            <div>
                              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                                Al-Qur&apos;an (35%)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={scoreQuran}
                                onChange={(e) => setScoreQuran(Number(e.target.value) || 0)}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white font-mono-tabular font-bold"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                                Akademik (25%)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={scoreAcademic}
                                onChange={(e) => setScoreAcademic(Number(e.target.value) || 0)}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white font-mono-tabular font-bold"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                                W. Santri (25%)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={scoreStudent}
                                onChange={(e) => setScoreStudent(Number(e.target.value) || 0)}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white font-mono-tabular font-bold"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                                W. Wali (15%)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                value={scoreParent}
                                onChange={(e) => setScoreParent(Number(e.target.value) || 0)}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white font-mono-tabular font-bold"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                                Skor Akhir (Otomatis)
                              </label>
                              <div className="px-3 py-1.5 rounded-lg bg-[#0B4F32] text-[#E5C158] font-mono-tabular font-extrabold text-center">
                                {previewFinalScore} · {previewRecommendation}
                              </div>
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                                Keputusan Kelulusan
                              </label>
                              <select
                                disabled={!canDecideGraduation}
                                value={gradDecision}
                                onChange={(e) =>
                                  setGradDecision(
                                    e.target.value as SantriApplicant['graduationStatus']
                                  )
                                }
                                className="w-full px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white font-bold"
                              >
                                <option value="Belum Ditentukan">Belum Ditentukan</option>
                                <option value="Lulus Seleksi">Lulus Seleksi</option>
                                <option value="Cadangan">Cadangan</option>
                                <option value="Tidak Lulus">Tidak Lulus</option>
                              </select>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 mt-3">
                            <input
                              type="text"
                              value={scoreNotes}
                              onChange={(e) => setScoreNotes(e.target.value)}
                              placeholder="Catatan penguji (opsional, mis. hafalan lancar 2 juz)..."
                              className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs"
                            />
                            <button
                              type="button"
                              disabled={savingScore}
                              onClick={() => void handleSaveGrade(a)}
                              className="px-4 py-1.5 rounded-lg bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                            >
                              {savingScore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                              Simpan Penilaian
                            </button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
