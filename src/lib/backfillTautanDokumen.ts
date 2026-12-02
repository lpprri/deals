// Backfill tautan dokumen PKS ke Firestore (permintaan pengguna
// 02/12/2026).
//
// LATAR: kartu Dokumen di Detail Kontrak menampilkan tautan "Lihat" di
// kolom Berkas untuk DokumenItem yang punya field `tautan`. Seed
// (src/lib/seedNyata.ts) sudah membawa 36 tautan PDF PKS dari folder
// Drive "RRI Deals - Dokumen PNBP", tapi data LIVE di Firestore
// ditulis SEBELUM field ini ada — jadi 36 DokumenItem PKS live belum
// punya tautan, dan 2 catatan statusnya berbeda dari Drive (11290
// 'Belum Ada' padahal berkasnya ada; Komdigi 018 'Ada' padahal
// berkasnya tidak ada di Drive). Backfill ini menyamakan dokumen PKS
// live dengan seed — SATU koleksi saja (`dokumen`), tidak ada yang
// dihapus dan TIDAK ADA koleksi lain yang disentuh. Total kontrak
// PNBP tidak berubah (verifikasi sesudah backfill mengeceknya).
//
// Semua tulis lewat client SDK dengan kredensial pengguna yang login —
// JANGAN memakai Admin SDK atau service account (sama seperti migrasi
// lain, src/lib/migrasi.ts, dan backfill klienId,
// src/lib/backfillKlienId.ts).
//
// URUTAN (tiap tahap dilaporkan lewat onKemajuan; bila gagal di tengah,
// error menyebut tahap yang sedang diproses):
//   1. guard — bila `meta/backfill-tautan-dokumen-2026` sudah ada, batal.
//   2. baca-live — baca koleksi `dokumen` live (tanpa filter satker,
//      seperti muatDariFirestore — dokumen tidak punya field satker).
//   3. prakondisi — live dokumen harus 102, semua 42 DokumenItem PKS
//      seed harus ada di live, dan tidak ada dokumen PKS live yang
//      sudah punya tautan berbeda dari seed; bila tidak, batal
//      SEBELUM menulis apa pun.
//   4. tulis — update parsial (updateDoc via writeBatch, BUKAN set)
//      field `status` + `tautan` hanya untuk DokumenItem PKS yang
//      isinya berbeda dari seed; dokumen guard ditulis dalam batch
//      tulis TERAKHIR.
//   5. verifikasi — baca ulang `dokumen` + kontrak, cek 102 dokumen +
//      36 tautan PKS + status PKS sama dengan seed + dokumen bukan
//      PKS tanpa tautan + total kontrak; bila gagal, lempar (guard
//      sudah terlanjur diset — JANGAN jalankan ulang; laporkan ke Digi).
//   6. audit — tulis SATU entri audit.
// Guard baru terpisah dari guard migrasi pertama (`meta/migrasi`),
// re-migrasi kontrak (`meta/migrasi-kontrak-2026`), migrasi MoU
// (`meta/migrasi-mou-2026`), migrasi Commitment
// (`meta/migrasi-commitment-2026`), migrasi Approvement
// (`meta/migrasi-approvement-2026`), dan backfill klienId
// (`meta/backfill-klienId-2026`).
//
// PERHATIAN ATURAN: dokumen guard `meta/backfill-tautan-dokumen-2026`
// butuh blok aturan sendiri di firestore.rules (seperti guard one-off
// lain). Bila aturan itu belum dipublikasikan di console, cek guard
// gagal dengan 'Missing or insufficient permissions' — publikasikan
// dulu file firestore.rules terbaru, lalu jalankan backfill ini.
// Koleksi `dokumen` sudah mengizinkan update operator/admin
// (bolehTulisOperasional) sejak lama.

import {
  collection,
  doc,
  getDoc,
  getDocs,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { DATA_NYATA } from './seedNyata';
import {
  KOLEKSI,
  bersihkanUndefined,
  kodeIdDokumen,
  tulisAudit,
} from './firestoreStore';
import { buatEntriAudit } from './audit';
import type { DummyUser } from './dummyUsers';
import type { AppData, DokumenItem } from './types';
import {
  ID_GUARD_BACKFILL_TAUTAN_DOKUMEN,
  TANGGAL_SEED_TAUTAN_DOKUMEN,
  periksaPrakondisiBackfillTautanDokumen,
  rencanaTulisBackfillTautanDokumen,
  verifikasiHasilBackfillTautanDokumen,
} from './backfillTautanDokumenRencana';

/** Batas tulis per batch Firestore adalah 500; pakai 450 agar aman. */
const MAKS_TULIS_PER_BATCH = 450;

export type TahapBackfillTautanDokumen =
  | 'guard'
  | 'baca-live'
  | 'prakondisi'
  | 'tulis'
  | 'verifikasi'
  | 'audit'
  | 'selesai';

export interface KemajuanBackfillTautanDokumen {
  tahap: TahapBackfillTautanDokumen;
  /** Jumlah dokumen yang sudah selesai diproses. */
  selesai: number;
  /** Jumlah dokumen dalam cakupan (DokumenItem PKS yang ditulis + guard). */
  total: number;
}

export interface HasilBackfillTautanDokumen {
  tanggal: string;
  sebelum: { jumlahDokumen: number; jumlahTautanPks: number };
  sesudah: { jumlahDokumen: number; jumlahTautanPks: number };
  jumlahDitulis: number;
  jumlahDilewati: number;
}

/** True bila backfill tautan dokumen sudah pernah dijalankan (dokumen guard ada). */
export async function cekSudahBackfillTautanDokumen(db: Firestore): Promise<boolean> {
  const snap = await getDoc(doc(db, 'meta', ID_GUARD_BACKFILL_TAUTAN_DOKUMEN));
  return snap.exists();
}

/** Status backfill tautan dokumen + tanggalnya (bila sudah dijalankan). */
export async function bacaStatusBackfillTautanDokumen(
  db: Firestore,
): Promise<{ sudah: boolean; tanggal?: string; oleh?: string }> {
  const snap = await getDoc(doc(db, 'meta', ID_GUARD_BACKFILL_TAUTAN_DOKUMEN));
  if (!snap.exists()) return { sudah: false };
  const data = snap.data() as { tanggal?: string; dimigrasiOleh?: string };
  return { sudah: true, tanggal: data.tanggal, oleh: data.dimigrasiOleh };
}

/**
 * Jalankan backfill tautan dokumen penuh. Lempar Error (menyebut tahap)
 * bila guard sudah diset, prakondisi tidak terpenuhi, atau verifikasi
 * gagal — pemanggil (UI) menampilkan pesan itu apa adanya.
 */
export async function jalankanBackfillTautanDokumen(
  db: Firestore,
  pengguna: DummyUser,
  onKemajuan?: (k: KemajuanBackfillTautanDokumen) => void,
): Promise<HasilBackfillTautanDokumen> {
  const laporkan = (kemajuan: KemajuanBackfillTautanDokumen) => onKemajuan?.(kemajuan);

  // 1. Guard sekali-jalan (terpisah dari guard one-off lain).
  laporkan({ tahap: 'guard', selesai: 0, total: 0 });
  const refGuard = doc(db, 'meta', ID_GUARD_BACKFILL_TAUTAN_DOKUMEN);
  const guard = await getDoc(refGuard);
  if (guard.exists()) {
    const tanggalLama =
      (guard.data() as { tanggal?: string }).tanggal ?? 'tidak diketahui';
    throw new Error(
      `Backfill tautan dokumen already ran on ${tanggalLama}. Backfill tautan dokumen can only be done once.`,
    );
  }

  // 2. Baca live + 3. prakondisi (SEBELUM menulis apa pun).
  laporkan({ tahap: 'baca-live', selesai: 0, total: 0 });
  const snapLive = await getDocs(collection(db, KOLEKSI.dokumen));
  const liveDokumen = snapLive.docs.map((d) => d.data() as DokumenItem);
  const sebelum = {
    jumlahDokumen: snapLive.size,
    jumlahTautanPks: liveDokumen.filter(
      (d) => d.jenisDokumen === 'PKS (asli)' && d.tautan,
    ).length,
  };
  const seedPks = DATA_NYATA.dokumen.filter((d) => d.jenisDokumen === 'PKS (asli)');
  const livePerId = new Map(liveDokumen.map((d) => [d.id, d]));
  const pksHilang = seedPks.filter((s) => !livePerId.has(s.id)).map((s) => s.id);
  const pksBautTautan = seedPks
    .filter((s) => {
      const live = livePerId.get(s.id);
      return (
        live !== undefined &&
        live.tautan !== undefined &&
        live.tautan !== (s.tautan ?? undefined)
      );
    })
    .map((s) => s.id);
  laporkan({ tahap: 'prakondisi', selesai: 0, total: 0 });
  const masalahPrakondisi = periksaPrakondisiBackfillTautanDokumen({
    jumlahDokumen: sebelum.jumlahDokumen,
    pksHilang,
    pksBautTautan,
  });
  if (masalahPrakondisi.length > 0) {
    throw new Error(
      `Preconditions not met — backfill tautan dokumen cancelled, nothing was written: ${masalahPrakondisi.join(' ')}`,
    );
  }

  // Rencana tulis (murni): hanya DokumenItem PKS yang isinya berbeda.
  const rencana = rencanaTulisBackfillTautanDokumen(DATA_NYATA.dokumen, liveDokumen);
  if (rencana.masalah.length > 0) {
    throw new Error(
      `Backfill tautan dokumen cannot be planned — backfill cancelled, nothing was written: ${rencana.masalah.join(' ')}`,
    );
  }

  const tanggal = new Date().toISOString();
  const totalTulis = rencana.tulis.length + 1; // + dokumen guard

  // 4. Tulis — update parsial + guard dalam batch terakhir.
  laporkan({ tahap: 'tulis', selesai: 0, total: totalTulis });
  try {
    for (let j = 0; j < rencana.tulis.length; j += MAKS_TULIS_PER_BATCH) {
      const batch = writeBatch(db);
      for (const patch of rencana.tulis.slice(j, j + MAKS_TULIS_PER_BATCH)) {
        batch.update(
          doc(collection(db, KOLEKSI.dokumen), kodeIdDokumen(patch.id)),
          bersihkanUndefined({
            status: patch.status,
            tautan: patch.tautan,
          } as Record<string, unknown>),
        );
      }
      if (j + MAKS_TULIS_PER_BATCH >= rencana.tulis.length) {
        batch.set(refGuard, {
          tanggal,
          dimigrasiOleh: pengguna.nama,
          jumlahDitulis: rencana.tulis.length,
          jumlahDilewati: rencana.dilewati.length,
          tanggalImporAsal: TANGGAL_SEED_TAUTAN_DOKUMEN,
        });
      }
      await batch.commit();
    }
    // Bila tidak ada yang perlu ditulis, guard tetap harus dicatat.
    if (rencana.tulis.length === 0) {
      const batch = writeBatch(db);
      batch.set(refGuard, {
        tanggal,
        dimigrasiOleh: pengguna.nama,
        jumlahDitulis: 0,
        jumlahDilewati: rencana.dilewati.length,
        tanggalImporAsal: TANGGAL_SEED_TAUTAN_DOKUMEN,
      });
      await batch.commit();
    }
  } catch (e) {
    const pesan = e instanceof Error ? e.message : 'Unknown error.';
    throw new Error(
      `Backfill tautan dokumen failed mid-way (${pesan}) — live data may be partially written. Do NOT run again; report this to Digi.`,
    );
  }
  laporkan({ tahap: 'tulis', selesai: totalTulis, total: totalTulis });

  // 5. Verifikasi — baca ulang dari Firestore, bukan dari memori.
  laporkan({ tahap: 'verifikasi', selesai: totalTulis, total: totalTulis });
  const snapSesudah = await getDocs(collection(db, KOLEKSI.dokumen));
  const dokumenSesudah = snapSesudah.docs.map((d) => d.data() as DokumenItem);
  const snapKontrak = await getDocs(collection(db, KOLEKSI.kontrak));
  const masalahVerifikasi = verifikasiHasilBackfillTautanDokumen(
    { dokumen: DATA_NYATA.dokumen, kontrak: DATA_NYATA.kontrak },
    {
      dokumen: dokumenSesudah,
      kontrak: snapKontrak.docs.map((d) => d.data()) as AppData['kontrak'],
    },
  );
  if (masalahVerifikasi.length > 0) {
    throw new Error(
      `Verification after backfill tautan dokumen FAILED — the guard is already set, so do NOT run again; report this to Digi: ${masalahVerifikasi.join(' ')}`,
    );
  }
  const sesudah = {
    jumlahDokumen: snapSesudah.size,
    jumlahTautanPks: dokumenSesudah.filter(
      (d) => d.jenisDokumen === 'PKS (asli)' && d.tautan,
    ).length,
  };

  // 6. SATU entri audit.
  laporkan({ tahap: 'audit', selesai: totalTulis, total: totalTulis });
  const entri = buatEntriAudit(
    pengguna,
    'Backfill Tautan Dokumen',
    'dokumen',
    ID_GUARD_BACKFILL_TAUTAN_DOKUMEN,
    `live dokumen PKS ${sebelum.jumlahTautanPks} tautan`,
    `live dokumen PKS ${sesudah.jumlahTautanPks} tautan`,
  );
  await tulisAudit(db, entri);

  laporkan({ tahap: 'selesai', selesai: totalTulis, total: totalTulis });
  return {
    tanggal,
    sebelum,
    sesudah,
    jumlahDitulis: rencana.tulis.length,
    jumlahDilewati: rencana.dilewati.length,
  };
}
