import React, { useMemo } from 'react';
import {
  BarChart3,
  CheckCircle2,
  CreditCard,
  Award,
  FileCheck2,
  Shirt,
  School,
  Users
} from 'lucide-react';
import { PSBConfig, SantriApplicant } from '../../types';
import { computeDefaultTotalFee } from '../../services/psbApiService';

interface AdminAnalyticsTabProps {
  applicants: SantriApplicant[];
  config: PSBConfig;
}

export const AdminAnalyticsTab: React.FC<AdminAnalyticsTabProps> = ({
  applicants,
  config
}) => {
  const requiredDocTypes = useMemo(() => {
    const reqs = config.formConfig?.requiredDocuments || [];
    return reqs.map((d) => d.docType);
  }, [config.formConfig]);

  const stats = useMemo(() => {
    const total = applicants.length;
    const admVerifiedList = applicants.filter((a) => a.isPaymentVerified || a.currentStage >= 4);
    const admVerifiedCount = admVerifiedList.length;
    const admTotalNominal = admVerifiedCount * 300000;

    const graduatedList = applicants.filter((a) => a.graduationStatus === 'Lulus Seleksi');
    const graduatedCount = graduatedList.length;

    let completeDocsCount = 0;
    if (requiredDocTypes.length > 0) {
      completeDocsCount = applicants.filter((a) => {
        const uploadedSet = new Set((a.documents || []).map((d) => d.docType));
        return requiredDocTypes.every((dt) => uploadedSet.has(dt));
      }).length;
    } else {
      completeDocsCount = applicants.filter((a) => (a.documents || []).length > 0).length;
    }
    const completenessPct = total > 0 ? Math.round((completeDocsCount / total) * 100) : 0;

    const reRegLunasCount = graduatedList.filter((a) => a.reRegistration?.status === 'Lunas').length;
    const reRegTotalCollected = applicants.reduce(
      (sum, a) => sum + (Number(a.reRegistration?.paidAmount) || 0),
      0
    );
    const reRegTotalTarget = graduatedList.reduce(
      (sum, a) => sum + (Number(a.reRegistration?.totalFee) || computeDefaultTotalFee(a.level)),
      0
    );

    const putraCount = applicants.filter((a) => a.gender === 'Putra').length;
    const putriCount = applicants.filter((a) => a.gender === 'Putri').length;

    // 14-day daily trend ending today (or latest createdAt if newer)
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dayMap = new Map<string, number>();
    const dayLabels: Array<{ key: string; shortLabel: string; count: number }> = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      dayMap.set(key, 0);
      dayLabels.push({
        key,
        shortLabel: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
        count: 0
      });
    }
    applicants.forEach((a) => {
      const key = String(a.createdAt || '').slice(0, 10);
      if (dayMap.has(key)) {
        dayMap.set(key, (dayMap.get(key) || 0) + 1);
      }
    });
    dayLabels.forEach((d) => {
      d.count = dayMap.get(d.key) || 0;
    });
    const maxDaily = Math.max(1, ...dayLabels.map((d) => d.count));

    // Level breakdown
    const levels = Array.from(
      new Set([
        ...(config.formConfig?.availableLevels || ['MTs', 'MA', 'SD / MI']),
        ...applicants.map((a) => a.level).filter(Boolean)
      ])
    );
    const levelRows = levels.map((lvl) => {
      const lvlApplicants = applicants.filter(
        (a) => a.level.toLowerCase() === lvl.toLowerCase()
      );
      return {
        level: lvl,
        count: lvlApplicants.length,
        putra: lvlApplicants.filter((a) => a.gender === 'Putra').length,
        putri: lvlApplicants.filter((a) => a.gender === 'Putri').length
      };
    });

    // Top 5 Asal Sekolah
    const schoolCounts = new Map<string, number>();
    applicants.forEach((a) => {
      const name = String(a.previousSchool || '').trim();
      if (!name) return;
      schoolCounts.set(name, (schoolCounts.get(name) || 0) + 1);
    });
    const topSchools = Array.from(schoolCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    return {
      total,
      admVerifiedCount,
      admTotalNominal,
      graduatedCount,
      completeDocsCount,
      completenessPct,
      reRegLunasCount,
      reRegTotalCollected,
      reRegTotalTarget,
      putraCount,
      putriCount,
      dayLabels,
      maxDaily,
      levelRows,
      topSchools
    };
  }, [applicants, config.formConfig?.availableLevels, requiredDocTypes]);

  const putraPct = stats.total > 0 ? Math.round((stats.putraCount / stats.total) * 100) : 50;
  const putriPct = stats.total > 0 ? 100 - putraPct : 50;

  return (
    <div className="p-6 max-h-[72vh] overflow-y-auto space-y-6 bg-[#F6F5F0]/50">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 pb-4">
        <div>
          <h4 className="text-base font-bold text-[#0B4F32] flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#C59B27]" />
            Ringkasan Analitik &amp; Statistik Pendaftaran PSB
          </h4>
          <p className="text-xs text-stone-600">
            Pantau KPI pendaftar, verifikasi Adm. 300, kelengkapan berkas, progres daftar ulang, serta tren harian secara real-time.
          </p>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="p-4 rounded-xl bg-white border border-stone-200 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>Total Pendaftar</span>
            <Users className="w-4 h-4 text-[#0B4F32]" />
          </div>
          <div className="text-2xl font-extrabold font-mono-tabular text-[#0B4F32]">
            {stats.total}
          </div>
          <div className="text-[11px] text-stone-500 font-mono-tabular">
            Putra: {stats.putraCount} · Putri: {stats.putriCount}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-stone-200 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>Adm. 300 Terverifikasi</span>
            <CreditCard className="w-4 h-4 text-[#C59B27]" />
          </div>
          <div className="text-2xl font-extrabold font-mono-tabular text-[#0B4F32]">
            {stats.admVerifiedCount}
          </div>
          <div className="text-[11px] font-bold text-[#9A7409] font-mono-tabular">
            Rp {stats.admTotalNominal.toLocaleString('id-ID')}
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-stone-200 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>Lulus Seleksi</span>
            <Award className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-extrabold font-mono-tabular text-emerald-700">
            {stats.graduatedCount}
          </div>
          <div className="text-[11px] text-stone-500 font-mono-tabular">
            {stats.total > 0 ? Math.round((stats.graduatedCount / stats.total) * 100) : 0}% dari total pendaftar
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-stone-200 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>Kelengkapan Berkas</span>
            <FileCheck2 className="w-4 h-4 text-[#0B4F32]" />
          </div>
          <div className="text-2xl font-extrabold font-mono-tabular text-[#0B4F32]">
            {stats.completenessPct}%
          </div>
          <div className="text-[11px] text-stone-500 font-mono-tabular">
            {stats.completeDocsCount}/{stats.total} berkas wajib lengkap
          </div>
        </div>

        <div className="p-4 rounded-xl bg-white border border-stone-200 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-bold text-stone-500">
            <span>Daftar Ulang Lunas</span>
            <Shirt className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-extrabold font-mono-tabular text-[#0B4F32]">
            {stats.reRegLunasCount}
            <span className="text-xs font-normal text-stone-500">/{stats.graduatedCount}</span>
          </div>
          <div className="text-[11px] font-bold text-emerald-700 font-mono-tabular">
            Rp {stats.reRegTotalCollected.toLocaleString('id-ID')}
          </div>
        </div>
      </div>

      {/* Middle Row: 14-Day SVG Chart & Putra vs Putri Ratio */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 p-5 rounded-xl bg-white border border-stone-200 space-y-3">
          <div className="flex items-center justify-between">
            <h5 className="text-sm font-bold text-[#0B4F32]">
              Tren Pendaftaran Harian (14 Hari Terakhir)
            </h5>
            <span className="text-[11px] font-mono-tabular text-stone-500">
              Puncak: {stats.maxDaily} pendaftar/hari
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 700 200"
              className="w-full h-48 min-w-[520px]"
              role="img"
              aria-label="Grafik tren pendaftaran harian 14 hari terakhir"
            >
              {/* Horizontal grid lines */}
              {[0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                const y = 160 - ratio * 130;
                return (
                  <line
                    key={idx}
                    x1="28"
                    y1={y}
                    x2="688"
                    y2={y}
                    stroke="#E7E5E4"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                );
              })}

              {/* Baseline */}
              <line x1="28" y1="160" x2="688" y2="160" stroke="#A8A29E" strokeWidth="1.5" />

              {stats.dayLabels.map((d, idx) => {
                const barSlot = 650 / stats.dayLabels.length;
                const barW = Math.min(28, barSlot * 0.62);
                const x = 34 + idx * barSlot + (barSlot - barW) / 2;
                const barH = d.count > 0 ? Math.max(8, (d.count / stats.maxDaily) * 128) : 2;
                const y = 160 - barH;
                return (
                  <g key={d.key}>
                    <rect
                      x={x}
                      y={y}
                      width={barW}
                      height={barH}
                      rx={4}
                      fill={d.count > 0 ? '#0B4F32' : '#E7E5E4'}
                    />
                    {d.count > 0 && (
                      <text
                        x={x + barW / 2}
                        y={y - 6}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="700"
                        fill="#06301E"
                      >
                        {d.count}
                      </text>
                    )}
                    <text
                      x={x + barW / 2}
                      y={180}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#57534E"
                    >
                      {d.shortLabel}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Putra vs Putri & Re-Reg Financial Progress */}
        <div className="p-5 rounded-xl bg-white border border-stone-200 space-y-5 flex flex-col justify-between">
          <div className="space-y-3">
            <h5 className="text-sm font-bold text-[#0B4F32]">Rasio Putra vs Putri</h5>
            <div className="flex items-center gap-4">
              <svg viewBox="0 0 100 100" className="w-24 h-24 shrink-0">
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  stroke="#E5C158"
                  strokeWidth="14"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  stroke="#0B4F32"
                  strokeWidth="14"
                  strokeDasharray={`${(putraPct / 100) * 238.76} 238.76`}
                  transform="rotate(-90 50 50)"
                />
                <text
                  x="50"
                  y="54"
                  textAnchor="middle"
                  fontSize="15"
                  fontWeight="800"
                  fill="#06301E"
                >
                  {putraPct}%
                </text>
              </svg>
              <div className="space-y-2 text-xs flex-1">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-bold text-stone-700">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#0B4F32]" />
                    Putra (Santri)
                  </span>
                  <span className="font-mono-tabular font-extrabold text-[#0B4F32]">
                    {stats.putraCount} ({putraPct}%)
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-bold text-stone-700">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#E5C158]" />
                    Putri (Santriwati)
                  </span>
                  <span className="font-mono-tabular font-extrabold text-[#9A7409]">
                    {stats.putriCount} ({putriPct}%)
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-stone-200 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-stone-700">Realisasi Pelunasan Daftar Ulang</span>
              <span className="font-mono-tabular font-bold text-[#0B4F32]">
                {stats.reRegTotalTarget > 0
                  ? Math.min(100, Math.round((stats.reRegTotalCollected / stats.reRegTotalTarget) * 100))
                  : 0}
                %
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-stone-200 overflow-hidden">
              <div
                className="h-full bg-[#0B4F32] transition-all"
                style={{
                  width: `${
                    stats.reRegTotalTarget > 0
                      ? Math.min(
                          100,
                          Math.round((stats.reRegTotalCollected / stats.reRegTotalTarget) * 100)
                        )
                      : 0
                  }%`
                }}
              />
            </div>
            <div className="text-[11px] font-mono-tabular text-stone-500 flex justify-between">
              <span>Masuk: Rp {stats.reRegTotalCollected.toLocaleString('id-ID')}</span>
              <span>Target: Rp {stats.reRegTotalTarget.toLocaleString('id-ID')}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Jenjang Breakdown & Top 5 Asal Sekolah */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="p-5 rounded-xl bg-white border border-stone-200 space-y-3.5">
          <h5 className="text-sm font-bold text-[#0B4F32] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#C59B27]" />
            Sebaran Pendaftar per Jenjang Pendidikan
          </h5>
          <div className="space-y-3">
            {stats.levelRows.map((r) => {
              const pct = stats.total > 0 ? Math.round((r.count / stats.total) * 100) : 0;
              return (
                <div key={r.level} className="space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-stone-800">{r.level}</span>
                    <span className="font-mono-tabular text-stone-600">
                      <strong>{r.count}</strong> pendaftar ({pct}%) · Putra: {r.putra} / Putri:{' '}
                      {r.putri}
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-stone-100 overflow-hidden border border-stone-200">
                    <div
                      className="h-full bg-[#0B4F32]"
                      style={{
                        width: `${pct}%`
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="p-5 rounded-xl bg-white border border-stone-200 space-y-3">
          <h5 className="text-sm font-bold text-[#0B4F32] flex items-center gap-2">
            <School className="w-4 h-4 text-[#C59B27]" />
            5 Asal Sekolah Terbanyak
          </h5>
          {stats.topSchools.length === 0 ? (
            <p className="text-xs text-stone-500 py-4">Belum ada data asal sekolah yang tercatat.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500">
                    <th className="py-2 font-bold">No</th>
                    <th className="py-2 font-bold">Nama Sekolah Asal</th>
                    <th className="py-2 font-bold text-right">Pendaftar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {stats.topSchools.map(([school, count], idx) => (
                    <tr key={school}>
                      <td className="py-2 font-mono-tabular text-stone-500">{idx + 1}.</td>
                      <td className="py-2 font-semibold text-stone-800">{school}</td>
                      <td className="py-2 font-mono-tabular font-extrabold text-[#0B4F32] text-right">
                        {count}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
