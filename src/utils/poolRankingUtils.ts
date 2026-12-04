/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type { BaganCategory, MatchHistory, TGRPeserta } from '../types.ts';

export interface SeniPoolStandingGroup {
  poolKey: string;
  categoryKey: string;
  poolName: string;
  kategori: string;
  usia: string;
  gender: 'Putra' | 'Putri';
  title: string;
  pesertaList: TGRPeserta[];
  scoredCount: number;
  totalCount: number;
  isCompleted: boolean;
  isLive: boolean;
  isFinalPool: boolean;
}

export interface TandingPoolAthleteStanding {
  nama: string;
  kontingen: string;
  wins: number;
  losses: number;
  matchesPlayed: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDiff: number;
  furthestRoundRank: number;
  medal: 'gold' | 'silver' | 'bronze' | null;
  statusLabel: string;
  rank: number;
}

export interface TandingPoolStandingGroup {
  categoryId: string;
  categoryName: string;
  kelas: string;
  gender: 'Putra' | 'Putri';
  usia: string;
  poolName: string;
  gelanggang?: string;
  arenaId?: string;
  totalMatches: number;
  completedMatches: number;
  standings: TandingPoolAthleteStanding[];
}

export function normalizePoolLabel(p: Pick<TGRPeserta, 'pool' | 'poolName' | 'isFinalPool'>): string {
  if (p.isFinalPool) return 'Pool Final';
  const raw = (p.pool || p.poolName || 'Pool A').replace(/\s+/g, ' ').trim();
  return raw || 'Pool A';
}

export function getSeniCategoryKey(p: Pick<TGRPeserta, 'kategori' | 'usia' | 'gender'>): string {
  const kat = (p.kategori || 'Tunggal').replace(/\s+/g, ' ').trim().toUpperCase();
  const usia = (p.usia || 'Dewasa').replace(/\s+/g, ' ').trim().toUpperCase();
  const gender = (p.gender || 'Putra').replace(/\s+/g, ' ').trim().toUpperCase();
  return `${kat}__${usia}__${gender}`;
}

export function getSeniPoolGroupKey(
  p: Pick<TGRPeserta, 'kategori' | 'usia' | 'gender' | 'pool' | 'poolName' | 'isFinalPool'>
): string {
  return `${getSeniCategoryKey(p)}__${normalizePoolLabel(p).toUpperCase()}`;
}

export function isPesertaDisqualified(p: Pick<TGRPeserta, 'decisions'>): boolean {
  return Array.isArray(p.decisions) && p.decisions.includes('Diskualifikasi');
}

function getFilteredJudgeValues(record: { [juriId: string]: number } | undefined, jumlahJuri: number): number[] {
  if (!record) return [];
  return Object.entries(record)
    .filter(([key]) => {
      const jNum = parseInt(key.replace('juri', ''), 10);
      return !Number.isNaN(jNum) && jNum >= 1 && jNum <= jumlahJuri;
    })
    .map(([, val]) => val)
    .filter((v) => typeof v === 'number' && !Number.isNaN(v));
}

export function getSeniKebenaranSum(p: Pick<TGRPeserta, 'kebenaranScores'>, jumlahJuri: number = 5): number {
  const arr = getFilteredJudgeValues(p.kebenaranScores, jumlahJuri);
  return arr.reduce((sum, v) => sum + v, 0);
}

export function getSeniScoreStdDev(p: Pick<TGRPeserta, 'scores'>, jumlahJuri: number = 5): number {
  const arr = getFilteredJudgeValues(p.scores, jumlahJuri);
  if (arr.length <= 1) return 0;
  const mean = arr.reduce((acc, v) => acc + v, 0) / arr.length;
  const variance = arr.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / arr.length;
  return Math.sqrt(variance);
}

/**
 * IPSI Seni Ranking Comparator:
 * 1. Valid (non-disqualified) before Disqualified
 * 2. finalScore descending
 * 3. Total Kebenaran Gerak descending
 * 4. Total Deductions ascending
 * 5. Selisih waktu tampil terhadap 180 detik ascending
 * 6. Standard deviation ascending
 * 7. Dewan Decision Score descending
 * 8. No Undian / No Urut ascending
 */
export function compareSeniPesertaIPSI(a: TGRPeserta, b: TGRPeserta, jumlahJuri: number = 5): number {
  const disqA = isPesertaDisqualified(a) ? 1 : 0;
  const disqB = isPesertaDisqualified(b) ? 1 : 0;
  if (disqA !== disqB) return disqA - disqB;

  const scoreA = a.finalScore ?? -999;
  const scoreB = b.finalScore ?? -999;
  if (scoreB !== scoreA) return scoreB - scoreA;

  const kebA = getSeniKebenaranSum(a, jumlahJuri);
  const kebB = getSeniKebenaranSum(b, jumlahJuri);
  if (kebB !== kebA) return kebB - kebA;

  const penaltyA = a.deductions || 0;
  const penaltyB = b.deductions || 0;
  if (penaltyA !== penaltyB) return penaltyA - penaltyB;

  const diffA = Math.abs((a.waktuTampil || 0) - 180);
  const diffB = Math.abs((b.waktuTampil || 0) - 180);
  if (diffA !== diffB) return diffA - diffB;

  const stdDevA = getSeniScoreStdDev(a, jumlahJuri);
  const stdDevB = getSeniScoreStdDev(b, jumlahJuri);
  if (stdDevA !== stdDevB) return stdDevA - stdDevB;

  const decA = a.dewanDecisionScore || 0;
  const decB = b.dewanDecisionScore || 0;
  if (decB !== decA) return decB - decA;

  return (a.noUndian || a.noUrut || 0) - (b.noUndian || b.noUrut || 0);
}

/**
 * Computes and mutates `rankingInPool`, `ranking`, and `rankingInPartai` strictly per Pool
 * (scoped by Kategori + Usia + Gender + Pool) and per Partai.
 */
export function recalculateSeniPoolRankingsInPlace(pesertaList: TGRPeserta[], jumlahJuri: number = 5): void {
  if (!Array.isArray(pesertaList)) return;

  pesertaList.forEach((p) => {
    if (p.finalScore === undefined) {
      delete p.ranking;
      delete p.rankingInPool;
      delete p.rankingInPartai;
    }
  });

  // 1. Per-Pool Ranking: scoped strictly by (Kategori + Usia + Gender + Pool)
  const poolGroups = new Map<string, TGRPeserta[]>();
  pesertaList.forEach((p) => {
    if (p.finalScore === undefined) return;
    const key = getSeniPoolGroupKey(p);
    if (!poolGroups.has(key)) poolGroups.set(key, []);
    poolGroups.get(key)!.push(p);
  });

  poolGroups.forEach((group) => {
    const sorted = [...group].sort((a, b) => compareSeniPesertaIPSI(a, b, jumlahJuri));
    sorted.forEach((p, idx) => {
      const rank = idx + 1;
      p.rankingInPool = rank;
      // Keep `ranking` aligned with per-pool rank so all panels show consistent pool rank
      p.ranking = rank;
    });
  });

  // 2. Per-Partai Ranking: scoped by partaiNumber / partai / poolGroupKey
  const partaiGroups = new Map<string, TGRPeserta[]>();
  pesertaList.forEach((p) => {
    if (p.finalScore === undefined) return;
    const partaiKey = p.partaiNumber !== undefined
      ? `PARTAI_${p.partaiNumber}`
      : p.partai
        ? p.partai.replace(/\s+/g, ' ').trim().toUpperCase()
        : getSeniPoolGroupKey(p);
    if (!partaiGroups.has(partaiKey)) partaiGroups.set(partaiKey, []);
    partaiGroups.get(partaiKey)!.push(p);
  });

  partaiGroups.forEach((group) => {
    const sorted = [...group].sort((a, b) => compareSeniPesertaIPSI(a, b, jumlahJuri));
    sorted.forEach((p, idx) => {
      p.rankingInPartai = idx + 1;
    });
  });
}

function comparePoolNames(a: string, b: string): number {
  const isFinalA = a.toLowerCase().includes('final');
  const isFinalB = b.toLowerCase().includes('final');
  if (isFinalA !== isFinalB) return isFinalA ? 1 : -1;
  return a.localeCompare(b, 'id', { numeric: true, sensitivity: 'base' });
}

/**
 * Groups all Seni/TGR participants into ordered Per-Pool groups with accurate live rankings.
 */
export function groupSeniParticipantsByPool(
  pesertaList: TGRPeserta[],
  jumlahJuri: number = 5
): SeniPoolStandingGroup[] {
  if (!Array.isArray(pesertaList) || pesertaList.length === 0) return [];

  const groupsMap = new Map<string, {
    poolKey: string;
    categoryKey: string;
    poolName: string;
    kategori: string;
    usia: string;
    gender: 'Putra' | 'Putri';
    isFinalPool: boolean;
    rawList: TGRPeserta[];
  }>();

  pesertaList.forEach((p) => {
    const poolName = normalizePoolLabel(p);
    const poolKey = getSeniPoolGroupKey(p);
    const categoryKey = getSeniCategoryKey(p);
    const kategori = (p.kategori || 'Tunggal').trim();
    const usia = (p.usia || 'Dewasa').trim();
    const gender: 'Putra' | 'Putri' = p.gender === 'Putri' ? 'Putri' : 'Putra';
    const isFinalPool = Boolean(p.isFinalPool) || poolName.toLowerCase().includes('final');

    if (!groupsMap.has(poolKey)) {
      groupsMap.set(poolKey, {
        poolKey,
        categoryKey,
        poolName,
        kategori,
        usia,
        gender,
        isFinalPool,
        rawList: []
      });
    }
    groupsMap.get(poolKey)!.rawList.push(p);
  });

  const result: SeniPoolStandingGroup[] = [];

  groupsMap.forEach((grp) => {
    const scored = grp.rawList
      .filter((p) => p.finalScore !== undefined)
      .sort((a, b) => compareSeniPesertaIPSI(a, b, jumlahJuri))
      .map((p, idx) => ({
        ...p,
        rankingInPool: idx + 1,
        ranking: idx + 1
      }));

    const unscored = grp.rawList
      .filter((p) => p.finalScore === undefined)
      .sort((a, b) => (a.noUndian || a.noUrut || 0) - (b.noUndian || b.noUrut || 0));

    const combined = [...scored, ...unscored];
    const isLive = combined.some((p) => p.status === 'Sedang Tampil');
    const isCompleted = combined.length > 0 && scored.length === combined.length;

    result.push({
      poolKey: grp.poolKey,
      categoryKey: grp.categoryKey,
      poolName: grp.poolName,
      kategori: grp.kategori,
      usia: grp.usia,
      gender: grp.gender,
      title: `${grp.kategori} • ${grp.gender} • ${grp.usia} • ${grp.poolName}`,
      pesertaList: combined,
      scoredCount: scored.length,
      totalCount: combined.length,
      isCompleted,
      isLive,
      isFinalPool: grp.isFinalPool
    });
  });

  return result.sort((a, b) => {
    const katCmp = a.kategori.localeCompare(b.kategori, 'id', { sensitivity: 'base' });
    if (katCmp !== 0) return katCmp;
    const genCmp = a.gender.localeCompare(b.gender, 'id', { sensitivity: 'base' });
    if (genCmp !== 0) return genCmp;
    const usiaCmp = a.usia.localeCompare(b.usia, 'id', { sensitivity: 'base' });
    if (usiaCmp !== 0) return usiaCmp;
    return comparePoolNames(a.poolName, b.poolName);
  });
}

export function extractTandingPoolName(cat: Pick<BaganCategory, 'pool' | 'name'>): string {
  if (cat.pool && cat.pool.trim()) return cat.pool.trim();
  const match = (cat.name || '').match(/(Pool\s+[A-Z0-9]+|Pool\s+Final)/i);
  if (match && match[1]) return match[1].trim();
  return 'Pool A';
}

const ROUND_RANK: Record<string, number> = {
  thirtysecond: 1,
  sixteenth: 2,
  eighth: 3,
  quarter: 4,
  semi: 5,
  final: 6
};

export function computeTandingPoolStandings(
  categories: BaganCategory[] = [],
  histories: MatchHistory[] = []
): TandingPoolStandingGroup[] {
  if (!Array.isArray(categories) || categories.length === 0) return [];

  return categories.map((cat) => {
    const poolName = extractTandingPoolName(cat);
    const matches = Array.isArray(cat.matches) ? cat.matches : [];
    const athleteMap = new Map<string, Omit<TandingPoolAthleteStanding, 'rank'>>();

    const ensureAthlete = (namaRaw: string, kontingenRaw: string) => {
      const nama = (namaRaw || '').trim();
      const kontingen = (kontingenRaw || '').trim();
      if (!nama || nama.toUpperCase() === 'BYE') return null;
      const key = `${nama.toLowerCase()}__${kontingen.toLowerCase()}`;
      if (!athleteMap.has(key)) {
        athleteMap.set(key, {
          nama,
          kontingen: kontingen || '-',
          wins: 0,
          losses: 0,
          matchesPlayed: 0,
          pointsFor: 0,
          pointsAgainst: 0,
          pointDiff: 0,
          furthestRoundRank: 0,
          medal: null,
          statusLabel: 'Terjadwal'
        });
      }
      return athleteMap.get(key)!;
    };

    // Register all real athletes across the bracket
    matches.forEach((m) => {
      ensureAthlete(m.atletMerah?.nama || '', m.atletMerah?.kontingen || '');
      ensureAthlete(m.atletBiru?.nama || '', m.atletBiru?.kontingen || '');
    });

    // Accumulate match wins, losses, round reach, and points from histories
    let completedMatches = 0;
    matches.forEach((m) => {
      const merahNama = (m.atletMerah?.nama || '').trim();
      const biruNama = (m.atletBiru?.nama || '').trim();
      const isByeMatch = merahNama.toUpperCase() === 'BYE' || biruNama.toUpperCase() === 'BYE';

      if (m.winner) {
        completedMatches++;
      }

      const redRec = ensureAthlete(merahNama, m.atletMerah?.kontingen || '');
      const blueRec = ensureAthlete(biruNama, m.atletBiru?.kontingen || '');
      const roundBase = ROUND_RANK[m.round] || 1;

      if (!m.winner) return;

      // Look up score history if available
      const matchedHist = histories.find((h) => {
        const hMerah = (h.atletMerah?.nama || '').trim().toLowerCase();
        const hBiru = (h.atletBiru?.nama || '').trim().toLowerCase();
        const mMerahL = merahNama.toLowerCase();
        const mBiruL = biruNama.toLowerCase();
        const samePair =
          (hMerah === mMerahL && hBiru === mBiruL) ||
          (hMerah === mBiruL && hBiru === mMerahL);
        if (!samePair) return false;
        if (m.partai && h.partai) {
          const cleanM = m.partai.replace(/\D/g, '');
          const cleanH = h.partai.replace(/\D/g, '');
          if (cleanM && cleanH && cleanM !== cleanH) return false;
        }
        return true;
      });

      const redScore = matchedHist
        ? matchedHist.atletMerah.nama.trim().toLowerCase() === merahNama.toLowerCase()
          ? matchedHist.skorAkhirMerah
          : matchedHist.skorAkhirBiru
        : 0;
      const blueScore = matchedHist
        ? matchedHist.atletBiru.nama.trim().toLowerCase() === biruNama.toLowerCase()
          ? matchedHist.skorAkhirBiru
          : matchedHist.skorAkhirMerah
        : 0;

      if (m.winner === 'merah') {
        if (redRec && !isByeMatch) {
          redRec.wins += 1;
          redRec.matchesPlayed += 1;
          redRec.pointsFor += redScore;
          redRec.pointsAgainst += blueScore;
          redRec.pointDiff = redRec.pointsFor - redRec.pointsAgainst;
        }
        if (redRec) {
          const winRank = m.round === 'final' ? 10 : roundBase + 1;
          if (winRank > redRec.furthestRoundRank) redRec.furthestRoundRank = winRank;
          if (m.round === 'final') {
            redRec.medal = 'gold';
            redRec.statusLabel = 'Juara 1 (Emas)';
          } else if (redRec.furthestRoundRank > 0 && !redRec.medal) {
            redRec.statusLabel = 'Lolos Babak Berikutnya';
          }
        }
        if (blueRec && !isByeMatch) {
          blueRec.losses += 1;
          blueRec.matchesPlayed += 1;
          blueRec.pointsFor += blueScore;
          blueRec.pointsAgainst += redScore;
          blueRec.pointDiff = blueRec.pointsFor - blueRec.pointsAgainst;
        }
        if (blueRec) {
          const loseRank = m.round === 'final' ? 9 : roundBase;
          if (loseRank > blueRec.furthestRoundRank) blueRec.furthestRoundRank = loseRank;
          if (m.round === 'final') {
            blueRec.medal = 'silver';
            blueRec.statusLabel = 'Juara 2 (Perak)';
          } else if (m.round === 'semi' && !blueRec.medal) {
            blueRec.medal = 'bronze';
            blueRec.statusLabel = 'Juara 3 Bersama';
          } else if (!blueRec.medal) {
            blueRec.statusLabel = 'Gugur';
          }
        }
      } else if (m.winner === 'biru') {
        if (blueRec && !isByeMatch) {
          blueRec.wins += 1;
          blueRec.matchesPlayed += 1;
          blueRec.pointsFor += blueScore;
          blueRec.pointsAgainst += redScore;
          blueRec.pointDiff = blueRec.pointsFor - blueRec.pointsAgainst;
        }
        if (blueRec) {
          const winRank = m.round === 'final' ? 10 : roundBase + 1;
          if (winRank > blueRec.furthestRoundRank) blueRec.furthestRoundRank = winRank;
          if (m.round === 'final') {
            blueRec.medal = 'gold';
            blueRec.statusLabel = 'Juara 1 (Emas)';
          } else if (blueRec.furthestRoundRank > 0 && !blueRec.medal) {
            blueRec.statusLabel = 'Lolos Babak Berikutnya';
          }
        }
        if (redRec && !isByeMatch) {
          redRec.losses += 1;
          redRec.matchesPlayed += 1;
          redRec.pointsFor += redScore;
          redRec.pointsAgainst += blueScore;
          redRec.pointDiff = redRec.pointsFor - redRec.pointsAgainst;
        }
        if (redRec) {
          const loseRank = m.round === 'final' ? 9 : roundBase;
          if (loseRank > redRec.furthestRoundRank) redRec.furthestRoundRank = loseRank;
          if (m.round === 'final') {
            redRec.medal = 'silver';
            redRec.statusLabel = 'Juara 2 (Perak)';
          } else if (m.round === 'semi' && !redRec.medal) {
            redRec.medal = 'bronze';
            redRec.statusLabel = 'Juara 3 Bersama';
          } else if (!redRec.medal) {
            redRec.statusLabel = 'Gugur';
          }
        }
      }
    });

    const sortedRaw = Array.from(athleteMap.values()).sort((a, b) => {
      if (b.furthestRoundRank !== a.furthestRoundRank) return b.furthestRoundRank - a.furthestRoundRank;
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.pointDiff !== a.pointDiff) return b.pointDiff - a.pointDiff;
      if (b.pointsFor !== a.pointsFor) return b.pointsFor - a.pointsFor;
      return (a.nama || '').localeCompare(b.nama || '', 'id', { sensitivity: 'base' });
    });

    const standings: TandingPoolAthleteStanding[] = sortedRaw.map((row, idx) => {
      let rank = idx + 1;
      if (row.medal === 'gold') rank = 1;
      else if (row.medal === 'silver') rank = 2;
      else if (row.medal === 'bronze') rank = 3;
      return { ...row, rank };
    });

    return {
      categoryId: cat.id,
      categoryName: cat.name,
      kelas: cat.kelas || cat.name,
      gender: cat.gender || 'Putra',
      usia: cat.usia || 'Dewasa',
      poolName,
      gelanggang: cat.gelanggang,
      arenaId: cat.arenaId,
      totalMatches: matches.length,
      completedMatches,
      standings
    };
  });
}
