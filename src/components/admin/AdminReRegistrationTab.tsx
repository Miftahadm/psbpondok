import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  Save,
  Search,
  Shirt,
  Wallet
} from 'lucide-react';
import { SantriApplicant } from '../../types';
import { computeDefaultTotalFee, updateSantriApplicant } from '../../services/psbApiService';

interface AdminReRegistrationTabProps {
  applicants: SantriApplicant[];
  adminPassword: string;
  onApplicantUpdated: (app: SantriApplicant) => void;
  canVerifyFinance: boolean;
}

export const AdminReRegistrationTab: React.FC<AdminReRegistrationTabProps> = ({
  applicants,
  adminPassword,
  onApplicantUpdated,
  canVerifyFinance
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [savingId, setSavingId] = useState<string | null>(null);
  const [draftEdits, setDraftEdits] = useState<
    Record<
      string,
      {
        paidAmount: number;
        asramaRoom: string;
        notes: string;
        verifiedByBendahara: boolean;
      }
    >
  >({});
  const [notice, setNotice] = useState<string | null>(null);

  const graduatedApplicants = useMemo(
    () => applicants.filter((a) => a.graduationStatus === 'Lulus Seleksi'),
    [applicants]
  );

  const summary = useMemo(() => {
    let targetTotal = 0;
    let totalPaid = 0;
    let verifiedCount = 0;
    let lunasCount = 0;

    const uniformTally = {
      seragamHarian: new Map<string, number>(),
      olahraga: new Map<string, number>(),
      rompiSholat: new Map<string, number>(),
      peciOrKerudung: new Map<string, number>()
    };

    const bump = (map: Map<string, number>, val?: string) => {
      const key = String(val || '').trim();
      if (!key) return;
      map.set(key, (map.get(key) || 0) + 1);
    };

    graduatedApplicants.forEach((a) => {
      const fee = a.reRegistration?.totalFee || computeDefaultTotalFee(a.level);
      const paid = Number(a.reRegistration?.paidAmount) || 0;
      targetTotal += fee;
      totalPaid += paid;
      if (a.reRegistration?.verifiedByBendahara) verifiedCount++;
      if (a.reRegistration?.status === 'Lunas') lunasCount++;

      const u = a.reRegistration?.uniformSizes;
      if (u) {
        bump(uniformTally.seragamHarian, u.seragamHarian);
        bump(uniformTally.olahraga, u.olahraga);
        bump(uniformTally.rompiSholat, u.rompiSholat);
        bump(uniformTally.peciOrKerudung, u.peciOrKerudung || u.peciAtauKerudung);
      }
    });

    return {
      targetTotal,
      totalPaid,
      verifiedCount,
      lunasCount,
      uniformTally
    };
  }, [graduatedApplicants]);

  const filteredList = useMemo(() => {
    return graduatedApplicants.filter((a) => {
      const st = a.reRegistration?.status || 'Belum Bayar';
      if (statusFilter === 'VERIFIED' && !a.reRegistration?.verifiedByBendahara) return false;
      if (statusFilter === 'UNVERIFIED' && a.reRegistration?.verifiedByBendahara) return false;
      if (
        ['Belum Bayar', 'Cicilan', 'Lunas'].includes(statusFilter) &&
        st !== statusFilter
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          a.fullName.toLowerCase().includes(q) ||
          a.registrationNumber.toLowerCase().includes(q) ||
          (a.bsiVaNumber || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [graduatedApplicants, searchQuery, statusFilter]);

  const getDraft = (a: SantriApplicant) => {
    return (
      draftEdits[a.id] || {
        paidAmount: Number(a.reRegistration?.paidAmount) || 0,
        asramaRoom: a.reRegistration?.asramaRoom || '',
        notes: a.reRegistration?.notes || '',
        verifiedByBendahara: Boolean(a.reRegistration?.verifiedByBendahara)
      }
    );
  };

  const patchDraft = (
    id: string,
    a: SantriApplicant,
    patch: Partial<{
      paidAmount: number;
      asramaRoom: string;
      notes: string;
      verifiedByBendahara: boolean;
    }>
  ) => {
    const base = getDraft(a);
    setDraftEdits((prev) => ({
      ...prev,
      [id]: { ...base, ...patch }
    }));
  };

  const handleSaveReReg = async (a: SantriApplicant) => {
    if (!canVerifyFinance) return;
    setSavingId(a.id);
    setNotice(null);
    try {
      const d = getDraft(a);
      const totalFee = a.reRegistration?.totalFee || computeDefaultTotalFee(a.level);
      const computedStatus =
        d.paidAmount >= totalFee ? 'Lunas' : d.paidAmount > 0 ? 'Cicilan' : 'Belum Bayar';
      const updated = await updateSantriApplicant(
        a.id,
        {
          reRegistration: {
            ...(a.reRegistration || {}),
            totalFee,
            paidAmount: d.paidAmount,
            status: computedStatus,
            asramaRoom: d.asramaRoom,
            notes: d.notes,
            verifiedByBendahara: d.verifiedByBendahara
          },
          currentStage:
            d.verifiedByBendahara || computedStatus === 'Lunas'
              ? (Math.max(Number(a.currentStage) || 1, 5) as 1 | 2 | 3 | 4 | 5 | 6)
              : a.currentStage
        },
        adminPassword
      );
      onApplicantUpdated(updated);
      setNotice(
        `Data daftar ulang & asrama ${updated.fullName} berhasil disimpan (${computedStatus}).`
      );
    } catch (err: any) {
      setNotice(err?.message || 'Gagal menyimpan data daftar ulang.');
    } finally {
      setSavingId(null);
    }
  };

  const renderTallyPills = (map: Map<string, number>) => {
    const entries = Array.from(map.entries());
    if (entries.length === 0) {
      return <span className="text-[11px] text-stone-400">Belum ada input</span>;
    }
    return (
      <div className="flex flex-wrap gap-1.5 mt-1">
        {entries.map(([size, count]) => (
          <span
            key={size}
            className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[#0B4F32] text-[11px] font-bold font-mono-tabular"
          >
            {size}: {count}
          </span>
        ))}
      </div>
    );
  };

  return (
    <div className="p-6 max-h-[72vh] overflow-y-auto space-y-6 bg-[#F6F5F0]/50">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
        <div>
          <h4 className="text-base font-bold text-[#0B4F32] flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[#C59B27]" />
            Daftar Ulang, Cicilan Biaya, Asrama &amp; Rekap Seragam
          </h4>
          <p className="text-xs text-stone-600">
            Kelola pelunasan santri Lulus Seleksi (MTs Rp 9.000.000 · MA Rp 9.500.000 · SD Rp 8.500.000), penempatan kamar asrama, dan rekap ukuran seragam.
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-xl bg-white border border-stone-200">
          <div className="text-[11px] font-bold text-stone-500">Target Biaya Lulus Seleksi</div>
          <div className="text-lg font-extrabold font-mono-tabular text-stone-900 mt-1">
            Rp {summary.targetTotal.toLocaleString('id-ID')}
          </div>
          <div className="text-[11px] text-stone-500 font-mono-tabular">
            {graduatedApplicants.length} santri lulus
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white border border-stone-200">
          <div className="text-[11px] font-bold text-stone-500">Total Dana Masuk</div>
          <div className="text-lg font-extrabold font-mono-tabular text-[#0B4F32] mt-1">
            Rp {summary.totalPaid.toLocaleString('id-ID')}
          </div>
          <div className="text-[11px] text-emerald-700 font-bold font-mono-tabular">
            {summary.targetTotal > 0
              ? Math.round((summary.totalPaid / summary.targetTotal) * 100)
              : 0}
            % terealisasi
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white border border-stone-200">
          <div className="text-[11px] font-bold text-stone-500">Terverifikasi Bendahara</div>
          <div className="text-lg font-extrabold font-mono-tabular text-[#0B4F32] mt-1">
            {summary.verifiedCount}
          </div>
          <div className="text-[11px] text-stone-500">santri tervalidasi</div>
        </div>
        <div className="p-4 rounded-xl bg-white border border-stone-200">
          <div className="text-[11px] font-bold text-stone-500">Pelunasan 100% (Lunas)</div>
          <div className="text-lg font-extrabold font-mono-tabular text-emerald-700 mt-1">
            {summary.lunasCount}
          </div>
          <div className="text-[11px] text-stone-500">siap masuk asrama</div>
        </div>
      </div>

      {/* Uniform Size Tally */}
      <div className="p-4 rounded-xl bg-white border border-stone-200 space-y-3">
        <h5 className="text-sm font-bold text-[#0B4F32] flex items-center gap-2">
          <Shirt className="w-4 h-4 text-[#C59B27]" />
          Rekapitulasi Kebutuhan Ukuran Seragam Santri
        </h5>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-stone-50 border border-stone-200">
            <div className="font-bold text-stone-700">Seragam Harian</div>
            {renderTallyPills(summary.uniformTally.seragamHarian)}
          </div>
          <div className="p-3 rounded-lg bg-stone-50 border border-stone-200">
            <div className="font-bold text-stone-700">Seragam Olahraga</div>
            {renderTallyPills(summary.uniformTally.olahraga)}
          </div>
          <div className="p-3 rounded-lg bg-stone-50 border border-stone-200">
            <div className="font-bold text-stone-700">Rompi Sholat</div>
            {renderTallyPills(summary.uniformTally.rompiSholat)}
          </div>
          <div className="p-3 rounded-lg bg-stone-50 border border-stone-200">
            <div className="font-bold text-stone-700">Peci / Kerudung</div>
            {renderTallyPills(summary.uniformTally.peciOrKerudung)}
          </div>
        </div>
      </div>

      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-[#0B4F32]">
          {notice}
        </div>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-2.5 text-xs">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama santri, No. PSB, atau BSI-VA..."
            className="w-full pl-8 pr-3 py-2 rounded-lg border border-stone-300 bg-white"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-stone-300 bg-white font-semibold"
        >
          <option value="ALL">Semua Status ({graduatedApplicants.length})</option>
          <option value="Belum Bayar">Belum Bayar</option>
          <option value="Cicilan">Cicilan</option>
          <option value="Lunas">Lunas</option>
          <option value="VERIFIED">✓ Terverifikasi Bendahara</option>
          <option value="UNVERIFIED">Menunggu Verifikasi Bendahara</option>
        </select>
      </div>

      {/* Graduated Students Editable List */}
      {filteredList.length === 0 ? (
        <div className="p-8 text-center rounded-xl border border-dashed border-stone-300 bg-white text-xs text-stone-500">
          Belum ada santri berstatus &ldquo;Lulus Seleksi&rdquo; yang sesuai filter.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredList.map((a) => {
            const d = getDraft(a);
            const totalFee = a.reRegistration?.totalFee || computeDefaultTotalFee(a.level);
            const st = d.paidAmount >= totalFee ? 'Lunas' : d.paidAmount > 0 ? 'Cicilan' : 'Belum Bayar';
            const u = a.reRegistration?.uniformSizes;
            return (
              <div
                key={a.id}
                className="p-4 rounded-xl bg-white border border-stone-200 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-2.5">
                  <div>
                    <span className="font-mono-tabular font-bold text-[#0B4F32]">
                      {a.registrationNumber}
                    </span>{' '}
                    <span className="font-extrabold text-stone-900">{a.fullName}</span>
                    <span className="text-stone-500 ml-2">
                      · {a.level} ({a.gender}) · BSI-VA:{' '}
                      <strong className="font-mono-tabular">{a.bsiVaNumber || '-'}</strong>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {a.reRegistration?.proofUrl && (
                      <a
                        href={a.reRegistration.proofUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded bg-blue-50 text-blue-700 border border-blue-200 font-bold inline-flex items-center gap-1"
                      >
                        Bukti Transfer <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <span
                      className={`px-2.5 py-1 rounded font-bold border ${
                        st === 'Lunas'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : st === 'Cicilan'
                          ? 'bg-amber-50 text-amber-800 border-amber-300'
                          : 'bg-stone-100 text-stone-600 border-stone-300'
                      }`}
                    >
                      {st} (Target Rp {totalFee.toLocaleString('id-ID')})
                    </span>
                  </div>
                </div>

                {u && (
                  <div className="text-[11px] text-stone-600 flex flex-wrap gap-3">
                    <span>Seragam Harian: <strong>{u.seragamHarian || '-'}</strong></span>
                    <span>Olahraga: <strong>{u.olahraga || '-'}</strong></span>
                    <span>Rompi Sholat: <strong>{u.rompiSholat || '-'}</strong></span>
                    <span>Peci/Kerudung: <strong>{u.peciOrKerudung || u.peciAtauKerudung || '-'}</strong></span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      Nominal Terbayar (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={50000}
                      disabled={!canVerifyFinance}
                      value={d.paidAmount}
                      onChange={(e) =>
                        patchDraft(a.id, a, { paidAmount: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 font-mono-tabular font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      Penempatan Kamar Asrama
                    </label>
                    <input
                      type="text"
                      disabled={!canVerifyFinance}
                      value={d.asramaRoom}
                      onChange={(e) => patchDraft(a.id, a, { asramaRoom: e.target.value })}
                      placeholder="Contoh: Asrama Al-Fatihah Lt. 2 / K-04"
                      className="w-full px-3 py-2 rounded-lg border border-stone-300"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      Catatan Bendahara
                    </label>
                    <input
                      type="text"
                      disabled={!canVerifyFinance}
                      value={d.notes}
                      onChange={(e) => patchDraft(a.id, a, { notes: e.target.value })}
                      placeholder="Catatan cicilan / seragam..."
                      className="w-full px-3 py-2 rounded-lg border border-stone-300"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-1.5 font-bold text-[#0B4F32] cursor-pointer">
                      <input
                        type="checkbox"
                        disabled={!canVerifyFinance}
                        checked={d.verifiedByBendahara}
                        onChange={(e) =>
                          patchDraft(a.id, a, { verifiedByBendahara: e.target.checked })
                        }
                        className="accent-[#0B4F32]"
                      />
                      <span>Sah Bendahara</span>
                    </label>
                    {canVerifyFinance && (
                      <button
                        type="button"
                        disabled={savingId === a.id}
                        onClick={() => void handleSaveReReg(a)}
                        className="px-3.5 py-2 rounded-lg bg-[#0B4F32] hover:bg-[#083B25] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {savingId === a.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : d.verifiedByBendahara ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#E5C158]" />
                        ) : (
                          <Save className="w-3.5 h-3.5 text-[#E5C158]" />
                        )}
                        Simpan
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
