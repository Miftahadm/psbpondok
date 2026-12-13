import React, { useEffect, useMemo, useState } from 'react';
import {
  History,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck
} from 'lucide-react';
import { AuditLogEntry, StaffAccountPublic, StaffRole } from '../../types';
import {
  deleteStaffAccount,
  fetchAuditLogs,
  fetchStaffAccounts,
  saveStaffAccount
} from '../../services/psbApiService';

interface AdminStaffAuditTabProps {
  sessionRole: StaffRole;
  adminPassword: string;
  refreshSignal?: number;
}

const ROLE_LABELS: Record<StaffRole, string> = {
  admin_utama: 'Admin Utama',
  verifikator: 'Verifikator Berkas',
  bendahara: 'Bendahara Keuangan',
  penguji: 'Penguji Seleksi & Wawancara',
  pimpinan: 'Pimpinan Pondok (Hanya Baca)'
};

export const AdminStaffAuditTab: React.FC<AdminStaffAuditTabProps> = ({
  sessionRole,
  adminPassword,
  refreshSignal = 0
}) => {
  const isMainAdmin = sessionRole === 'admin_utama';

  const [staffList, setStaffList] = useState<StaffAccountPublic[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Upsert staff form
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState<StaffRole>('verifikator');
  const [pin, setPin] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [savingStaff, setSavingStaff] = useState(false);

  // Audit filter
  const [logSearch, setLogSearch] = useState('');
  const [logRoleFilter, setLogRoleFilter] = useState('ALL');

  const loadData = async () => {
    setLoading(true);
    try {
      const [logs, staff] = await Promise.all([
        fetchAuditLogs(adminPassword),
        isMainAdmin ? fetchStaffAccounts(adminPassword).catch(() => []) : Promise.resolve([])
      ]);
      setAuditLogs(logs);
      setStaffList(staff);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [sessionRole, refreshSignal]);

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMainAdmin) return;
    setSavingStaff(true);
    setNotice(null);
    try {
      const next = await saveStaffAccount(
        { username, fullName, role, pin, isActive },
        adminPassword
      );
      setStaffList(next);
      setUsername('');
      setFullName('');
      setPin('');
      setNotice('Akun staf panitia berhasil disimpan (PIN tersimpan terenkripsi hash).');
      void fetchAuditLogs(adminPassword).then(setAuditLogs);
    } catch (err: any) {
      setNotice(err?.message || 'Gagal menyimpan akun staf.');
    } finally {
      setSavingStaff(false);
    }
  };

  const handleDeleteStaff = async (id: string) => {
    if (!isMainAdmin) return;
    try {
      const next = await deleteStaffAccount(id, adminPassword);
      setStaffList(next);
      setNotice('Akun staf panitia telah dihapus.');
      void fetchAuditLogs(adminPassword).then(setAuditLogs);
    } catch (err: any) {
      setNotice(err?.message || 'Gagal menghapus akun staf.');
    }
  };

  const filteredLogs = useMemo(() => {
    return auditLogs.filter((l) => {
      if (logRoleFilter !== 'ALL' && l.actorRole !== logRoleFilter) return false;
      if (logSearch.trim()) {
        const q = logSearch.toLowerCase();
        const blob = `${l.actorName} ${l.action} ${l.target || ''} ${l.details || ''}`.toLowerCase();
        return blob.includes(q);
      }
      return true;
    });
  }, [auditLogs, logRoleFilter, logSearch]);

  return (
    <div className="p-6 max-h-[72vh] overflow-y-auto space-y-6 bg-[#F6F5F0]/50">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
        <div>
          <h4 className="text-base font-bold text-[#0B4F32] flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#C59B27]" />
            {isMainAdmin ? 'Manajemen Akun Panitia (RBAC) & Audit Log' : 'Audit Log Aktivitas Panitia'}
          </h4>
          <p className="text-xs text-stone-600">
            {isMainAdmin
              ? 'Kelola akun staf Verifikator, Bendahara, Penguji, dan Pimpinan beserta rekaman jejak aktivitas real-time.'
              : 'Pantau seluruh catatan aktivitas panitia PSB secara transparan (mode Pimpinan hanya-baca).'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          className="px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Segarkan Data
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-[#0B4F32]">
          {notice}
        </div>
      )}

      {/* Staff Management (Admin Utama only) */}
      {isMainAdmin && (
        <div className="p-4 rounded-xl bg-white border border-stone-200 space-y-4">
          <h5 className="text-sm font-bold text-[#0B4F32] flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#C59B27]" />
            Tambah / Perbarui Akun Staf Panitia PSB
          </h5>

          <form onSubmit={handleSaveStaff} className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-end text-xs">
            <div>
              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                Username Login *
              </label>
              <input
                type="text"
                required
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="mis. bendahara1"
                className="w-full px-3 py-2 rounded-lg border border-stone-300"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                Nama Lengkap Staf *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Ust. Ahmad / Bendahara"
                className="w-full px-3 py-2 rounded-lg border border-stone-300"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                Peran / Role
              </label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as StaffRole)}
                className="w-full px-3 py-2 rounded-lg border border-stone-300 bg-white font-semibold"
              >
                <option value="verifikator">Verifikator Berkas</option>
                <option value="bendahara">Bendahara Keuangan</option>
                <option value="penguji">Penguji Seleksi</option>
                <option value="pimpinan">Pimpinan (Monitoring)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-stone-700 mb-1">
                PIN / Password (Min. 4) *
              </label>
              <input
                type="password"
                required
                minLength={4}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••"
                className="w-full px-3 py-2 rounded-lg border border-stone-300"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 font-semibold text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="accent-[#0B4F32]"
                />
                <span>Aktif</span>
              </label>
              <button
                type="submit"
                disabled={savingStaff}
                className="px-3.5 py-2 rounded-lg bg-[#0B4F32] hover:bg-[#083B25] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {savingStaff ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5 text-[#E5C158]" />}
                Simpan Staf
              </button>
            </div>
          </form>

          {staffList.length > 0 ? (
            <div className="overflow-x-auto border border-stone-200 rounded-xl">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-stone-100 text-stone-700 border-b border-stone-200">
                    <th className="p-2.5 font-bold">Username</th>
                    <th className="p-2.5 font-bold">Nama Lengkap</th>
                    <th className="p-2.5 font-bold">Peran</th>
                    <th className="p-2.5 font-bold">Status</th>
                    <th className="p-2.5 font-bold">Login Terakhir</th>
                    <th className="p-2.5 font-bold text-center">Hapus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {staffList.map((s) => (
                    <tr key={s.id}>
                      <td className="p-2.5 font-mono font-bold text-[#0B4F32]">{s.username}</td>
                      <td className="p-2.5 font-semibold text-stone-900">{s.fullName}</td>
                      <td className="p-2.5">{ROLE_LABELS[s.role] || s.role}</td>
                      <td className="p-2.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            s.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-600'
                          }`}
                        >
                          {s.isActive ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="p-2.5 text-[11px] text-stone-500 font-mono-tabular">
                        {s.lastLoginAt
                          ? new Date(s.lastLoginAt).toLocaleString('id-ID')
                          : 'Belum pernah login'}
                      </td>
                      <td className="p-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => void handleDeleteStaff(s.id)}
                          className="p-1 rounded text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Hapus akun staf"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-xs text-stone-500">
              Belum ada akun staf tambahan. Gunakan form di atas untuk menambahkan staf Verifikator, Bendahara, Penguji, atau Pimpinan.
            </p>
          )}
        </div>
      )}

      {/* Audit Log Timeline */}
      <div className="p-4 rounded-xl bg-white border border-stone-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h5 className="text-sm font-bold text-[#0B4F32] flex items-center gap-2">
            <History className="w-4 h-4 text-[#C59B27]" />
            Audit Log Aktivitas Panitia &amp; Sistem ({filteredLogs.length})
          </h5>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Cari aktor, aksi, no. reg..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-stone-300"
              />
            </div>
            <select
              value={logRoleFilter}
              onChange={(e) => setLogRoleFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white font-semibold"
            >
              <option value="ALL">Semua Peran</option>
              <option value="admin_utama">Admin Utama</option>
              <option value="verifikator">Verifikator</option>
              <option value="bendahara">Bendahara</option>
              <option value="penguji">Penguji</option>
              <option value="public">Publik (Pendaftar)</option>
            </select>
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="py-8 text-center text-xs text-stone-500">
            Belum ada catatan aktivitas yang tercatat.
          </div>
        ) : (
          <div className="max-h-80 overflow-y-auto divide-y divide-stone-100 border border-stone-200 rounded-xl">
            {filteredLogs.slice(0, 100).map((entry) => (
              <div key={entry.id} className="p-3 text-xs flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-bold text-stone-900">{entry.actorName}</span>
                    <span className="px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 text-[10px] font-bold uppercase">
                      {entry.actorRole}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-[#0B4F32] border border-emerald-200 font-mono text-[10px] font-bold">
                      {entry.action}
                    </span>
                    {entry.target && (
                      <span className="font-mono font-bold text-[#9A7409] text-[11px]">
                        [{entry.target}]
                      </span>
                    )}
                  </div>
                  {entry.details && <p className="text-stone-600">{entry.details}</p>}
                </div>
                <span className="text-[11px] font-mono-tabular text-stone-400 shrink-0">
                  {new Date(entry.createdAt).toLocaleString('id-ID')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
