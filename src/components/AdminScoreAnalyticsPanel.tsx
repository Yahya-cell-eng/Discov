/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  PieChart,
  Pie,
  Cell,
  ComposedChart,
  Line
} from 'recharts';
import { BarChart3, Search, RotateCcw, Layers, Activity } from 'lucide-react';
import type {
  MatchState,
  MatchHistory,
  GelanggangInfo,
  MatchTechniqueDetail,
  CornerTechniqueStats,
  TGRState
} from '../types';

export interface AdminScoreAnalyticsPanelProps {
  arenasList: GelanggangInfo[];
  currentArenaId: string;
  state?: MatchState;
  histories?: MatchHistory[];
  allArenasMap?: Record<string, { state: MatchState; tgrState: TGRState; histories: MatchHistory[]; info?: any }>;
}

interface UnifiedMatchRecord {
  uid: string;
  source: 'live' | 'history';
  arenaId: string;
  gelanggangNama: string;
  partai: string;
  kelas: string;
  gender: 'Putra' | 'Putri';
  atletMerahNama: string;
  kontingenMerah: string;
  atletBiruNama: string;
  kontingenBiru: string;
  skorMerah: number;
  skorBiru: number;
  winner: 'merah' | 'biru' | null;
  tanggal: string;
  hasTechniqueDetail: boolean;
  detailTeknik: MatchTechniqueDetail;
}

const EMPTY_CORNER: CornerTechniqueStats = {
  pukulan: 0,
  tendangan: 0,
  jatuhan: 0,
  poinPukulan: 0,
  poinTendangan: 0,
  poinJatuhan: 0,
  penalti: 0
};

function computeLiveTechniqueDetail(state: MatchState): MatchTechniqueDetail {
  const hits = Array.isArray(state.juriHits) ? state.juriHits : [];
  const matchedHits = hits.filter((h) => h && h.isMatched);

  const countCorner = (sudut: 'merah' | 'biru'): CornerTechniqueStats => {
    const cornerHits = matchedHits.filter((h) => h.sudut === sudut);
    const pukulan = Math.ceil(cornerHits.filter((h) => h.aksi === 'punch').length / 2);
    const tendangan = Math.ceil(cornerHits.filter((h) => h.aksi === 'kick').length / 2);
    const poinJatuhan = Math.max(0, state.directPoints?.[sudut] || 0);
    const jatuhan = Math.round(poinJatuhan / 3);

    const pen = state.dewanPenalties?.[sudut];
    let penalti = state.accumulatedPenaltyDeductions?.[sudut] || 0;
    if (pen?.teguran1) penalti += 1;
    if (pen?.teguran2) penalti += 2;
    if (pen?.peringatan1) penalti += 5;
    if (pen?.peringatan2) penalti += 10;

    return {
      pukulan,
      tendangan,
      jatuhan,
      poinPukulan: pukulan,
      poinTendangan: tendangan * 2,
      poinJatuhan,
      penalti
    };
  };

  const perBabak = [1, 2, 3].map((babak) => {
    const babakHits = matchedHits.filter((h) => h.babak === babak);
    return {
      babak,
      pukulan: Math.ceil(babakHits.filter((h) => h.aksi === 'punch').length / 2),
      tendangan: Math.ceil(babakHits.filter((h) => h.aksi === 'kick').length / 2)
    };
  });

  return {
    merah: countCorner('merah'),
    biru: countCorner('biru'),
    perBabak
  };
}

function isLiveStatePopulated(state?: MatchState): boolean {
  if (!state) return false;
  const hasHits = Array.isArray(state.juriHits) && state.juriHits.some((h) => h && h.isMatched);
  const hasJatuhan = (state.directPoints?.merah || 0) > 0 || (state.directPoints?.biru || 0) > 0;
  const hasScore =
    (state.scores?.merah?.total || 0) !== 0 ||
    (state.scores?.biru?.total || 0) !== 0 ||
    (state.scores?.merah?.babak1 || 0) > 0 ||
    (state.scores?.biru?.babak1 || 0) > 0;
  const isActive = state.matchStatus === 'running' || state.matchStatus === 'paused' || state.matchStatus === 'babak_habis';
  return hasHits || hasJatuhan || hasScore || isActive;
}

export const AdminScoreAnalyticsPanel: React.FC<AdminScoreAnalyticsPanelProps> = ({
  arenasList,
  currentArenaId,
  state,
  histories = [],
  allArenasMap
}) => {
  const [sourceFilter, setSourceFilter] = useState<'all' | 'history' | 'live'>('all');
  const [arenaFilter, setArenaFilter] = useState<string>('all');
  const [cornerFilter, setCornerFilter] = useState<'all' | 'merah' | 'biru'>('all');
  const [chartView, setChartView] = useState<'vs' | 'detailed' | 'rounds'>('vs');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Collect all real-time live & archived match records across arenas
  const allRecords = useMemo<UnifiedMatchRecord[]>(() => {
    const records: UnifiedMatchRecord[] = [];
    const seenHistoryIds = new Set<string>();

    const pushHistoryItem = (h: MatchHistory, arenaId: string, gelanggangNama: string, idx: number) => {
      const dedupeKey = `${arenaId}__${h.id || idx}__${h.partai}__${h.tanggal}`;
      if (seenHistoryIds.has(dedupeKey)) return;
      seenHistoryIds.add(dedupeKey);

      const hasDetail = Boolean(h.detailTeknik);
      const detail: MatchTechniqueDetail = h.detailTeknik || {
        merah: { ...EMPTY_CORNER },
        biru: { ...EMPTY_CORNER },
        perBabak: [
          { babak: 1, pukulan: 0, tendangan: 0 },
          { babak: 2, pukulan: 0, tendangan: 0 },
          { babak: 3, pukulan: 0, tendangan: 0 }
        ]
      };

      records.push({
        uid: `hist_${dedupeKey}`,
        source: 'history',
        arenaId: h.arenaId || arenaId,
        gelanggangNama: h.gelanggang || gelanggangNama,
        partai: h.partai || '-',
        kelas: h.kelas || 'Tanding',
        gender: h.gender || 'Putra',
        atletMerahNama: h.atletMerah?.nama || 'Sudut Merah',
        kontingenMerah: h.atletMerah?.kontingen || '-',
        atletBiruNama: h.atletBiru?.nama || 'Sudut Biru',
        kontingenBiru: h.atletBiru?.kontingen || '-',
        skorMerah: h.skorAkhirMerah ?? 0,
        skorBiru: h.skorAkhirBiru ?? 0,
        winner: h.winner ?? null,
        tanggal: h.tanggal || new Date().toISOString(),
        hasTechniqueDetail: hasDetail,
        detailTeknik: detail
      });
    };

    if (allArenasMap && Object.keys(allArenasMap).length > 0) {
      const entries = Object.entries(allArenasMap) as [
        string,
        { state: MatchState; tgrState: TGRState; histories: MatchHistory[]; info?: any }
      ][];
      entries.forEach(([arenaId, arenaData]) => {
        const infoNama =
          arenaData.info?.nama ||
          arenasList.find((a) => a.id === arenaId)?.nama ||
          arenaId;

        if (Array.isArray(arenaData.histories)) {
          arenaData.histories.forEach((h, idx) => pushHistoryItem(h, arenaId, infoNama, idx));
        }

        if (isLiveStatePopulated(arenaData.state)) {
          const st = arenaData.state;
          records.push({
            uid: `live_${arenaId}_${st.partai || '01'}`,
            source: 'live',
            arenaId,
            gelanggangNama: infoNama,
            partai: st.partai || '01',
            kelas: st.kelas || 'Tanding',
            gender: st.gender || 'Putra',
            atletMerahNama: st.atletMerah?.nama || 'Sudut Merah (Live)',
            kontingenMerah: st.atletMerah?.kontingen || '-',
            atletBiruNama: st.atletBiru?.nama || 'Sudut Biru (Live)',
            kontingenBiru: st.atletBiru?.kontingen || '-',
            skorMerah: st.scores?.merah?.total ?? 0,
            skorBiru: st.scores?.biru?.total ?? 0,
            winner: st.winner ?? null,
            tanggal: new Date().toISOString(),
            hasTechniqueDetail: true,
            detailTeknik: computeLiveTechniqueDetail(st)
          });
        }
      });
    } else {
      const currentArenaName =
        arenasList.find((a) => a.id === currentArenaId)?.nama || state?.gelanggang || 'Gelanggang 1';

      if (Array.isArray(histories)) {
        histories.forEach((h, idx) => pushHistoryItem(h, currentArenaId, currentArenaName, idx));
      }

      if (isLiveStatePopulated(state) && state) {
        records.push({
          uid: `live_${currentArenaId}_${state.partai || '01'}`,
          source: 'live',
          arenaId: currentArenaId,
          gelanggangNama: currentArenaName,
          partai: state.partai || '01',
          kelas: state.kelas || 'Tanding',
          gender: state.gender || 'Putra',
          atletMerahNama: state.atletMerah?.nama || 'Sudut Merah (Live)',
          kontingenMerah: state.atletMerah?.kontingen || '-',
          atletBiruNama: state.atletBiru?.nama || 'Sudut Biru (Live)',
          kontingenBiru: state.atletBiru?.kontingen || '-',
          skorMerah: state.scores?.merah?.total ?? 0,
          skorBiru: state.scores?.biru?.total ?? 0,
          winner: state.winner ?? null,
          tanggal: new Date().toISOString(),
          hasTechniqueDetail: true,
          detailTeknik: computeLiveTechniqueDetail(state)
        });
      }
    }

    return records;
  }, [allArenasMap, arenasList, currentArenaId, histories, state]);

  // Apply interactive filters
  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRecords.filter((r) => {
      if (sourceFilter !== 'all' && r.source !== sourceFilter) return false;
      if (arenaFilter !== 'all' && r.arenaId !== arenaFilter) return false;
      if (q) {
        const hay = `${r.partai} ${r.kelas} ${r.gelanggangNama} ${r.atletMerahNama} ${r.kontingenMerah} ${r.atletBiruNama} ${r.kontingenBiru}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allRecords, sourceFilter, arenaFilter, searchQuery]);

  // Aggregate metrics & chart datasets
  const analytics = useMemo(() => {
    let merahPukulan = 0;
    let merahTendangan = 0;
    let merahJatuhan = 0;
    let merahPoinPukulan = 0;
    let merahPoinTendangan = 0;
    let merahPoinJatuhan = 0;

    let biruPukulan = 0;
    let biruTendangan = 0;
    let biruJatuhan = 0;
    let biruPoinPukulan = 0;
    let biruPoinTendangan = 0;
    let biruPoinJatuhan = 0;

    const roundAcc = [
      { babak: 'Babak 1', pukulan: 0, tendangan: 0, poinPukulan: 0, poinTendangan: 0 },
      { babak: 'Babak 2', pukulan: 0, tendangan: 0, poinPukulan: 0, poinTendangan: 0 },
      { babak: 'Babak 3', pukulan: 0, tendangan: 0, poinPukulan: 0, poinTendangan: 0 }
    ];

    let historyCount = 0;
    let liveCount = 0;
    let detailedCount = 0;
    let legacyOnlyCount = 0;

    filteredRecords.forEach((rec) => {
      if (rec.source === 'history') historyCount += 1;
      else liveCount += 1;

      if (rec.hasTechniqueDetail) detailedCount += 1;
      else legacyOnlyCount += 1;

      const m = rec.detailTeknik.merah;
      const b = rec.detailTeknik.biru;

      if (cornerFilter === 'all' || cornerFilter === 'merah') {
        merahPukulan += m.pukulan;
        merahTendangan += m.tendangan;
        merahJatuhan += m.jatuhan;
        merahPoinPukulan += m.poinPukulan;
        merahPoinTendangan += m.poinTendangan;
        merahPoinJatuhan += m.poinJatuhan;
      }

      if (cornerFilter === 'all' || cornerFilter === 'biru') {
        biruPukulan += b.pukulan;
        biruTendangan += b.tendangan;
        biruJatuhan += b.jatuhan;
        biruPoinPukulan += b.poinPukulan;
        biruPoinTendangan += b.poinTendangan;
        biruPoinJatuhan += b.poinJatuhan;
      }

      if (cornerFilter === 'all' && Array.isArray(rec.detailTeknik.perBabak)) {
        rec.detailTeknik.perBabak.forEach((rb) => {
          const idx = rb.babak - 1;
          if (idx >= 0 && idx < 3) {
            roundAcc[idx].pukulan += rb.pukulan;
            roundAcc[idx].tendangan += rb.tendangan;
            roundAcc[idx].poinPukulan += rb.pukulan;
            roundAcc[idx].poinTendangan += rb.tendangan * 2;
          }
        });
      }
    });

    // If cornerFilter is specific, recompute round breakdown strictly from live hits when available
    // (perBabak stored in MatchTechniqueDetail is aggregate across corners, so we keep round view transparent)
    const totalJatuhanCount = merahJatuhan + biruJatuhan;
    const totalPukulanCount = merahPukulan + biruPukulan;
    const totalTendanganCount = merahTendangan + biruTendangan;
    const totalStrikeCount = totalPukulanCount + totalTendanganCount;

    const totalPoinJatuhan = merahPoinJatuhan + biruPoinJatuhan;
    const totalPoinPukulan = merahPoinPukulan + biruPoinPukulan;
    const totalPoinTendangan = merahPoinTendangan + biruPoinTendangan;
    const totalPoinPukulanTendangan = totalPoinPukulan + totalPoinTendangan;
    const totalTeknikPoints = totalPoinJatuhan + totalPoinPukulanTendangan;

    const jatuhanPct = totalTeknikPoints > 0 ? (totalPoinJatuhan / totalTeknikPoints) * 100 : 0;
    const strikePct = totalTeknikPoints > 0 ? (totalPoinPukulanTendangan / totalTeknikPoints) * 100 : 0;

    // Dataset 1: Jatuhan vs Pukulan/Tendangan
    const vsComparisonData = [
      {
        kategori: 'Jatuhan (+3)',
        merah: merahPoinJatuhan,
        biru: biruPoinJatuhan,
        total: totalPoinJatuhan,
        eksekusi: totalJatuhanCount
      },
      {
        kategori: 'Pukulan & Tendangan (+1/+2)',
        merah: merahPoinPukulan + merahPoinTendangan,
        biru: biruPoinPukulan + biruPoinTendangan,
        total: totalPoinPukulanTendangan,
        eksekusi: totalStrikeCount
      }
    ];

    // Dataset 2: Rincian Teknik per Sudut
    const detailedTechData = [
      {
        teknik: 'Pukulan (+1)',
        merah: merahPoinPukulan,
        biru: biruPoinPukulan,
        total: totalPoinPukulan,
        eksekusi: totalPukulanCount
      },
      {
        teknik: 'Tendangan (+2)',
        merah: merahPoinTendangan,
        biru: biruPoinTendangan,
        total: totalPoinTendangan,
        eksekusi: totalTendanganCount
      },
      {
        teknik: 'Jatuhan (+3)',
        merah: merahPoinJatuhan,
        biru: biruPoinJatuhan,
        total: totalPoinJatuhan,
        eksekusi: totalJatuhanCount
      }
    ];

    // Dataset 3: Donut Proportion
    const pieData = [
      { name: 'Jatuhan (+3)', value: totalPoinJatuhan, count: totalJatuhanCount, color: '#f59e0b' },
      { name: 'Tendangan (+2)', value: totalPoinTendangan, count: totalTendanganCount, color: '#06b6d4' },
      { name: 'Pukulan (+1)', value: totalPoinPukulan, count: totalPukulanCount, color: '#10b981' }
    ].filter((d) => d.value > 0);

    // Dataset 4: Match-by-match timeline
    const matchTimelineData = filteredRecords.map((rec, index) => {
      const m = rec.detailTeknik.merah;
      const b = rec.detailTeknik.biru;

      const poinJatuhan =
        cornerFilter === 'merah'
          ? m.poinJatuhan
          : cornerFilter === 'biru'
          ? b.poinJatuhan
          : m.poinJatuhan + b.poinJatuhan;

      const poinSerangan =
        cornerFilter === 'merah'
          ? m.poinPukulan + m.poinTendangan
          : cornerFilter === 'biru'
          ? b.poinPukulan + b.poinTendangan
          : m.poinPukulan + m.poinTendangan + b.poinPukulan + b.poinTendangan;

      return {
        label: rec.source === 'live' ? `P${rec.partai} (Live)` : `P${rec.partai} #${index + 1}`,
        partai: rec.partai,
        gelanggang: rec.gelanggangNama,
        kelas: rec.kelas,
        atletMerah: rec.atletMerahNama,
        atletBiru: rec.atletBiruNama,
        poinJatuhan,
        poinSerangan,
        skorMerah: rec.skorMerah,
        skorBiru: rec.skorBiru,
        source: rec.source
      };
    });

    const totalNetScore = filteredRecords.reduce((acc, r) => {
      if (cornerFilter === 'merah') return acc + r.skorMerah;
      if (cornerFilter === 'biru') return acc + r.skorBiru;
      return acc + r.skorMerah + r.skorBiru;
    }, 0);

    const avgPointsPerMatch = filteredRecords.length > 0 ? totalNetScore / filteredRecords.length : 0;

    return {
      historyCount,
      liveCount,
      detailedCount,
      legacyOnlyCount,
      totalJatuhanCount,
      totalPukulanCount,
      totalTendanganCount,
      totalStrikeCount,
      totalPoinJatuhan,
      totalPoinPukulan,
      totalPoinTendangan,
      totalPoinPukulanTendangan,
      totalTeknikPoints,
      jatuhanPct,
      strikePct,
      avgPointsPerMatch,
      vsComparisonData,
      detailedTechData,
      roundAcc,
      pieData,
      matchTimelineData
    };
  }, [filteredRecords, cornerFilter]);

  const hasAnyTechniquePoints = analytics.totalTeknikPoints > 0;
  const hasAnyMatchRecords = filteredRecords.length > 0;

  return (
    <div className="space-y-6">
      {/* Header & Interactive Controls */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-100 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-amber-400 shrink-0" />
              <span>Distribusi Skor & Teknik Pertandingan (Real-Time)</span>
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Analisis perbandingan poin Jatuhan (+3) terhadap Pukulan (+1) dan Tendangan (+2) dari arsip historis partai serta arena live aktif.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-400 shrink-0">
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            <span>{analytics.historyCount} Historis</span>
            <span aria-hidden="true">·</span>
            <span className="text-emerald-300 font-semibold">{analytics.liveCount} Live Gelanggang</span>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          {/* Source Filter */}
          <div className="lg:col-span-4 flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
            {(
              [
                { id: 'all', label: 'Semua Data' },
                { id: 'history', label: 'Historis' },
                { id: 'live', label: 'Live Aktif' }
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSourceFilter(opt.id)}
                className={`flex-1 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  sourceFilter === opt.id
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Arena Select */}
          <div className="lg:col-span-3">
            <select
              value={arenaFilter}
              onChange={(e) => setArenaFilter(e.target.value)}
              aria-label="Filter Gelanggang"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
            >
              <option value="all">Semua Gelanggang ({arenasList.length})</option>
              {arenasList.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nama}
                </option>
              ))}
            </select>
          </div>

          {/* Corner Filter */}
          <div className="lg:col-span-2">
            <select
              value={cornerFilter}
              onChange={(e) => setCornerFilter(e.target.value as 'all' | 'merah' | 'biru')}
              aria-label="Filter Sudut"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
            >
              <option value="all">Semua Sudut</option>
              <option value="merah">Sudut Merah</option>
              <option value="biru">Sudut Biru</option>
            </select>
          </div>

          {/* Search */}
          <div className="lg:col-span-3 relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari partai, atlet, kontingen..."
              className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-8 pr-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
            />
          </div>
        </div>
      </div>

      {/* 4-Column Tabular KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-400">Poin Jatuhan (+3)</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-amber-400">
              {analytics.totalPoinJatuhan}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {analytics.totalJatuhanCount}x · {analytics.jatuhanPct.toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-400">Pukulan &amp; Tendangan (+1 / +2)</div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-cyan-400">
              {analytics.totalPoinPukulanTendangan}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-400">
              {analytics.totalStrikeCount}x · {analytics.strikePct.toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-400">Rincian Pukulan vs Tendangan</div>
          <div className="mt-2 flex items-baseline justify-between gap-2 font-mono tabular-nums">
            <span className="text-lg font-bold text-emerald-400">
              {analytics.totalPukulanCount} <span className="text-xs font-normal text-slate-400">Pukul</span>
            </span>
            <span className="text-slate-600">/</span>
            <span className="text-lg font-bold text-cyan-300">
              {analytics.totalTendanganCount} <span className="text-xs font-normal text-slate-400">Tendang</span>
            </span>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs font-medium text-slate-400">Total Partai &amp; Rata-Rata Skor</div>
          <div className="mt-2 flex items-baseline justify-between gap-2 font-mono tabular-nums">
            <span className="text-2xl font-bold text-slate-100">{filteredRecords.length}</span>
            <span className="text-xs text-slate-400">
              Rata-rata {analytics.avgPointsPerMatch.toFixed(1)} poin/partai
            </span>
          </div>
        </div>
      </div>

      {/* Empty State when no records match */}
      {!hasAnyMatchRecords ? (
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-10 text-center space-y-3">
          <Layers className="w-8 h-8 text-slate-500 mx-auto" />
          <h3 className="text-base font-semibold text-slate-200">
            Belum Ada Data Skor Pertandingan
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
            Grafik distribusi teknik Jatuhan vs Pukulan/Tendangan akan otomatis terisi secara real-time saat juri memasukkan pukulan/tendangan, dewan mencatat jatuhan, atau partai selesai masuk ke arsip historis.
          </p>
          {(sourceFilter !== 'all' || arenaFilter !== 'all' || cornerFilter !== 'all' || searchQuery) && (
            <button
              type="button"
              onClick={() => {
                setSourceFilter('all');
                setArenaFilter('all');
                setCornerFilter('all');
                setSearchQuery('');
              }}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filter</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Primary Charts Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left 8 cols: Jatuhan vs Pukulan/Tendangan Bar Chart */}
            <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-100">
                    Perbandingan Poin: Jatuhan vs Pukulan &amp; Tendangan
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Distribusi poin berdasarkan sudut pertandingan dan intensitas teknik
                  </p>
                </div>

                {/* Chart View Switcher */}
                <div className="flex items-center gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg shrink-0">
                  <button
                    type="button"
                    onClick={() => setChartView('vs')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      chartView === 'vs' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Jatuhan vs Pukulan/Tendangan
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartView('detailed')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      chartView === 'detailed' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Per Teknik
                  </button>
                  <button
                    type="button"
                    onClick={() => setChartView('rounds')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      chartView === 'rounds' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Per Babak
                  </button>
                </div>
              </div>

              {!hasAnyTechniquePoints && analytics.legacyOnlyCount > 0 && (
                <div className="px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-400">
                  {analytics.legacyOnlyCount} arsip pertandingan historis lama hanya menyimpan skor akhir tanpa rincian teknik per pukulan/tendangan/jatuhan. Pertandingan baru dan skor live otomatis merekam rincian teknik lengkap.
                </div>
              )}

              <div className="w-full h-72">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  {chartView === 'vs' ? (
                    <BarChart data={analytics.vsComparisonData} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                      <XAxis dataKey="kategori" stroke="#94a3b8" fontSize={12} tickLine={false} />
                      <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#020617',
                          borderColor: '#334155',
                          borderRadius: '0.5rem',
                          fontSize: '12px',
                          color: '#f8fafc'
                        }}
                        formatter={(value: any, name: string) => [`${value} poin`, name]}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      {(cornerFilter === 'all' || cornerFilter === 'merah') && (
                        <Bar dataKey="merah" name="Sudut Merah" fill="#ef4444" radius={[6, 6, 0, 0]} maxBarSize={52} />
                      )}
                      {(cornerFilter === 'all' || cornerFilter === 'biru') && (
                        <Bar dataKey="biru" name="Sudut Biru" fill="#3b82f6" radius={[6, 6, 0, 0]} maxBarSize={52} />
                      )}
                    </BarChart>
                  ) : chartView === 'detailed' ? (
                    <BarChart data={analytics.detailedTechData} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                      <XAxis dataKey="teknik" stroke="#94a3b8" fontSize={12} tickLine={false} />
                      <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#020617',
                          borderColor: '#334155',
                          borderRadius: '0.5rem',
                          fontSize: '12px',
                          color: '#f8fafc'
                        }}
                        formatter={(value: any, name: string) => [`${value} poin`, name]}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      {(cornerFilter === 'all' || cornerFilter === 'merah') && (
                        <Bar dataKey="merah" name="Sudut Merah" fill="#ef4444" radius={[6, 6, 0, 0]} maxBarSize={48} />
                      )}
                      {(cornerFilter === 'all' || cornerFilter === 'biru') && (
                        <Bar dataKey="biru" name="Sudut Biru" fill="#3b82f6" radius={[6, 6, 0, 0]} maxBarSize={48} />
                      )}
                    </BarChart>
                  ) : (
                    <BarChart data={analytics.roundAcc} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                      <XAxis dataKey="babak" stroke="#94a3b8" fontSize={12} tickLine={false} />
                      <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#020617',
                          borderColor: '#334155',
                          borderRadius: '0.5rem',
                          fontSize: '12px',
                          color: '#f8fafc'
                        }}
                        formatter={(value: any, name: string) => [`${value} poin`, name]}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                      <Bar
                        dataKey="poinPukulan"
                        name="Poin Pukulan (+1)"
                        stackId="babak"
                        fill="#10b981"
                        radius={[0, 0, 0, 0]}
                        maxBarSize={56}
                      />
                      <Bar
                        dataKey="poinTendangan"
                        name="Poin Tendangan (+2)"
                        stackId="babak"
                        fill="#06b6d4"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={56}
                      />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            </div>

            {/* Right 4 cols: Proportion Donut Chart */}
            <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-100">Proporsi Poin Teknik</h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Komposisi total poin yang masuk ke papan skor
                </p>
              </div>

              {analytics.pieData.length > 0 ? (
                <div className="w-full h-56">
                  <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                    <PieChart>
                      <Pie
                        data={analytics.pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={3}
                      >
                        {analytics.pieData.map((entry, idx) => (
                          <Cell key={`pie-cell-${entry.name}-${idx}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#020617',
                          borderColor: '#334155',
                          borderRadius: '0.5rem',
                          fontSize: '12px',
                          color: '#f8fafc'
                        }}
                        formatter={(value: any, name: string, item: any) => [
                          `${value} poin (${item?.payload?.count || 0}x)`,
                          name
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="h-56 flex items-center justify-center text-xs text-slate-500 font-mono">
                  Belum ada poin teknik tercatat
                </div>
              )}

              <div className="space-y-2 border-t border-slate-800 pt-3 text-xs">
                {[
                  {
                    label: 'Jatuhan (+3)',
                    pts: analytics.totalPoinJatuhan,
                    cnt: analytics.totalJatuhanCount,
                    colorClass: 'bg-amber-500'
                  },
                  {
                    label: 'Tendangan (+2)',
                    pts: analytics.totalPoinTendangan,
                    cnt: analytics.totalTendanganCount,
                    colorClass: 'bg-cyan-500'
                  },
                  {
                    label: 'Pukulan (+1)',
                    pts: analytics.totalPoinPukulan,
                    cnt: analytics.totalPukulanCount,
                    colorClass: 'bg-emerald-500'
                  }
                ].map((row) => {
                  const pct =
                    analytics.totalTeknikPoints > 0 ? (row.pts / analytics.totalTeknikPoints) * 100 : 0;
                  return (
                    <div key={row.label} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-slate-300">
                        <span className={`w-2.5 h-2.5 rounded-sm ${row.colorClass} shrink-0`} />
                        <span>{row.label}</span>
                      </div>
                      <div className="font-mono tabular-nums text-slate-300">
                        <span className="font-bold text-white">{row.pts}</span>
                        <span className="text-slate-500"> pt ({row.cnt}x · {pct.toFixed(0)}%)</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Match Timeline Chart (Historis + Live per Partai) */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-100">
                  Distribusi Skor &amp; Teknik per Partai Pertandingan
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Akumulasi poin Jatuhan vs Pukulan/Tendangan serta skor akhir Sudut Merah &amp; Biru pada setiap partai
                </p>
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {analytics.matchTimelineData.length} partai ditampilkan
              </span>
            </div>

            <div className="w-full h-72">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <ComposedChart data={analytics.matchTimelineData} margin={{ top: 12, right: 16, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={12} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#020617',
                      borderColor: '#334155',
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                      color: '#f8fafc'
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="poinSerangan"
                    name="Poin Pukulan & Tendangan"
                    stackId="tech"
                    fill="#06b6d4"
                    maxBarSize={36}
                  />
                  <Bar
                    dataKey="poinJatuhan"
                    name="Poin Jatuhan (+3)"
                    stackId="tech"
                    fill="#f59e0b"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                  <Line
                    type="monotone"
                    dataKey="skorMerah"
                    name="Skor Akhir Merah"
                    stroke="#ef4444"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="skorBiru"
                    name="Skor Akhir Biru"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    dot={{ r: 3 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Compact Tabular Data Grid */}
          <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-slate-100">Rincian Partai Tersinkronisasi</h3>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                Menampilkan {filteredRecords.length} entri
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-950 text-slate-400 border-b border-slate-800">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Partai</th>
                    <th className="py-2.5 px-4 font-semibold">Gelanggang / Kelas</th>
                    <th className="py-2.5 px-4 font-semibold">Merah vs Biru</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Jatuhan (+3)</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Pukulan (+1)</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Tendangan (+2)</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Skor Akhir</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Sumber</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredRecords.map((rec, idx) => {
                    const m = rec.detailTeknik.merah;
                    const b = rec.detailTeknik.biru;
                    const jatuhanPts = m.poinJatuhan + b.poinJatuhan;
                    const jatuhanCnt = m.jatuhan + b.jatuhan;
                    const pukulanCnt = m.pukulan + b.pukulan;
                    const tendanganCnt = m.tendangan + b.tendangan;

                    return (
                      <tr key={`${rec.uid}_${idx}`} className="hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 px-4 font-mono tabular-nums font-bold text-slate-200">
                          Partai {rec.partai}
                        </td>
                        <td className="py-2.5 px-4 text-slate-300">
                          <div className="font-medium text-slate-200">{rec.gelanggangNama}</div>
                          <div className="text-[11px] text-slate-400">{rec.kelas} · {rec.gender}</div>
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="text-red-400 font-medium">{rec.atletMerahNama}</span>
                          <span className="text-slate-500 mx-1.5">vs</span>
                          <span className="text-blue-400 font-medium">{rec.atletBiruNama}</span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-400 font-semibold">
                          {rec.hasTechniqueDetail ? `${jatuhanPts} pt (${jatuhanCnt}x)` : '-'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-400">
                          {rec.hasTechniqueDetail ? `${pukulanCnt} pt (${pukulanCnt}x)` : '-'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-cyan-400">
                          {rec.hasTechniqueDetail ? `${tendanganCnt * 2} pt (${tendanganCnt}x)` : '-'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold">
                          <span className="text-red-400">{rec.skorMerah}</span>
                          <span className="text-slate-500 mx-1">:</span>
                          <span className="text-blue-400">{rec.skorBiru}</span>
                        </td>
                        <td className="py-2.5 px-4 text-right text-slate-400">
                          {rec.source === 'live' ? (
                            <span className="text-emerald-400 font-semibold">Live</span>
                          ) : (
                            <span>Historis</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default AdminScoreAnalyticsPanel;
