// Daftar dokumen per kontrak untuk cluster "Document" di DetailKontrak
// (permintaan pengguna 17/11/2026) — ini CHECKLIST dokumen. Aplikasi
// tidak menyimpan berkas dokumen dan tidak ada unggah di cluster ini,
// TETAPI baris yang berkasnya sudah ditautkan dari Drive menampilkan
// tautan "Lihat" di kolom Berkas (permintaan pengguna 02/12/2026).
//
// Persentase keterpenuhan dokumen (permintaan pengguna 17/11/2026
// 09:26 WIB; DIUBAH pengguna 02/12/2026 15:06 WIB) dihitung HANYA dari
// baris yang punya berkas yang bisa diklik (tautan) — BUKAN dari status
// "Ada". Tampil di cluster Document sebagai "Documentation" (keputusan
// pengguna 17/11/2026 11:22 WIB, dulu "Document Completeness") dan
// sebagai kolom "Availability Rate" di tabel Contract (keputusan
// pengguna 17/11/2026 11:41 WIB).
//
// Label Bahasa Indonesia Proper Case persis permintaan pengguna —
// pengecualian dari keputusan UI full-English (seperti kolom Status
// Pembayaran, PR #64).
//
// Pemetaan ke data (diverifikasi dari seed, 102 dokumen):
// - Perjanjian Kerjasama <- DokumenItem 'PKS (asli)' (42; Ada 36 —
//   36 di antaranya punya tautan Drive, 02/12/2026; 11290 dikoreksi
//   Ada dari Drive, Komdigi 018 dikoreksi Belum Ada karena tidak ada
//   berkasnya di Drive). Nomor = nomor PKS, tanggal = tanggal tanda
//   tangan, tautan = DokumenItem.tautan.
// - Invoice Penagihan <- Tagihan, 1 per kontrak (42; semua Ada).
// - Billing Pembayaran <- DokumenItem 'Billing Pembayaran' (22; Ada 16).
//   Catatan: ini catatan DOKUMEN billing, bukan nilai kode billing itu
//   sendiri — kode billing 15 digit (dari NTB pembayaran) sudah tampil
//   di bagian Revenue (PR #63). Menampilkan "Belum Ada" untuk semua
//   kontrak di sini akan bertentangan dengan 16 catatan "Ada" tersebut.
// - Kwitansi Pembayaran <- DokumenItem 'Kwitansi Pembayaran' (12; Ada 4).
// - Surat Penagihan <- DokumenItem 'Surat Penagihan' (12; Ada 1),
//   HANYA tampil bila status pembayaran kontrak = Overdue (definisi
//   PR #60). Saat ini tidak ada kontrak Overdue.
// - Nota Penyiaran, Jadwal Siar / Nota Produksi: tidak ada di data
//   manapun (kolom sumber kosong untuk semua 42 kontrak) — selalu
//   "Belum Ada".
// - Bukti Siar <- DokumenItem 'Bukti Siaran' (nama jenis di master/seed;
//   label tampil memakai "Bukti Siar" persis permintaan pengguna).
//   Tidak ada catatannya di seed — selalu "Belum Ada" sejauh ini.
// - Permohonan Sewa <- DokumenItem 'Permohonan Sewa' (14; semua Ada).
// - Pemberitahuan Persetujuan Sewa: tidak ada di data manapun — selalu
//   "Belum Ada".
// - Persetujuan Sewa KPKNL: tidak ada catatan DokumenItem-nya; nomor
//   suratnya tercatat di kontrak.dasarNilai (17/17 kontrak Umum) dan
//   tampil sebagai referensi — file suratnya sendiri tidak disimpan di
//   aplikasi, jadi status tetap "Belum Ada".
import { statusPembayaranKontrak } from './kontrakTampilan';
import { hariIniIso } from './format';
import type {
  Denda,
  DokumenItem,
  Kontrak,
  Pembayaran,
  Tagihan,
} from './types';

export interface ItemDokumenKontrak {
  /** Label tampil — Proper Case Indonesia, persis permintaan pengguna. */
  label: string;
  /** Referensi: id catatan dokumen / nomor tagihan / nomor surat KPKNL. */
  detail: string | null;
  /** true = "Ada", false = "Belum Ada". */
  ada: boolean;
  /** Nomor dokumen: nomor PKS / nomor tagihan / nomor surat KPKNL; null bila tidak ada di data. */
  nomor: string | null;
  /** Tanggal dokumen (ISO yyyy-mm-dd): tanggal tanda tangan / tanggal terbit tagihan; null bila tidak ada di data. */
  tanggal: string | null;
  /** Tautan Drive ke berkas (klik "Lihat" di kolom Berkas); null bila berkas belum ditautkan. */
  tautan: string | null;
}

function dariDokumen(
  dokumen: DokumenItem[],
  kontrakId: string,
  jenis: string,
  label: string,
): ItemDokumenKontrak {
  const d = dokumen.find(
    (x) => x.kontrakId === kontrakId && x.jenisDokumen === jenis,
  );
  return {
    label,
    detail: d ? d.id : null,
    ada: d?.status === 'Ada',
    nomor: null,
    tanggal: null,
    tautan: d?.tautan ?? null,
  };
}

export function daftarDokumenKontrak(
  kontrak: Kontrak,
  dokumen: DokumenItem[],
  tagihan: Tagihan[],
  pembayaran: Pembayaran[],
  denda: Denda[],
  hariIni: string = hariIniIso(),
): ItemDokumenKontrak[] {
  const items: ItemDokumenKontrak[] = [];

  // ---- Umum: semua kontrak ----
  items.push({
    ...dariDokumen(dokumen, kontrak.id, 'PKS (asli)', 'Perjanjian Kerjasama'),
    nomor: kontrak.nomorPks,
    tanggal: kontrak.tanggalTandaTangan ?? null,
  });
  const tagihanKontrak = tagihan.find((t) => t.kontrakId === kontrak.id);
  items.push({
    label: 'Invoice Penagihan',
    detail: tagihanKontrak ? tagihanKontrak.nomor : null,
    ada: tagihanKontrak !== undefined,
    nomor: tagihanKontrak ? tagihanKontrak.nomor : null,
    tanggal: tagihanKontrak ? tagihanKontrak.tanggalTerbit : null,
    tautan: null,
  });
  items.push(
    dariDokumen(
      dokumen,
      kontrak.id,
      'Billing Pembayaran',
      'Billing Pembayaran',
    ),
  );
  items.push(
    dariDokumen(
      dokumen,
      kontrak.id,
      'Kwitansi Pembayaran',
      'Kwitansi Pembayaran',
    ),
  );
  // Surat Penagihan hanya bila pembayaran Overdue (definisi PR #60).
  if (
    statusPembayaranKontrak(kontrak, tagihan, pembayaran, denda, hariIni) ===
    'Overdue'
  ) {
    items.push(
      dariDokumen(dokumen, kontrak.id, 'Surat Penagihan', 'Surat Penagihan'),
    );
  }

  // ---- Khusus per jenis PNBP (seperti Special Details) ----
  if (kontrak.jenisPnBP === 'Fungsional') {
    items.push({ label: 'Nota Penyiaran', detail: null, ada: false, nomor: null, tanggal: null, tautan: null });
    items.push({ label: 'Jadwal Siar / Nota Produksi', detail: null, ada: false, nomor: null, tanggal: null, tautan: null });
    items.push(dariDokumen(dokumen, kontrak.id, 'Bukti Siaran', 'Bukti Siar'));
  } else {
    items.push(
      dariDokumen(dokumen, kontrak.id, 'Permohonan Sewa', 'Permohonan Sewa'),
    );
    items.push({
      label: 'Pemberitahuan Persetujuan Sewa',
      detail: null,
      ada: false,
      nomor: null,
      tanggal: null,
      tautan: null,
    });
    items.push({
      label: 'Persetujuan Sewa KPKNL',
      detail: kontrak.dasarNilai ?? null,
      ada: false,
      nomor: kontrak.dasarNilai ?? null,
      tanggal: null,
      tautan: null,
    });
  }
  return items;
}

export interface KelengkapanDokumen {
  /** Jumlah item checklist yang punya berkas yang bisa diklik (tautan). */
  ada: number;
  /** Total item checklist kontrak itu (7 normal, 8 bila Overdue). */
  total: number;
  /** Fraksi 0–1 (ada / total); tampil dengan formatPersenRealisasi. */
  fraksi: number;
}

/**
 * Keterpenuhan dokumen (permintaan pengguna 17/11/2026 09:26 WIB;
 * DIUBAH pengguna 02/12/2026 15:06 WIB): item yang punya berkas yang
 * bisa diklik (tautan) / total item checklist kontrak itu. Status
 * "Ada" saja TIDAK cukup — baris tanpa tautan (mis. Invoice Penagihan
 * yang berkasnya belum ditautkan dari Drive) tidak dihitung.
 *
 * Dihitung dari daftar yang SAMA dengan yang dirender tabel Document
 * (daftarDokumenKontrak) — penyebut = panjang daftar, BUKAN angka
 * tetap — supaya persen dan tabel tidak pernah berbeda. Karena Surat
 * Penagihan hanya tampil bila Overdue, kontrak Overdue punya penyebut
 * 8, yang lain 7. Daftar kosong (tidak terjadi di data — semua kontrak
 * punya minimal Invoice Penagihan) menghasilkan 0.
 */
export function kelengkapanDokumen(
  items: ItemDokumenKontrak[],
): KelengkapanDokumen {
  const ada = items.filter((x) => x.tautan !== null && x.tautan !== '').length;
  const total = items.length;
  return { ada, total, fraksi: total === 0 ? 0 : ada / total };
}
