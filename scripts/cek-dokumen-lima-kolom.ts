// Verifikasi fitur "Dokumen 5 kolom + berkas klikabel"
// (permintaan pengguna 02/12/2026).
// Asersi: (a) cluster Dokumen di Detail Kontrak dirender 5 kolom
// (Nama Dokumen, Nomor Dokumen, Tanggal Dokumen, Berkas, Status) dengan
// tautan "Lihat" yang bisa diklik; (b) tepat 36 DokumenItem 'PKS (asli)'
// di seed punya tautan; (c) 11290 'Ada' + tautan Drive yang benar;
// (d) Komdigi 018 'Belum Ada' + tanpa tautan; (e) kelengkapanDokumen
// menghitung HANYA item ber-tautan (11290 = 1 dari 8; Komdigi = 0;
// kontrak 0603 = 1 dari 7 meski 4 baris berstatus "Ada"); (f) daftar
// file yang berubah dari main a36b5aae sama persis dengan daftar
// yang diharapkan (bila manifest main ditemukan di
// ../dokumen-lima-kolom-main-tree.json).
// Skrip ini membaca berkas sebagai teks + memakai data seed.
// Keluar bukan-nol bila ada asersi gagal.
// Jalan: ./node_modules/.bin/esbuild scripts/cek-dokumen-lima-kolom.ts
//   --bundle --platform=node --format=esm --outfile=/tmp/cek-dokumen-lima-kolom.mjs
//   && node /tmp/cek-dokumen-lima-kolom.mjs
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_NYATA } from '../src/lib/seedNyata';
import {
  daftarDokumenKontrak,
  kelengkapanDokumen,
  type ItemDokumenKontrak,
} from '../src/lib/dokumenKontrak';
import {
  JUMLAH_DOKUMEN_SEED,
  JUMLAH_PKS_SEED,
  JUMLAH_TAUTAN_PKS_SEED,
  periksaPrakondisiBackfillTautanDokumen,
  rencanaTulisBackfillTautanDokumen,
  verifikasiHasilBackfillTautanDokumen,
} from '../src/lib/backfillTautanDokumenRencana';

const deals = readFileSync(join(process.cwd(), 'src/modules/Deals.tsx'), 'utf8');
const dokumenKontrak = readFileSync(join(process.cwd(), 'src/lib/dokumenKontrak.ts'), 'utf8');
const types = readFileSync(join(process.cwd(), 'src/lib/types.ts'), 'utf8');
const rules = readFileSync(join(process.cwd(), 'firestore.rules'), 'utf8');
const masterPage = readFileSync(join(process.cwd(), 'src/modules/MasterPage.tsx'), 'utf8');
const app = readFileSync(join(process.cwd(), 'src/App.tsx'), 'utf8');

let gagal = 0;
const cek = (nama: string, lolos: boolean, detail = '') => {
  console.log(`${lolos ? 'OK' : 'GAGAL'} ${nama}${detail ? `: ${detail}` : ''}`);
  if (!lolos) gagal += 1;
};

// --- (a) 5 kolom di cluster Dokumen (Detail Kontrak, seksi 5) ---
const awalCluster = deals.indexOf('5. Document (cluster dokumen');
const akhirCluster = deals.indexOf('function FormKontrak', awalCluster);
const cluster = awalCluster >= 0 && akhirCluster > awalCluster
  ? deals.slice(awalCluster, akhirCluster)
  : '';
cek('cluster Dokumen ditemukan di Deals.tsx', cluster !== '');
// Teks JSX boleh patah baris di source — rapatkan spasi dulu untuk pencocokan frasa.
const clusterRapat = cluster.replace(/\s+/g, ' ');
for (const h of ['Nama Dokumen', 'Nomor Dokumen', 'Tanggal Dokumen', 'Berkas', 'Status']) {
  cek(`kolom '${h}' dirender di cluster Dokumen`, cluster.includes(`<Th>${h}</Th>`));
}
cek('kolom Rincian lama tidak ada lagi di cluster Dokumen', !cluster.includes('<Th>Rincian</Th>'));
cek(
  'sel Berkas memakai tautan "Lihat" (target _blank, rel noopener noreferrer)',
  clusterRapat.includes('target="_blank"') &&
    clusterRapat.includes('rel="noopener noreferrer"') &&
    clusterRapat.includes('> Lihat <'),
);
cek(
  'tanggal diformat dengan formatTanggal di cluster Dokumen',
  cluster.includes('formatTanggal(item.tanggal)'),
);
cek(
  'catatan kaki menjelaskan tautan Drive + persen hanya menghitung berkas klikabel',
  clusterRapat.includes('berkas dibuka lewat tautan Drive') &&
    clusterRapat.includes('hanya menghitung baris yang berkasnya bisa diklik'),
);
cek(
  'label kolom memakai kata "Berkas", bukan "File"',
  cluster.includes('<Th>Berkas</Th>') && !cluster.includes('<Th>File</Th>'),
);
cek(
  'dokumenKontrak.ts mengekspor nomor/tanggal/tautan di ItemDokumenKontrak',
  dokumenKontrak.includes('nomor: string | null') &&
    dokumenKontrak.includes('tanggal: string | null') &&
    dokumenKontrak.includes('tautan: string | null'),
);
cek(
  'kelengkapanDokumen menghitung item ber-tautan, bukan status Ada',
  dokumenKontrak.includes("x.tautan !== null && x.tautan !== ''"),
);
cek(
  'types.ts: DokumenItem punya field opsional tautan',
  types.includes('tautan?: string;'),
);

// --- (b) tepat 36 DokumenItem PKS punya tautan ---
const pks = DATA_NYATA.dokumen.filter((d) => d.jenisDokumen === 'PKS (asli)');
cek('tepat 42 DokumenItem PKS di seed', pks.length === JUMLAH_PKS_SEED, `${pks.length}`);
const pksBautTautan = pks.filter((d) => d.tautan);
cek(
  'tepat 36 DokumenItem PKS punya tautan',
  pksBautTautan.length === JUMLAH_TAUTAN_PKS_SEED,
  `${pksBautTautan.length}`,
);
cek(
  'semua tautan PKS adalah tautan Drive (drive.google.com/file/d/)',
  pksBautTautan.every((d) => d.tautan?.startsWith('https://drive.google.com/file/d/')),
);
cek(
  'tautan PKS tidak ada yang duplikat',
  new Set(pksBautTautan.map((d) => d.tautan)).size === pksBautTautan.length,
);
cek(
  'total DokumenItem seed 102',
  DATA_NYATA.dokumen.length === JUMLAH_DOKUMEN_SEED,
  `${DATA_NYATA.dokumen.length}`,
);

// --- (c) 11290: Ada + tautan yang benar ---
const dok11290 = pks.find((d) => d.kontrakId === '11290/PKS/RRI.PLB/10/2026');
cek('11290 punya DokumenItem PKS', dok11290 !== undefined);
cek('11290 status PKS = Ada (koreksi dari Drive)', dok11290?.status === 'Ada');
cek(
  '11290 tautan = PDF Drive yang benar',
  dok11290?.tautan ===
    'https://drive.google.com/file/d/16t9gVAo5V6n_Nw--l1VYOkLYYaR_fOJz/view?usp=drivesdk',
);

// --- (d) Komdigi 018: Belum Ada + tanpa tautan ---
const dokKomdigi = pks.find((d) => d.kontrakId === '018/PKS/DIR.LPU/08/2026');
cek('Komdigi 018 punya DokumenItem PKS', dokKomdigi !== undefined);
cek('Komdigi 018 status PKS = Belum Ada (koreksi dari Drive)', dokKomdigi?.status === 'Belum Ada');
cek('Komdigi 018 tanpa tautan', dokKomdigi?.tautan === undefined);

// --- (e) kelengkapanDokumen hanya menghitung item ber-tautan ---
const cariKontrak = (id: string) => DATA_NYATA.kontrak.find((k) => k.id === id);
const daftar = (id: string) => {
  const kontrak = cariKontrak(id);
  if (!kontrak) throw new Error(`kontrak ${id} tidak ditemukan di seed`);
  return daftarDokumenKontrak(
    kontrak,
    DATA_NYATA.dokumen,
    DATA_NYATA.tagihan,
    DATA_NYATA.pembayaran,
    DATA_NYATA.denda,
  );
};
const k11290 = kelengkapanDokumen(daftar('11290/PKS/RRI.PLB/10/2026'));
cek('11290: keterpenuhan 1 dari 8 (hanya PKS ber-tautan)', k11290.ada === 1 && k11290.total === 8, `${k11290.ada}/${k11290.total}`);
const barisPks11290 = daftar('11290/PKS/RRI.PLB/10/2026').find((x) => x.label === 'Perjanjian Kerjasama');
cek('11290: baris PKS nomor = nomor PKS', barisPks11290?.nomor === '11290/PKS/RRI.PLB/10/2026');
cek('11290: baris PKS tanggal = tanggal tanda tangan', barisPks11290?.tanggal === '2026-10-30');
cek('11290: baris PKS tautan terisi', (barisPks11290?.tautan ?? '').startsWith('https://drive.google.com/file/d/'));
const barisInvoice11290 = daftar('11290/PKS/RRI.PLB/10/2026').find((x) => x.label === 'Invoice Penagihan');
cek('11290: baris Invoice nomor = nomor tagihan', barisInvoice11290?.nomor === '038/RRI.PLB/PKS.F/10/2026');
cek('11290: baris Invoice tanggal = tanggal terbit', barisInvoice11290?.tanggal === '2026-10-29');
cek('11290: baris Invoice Ada tapi tanpa tautan (tidak dihitung)', barisInvoice11290?.ada === true && barisInvoice11290?.tautan === null);
const kKomdigi = kelengkapanDokumen(daftar('018/PKS/DIR.LPU/08/2026'));
cek('Komdigi: keterpenuhan 0 (PKS tanpa berkas)', kKomdigi.ada === 0, `${kKomdigi.ada}/${kKomdigi.total}`);
const d0603 = daftar('0603/PKS/RRI.PLB/01/2026');
const k0603 = kelengkapanDokumen(d0603);
const adaStatus0603 = d0603.filter((x) => x.ada).length;
cek(
  '0603: keterpenuhan 1 dari 7 meski 4 baris berstatus Ada (hanya PKS ber-tautan)',
  k0603.ada === 1 && k0603.total === 7 && adaStatus0603 === 4,
  `${k0603.ada}/${k0603.total}, status Ada: ${adaStatus0603}`,
);
const sintetis: ItemDokumenKontrak[] = [
  { label: 'A', detail: null, ada: true, nomor: null, tanggal: null, tautan: null },
  { label: 'B', detail: null, ada: false, nomor: null, tanggal: null, tautan: 'https://drive.google.com/file/d/x/view' },
  { label: 'C', detail: null, ada: false, nomor: null, tanggal: null, tautan: '' },
];
cek(
  'kelengkapanDokumen sintetis: Ada tanpa tautan tidak dihitung, tautan kosong tidak dihitung',
  kelengkapanDokumen(sintetis).ada === 1 && kelengkapanDokumen(sintetis).total === 3,
);

// --- (e lanjutan) rencana backfill murni: simulasi live sebelum backfill ---
const liveSebelum = DATA_NYATA.dokumen.map((d) => {
  if (d.jenisDokumen !== 'PKS (asli)') return d;
  const salin = { ...d };
  delete salin.tautan;
  if (d.id === 'DOK-40-K') salin.status = 'Belum Ada';
  if (d.id === 'DOK-36-K') salin.status = 'Ada';
  return salin;
});
const masalahPrakondisi = periksaPrakondisiBackfillTautanDokumen({
  jumlahDokumen: liveSebelum.length,
  pksHilang: [],
  pksBautTautan: [],
});
cek('prakondisi backfill lolos untuk simulasi live sebelum backfill', masalahPrakondisi.length === 0, masalahPrakondisi.join(' '));
const rencana = rencanaTulisBackfillTautanDokumen(DATA_NYATA.dokumen, liveSebelum);
cek('rencana backfill: 37 ditulis (36 tautan + 1 koreksi status Komdigi)', rencana.tulis.length === 37, `${rencana.tulis.length}`);
cek('rencana backfill: 5 dilewati (PKS tanpa berkas yang sudah Belum Ada)', rencana.dilewati.length === 5, `${rencana.dilewati.length}`);
cek('rencana backfill: tanpa masalah', rencana.masalah.length === 0, rencana.masalah.join(' '));
const liveSesudah = liveSebelum.map((d) => {
  const patch = rencana.tulis.find((p) => p.id === d.id);
  return patch ? { ...d, status: patch.status, tautan: patch.tautan } : d;
});
const masalahVerifikasi = verifikasiHasilBackfillTautanDokumen(
  { dokumen: DATA_NYATA.dokumen, kontrak: DATA_NYATA.kontrak },
  { dokumen: liveSesudah, kontrak: DATA_NYATA.kontrak },
);
cek('verifikasi backfill lolos untuk simulasi live sesudah patch', masalahVerifikasi.length === 0, masalahVerifikasi.join(' '));
cek(
  'verifikasi backfill lolos bila live sudah sama dengan seed (idempotent)',
  verifikasiHasilBackfillTautanDokumen(
    { dokumen: DATA_NYATA.dokumen, kontrak: DATA_NYATA.kontrak },
    { dokumen: DATA_NYATA.dokumen, kontrak: DATA_NYATA.kontrak },
  ).length === 0,
);

// --- mekanisme backfill: rules guard + MasterPage + App ---
cek(
  'firestore.rules: blok guard meta/backfill-tautan-dokumen-2026 ada (admin, sekali jalan)',
  rules.includes('match /meta/backfill-tautan-dokumen-2026 {') &&
    rules.includes('!exists(/databases/$(database)/documents/meta/backfill-tautan-dokumen-2026)'),
);
cek(
  'MasterPage: bagian Backfill Tautan Dokumen ada',
  masterPage.includes('function BagianBackfillTautanDokumen') &&
    masterPage.includes('Jalankan backfill tautan dokumen'),
);
cek(
  'MasterPage: tombol backfill tautan dokumen dirender',
  masterPage.includes('<BagianBackfillTautanDokumen'),
);
cek(
  'App: handler + status backfill tautan dokumen terhubung',
  app.includes('tanganiBackfillTautanDokumen') &&
    app.includes('bacaStatusBackfillTautanDokumen') &&
    app.includes('onBackfillTautanDokumen={tanganiBackfillTautanDokumen}'),
);

// --- (f) daftar file yang berubah dari main a36b5aae ---
const MANIFEST = join(process.cwd(), '..', 'dokumen-lima-kolom-main-tree.json');
const BERKAS_DIHARAPKAN = [
  'src/lib/types.ts',
  'src/lib/dokumenKontrak.ts',
  'src/modules/Deals.tsx',
  'src/lib/seedNyata.ts',
  'src/lib/backfillTautanDokumenRencana.ts',
  'src/lib/backfillTautanDokumen.ts',
  'firestore.rules',
  'src/modules/MasterPage.tsx',
  'src/App.tsx',
  'scripts/cek-dokumen-lima-kolom.ts',
];
if (!existsSync(MANIFEST)) {
  console.log('SKIP (f) daftar file berubah — manifest main tidak ditemukan di ../dokumen-lima-kolom-main-tree.json');
} else {
  const tree = JSON.parse(readFileSync(MANIFEST, 'utf8')) as Record<string, string>;
  const blobSha = (isi: Buffer) =>
    createHash('sha1').update(Buffer.concat([Buffer.from(`blob ${isi.length}\0`), isi])).digest('hex');
  const berubah: string[] = [];
  const kunjungi = (dir: string) => {
    for (const nama of readdirSync(dir)) {
      const penuh = join(dir, nama);
      if (nama === 'node_modules' || nama === 'dist' || nama === '.logo-fix') continue;
      const st = statSync(penuh);
      if (st.isDirectory()) kunjungi(penuh);
      else if (st.isFile()) {
        const rel = penuh.slice(process.cwd().length + 1).replace(/\\/g, '/');
        const sha = tree[rel];
        if (sha === undefined) berubah.push(rel);
        else if (blobSha(readFileSync(penuh)) !== sha) berubah.push(rel);
      }
    }
  };
  kunjungi(process.cwd());
  for (const rel of Object.keys(tree)) {
    if (!existsSync(join(process.cwd(), rel))) berubah.push(rel);
  }
  const berubahUrut = [...new Set(berubah)].sort();
  const diharapkanUrut = [...BERKAS_DIHARAPKAN].sort();
  cek(
    'hanya file yang relevan yang berubah dari main',
    JSON.stringify(berubahUrut) === JSON.stringify(diharapkanUrut),
    `berubah: ${berubahUrut.join(', ')}`,
  );
}

if (gagal > 0) {
  console.log(`\n${gagal} asersi GAGAL`);
  process.exit(1);
}
console.log('\nSemua asersi lolos.');
