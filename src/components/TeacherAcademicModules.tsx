import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileDown,
  GraduationCap,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users
} from 'lucide-react';
import {
  AcademicOverviewPayload,
  ActiveStudentRecord,
  AttendanceRecord,
  AttendanceStatus,
  PSBConfig,
  TahfizhLogRecord,
  TeacherAccountPublic,
  TeachingScheduleItem
} from '../types';
import {
  deleteTahfizhLog,
  deleteTeacherAccount,
  deleteTeachingSchedule,
  fetchAcademicOverview,
  fetchTeachersList,
  saveAcademicGrade,
  saveAttendanceBatch,
  saveTahfizhLog,
  saveTeacherAccount,
  saveTeachingSchedule,
  syncGraduatesToMaster,
  updateActiveStudent
} from '../services/psbApiService';
import { downloadAcademicReportPdf } from '../services/documentGeneratorService';

export type GuruModuleTab =
  | 'guru_induk'
  | 'guru_presensi'
  | 'guru_jadwal'
  | 'guru_rapor'
  | 'guru_tahfizh'
  | 'guru_akun';

interface TeacherAcademicModulesProps {
  activeSubTab: GuruModuleTab;
  staffRole: 'admin' | 'teacher';
  teacherProfile: TeacherAccountPublic | null;
  adminPassword?: string;
  config: PSBConfig;
}

function getWitaDateToday(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Makassar' }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export const TeacherAcademicModules: React.FC<TeacherAcademicModulesProps> = ({
  activeSubTab,
  staffRole,
  teacherProfile,
  adminPassword,
  config
}) => {
  const [overview, setOverview] = useState<AcademicOverviewPayload>({
    students: [],
    attendance: [],
    schedules: [],
    grades: [],
    tahfizhLogs: [],
    classes: [
      'I-A SD Putra',
      'I-B SD Putri',
      'VII-A SMP Putra',
      'VII-B SMP Putri',
      'X-A SMA Putra',
      'X-B SMA Putri'
    ]
  });
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Induk Santri filter state
  const [indukSearch, setIndukSearch] = useState('');
  const [indukClassFilter, setIndukClassFilter] = useState('ALL');
  const [syncingMaster, setSyncingMaster] = useState(false);

  // Presensi state
  const [attDate, setAttDate] = useState(getWitaDateToday());
  const [attSession, setAttSession] = useState<AttendanceRecord['sessionName']>('KBM Pagi');
  const [attClass, setAttClass] = useState('ALL');
  const [attDraft, setAttDraft] = useState<
    Record<string, { status: AttendanceStatus; notes: string }>
  >({});
  const [savingAtt, setSavingAtt] = useState(false);

  // Jadwal Mengajar state
  const [schedDayFilter, setSchedDayFilter] = useState<string>('ALL');
  const [schedForm, setSchedForm] = useState({
    day: 'Senin' as TeachingScheduleItem['day'],
    timeSlot: '07:30 - 09:00',
    subject: '',
    className: 'VII-A SMP Putra',
    teacherName: teacherProfile?.fullName || '',
    room: 'Ruang Kelas 7A'
  });
  const [savingSched, setSavingSched] = useState(false);

  // Rapor Akademik state
  const [raporSemester, setRaporSemester] = useState('Ganjil 2027/2028');
  const [raporStudentId, setRaporStudentId] = useState('');
  const [raporSubject, setRaporSubject] = useState('Tahfidzul Qur’an');
  const [raporTask, setRaporTask] = useState<number>(88);
  const [raporMid, setRaporMid] = useState<number>(86);
  const [raporFinal, setRaporFinal] = useState<number>(90);
  const [raporNotes, setRaporNotes] = useState('Sangat baik dan tekun dalam pembelajaran');
  const [savingGrade, setSavingGrade] = useState(false);
  const [downloadingRapor, setDownloadingRapor] = useState(false);

  // Mutaba'ah Tahfizh state
  const [tahfizhStudentId, setTahfizhStudentId] = useState('');
  const [tahfizhDate, setTahfizhDate] = useState(getWitaDateToday());
  const [tahfizhCategory, setTahfizhCategory] =
    useState<TahfizhLogRecord['category']>('Ziyadah (Hafalan Baru)');
  const [tahfizhJuz, setTahfizhJuz] = useState<number>(30);
  const [tahfizhSurah, setTahfizhSurah] = useState("An-Naba' : 1 - 20");
  const [tahfizhFluency, setTahfizhFluency] =
    useState<TahfizhLogRecord['fluencyGrade']>('Jayyid Jiddan');
  const [tahfizhTajwid, setTahfizhTajwid] = useState<number>(90);
  const [tahfizhNotes, setTahfizhNotes] = useState('');
  const [savingTahfizh, setSavingTahfizh] = useState(false);

  // Admin: Teacher Accounts CRUD
  const [teachers, setTeachers] = useState<TeacherAccountPublic[]>([]);
  const [teacherForm, setTeacherForm] = useState({
    id: '',
    username: '',
    fullName: '',
    subjectSpecialty: 'Tahfizh & Diniyah',
    homeroomClass: '',
    password: ''
  });
  const [savingTeacher, setSavingTeacher] = useState(false);

  const showSuccess = (msg: string) => {
    setNotice(msg);
    setErrorMsg(null);
    setTimeout(() => setNotice(null), 4000);
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchAcademicOverview();
      setOverview(data);
      if (data.students.length > 0) {
        if (!raporStudentId) setRaporStudentId(data.students[0].id);
        if (!tahfizhStudentId) setTahfizhStudentId(data.students[0].id);
      }
      if (staffRole === 'admin') {
        const tList = await fetchTeachersList(adminPassword);
        setTeachers(tList);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memuat data akademik.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [activeSubTab]);

  // Hydrate attendance draft when date / session / students change
  useEffect(() => {
    const nextDraft: Record<string, { status: AttendanceStatus; notes: string }> = {};
    overview.students.forEach((st) => {
      const existing = overview.attendance.find(
        (a) => a.date === attDate && a.sessionName === attSession && a.studentId === st.id
      );
      nextDraft[st.id] = {
        status: existing?.status || 'Hadir',
        notes: existing?.notes || ''
      };
    });
    setAttDraft(nextDraft);
  }, [attDate, attSession, overview.students, overview.attendance]);

  const filteredIndukStudents = useMemo(() => {
    const q = indukSearch.trim().toLowerCase();
    return overview.students.filter((st) => {
      const matchesClass = indukClassFilter === 'ALL' || st.className === indukClassFilter;
      const matchesQuery =
        !q ||
        st.fullName.toLowerCase().includes(q) ||
        st.nis.toLowerCase().includes(q) ||
        st.registrationNumber.toLowerCase().includes(q) ||
        st.halaqahName.toLowerCase().includes(q);
      return matchesClass && matchesQuery;
    });
  }, [overview.students, indukSearch, indukClassFilter]);

  const attStudents = useMemo(() => {
    return overview.students.filter((st) => attClass === 'ALL' || st.className === attClass);
  }, [overview.students, attClass]);

  const handleSyncGraduates = async () => {
    setSyncingMaster(true);
    try {
      const res = await syncGraduatesToMaster();
      setOverview((prev) => ({ ...prev, students: res.students }));
      showSuccess(
        `Sinkronisasi selesai: ${res.syncedCount} santri baru berstatus "Lulus Seleksi" masuk ke Data Induk Santri Aktif (${res.students.length} total santri).`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal melakukan sinkronisasi santri lulus.');
    } finally {
      setSyncingMaster(false);
    }
  };

  const handleUpdateMasterStudent = async (
    studentId: string,
    patch: Partial<ActiveStudentRecord>
  ) => {
    try {
      const updated = await updateActiveStudent(studentId, patch);
      setOverview((prev) => ({
        ...prev,
        students: prev.students.map((s) => (s.id === studentId ? updated : s))
      }));
      showSuccess(`Data induk ${updated.fullName} berhasil diperbarui.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal memperbarui kelas/halaqah santri.');
    }
  };

  const handleSaveAttendance = async () => {
    if (attStudents.length === 0) return;
    setSavingAtt(true);
    try {
      const payload = attStudents.map((st) => ({
        date: attDate,
        sessionName: attSession,
        className: st.className,
        studentId: st.id,
        studentName: st.fullName,
        status: attDraft[st.id]?.status || 'Hadir',
        notes: attDraft[st.id]?.notes || ''
      }));
      const updatedAttendance = await saveAttendanceBatch(payload);
      setOverview((prev) => ({ ...prev, attendance: updatedAttendance }));
      showSuccess(`Presensi ${attSession} tanggal ${attDate} berhasil disimpan (${payload.length} santri).`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan presensi.');
    } finally {
      setSavingAtt(false);
    }
  };

  const handleAddSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedForm.subject.trim()) return;
    setSavingSched(true);
    try {
      const nextSchedules = await saveTeachingSchedule({
        ...schedForm,
        teacherName: schedForm.teacherName || teacherProfile?.fullName || 'Ustadz/Ustadzah'
      });
      setOverview((prev) => ({ ...prev, schedules: nextSchedules }));
      setSchedForm((prev) => ({ ...prev, subject: '' }));
      showSuccess('Jadwal mengajar berhasil ditambahkan.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan jadwal mengajar.');
    } finally {
      setSavingSched(false);
    }
  };

  const handleDeleteSchedule = async (id: string) => {
    try {
      await deleteTeachingSchedule(id);
      setOverview((prev) => ({
        ...prev,
        schedules: prev.schedules.filter((s) => s.id !== id)
      }));
      showSuccess('Jadwal mengajar dihapus.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menghapus jadwal.');
    }
  };

  const handleSaveGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    const st = overview.students.find((s) => s.id === raporStudentId);
    if (!st) {
      setErrorMsg('Pilih santri terlebih dahulu.');
      return;
    }
    setSavingGrade(true);
    try {
      const nextGrades = await saveAcademicGrade({
        semester: raporSemester,
        studentId: st.id,
        studentName: st.fullName,
        className: st.className,
        subject: raporSubject,
        taskScore: raporTask,
        midtermScore: raporMid,
        finalScore: raporFinal,
        teacherNotes: raporNotes
      });
      setOverview((prev) => ({ ...prev, grades: nextGrades }));
      showSuccess(`Nilai rapor ${raporSubject} untuk ${st.fullName} berhasil disimpan.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan nilai rapor.');
    } finally {
      setSavingGrade(false);
    }
  };

  const handleDownloadRaporPdf = async () => {
    const st = overview.students.find((s) => s.id === raporStudentId);
    if (!st) return;
    setDownloadingRapor(true);
    try {
      await downloadAcademicReportPdf(
        st,
        overview.grades,
        overview.tahfizhLogs,
        raporSemester,
        config
      );
    } finally {
      setDownloadingRapor(false);
    }
  };

  const handleSaveTahfizh = async (e: React.FormEvent) => {
    e.preventDefault();
    const st = overview.students.find((s) => s.id === tahfizhStudentId);
    if (!st) {
      setErrorMsg('Pilih santri terlebih dahulu.');
      return;
    }
    setSavingTahfizh(true);
    try {
      const nextLogs = await saveTahfizhLog({
        date: tahfizhDate,
        studentId: st.id,
        studentName: st.fullName,
        halaqahName: st.halaqahName,
        category: tahfizhCategory,
        juzNumber: tahfizhJuz,
        surahAndVerses: tahfizhSurah,
        fluencyGrade: tahfizhFluency,
        tajwidScore: tahfizhTajwid,
        teacherNotes: tahfizhNotes
      });
      setOverview((prev) => ({ ...prev, tahfizhLogs: nextLogs }));
      setTahfizhNotes('');
      showSuccess(`Setoran ${tahfizhCategory} untuk ${st.fullName} berhasil dicatat.`);
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal mencatat mutaba'ah tahfizh.");
    } finally {
      setSavingTahfizh(false);
    }
  };

  const handleDeleteTahfizh = async (id: string) => {
    try {
      await deleteTahfizhLog(id);
      setOverview((prev) => ({
        ...prev,
        tahfizhLogs: prev.tahfizhLogs.filter((t) => t.id !== id)
      }));
    } catch {
      // ignore
    }
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingTeacher(true);
    try {
      const saved = await saveTeacherAccount(
        {
          id: teacherForm.id || undefined,
          username: teacherForm.username,
          fullName: teacherForm.fullName,
          subjectSpecialty: teacherForm.subjectSpecialty,
          homeroomClass: teacherForm.homeroomClass,
          password: teacherForm.password || undefined
        },
        adminPassword
      );
      setTeachers((prev) => {
        const exists = prev.some((t) => t.id === saved.id);
        return exists ? prev.map((t) => (t.id === saved.id ? saved : t)) : [saved, ...prev];
      });
      setTeacherForm({
        id: '',
        username: '',
        fullName: '',
        subjectSpecialty: 'Tahfizh & Diniyah',
        homeroomClass: '',
        password: ''
      });
      showSuccess(`Akun Guru ${saved.fullName} berhasil disimpan.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menyimpan akun guru.');
    } finally {
      setSavingTeacher(false);
    }
  };

  const handleRemoveTeacher = async (id: string) => {
    try {
      await deleteTeacherAccount(id, adminPassword);
      setTeachers((prev) => prev.filter((t) => t.id !== id));
      showSuccess('Akun guru dihapus.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Gagal menghapus akun guru.');
    }
  };

  const selectedRaporStudent = overview.students.find((s) => s.id === raporStudentId);
  const selectedRaporGrades = overview.grades.filter(
    (g) => g.studentId === raporStudentId && g.semester === raporSemester
  );

  return (
    <div className="p-6 max-h-[72vh] overflow-y-auto space-y-5">
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {loading && (
        <div className="flex items-center gap-2 text-xs text-gray-500">
          <Loader2 className="w-4 h-4 animate-spin text-[#0B4F32]" />
          <span>Menyelaraskan data akademik santri aktif...</span>
        </div>
      )}

      {/* SUBTAB 1: DATA INDUK SANTRI AKTIF (INTEGRASI OTOMATIS SANTRI LULUS) */}
      {activeSubTab === 'guru_induk' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-50/60 border border-emerald-200 p-4 rounded-2xl">
            <div>
              <h4 className="text-sm font-bold text-[#06301E] flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#0B4F32]" />
                Integrasi Data Induk Santri & Penempatan Kelas Aktif
              </h4>
              <p className="text-xs text-gray-600 mt-0.5">
                Setiap pendaftar PSB berstatus <strong>Lulus Seleksi</strong> otomatis masuk ke
                daftar santri aktif untuk dikelola kelas, kamar asrama, dan halaqah tahfizhnya oleh
                para Guru / Ustadz.
              </p>
            </div>
            <button
              type="button"
              disabled={syncingMaster}
              onClick={handleSyncGraduates}
              className="px-3.5 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              {syncingMaster ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5 text-[#E5C158]" />
              )}
              Sinkronisasi Otomatis Santri Lulus
            </button>
          </div>

          <div className="flex flex-wrap gap-3 items-center">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={indukSearch}
                onChange={(e) => setIndukSearch(e.target.value)}
                placeholder="Cari NIS, No. PSB, Nama Santri, atau Halaqah..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-300 text-xs"
              />
            </div>
            <select
              value={indukClassFilter}
              onChange={(e) => setIndukClassFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-gray-300 text-xs font-semibold bg-white"
            >
              <option value="ALL">Semua Kelas ({overview.students.length})</option>
              {overview.classes.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          {filteredIndukStudents.length === 0 ? (
            <div className="py-10 text-center text-xs text-gray-500 border border-dashed border-gray-300 rounded-2xl">
              Belum ada santri aktif di Data Induk. Ubah status pendaftar menjadi &ldquo;Lulus
              Seleksi&rdquo; di menu Data Santri atau klik Sinkronisasi Otomatis.
            </div>
          ) : (
            <div className="overflow-x-auto border border-gray-200 rounded-xl">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0B4F32] text-white">
                    <th className="p-3 font-bold">NIS & No. PSB</th>
                    <th className="p-3 font-bold">Nama Santri & Wali</th>
                    <th className="p-3 font-bold">Kelas Aktif</th>
                    <th className="p-3 font-bold">Asrama / Kamar</th>
                    <th className="p-3 font-bold">Halaqah Tahfizh</th>
                    <th className="p-3 font-bold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {filteredIndukStudents.map((st) => (
                    <tr key={st.id} className="hover:bg-gray-50">
                      <td className="p-3">
                        <div className="font-mono font-bold text-[#0B4F32]">{st.nis}</div>
                        <div className="text-[10px] text-gray-500 font-mono">
                          {st.registrationNumber}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-gray-900">{st.fullName}</div>
                        <div className="text-[11px] text-gray-500">
                          {st.level} ({st.gender}) · Wali: {st.parentName}
                        </div>
                      </td>
                      <td className="p-3">
                        <select
                          value={st.className}
                          onChange={(e) =>
                            handleUpdateMasterStudent(st.id, { className: e.target.value })
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold bg-white"
                        >
                          {overview.classes.map((cls) => (
                            <option key={cls} value={cls}>
                              {cls}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-3">
                        <input
                          type="text"
                          defaultValue={st.dormitoryRoom}
                          onBlur={(e) => {
                            if (e.target.value !== st.dormitoryRoom) {
                              handleUpdateMasterStudent(st.id, { dormitoryRoom: e.target.value });
                            }
                          }}
                          className="w-36 px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs bg-white"
                        />
                      </td>
                      <td className="p-3">
                        <input
                          type="text"
                          defaultValue={st.halaqahName}
                          onBlur={(e) => {
                            if (e.target.value !== st.halaqahName) {
                              handleUpdateMasterStudent(st.id, { halaqahName: e.target.value });
                            }
                          }}
                          className="w-40 px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs bg-white"
                        />
                      </td>
                      <td className="p-3">
                        <select
                          value={st.status}
                          onChange={(e) =>
                            handleUpdateMasterStudent(st.id, {
                              status: e.target.value as ActiveStudentRecord['status']
                            })
                          }
                          className="px-2 py-1 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 font-bold text-xs"
                        >
                          <option value="Aktif">Aktif</option>
                          <option value="Cuti">Cuti</option>
                          <option value="Mutasi">Mutasi</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 2: PRESENSI HARIAN SANTRI */}
      {activeSubTab === 'guru_presensi' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3 bg-gray-50 p-4 rounded-2xl border border-gray-200">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1 min-w-[280px]">
              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">
                  Tanggal Presensi (WITA)
                </label>
                <input
                  type="date"
                  value={attDate}
                  onChange={(e) => setAttDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">
                  Sesi Kegiatan
                </label>
                <select
                  value={attSession}
                  onChange={(e) =>
                    setAttSession(e.target.value as AttendanceRecord['sessionName'])
                  }
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-semibold bg-white"
                >
                  <option value="KBM Pagi">KBM Pagi</option>
                  <option value="Halaqah Tahfizh">Halaqah Tahfizh</option>
                  <option value="KBM Siang">KBM Siang</option>
                  <option value="Sholat Berjamaah">Sholat Berjamaah</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">
                  Filter Kelas
                </label>
                <select
                  value={attClass}
                  onChange={(e) => setAttClass(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-semibold bg-white"
                >
                  <option value="ALL">Semua Kelas</option>
                  {overview.classes.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              disabled={savingAtt || attStudents.length === 0}
              onClick={handleSaveAttendance}
              className="px-4 py-2.5 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              {savingAtt ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <UserCheck className="w-4 h-4 text-[#E5C158]" />
              )}
              Simpan Presensi ({attStudents.length} Santri)
            </button>
          </div>

          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0B4F32] text-white">
                  <th className="p-3 font-bold">NIS</th>
                  <th className="p-3 font-bold">Nama Santri</th>
                  <th className="p-3 font-bold">Kelas</th>
                  <th className="p-3 font-bold">Status Kehadiran</th>
                  <th className="p-3 font-bold">Keterangan / Catatan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {attStudents.map((st) => {
                  const row = attDraft[st.id] || { status: 'Hadir' as AttendanceStatus, notes: '' };
                  return (
                    <tr key={st.id} className="hover:bg-gray-50">
                      <td className="p-3 font-mono font-bold text-[#0B4F32]">{st.nis}</td>
                      <td className="p-3 font-bold text-gray-900">{st.fullName}</td>
                      <td className="p-3">{st.className}</td>
                      <td className="p-3">
                        <div className="flex flex-wrap gap-1">
                          {(['Hadir', 'Izin', 'Sakit', 'Alpha'] as AttendanceStatus[]).map(
                            (statusOpt) => (
                              <button
                                key={statusOpt}
                                type="button"
                                onClick={() =>
                                  setAttDraft((prev) => ({
                                    ...prev,
                                    [st.id]: { ...row, status: statusOpt }
                                  }))
                                }
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                                  row.status === statusOpt
                                    ? statusOpt === 'Hadir'
                                      ? 'bg-emerald-700 text-white border-emerald-800'
                                      : statusOpt === 'Alpha'
                                      ? 'bg-red-600 text-white border-red-700'
                                      : 'bg-amber-500 text-white border-amber-600'
                                    : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-100'
                                }`}
                              >
                                {statusOpt}
                              </button>
                            )
                          )}
                        </div>
                      </td>
                      <td className="p-3">
                        <input
                          type="text"
                          value={row.notes}
                          onChange={(e) =>
                            setAttDraft((prev) => ({
                              ...prev,
                              [st.id]: { ...row, notes: e.target.value }
                            }))
                          }
                          placeholder="Catatan ustadz (opsional)..."
                          className="w-full min-w-[160px] px-2.5 py-1.5 rounded-lg border border-gray-300 text-xs"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 3: JADWAL MENGAJAR GURU */}
      {activeSubTab === 'guru_jadwal' && (
        <div className="space-y-4">
          <form
            onSubmit={handleAddSchedule}
            className="p-4 rounded-2xl bg-gray-50 border border-gray-200 grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end"
          >
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Hari</label>
              <select
                value={schedForm.day}
                onChange={(e) =>
                  setSchedForm({
                    ...schedForm,
                    day: e.target.value as TeachingScheduleItem['day']
                  })
                }
                className="w-full px-2.5 py-2 rounded-xl border border-gray-300 text-xs bg-white font-semibold"
              >
                {(['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'] as const).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Jam</label>
              <input
                type="text"
                required
                value={schedForm.timeSlot}
                onChange={(e) => setSchedForm({ ...schedForm, timeSlot: e.target.value })}
                placeholder="07:30 - 09:00"
                className="w-full px-2.5 py-2 rounded-xl border border-gray-300 text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                Mata Pelajaran / Kitab
              </label>
              <input
                type="text"
                required
                value={schedForm.subject}
                onChange={(e) => setSchedForm({ ...schedForm, subject: e.target.value })}
                placeholder="Tahfizh / Fiqih / Matematika"
                className="w-full px-2.5 py-2 rounded-xl border border-gray-300 text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Kelas</label>
              <select
                value={schedForm.className}
                onChange={(e) => setSchedForm({ ...schedForm, className: e.target.value })}
                className="w-full px-2.5 py-2 rounded-xl border border-gray-300 text-xs bg-white"
              >
                {overview.classes.map((cls) => (
                  <option key={cls} value={cls}>
                    {cls}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                Guru & Ruangan
              </label>
              <input
                type="text"
                value={schedForm.teacherName}
                onChange={(e) => setSchedForm({ ...schedForm, teacherName: e.target.value })}
                placeholder="Nama Ustadz / Ruang"
                className="w-full px-2.5 py-2 rounded-xl border border-gray-300 text-xs bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={savingSched}
              className="px-3.5 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {savingSched ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              Tambah Jadwal
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-1.5">
            {['ALL', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setSchedDayFilter(d)}
                className={`px-3 py-1 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  schedDayFilter === d
                    ? 'bg-[#0B4F32] text-white border-[#0B4F32]'
                    : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-100'
                }`}
              >
                {d === 'ALL' ? 'Semua Hari' : d}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {overview.schedules
              .filter((s) => schedDayFilter === 'ALL' || s.day === schedDayFilter)
              .map((s) => (
                <div
                  key={s.id}
                  className="p-4 rounded-xl border border-gray-200 bg-white flex items-start justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#0B4F32] text-[#E5C158] text-[10px] font-extrabold">
                        {s.day} · {s.timeSlot}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                        {s.className}
                      </span>
                    </div>
                    <div className="font-bold text-sm text-gray-900">{s.subject}</div>
                    <div className="text-xs text-gray-500">
                      Pengampu: {s.teacherName} · {s.room}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteSchedule(s.id)}
                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition"
                    title="Hapus Jadwal"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* SUBTAB 4: RAPOR AKADEMIK & UNDUH PDF RAPOR */}
      {activeSubTab === 'guru_rapor' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-50/60 p-4 rounded-2xl border border-emerald-200">
            <div className="flex flex-wrap gap-3 items-center flex-1">
              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">
                  Pilih Santri Aktif
                </label>
                <select
                  value={raporStudentId}
                  onChange={(e) => setRaporStudentId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-gray-300 text-xs font-bold bg-white min-w-[230px]"
                >
                  {overview.students.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.nis} — {st.fullName} ({st.className})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-gray-700 mb-1">Semester</label>
                <select
                  value={raporSemester}
                  onChange={(e) => setRaporSemester(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-gray-300 text-xs font-bold bg-white"
                >
                  <option value="Ganjil 2027/2028">Ganjil 2027/2028</option>
                  <option value="Genap 2027/2028">Genap 2027/2028</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              disabled={!selectedRaporStudent || downloadingRapor}
              onClick={handleDownloadRaporPdf}
              className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition cursor-pointer"
            >
              {downloadingRapor ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileDown className="w-4 h-4" />
              )}
              Unduh PDF Rapor Santri
            </button>
          </div>

          <form
            onSubmit={handleSaveGrade}
            className="p-4 rounded-2xl bg-gray-50 border border-gray-200 grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end"
          >
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                Mata Pelajaran
              </label>
              <input
                type="text"
                required
                value={raporSubject}
                onChange={(e) => setRaporSubject(e.target.value)}
                placeholder="Contoh: Tahfidzul Qur’an / Bahasa Arab"
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Tugas (30%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={raporTask}
                onChange={(e) => setRaporTask(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white text-center font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">UTS (30%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={raporMid}
                onChange={(e) => setRaporMid(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white text-center font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">UAS (40%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={raporFinal}
                onChange={(e) => setRaporFinal(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white text-center font-bold"
              />
            </div>
            <button
              type="submit"
              disabled={savingGrade}
              className="px-3.5 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {savingGrade ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Simpan Nilai
            </button>
            <div className="sm:col-span-6">
              <input
                type="text"
                value={raporNotes}
                onChange={(e) => setRaporNotes(e.target.value)}
                placeholder="Catatan perkembangan akademik dari Ustadz/Wali Kelas..."
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white"
              />
            </div>
          </form>

          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0B4F32] text-white">
                  <th className="p-3 font-bold">Mata Pelajaran</th>
                  <th className="p-3 font-bold text-center">Tugas</th>
                  <th className="p-3 font-bold text-center">UTS</th>
                  <th className="p-3 font-bold text-center">UAS</th>
                  <th className="p-3 font-bold text-center">Rata-rata</th>
                  <th className="p-3 font-bold text-center">Predikat</th>
                  <th className="p-3 font-bold">Catatan Ustadz</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {selectedRaporGrades.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-gray-500">
                      Belum ada nilai yang diinput untuk santri & semester ini.
                    </td>
                  </tr>
                ) : (
                  selectedRaporGrades.map((g) => (
                    <tr key={g.id} className="hover:bg-gray-50">
                      <td className="p-3 font-bold text-gray-900">{g.subject}</td>
                      <td className="p-3 text-center">{g.taskScore}</td>
                      <td className="p-3 text-center">{g.midtermScore}</td>
                      <td className="p-3 text-center">{g.finalScore}</td>
                      <td className="p-3 text-center font-bold text-[#0B4F32]">{g.averageScore}</td>
                      <td className="p-3 text-center">
                        <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-extrabold">
                          {g.predicate}
                        </span>
                      </td>
                      <td className="p-3 text-gray-600">{g.teacherNotes || '-'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 5: MUTABA'AH TAHFIZHUL QUR'AN */}
      {activeSubTab === 'guru_tahfizh' && (
        <div className="space-y-4">
          <form
            onSubmit={handleSaveTahfizh}
            className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200 grid grid-cols-1 sm:grid-cols-6 gap-3 items-end"
          >
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Santri</label>
              <select
                value={tahfizhStudentId}
                onChange={(e) => setTahfizhStudentId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs font-bold bg-white"
              >
                {overview.students.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.nis} — {st.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Tanggal</label>
              <input
                type="date"
                value={tahfizhDate}
                onChange={(e) => setTahfizhDate(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Jenis Setoran</label>
              <select
                value={tahfizhCategory}
                onChange={(e) =>
                  setTahfizhCategory(e.target.value as TahfizhLogRecord['category'])
                }
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white font-semibold"
              >
                <option value="Ziyadah (Hafalan Baru)">Ziyadah (Hafalan Baru)</option>
                <option value="Muraja'ah (Mengulang)">Muraja&apos;ah (Mengulang)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Juz</label>
              <input
                type="number"
                min={1}
                max={30}
                value={tahfizhJuz}
                onChange={(e) => setTahfizhJuz(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white text-center font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Tajwid (0-100)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={tahfizhTajwid}
                onChange={(e) => setTahfizhTajwid(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white text-center font-bold"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                Surah & Ayat Setoran *
              </label>
              <input
                type="text"
                required
                value={tahfizhSurah}
                onChange={(e) => setTahfizhSurah(e.target.value)}
                placeholder="Contoh: Al-Mulk : 1 - 15"
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Kelancaran</label>
              <select
                value={tahfizhFluency}
                onChange={(e) =>
                  setTahfizhFluency(e.target.value as TahfizhLogRecord['fluencyGrade'])
                }
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white font-semibold"
              >
                <option value="Mumtaz">Mumtaz</option>
                <option value="Jayyid Jiddan">Jayyid Jiddan</option>
                <option value="Jayyid">Jayyid</option>
                <option value="Maqbul">Maqbul</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                Catatan Musyrif (Makhraj / Waqaf)
              </label>
              <input
                type="text"
                value={tahfizhNotes}
                onChange={(e) => setTahfizhNotes(e.target.value)}
                placeholder="Catatan perbaikan bacaan..."
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={savingTahfizh}
              className="px-3.5 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {savingTahfizh ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookOpen className="w-3.5 h-3.5 text-[#E5C158]" />}
              Catat Setoran
            </button>
          </form>

          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0B4F32] text-white">
                  <th className="p-3 font-bold">Tanggal</th>
                  <th className="p-3 font-bold">Santri & Halaqah</th>
                  <th className="p-3 font-bold">Kategori</th>
                  <th className="p-3 font-bold">Juz & Surah / Ayat</th>
                  <th className="p-3 font-bold">Kelancaran & Tajwid</th>
                  <th className="p-3 font-bold">Musyrif</th>
                  <th className="p-3 font-bold text-center">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {overview.tahfizhLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-gray-500">
                      Belum ada rekaman setoran hafalan santri.
                    </td>
                  </tr>
                ) : (
                  overview.tahfizhLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-gray-50">
                      <td className="p-3 font-mono">{log.date}</td>
                      <td className="p-3">
                        <div className="font-bold text-gray-900">{log.studentName}</div>
                        <div className="text-[11px] text-gray-500">{log.halaqahName}</div>
                      </td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
                          {log.category}
                        </span>
                      </td>
                      <td className="p-3 font-semibold text-[#0B4F32]">
                        Juz {log.juzNumber} — {log.surahAndVerses}
                      </td>
                      <td className="p-3">
                        <span className="font-bold text-emerald-700">{log.fluencyGrade}</span> · Tajwid:{' '}
                        {log.tajwidScore}
                      </td>
                      <td className="p-3 text-gray-600">{log.recordedBy}</td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteTahfizh(log.id)}
                          className="p-1 rounded-lg text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 6: ADMIN ONLY — KELOLA AKUN LOGIN GURU / USTADZ */}
      {activeSubTab === 'guru_akun' && staffRole === 'admin' && (
        <div className="space-y-4">
          <div className="bg-emerald-50/70 border border-emerald-200 p-4 rounded-2xl">
            <h4 className="text-sm font-bold text-[#06301E] flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-[#0B4F32]" />
              Manajemen Akun Login Khusus Guru / Ustadz & Musyrif
            </h4>
            <p className="text-xs text-gray-600 mt-0.5">
              Password guru dienkripsi aman menggunakan <strong>scrypt + salt acak</strong> di
              server. Akun Guru hanya memiliki akses ke modul Data Induk Santri, Presensi, Jadwal
              Mengajar, Rapor Akademik, dan Mutaba&apos;ah Tahfizh.
            </p>
          </div>

          <form
            onSubmit={handleSaveTeacher}
            className="p-4 rounded-2xl bg-gray-50 border border-gray-200 grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end"
          >
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Username *</label>
              <input
                type="text"
                required
                value={teacherForm.username}
                onChange={(e) => setTeacherForm({ ...teacherForm, username: e.target.value })}
                placeholder="ustadz.ahmad"
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                Nama Lengkap *
              </label>
              <input
                type="text"
                required
                value={teacherForm.fullName}
                onChange={(e) => setTeacherForm({ ...teacherForm, fullName: e.target.value })}
                placeholder="Ust. Ahmad Fauzi, Lc."
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                Bidang / Mapel
              </label>
              <input
                type="text"
                value={teacherForm.subjectSpecialty}
                onChange={(e) =>
                  setTeacherForm({ ...teacherForm, subjectSpecialty: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">Wali Kelas</label>
              <input
                type="text"
                value={teacherForm.homeroomClass}
                onChange={(e) => setTeacherForm({ ...teacherForm, homeroomClass: e.target.value })}
                placeholder="VII-A SMP Putra"
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-gray-700 mb-1">
                Password (min 6 char) *
              </label>
              <input
                type="password"
                required={!teacherForm.id}
                minLength={6}
                value={teacherForm.password}
                onChange={(e) => setTeacherForm({ ...teacherForm, password: e.target.value })}
                placeholder="••••••••"
                className="w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={savingTeacher}
              className="px-3.5 py-2 rounded-xl bg-[#0B4F32] hover:bg-[#083B25] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {savingTeacher ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Simpan Guru
            </button>
          </form>

          <div className="overflow-x-auto border border-gray-200 rounded-xl">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#0B4F32] text-white">
                  <th className="p-3 font-bold">Username</th>
                  <th className="p-3 font-bold">Nama Guru / Ustadz</th>
                  <th className="p-3 font-bold">Bidang / Mapel</th>
                  <th className="p-3 font-bold">Wali Kelas</th>
                  <th className="p-3 font-bold text-center">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {teachers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-gray-500">
                      Belum ada akun guru terdaftar. Tambahkan akun guru di atas atau aktivasi
                      melalui halaman Login Guru.
                    </td>
                  </tr>
                ) : (
                  teachers.map((t) => (
                    <tr key={t.id} className="hover:bg-gray-50">
                      <td className="p-3 font-mono font-bold text-[#0B4F32]">{t.username}</td>
                      <td className="p-3 font-bold text-gray-900">{t.fullName}</td>
                      <td className="p-3">{t.subjectSpecialty}</td>
                      <td className="p-3">{t.homeroomClass || '-'}</td>
                      <td className="p-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleRemoveTeacher(t.id)}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
