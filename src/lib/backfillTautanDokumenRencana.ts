// Rencana backfill tautan dokumen PKS ke data live Firestore (permintaan
// pengguna 02/12/2026) — logika MURNI, tanpa Firebase. Dipisah dari
// src/lib/backfillTautanDokumen.ts supaya bisa diuji lewat skrip cek
// (Node) tanpa menarik Firebase SDK — pola yang sama dengan
// backfillKlienIdRencana.ts vs backfillKlienId.ts, dan
// migrasiApprovementRencana.ts vs migrasiApprovement.ts.
//
// LATAR: kartu Dokumen di Detail Kontrak menampilkan tautan "Lihat" di
// kolom Berkas untuk DokumenItem yang punya field `tautan` (permintaan
// pengguna 02/12/2026). Seed (src/lib/seedNyata.ts) sudah membawa 36
// tautan PDF PKS dari folder Drive "RRI Deals - Dokumen PNBP", tapi
// data LIVE di Firestore ditulis SEBELUM field ini ada — jadi 36
// DokumenItem PKS live belum punya tautan, dan 2 catatan statusnya
// berbeda dari Drive (11290 'Belum Ada' padahal berkasnya ada;
// Komdigi 018 'Ada' padahal berkasnya tidak ada di Drive). Backfill
// satu kali ini menyamakan dokumen PKS live dengan seed — SATU koleksi
// saja, tidak ada yang dihapus.
//
// ATURAN YANG TIDAK BOLEH DILANGGAR modul ini:
// - Cakupan PERSIS 1 koleksi: `dokumen`. Koleksi lain (termasuk
//   kontrak, klien, tagihan) TIDAK PERNAH ditulis.
// - Hanya DokumenItem 'PKS (asli)' yang ditulis (update parsial field
//   `status` + `tautan` — dokumen lain dan field lain TIDAK disentuh);
//   dokumen PKS yang isinya sudah sama dengan seed DILEWATI; dokumen
//   PKS live yang sudah punya tautan BERBEDA dari seed membuat
//   backfill GAGAL (bukan ditimpa diam-diam).
// - Prakondisi: hitungan live dokumen harus sama dengan seed (102),
//   semua 42 DokumenItem PKS seed harus ada di live, dan TIDAK ADA
//   dokumen PKS live yang sudah punya tautan berbeda dari seed — bila
//   tidak, batalkan SEBELUM menulis apa pun. Guard
//   `meta/backfill-tautan-dokumen-2026` mencegah jalan dua kali.
// - Total kontrak PNBP TIDAK BOLEH berubah: 42 kontrak, nilai
//   Rp441.863.375.

import type { AppData, DokumenItem, StatusDokumen } from './types';

/** Koleksi yang DITULIS backfill tautan dokumen — PERSIS satu ini. */
export const KOLEKSI_BACKFILL_TAUTAN_DOKUMEN = ['dokumen'] as const;

export type KunciBackfillTautanDokumen =
  (typeof KOLEKSI_BACKFILL_TAUTAN_DOKUMEN)[number];

/** Id dokumen guard backfill tautan dokumen di bawah `meta/`. */
export const ID_GUARD_BACKFILL_TAUTAN_DOKUMEN = 'backfill-tautan-dokumen-2026';
/** Id dokumen guard migrasi pertama — guard baru TIDAK BOLEH sama dengan ini. */
export const ID_GUARD_MIGRASI_PERTAMA = 'migrasi';
/** Id dokumen guard re-migrasi kontrak — guard baru TIDAK BOLEH sama dengan ini. */
export const ID_GUARD_REMIGRASI_KONTRAK = 'migrasi-kontrak-2026';
/** Id dokumen guard migrasi MoU — guard baru TIDAK BOLEH sama dengan ini. */
export const ID_GUARD_MIGRASI_MOU = 'migrasi-mou-2026';
/** Id dokumen guard migrasi Commitment — guard baru TIDAK BOLEH sama dengan ini. */
export const ID_GUARD_MIGRASI_COMMITMENT = 'migrasi-commitment-2026';
/** Id dokumen guard migrasi Approvement — guard baru TIDAK BOLEH sama dengan ini. */
export const ID_GUARD_MIGRASI_APPROVEMENT = 'migrasi-approvement-2026';
/** Id dokumen guard backfill klienId — guard baru TIDAK BOLEH sama dengan ini. */
export const ID_GUARD_BACKFILL_KLIENID = 'backfill-klienId-2026';

/** Jumlah DokumenItem yang diharapkan (sama dengan seed saat ini). */
export const JUMLAH_DOKUMEN_SEED = 102;
/** Jumlah DokumenItem 'PKS (asli)' yang diharapkan (satu per kontrak). */
export const JUMLAH_PKS_SEED = 42;
/** Jumlah DokumenItem 'PKS (asli)' yang punya tautan (sama dengan seed saat ini). */
export const JUMLAH_TAUTAN_PKS_SEED = 36;

/** Tanggal tautan PKS ditambahkan ke seed (02/12/2026) — ditulis sebagai tanggalImporAsal di dokumen guard. */
export const TANGGAL_SEED_TAUTAN_DOKUMEN = '2026-12-02';

/** Total kontrol kontrak PNBP — TIDAK BOLEH berubah oleh backfill. */
export const TOTAL_KONTROL_KONTRAK = {
  jumlahKontrak: 42,
  nilaiKontrak: 441863375,
} as const;

export interface RingkasanLiveBackfillTautan {
  jumlahDokumen: number;
  /** DokumenItem 'PKS (asli)' seed yang tidak ditemukan di live (id-nya). */
  pksHilang: string[];
  /** DokumenItem 'PKS (asli)' live yang sudah punya tautan berbeda dari seed (id-nya). */
  pksBautTautan: string[];
}

/**
 * Periksa prakondisi: hitungan live dokumen harus sama dengan seed,
 * semua DokumenItem PKS seed harus ada di live, dan tidak ada dokumen
 * PKS live yang sudah punya tautan berbeda dari seed. Kembalikan
 * daftar masalah (kosong = lolos).
 */
export function periksaPrakondisiBackfillTautanDokumen(
  ringkasan: RingkasanLiveBackfillTautan,
): string[] {
  const masalah: string[] = [];
  if (ringkasan.jumlahDokumen !== JUMLAH_DOKUMEN_SEED) {
    masalah.push(
      `Live dokumen has ${ringkasan.jumlahDokumen} documents, expected ${JUMLAH_DOKUMEN_SEED} — live data changed since the seed; backfill cancelled.`,
    );
  }
  for (const id of ringkasan.pksHilang) {
    masalah.push(
      `DokumenItem PKS ${id} is missing in live data — backfill cannot update it; backfill cancelled.`,
    );
  }
  for (const id of ringkasan.pksBautTautan) {
    masalah.push(
      `DokumenItem PKS ${id} already has a different tautan in live data — backfill will not overwrite it; backfill cancelled.`,
    );
  }
  return masalah;
}

/** Satu patch tulis: status seed + tautan seed (bila ada) untuk satu DokumenItem PKS. */
export interface PatchTautanDokumen {
  id: string;
  status: StatusDokumen;
  tautan?: string;
}

export interface RencanaTulisBackfillTautan {
  /** DokumenItem PKS yang perlu ditulis (isi live berbeda dari seed). */
  tulis: PatchTautanDokumen[];
  /** DokumenItem PKS yang isinya sudah sama dengan seed (dilewati). */
  dilewati: string[];
  /** Masalah yang membuat rencana tidak bisa dibuat (kosong = bisa jalan). */
  masalah: string[];
}

/**
 * Susun rencana tulis dari seed vs live (murni, tanpa Firebase):
 * bandingkan tiap DokumenItem 'PKS (asli)' seed dengan dokumen live
 * yang sama id-nya. Dokumen yang status + tautannya sudah sama
 * dilewati; yang berbeda masuk daftar tulis (patch = status + tautan
 * seed); dokumen seed yang tidak ada di live dan dokumen live yang
 * tautannya berbeda dari seed menjadi masalah.
 */
export function rencanaTulisBackfillTautanDokumen(
  seedDokumen: DokumenItem[],
  liveDokumen: DokumenItem[],
): RencanaTulisBackfillTautan {
  const seedPks = seedDokumen.filter((d) => d.jenisDokumen === 'PKS (asli)');
  const livePerId = new Map(liveDokumen.map((d) => [d.id, d]));
  const tulis: PatchTautanDokumen[] = [];
  const dilewati: string[] = [];
  const masalah: string[] = [];
  for (const seed of seedPks) {
    const live = livePerId.get(seed.id);
    if (!live) {
      masalah.push(
        `DokumenItem PKS ${seed.id} is missing in live data — backfill cannot update it; backfill cancelled.`,
      );
      continue;
    }
    const tautanSeed = seed.tautan ?? undefined;
    const tautanLive = live.tautan ?? undefined;
    if (tautanLive !== undefined && tautanLive !== tautanSeed) {
      masalah.push(
        `DokumenItem PKS ${seed.id} already has a different tautan in live data — backfill will not overwrite it; backfill cancelled.`,
      );
      continue;
    }
    if (live.status === seed.status && tautanLive === tautanSeed) {
      dilewati.push(seed.id);
      continue;
    }
    const patch: PatchTautanDokumen = { id: seed.id, status: seed.status };
    if (tautanSeed !== undefined) patch.tautan = tautanSeed;
    tulis.push(patch);
  }
  return { tulis, dilewati, masalah };
}

/**
 * Verifikasi hasil backfill atas data lengkap (seed + live yang dibaca
 * ulang). Kembalikan daftar masalah (kosong = lolos): live dokumen
 * berjumlah 102; tiap DokumenItem 'PKS (asli)' live status + tautannya
 * sama dengan seed (tepat 36 punya tautan); dokumen BUKAN PKS tidak
 * punya tautan; dan total kontrak PNBP tidak berubah.
 */
export function verifikasiHasilBackfillTautanDokumen(
  seed: Pick<AppData, 'dokumen' | 'kontrak'>,
  live: Pick<AppData, 'dokumen' | 'kontrak'>,
): string[] {
  const masalah: string[] = [];
  if (live.dokumen.length !== JUMLAH_DOKUMEN_SEED) {
    masalah.push(
      `dokumen has ${live.dokumen.length} documents, expected ${JUMLAH_DOKUMEN_SEED}.`,
    );
  }
  const seedPks = new Map(
    seed.dokumen
      .filter((d) => d.jenisDokumen === 'PKS (asli)')
      .map((d) => [d.id, d]),
  );
  if (seedPks.size !== JUMLAH_PKS_SEED) {
    masalah.push(
      `seed has ${seedPks.size} DokumenItem PKS, expected ${JUMLAH_PKS_SEED} — seed changed; backfill verification cancelled.`,
    );
  }
  const livePerId = new Map(live.dokumen.map((d) => [d.id, d]));
  let jumlahTautan = 0;
  for (const [id, seedDoc] of seedPks) {
    const liveDoc = livePerId.get(id);
    if (!liveDoc) {
      masalah.push(`DokumenItem PKS ${id} is missing in live data after backfill.`);
      continue;
    }
    if (liveDoc.status !== seedDoc.status) {
      masalah.push(
        `DokumenItem PKS ${id} has status ${liveDoc.status}, expected ${seedDoc.status}.`,
      );
    }
    if ((liveDoc.tautan ?? undefined) !== (seedDoc.tautan ?? undefined)) {
      masalah.push(
        `DokumenItem PKS ${id} has tautan ${liveDoc.tautan ?? '(kosong)'}, expected ${seedDoc.tautan ?? '(kosong)'}.`,
      );
    }
    if (liveDoc.tautan) jumlahTautan += 1;
  }
  if (jumlahTautan !== JUMLAH_TAUTAN_PKS_SEED) {
    masalah.push(
      `live dokumen PKS has ${jumlahTautan} tautan, expected ${JUMLAH_TAUTAN_PKS_SEED}.`,
    );
  }
  for (const d of live.dokumen) {
    if (d.jenisDokumen !== 'PKS (asli)' && d.tautan) {
      masalah.push(
        `dokumen ${d.id} (${d.jenisDokumen}) has tautan but is not PKS — backfill must only write PKS documents.`,
      );
    }
  }
  if (live.kontrak.length !== TOTAL_KONTROL_KONTRAK.jumlahKontrak) {
    masalah.push(
      `kontrak has ${live.kontrak.length} documents, expected ${TOTAL_KONTROL_KONTRAK.jumlahKontrak} — backfill must not touch contracts.`,
    );
  }
  const nilaiKontrak = live.kontrak.reduce((s, k) => s + (k.nilaiKontrak ?? 0), 0);
  if (nilaiKontrak !== TOTAL_KONTROL_KONTRAK.nilaiKontrak) {
    masalah.push(
      `nilaiKontrak is Rp${nilaiKontrak.toLocaleString('id-ID')}, expected Rp${TOTAL_KONTROL_KONTRAK.nilaiKontrak.toLocaleString('id-ID')} — backfill must not touch contracts.`,
    );
  }
  return masalah;
}
