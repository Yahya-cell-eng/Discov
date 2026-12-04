import React, { useState, useRef, useEffect, useMemo } from 'react';
import { TGRState, TGRPeserta } from '../types';
import { playBeep } from '../utils/sound';
import { motion, AnimatePresence } from 'motion/react';
import { jsPDF } from 'jspdf';
import { QRCodeSVG } from 'qrcode.react';
import TGRRegistrasiDataPanel from './TGRRegistrasiDataPanel';
import SekretarisSeniMultiPesertaPanel from './SekretarisSeniMultiPesertaPanel';
import { generateAllMatchesReportPdf } from '../utils/generateMatchReportPdf';
import UploadJadwalModal from './UploadJadwalModal';
import { 
  ArrowLeft, UserPlus, Trash2, Edit3, Check, Star, Settings, 
  Timer, Play, Pause, RotateCcw, Award, CheckSquare, RefreshCw, LogIn, ChevronRight, FileSpreadsheet,
  QrCode, HelpCircle, Sun, Moon, FileText, CheckCircle, Download, Upload, Info, X, Users, Maximize2, Minimize2,
  Image as ImageIcon, Trophy, Sparkles, BarChart3, ListOrdered, Search
} from 'lucide-react';
import TGRJuriScoreDistributionChart from './TGRJuriScoreDistributionChart';
import { getPublicAppOrigin } from '../utils/defaultClientState';
import { groupSeniParticipantsByPool, isPesertaDisqualified, normalizePoolLabel } from '../utils/poolRankingUtils';

interface TGRSekretarisPanelProps {
  state: TGRState;
  dispatch: (type: string, payload?: any) => Promise<any>;
  onBack: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

export default function TGRSekretarisPanel({ state, dispatch, onBack, theme, onToggleTheme }: TGRSekretarisPanelProps) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showRegistrasiPage, setShowRegistrasiPage] = useState(false);
  const [showEvaluationChart, setShowEvaluationChart] = useState(false);
  const [rosterViewMode, setRosterViewMode] = useState<'urutan' | 'klasemen_pool'>('urutan');

  const poolGroups = useMemo(
    () => groupSeniParticipantsByPool(state.pesertaList || [], state.jumlahJuri),
    [state.pesertaList, state.jumlahJuri]
  );

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const toggleFullscreen = () => {
    playBeep('click');
    const elem = document.documentElement;
    if (!document.fullscreenElement) {
      elem.requestFullscreen().catch(err => console.warn(err));
    } else {
      document.exitFullscreen().catch(err => console.warn(err));
    }
  };

  const [isAuthenticated, setIsAuthenticated] = useState(true);
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');

  // Custom dialog states (to avoid sandboxed iframe blocking of window.alert/confirm)
  const [customConfirm, setCustomConfirm] = useState<{
    show: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const [customAlert, setCustomAlert] = useState<{
    show: boolean;
    title: string;
    message: string;
  } | null>(null);

  const showCustomAlert = (title: string, message: string) => {
    setCustomAlert({ show: true, title, message });
  };

  const showCustomConfirm = (title: string, message: string, onConfirm: () => void) => {
    setCustomConfirm({ show: true, title, message, onConfirm });
  };

  // Tab state: 'roster' | 'control' | 'corrections' | 'rekap' | 'pool_multi'
  const [activeTab, setActiveTab] = useState<'roster' | 'control' | 'corrections' | 'rekap' | 'pool_multi'>('control');

  // Modals state
  const [showAddModal, setShowAddModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showLogoEventModal, setShowLogoEventModal] = useState(false);
  const [showUploadJadwalModal, setShowUploadJadwalModal] = useState(false);
  const [uploadScheduleToast, setUploadScheduleToast] = useState<string | null>(null);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState('');
  const [editingPeserta, setEditingPeserta] = useState<TGRPeserta | null>(null);

  const handleApplyUploadedSchedule = async (params: {
    tandingCategories: any[];
    seniPesertaList: TGRPeserta[];
    targetArena: 'current' | 'all';
    mode: 'tanding' | 'seni' | 'all';
    rawSummary: any;
  }) => {
    const { tandingCategories, seniPesertaList, targetArena, mode, rawSummary } = params;

    if (targetArena === 'all') {
      await dispatch('DISTRIBUTE_EXCEL_ALL_ARENAS', {
        tandingCategories: (mode === 'tanding' || mode === 'all') ? tandingCategories : [],
        seniPesertaList: (mode === 'seni' || mode === 'all') ? seniPesertaList : []
      });
    } else {
      if ((mode === 'seni' || mode === 'all') && seniPesertaList.length > 0) {
        await dispatch('UPDATE_TGR_PESERTA_LIST', { pesertaList: seniPesertaList });
        await dispatch('TGR_UPDATE_PESERTA', { action: 'sync_list', pesertaList: seniPesertaList });
        try {
          localStorage.setItem('tgr_peserta_list', JSON.stringify(seniPesertaList));
        } catch (e) {
          console.error(e);
        }
      }
      if ((mode === 'tanding' || mode === 'all') && tandingCategories.length > 0) {
        await dispatch('UPDATE_BAGAN_CATEGORIES', { categories: tandingCategories });
        try {
          localStorage.setItem('silat_bagan_categories', JSON.stringify(tandingCategories));
        } catch (e) {
          console.error(e);
        }
      }
    }

    await dispatch('TGR_ADD_AUDIT_LOG', {
      user: 'Sekretaris Seni',
      action: `Mengunggah & menerapkan jadwal resmi (${rawSummary.totalRows} partai)`
    });

    setUploadScheduleToast(`Berhasil mengimpor & menerapkan ${rawSummary.totalRows} data jadwal ke arena!`);
    setTimeout(() => setUploadScheduleToast(null), 5000);
  };

  // Preset Logos (Standard high-res vector emblems)
  const PRESET_LOGOS = {
    ipsi: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><polygon points="50,5 93,36 77,87 23,87 7,36" fill="%23065f2a" stroke="%23f59e0b" stroke-width="3.5"/><circle cx="50" cy="50" r="28" fill="none" stroke="%23ffffff" stroke-width="1.5"/><circle cx="50" cy="50" r="24" fill="%230b7336" stroke="%23ffffff" stroke-width="1.5"/><path d="M50,26 L50,70 M30,50 L70,50" stroke="%23ffffff" stroke-width="3" stroke-linecap="round"/><circle cx="50" cy="50" r="11" fill="%23dc2626" stroke="%23ffffff" stroke-width="1.5"/><circle cx="50" cy="50" r="3.5" fill="%23ffffff"/></svg>`,
    kemenpora: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="45" fill="%23b91c1c" stroke="%23f59e0b" stroke-width="3"/><path d="M50 20 L60 40 L82 42 L65 58 L70 80 L50 68 L30 80 L35 58 L18 42 L40 40 Z" fill="%23fef08a"/><circle cx="50" cy="50" r="16" fill="%230284c7"/><text x="50" y="54" font-size="7" font-weight="900" fill="%23ffffff" text-anchor="middle" font-family="sans-serif">INDONESIA</text></svg>`,
    silat: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><path d="M60 10 L105 35 L105 85 L60 110 L15 85 L15 35 Z" fill="%23002277" stroke="%2338bdf8" stroke-width="3"/><path d="M40 60 L60 40 L80 60 L60 80 Z" fill="%2300a859" stroke="%23ffffff" stroke-width="2"/><text x="60" y="65" font-size="10" font-weight="900" fill="%23ffffff" text-anchor="middle" font-family="sans-serif">PENCAK SILAT</text><text x="60" y="98" font-size="8" font-weight="bold" fill="%23facc15" text-anchor="middle" font-family="sans-serif">TGR SENI</text></svg>`
  };

  const PRESET_EVENT_NAMES = [
    'KEJUARAAN NASIONAL PENCAK SILAT IPSI 2026',
    'PIALA KEMENPORA PENCAK SILAT 2026',
    'KEJURDA PENCAK SILAT SENI TGR 2026',
    'PEKAN OLAHRAGA PELAJAR PENCAK SILAT 2026',
    'SIRKUIT NASIONAL PENCAK SILAT INDONESIA 2026'
  ];

  // Form states
  const [formNama, setFormNama] = useState('');
  const [formKontingen, setFormKontingen] = useState('');
  const [formKategori, setFormKategori] = useState<string>('Jurus Tunggal Tangan Kosong');
  const [formNoUrut, setFormNoUrut] = useState<number>(1);

  // Event info form states (synced with actual state values)
  const [formNamaEvent, setFormNamaEvent] = useState(state.namaEvent);
  const [formGelanggang, setFormGelanggang] = useState(state.gelanggang);
  const [formPartai, setFormPartai] = useState(state.partai || 'PARTAI 1');
  const [formBabak, setFormBabak] = useState(state.babak || 'FINAL');
  const [formJumlahJuri, setFormJumlahJuri] = useState<number>(state.jumlahJuri);
  const [formSelectedWaktu, setFormSelectedWaktu] = useState<number>(state.selectedWaktu);

  // Modal Pilih Partai Seni
  const [showPilihPartaiModal, setShowPilihPartaiModal] = useState(false);
  const [partaiSearchQuery, setPartaiSearchQuery] = useState('');
  const [customPartaiInput, setCustomPartaiInput] = useState('');

  const handleSelectSeniPartai = async (partaiStr: string, pesertaId?: string) => {
    playBeep('valid');
    const clean = partaiStr.trim();
    setFormPartai(clean);
    await dispatch('TGR_UPDATE_EVENT_INFO', {
      partai: clean
    });
    if (pesertaId) {
      await dispatch('TGR_SET_ACTIVE_PESERTA', { pesertaId });
    }
    setSaveSuccessMsg(`Partai diatur ke ${clean}`);
    setTimeout(() => setSaveSuccessMsg(''), 3000);
    setShowPilihPartaiModal(false);
    setCustomPartaiInput('');
  };

  // Logo input refs
  const fileInputKiriRef = useRef<HTMLInputElement>(null);
  const fileInputTengahRef = useRef<HTMLInputElement>(null);
  const fileInputKananRef = useRef<HTMLInputElement>(null);

  const handleLogoUpload = (position: 'kiri' | 'tengah' | 'kanan', e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showCustomAlert('File Tidak Valid', 'Format file harus berupa gambar (PNG, JPG, SVG, WebP).');
      return;
    }

    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result as string;
      playBeep('valid');
      const payload: any = {};
      if (position === 'kiri') payload.logoKiri = base64;
      if (position === 'tengah') payload.logoTengah = base64;
      if (position === 'kanan') payload.logoKanan = base64;
      
      await dispatch('TGR_UPLOAD_LOGOS', payload);
      await dispatch('TGR_ADD_AUDIT_LOG', {
        user: 'Sekretaris',
        action: `Mengunggah logo ${position} kejuaraan TGR`
      });
      setSaveSuccessMsg(`Logo ${position} berhasil diunggah!`);
      setTimeout(() => setSaveSuccessMsg(''), 3000);
    };
    reader.readAsDataURL(file);
    // Reset the input value so selecting the same file again triggers change
    e.target.value = '';
  };

  const handleRemoveSingleLogo = async (position: 'kiri' | 'tengah' | 'kanan') => {
    playBeep('warning');
    const payload: any = {};
    if (position === 'kiri') payload.logoKiri = null;
    if (position === 'tengah') payload.logoTengah = null;
    if (position === 'kanan') payload.logoKanan = null;
    await dispatch('TGR_UPLOAD_LOGOS', payload);
    await dispatch('TGR_ADD_AUDIT_LOG', {
      user: 'Sekretaris',
      action: `Menghapus logo ${position} kejuaraan seni TGR`
    });
    setSaveSuccessMsg(`Logo ${position} berhasil dihapus!`);
    setTimeout(() => setSaveSuccessMsg(''), 3000);
  };

  const handleResetAllLogos = async () => {
    showCustomConfirm('Reset Semua Logo', 'Apakah Anda yakin ingin menghapus semua logo monitor (Kiri, Tengah, Kanan)?', async () => {
      playBeep('warning');
      await dispatch('TGR_UPLOAD_LOGOS', { logoKiri: null, logoKanan: null, logoTengah: null });
      await dispatch('TGR_ADD_AUDIT_LOG', {
        user: 'Sekretaris',
        action: 'Mereset semua logo layar monitor kejuaraan seni TGR'
      });
      setSaveSuccessMsg('Semua logo berhasil dihapus!');
      setTimeout(() => setSaveSuccessMsg(''), 3000);
    });
  };

  const handleApplyPresetLogo = async (position: 'kiri' | 'tengah' | 'kanan', presetKey: 'ipsi' | 'kemenpora' | 'silat') => {
    playBeep('valid');
    const presetData = PRESET_LOGOS[presetKey];
    if (!presetData) return;
    const payload: any = {};
    if (position === 'kiri') payload.logoKiri = presetData;
    if (position === 'tengah') payload.logoTengah = presetData;
    if (position === 'kanan') payload.logoKanan = presetData;
    await dispatch('TGR_UPLOAD_LOGOS', payload);
    await dispatch('TGR_ADD_AUDIT_LOG', {
      user: 'Sekretaris',
      action: `Menerapkan preset logo ${presetKey.toUpperCase()} pada posisi ${position} seni TGR`
    });
    setSaveSuccessMsg(`Preset logo ${presetKey.toUpperCase()} berhasil diterapkan!`);
    setTimeout(() => setSaveSuccessMsg(''), 3000);
  };

  const handleSaveNamaEventOnly = async (nameToSave?: string) => {
    const finalName = (nameToSave !== undefined ? nameToSave : formNamaEvent).trim();
    if (!finalName) {
      showCustomAlert('Nama Kejuaraan Kosong', 'Harap masukkan nama kejuaraan.');
      return;
    }
    playBeep('valid');
    await dispatch('TGR_UPDATE_EVENT_INFO', {
      namaEvent: finalName
    });
    await dispatch('TGR_ADD_AUDIT_LOG', {
      user: 'Sekretaris',
      action: `Memperbarui nama kejuaraan seni TGR menjadi: ${finalName}`
    });
    setFormNamaEvent(finalName);
    setSaveSuccessMsg('Nama kejuaraan berhasil disimpan!');
    setTimeout(() => setSaveSuccessMsg(''), 3000);
  };

  // Sync settings when state changes from other devices
  useEffect(() => {
    console.log("[TGRSekretarisPanel] Verified state updates:", {
      namaEvent: state.namaEvent,
      gelanggang: state.gelanggang,
      partai: state.partai,
      babak: state.babak,
      jumlahJuri: state.jumlahJuri,
      activePesertaId: state.activePesertaId,
      pesertaCount: state.pesertaList?.length || 0,
      sessionStatus: state.sessionStatus
    });

    if (state.pesertaList) {
      state.pesertaList.forEach((p, i) => {
        if (!p.scores) {
          console.warn(`[TGRSekretarisPanel] Peserta "${p.nama}" at index ${i} has undefined scores object. Auto-healing to Empty.`);
          p.scores = {};
        }
        if (!p.kebenaranScores) {
          console.warn(`[TGRSekretarisPanel] Peserta "${p.nama}" at index ${i} has undefined kebenaranScores object. Auto-healing to Empty.`);
          p.kebenaranScores = {};
        }
      });
    }

    setFormNamaEvent(state.namaEvent);
    setFormGelanggang(state.gelanggang);
    setFormPartai(state.partai || 'PARTAI 1');
    setFormBabak(state.babak || 'FINAL');
    setFormJumlahJuri(state.jumlahJuri);
    setFormSelectedWaktu(state.selectedWaktu);
  }, [state.namaEvent, state.gelanggang, state.partai, state.babak, state.jumlahJuri, state.selectedWaktu, state.pesertaList]);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (password === 'sekretaris2026') {
      playBeep('valid');
      setIsAuthenticated(true);
      setLoginError('');
    } else {
      playBeep('warning');
      setLoginError('Sandi sekretaris salah! Gunakan: sekretaris2026');
    }
  };

  const handleOpenAddModal = () => {
    playBeep('click');
    setEditingPeserta(null);
    setFormNama('');
    setFormKontingen('');
    setFormKategori('Jurus Tunggal Tangan Kosong');
    setFormNoUrut(state.pesertaList.length + 1);
    setShowAddModal(true);
  };

  const handleOpenEditModal = (p: TGRPeserta) => {
    playBeep('click');
    setEditingPeserta(p);
    setFormNama(p.nama);
    setFormKontingen(p.kontingen);
    setFormKategori(p.kategori);
    setFormNoUrut(p.noUrut);
    setShowAddModal(true);
  };

  const handleSavePeserta = async (e: React.FormEvent) => {
    e.preventDefault();
    playBeep('valid');

    const payloadPeserta = {
      id: editingPeserta ? editingPeserta.id : Math.random().toString(36).substring(2),
      nama: formNama,
      kontingen: formKontingen,
      kategori: formKategori,
      noUrut: formNoUrut
    };

    await dispatch('TGR_UPDATE_PESERTA', {
      action: editingPeserta ? 'edit' : 'add',
      peserta: payloadPeserta
    });

    await dispatch('TGR_ADD_AUDIT_LOG', {
      user: 'Sekretaris',
      action: `${editingPeserta ? 'Mengupdate' : 'Menambahkan'} peserta TGR: ${formNama} (${formKontingen})`
    });

    setShowAddModal(false);
  };

  const handleDeletePeserta = (id: string, nama: string) => {
    showCustomConfirm(
      'HAPUS PESERTA',
      `Apakah Anda yakin ingin menghapus peserta ${nama}? Tindakan ini tidak dapat dibatalkan.`,
      async () => {
        playBeep('warning');
        await dispatch('TGR_UPDATE_PESERTA', {
          action: 'delete',
          pesertaId: id
        });

        await dispatch('TGR_ADD_AUDIT_LOG', {
          user: 'Sekretaris',
          action: `Menghapus peserta TGR: ${nama}`
        });
      }
    );
  };

  const handleSetActivePeserta = async (pesertaId: string) => {
    playBeep('click');
    await dispatch('TGR_SET_ACTIVE_PESERTA', { pesertaId });
    await dispatch('TGR_ADD_AUDIT_LOG', {
      user: 'Sekretaris',
      action: `Menetapkan peserta ID ${pesertaId} sebagai aktif di arena TGR`
    });
  };

  const handleUpdateEventSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    playBeep('valid');

    await dispatch('TGR_UPDATE_EVENT_INFO', {
      namaEvent: formNamaEvent,
      gelanggang: formGelanggang,
      partai: formPartai,
      babak: formBabak,
      jumlahJuri: formJumlahJuri,
      selectedWaktu: formSelectedWaktu
    });

    await dispatch('TGR_ADD_AUDIT_LOG', {
      user: 'Sekretaris',
      action: `Mengupdate konfigurasi gelanggang TGR: Juri = ${formJumlahJuri}, Partai = ${formPartai}, Babak = ${formBabak}`
    });
  };

  const toggleTimer = async () => {
    playBeep('click');
    if (state.timerActive) {
      await dispatch('TGR_PAUSE_TIMER');
    } else {
      await dispatch('TGR_START_TIMER');
    }
  };

  // Shortcut Tombol SPASI untuk Mulai / Jeda Timer Seni (TGR)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ' || e.keyCode === 32) {
        const target = e.target as HTMLElement;
        const tagName = target?.tagName?.toLowerCase();
        if (tagName === 'input' || tagName === 'textarea' || target?.isContentEditable) {
          return;
        }
        e.preventDefault();
        toggleTimer();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [state.timerActive]);

  const resetTimer = async () => {
    playBeep('click');
    await dispatch('TGR_RESET_TIMER');
  };

  // Seeding sample data
  const handleGenerateSampleData = async () => {
    playBeep('valid');
    const samples = [
      { nama: "Ahmad Fauzi", kontingen: "DKI Jakarta", kategori: "Tunggal" as const, noUrut: 1 },
      { nama: "Siti Rahmawati", kontingen: "Jawa Barat", kategori: "Tunggal" as const, noUrut: 2 },
      { nama: "Dewa-Sena (Duo)", kontingen: "Bali", kategori: "Ganda" as const, noUrut: 3 },
      { nama: "Regu Putra Merdeka", kontingen: "Jawa Timur", kategori: "Regu" as const, noUrut: 4 },
      { nama: "Rahmat Hidayat", kontingen: "Sumatera Barat", kategori: "Tunggal" as const, noUrut: 5 },
    ];

    for (const s of samples) {
      await dispatch('TGR_UPDATE_PESERTA', {
        action: 'add',
        peserta: {
          id: 'sample_' + Math.random().toString(36).substring(2),
          nama: s.nama,
          kontingen: s.kontingen,
          kategori: s.kategori,
          noUrut: s.noUrut
        }
      });
    }

    await dispatch('TGR_ADD_AUDIT_LOG', {
      user: 'Sekretaris',
      action: 'Menghasilkan 5 peserta simulasi / sampel TGR'
    });
  };

  // CSV Exporter (Per Pool Ranking)
  const handleDownloadCSV = () => {
    playBeep('valid');
    let csv = "\uFEFF"; // BOM for Excel formatting
    csv += 'No Urut,No Undian,Nama,Kontingen,Kategori,Gender,Usia,Pool,Final Score,Ranking Pool,Status,Deductions (Hukuman),Waktu Tampil\n';
    const sortedForCsv = poolGroups.flatMap(grp => grp.pesertaList);
    sortedForCsv.forEach(p => {
      const poolRank = isPesertaDisqualified(p) ? 'DISQ' : (p.rankingInPool ?? p.ranking ?? '-');
      csv += `${p.noUrut},${p.noUndian || p.noUrut},"${p.nama}","${p.kontingen}","${p.kategori}","${p.gender || 'Putra'}","${p.usia || 'Dewasa'}","${normalizePoolLabel(p)}",${p.finalScore !== undefined ? p.finalScore.toFixed(3) : '-'},${poolRank},"${p.status}",${p.deductions},"${p.waktuTampil ? formatTime(p.waktuTampil) : '-'}"\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Rekap_Nilai_Seni_PerPool_${state.namaEvent.replace(/\s+/g, '_')}_${Date.now()}.csv`;
    a.click();
  };

  // PDF Exporter using jsPDF (Landscape official document layout grouped per Pool)
  const handleExportPDF = () => {
    playBeep('click');
    const doc = new jsPDF('l', 'mm', 'a4'); // landscape
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    
    let currentY = 18;
    
    const drawFrame = () => {
      doc.setDrawColor(217, 119, 6); // gold
      doc.setLineWidth(0.6);
      doc.rect(8, 8, pageWidth - 16, pageHeight - 16);
      doc.setDrawColor(30, 41, 59); // slate-800
      doc.setLineWidth(0.2);
      doc.rect(9, 9, pageWidth - 18, pageHeight - 18);
    };

    drawFrame();
    
    // Header
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42); // slate-900
    doc.text("REKAPITULASI RESMI HASIL SKORING KATEGORI SENI PER POOL (TGR)", pageWidth / 2, currentY, { align: "center" });
    currentY += 5;
    
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105); // slate-600
    doc.text("IKATAN PENCAK SILAT INDONESIA (IPSI) - DIGITAL SCORING SYSTEM", pageWidth / 2, currentY, { align: "center" });
    currentY += 5;
    
    // Divider line
    doc.setDrawColor(203, 213, 225); // slate-300
    doc.setLineWidth(0.3);
    doc.line(12, currentY, pageWidth - 12, currentY);
    currentY += 6;
    
    // Metadata Header Info Panel
    doc.setFillColor(248, 250, 252); // slate-50
    doc.setDrawColor(226, 232, 240);
    doc.rect(12, currentY, pageWidth - 24, 15, "FD");
    
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(`NAMA EVENT     : ${state.namaEvent.toUpperCase()}`, 16, currentY + 6);
    doc.text(`GELANGGANG    : ${state.gelanggang.toUpperCase()}`, 16, currentY + 11);
    doc.text(`TANGGAL CETAK  : ${new Date().toLocaleString('id-ID', { dateStyle: 'long', timeStyle: 'short' })} WIB`, pageWidth - 100, currentY + 6);
    doc.text(`JUMLAH JURI    : ${state.jumlahJuri} JURI | TOTAL POOL: ${poolGroups.length}`, pageWidth - 100, currentY + 11);
    currentY += 20;

    let startJudgesX = 120;
    const colWidth = 10;
    let endJudgesX = startJudgesX + state.jumlahJuri * colWidth;

    const drawPoolTableHeader = () => {
      doc.setFillColor(15, 23, 42); // slate-900
      doc.rect(12, currentY, pageWidth - 24, 8, "F");
      
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(255, 255, 255);
      
      doc.text("UNDIAN", 14, currentY + 5.5);
      doc.text("NAMA ATLET / TIM", 26, currentY + 5.5);
      doc.text("KONTINGEN", 66, currentY + 5.5);
      doc.text("POOL", 102, currentY + 5.5);
      
      for (let j = 1; j <= state.jumlahJuri; j++) {
        doc.text(`J${j}`, startJudgesX + (j - 1) * colWidth + 2, currentY + 5.5);
      }
      
      doc.text("HUKUM", endJudgesX + 3, currentY + 5.5);
      doc.text("WAKTU", endJudgesX + colWidth + 6, currentY + 5.5);
      doc.text("SKOR AKHIR", endJudgesX + colWidth * 2 + 10, currentY + 5.5);
      doc.text("RANK POOL", pageWidth - 32, currentY + 5.5);
      currentY += 8;
    };

    if (poolGroups.length === 0) {
      drawPoolTableHeader();
      doc.setDrawColor(226, 232, 240);
      doc.rect(12, currentY, pageWidth - 24, 8);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(51, 65, 85);
      doc.text("Belum ada data roster peserta terdaftar.", pageWidth / 2, currentY + 5.5, { align: "center" });
      currentY += 8;
    } else {
      poolGroups.forEach((grp) => {
        if (currentY > pageHeight - 42) {
          doc.addPage('a4', 'l');
          drawFrame();
          currentY = 16;
        }

        // Pool Banner
        doc.setFillColor(241, 245, 249);
        doc.setDrawColor(203, 213, 225);
        doc.rect(12, currentY, pageWidth - 24, 7, "FD");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(8.5);
        doc.setTextColor(15, 23, 42);
        doc.text(
          `${grp.kategori.toUpperCase()} • ${grp.gender.toUpperCase()} • ${grp.usia.toUpperCase()} — ${grp.poolName.toUpperCase()} (${grp.scoredCount}/${grp.totalCount} Selesai)`,
          16,
          currentY + 4.8
        );
        currentY += 7.5;

        drawPoolTableHeader();

        grp.pesertaList.forEach((p, index) => {
          if (currentY > pageHeight - 30) {
            doc.addPage('a4', 'l');
            drawFrame();
            currentY = 16;
            drawPoolTableHeader();
          }

          if (index % 2 === 0) {
            doc.setFillColor(248, 250, 252);
            doc.rect(12, currentY, pageWidth - 24, 8, "F");
          }
          
          doc.setDrawColor(226, 232, 240);
          doc.line(12, currentY + 8, pageWidth - 12, currentY + 8);
          
          doc.setFont("helvetica", "bold");
          doc.setFontSize(7.5);
          doc.setTextColor(15, 23, 42);
          doc.text(String(p.noUndian || p.noUrut), 16, currentY + 5.5);
          
          doc.setFont("helvetica", "normal");
          doc.setTextColor(51, 65, 85);
          doc.text((p.nama || '-').slice(0, 22), 26, currentY + 5.5);
          doc.text((p.kontingen || '-').slice(0, 18), 66, currentY + 5.5);
          doc.text(grp.poolName.slice(0, 10), 102, currentY + 5.5);
          
          for (let j = 1; j <= state.jumlahJuri; j++) {
            const sVal = p.scores ? p.scores[`juri${j}`] : undefined;
            const text = sVal !== undefined ? sVal.toFixed(2) : "-";
            doc.text(text, startJudgesX + (j - 1) * colWidth + 1, currentY + 5.5);
          }
          
          doc.text(p.deductions ? p.deductions.toFixed(3) : "0.000", endJudgesX + 3, currentY + 5.5);
          doc.text(p.waktuTampil ? formatTime(p.waktuTampil) : "00:00", endJudgesX + colWidth + 6, currentY + 5.5);
          
          doc.setFont("helvetica", "bold");
          doc.setTextColor(15, 23, 42);
          doc.text(p.finalScore !== undefined ? p.finalScore.toFixed(3) : "-", endJudgesX + colWidth * 2 + 10, currentY + 5.5);
          
          const poolRank = p.rankingInPool ?? p.ranking;
          const isDisq = isPesertaDisqualified(p);
          if (isDisq) {
            doc.setTextColor(220, 38, 38);
            doc.text("DISQ", pageWidth - 32, currentY + 5.5);
          } else if (poolRank === 1) {
            doc.setTextColor(217, 119, 6);
            doc.text("JUARA 1", pageWidth - 32, currentY + 5.5);
          } else if (poolRank === 2) {
            doc.setTextColor(100, 116, 139);
            doc.text("JUARA 2", pageWidth - 32, currentY + 5.5);
          } else if (poolRank === 3) {
            doc.setTextColor(180, 83, 9);
            doc.text("JUARA 3", pageWidth - 32, currentY + 5.5);
          } else {
            doc.setTextColor(100, 116, 139);
            doc.text(poolRank ? `RANK ${poolRank}` : "-", pageWidth - 32, currentY + 5.5);
          }
          
          currentY += 8;
        });

        currentY += 5;
      });
    }

    // Signatures
    currentY = Math.max(currentY + 12, pageHeight - 38);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    
    doc.text("Ketua Pertandingan,", 30, currentY);
    doc.text("Dewan Hakim TGR,", 110, currentY);
    doc.text("Sekretaris Pertandingan,", pageWidth - 70, currentY);
    
    doc.line(30, currentY + 14, 75, currentY + 14);
    doc.line(110, currentY + 14, 155, currentY + 14);
    doc.line(pageWidth - 70, currentY + 14, pageWidth - 25, currentY + 14);
    
    doc.setFont("helvetica", "bold");
    doc.text("( ________________________ )", 30, currentY + 18);
    doc.text("( ________________________ )", 110, currentY + 18);
    doc.text("( ________________________ )", pageWidth - 70, currentY + 18);

    doc.save(`Dokumen_Hasil_Seni_TGR_${state.namaEvent.replace(/\s+/g, '_')}_${Date.now()}.pdf`);
  };

  const handleExportAllPDF = () => {
    playBeep('click');
    generateAllMatchesReportPdf({
      state: {
        namaEvent: state.namaEvent,
        gelanggang: state.gelanggang,
        partai: '',
        kelas: '',
        gender: 'Putra',
        atletMerah: { nama: '', kontingen: '' },
        atletBiru: { nama: '', kontingen: '' },
        selectedWaktu: 180,
        timerActive: false,
        timerSeconds: 0,
        currentBabak: 1,
        matchStatus: 'idle',
        logoKanan: state.logoKanan,
        logoKiri: state.logoKiri,
        logoTengah: null,
        juriHits: [],
        scores: { merah: { babak1: 0, babak2: 0, babak3: 0, total: 0 }, biru: { babak1: 0, babak2: 0, babak3: 0, total: 0 } },
        dewanPenalties: { merah: { binaan1: false, binaan2: false, teguran1: false, teguran2: false, peringatan1: false, peringatan2: false, disqualified: false }, biru: { binaan1: false, binaan2: false, teguran1: false, teguran2: false, peringatan1: false, peringatan2: false, disqualified: false } },
        directPoints: { merah: 0, biru: 0 },
        verification: { active: false, type: null, votes: { juri1: null, juri2: null, juri3: null }, result: null },
        lastValidScore: null,
        winner: null
      },
      histories: [],
      tgrState: state,
      tournamentTitle: state.namaEvent,
      gelanggang: state.gelanggang
    });
  };

  const handleToggleSessionStatus = async () => {
    playBeep('click');
    const newStatus = state.sessionStatus === 'open' ? 'closed' : 'open';
    await dispatch('TGR_TOGGLE_SESSION', { status: newStatus });
    await dispatch('TGR_ADD_AUDIT_LOG', {
      user: 'Sekretaris',
      action: `Mengubah status sesi penilaian juri menjadi: ${newStatus.toUpperCase()}`
    });
  };

  const handleApproveCorrection = async (juriId: string) => {
    playBeep('valid');
    await dispatch('TGR_APPROVE_JURI_CORRECTION', { juriId });
    await dispatch('TGR_ADD_AUDIT_LOG', {
      user: 'Sekretaris',
      action: `MEYETUJUI koreksi nilai dari ${juriId.toUpperCase()}`
    });
  };

  const handleRejectCorrection = async (juriId: string) => {
    playBeep('warning');
    await dispatch('TGR_REJECT_JURI_CORRECTION', { juriId });
    await dispatch('TGR_ADD_AUDIT_LOG', {
      user: 'Sekretaris',
      action: `MENOLAK koreksi nilai dari ${juriId.toUpperCase()}`
    });
  };

  const handleClearScore = (pesertaId: string, nama: string) => {
    showCustomConfirm(
      'RESET NILAI & HUKUMAN',
      `Apakah Anda yakin ingin mereset seluruh nilai dan hukuman untuk peserta ${nama}? Tindakan ini bersifat permanen.`,
      async () => {
        playBeep('warning');
        await dispatch('TGR_CANCEL_SCORE', { pesertaId });
        await dispatch('TGR_ADD_AUDIT_LOG', {
          user: 'Sekretaris',
          action: `Mereset/Membatalkan seluruh nilai juri untuk peserta: ${nama}`
        });
      }
    );
  };

  const formatTime = (totalSecs: number) => {
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const activePeserta = state.pesertaList.find(p => p.id === state.activePesertaId);

  // Filter corrections that are pending
  const pendingCorrections = useMemo(() => {
    return Object.entries(state.juriCorrections || {})
      .filter(([_, value]) => value.status === 'pending')
      .map(([juriId, value]) => ({
        juriId,
        ...value,
        pesertaNama: state.pesertaList.find(p => p.id === value.pesertaId)?.nama || "Unknown"
      }));
  }, [state.juriCorrections, state.pesertaList]);

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#050202] text-slate-100 p-4 font-sans relative">
        <div className="absolute inset-0 bg-[radial-gradient(#d97706_1px,transparent_1px)] [background-size:24px_24px] opacity-10" />
        <div className="absolute inset-0 bg-gradient-to-tr from-purple-950/20 via-slate-950 to-[#020205] pointer-events-none" />

        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-md border border-amber-500/20 bg-slate-950/90 rounded-2xl p-8 shadow-2xl relative z-10"
        >
          <div className="absolute top-0 left-0 w-8 h-1 border-t border-l border-amber-500" />
          <div className="absolute top-0 right-0 w-8 h-1 border-t border-r border-amber-500" />

          <div className="text-center mb-6">
            <Timer className="w-12 h-12 text-amber-500 mx-auto mb-3 animate-pulse" />
            <h2 className="text-xl font-black font-sport tracking-widest text-amber-500 uppercase">
              SEKRETARIS PERTANDINGAN (TGR)
            </h2>
            <p className="text-[10px] uppercase tracking-wider font-mono text-slate-400 mt-1">
              LOGIN ADMIN SEKRETARIS & PENCATAT WAKTU
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-mono">
                PASSWORD SEKRETARIS
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full py-2.5 px-4 bg-slate-900 border border-slate-800 rounded-xl text-sm font-semibold text-white focus:outline-none focus:border-amber-500 transition-colors"
                placeholder="sekretaris2026"
                required
              />
            </div>

            {loginError && (
              <div className="text-[10px] font-bold text-red-400 font-mono uppercase bg-red-950/40 p-2.5 rounded-lg border border-red-500/20 text-center">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-700 hover:from-amber-400 hover:to-amber-600 text-slate-950 font-black font-sport tracking-wider text-xs uppercase rounded-xl transition-all shadow-lg active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>MASUK SEKRETARIS</span>
            </button>
          </form>

          <button
            onClick={onBack}
            className="w-full mt-4 text-[10px] text-slate-500 font-bold uppercase tracking-widest hover:text-slate-300 font-mono transition-colors text-center block cursor-pointer"
          >
            Kembali ke Pemilihan Peran
          </button>
        </motion.div>
      </div>
    );
  }

  if (showRegistrasiPage) {
    return (
      <TGRRegistrasiDataPanel
        theme={theme}
        state={state}
        dispatch={dispatch}
        onClose={() => {
          playBeep('click');
          setShowRegistrasiPage(false);
        }}
      />
    );
  }

  return (
    <div className={`w-full h-full min-h-screen flex flex-col justify-between select-none transition-colors duration-300 relative ${
      theme === 'dark' ? 'text-slate-100 bg-[#020207]' : 'text-slate-800 bg-slate-50'
    }`}>
      {/* Dynamic glow spotlight (only in dark mode) */}
      {theme === 'dark' && (
        <div className="absolute top-0 right-1/4 w-[28rem] h-[28rem] rounded-full blur-[150px] pointer-events-none bg-purple-950/10" />
      )}

      {/* 1. HEADER SECTION (Responsive for Mobile, Tablet, and Laptop) */}
      <div className={`flex flex-col lg:flex-row lg:items-center justify-between gap-2 sm:gap-2.5 pb-2.5 sm:pb-3 border px-2.5 sm:px-4 py-2 flex-shrink-0 transition-all duration-300 ${
        theme === 'dark' 
          ? 'border-slate-800/80 bg-slate-950' 
          : 'border-slate-200 bg-white shadow-sm'
      }`}>
        {/* Top bar on mobile / Left group on desktop */}
        <div className="flex items-center justify-between lg:justify-start gap-1.5 sm:gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
            <button 
              onClick={onBack}
              className={`px-2.5 sm:px-3 py-1.5 text-xs cursor-pointer rounded-lg transition-colors font-bold uppercase flex items-center gap-1 ${
                theme === 'dark' 
                  ? 'bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300' 
                  : 'bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700'
              }`}
            >
              ← Keluar
            </button>
            <button
              onClick={onToggleTheme}
              className={`p-1.5 sm:p-2 rounded-lg transition-colors cursor-pointer border ${
                theme === 'dark' 
                  ? 'bg-slate-900 border-slate-800 hover:bg-slate-800 text-amber-400' 
                  : 'bg-slate-100 border-slate-300 hover:bg-slate-200 text-slate-600'
              }`}
              title={theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
            </button>

            <button
              onClick={toggleFullscreen}
              className={`p-1.5 sm:p-2 rounded-lg transition-colors cursor-pointer border ${
                theme === 'dark' 
                  ? 'bg-slate-900 border-slate-800 hover:bg-slate-800 text-slate-300' 
                  : 'bg-slate-100 border-slate-300 hover:bg-slate-200 text-slate-600'
              }`}
              title="Toggle Fullscreen"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Maximize2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
            </button>
            
            <button
              onClick={() => { playBeep('click'); setShowQrModal(true); }}
              className={`px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs cursor-pointer rounded-lg transition-colors font-extrabold uppercase flex items-center gap-1.5 border ${
                theme === 'dark' 
                  ? 'bg-indigo-950/40 hover:bg-indigo-900/60 border-indigo-900 text-indigo-300' 
                  : 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-700'
              }`}
              title="Sambungkan Device / QR Barcode"
            >
              <QrCode className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-500" />
              <span className="hidden sm:inline">Barcode System</span>
            </button>

            <button
              onClick={() => { playBeep('click'); setShowLogoEventModal(true); }}
              className={`px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs cursor-pointer rounded-lg transition-all font-extrabold uppercase flex items-center gap-1.5 border shadow-sm hover:scale-105 active:scale-95 duration-200 ${
                theme === 'dark' 
                  ? 'bg-amber-950/40 hover:bg-amber-900/60 border-amber-800/80 text-amber-300' 
                  : 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-800'
              }`}
              title="Pengaturan Logo Layar Monitor & Nama Kejuaraan Seni"
            >
              <Trophy className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-400 shrink-0" />
              <span className="hidden sm:inline">Logo & Nama Kejuaraan</span>
              <span className="sm:hidden">Logo</span>
              {(state.logoKiri || state.logoTengah || state.logoKanan) && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" title="Logo aktif" />
              )}
            </button>

            <button
              onClick={() => { playBeep('click'); setShowUploadJadwalModal(true); }}
              className={`px-2 sm:px-3 py-1.5 text-[11px] sm:text-xs cursor-pointer rounded-lg transition-all font-extrabold uppercase flex items-center gap-1.5 border shadow-sm hover:scale-105 active:scale-95 duration-200 ${
                theme === 'dark' 
                  ? 'bg-blue-950/50 hover:bg-blue-900/70 border-blue-700/80 text-blue-300' 
                  : 'bg-blue-50 hover:bg-blue-100 border-blue-300 text-blue-800'
              }`}
              title="Upload Jadwal Pertandingan Seni / Tanding (.xlsx / .csv)"
              id="btn-upload-jadwal-tgr-topbar"
            >
              <Upload className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-400 shrink-0" />
              <span className="hidden sm:inline">Upload Jadwal</span>
              <span className="sm:hidden">Upload</span>
            </button>

            <div className={`hidden md:block h-5 w-[1px] ${theme === 'dark' ? 'bg-slate-850' : 'bg-slate-250'} mx-0.5`} />
            <div className="hidden sm:flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-amber-500" />
              <span className={`text-[11px] sm:text-xs font-mono font-black uppercase tracking-wider truncate max-w-[140px] sm:max-w-none ${theme === 'dark' ? 'text-slate-200' : 'text-slate-800'}`}>
                SEKRETARIS SENI
              </span>
            </div>
          </div>

          {/* Quick Select Partai for Mobile/Tablet */}
          <div className="flex lg:hidden items-center gap-1">
            <button
              type="button"
              onClick={() => {
                playBeep('click');
                setShowPilihPartaiModal(true);
              }}
              title="Klik untuk membuka daftar dan memilih partai seni"
              className="flex items-center gap-1 px-2 py-1 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 font-black cursor-pointer transition-all active:scale-95 shadow-sm text-[11px]"
            >
              <ListOrdered className="w-3 h-3 text-amber-400" />
              <span>P{state.partai || '01'}</span>
            </button>
          </div>
        </div>

        {/* Tab Selection (Scrollable on HP & Tablet) */}
        <div className={`w-full lg:w-auto overflow-x-auto no-scrollbar flex items-center gap-1 p-1 rounded-xl border shrink-0 scroll-smooth ${
          theme === 'dark' ? 'bg-slate-900/80 border-slate-800' : 'bg-slate-100 border-slate-200'
        }`}>
          <button
            onClick={() => { playBeep('click'); setShowRegistrasiPage(true); }}
            className="px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs uppercase font-black cursor-pointer rounded-lg transition-all bg-amber-600 text-white shadow shadow-amber-900/40 hover:bg-amber-500 hover:scale-105 active:scale-95 duration-250 whitespace-nowrap shrink-0"
          >
            🏆 REGISTRASI DATA
          </button>
          <div className={`h-4 w-[1px] ${theme === 'dark' ? 'bg-slate-800' : 'bg-slate-300'} mx-0.5 shrink-0`} />
          <button
            onClick={() => { playBeep('click'); setActiveTab('control'); }}
            className={`px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs uppercase font-black cursor-pointer rounded-lg transition-all whitespace-nowrap shrink-0 ${
              activeTab === 'control' 
                ? 'bg-amber-600 text-white shadow shadow-amber-900/40 font-extrabold' 
                : 'text-slate-400 hover:text-slate-600 font-bold'
            }`}
          >
            🕹️ Kontrol Arena
          </button>
          <button
            onClick={() => { playBeep('click'); setActiveTab('roster'); }}
            className={`px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs uppercase font-black cursor-pointer rounded-lg transition-all whitespace-nowrap shrink-0 ${
              activeTab === 'roster' 
                ? 'bg-amber-600 text-white shadow shadow-amber-900/40 font-extrabold' 
                : 'text-slate-400 hover:text-slate-600 font-bold'
            }`}
          >
            📋 Registrasi Roster
          </button>
          <button
            onClick={() => { playBeep('click'); setActiveTab('corrections'); }}
            className={`px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs uppercase font-black cursor-pointer rounded-lg transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              activeTab === 'corrections' 
                ? 'bg-amber-600 text-white shadow shadow-amber-900/40 font-extrabold' 
                : 'text-slate-400 hover:text-slate-600 font-bold'
            }`}
          >
            🛠️ Koreksi & Log
            {pendingCorrections.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
            )}
          </button>
          <button
            onClick={() => { playBeep('click'); setActiveTab('rekap'); }}
            className={`px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs uppercase font-black cursor-pointer rounded-lg transition-all whitespace-nowrap shrink-0 ${
              activeTab === 'rekap' 
                ? 'bg-amber-600 text-white shadow shadow-amber-900/40 font-extrabold' 
                : 'text-slate-400 hover:text-slate-600 font-bold'
            }`}
          >
            📄 Cetak & Rekap
          </button>
          <div className={`h-4 w-[1px] ${theme === 'dark' ? 'bg-slate-800' : 'bg-slate-300'} mx-0.5 shrink-0`} />
          <button
            onClick={async () => {
              playBeep('click');
              const nextMode = state.sistemSeni === 'prestasi' ? 'pool' : 'prestasi';
              await dispatch('TGR_SET_SISTEM_SENI', { sistem: nextMode });
              await dispatch('TGR_ADD_AUDIT_LOG', {
                user: 'Sekretaris',
                action: `Mengubah sistem seni arena menjadi: ${nextMode === 'pool' ? 'Sistem Pool (Ranking Nilai)' : 'Sistem Prestasi (Bagan VS)'}`
              });
            }}
            className={`px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs uppercase font-black cursor-pointer rounded-lg transition-all flex items-center gap-1.5 border whitespace-nowrap shrink-0 ${
              state.sistemSeni === 'prestasi'
                ? 'bg-purple-950/60 border-purple-800/80 text-purple-300 shadow-md shadow-purple-950/50'
                : 'bg-amber-950/60 border-amber-800/80 text-amber-300 shadow-md shadow-amber-950/50'
            }`}
            title="Klik untuk mengubah sistem seni (Sistem Pool vs Sistem Prestasi)"
          >
            {state.sistemSeni === 'prestasi' ? (
              <>
                <span className="text-purple-400">⚔️</span>
                <span>PRESTASI (VS)</span>
              </>
            ) : (
              <>
                <span className="text-amber-400">🏊</span>
                <span>SISTEM POOL</span>
              </>
            )}
          </button>
        </div>

        {/* Sync Status Info (Visible on desktop lg+) */}
        <div className={`hidden lg:flex text-right text-[11px] font-mono items-center gap-1.5 shrink-0 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
          <button
            type="button"
            onClick={() => {
              playBeep('click');
              setShowPilihPartaiModal(true);
            }}
            title="Klik untuk membuka daftar dan memilih partai seni"
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 font-black cursor-pointer transition-all active:scale-95 shadow-sm"
          >
            <ListOrdered className="w-3.5 h-3.5" />
            <span>PILIH PARTAI</span>
            <span className="bg-amber-400 text-slate-950 px-1.5 py-0.5 rounded font-mono font-black text-[10px]">
              {state.partai || '01'}
            </span>
          </button>
          <div className="mx-0.5">|</div>
          <div>
            GELANGGANG <span className={`font-bold ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>{state.gelanggang}</span>
          </div>
        </div>
      </div>

      {/* 2. MAIN APP CONTENT CONTAINER */}
      <main className="flex-1 p-3 overflow-y-auto">
        <AnimatePresence mode="wait">
          
          {/* TAB 1: OPERASIONAL ARENA & LIVE SCORE */}
          {activeTab === 'control' && (
            <motion.div 
              key="tab-control"
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              className="grid grid-cols-12 gap-3 h-full items-start"
            >
              {/* Left Column (Col 5): Synchronized Arena Timer Control */}
              <div className="col-span-12 lg:col-span-5 flex flex-col gap-3">
                {/* Timer Control Card */}
                <div className={`p-4 rounded-2xl border ${
                  theme === 'dark' ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                } text-center flex flex-col items-center justify-between`}>
                  <div className="text-[10px] font-black tracking-widest font-mono text-amber-500 uppercase flex items-center gap-1.5 justify-center">
                    <Timer className={`w-4 h-4 ${state.timerActive ? 'text-amber-500 animate-spin' : 'text-slate-400'}`} />
                    IPSI SYNCHRONIZED ARENA TIMER TGR
                  </div>

                  <div className="text-7xl font-black font-sport text-amber-500 tracking-wider my-3 font-mono">
                    {formatTime(state.timerSeconds)}
                  </div>

                  <div className="flex gap-2 w-full mt-2">
                    <button
                      onClick={toggleTimer}
                      title="Tekan Spasi (Space) pada keyboard untuk Mulai / Jeda Timer"
                      className={`flex-1 py-3 px-2 rounded-xl cursor-pointer font-black font-sport text-xs uppercase flex items-center justify-center gap-1.5 transition-all ${
                        state.timerActive
                          ? 'bg-rose-600 hover:bg-rose-500 text-white shadow'
                          : 'bg-emerald-600 hover:bg-emerald-505 text-white shadow'
                      }`}
                    >
                      {state.timerActive ? (
                        <>
                          <Pause className="w-4 h-4" />
                          <span>PAUSE TIMER</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4" />
                          <span>MULAI TIMER</span>
                        </>
                      )}
                      <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-black/30 text-white/90 border border-white/20">
                        SPASI
                      </span>
                    </button>

                    <button
                      onClick={resetTimer}
                      className={`px-4 py-3 rounded-xl cursor-pointer font-black font-sport text-xs uppercase flex items-center justify-center gap-1.5 transition-all ${
                        theme === 'dark' 
                          ? 'bg-slate-850 hover:bg-slate-800 border border-slate-800 text-slate-300' 
                          : 'bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700'
                      }`}
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>RESET</span>
                    </button>
                  </div>
                </div>

                {/* Active Competitor Selector and Session Moderator */}
                <div className={`p-4 rounded-2xl border ${
                  theme === 'dark' ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                }`}>
                  <h3 className="text-[11px] font-black font-sport tracking-widest text-amber-500 uppercase border-b border-slate-800 pb-2 mb-3">
                    🕹️ MODERATOR ARENA TGR AKTIF
                  </h3>

                  <div className="space-y-3">
                    {/* If Prestasi (VS) mode, provide Quick Sudut Switcher */}
                    {state.sistemSeni === 'prestasi' && (
                      <div className="p-2.5 rounded-xl bg-purple-950/30 border border-purple-800/40">
                        <div className="text-[9px] font-mono font-black uppercase text-purple-300 mb-2 flex items-center justify-between">
                          <span>⚔️ TAMPILKAN SUDUT AKTIF (BAGAN PRESTASI)</span>
                          {state.activeVSMatch?.winner && (
                            <span className="text-amber-400 font-bold">
                              Pemenang: Sudut {state.activeVSMatch.winner.toUpperCase()}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          {/* Merah Button */}
                          {(() => {
                            const merah = state.pesertaList.find(p => p.id === state.activeVSMatch?.merahPesertaId) || state.pesertaList.find(p => p.sudut === 'merah');
                            const isMerahActive = state.activePesertaId === merah?.id;
                            return (
                              <button
                                onClick={() => merah && handleSetActivePeserta(merah.id)}
                                disabled={!merah}
                                className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                                  isMerahActive
                                    ? 'bg-red-600 border-red-400 text-white shadow-lg shadow-red-950/60 ring-2 ring-red-400'
                                    : 'bg-red-950/30 border-red-800/40 text-red-300 hover:bg-red-900/40'
                                } ${!merah ? 'opacity-40 cursor-not-allowed' : ''}`}
                              >
                                <div className="text-[8px] font-black uppercase tracking-wider font-mono opacity-80">
                                  🔴 SUDUT MERAH {isMerahActive && '★ AKTIF'}
                                </div>
                                <div className="text-xs font-black uppercase truncate mt-0.5">
                                  {merah ? merah.nama : 'Kosong'}
                                </div>
                                <div className="text-[9px] font-mono opacity-80 mt-1 flex justify-between">
                                  <span>{merah?.kontingen || '-'}</span>
                                  <span className="font-bold">{merah?.finalScore !== undefined ? merah.finalScore.toFixed(3) : '9.990'}</span>
                                </div>
                              </button>
                            );
                          })()}

                          {/* Biru Button */}
                          {(() => {
                            const biru = state.pesertaList.find(p => p.id === state.activeVSMatch?.biruPesertaId) || state.pesertaList.find(p => p.sudut === 'biru');
                            const isBiruActive = state.activePesertaId === biru?.id;
                            return (
                              <button
                                onClick={() => biru && handleSetActivePeserta(biru.id)}
                                disabled={!biru}
                                className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                                  isBiruActive
                                    ? 'bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-950/60 ring-2 ring-blue-400'
                                    : 'bg-blue-950/30 border-blue-800/40 text-blue-300 hover:bg-blue-900/40'
                                } ${!biru ? 'opacity-40 cursor-not-allowed' : ''}`}
                              >
                                <div className="text-[8px] font-black uppercase tracking-wider font-mono opacity-80">
                                  🔵 SUDUT BIRU {isBiruActive && '★ AKTIF'}
                                </div>
                                <div className="text-xs font-black uppercase truncate mt-0.5">
                                  {biru ? biru.nama : 'Kosong'}
                                </div>
                                <div className="text-[9px] font-mono opacity-80 mt-1 flex justify-between">
                                  <span>{biru?.kontingen || '-'}</span>
                                  <span className="font-bold">{biru?.finalScore !== undefined ? biru.finalScore.toFixed(3) : '9.990'}</span>
                                </div>
                              </button>
                            );
                          })()}
                        </div>
                      </div>
                    )}

                    {/* Active Peserta Selection Dropdown */}
                    <div>
                      <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1.5 font-mono">
                        PILIH PESERTA AKTIF YANG TAMPIL DI ARENA
                      </label>
                      <select
                        value={state.activePesertaId || ""}
                        onChange={(e) => handleSetActivePeserta(e.target.value)}
                        className={`w-full text-xs font-bold font-mono px-3 py-2 border rounded-lg focus:outline-none transition-colors ${
                          theme === 'dark' 
                            ? 'bg-slate-950 border-slate-800 text-white focus:border-amber-500' 
                            : 'bg-white border-slate-300 text-slate-800 focus:border-amber-500'
                        }`}
                      >
                        <option value="">-- PILIH PESERTA ARENA --</option>
                        {state.pesertaList.map((p, idx) => (
                          <option key={`${p.id || 'p'}__${idx}`} value={p.id}>
                            No {p.noUrut} - {p.nama.toUpperCase()} ({p.kontingen.toUpperCase()} - {p.kategori}) {p.sudut ? `[${p.sudut.toUpperCase()}]` : ''} {p.pool ? `[${p.pool}]` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Sesi Juri status */}
                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <div className="flex flex-col gap-1">
                        <span className="text-[8px] font-bold text-slate-400 uppercase font-mono">STATUS SESI PENILAIAN JURI</span>
                        <button
                          onClick={handleToggleSessionStatus}
                          className={`w-full py-2.5 font-black uppercase text-[10px] tracking-wider rounded-lg border flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                            state.sessionStatus === 'open'
                              ? 'bg-emerald-950/30 text-emerald-400 border-emerald-500/20'
                              : 'bg-rose-950/30 text-rose-400 border-rose-500/20'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full ${state.sessionStatus === 'open' ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
                          <span>SESI {state.sessionStatus === 'open' ? 'DIBUKA' : 'DITUTUP'}</span>
                        </button>
                      </div>

                      {/* Reset Score for Active Competitor */}
                      {activePeserta && (
                        <div className="flex flex-col gap-1">
                          <span className="text-[8px] font-bold text-slate-400 uppercase font-mono">MANIPULASI NILAI SEMENTARA</span>
                          <button
                            onClick={() => handleClearScore(activePeserta.id, activePeserta.nama)}
                            className="w-full py-2.5 font-black uppercase text-[10px] tracking-wider rounded-lg border border-red-500/20 bg-red-950/20 hover:bg-red-900/30 text-red-400 flex items-center justify-center gap-1.5 cursor-pointer transition-all"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>RESET NILAI TIM</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Card Pengaturan Logo & Nama Kejuaraan Seni */}
                <div className={`p-4 rounded-2xl border ${
                  theme === 'dark' ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                }`}>
                  <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5 mb-3">
                    <div className="flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-amber-500" />
                      <h3 className="text-[11px] font-black font-sport tracking-widest text-amber-500 uppercase">
                        LOGO & NAMA KEJUARAAN SENI
                      </h3>
                    </div>
                    <button
                      onClick={() => { playBeep('click'); setShowLogoEventModal(true); }}
                      className={`px-2 py-1 text-[10px] font-bold rounded cursor-pointer flex items-center gap-1 border transition-colors ${
                        theme === 'dark'
                          ? 'bg-slate-800 hover:bg-slate-750 text-amber-400 border-slate-700'
                          : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                      }`}
                      title="Buka Pengaturan Lengkap Logo dan Nama Kejuaraan"
                    >
                      <Settings className="w-3 h-3" />
                      <span>Pengaturan Lengkap</span>
                    </button>
                  </div>

                  {/* Current Tournament Name & Quick Edit */}
                  <div className="mb-3">
                    <div className="flex justify-between items-center mb-1">
                      <span className="text-[9px] font-mono font-bold text-slate-400 uppercase">
                        Nama Kejuaraan (Layar Monitor & Cetak)
                      </span>
                      {state.namaEvent && (
                        <span className="text-[9px] text-emerald-400 font-mono font-bold">● Terhubung</span>
                      )}
                    </div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={formNamaEvent}
                        onChange={(e) => setFormNamaEvent(e.target.value)}
                        placeholder="Masukkan Nama Kejuaraan / Turnamen..."
                        className={`flex-1 py-1.5 px-2.5 text-xs font-bold rounded-lg border outline-none font-mono ${
                          theme === 'dark'
                            ? 'bg-slate-950 border-slate-800 text-amber-300 focus:border-amber-500'
                            : 'bg-white border-slate-300 text-slate-800 focus:border-amber-500'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveNamaEventOnly()}
                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black uppercase text-[10px] rounded-lg transition-transform active:scale-95 cursor-pointer flex items-center gap-1"
                        title="Simpan Nama Kejuaraan"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Simpan</span>
                      </button>
                    </div>
                  </div>

                  {/* 3 Logo Slots Preview & Quick Upload */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[9px] font-mono font-bold text-slate-400 uppercase">
                        Slot 3 Logo Monitor Seni
                      </span>
                      {(state.logoKiri || state.logoTengah || state.logoKanan) && (
                        <button
                          type="button"
                          onClick={handleResetAllLogos}
                          className="text-[9px] text-red-500 hover:text-red-400 font-bold uppercase tracking-wider bg-transparent p-0 border-0 cursor-pointer"
                        >
                          Reset Semua
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      {/* Slot Logo Kiri */}
                      <div className={`p-2 rounded-xl border flex flex-col items-center justify-between text-center ${
                        state.logoKiri
                          ? (theme === 'dark' ? 'bg-cyan-950/20 border-cyan-800/60' : 'bg-cyan-50/50 border-cyan-200')
                          : (theme === 'dark' ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200')
                      }`}>
                        <span className="text-[8px] font-mono font-extrabold uppercase text-cyan-400 tracking-wider mb-1">
                          LOGO KIRI
                        </span>
                        <div className="w-12 h-12 rounded-lg bg-black/20 flex items-center justify-center p-1 overflow-hidden my-1">
                          {state.logoKiri ? (
                            <img src={state.logoKiri} alt="Logo Kiri" className="max-w-full max-h-full object-contain" referrerPolicy="no-referrer" />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-slate-500" />
                          )}
                        </div>
                        <span className="text-[8px] text-slate-400 truncate max-w-full font-sans mb-1.5">
                          {state.logoKiri ? '✓ Aktif' : 'Kosong'}
                        </span>
                        <div className="flex gap-1 w-full">
                          <button
                            type="button"
                            onClick={() => { playBeep('click'); fileInputKiriRef.current?.click(); }}
                            className="flex-1 py-1 text-[8px] font-bold uppercase rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                            title="Upload Logo Kiri"
                          >
                            {state.logoKiri ? 'Ganti' : 'Pilih'}
                          </button>
                          {state.logoKiri && (
                            <button
                              type="button"
                              onClick={() => handleRemoveSingleLogo('kiri')}
                              className="px-1.5 py-1 text-[8px] font-bold uppercase rounded bg-red-950/40 text-red-400 hover:bg-red-900/50 cursor-pointer"
                              title="Hapus Logo Kiri"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Slot Logo Tengah */}
                      <div className={`p-2 rounded-xl border flex flex-col items-center justify-between text-center ${
                        state.logoTengah
                          ? (theme === 'dark' ? 'bg-amber-950/20 border-amber-800/60' : 'bg-amber-50/50 border-amber-200')
                          : (theme === 'dark' ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200')
                      }`}>
                        <span className="text-[8px] font-mono font-extrabold uppercase text-amber-400 tracking-wider mb-1">
                          LOGO TENGAH
                        </span>
                        <div className="w-12 h-12 rounded-lg bg-black/20 flex items-center justify-center p-1 overflow-hidden my-1">
                          {state.logoTengah ? (
                            <img src={state.logoTengah} alt="Logo Tengah" className="max-w-full max-h-full object-contain" referrerPolicy="no-referrer" />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-slate-500" />
                          )}
                        </div>
                        <span className="text-[8px] text-slate-400 truncate max-w-full font-sans mb-1.5">
                          {state.logoTengah ? '✓ Aktif' : 'Kosong'}
                        </span>
                        <div className="flex gap-1 w-full">
                          <button
                            type="button"
                            onClick={() => { playBeep('click'); fileInputTengahRef.current?.click(); }}
                            className="flex-1 py-1 text-[8px] font-bold uppercase rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                            title="Upload Logo Tengah"
                          >
                            {state.logoTengah ? 'Ganti' : 'Pilih'}
                          </button>
                          {state.logoTengah && (
                            <button
                              type="button"
                              onClick={() => handleRemoveSingleLogo('tengah')}
                              className="px-1.5 py-1 text-[8px] font-bold uppercase rounded bg-red-950/40 text-red-400 hover:bg-red-900/50 cursor-pointer"
                              title="Hapus Logo Tengah"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Slot Logo Kanan */}
                      <div className={`p-2 rounded-xl border flex flex-col items-center justify-between text-center ${
                        state.logoKanan
                          ? (theme === 'dark' ? 'bg-red-950/20 border-red-800/60' : 'bg-red-50/50 border-red-200')
                          : (theme === 'dark' ? 'bg-slate-950/60 border-slate-800' : 'bg-slate-50 border-slate-200')
                      }`}>
                        <span className="text-[8px] font-mono font-extrabold uppercase text-red-400 tracking-wider mb-1">
                          LOGO KANAN
                        </span>
                        <div className="w-12 h-12 rounded-lg bg-black/20 flex items-center justify-center p-1 overflow-hidden my-1">
                          {state.logoKanan ? (
                            <img src={state.logoKanan} alt="Logo Kanan" className="max-w-full max-h-full object-contain" referrerPolicy="no-referrer" />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-slate-500" />
                          )}
                        </div>
                        <span className="text-[8px] text-slate-400 truncate max-w-full font-sans mb-1.5">
                          {state.logoKanan ? '✓ Aktif' : 'Kosong'}
                        </span>
                        <div className="flex gap-1 w-full">
                          <button
                            type="button"
                            onClick={() => { playBeep('click'); fileInputKananRef.current?.click(); }}
                            className="flex-1 py-1 text-[8px] font-bold uppercase rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                            title="Upload Logo Kanan"
                          >
                            {state.logoKanan ? 'Ganti' : 'Pilih'}
                          </button>
                          {state.logoKanan && (
                            <button
                              type="button"
                              onClick={() => handleRemoveSingleLogo('kanan')}
                              className="px-1.5 py-1 text-[8px] font-bold uppercase rounded bg-red-950/40 text-red-400 hover:bg-red-900/50 cursor-pointer"
                              title="Hapus Logo Kanan"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Card Upload Jadwal Pertandingan */}
                <div className={`p-4 rounded-2xl border ${
                  theme === 'dark' ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                }`}>
                  <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5 mb-3">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-blue-400" />
                      <h3 className="text-[11px] font-black font-sport tracking-widest text-blue-400 uppercase">
                        UPLOAD JADWAL PERTANDINGAN
                      </h3>
                    </div>
                    <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-blue-950/60 text-blue-300 border border-blue-800/50">
                      Excel / CSV / Teks
                    </span>
                  </div>

                  <p className="text-[10px] text-slate-400 mb-3 leading-relaxed">
                    Unggah berkas jadwal pertandingan resmi. Sistem mendukung partai tanding maupun peserta seni (Tunggal, Ganda, Regu, Solo Kreatif).
                  </p>

                  <button
                    type="button"
                    onClick={() => { playBeep('click'); setShowUploadJadwalModal(true); }}
                    className="w-full py-2.5 px-3 rounded-xl font-black text-xs uppercase flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-lg shadow-blue-950/40 cursor-pointer transition-all duration-200"
                    id="btn-open-upload-modal-control-tab"
                  >
                    <Upload className="w-4 h-4 text-white" />
                    <span>Buka Menu Upload Jadwal</span>
                  </button>
                </div>
              </div>

              {/* Right Column (Col 7): Live Scoreboard Recipient */}
              <div className="col-span-12 lg:col-span-7 flex flex-col gap-3">
                {activePeserta ? (
                  <div className={`p-4 rounded-2xl border h-full flex flex-col justify-between ${
                    theme === 'dark' ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                  }`}>
                    <div>
                      {/* Active Competitor details */}
                      <div className="flex justify-between items-start border-b border-slate-850 pb-3 mb-3">
                        <div>
                          <span className="text-[9px] font-black uppercase text-amber-500 tracking-wider font-mono">
                            DATA PENAMPIL AKTIF (ARENA 1)
                          </span>
                          <h2 className={`text-xl font-black uppercase ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`}>
                            {activePeserta.nama}
                          </h2>
                          <p className="text-[10px] text-slate-400 font-mono">
                            Kontingen: <span className="font-bold text-slate-300">{activePeserta.kontingen}</span> | Kategori: <span className="font-bold text-amber-500">{activePeserta.kategori}</span>
                          </p>
                        </div>

                        <div className="text-right">
                          <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider block font-mono">
                            SKOR AKHIR
                          </span>
                          <div className="text-4xl font-black text-amber-500 font-mono tracking-wider">
                            {activePeserta.finalScore !== undefined ? activePeserta.finalScore.toFixed(3) : "9.990"}
                          </div>
                        </div>
                      </div>

                      {/* Grid of Judges and Live Score indicator */}
                      <span className="block text-[9px] font-mono uppercase font-black text-slate-400 tracking-widest mb-2">
                        PANEL PANTAUAN NILAI LIVE KEBENARAN & KEMANTAPAN JURI AKTIF ({state.jumlahJuri} Juri)
                      </span>

                      <div className="grid grid-cols-2 xs:grid-cols-5 gap-2">
                        {Array.from({ length: state.jumlahJuri }, (_, i) => i + 1).map((num) => {
                          const juriId = `juri${num}`;
                          const rawScore = activePeserta.scores ? activePeserta.scores[juriId] : undefined;
                          const hasScore = rawScore !== undefined;
                          const scoreVal = hasScore ? rawScore : 9.990;
                          const kebenaranVal = (activePeserta.kebenaranScores && activePeserta.kebenaranScores[juriId]) || 9.500;
                          const isFinalized = activePeserta.finalizedJuries?.includes(juriId) || false;

                          const isGreen = num === 5 || num === 6;

                          let boxClass = "";
                          if (isFinalized) {
                            boxClass = isGreen
                              ? 'bg-emerald-600 border-emerald-400 text-white shadow-md'
                              : 'bg-blue-600 border-blue-400 text-white shadow-md';
                          } else {
                            boxClass = 'bg-slate-900 border-amber-500/50 text-amber-400 shadow-sm';
                          }

                          return (
                            <div 
                              key={juriId} 
                              className={`p-2.5 rounded-xl border text-center flex flex-col justify-between transition-all duration-300 ${boxClass}`}
                            >
                              <div className="flex items-center justify-between text-[8px] font-extrabold uppercase tracking-wider font-mono">
                                <span>JURI {num}</span>
                                {isFinalized ? (
                                  <span className="text-white text-xs font-black">✔</span>
                                ) : (
                                  <span className="text-amber-500 animate-pulse text-[7px]">● LIVE</span>
                                )}
                              </div>
                              <div className="my-1.5">
                                <div className={`text-xl font-black font-mono tracking-wide ${isFinalized ? 'text-white' : 'text-amber-400'}`}>
                                  {scoreVal.toFixed(3)}
                                </div>
                                <div className="text-[7.5px] opacity-75 font-mono">
                                  Keb: {kebenaranVal.toFixed(3)}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Transparent Jury Evaluation Section (Recharts) */}
                      <div className="mt-3 pt-3 border-t border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setShowEvaluationChart(prev => !prev)}
                          className={`px-3 py-1.5 rounded-xl border text-[11px] font-black font-sport uppercase tracking-wider flex items-center gap-1.5 cursor-pointer transition-all shadow-sm ${
                            showEvaluationChart
                              ? 'bg-cyan-500 border-cyan-400 text-slate-950 shadow-cyan-500/20 font-black'
                              : 'bg-cyan-950/40 border-cyan-600/50 hover:bg-cyan-900/60 text-cyan-300'
                          }`}
                        >
                          <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
                          <span>{showEvaluationChart ? 'Tutup Grafik Evaluasi' : '📊 Grafik Distribusi Nilai Juri (Recharts)'}</span>
                        </button>

                        <span className="text-[10px] font-mono text-slate-400">
                          {activePeserta.finalScore !== undefined ? 'Nilai Sah Terkunci ✓' : 'Live Score Tracking'}
                        </span>
                      </div>

                      {/* Render Recharts Distribution Chart directly */}
                      {showEvaluationChart && (
                        <div className="mt-3">
                          <TGRJuriScoreDistributionChart
                            peserta={activePeserta}
                            jumlahJuri={state.jumlahJuri}
                            theme={theme}
                            title={`EVALUASI TRANSPARAN NILAI JURI - ${activePeserta.nama.toUpperCase()}`}
                            onClose={() => setShowEvaluationChart(false)}
                          />
                        </div>
                      )}
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-850 flex items-center justify-between text-[10px] font-mono text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <Info className="w-3.5 h-3.5 text-amber-500" />
                        <span>Keterangan: Skor Akhir dihitung dari nilai median Juri dikurangi total Hukuman dewan ({activePeserta.deductions.toFixed(3)})</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className={`p-8 rounded-2xl border border-dashed flex flex-col items-center justify-center text-center h-full ${
                    theme === 'dark' ? 'border-slate-800 bg-slate-950/40 text-slate-400' : 'border-slate-300 bg-slate-50 text-slate-500'
                  }`}>
                    <Users className="w-12 h-12 text-slate-600 mb-2 animate-bounce" />
                    <h3 className="text-sm font-black uppercase font-sport text-amber-500">BELUM ADA PESERTA AKTIF DI ARENA</h3>
                    <p className="text-xs max-w-sm mt-1">
                      Silakan pilih peserta dari daftar dropdown di sebelah kiri atau registrasikan peserta baru untuk memulai penilaian seni real-time.
                    </p>
                  </div>
                )}
              </div>
            </motion.div>
          )}

          {/* TAB 2: REGISTRASI ROSTER PESERTA */}
          {activeTab === 'roster' && (
            <motion.div 
              key="tab-roster"
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              className="grid grid-cols-12 gap-3 h-full items-start"
            >
              {/* Left Column (Col 4): Arena Settings */}
              <div className="col-span-12 lg:col-span-4 flex flex-col gap-3">
                <div className={`p-4 rounded-2xl border ${
                  theme === 'dark' ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                }`}>
                  <h3 className="text-xs font-black font-sport tracking-widest text-amber-500 uppercase border-b border-slate-850 pb-2 mb-3">
                    SETTING GELANGGANG & TURNAMEN TGR
                  </h3>

                  <form onSubmit={handleUpdateEventSettings} className="space-y-3.5">
                    <div>
                      <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1 font-mono">
                        Nama Event TGR
                      </label>
                      <input
                        type="text"
                        value={formNamaEvent}
                        onChange={(e) => setFormNamaEvent(e.target.value)}
                        className={`w-full py-1.5 px-3 border rounded text-xs font-bold ${
                          theme === 'dark' ? 'bg-slate-950 border-slate-800 text-white' : 'bg-white border-slate-300 text-slate-800'
                        }`}
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1 font-mono">
                          Partai
                        </label>
                        <input
                          type="text"
                          value={formPartai}
                          onChange={(e) => setFormPartai(e.target.value)}
                          className={`w-full py-1.5 px-3 border rounded text-xs font-bold ${
                            theme === 'dark' ? 'bg-slate-950 border-slate-800 text-white' : 'bg-white border-slate-300 text-slate-800'
                          }`}
                        />
                      </div>

                      <div>
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1 font-mono">
                          Babak / Tahap
                        </label>
                        <input
                          type="text"
                          value={formBabak}
                          onChange={(e) => setFormBabak(e.target.value)}
                          className={`w-full py-1.5 px-3 border rounded text-xs font-bold ${
                            theme === 'dark' ? 'bg-slate-950 border-slate-800 text-white' : 'bg-white border-slate-300 text-slate-800'
                          }`}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1 font-mono">
                          Gelanggang TGR
                        </label>
                        <input
                          type="text"
                          value={formGelanggang}
                          onChange={(e) => setFormGelanggang(e.target.value)}
                          className={`w-full py-1.5 px-3 border rounded text-xs font-bold ${
                            theme === 'dark' ? 'bg-slate-950 border-slate-800 text-white' : 'bg-white border-slate-300 text-slate-800'
                          }`}
                        />
                      </div>

                      <div>
                        <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1 font-mono">
                          Jumlah Juri (4-10)
                        </label>
                        <input
                          type="number"
                          min="4"
                          max="10"
                          value={formJumlahJuri}
                          onChange={(e) => setFormJumlahJuri(parseInt(e.target.value) || 5)}
                          className={`w-full py-1.5 px-3 border rounded text-xs font-bold ${
                            theme === 'dark' ? 'bg-slate-950 border-slate-800 text-white' : 'bg-white border-slate-300 text-slate-800'
                          }`}
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1 font-mono">
                        Durasi Tampil (detik)
                      </label>
                      <input
                        type="number"
                        step="10"
                        value={formSelectedWaktu}
                        onChange={(e) => setFormSelectedWaktu(parseInt(e.target.value) || 180)}
                        className={`w-full py-1.5 px-3 border rounded text-xs font-bold ${
                          theme === 'dark' ? 'bg-slate-950 border-slate-800 text-white' : 'bg-white border-slate-300 text-slate-800'
                        }`}
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black uppercase tracking-wider text-[10px] rounded transition-transform active:scale-95 cursor-pointer"
                    >
                      SIMPAN KONFIGURASI EVENT
                    </button>
                  </form>

                  {/* Upload Logo Layar Monitor Section */}
                  <div className="border-t border-slate-800 pt-3 mt-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="block text-[10px] text-amber-500 font-mono uppercase font-bold flex items-center gap-1">
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Logo Layar Monitor (TGR & Partai)</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => { playBeep('click'); setShowLogoEventModal(true); }}
                          className="text-[9px] text-amber-400 hover:text-amber-300 font-bold uppercase tracking-wider bg-transparent p-0 border-0 cursor-pointer flex items-center gap-0.5"
                        >
                          <Settings className="w-2.5 h-2.5" />
                          <span>Pengaturan Lengkap</span>
                        </button>
                        {(state.logoKiri || state.logoKanan || state.logoTengah) && (
                          <button
                            type="button"
                            onClick={handleResetAllLogos}
                            className="text-[9px] text-red-500 hover:text-red-400 font-bold uppercase tracking-wider bg-transparent p-0 border-0 cursor-pointer"
                          >
                            Reset All
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {/* Logo Kiri */}
                      <div className="flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => { playBeep('click'); fileInputKiriRef.current?.click(); }}
                          className={`py-2 px-1 cursor-pointer hover:bg-slate-800 border text-[9px] uppercase font-bold rounded flex flex-col items-center justify-center gap-1 transition-all ${
                            state.logoKiri ? 'bg-cyan-950/40 border-cyan-700 text-cyan-300' : 'bg-slate-900 border-slate-800 text-slate-400'
                          }`}
                          title="Upload Logo Kejuaraan (Kiri)"
                        >
                          {state.logoKiri ? (
                            <img src={state.logoKiri} alt="Logo Kiri" className="w-6 h-6 object-contain" referrerPolicy="no-referrer" />
                          ) : (
                            <ImageIcon className="w-3.5 h-3.5 text-cyan-400" />
                          )}
                          <span className="truncate max-w-full">Logo Kiri</span>
                        </button>
                        {state.logoKiri && (
                          <button
                            type="button"
                            onClick={() => handleRemoveSingleLogo('kiri')}
                            className="w-full py-0.5 text-[8px] font-bold text-red-400 bg-red-950/30 hover:bg-red-900/40 rounded border border-red-900/50 uppercase cursor-pointer"
                          >
                            Hapus
                          </button>
                        )}
                      </div>

                      {/* Logo Tengah */}
                      <div className="flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => { playBeep('click'); fileInputTengahRef.current?.click(); }}
                          className={`py-2 px-1 cursor-pointer hover:bg-slate-800 border text-[9px] uppercase font-bold rounded flex flex-col items-center justify-center gap-1 transition-all ${
                            state.logoTengah ? 'bg-amber-950/40 border-amber-700 text-amber-300' : 'bg-slate-900 border-slate-800 text-slate-400'
                          }`}
                          title="Upload Logo Event / Kejuaraan (Tengah)"
                        >
                          {state.logoTengah ? (
                            <img src={state.logoTengah} alt="Logo Tengah" className="w-6 h-6 object-contain" referrerPolicy="no-referrer" />
                          ) : (
                            <ImageIcon className="w-3.5 h-3.5 text-amber-400" />
                          )}
                          <span className="truncate max-w-full">Logo Tengah</span>
                        </button>
                        {state.logoTengah && (
                          <button
                            type="button"
                            onClick={() => handleRemoveSingleLogo('tengah')}
                            className="w-full py-0.5 text-[8px] font-bold text-red-400 bg-red-950/30 hover:bg-red-900/40 rounded border border-red-900/50 uppercase cursor-pointer"
                          >
                            Hapus
                          </button>
                        )}
                      </div>

                      {/* Logo Kanan */}
                      <div className="flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => { playBeep('click'); fileInputKananRef.current?.click(); }}
                          className={`py-2 px-1 cursor-pointer hover:bg-slate-800 border text-[9px] uppercase font-bold rounded flex flex-col items-center justify-center gap-1 transition-all ${
                            state.logoKanan ? 'bg-red-950/40 border-red-700 text-red-300' : 'bg-slate-900 border-slate-800 text-slate-400'
                          }`}
                          title="Upload Logo IPSI (Kanan)"
                        >
                          {state.logoKanan ? (
                            <img src={state.logoKanan} alt="Logo Kanan" className="w-6 h-6 object-contain" referrerPolicy="no-referrer" />
                          ) : (
                            <ImageIcon className="w-3.5 h-3.5 text-red-400" />
                          )}
                          <span className="truncate max-w-full">Logo Kanan</span>
                        </button>
                        {state.logoKanan && (
                          <button
                            type="button"
                            onClick={() => handleRemoveSingleLogo('kanan')}
                            className="w-full py-0.5 text-[8px] font-bold text-red-400 bg-red-950/30 hover:bg-red-900/40 rounded border border-red-900/50 uppercase cursor-pointer"
                          >
                            Hapus
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Column (Col 8): Participants Management Table */}
              <div className="col-span-12 lg:col-span-8 flex flex-col gap-3 h-full">
                <div className={`p-4 rounded-2xl border h-full flex flex-col ${
                  theme === 'dark' ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                }`}>
                  <div className="flex items-center justify-between border-b border-slate-850 pb-3 mb-3">
                    <div>
                      <h3 className="text-xs font-black font-sport tracking-widest text-amber-500 uppercase">
                        📋 MANAJEMEN ROSTER PESERTA SENI (TGR)
                      </h3>
                      <p className="text-[9px] text-slate-400 uppercase font-mono">
                        Tambahkan atau hapus atlet seni yang akan dinilai oleh juri
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2 items-center">
                      <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-950 border border-slate-800">
                        <button
                          type="button"
                          onClick={() => { playBeep('click'); setRosterViewMode('urutan'); }}
                          className={`px-2.5 py-1 rounded-md text-[10px] font-mono font-bold uppercase cursor-pointer transition-all ${
                            rosterViewMode === 'urutan' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Urutan Tampil
                        </button>
                        <button
                          type="button"
                          onClick={() => { playBeep('click'); setRosterViewMode('klasemen_pool'); }}
                          className={`px-2.5 py-1 rounded-md text-[10px] font-mono font-bold uppercase cursor-pointer transition-all ${
                            rosterViewMode === 'klasemen_pool' ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          Ranking Pool ({poolGroups.length})
                        </button>
                      </div>

                      {state.pesertaList.length === 0 && (
                        <button
                          onClick={handleGenerateSampleData}
                          className={`px-3 py-1.5 cursor-pointer rounded-lg border text-xs font-black uppercase flex items-center gap-1.5 transition-all ${
                            theme === 'dark' 
                              ? 'bg-purple-950/40 hover:bg-purple-900/40 border-purple-900 text-purple-400' 
                              : 'bg-purple-50 hover:bg-purple-100 border-purple-200 text-purple-700'
                          }`}
                        >
                          Seeding Sampel
                        </button>
                      )}

                      <button
                        onClick={handleOpenAddModal}
                        className="px-3 py-1.5 cursor-pointer rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black font-sport text-xs uppercase flex items-center gap-1 transition-all"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>TAMBAH ATLET</span>
                      </button>
                    </div>
                  </div>

                  {/* Table element */}
                  <div className="flex-1 overflow-y-auto space-y-2 pr-1 max-h-[50vh]">
                    {state.pesertaList.length === 0 ? (
                      <div className="text-center py-12 text-slate-500">
                        Belum ada peserta yang didaftarkan. Gunakan tombol 'Tambah Atlet' atau 'Seeding Sampel' di atas.
                      </div>
                    ) : rosterViewMode === 'klasemen_pool' ? (
                      poolGroups.map((grp) => (
                        <div key={grp.poolKey} className="space-y-1.5 pb-3">
                          <div className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800">
                            <span className="text-[10px] font-mono font-black uppercase text-amber-400">
                              {grp.kategori} • {grp.gender} • {grp.usia} • {grp.poolName}
                            </span>
                            <span className="text-[10px] font-mono tabular-nums text-slate-400">
                              {grp.scoredCount}/{grp.totalCount} Selesai
                            </span>
                          </div>
                          {grp.pesertaList.map((p, idx) => {
                            const isActive = p.id === state.activePesertaId;
                            const poolRank = p.rankingInPool ?? p.ranking;
                            const isDisq = isPesertaDisqualified(p);
                            return (
                              <div
                                key={`${p.id || 'p'}__${idx}`}
                                className={`p-3 rounded-xl border transition-all flex items-center justify-between ${
                                  isActive
                                    ? 'bg-amber-950/20 border-amber-500/80 text-white'
                                    : 'bg-slate-900/20 border-slate-850 text-slate-300'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <div className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center font-black font-mono tabular-nums text-xs ${
                                    isDisq ? 'bg-red-950 text-red-400 border border-red-500/40' :
                                    poolRank === 1 ? 'bg-amber-500 text-slate-950' :
                                    poolRank === 2 ? 'bg-slate-300 text-slate-950' :
                                    poolRank === 3 ? 'bg-amber-700 text-white' :
                                    'bg-slate-800 text-slate-400'
                                  }`}>
                                    {isDisq ? 'DQ' : (poolRank ? `#${poolRank}` : '-')}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="text-[9px] font-mono uppercase text-amber-500/80 font-bold">
                                      {grp.poolName} • UNDIAN #{p.noUndian || p.noUrut}
                                    </div>
                                    <div className={`text-sm font-black uppercase truncate ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
                                      {p.nama}
                                    </div>
                                    <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                                      {p.kontingen} {p.finalScore !== undefined ? `| SKOR: ${p.finalScore.toFixed(3)}` : '| MENUNGGU NILAI'} {p.waktuTampil !== undefined ? `| WAKTU: ${formatTime(p.waktuTampil)}` : ''}
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {!isActive ? (
                                    <button
                                      onClick={() => handleSetActivePeserta(p.id)}
                                      className="px-2.5 py-1 bg-slate-800 border border-slate-700 hover:border-amber-500 text-amber-500 rounded text-[9px] font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-0.5"
                                    >
                                      <span>AKTIFKAN</span>
                                      <ChevronRight className="w-3 h-3" />
                                    </button>
                                  ) : (
                                    <span className="px-2.5 py-1 bg-amber-500 text-slate-950 text-[9px] font-black uppercase rounded-md animate-pulse">
                                      AKTIF DI ARENA
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ))
                    ) : (
                      state.pesertaList.map((p, idx) => {
                        const isActive = p.id === state.activePesertaId;
                        const poolLabel = normalizePoolLabel(p);
                        const poolRank = p.rankingInPool ?? p.ranking;
                        const isDisq = isPesertaDisqualified(p);
                        return (
                          <div
                            key={`${p.id || 'p'}__${idx}`}
                            className={`p-3 rounded-xl border transition-all flex items-center justify-between ${
                              isActive
                                ? 'bg-amber-950/20 border-amber-500/80 text-white'
                                : 'bg-slate-900/20 border-slate-850 text-slate-300'
                            }`}
                          >
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center font-black text-amber-500 font-mono text-xs">
                                {p.noUrut}
                              </div>

                              <div>
                                <div className="text-[9px] font-mono uppercase text-amber-500/80 font-bold">
                                  KATEGORI: {p.kategori} • {poolLabel}
                                </div>
                                <div className={`text-sm font-black uppercase ${theme === 'dark' ? 'text-white' : 'text-slate-800'}`}>
                                  {p.nama}
                                </div>
                                <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                                  {p.kontingen} {isDisq ? '| DISQ' : poolRank !== undefined ? `| RANK #${poolRank} (${poolLabel})` : ''} {p.finalScore !== undefined ? `| SKOR: ${p.finalScore.toFixed(3)}` : ''} {p.waktuTampil !== undefined ? `| WAKTU: ${formatTime(p.waktuTampil)}` : ''}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {!isActive ? (
                                <button
                                  onClick={() => handleSetActivePeserta(p.id)}
                                  className="px-2.5 py-1 bg-slate-800 border border-slate-700 hover:border-amber-500 text-amber-500 rounded text-[9px] font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center gap-0.5"
                                >
                                  <span>AKTIFKAN</span>
                                  <ChevronRight className="w-3 h-3" />
                                </button>
                              ) : (
                                <span className="px-2.5 py-1 bg-amber-500 text-slate-950 text-[9px] font-black uppercase rounded-md animate-pulse">
                                  AKTIF DI ARENA
                                </span>
                              )}

                              <button
                                onClick={() => handleOpenEditModal(p)}
                                className="p-1.5 bg-slate-900 border border-slate-800 text-slate-400 hover:text-amber-500 rounded transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>

                              <button
                                onClick={() => handleDeletePeserta(p.id, p.nama)}
                                className="p-1.5 bg-slate-900 border border-slate-800 text-slate-400 hover:text-red-500 rounded transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 3: KOREKSI JURI & AUDIT LOGS */}
          {activeTab === 'corrections' && (
            <motion.div 
              key="tab-corrections"
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              className="grid grid-cols-12 gap-3 h-full items-start"
            >
              {/* Left column (Col 5): Corrections Approval */}
              <div className="col-span-12 lg:col-span-5 flex flex-col gap-3">
                <div className={`p-4 rounded-2xl border ${
                  theme === 'dark' ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                }`}>
                  <h3 className="text-xs font-black font-sport tracking-widest text-amber-500 uppercase border-b border-slate-850 pb-2 mb-3">
                    🛠️ PERSETUJUAN KOREKSI NILAI JURI
                  </h3>

                  <div className="space-y-3">
                    {pendingCorrections.length === 0 ? (
                      <div className="text-center py-10 text-xs text-slate-400">
                        Tidak ada permintaan koreksi nilai juri yang tertunda (pending).
                      </div>
                    ) : (
                      pendingCorrections.map((c) => (
                        <div 
                          key={c.juriId}
                          className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-955/10 flex flex-col gap-2"
                        >
                          <div className="flex justify-between items-center text-xs font-black uppercase text-amber-500">
                            <span>{c.juriId.toUpperCase()}</span>
                            <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 font-bold">KOREKSI</span>
                          </div>

                          <div className="text-xs text-slate-300">
                            <div>Nama: <span className="font-extrabold text-white">{c.pesertaNama}</span></div>
                            <div className="flex gap-2 items-center mt-1">
                              <span>Original: <strong className="text-slate-400">{c.original.toFixed(3)}</strong></span>
                              <span>→</span>
                              <span>Koreksi: <strong className="text-emerald-400">{c.requested.toFixed(3)}</strong></span>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-2 mt-1">
                            <button
                              onClick={() => handleApproveCorrection(c.juriId)}
                              className="py-1.5 text-[9px] font-black uppercase tracking-wider text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg cursor-pointer transition-colors"
                            >
                              SETUJUI
                            </button>
                            <button
                              onClick={() => handleRejectCorrection(c.juriId)}
                              className="py-1.5 text-[9px] font-black uppercase tracking-wider text-white bg-rose-600 hover:bg-rose-500 rounded-lg cursor-pointer transition-colors"
                            >
                              TOLAK
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>

              {/* Right column (Col 7): Live Audit Logs */}
              <div className="col-span-12 lg:col-span-7 flex flex-col gap-3">
                <div className={`p-4 rounded-2xl border ${
                  theme === 'dark' ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-sm'
                } flex flex-col`}>
                  <h3 className="text-xs font-black font-sport tracking-widest text-amber-500 uppercase border-b border-slate-850 pb-2 mb-3">
                    📜 AUDIT LOGS AKTIVITAS ARENA TGR
                  </h3>

                  <div className="flex-1 overflow-y-auto space-y-2 max-h-[50vh] pr-1">
                    {state.auditLogs.length === 0 ? (
                      <div className="text-center py-10 text-xs text-slate-400">
                        Belum ada aktivitas log yang tercatat.
                      </div>
                    ) : (
                      state.auditLogs.map((log, idx) => (
                        <div 
                          key={`${log.id || 'log'}__${idx}`} 
                          className="p-2 border-b border-slate-850 text-[10px] font-mono flex items-start gap-2 text-slate-300"
                        >
                          <span className="text-amber-500 font-extrabold flex-shrink-0">
                            [{new Date(log.timestamp).toLocaleTimeString()}]
                          </span>
                          <span>
                            <strong className="text-slate-200">{log.user}:</strong> {log.action}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 4: REKAPITULASI & CETAK RESMI */}
          {activeTab === 'rekap' && (
            <motion.div 
              key="tab-rekap"
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              className="max-w-xl mx-auto flex flex-col gap-4"
            >
              <div className={`p-6 rounded-2xl border text-center ${
                theme === 'dark' ? 'bg-slate-900/60 border-slate-800' : 'bg-white border-slate-200 shadow-lg'
              }`}>
                <Award className="w-16 h-16 text-amber-500 mx-auto mb-3 animate-pulse" />
                <h3 className="text-base font-black font-sport tracking-widest text-amber-500 uppercase mb-1">
                  LAPORAN & REKAP NILAI KATEGORI SENI (TGR)
                </h3>
                <p className="text-xs text-slate-400 max-w-sm mx-auto mb-6">
                  Unduh atau cetak seluruh hasil skoring pertandingan untuk kebutuhan arsip Dewan Hakim IPSI dan panitia penyelenggara.
                </p>

                <div className="grid grid-cols-2 gap-3.5">
                  <button
                    onClick={handleDownloadCSV}
                    className="py-3 px-4 rounded-xl font-black font-sport text-xs uppercase flex items-center justify-center gap-1.5 transition-all bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-md"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>UNDUH REKAP CSV (EXCEL)</span>
                  </button>

                  <button
                    onClick={handleExportPDF}
                    className="py-3 px-4 rounded-xl font-black font-sport text-xs uppercase flex items-center justify-center gap-1.5 transition-all bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer shadow-md"
                    title="Cetak Rekapitulasi Nilai Kategori Seni (TGR)"
                  >
                    <FileText className="w-4 h-4" />
                    <span>CETAK PDF RESMI SENI</span>
                  </button>

                  <button
                    onClick={handleExportAllPDF}
                    className="py-3 px-4 rounded-xl font-black font-sport text-xs uppercase flex items-center justify-center gap-1.5 transition-all bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white cursor-pointer shadow-md"
                    title="Cetak Buku Laporan Resmi Keseluruhan Pertandingan Lengkap"
                  >
                    <Award className="w-4 h-4 text-emerald-200" />
                    <span>LAPORAN SELURUH PERTANDINGAN (PDF)</span>
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 5: POOL MANAGEMENT (3-4+ PESERTA PER PARTAI) */}
          {activeTab === 'pool_multi' && (
            <motion.div
              key="tab-pool-multi"
              initial={{ opacity: 0, y: 5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              className="h-full w-full"
            >
              <SekretarisSeniMultiPesertaPanel
                tgrState={state}
                dispatch={dispatch}
                onClose={() => setActiveTab('control')}
                theme={theme}
                onToggleTheme={onToggleTheme}
              />
            </motion.div>
          )}

        </AnimatePresence>
      </main>

      {/* 3. MODAL POPUPS */}
      <AnimatePresence>
        
        {/* Connection QR Barcode Modal (Barcode System) */}
        {showQrModal && (
          <motion.div
            key="qr-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/90 backdrop-blur-md z-[9999] flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 20 }}
              className="bg-slate-950 border border-slate-800 max-w-4xl w-full p-6 md:p-8 rounded-3xl shadow-2xl relative overflow-hidden text-slate-100 animate-none"
            >
              <div className="absolute top-1/4 left-1/3 w-[300px] h-[300px] bg-amber-500/10 rounded-full blur-[100px] pointer-events-none" />
              
              <div className="flex justify-between items-start mb-6 pb-4 border-b border-slate-800">
                <div>
                  <h3 className="text-xl font-black uppercase tracking-tight flex items-center gap-2 text-amber-500">
                    <QrCode className="w-6 h-6 text-amber-500" /> MULTI-DEVICE BARCODE SCORING TGR
                  </h3>
                  <p className="text-xs text-slate-400 mt-1">
                    Scan Barcode/QR Code di bawah menggunakan Handphone atau Tablet untuk menyambungkan perangkat langsung ke sistem skoring seni TGR.
                  </p>
                </div>
                <button
                  onClick={() => { playBeep('click'); setShowQrModal(false); }}
                  className="px-3 py-1.5 bg-slate-900 border border-slate-800 hover:bg-slate-800 rounded-lg text-xs font-bold text-slate-400 transition-colors cursor-pointer"
                >
                  Tutup
                </button>
              </div>

              {/* Grid of roles */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 max-h-[55vh] overflow-y-auto pr-1">
                {[
                  { id: 'juri1', label: 'JURI TGR 1', color: 'border-amber-500/40 bg-amber-950/10 text-amber-400' },
                  { id: 'juri2', label: 'JURI TGR 2', color: 'border-emerald-500/40 bg-emerald-950/10 text-emerald-400' },
                  { id: 'juri3', label: 'JURI TGR 3', color: 'border-sky-500/40 bg-sky-950/10 text-sky-400' },
                  { id: 'juri4', label: 'JURI TGR 4', color: 'border-blue-500/40 bg-blue-950/10 text-blue-400' },
                  { id: 'juri5', label: 'JURI TGR 5', color: 'border-purple-500/40 bg-purple-950/10 text-purple-400' },
                  { id: 'ketua', label: 'KETUA PERTANDINGAN', color: 'border-red-500/40 bg-red-950/10 text-red-400' },
                  { id: 'dewan', label: 'DEWAN TGR', color: 'border-rose-500/40 bg-rose-950/10 text-rose-400' },
                  { id: 'monitor', label: 'LAYAR MONITOR DISPLAY', color: 'border-teal-500/40 bg-teal-950/10 text-teal-400' },
                ].map((item) => {
                  const baseOrigin = getPublicAppOrigin() || window.location.origin;
                  const url = `${baseOrigin}${window.location.pathname}?mode=seni&role=${item.id}`;
                  
                  return (
                    <div 
                      key={item.id} 
                      className={`flex flex-col items-center p-3.5 rounded-2xl border ${item.color} relative overflow-hidden transition-all duration-300 hover:scale-[1.02] shadow-md`}
                    >
                      <span className="text-[9px] uppercase font-black tracking-widest bg-slate-900/90 px-2 py-0.5 rounded-full border border-slate-800 mb-3">
                        {item.label}
                      </span>
                      
                      <div className="p-2.5 bg-white rounded-xl shadow-lg border border-slate-200 transition-transform active:scale-95 duration-200">
                        <QRCodeSVG 
                          value={url} 
                          size={95} 
                          bgColor="#ffffff" 
                          fgColor="#0f172a" 
                          includeMargin={false} 
                          level="H"
                        />
                      </div>

                      <div className="mt-3 w-full text-center">
                        <button
                          onClick={() => {
                            playBeep('valid');
                            navigator.clipboard.writeText(url);
                            showCustomAlert('LINK BERHASIL DISALIN', `Link ${item.label} berhasil disalin ke clipboard!`);
                          }}
                          className="w-full py-1 text-[8px] uppercase font-bold tracking-wider rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
                        >
                          Salin Link
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Add/Edit Participant Modal popup */}
        {showAddModal && (
          <motion.div
            key="add-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-[999]"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="w-full max-w-md bg-slate-900 border border-amber-500/20 rounded-2xl p-6 shadow-2xl space-y-4"
            >
              <h3 className="text-sm font-black font-sport tracking-widest text-amber-500 uppercase border-b border-slate-800 pb-2">
                {editingPeserta ? 'EDIT DATA PESERTA' : 'TAMBAH PESERTA BARU'}
              </h3>

              <form onSubmit={handleSavePeserta} className="space-y-3">
                <div>
                  <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1 font-mono">
                    Nama Peserta / Tim
                  </label>
                  <input
                    type="text"
                    value={formNama}
                    onChange={(e) => setFormNama(e.target.value)}
                    className="w-full py-1.5 px-3 bg-slate-950 border border-slate-800 rounded text-xs text-white"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1 font-mono">
                    Kontingen / Daerah
                  </label>
                  <input
                    type="text"
                    value={formKontingen}
                    onChange={(e) => setFormKontingen(e.target.value)}
                    className="w-full py-1.5 px-3 bg-slate-950 border border-slate-800 rounded text-xs text-white"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1 font-mono">
                      Kategori TGR
                    </label>
                    <select
                      value={formKategori}
                      onChange={(e) => setFormKategori(e.target.value)}
                      className="w-full py-1.5 px-3 bg-slate-950 border border-slate-800 rounded text-xs text-white focus:outline-none"
                    >
                      <option value="Jurus Tunggal Tangan Kosong">Jurus Tunggal Tangan Kosong</option>
                      <option value="Jurus Tunggal Senjata">Jurus Tunggal Senjata</option>
                      <option value="Jurus Ganda">Jurus Ganda</option>
                      <option value="Jurus Ganda Tangan Kosong">Jurus Ganda Tangan Kosong</option>
                      <option value="Jurus Ganda Senjata">Jurus Ganda Senjata</option>
                      <option value="Jurus Regu A">Jurus Regu A</option>
                      <option value="Jurus Regu B">Jurus Regu B</option>
                      <option value="Jurus Regu IPSI">Jurus Regu IPSI</option>
                      <option value="Jurus Bebas">Jurus Bebas</option>
                      <option value="Jurus Seni">Jurus Seni</option>
                      <option value="Tunggal">Tunggal</option>
                      <option value="Ganda">Ganda</option>
                      <option value="Regu">Regu</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1 font-mono">
                      No. Urut Tampil
                    </label>
                    <input
                      type="number"
                      value={formNoUrut}
                      onChange={(e) => setFormNoUrut(parseInt(e.target.value) || 1)}
                      className="w-full py-1.5 px-3 bg-slate-950 border border-slate-800 rounded text-xs text-white"
                      required
                    />
                  </div>
                </div>

                <div className="flex gap-2 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="flex-1 py-2 bg-slate-800 hover:bg-slate-750 text-slate-300 font-bold uppercase tracking-wider text-[10px] rounded cursor-pointer"
                  >
                    BATAL
                  </button>

                  <button
                    type="submit"
                    className="flex-1 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black uppercase tracking-wider text-[10px] rounded cursor-pointer"
                  >
                    SIMPAN ROSTER
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}

        {/* Custom Confirmation Dialog */}
        {customConfirm && customConfirm.show && (
          <motion.div
            key="custom-confirm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/85 backdrop-blur-md z-[99999] flex items-center justify-center p-4 animate-none"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-slate-900 border border-slate-800 max-w-sm w-full p-6 rounded-2xl shadow-2xl text-center"
            >
              <h3 className="text-sm font-black text-amber-500 uppercase tracking-widest mb-2 font-sport">
                {customConfirm.title}
              </h3>
              <p className="text-xs text-slate-350 mb-6 font-medium">
                {customConfirm.message}
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => {
                    playBeep('valid');
                    customConfirm.onConfirm();
                    setCustomConfirm(null);
                  }}
                  className="flex-1 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black uppercase tracking-wider text-[10px] rounded transition-transform active:scale-95 cursor-pointer"
                >
                  Ya, Lanjutkan
                </button>
                <button
                  onClick={() => {
                    playBeep('click');
                    setCustomConfirm(null);
                  }}
                  className="flex-1 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold uppercase tracking-wider text-[10px] border border-slate-700 rounded transition-transform active:scale-95 cursor-pointer"
                >
                  Batal
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Custom Alert Dialog */}
        {customAlert && customAlert.show && (
          <motion.div
            key="custom-alert"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/85 backdrop-blur-md z-[99999] flex items-center justify-center p-4 animate-none"
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-slate-900 border border-slate-800 max-w-sm w-full p-6 rounded-2xl shadow-2xl text-center"
            >
              <h3 className="text-sm font-black text-amber-500 uppercase tracking-widest mb-2 font-sport">
                {customAlert.title}
              </h3>
              <p className="text-xs text-slate-350 mb-6 font-medium">
                {customAlert.message}
              </p>
              <button
                onClick={() => {
                  playBeep('click');
                  setCustomAlert(null);
                }}
                className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold uppercase tracking-wider text-[10px] border border-slate-700 rounded transition-transform active:scale-95 cursor-pointer"
              >
                Tutup
              </button>
            </motion.div>
          </motion.div>
        )}

        {/* Modal Pengaturan Logo & Nama Kejuaraan Seni */}
        {showLogoEventModal && (
          <motion.div
            key="logo-event-modal-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 z-[99999] overflow-y-auto"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className={`w-full max-w-2xl border rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4 my-6 max-h-[90vh] overflow-y-auto ${
                theme === 'dark' ? 'bg-slate-900 border-amber-500/30 text-white' : 'bg-white border-slate-200 text-slate-900'
              }`}
            >
              {/* Header Modal */}
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
                    <Trophy className="w-5 h-5 text-amber-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black font-sport tracking-wider text-amber-400 uppercase">
                      PENGATURAN LOGO & NAMA KEJUARAAN SENI (TGR)
                    </h3>
                    <p className="text-[10px] text-slate-400 font-mono">
                      Konfigurasi identitas turnamen, header berjalan, monitor TGR, dan dokumen cetak
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowLogoEventModal(false)}
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {saveSuccessMsg && (
                <div className="p-2.5 rounded-xl bg-emerald-950/50 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-2">
                  <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{saveSuccessMsg}</span>
                </div>
              )}

              {/* Bagian 1: Nama Kejuaraan */}
              <div className="space-y-2">
                <div className="flex justify-between items-center">
                  <label className="text-[10px] font-mono font-extrabold uppercase text-amber-400 tracking-wider">
                    NAMA KEJUARAAN / TURNAMEN PENCAK SILAT
                  </label>
                  <span className="text-[9px] text-slate-400 font-mono">Tampil di Monitor & Running Marquee</span>
                </div>
                
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={formNamaEvent}
                    onChange={(e) => setFormNamaEvent(e.target.value)}
                    placeholder="Contoh: KEJUARAAN NASIONAL PENCAK SILAT IPSI 2026"
                    className={`flex-1 py-2 px-3 text-xs font-bold rounded-xl border outline-none font-mono ${
                      theme === 'dark'
                        ? 'bg-slate-950 border-slate-800 text-white focus:border-amber-500'
                        : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-amber-500'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => handleSaveNamaEventOnly()}
                    className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black uppercase text-xs rounded-xl transition-transform active:scale-95 cursor-pointer flex items-center gap-1.5 shadow"
                  >
                    <Check className="w-4 h-4" />
                    <span>Simpan</span>
                  </button>
                </div>

                {/* Live Running Marquee Simulation */}
                <div className="p-3 rounded-xl bg-black/40 border border-amber-900/30 overflow-hidden relative mt-2">
                  <div className="flex justify-between items-center text-[8px] font-mono uppercase text-amber-500/80 mb-1.5">
                    <span>⚡ SIMULASI HEADER BERJALAN PADA MONITOR:</span>
                    <span className="bg-amber-950/60 px-2 py-0.5 rounded text-amber-300 font-bold">LIVE PREVIEW</span>
                  </div>
                  <div className="py-2 px-3 bg-gradient-to-r from-amber-950/30 via-slate-900 to-amber-950/30 rounded-lg border border-amber-500/20 text-center truncate">
                    <span className="text-sm font-black tracking-wider text-amber-400 uppercase drop-shadow-[0_2px_8px_rgba(245,158,11,0.3)]">
                      🏆 {formNamaEvent.trim() || 'KEJUARAAN NASIONAL PENCAK SILAT IPSI 2026'}
                    </span>
                  </div>
                </div>

                {/* Preset Name Suggestions */}
                <div>
                  <span className="text-[9px] font-mono text-slate-400 uppercase block mb-1">
                    Pilihan Nama Cepat:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {PRESET_EVENT_NAMES.map((name, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          setFormNamaEvent(name);
                          handleSaveNamaEventOnly(name);
                        }}
                        className={`text-[9px] font-bold px-2.5 py-1 rounded-lg border transition-all cursor-pointer ${
                          formNamaEvent === name
                            ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                            : 'bg-slate-800/40 border-slate-700/60 text-slate-400 hover:text-white hover:bg-slate-800'
                        }`}
                      >
                        + {name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Bagian 2: Tiga Slot Logo */}
              <div className="space-y-3 pt-3 border-t border-slate-800/80">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-[10px] font-mono font-extrabold uppercase text-amber-400 tracking-wider">
                      PENGATURAN 3 SLOT LOGO MONITOR & DOKUMEN CETAK
                    </h4>
                    <p className="text-[9px] text-slate-400 font-mono">
                      Dukungan format gambar: PNG, JPG, SVG, WebP transparan
                    </p>
                  </div>
                  {(state.logoKiri || state.logoTengah || state.logoKanan) && (
                    <button
                      type="button"
                      onClick={handleResetAllLogos}
                      className="text-[9px] text-red-400 hover:text-red-300 font-bold uppercase tracking-wider px-2 py-1 rounded bg-red-950/30 border border-red-900/40 cursor-pointer"
                    >
                      Hapus Semua Logo
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Slot 1: Logo Kiri */}
                  <div className={`p-3 rounded-xl border flex flex-col justify-between ${
                    state.logoKiri
                      ? (theme === 'dark' ? 'bg-cyan-950/20 border-cyan-800' : 'bg-cyan-50/50 border-cyan-200')
                      : (theme === 'dark' ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-200')
                  }`}>
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[9px] font-mono font-extrabold uppercase text-cyan-400">
                          LOGO KIRI
                        </span>
                        <span className="text-[8px] bg-cyan-950/60 text-cyan-300 px-1.5 py-0.5 rounded font-mono font-bold">
                          Kiri Atas
                        </span>
                      </div>
                      <p className="text-[9px] text-slate-400 mb-2">
                        Logo Kejuaraan / Lambang Pemda / Tuan Rumah
                      </p>

                      {/* Preview Box */}
                      <div className="w-full h-24 rounded-lg bg-black/25 border border-slate-800/80 flex items-center justify-center p-2 mb-2">
                        {state.logoKiri ? (
                          <img src={state.logoKiri} alt="Logo Kiri" className="max-w-full max-h-full object-contain" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="text-center text-slate-500 flex flex-col items-center gap-1">
                            <ImageIcon className="w-6 h-6" />
                            <span className="text-[9px]">Belum Ada Logo</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => { playBeep('click'); fileInputKiriRef.current?.click(); }}
                          className="flex-1 py-1.5 px-2 bg-cyan-600 hover:bg-cyan-500 text-white font-black text-[9px] uppercase rounded-lg cursor-pointer flex items-center justify-center gap-1"
                        >
                          <Upload className="w-3 h-3" />
                          <span>{state.logoKiri ? 'Ganti' : 'Pilih File'}</span>
                        </button>
                        {state.logoKiri && (
                          <button
                            type="button"
                            onClick={() => handleRemoveSingleLogo('kiri')}
                            className="py-1.5 px-2 bg-red-950/40 hover:bg-red-900/50 text-red-400 font-bold text-[9px] uppercase rounded-lg cursor-pointer flex items-center gap-1"
                            title="Hapus Logo Kiri"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleApplyPresetLogo('kiri', 'silat')}
                        className="w-full py-1 text-[8px] font-bold text-slate-400 hover:text-cyan-300 bg-slate-800/40 hover:bg-slate-800 rounded border border-slate-700/50 uppercase cursor-pointer"
                      >
                        Gunakan Logo Silat TGR
                      </button>
                    </div>
                  </div>

                  {/* Slot 2: Logo Tengah */}
                  <div className={`p-3 rounded-xl border flex flex-col justify-between ${
                    state.logoTengah
                      ? (theme === 'dark' ? 'bg-amber-950/20 border-amber-800' : 'bg-amber-50/50 border-amber-200')
                      : (theme === 'dark' ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-200')
                  }`}>
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[9px] font-mono font-extrabold uppercase text-amber-400">
                          LOGO TENGAH
                        </span>
                        <span className="text-[8px] bg-amber-950/60 text-amber-300 px-1.5 py-0.5 rounded font-mono font-bold">
                          Tengah Layar
                        </span>
                      </div>
                      <p className="text-[9px] text-slate-400 mb-2">
                        Logo Event / Sponsor / Maskot Resmi
                      </p>

                      {/* Preview Box */}
                      <div className="w-full h-24 rounded-lg bg-black/25 border border-slate-800/80 flex items-center justify-center p-2 mb-2">
                        {state.logoTengah ? (
                          <img src={state.logoTengah} alt="Logo Tengah" className="max-w-full max-h-full object-contain" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="text-center text-slate-500 flex flex-col items-center gap-1">
                            <ImageIcon className="w-6 h-6" />
                            <span className="text-[9px]">Belum Ada Logo</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => { playBeep('click'); fileInputTengahRef.current?.click(); }}
                          className="flex-1 py-1.5 px-2 bg-amber-600 hover:bg-amber-500 text-white font-black text-[9px] uppercase rounded-lg cursor-pointer flex items-center justify-center gap-1"
                        >
                          <Upload className="w-3 h-3" />
                          <span>{state.logoTengah ? 'Ganti' : 'Pilih File'}</span>
                        </button>
                        {state.logoTengah && (
                          <button
                            type="button"
                            onClick={() => handleRemoveSingleLogo('tengah')}
                            className="py-1.5 px-2 bg-red-950/40 hover:bg-red-900/50 text-red-400 font-bold text-[9px] uppercase rounded-lg cursor-pointer flex items-center gap-1"
                            title="Hapus Logo Tengah"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleApplyPresetLogo('tengah', 'kemenpora')}
                        className="w-full py-1 text-[8px] font-bold text-slate-400 hover:text-amber-300 bg-slate-800/40 hover:bg-slate-800 rounded border border-slate-700/50 uppercase cursor-pointer"
                      >
                        Gunakan Logo Kemenpora
                      </button>
                    </div>
                  </div>

                  {/* Slot 3: Logo Kanan */}
                  <div className={`p-3 rounded-xl border flex flex-col justify-between ${
                    state.logoKanan
                      ? (theme === 'dark' ? 'bg-red-950/20 border-red-800' : 'bg-red-50/50 border-red-200')
                      : (theme === 'dark' ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-200')
                  }`}>
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[9px] font-mono font-extrabold uppercase text-red-400">
                          LOGO KANAN
                        </span>
                        <span className="text-[8px] bg-red-950/60 text-red-300 px-1.5 py-0.5 rounded font-mono font-bold">
                          Kanan Atas
                        </span>
                      </div>
                      <p className="text-[9px] text-slate-400 mb-2">
                        Logo Resmi IPSI / Federasi Pencak Silat
                      </p>

                      {/* Preview Box */}
                      <div className="w-full h-24 rounded-lg bg-black/25 border border-slate-800/80 flex items-center justify-center p-2 mb-2">
                        {state.logoKanan ? (
                          <img src={state.logoKanan} alt="Logo Kanan" className="max-w-full max-h-full object-contain" referrerPolicy="no-referrer" />
                        ) : (
                          <div className="text-center text-slate-500 flex flex-col items-center gap-1">
                            <ImageIcon className="w-6 h-6" />
                            <span className="text-[9px]">Belum Ada Logo</span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => { playBeep('click'); fileInputKananRef.current?.click(); }}
                          className="flex-1 py-1.5 px-2 bg-red-600 hover:bg-red-500 text-white font-black text-[9px] uppercase rounded-lg cursor-pointer flex items-center justify-center gap-1"
                        >
                          <Upload className="w-3 h-3" />
                          <span>{state.logoKanan ? 'Ganti' : 'Pilih File'}</span>
                        </button>
                        {state.logoKanan && (
                          <button
                            type="button"
                            onClick={() => handleRemoveSingleLogo('kanan')}
                            className="py-1.5 px-2 bg-red-950/40 hover:bg-red-900/50 text-red-400 font-bold text-[9px] uppercase rounded-lg cursor-pointer flex items-center gap-1"
                            title="Hapus Logo Kanan"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleApplyPresetLogo('kanan', 'ipsi')}
                        className="w-full py-1 text-[8px] font-bold text-slate-400 hover:text-red-300 bg-slate-800/40 hover:bg-slate-800 rounded border border-slate-700/50 uppercase cursor-pointer"
                      >
                        Gunakan Logo Standar IPSI
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="flex justify-end pt-3 border-t border-slate-800/80">
                <button
                  type="button"
                  onClick={() => setShowLogoEventModal(false)}
                  className={`px-5 py-2 text-xs font-bold uppercase rounded-xl border transition-colors cursor-pointer ${
                    theme === 'dark'
                      ? 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-white'
                      : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                  }`}
                >
                  Selesai & Tutup
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}

        {/* Modal Pilih Partai Pertandingan Seni TGR */}
        {showPilihPartaiModal && (
          <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md z-[9999] flex items-center justify-center p-3 sm:p-5">
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 15 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 15 }}
              className="bg-slate-950 border border-slate-800 max-w-3xl w-full max-h-[90vh] flex flex-col rounded-3xl shadow-2xl relative overflow-hidden text-slate-100"
            >
              {/* Header */}
              <div className="flex justify-between items-center p-4 sm:p-5 border-b border-slate-850 bg-slate-900/60">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400 shadow-inner">
                    <ListOrdered className="w-5 h-5 text-amber-400" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-black uppercase tracking-tight text-white flex items-center gap-2">
                      <span>PILIH PARTAI SENI (TGR)</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Pilih partai atau peserta aktif untuk dimuat ke layar dan juri seni
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 bg-slate-900 border border-slate-800 rounded-xl text-xs font-mono">
                    <span className="text-slate-400">Partai Aktif:</span>
                    <span className="font-black text-amber-400">{state.partai || '01'}</span>
                  </div>
                  <button
                    onClick={() => { playBeep('click'); setShowPilihPartaiModal(false); }}
                    className="p-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 cursor-pointer transition-colors"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Toolbar: Search & Direct Custom Partai Input */}
              <div className="p-4 border-b border-slate-850 bg-slate-900/30 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={partaiSearchQuery}
                    onChange={(e) => setPartaiSearchQuery(e.target.value)}
                    placeholder="Cari nama atlet, kontingen, kategori, no urut..."
                    className="w-full pl-9 pr-8 py-2 text-xs bg-slate-900 border border-slate-800 rounded-xl text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none font-bold"
                  />
                  {partaiSearchQuery && (
                    <button
                      onClick={() => setPartaiSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Custom Partai Input */}
                <div className="flex items-center gap-1.5 bg-slate-900/90 p-1 pl-2.5 rounded-xl border border-amber-500/30">
                  <span className="text-[10px] font-mono font-bold text-amber-400 uppercase tracking-wider">Atur Partai:</span>
                  <input
                    type="text"
                    value={customPartaiInput}
                    onChange={(e) => setCustomPartaiInput(e.target.value)}
                    placeholder="Contoh: Partai 2"
                    className="w-28 py-1 px-2 text-xs bg-slate-950 border border-slate-800 rounded-lg text-white font-mono font-bold outline-none focus:border-amber-400"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && customPartaiInput.trim()) {
                        handleSelectSeniPartai(customPartaiInput);
                      }
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (customPartaiInput.trim()) {
                        handleSelectSeniPartai(customPartaiInput);
                      }
                    }}
                    disabled={!customPartaiInput.trim()}
                    className="py-1 px-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-30 disabled:pointer-events-none text-slate-950 font-black text-xs uppercase rounded-lg transition-all cursor-pointer"
                  >
                    Terapkan
                  </button>
                </div>
              </div>

              {/* List of participants */}
              <div className="flex-1 overflow-y-auto p-4 custom-scrollbar max-h-[58vh]">
                {state.pesertaList.length === 0 ? (
                  <div className="text-center py-10 bg-slate-900/30 rounded-2xl border border-dashed border-slate-800 p-6">
                    <p className="text-sm font-bold text-slate-300">Belum Ada Peserta Seni Terdaftar</p>
                    <p className="text-xs text-slate-400 mt-1">
                      Gunakan kolom "Atur Partai" di atas untuk mengubah nomor partai gelanggang secara langsung.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {state.pesertaList
                      .filter(p => {
                        if (!partaiSearchQuery.trim()) return true;
                        const q = partaiSearchQuery.toLowerCase();
                        return (
                          p.nama.toLowerCase().includes(q) ||
                          p.kontingen.toLowerCase().includes(q) ||
                          p.kategori.toLowerCase().includes(q) ||
                          p.noUrut.toString().includes(q) ||
                          (p.partai && p.partai.toLowerCase().includes(q))
                        );
                      })
                      .map((p, idx) => {
                        const isActive = state.activePesertaId === p.id;
                        const targetPartaiLabel = p.partai || `Partai ${p.noUrut}`;

                        return (
                          <div
                            key={`${p.id || 'p'}__${idx}`}
                            className={`p-3 rounded-2xl border transition-all ${
                              isActive
                                ? 'bg-purple-950/40 border-purple-500 shadow-md ring-1 ring-purple-500/40'
                                : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                            } flex flex-col justify-between`}
                          >
                            <div>
                              <div className="flex items-center justify-between mb-1.5">
                                <span className="px-2 py-0.5 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30 font-mono font-black text-[10px]">
                                  No {p.noUrut} • {targetPartaiLabel}
                                </span>
                                {isActive ? (
                                  <span className="px-2 py-0.5 rounded-full text-[9px] font-black bg-purple-500 text-white animate-pulse">
                                    ★ AKTIF
                                  </span>
                                ) : p.status === 'Sudah Menilai' || p.finalScore !== undefined ? (
                                  <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-800 text-emerald-400 border border-emerald-900/40">
                                    ✓ NILAI: {p.finalScore !== undefined ? p.finalScore.toFixed(3) : '-'}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-800 text-slate-400">
                                    TERJADWAL
                                  </span>
                                )}
                              </div>

                              <div className="font-black text-white text-xs uppercase truncate">
                                {p.nama}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono truncate">
                                {p.kontingen} • {p.kategori}
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() => handleSelectSeniPartai(targetPartaiLabel, p.id)}
                              className={`mt-2.5 w-full py-1.5 px-3 rounded-xl font-black text-xs uppercase flex items-center justify-center gap-1.5 cursor-pointer transition-all active:scale-[0.98] ${
                                isActive
                                  ? 'bg-purple-600 text-white shadow-sm'
                                  : 'bg-slate-800 hover:bg-slate-750 text-slate-200 border border-slate-700'
                              }`}
                            >
                              <Play className="w-3.5 h-3.5" />
                              <span>{isActive ? 'Sedang Tampil (Pilih Ulang)' : 'Pilih Partai & Peserta Ini'}</span>
                            </button>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="p-3.5 border-t border-slate-850 bg-slate-900/60 flex items-center justify-between text-xs text-slate-400">
                <span className="font-mono text-[11px]">
                  Total Peserta: <strong className="text-white">{state.pesertaList.length}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => { playBeep('click'); setShowPilihPartaiModal(false); }}
                  className="px-4 py-1.5 bg-slate-800 hover:bg-slate-750 text-white font-bold text-xs uppercase rounded-xl transition-colors cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* Modal Upload Jadwal Pertandingan */}
        <UploadJadwalModal
          isOpen={showUploadJadwalModal}
          onClose={() => setShowUploadJadwalModal(false)}
          onApplySchedule={handleApplyUploadedSchedule}
          currentArenaName={state.gelanggang ? `Gelanggang ${state.gelanggang}` : 'Gelanggang 1'}
          defaultMode="seni"
        />

        {/* Floating Upload Success Toast */}
        {uploadScheduleToast && (
          <div className="fixed bottom-6 right-6 z-[999999] bg-emerald-600 border border-emerald-400 text-white px-4 py-3 rounded-xl shadow-2xl flex items-center gap-2 animate-bounce">
            <CheckCircle className="w-5 h-5 text-white" />
            <span className="text-xs font-bold font-mono">{uploadScheduleToast}</span>
          </div>
        )}

      </AnimatePresence>

      {/* Global Hidden File Inputs for Logos */}
      <input
        type="file"
        ref={fileInputKiriRef}
        accept="image/*"
        onChange={(e) => handleLogoUpload('kiri', e)}
        className="hidden"
      />
      <input
        type="file"
        ref={fileInputTengahRef}
        accept="image/*"
        onChange={(e) => handleLogoUpload('tengah', e)}
        className="hidden"
      />
      <input
        type="file"
        ref={fileInputKananRef}
        accept="image/*"
        onChange={(e) => handleLogoUpload('kanan', e)}
        className="hidden"
      />

      {/* 4. FOOTER STATUS BAR */}
      <footer className={`border-t px-4 py-2 flex items-center justify-between text-[8px] font-mono tracking-widest uppercase flex-shrink-0 ${
        theme === 'dark' ? 'border-slate-900 bg-slate-950 text-slate-600' : 'border-slate-200 bg-white text-slate-400'
      }`}>
        <span>IPSI DIGITAL SCORING TGR SEKRETARIS CONTROLLER</span>
        <span>Akses Admin: sekretaris2026 | Timer Sync Online</span>
      </footer>
    </div>
  );
}
