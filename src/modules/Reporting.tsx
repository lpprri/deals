// Modul Reports — 7 bagian (restrukturisasi 23/11/2026, instruksi pengguna
// 13:44 WIB): Dashboard (ringkasan) · Work Unit Performance · Officer
// Performance · Contract / PNBP Report (Monthly + Head Office) · MoU Report
// · Service Support Report · Receivables & Deposits Report.
// Laporan OTOMATIS: tidak ada form input isi; pengguna memilih bagian dan
// periode, sistem menyusun dari data.
// TOTAL KONTROL wajib tampil di atas tabel laporan dan dihitung dari
// baris-baris laporan yang sama, sehingga total selalu sama dengan
// jumlah baris. Sel yang tidak ada nilainya diisi "0" (aturan kantor pusat).
//
// ATURAN JUJUR yang dipakai bagian baru:
// - Capaian Target = pembayaran TERVERIFIKASI tahun berjalan s.d. periode
//   terpilih ÷ TARGET_PNBP_TAHUNAN (master.ts). Target BELUM ADA di aplikasi
//   (Q-02 masih kosong; Juknis PNBP Perdirut 13/2025: tiap satker menetapkan
//   target tahunannya lewat SIMPONI V2), jadi TARGET_PNBP_TAHUNAN = 0 dan
//   kartu tampil "—" + "Target not set yet" — angka target TIDAK dikarang.
//   Target per officer = target satker ÷ jumlah operator (bagi rata, 5).
// - Nilai Kerja Sama Kontrak = Σ (nilaiKontrak + denda) — Total Revenue
//   per kontrak (denda = totalDendaKontrak: Σ Denda.jumlah atas tagihan
//   kontrak itu, status selain "Dihapus"). Basis yang sama dengan
//   Employee Rank (tanggalTandaTangan, fallback tanggalMulai); definisi
//   diubah 23/11/2026 atas keputusan pengguna (sebelumnya Σ nilaiKontrak
//   saja). Diubah di satu tempat per bagian (nilaiKontrakPeriode untuk
//   unit, nilaiKontrak per baris officer).
// - Commitment TIDAK punya field operator/PIC (hanya penandatangan dari
//   pihak mitra), jadi nilai dukungan TIDAK bisa dipecah per officer —
//   tampil "—" per baris officer dengan catatan; total unit tampil di
//   Work Unit Performance. Data Commitment seluruhnya 13/03/2024, jadi
//   periode 2026 selalu 0 baris (jujur, dengan total sepanjang waktu).
// - Meeting: field rriRepresentatives ADA (atribusi performa), tetapi data
//   seed hanya 2 meeting dan keduanya bernama contoh ('Andi Pratama
//   (Contoh)') — bukan operator Palembang — jadi riwayat meeting per
//   officer 0 sampai RRI Representative dicatat di meeting.
// - Klien yang dimiliki = klien unik dari kontrak yang ditutup operator
//   itu (operatorPenutup → kontrak.klienId).
// - MoU per officer memakai pic; PIC yang bukan operator (mis. Selvia Lena)
//   TIDAK dipaksa ke baris officer — diringkas di catatan "Other PICs".

import { useEffect, useRef, useState } from 'react';
import type { ModulProps } from '../lib/store';
import type { Commitment, JenisPnBP, Mou } from '../lib/types';
import {
  hitungTotalKontrol,
  dibayarTerverifikasi,
  sisaTagihan,
  statusTagihan,
  kelompokUmurPiutang,
  kontrakDalamPeriode,
  rankingOperator,
  ringkasanPeriodeRanking,
} from '../lib/derive';
import {
  formatRupiah,
  formatPeriode,
  formatAngka,
  formatTanggal,
  periodeDariTanggal,
  hariIniIso,
} from '../lib/format';
import {
  jenisPnBPDariKodeAkun,
  uraianKodeAkun,
  OPERATOR_PALEMBANG,
  TARGET_PNBP_TAHUNAN,
  SATKER_PILOT,
} from '../lib/master';
import { sisaHariMou } from '../lib/kontrakTampilan';
import { totalDendaKontrak } from '../lib/realisasi';
import {
  labelJenisPnBP,
  labelStatusTagihan,
  labelUmurPiutang,
  labelUraianKodeAkun,
} from '../lib/labels';


/** Status laporan (Draft / Diverifikasi / Terkunci — belum ada di labels.ts, pemetaan lokal). */
const PETA_STATUS_LAPORAN: Record<string, string> = {
  Draft: 'Draft',
  Diverifikasi: 'Verified',
  Terkunci: 'Locked',
};
function labelStatusLaporan(status: string): string {
  return PETA_STATUS_LAPORAN[status] ?? status;
}
import { bolehAksi } from '../lib/permissions';
import {
  Baris,
  Kartu,
  JudulBagian,
  StatCard,
  StatusBadge,
  Tabel,
  Td,
  Th,
  TombolUtama,
  Peringatan,
  Label,
  inputClass,
} from '../components/ui';

/** Bagian Laporan — daftar seksi dipakai juga sub-navigasi kiri di App.tsx (pindah dari tab atas 02/12/2026). */
export type BagianLaporan =
  | 'dashboard'
  | 'work-unit'
  | 'officer'
  | 'contract'
  | 'mou'
  | 'commitment'
  | 'receivables';
type SubKontrak = 'bulanan' | 'kantor-pusat';
/** Jenis laporan yang sudah ada (Monthly / Receivables / Head Office) — logika ketiganya TIDAK berubah, hanya penempatan tab. */
type JenisLaporan = 'bulanan' | 'piutang' | 'kantor-pusat';
type StatusLaporan = 'Draft' | 'Diverifikasi' | 'Terkunci';

export const TABS: { id: BagianLaporan; label: string }[] = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'work-unit', label: 'Kinerja Satuan Kerja' },
  { id: 'officer', label: 'Kinerja Operator' },
  { id: 'contract', label: 'Contract / PNBP Report' },
  { id: 'mou', label: 'MoU Report' },
  { id: 'commitment', label: 'Service Support Report' },
  { id: 'receivables', label: 'Receivables & Deposits Report' },
];

const NAMA_FILE: Record<string, string> = {
  bulanan: 'monthly-pnbp',
  piutang: 'receivables-deposits',
  'kantor-pusat': 'head-office',
  mou: 'mou-report',
  commitment: 'service-support-report',
};

const PERIODE_2026: string[] = Array.from(
  { length: 12 },
  (_, i) => `2026-${String(i + 1).padStart(2, '0')}`,
);

interface BarisBulanan {
  kontrakId: string;
  nomorPks: string;
  klien: string;
  jenisPnBP: JenisPnBP;
  kodeAkun: string;
  nilaiKontrak: number;
  nilaiTagihan: number;
  pembayaran: number;
  sisa: number;
}

interface BarisPiutang {
  nomor: string;
  kontrak: string;
  uraian: string;
  nilai: number;
  dibayar: number;
  sisa: number;
  status: string;
  umur: string;
  kodeAkun: string;
}

interface BarisSatker {
  satkerKode: string;
  satkerNama: string;
  qty: number;
  fungsional: number;
  umum: number;
  sisa: number;
}

interface BarisOfficer {
  operator: string;
  nilaiKontrak: number;
  jumlahKontrak: number;
  jumlahMou: number;
  jumlahMeeting: number;
  meetingTerakhir: string | null;
  jumlahKlien: number;
}

function jumlahBarisBulanan(baris: BarisBulanan[]) {
  return baris.reduce(
    (s, b) => ({
      qty: s.qty + 1,
      nilaiKontrak: s.nilaiKontrak + b.nilaiKontrak,
      nilaiTagihan: s.nilaiTagihan + b.nilaiTagihan,
      pembayaran: s.pembayaran + b.pembayaran,
      sisa: s.sisa + b.sisa,
    }),
    { qty: 0, nilaiKontrak: 0, nilaiTagihan: 0, pembayaran: 0, sisa: 0 },
  );
}

function perKodeAkunDariBaris(baris: { kodeAkun: string; nilaiTagihan: number; pembayaran: number }[]) {
  const peta = new Map<string, { tagihan: number; pembayaran: number }>();
  baris.forEach((b) => {
    const lama = peta.get(b.kodeAkun) ?? { tagihan: 0, pembayaran: 0 };
    peta.set(b.kodeAkun, {
      tagihan: lama.tagihan + b.nilaiTagihan,
      pembayaran: lama.pembayaran + b.pembayaran,
    });
  });
  return [...peta.entries()]
    .sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([kodeAkun, v]) => ({ kodeAkun, ...v }));
}

/** Hitung jumlah per kunci (kategori/jenis/PIC MoU) — terurut terbanyak dulu. */
function hitungPerKunci<T>(daftar: T[], kunci: (x: T) => string) {
  const peta = new Map<string, number>();
  daftar.forEach((x) => peta.set(kunci(x), (peta.get(kunci(x)) ?? 0) + 1));
  return [...peta.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/**
 * Capaian target (%), atau '—' bila target belum ditetapkan
 * (TARGET_PNBP_TAHUNAN = 0) — angka target tidak dikarang.
 */
function capaianTarget(realisasi: number, target: number): string {
  return target > 0 ? `${((realisasi / target) * 100).toFixed(1)}%` : '—';
}

function waktuSekarang(): string {
  return new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function unduhCsv(namaFile: string, baris: string[][]) {
  const isi = baris
    .map((r) =>
      r
        .map((sel) => {
          const teks = String(sel);
          return /[",\n]/.test(teks) ? `"${teks.replace(/"/g, '""')}"` : teks;
        })
        .join(','),
    )
    .join('\n');
  const blob = new Blob([isi], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = namaFile;
  a.click();
  URL.revokeObjectURL(url);
}

interface ReportingProps extends ModulProps {
  /** Bagian yang dipilih dari sub-navigasi kiri (App.tsx). */
  bagian: BagianLaporan;
}

export default function Reporting(props: ReportingProps) {
  const { data, user, bagian } = props;
  const [subKontrak, setSubKontrak] = useState<SubKontrak>('bulanan');
  const [periode, setPeriode] = useState('2026-02');
  const [status, setStatus] = useState<StatusLaporan>('Draft');
  const [verifikasiInfo, setVerifikasiInfo] = useState<string | null>(null);
  const [kunciInfo, setKunciInfo] = useState<string | null>(null);

  const kontrol = hitungTotalKontrol(data);
  /** Satker kerja unit ini — dari profil pengguna; fallback pilot Palembang. */
  const satkerAktif = user.satker ?? SATKER_PILOT;
  /** Jenis laporan yang sudah ada, diturunkan dari bagian + sub-tampilan. */
  const jenis: JenisLaporan | null =
    bagian === 'contract' ? subKontrak : bagian === 'receivables' ? 'piutang' : null;
  const adaVerifikasi = bagian === 'contract' || bagian === 'receivables';

  const resetSnapshot = () => {
    setStatus('Draft');
    setVerifikasiInfo(null);
    setKunciInfo(null);
  };

  /** Pindah bagian dari sub-navigasi kiri mereset status verifikasi (dulu dilakukan pilihBagian saat pindah tab atas). */
  const bagianSebelumnya = useRef<BagianLaporan>(bagian);
  useEffect(() => {
    if (bagianSebelumnya.current !== bagian) {
      bagianSebelumnya.current = bagian;
      resetSnapshot();
    }
  }, [bagian]);

  const pilihSubKontrak = (s: SubKontrak) => {
    setSubKontrak(s);
    resetSnapshot();
  };

  const pilihPeriode = (p: string) => {
    setPeriode(p);
    resetSnapshot();
  };

  const namaKlien = (klienId: string): string =>
    data.klien.find((k) => k.id === klienId)?.nama ?? klienId;

  // ---------- Laporan Bulanan PNBP (logika TIDAK berubah) ----------
  const tagihanPeriode = data.tagihan.filter(
    (t) => periodeDariTanggal(t.tanggalTerbit) === periode,
  );

  const barisBulanan: BarisBulanan[] = data.kontrak
    .map((k) => {
      const tagihanKontrak = tagihanPeriode.filter((t) => t.kontrakId === k.id);
      if (tagihanKontrak.length === 0) return null;
      const kodeAkun = tagihanKontrak[0].kodeAkun;
      const nilaiTagihan = tagihanKontrak.reduce((s, t) => s + t.nilai, 0);
      const idTagihan = new Set(tagihanKontrak.map((t) => t.id));
      const pembayaran = data.pembayaran
        .filter(
          (p) =>
            p.statusVerifikasi === 'Terverifikasi' &&
            idTagihan.has(p.tagihanId) &&
            periodeDariTanggal(p.tanggalBayar) === periode,
        )
        .reduce((s, p) => s + p.jumlah, 0);
      return {
        kontrakId: k.id,
        nomorPks: k.nomorPks,
        klien: namaKlien(k.klienId),
        jenisPnBP: jenisPnBPDariKodeAkun(kodeAkun) ?? k.jenisPnBP,
        kodeAkun,
        nilaiKontrak: k.nilaiKontrak,
        nilaiTagihan,
        pembayaran,
        sisa: nilaiTagihan - pembayaran,
      } satisfies BarisBulanan;
    })
    .filter((b): b is BarisBulanan => b !== null);

  const barisFungsional = barisBulanan.filter((b) => b.jenisPnBP === 'Fungsional');
  const barisUmum = barisBulanan.filter((b) => b.jenisPnBP === 'Umum');
  const totalFungsional = jumlahBarisBulanan(barisFungsional);
  const totalUmum = jumlahBarisBulanan(barisUmum);
  const totalBulanan = jumlahBarisBulanan(barisBulanan);
  const rekapBulanan = {
    qty: totalFungsional.qty + totalUmum.qty,
    nilaiKontrak: totalFungsional.nilaiKontrak + totalUmum.nilaiKontrak,
    nilaiTagihan: totalFungsional.nilaiTagihan + totalUmum.nilaiTagihan,
    pembayaran: totalFungsional.pembayaran + totalUmum.pembayaran,
    sisa: totalFungsional.sisa + totalUmum.sisa,
  };
  const rekapCocok =
    rekapBulanan.qty === totalBulanan.qty &&
    rekapBulanan.nilaiTagihan === totalBulanan.nilaiTagihan &&
    rekapBulanan.pembayaran === totalBulanan.pembayaran &&
    rekapBulanan.sisa === totalBulanan.sisa;

  // ---------- Laporan Piutang & Penyetoran (logika TIDAK berubah) ----------
  const barisPiutang: BarisPiutang[] = data.tagihan.map((t) => ({
    nomor: t.nomor,
    kontrak:
      data.kontrak.find((k) => k.id === t.kontrakId)?.nomorPks ?? t.kontrakId,
    uraian: t.uraian,
    nilai: t.nilai,
    dibayar: dibayarTerverifikasi(t.id, data.pembayaran),
    sisa: sisaTagihan(t, data.pembayaran),
    status: statusTagihan(t, data.pembayaran),
    umur: kelompokUmurPiutang(t),
    kodeAkun: t.kodeAkun,
  }));
  const totalPiutang = barisPiutang.reduce(
    (s, b) => ({
      nilai: s.nilai + b.nilai,
      dibayar: s.dibayar + b.dibayar,
      sisa: s.sisa + b.sisa,
    }),
    { nilai: 0, dibayar: 0, sisa: 0 },
  );
  const piutangCocok = totalPiutang.sisa === kontrol.sisaPiutang;
  const kontrakPiutang = new Map(data.kontrak.map((k) => [k.id, k]));
  const nilaiKontrakPiutang = [...new Set(data.tagihan.map((t) => t.kontrakId))].reduce(
    (s, id) => s + (kontrakPiutang.get(id)?.nilaiKontrak ?? 0),
    0,
  );

  // ---------- Laporan Kantor Pusat (logika TIDAK berubah) ----------
  const satkerList = [...new Map(data.kontrak.map((k) => [k.satker.kode, k.satker])).values()];
  // QTY & Nilai Kontrak HQ memakai basis yang sama dengan Laporan Bulanan:
  // PKS yang tagihannya terbit pada periode ini (bulan PKS diterbitkan),
  // bukan tanggalMulai layanan — keduanya berbeda untuk kontrak sewa dan
  // Samdini (temuan rekonsiliasi impor data nyata 14/11/2026).
  const idKontrakPeriode = new Set(tagihanPeriode.map((t) => t.kontrakId));
  const barisSatker: BarisSatker[] = satkerList.map((satker) => {
    const kontrakSatker = data.kontrak.filter(
      (k) => k.satker.kode === satker.kode,
    );
    const qty = kontrakSatker.filter((k) =>
      idKontrakPeriode.has(k.id),
    ).length;
    const tagihanSatker = tagihanPeriode.filter(
      (t) => t.satker.kode === satker.kode,
    );
    const fungsional = tagihanSatker
      .filter((t) => t.kodeAkun === '425531')
      .reduce((s, t) => s + t.nilai, 0);
    const umum = tagihanSatker
      .filter((t) => t.kodeAkun === '425131')
      .reduce((s, t) => s + t.nilai, 0);
    const sisa = tagihanSatker.reduce(
      (s, t) => s + sisaTagihan(t, data.pembayaran),
      0,
    );
    return {
      satkerKode: satker.kode,
      satkerNama: satker.nama,
      qty,
      fungsional,
      umum,
      sisa,
    };
  });
  const totalSatker = barisSatker.reduce(
    (s, b) => ({
      qty: s.qty + b.qty,
      fungsional: s.fungsional + b.fungsional,
      umum: s.umum + b.umum,
      sisa: s.sisa + b.sisa,
    }),
    { qty: 0, fungsional: 0, umum: 0, sisa: 0 },
  );
  const idTagihanPeriode = new Set(tagihanPeriode.map((t) => t.id));
  const pembayaranPeriodeHq = data.pembayaran
    .filter(
      (p) =>
        p.statusVerifikasi === 'Terverifikasi' &&
        idTagihanPeriode.has(p.tagihanId) &&
        periodeDariTanggal(p.tanggalBayar) === periode,
    )
    .reduce((s, p) => s + p.jumlah, 0);
  const nilaiKontrakHq = data.kontrak
    .filter((k) => idKontrakPeriode.has(k.id))
    .reduce((s, k) => s + k.nilaiKontrak, 0);

  // ---------- Work Unit Performance (satker aktif, periode terpilih) ----------
  // Pembayaran terverifikasi tahun berjalan s.d. periode terpilih (YTD) —
  // pembilang Capaian Target. Dihitung dari tanggal bayar, bukan tanggal
  // terbit tagihan.
  const tahunPeriode = periode.slice(0, 4);
  const pembayaranTerverifikasiYtd = data.pembayaran
    .filter(
      (p) =>
        p.statusVerifikasi === 'Terverifikasi' &&
        p.tanggalBayar.slice(0, 4) === tahunPeriode &&
        periodeDariTanggal(p.tanggalBayar) <= periode,
    )
    .reduce((s, p) => s + p.jumlah, 0);
  // Kontrak satker ini yang ditandatangani pada periode ini — basis yang
  // sama dengan Employee Rank (tanggalTandaTangan, fallback tanggalMulai).
  const kontrakPeriode = data.kontrak.filter(
    (k) => k.satker.kode === satkerAktif.kode && kontrakDalamPeriode(k, 'bulan', periode),
  );
  const nilaiKontrakPeriode = kontrakPeriode.reduce(
    (s, k) => s + k.nilaiKontrak + totalDendaKontrak(k, data.tagihan, data.denda),
    0,
  );
  const mouPeriode: Mou[] = data.mou.filter(
    (m) =>
      m.satker.kode === satkerAktif.kode &&
      periodeDariTanggal(m.tanggalTandaTangan) === periode,
  );
  const commitmentPeriode: Commitment[] = data.commitment.filter(
    (c) =>
      c.satker.kode === satkerAktif.kode &&
      periodeDariTanggal(c.tanggalKegiatan) === periode,
  );
  const nilaiDukunganPeriode = commitmentPeriode.reduce((s, c) => s + c.totalDukungan, 0);
  const nilaiDukunganSemua = data.commitment.reduce((s, c) => s + c.totalDukungan, 0);

  // ---------- Officer Performance (satu baris per operator Palembang) ----------
  const petaRanking = new Map(
    rankingOperator(data, 'bulan', periode).map((r) => [r.label, r]),
  );
  const ringkasanRanking = ringkasanPeriodeRanking(data, 'bulan', periode);
  const jumlahOperator = OPERATOR_PALEMBANG.length;
  const targetPerOperator =
    TARGET_PNBP_TAHUNAN > 0 ? TARGET_PNBP_TAHUNAN / jumlahOperator : 0;
  const barisOfficer: BarisOfficer[] = OPERATOR_PALEMBANG.map((operator) => {
    const r = petaRanking.get(operator);
    const kontrakOperator = kontrakPeriode.filter((k) => k.operatorPenutup === operator);
    const klienOperator = new Set(kontrakOperator.map((k) => k.klienId));
    const mouOperator = mouPeriode.filter((m) => m.pic === operator);
    const meetingOperator = data.meeting.filter(
      (m) =>
        m.satker.kode === satkerAktif.kode &&
        periodeDariTanggal(m.tanggal) === periode &&
        (m.rriRepresentatives ?? []).includes(operator),
    );
    const meetingTerakhir =
      meetingOperator.length > 0
        ? meetingOperator.map((m) => m.tanggal).sort().reverse()[0]
        : null;
    return {
      operator,
      // Nilai Kerja Sama = Σ (nilaiKontrak + denda) kontrak operator ini
      // (Total Revenue). Dihitung lokal dari kontrakOperator — BUKAN dari
      // rankingOperator, karena ranking itu basis Employee Rank (Σ
      // nilaiKontrak saja) dan dipakai di tempat lain; jumlahKontrak tetap
      // dari ranking (hitungan kontraknya sama).
      nilaiKontrak: kontrakOperator.reduce(
        (s, k) => s + k.nilaiKontrak + totalDendaKontrak(k, data.tagihan, data.denda),
        0,
      ),
      jumlahKontrak: r?.jumlahKontrak ?? 0,
      jumlahMou: mouOperator.length,
      jumlahMeeting: meetingOperator.length,
      meetingTerakhir,
      jumlahKlien: klienOperator.size,
    };
  });
  // MoU yang PIC-nya bukan operator (mis. Selvia Lena) — diringkas di
  // catatan, TIDAK dipaksa ke baris officer.
  const hitungPicLain = hitungPerKunci(
    mouPeriode.filter((m) => !OPERATOR_PALEMBANG.includes(m.pic)),
    (m) => m.pic,
  );
  // Meeting periode ini yang tidak mencantumkan satu pun operator
  // Palembang sebagai RRI Representative.
  const meetingPeriode = data.meeting.filter(
    (m) => m.satker.kode === satkerAktif.kode && periodeDariTanggal(m.tanggal) === periode,
  );
  const meetingTanpaOperator = meetingPeriode.filter(
    (m) => !(m.rriRepresentatives ?? []).some((r) => OPERATOR_PALEMBANG.includes(r)),
  ).length;

  // ---------- Laporan MoU (baru) ----------
  const mouPerKategori = hitungPerKunci(mouPeriode, (m) => m.kategori);
  const mouPerJenis = hitungPerKunci(mouPeriode, (m) => m.jenis);
  const mouPerPic = hitungPerKunci(mouPeriode, (m) => m.pic);
  const hariIni = hariIniIso();
  const mouAktif = mouPeriode.filter((m) => m.tanggalSelesai >= hariIni).length;
  const mouBerakhir = mouPeriode.length - mouAktif;
  const mouTerurut = [...mouPeriode].sort((a, b) =>
    b.tanggalTandaTangan.localeCompare(a.tanggalTandaTangan),
  );

  // ---------- Laporan Dukungan Layanan (baru) ----------
  const commitmentTerurut = [...commitmentPeriode].sort((a, b) =>
    a.tanggalKegiatan.localeCompare(b.tanggalKegiatan),
  );
  // Rentang tanggal seluruh data Commitment — untuk catatan jujur bila
  // periode terpilih kosong (data saat ini seluruhnya 13/03/2024).
  const tanggalKegiatanSemua = data.commitment
    .map((c) => c.tanggalKegiatan)
    .sort();
  const rentangCommitment =
    tanggalKegiatanSemua.length > 0
      ? `${formatTanggal(tanggalKegiatanSemua[0])} — ${formatTanggal(
          tanggalKegiatanSemua[tanggalKegiatanSemua.length - 1],
        )}`
      : null;

  const eksporCsv = () => {
    const kunciNama =
      bagian === 'contract'
        ? subKontrak
        : bagian === 'receivables'
          ? 'piutang'
          : bagian;
    const namaFile = `report-${NAMA_FILE[kunciNama] ?? bagian}-${periode}.csv`;
    if (bagian === 'contract' && subKontrak === 'bulanan') {
      const kepala = [
        'Section',
        'PKS Number',
        'Client',
        'PNBP Type',
        'Account Code',
        'Invoice Amount in Period',
        'Payments in Period',
        'Balance',
      ];
      const isi: string[][] = [kepala];
      barisFungsional.forEach((b) =>
        isi.push([
          'Functional',
          b.nomorPks,
          b.klien,
          labelJenisPnBP(b.jenisPnBP),
          b.kodeAkun,
          String(b.nilaiTagihan),
          String(b.pembayaran),
          String(b.sisa),
        ]),
      );
      barisUmum.forEach((b) =>
        isi.push([
          'General',
          b.nomorPks,
          b.klien,
          labelJenisPnBP(b.jenisPnBP),
          b.kodeAkun,
          String(b.nilaiTagihan),
          String(b.pembayaran),
          String(b.sisa),
        ]),
      );
      isi.push([
        'Recapitulation',
        '',
        '',
        '',
        '',
        String(rekapBulanan.nilaiTagihan),
        String(rekapBulanan.pembayaran),
        String(rekapBulanan.sisa),
      ]);
      unduhCsv(namaFile, isi);
    } else if (bagian === 'receivables') {
      const isi: string[][] = [
        [
          'Invoice Number',
          'Contract',
          'Description',
          'Amount',
          'Verified Paid',
          'Balance',
          'Status',
          'Receivables Age',
        ],
      ];
      barisPiutang.forEach((b) =>
        isi.push([
          b.nomor,
          b.kontrak,
          b.uraian,
          String(b.nilai),
          String(b.dibayar),
          String(b.sisa),
          labelStatusTagihan(b.status),
          labelUmurPiutang(b.umur),
        ]),
      );
      isi.push([
        'Total',
        '',
        '',
        String(totalPiutang.nilai),
        String(totalPiutang.dibayar),
        String(totalPiutang.sisa),
        '',
        '',
      ]);
      unduhCsv(namaFile, isi);
    } else if (bagian === 'contract' && subKontrak === 'kantor-pusat') {
      const isi: string[][] = [
        ['Satker', 'QTY', 'Functional PNBP', 'General PNBP', 'Outstanding Receivables'],
      ];
      barisSatker.forEach((b) =>
        isi.push([
          b.satkerNama,
          String(b.qty),
          String(b.fungsional),
          String(b.umum),
          String(b.sisa),
        ]),
      );
      isi.push([
        'TOTAL',
        String(totalSatker.qty),
        String(totalSatker.fungsional),
        String(totalSatker.umum),
        String(totalSatker.sisa),
      ]);
      unduhCsv(namaFile, isi);
    } else if (bagian === 'mou') {
      const isi: string[][] = [
        [
          'No.',
          'Document Number',
          'Type',
          'Institution',
          'Category',
          'Cooperation Title',
          'Signing Date',
          'Period Start',
          'Period End',
          'Remaining Days',
          'Validity',
          'PIC',
          'Document',
        ],
      ];
      mouTerurut.forEach((m, i) =>
        isi.push([
          String(i + 1),
          m.id,
          m.jenis,
          m.instansi,
          m.kategori,
          m.judul,
          m.tanggalTandaTangan,
          m.tanggalMulai,
          m.tanggalSelesai,
          sisaHariMou(m),
          m.masaBerlaku,
          m.pic,
          m.dokumen,
        ]),
      );
      isi.push(['Total', String(mouPeriode.length), '', '', '', '', '', '', '', '', '', '', '']);
      unduhCsv(namaFile, isi);
    } else if (bagian === 'commitment') {
      const isi: string[][] = [
        [
          'No.',
          'Document Number',
          'Partner',
          'Event',
          'Event Date',
          'Signatory',
          'Support Items',
          'Total Support',
          'Document',
        ],
      ];
      commitmentTerurut.forEach((c, i) =>
        isi.push([
          String(i + 1),
          c.id,
          c.mitra,
          c.kegiatan,
          c.tanggalKegiatan,
          c.penandatangan,
          String(c.dukungan.length),
          String(c.totalDukungan),
          c.dokumen,
        ]),
      );
      isi.push([
        'Total',
        String(commitmentPeriode.length),
        '',
        '',
        '',
        '',
        '',
        String(nilaiDukunganPeriode),
        '',
      ]);
      unduhCsv(namaFile, isi);
    }
  };

  // Tandai laporan Diverifikasi (aksi 'sahkanLaporan' — operasional:
  // operator + admin). BUKAN checklist verifikasi (dihapus 20/11/2026).
  const sahkanLaporan = () => {
    setStatus('Diverifikasi');
    setVerifikasiInfo(`${user.nama} — ${waktuSekarang()}`);
  };

  const kunciLaporan = () => {
    setStatus('Terkunci');
    setKunciInfo(`${user.nama} — ${waktuSekarang()}`);
  };

  const judulLaporan =
    bagian === 'contract'
      ? subKontrak === 'bulanan'
        ? 'Laporan PNBP Bulanan'
        : 'Laporan Kantor Pusat'
      : bagian === 'receivables'
        ? 'Laporan Piutang & Penyetoran'
        : bagian === 'mou'
          ? 'MoU Report'
          : bagian === 'commitment'
            ? 'Service Support Report'
            : bagian === 'work-unit'
              ? 'Kinerja Satuan Kerja'
              : bagian === 'officer'
                ? 'Kinerja Operator'
                : 'Dashboard';
  const deskripsiBagian =
    bagian === 'dashboard'
      ? 'Summary of the reports in this panel for the selected period, plus all-time totals.'
      : bagian === 'work-unit'
        ? `Performance of work unit ${satkerAktif.nama} (${satkerAktif.kode}) for the selected period.`
        : bagian === 'officer'
          ? 'One row per officer. Contract value uses the same basis as Employee Rank (signing date; start date when the signing date is empty).'
          : `${judulLaporan} — ${formatPeriode(periode)}. Laporan ini disusun otomatis dari data; tidak ada pengisian manual.`;

  const tombolSub = (id: SubKontrak, teks: string) => (
    <button
      key={id}
      type="button"
      onClick={() => pilihSubKontrak(id)}
      className={
        subKontrak === id
          ? 'rounded-md bg-[#2573e2] px-3 py-1 text-xs font-semibold text-white'
          : 'rounded-md border border-[#2573e2]/30 bg-white px-3 py-1 text-xs font-semibold text-[#0d2569]'
      }
    >
      {teks}
    </button>
  );

  return (
    <div className="space-y-4">
      <Kartu>
        <div className="flex flex-wrap items-end gap-4">
          <div>
            <Label htmlFor="reporting-report-period">Report Period</Label>
            <select id="reporting-report-period"
              value={periode}
              onChange={(e) => pilihPeriode(e.target.value)}
              className={inputClass}
            >
              {PERIODE_2026.map((p) => (
                <option key={p} value={p}>
                  {formatPeriode(p)}
                </option>
              ))}
            </select>
          </div>
          {bagian === 'contract' && (
            <div>
              <Label>Report View</Label>
              <div className="flex flex-wrap items-center gap-2 pb-1">
                {tombolSub('bulanan', 'Bulanan')}
                {tombolSub('kantor-pusat', 'Kantor Pusat')}
              </div>
            </div>
          )}
          {adaVerifikasi && (
            <>
              <div>
                <Label>Report Status</Label>
                <div className="pb-1">
                  <StatusBadge status={labelStatusLaporan(status)} />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {status === 'Draft' && bolehAksi(user.peran, 'sahkanLaporan') && (
                  <TombolUtama onClick={sahkanLaporan}>Verify Report</TombolUtama>
                )}
                {status === 'Diverifikasi' && bolehAksi(user.peran, 'kunciLaporan') && (
                  <TombolUtama onClick={kunciLaporan}>Lock Report</TombolUtama>
                )}
              </div>
            </>
          )}
        </div>
        <p className="mt-3 text-sm text-[#0d2569]">{deskripsiBagian}</p>
        {bagian === 'contract' && subKontrak === 'kantor-pusat' && (
          <p className="mt-1 text-xs text-[#0d2569]/60">
            Head Office format (LAPORAN PNBP 2026, requested by head office) — fill by
            the 10th, file submission by the 11th.
          </p>
        )}
        {verifikasiInfo && (
          <p className="mt-1 text-xs text-[#0d2569]/60">
            Verified by {verifikasiInfo}
          </p>
        )}
        {kunciInfo && (
          <p className="mt-1 text-xs text-[#0d2569]/60">
            Locked by {kunciInfo}
          </p>
        )}
        {adaVerifikasi && status === 'Terkunci' && (
          <div className="mt-3">
            <Peringatan teks="Laporan terkunci (isi paling lambat tanggal 10, serahkan paling lambat tanggal 11). Penguncian hanya berlaku pada sesi ini — tidak ada salinan yang disimpan; setelah muat ulang, laporan kembali ke Draft." />
          </div>
        )}
      </Kartu>

      {bagian === 'dashboard' && (
        <>
          <Kartu>
            <JudulBagian>Overview — {formatPeriode(periode)}</JudulBagian>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <StatCard label="QTY (Number of PKS)" nilai={String(totalBulanan.qty)} />
              <StatCard label="Contract Value" nilai={formatRupiah(totalBulanan.nilaiKontrak)} />
              <StatCard label="Total Invoices" nilai={formatRupiah(totalBulanan.nilaiTagihan)} />
              <StatCard label="Total Payments" nilai={formatRupiah(totalBulanan.pembayaran)} />
              <StatCard label="Outstanding Receivables" nilai={formatRupiah(totalBulanan.sisa)} />
            </div>
            <p className="mt-3 text-xs text-[#0d2569]/60">
              Period figures come from the Contract / PNBP Report for{' '}
              {formatPeriode(periode)} (invoices issued in the period).
            </p>
          </Kartu>
          <Kartu>
            <JudulBagian>All-Time Totals</JudulBagian>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <StatCard label="Total Contract Value" nilai={formatRupiah(kontrol.nilaiKontrak)} />
              <StatCard label="Total Invoices" nilai={formatRupiah(kontrol.totalTagihan)} />
              <StatCard
                label="Verified Payments"
                nilai={formatRupiah(kontrol.totalPembayaranTerverifikasi)}
              />
              <StatCard label="Outstanding Receivables" nilai={formatRupiah(kontrol.sisaPiutang)} />
              <StatCard label="Total Fines" nilai={formatRupiah(kontrol.totalDenda)} />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              <StatCard label="Contracts" nilai={String(data.kontrak.length)} />
              <StatCard label="Memoranda of Understanding" nilai={String(data.mou.length)} />
              <StatCard label="Service Support (Commitment)" nilai={String(data.commitment.length)} />
              <StatCard label="Clients" nilai={String(data.klien.length)} />
              <StatCard label="Active PKS" nilai={String(kontrol.jumlahPks)} />
            </div>
            <p className="mt-3 text-xs text-[#0d2569]/60">
              For cross-filtered analytics (Category / Region / Time Period), open
              Dashboard from the Reports menu.
            </p>
          </Kartu>
        </>
      )}

      {bagian === 'work-unit' && (
        <Kartu>
          <JudulBagian>
            Kinerja Satuan Kerja — {satkerAktif.nama} ({satkerAktif.kode})
          </JudulBagian>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            <StatCard
              label="Target Achievement"
              nilai={capaianTarget(pembayaranTerverifikasiYtd, TARGET_PNBP_TAHUNAN)}
              keterangan={
                TARGET_PNBP_TAHUNAN > 0
                  ? `Year-to-date verified payments ${formatRupiah(pembayaranTerverifikasiYtd)} of ${formatRupiah(TARGET_PNBP_TAHUNAN)} annual target.`
                  : 'Target not set yet — each satker sets its annual target via SIMPONI V2 (Juknis PNBP Perdirut 13/2025).'
              }
            />
            <StatCard
              label="Contract Cooperation Value"
              nilai={formatRupiah(nilaiKontrakPeriode)}
              keterangan={`${kontrakPeriode.length} contract(s) signed in ${formatPeriode(periode)} (signing date; start date when the signing date is empty). Includes fines.`}
            />
            <StatCard
              label="Service Support Value"
              nilai={formatRupiah(nilaiDukunganPeriode)}
              keterangan={`${commitmentPeriode.length} Commitment record(s) in ${formatPeriode(periode)} · All-time total ${formatRupiah(nilaiDukunganSemua)}.`}
            />
            <StatCard
              label="MoU Count"
              nilai={String(mouPeriode.length)}
              keterangan={`${data.mou.length} MoU all-time.`}
            />
            <StatCard
              label="Outstanding Receivables"
              nilai={formatRupiah(kontrol.sisaPiutang)}
              keterangan="Operational total (all invoices), not period-bound — the same figure as in Laporan Piutang & Penyetoran."
            />
          </div>
          <p className="mt-3 text-xs text-[#0d2569]/60">
            Contract value counts contracts by signing date, the same basis as
            Employee Rank, and includes fines (Total Revenue = contract value
            + fines). Outstanding receivables are the operational total
            (all unpaid invoices), so they do not change with the period.
          </p>
        </Kartu>
      )}

      {bagian === 'officer' && (
        <Kartu>
          <JudulBagian>Kinerja Operator — {formatPeriode(periode)}</JudulBagian>
          <p className="mt-1 text-xs text-[#0d2569]/60">
            Per-officer target = annual target ÷ {jumlahOperator} officers (equal
            split)
            {TARGET_PNBP_TAHUNAN > 0
              ? ` — ${formatRupiah(targetPerOperator)} per officer.`
              : ' — target not set yet, so achievement shows “—”.'}
          </p>
          <div className="mt-3">
            <Tabel>
              <thead>
                <tr>
                  <Th>Officer</Th>
                  <Th kanan>Target Achievement</Th>
                  <Th kanan>Contract Cooperation Value</Th>
                  <Th kanan>Contracts</Th>
                  <Th kanan>Service Support Value</Th>
                  <Th kanan>MoU</Th>
                  <Th kanan>Meetings</Th>
                  <Th kanan>Clients Owned</Th>
                </tr>
              </thead>
              <tbody>
                {barisOfficer.map((b) => (
                  <Baris key={b.operator}>
                    <Td tebal>{b.operator}</Td>
                    <Td kanan tebal>{capaianTarget(b.nilaiKontrak, targetPerOperator)}</Td>
                    <Td kanan>{formatRupiah(b.nilaiKontrak)}</Td>
                    <Td kanan>{formatAngka(b.jumlahKontrak)}</Td>
                    <Td kanan>—</Td>
                    <Td kanan>{formatAngka(b.jumlahMou)}</Td>
                    <Td kanan>
                      {b.jumlahMeeting === 0
                        ? '—'
                        : `${b.jumlahMeeting} meeting${b.jumlahMeeting > 1 ? 's' : ''}${
                            b.meetingTerakhir
                              ? ` · latest ${formatTanggal(b.meetingTerakhir)}`
                              : ''
                          }`}
                    </Td>
                    <Td kanan>{formatAngka(b.jumlahKlien)}</Td>
                  </Baris>
                ))}
              </tbody>
            </Tabel>
          </div>
          <p className="mt-3 text-xs text-[#0d2569]/60">
            Service Support Value cannot be split per officer: Commitment records
            carry no operator field (only the partner&apos;s signatory). The
            work-unit total is shown in Kinerja Satuan Kerja.
          </p>
          {hitungPicLain.length > 0 && (
            <p className="mt-1 text-xs text-[#0d2569]/60">
              MoU signed by other PICs in {formatPeriode(periode)} (not counted in
              any officer row):{' '}
              {hitungPicLain.map(([pic, n]) => `${pic} (${n})`).join(', ')}.
            </p>
          )}
          {ringkasanRanking.jumlahTanpaOperator > 0 && (
            <p className="mt-1 text-xs text-[#0d2569]/60">
              {formatAngka(ringkasanRanking.jumlahTanpaOperator)} of{' '}
              {formatAngka(ringkasanRanking.jumlahKontrak)} contract(s) in{' '}
              {formatPeriode(periode)} have no closing operator yet — not counted
              in any officer row. Assign one in the contract details.
            </p>
          )}
          {meetingTanpaOperator > 0 && (
            <p className="mt-1 text-xs text-[#0d2569]/60">
              {formatAngka(meetingTanpaOperator)} meeting(s) in{' '}
              {formatPeriode(periode)} list no Palembang operator as RRI
              Representative — meeting history per officer stays empty until RRI
              Representatives are recorded on meetings.
            </p>
          )}
        </Kartu>
      )}

      {(bagian === 'contract' || bagian === 'receivables') && (
        <>
          {/* TOTAL KONTROL — dihitung dari baris-baris laporan yang sama */}
          <Kartu>
            <JudulBagian>Total Kontrol — {judulLaporan}</JudulBagian>
            {jenis === 'bulanan' && (
              <>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  <StatCard label="QTY (Number of PKS)" nilai={String(totalBulanan.qty)} />
                  <StatCard label="Contract Value" nilai={formatRupiah(totalBulanan.nilaiKontrak)} />
                  <StatCard label="Total Invoices" nilai={formatRupiah(totalBulanan.nilaiTagihan)} />
                  <StatCard label="Total Payments" nilai={formatRupiah(totalBulanan.pembayaran)} />
                  <StatCard label="Outstanding Receivables" nilai={formatRupiah(totalBulanan.sisa)} />
                </div>
                <Tabel>
                  <thead>
                    <tr>
                      <Th>Account Code</Th>
                      <Th>Description</Th>
                      <Th kanan>Invoices</Th>
                      <Th kanan>Payments</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {perKodeAkunDariBaris(barisBulanan).map((r) => (
                      <Baris key={r.kodeAkun}>
                        <Td>{r.kodeAkun}</Td>
                        <Td>{labelUraianKodeAkun(uraianKodeAkun(r.kodeAkun))}</Td>
                        <Td kanan>{formatRupiah(r.tagihan)}</Td>
                        <Td kanan>{formatRupiah(r.pembayaran)}</Td>
                      </Baris>
                    ))}
                    {barisBulanan.length === 0 && (
                      <Baris>
                        <Td colSpan={4}>
                          No invoices were issued in this period — all values are 0.
                        </Td>
                      </Baris>
                    )}
                  </tbody>
                </Tabel>
                {!rekapCocok && (
                  <div className="mt-3">
                    <Peringatan teks="Difference detected: the Recapitulation total does not equal Functional + General. Check the report rows below." />
                  </div>
                )}
              </>
            )}
            {jenis === 'piutang' && (
              <>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  <StatCard
                    label="QTY (Number of PKS)"
                    nilai={String(new Set(data.tagihan.map((t) => t.kontrakId)).size)}
                  />
                  <StatCard label="Contract Value" nilai={formatRupiah(nilaiKontrakPiutang)} />
                  <StatCard label="Total Invoices" nilai={formatRupiah(totalPiutang.nilai)} />
                  <StatCard label="Total Payments" nilai={formatRupiah(totalPiutang.dibayar)} />
                  <StatCard label="Outstanding Receivables" nilai={formatRupiah(totalPiutang.sisa)} />
                </div>
                <Tabel>
                  <thead>
                    <tr>
                      <Th>Account Code</Th>
                      <Th>Description</Th>
                      <Th kanan>Invoices</Th>
                      <Th kanan>Payments</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {perKodeAkunDariBaris(
                      barisPiutang.map((b) => ({
                        kodeAkun: b.kodeAkun,
                        nilaiTagihan: b.nilai,
                        pembayaran: b.dibayar,
                      })),
                    ).map((r) => (
                      <Baris key={r.kodeAkun}>
                        <Td>{r.kodeAkun}</Td>
                        <Td>{labelUraianKodeAkun(uraianKodeAkun(r.kodeAkun))}</Td>
                        <Td kanan>{formatRupiah(r.tagihan)}</Td>
                        <Td kanan>{formatRupiah(r.pembayaran)}</Td>
                      </Baris>
                    ))}
                  </tbody>
                </Tabel>
                <p className="mt-3 text-sm text-[#0d2569]">
                  Report outstanding receivables: {formatRupiah(totalPiutang.sisa)} — operational
                  outstanding receivables: {formatRupiah(kontrol.sisaPiutang)} —{' '}
                  {piutangCocok ? (
                    <span className="font-semibold">Match</span>
                  ) : (
                    <span className="font-semibold">Do not match — check the report rows.</span>
                  )}
                </p>
                {!piutangCocok && (
                  <div className="mt-3">
                    <Peringatan teks="Difference detected: the report total outstanding receivables do not equal the operational outstanding receivables." />
                  </div>
                )}
              </>
            )}
            {jenis === 'kantor-pusat' && (
              <>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  <StatCard label="QTY (Number of PKS)" nilai={String(totalSatker.qty)} />
                  <StatCard label="Contract Value" nilai={formatRupiah(nilaiKontrakHq)} />
                  <StatCard
                    label="Total Invoices"
                    nilai={formatRupiah(totalSatker.fungsional + totalSatker.umum)}
                  />
                  <StatCard label="Total Payments" nilai={formatRupiah(pembayaranPeriodeHq)} />
                  <StatCard label="Outstanding Receivables" nilai={formatRupiah(totalSatker.sisa)} />
                </div>
                <Tabel>
                  <thead>
                    <tr>
                      <Th>Account Code</Th>
                      <Th>Description</Th>
                      <Th kanan>Invoices</Th>
                      <Th kanan>Payments</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {perKodeAkunDariBaris(
                      tagihanPeriode.map((t) => ({
                        kodeAkun: t.kodeAkun,
                        nilaiTagihan: t.nilai,
                        pembayaran: data.pembayaran
                          .filter(
                            (p) =>
                              p.statusVerifikasi === 'Terverifikasi' &&
                              p.tagihanId === t.id &&
                              periodeDariTanggal(p.tanggalBayar) === periode,
                          )
                          .reduce((s, p) => s + p.jumlah, 0),
                      })),
                    ).map((r) => (
                      <Baris key={r.kodeAkun}>
                        <Td>{r.kodeAkun}</Td>
                        <Td>{labelUraianKodeAkun(uraianKodeAkun(r.kodeAkun))}</Td>
                        <Td kanan>{formatRupiah(r.tagihan)}</Td>
                        <Td kanan>{formatRupiah(r.pembayaran)}</Td>
                      </Baris>
                    ))}
                    {tagihanPeriode.length === 0 && (
                      <Baris>
                        <Td colSpan={4}>
                          No invoices were issued in this period — all values are 0.
                        </Td>
                      </Baris>
                    )}
                  </tbody>
                </Tabel>
              </>
            )}
          </Kartu>

          <div className="flex flex-wrap items-center gap-3">
            <TombolUtama onClick={eksporCsv}>Export CSV</TombolUtama>
            <p className="text-xs text-[#0d2569]/60">
              File: report-
              {bagian === 'contract'
                ? NAMA_FILE[subKontrak]
                : NAMA_FILE[bagian] ?? bagian}
              -{periode}.csv — raw numbers without Rp and without thousand separators.
            </p>
          </div>

          {jenis === 'bulanan' && (
            <Kartu>
              <JudulBagian>{judulLaporan} — {formatPeriode(periode)}</JudulBagian>
              <Tabel>
                <thead>
                  <tr>
                    <Th>PKS Number</Th>
                    <Th>Client</Th>
                    <Th>PNBP Type</Th>
                    <Th>Account Code</Th>
                    <Th kanan>Invoice Amount in Period</Th>
                    <Th kanan>Payments in Period</Th>
                    <Th kanan>Balance</Th>
                  </tr>
                </thead>
                <tbody>
                  <Baris className="bg-[#2573e2]/5">
                    <Td colSpan={7} tebal>
                      Functional
                    </Td>
                  </Baris>
                  {barisFungsional.map((b) => (
                    <Baris key={b.kontrakId}>
                      <Td>{b.nomorPks}</Td>
                      <Td>{b.klien}</Td>
                      <Td>{labelJenisPnBP(b.jenisPnBP)}</Td>
                      <Td>{b.kodeAkun}</Td>
                      <Td kanan>{formatRupiah(b.nilaiTagihan)}</Td>
                      <Td kanan>{formatRupiah(b.pembayaran)}</Td>
                      <Td kanan>{formatRupiah(b.sisa)}</Td>
                    </Baris>
                  ))}
                  {barisFungsional.length === 0 && (
                    <Baris>
                      <Td colSpan={7}>
                        No Functional invoices in this period — 0.
                      </Td>
                    </Baris>
                  )}
                  <Baris className="bg-[#2573e2]/5">
                    <Td colSpan={7} tebal>
                      General
                    </Td>
                  </Baris>
                  {barisUmum.map((b) => (
                    <Baris key={b.kontrakId}>
                      <Td>{b.nomorPks}</Td>
                      <Td>{b.klien}</Td>
                      <Td>{labelJenisPnBP(b.jenisPnBP)}</Td>
                      <Td>{b.kodeAkun}</Td>
                      <Td kanan>{formatRupiah(b.nilaiTagihan)}</Td>
                      <Td kanan>{formatRupiah(b.pembayaran)}</Td>
                      <Td kanan>{formatRupiah(b.sisa)}</Td>
                    </Baris>
                  ))}
                  {barisUmum.length === 0 && (
                    <Baris>
                      <Td colSpan={7}>
                        No General invoices in this period — 0.
                      </Td>
                    </Baris>
                  )}
                </tbody>
                <tfoot>
                  <Baris className="bg-[#2573e2]/5 font-semibold">
                    <Td colSpan={4}>
                      Recapitulation
                    </Td>
                    <Td kanan tebal>{formatRupiah(rekapBulanan.nilaiTagihan)}</Td>
                    <Td kanan tebal>{formatRupiah(rekapBulanan.pembayaran)}</Td>
                    <Td kanan tebal>{formatRupiah(rekapBulanan.sisa)}</Td>
                  </Baris>
                </tfoot>
              </Tabel>
              <p className="mt-3 text-xs text-[#0d2569]/60">
                Recapitulation = Functional + General, calculated from the rows above.
                Period payments count only verified payments whose payment date falls in
                this period.
              </p>
            </Kartu>
          )}

          {jenis === 'piutang' && (
            <Kartu>
              <JudulBagian>{judulLaporan} — {formatPeriode(periode)}</JudulBagian>
              <Tabel>
                <thead>
                  <tr>
                    <Th>Invoice Number</Th>
                    <Th>Contract</Th>
                    <Th>Description</Th>
                    <Th kanan>Amount</Th>
                    <Th kanan>Paid (Verified)</Th>
                    <Th kanan>Balance</Th>
                    <Th>Status</Th>
                    <Th>Receivables Age</Th>
                  </tr>
                </thead>
                <tbody>
                  {barisPiutang.map((b) => (
                    <Baris key={b.nomor}>
                      <Td>{b.nomor}</Td>
                      <Td>{b.kontrak}</Td>
                      <Td>{b.uraian}</Td>
                      <Td kanan>{formatRupiah(b.nilai)}</Td>
                      <Td kanan>{formatRupiah(b.dibayar)}</Td>
                      <Td kanan>{formatRupiah(b.sisa)}</Td>
                      <Td>
                        <StatusBadge status={labelStatusTagihan(b.status)} />
                      </Td>
                      <Td>{labelUmurPiutang(b.umur)}</Td>
                    </Baris>
                  ))}
                </tbody>
                <tfoot>
                  <Baris className="bg-[#2573e2]/5 font-semibold">
                    <Td colSpan={3}>
                      Total
                    </Td>
                    <Td kanan tebal>{formatRupiah(totalPiutang.nilai)}</Td>
                    <Td kanan tebal>{formatRupiah(totalPiutang.dibayar)}</Td>
                    <Td kanan tebal>{formatRupiah(totalPiutang.sisa)}</Td>
                    <Td colSpan={2} />
                  </Baris>
                </tfoot>
              </Tabel>
              <p className="mt-3 text-xs text-[#0d2569]/60">
                This report shows all invoices; total outstanding receivables are
                calculated with the same derive function as the operational total, so
                the two match.
              </p>
            </Kartu>
          )}

          {jenis === 'kantor-pusat' && (
            <Kartu>
              <JudulBagian>{judulLaporan} — {formatPeriode(periode)}</JudulBagian>
              <p className="mt-1 text-xs text-[#0d2569]/60">
                Head office format: one row per satker. Cells without a value are filled with 0.
              </p>
              <Tabel>
                <thead>
                  <tr>
                    <Th>Satker</Th>
                    <Th kanan>QTY</Th>
                    <Th kanan>Functional PNBP</Th>
                    <Th kanan>General PNBP</Th>
                    <Th kanan>Outstanding Receivables</Th>
                  </tr>
                </thead>
                <tbody>
                  {barisSatker.map((b) => (
                    <Baris key={b.satkerKode}>
                      <Td>{b.satkerNama}</Td>
                      <Td kanan>{formatAngka(b.qty)}</Td>
                      <Td kanan>{formatAngka(b.fungsional)}</Td>
                      <Td kanan>{formatAngka(b.umum)}</Td>
                      <Td kanan>{formatAngka(b.sisa)}</Td>
                    </Baris>
                  ))}
                  {barisSatker.length === 0 && (
                    <Baris>
                      <Td>—</Td>
                      <Td kanan>0</Td>
                      <Td kanan>0</Td>
                      <Td kanan>0</Td>
                      <Td kanan>0</Td>
                    </Baris>
                  )}
                </tbody>
                <tfoot>
                  <Baris className="bg-[#2573e2]/5 font-semibold">
                    <Td tebal>TOTAL</Td>
                    <Td kanan tebal>{formatAngka(totalSatker.qty)}</Td>
                    <Td kanan tebal>{formatAngka(totalSatker.fungsional)}</Td>
                    <Td kanan tebal>{formatAngka(totalSatker.umum)}</Td>
                    <Td kanan tebal>{formatAngka(totalSatker.sisa)}</Td>
                  </Baris>
                </tfoot>
              </Tabel>
              <p className="mt-3 text-xs text-[#0d2569]/60">
                QTY = number of PKS issued this month (invoice issue date; not the
                number of broadcasts). Functional/General PNBP = invoice amounts for
                codes 425531/425131 issued in this period. Outstanding Receivables =
                balance of invoices issued in this period.
              </p>
            </Kartu>
          )}
        </>
      )}

      {bagian === 'mou' && (
        <>
          <Kartu>
            <JudulBagian>Total Kontrol — MoU Report</JudulBagian>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              <StatCard
                label="MoU Signed in Period"
                nilai={String(mouPeriode.length)}
                keterangan={`${formatPeriode(periode)} (signing date).`}
              />
              <StatCard label="Still Active" nilai={String(mouAktif)} />
              <StatCard label="Expired" nilai={String(mouBerakhir)} />
              <StatCard
                label="MoU All-Time"
                nilai={String(data.mou.length)}
                keterangan="All Memorandum of Understanding records."
              />
            </div>
            <div className="mt-4 grid gap-6 md:grid-cols-3">
              <div>
                <JudulBagian>By Category</JudulBagian>
                <div className="mt-2">
                  <Tabel>
                    <thead>
                      <tr>
                        <Th>Category</Th>
                        <Th kanan>Count</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {mouPerKategori.map(([k, n]) => (
                        <Baris key={k}>
                          <Td>{k}</Td>
                          <Td kanan>{formatAngka(n)}</Td>
                        </Baris>
                      ))}
                      {mouPerKategori.length === 0 && (
                        <Baris>
                          <Td colSpan={2}>No MoU in this period.</Td>
                        </Baris>
                      )}
                    </tbody>
                    <tfoot>
                      <Baris className="bg-[#2573e2]/5 font-semibold">
                        <Td tebal>Total</Td>
                        <Td kanan tebal>{formatAngka(mouPeriode.length)}</Td>
                      </Baris>
                    </tfoot>
                  </Tabel>
                </div>
              </div>
              <div>
                <JudulBagian>By Type</JudulBagian>
                <div className="mt-2">
                  <Tabel>
                    <thead>
                      <tr>
                        <Th>Type</Th>
                        <Th kanan>Count</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {mouPerJenis.map(([k, n]) => (
                        <Baris key={k}>
                          <Td>{k}</Td>
                          <Td kanan>{formatAngka(n)}</Td>
                        </Baris>
                      ))}
                      {mouPerJenis.length === 0 && (
                        <Baris>
                          <Td colSpan={2}>No MoU in this period.</Td>
                        </Baris>
                      )}
                    </tbody>
                    <tfoot>
                      <Baris className="bg-[#2573e2]/5 font-semibold">
                        <Td tebal>Total</Td>
                        <Td kanan tebal>{formatAngka(mouPeriode.length)}</Td>
                      </Baris>
                    </tfoot>
                  </Tabel>
                </div>
              </div>
              <div>
                <JudulBagian>By PIC</JudulBagian>
                <div className="mt-2">
                  <Tabel>
                    <thead>
                      <tr>
                        <Th>PIC</Th>
                        <Th kanan>Count</Th>
                      </tr>
                    </thead>
                    <tbody>
                      {mouPerPic.map(([k, n]) => (
                        <Baris key={k}>
                          <Td>{k}</Td>
                          <Td kanan>{formatAngka(n)}</Td>
                        </Baris>
                      ))}
                      {mouPerPic.length === 0 && (
                        <Baris>
                          <Td colSpan={2}>No MoU in this period.</Td>
                        </Baris>
                      )}
                    </tbody>
                    <tfoot>
                      <Baris className="bg-[#2573e2]/5 font-semibold">
                        <Td tebal>Total</Td>
                        <Td kanan tebal>{formatAngka(mouPeriode.length)}</Td>
                      </Baris>
                    </tfoot>
                  </Tabel>
                </div>
              </div>
            </div>
          </Kartu>

          <div className="flex flex-wrap items-center gap-3">
            <TombolUtama onClick={eksporCsv}>Export CSV</TombolUtama>
            <p className="text-xs text-[#0d2569]/60">
              File: report-{NAMA_FILE.mou}-{periode}.csv — raw numbers without Rp and
              without thousand separators.
            </p>
          </div>

          <Kartu>
            <JudulBagian>MoU Report — {formatPeriode(periode)}</JudulBagian>
            {mouTerurut.length === 0 ? (
              <p className="mt-3 text-sm text-[#0d2569]/70">
                No MoU were signed in {formatPeriode(periode)} — all values are 0.
              </p>
            ) : (
              <div className="mt-3">
                <Tabel>
                  <thead>
                    <tr>
                      <Th>No.</Th>
                      <Th>Document Number</Th>
                      <Th>Type</Th>
                      <Th>Institution</Th>
                      <Th>Category</Th>
                      <Th>Cooperation Title</Th>
                      <Th>Signing Date</Th>
                      <Th>Period</Th>
                      <Th>Remaining Days</Th>
                      <Th>Validity</Th>
                      <Th>PIC</Th>
                      <Th>Document</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {mouTerurut.map((m, i) => (
                      <Baris key={m.id}>
                        <Td>{i + 1}</Td>
                        <Td tebal>{m.id}</Td>
                        <Td>{m.jenis}</Td>
                        <Td>{m.instansi}</Td>
                        <Td>{m.kategori}</Td>
                        <Td>{m.judul}</Td>
                        <Td>{formatTanggal(m.tanggalTandaTangan)}</Td>
                        <Td>
                          {formatTanggal(m.tanggalMulai)} — {formatTanggal(m.tanggalSelesai)}
                        </Td>
                        <Td>{sisaHariMou(m)}</Td>
                        <Td>{m.masaBerlaku}</Td>
                        <Td>{m.pic}</Td>
                        <Td>{m.dokumen}</Td>
                      </Baris>
                    ))}
                  </tbody>
                </Tabel>
              </div>
            )}
            <p className="mt-3 text-xs text-[#0d2569]/60">
              Rows are MoU signed in {formatPeriode(periode)} (signing date), newest
              first. Breakdowns above add up to the period total.
            </p>
          </Kartu>
        </>
      )}

      {bagian === 'commitment' && (
        <>
          <Kartu>
            <JudulBagian>Total Kontrol — Service Support Report</JudulBagian>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              <StatCard
                label="Records in Period"
                nilai={String(commitmentPeriode.length)}
                keterangan={`${formatPeriode(periode)} (event date).`}
              />
              <StatCard
                label="Total Support in Period"
                nilai={formatRupiah(nilaiDukunganPeriode)}
              />
              <StatCard
                label="Records All-Time"
                nilai={String(data.commitment.length)}
              />
              <StatCard
                label="Total Support All-Time"
                nilai={formatRupiah(nilaiDukunganSemua)}
              />
            </div>
            {commitmentPeriode.length === 0 && rentangCommitment !== null && (
              <p className="mt-3 text-sm text-[#0d2569]/70">
                No support was recorded in {formatPeriode(periode)}. All Commitment
                records are dated {rentangCommitment}.
              </p>
            )}
          </Kartu>

          <div className="flex flex-wrap items-center gap-3">
            <TombolUtama onClick={eksporCsv}>Export CSV</TombolUtama>
            <p className="text-xs text-[#0d2569]/60">
              File: report-{NAMA_FILE.commitment}-{periode}.csv — raw numbers without
              Rp and without thousand separators.
            </p>
          </div>

          <Kartu>
            <JudulBagian>Service Support Report — {formatPeriode(periode)}</JudulBagian>
            {commitmentTerurut.length === 0 ? (
              <p className="mt-3 text-sm text-[#0d2569]/70">
                No service support was recorded in {formatPeriode(periode)} — all
                values are 0.
              </p>
            ) : (
              <div className="mt-3">
                <Tabel>
                  <thead>
                    <tr>
                      <Th>No.</Th>
                      <Th>Document Number</Th>
                      <Th>Partner</Th>
                      <Th>Event</Th>
                      <Th>Event Date</Th>
                      <Th>Signatory</Th>
                      <Th>Support Items</Th>
                      <Th kanan>Total Support</Th>
                      <Th>Document</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {commitmentTerurut.map((c, i) => (
                      <Baris key={c.id}>
                        <Td>{i + 1}</Td>
                        <Td tebal>{c.id}</Td>
                        <Td>{c.mitra}</Td>
                        <Td>{c.kegiatan}</Td>
                        <Td>{formatTanggal(c.tanggalKegiatan)}</Td>
                        <Td>{c.penandatangan}</Td>
                        <Td>
                          {c.dukungan.length} item{c.dukungan.length > 1 ? 's' : ''}
                        </Td>
                        <Td kanan>{formatRupiah(c.totalDukungan)}</Td>
                        <Td>{c.dokumen}</Td>
                      </Baris>
                    ))}
                  </tbody>
                  <tfoot>
                    <Baris className="bg-[#2573e2]/5 font-semibold">
                      <Td colSpan={7}>Total</Td>
                      <Td kanan tebal>{formatRupiah(nilaiDukunganPeriode)}</Td>
                      <Td />
                    </Baris>
                  </tfoot>
                </Tabel>
              </div>
            )}
            <p className="mt-3 text-xs text-[#0d2569]/60">
              Commitment is separate data from PNBP contracts — it does not affect
              contract or PNBP totals.
            </p>
          </Kartu>
        </>
      )}
    </div>
  );
}
