// Verifikasi restrukturisasi panel Reports menjadi 7 bagian
// (instruksi pengguna 2026-11-23 13:44 WIB; PR reports-tujuh-bagian).
// Asersi: 7 id + label bagian di Reporting.tsx; konstanta target tahunan
// di master.ts = 0 (belum ditetapkan — TIDAK ada angka target karangan);
// Capaian Target memakai konstanta itu dan tampil "—" bila 0; Head Office
// menjadi sub-tampilan di dalam bagian Contract / PNBP Report; laporan MoU
// memakai tanggalTandaTangan dan laporan Dukungan memakai tanggalKegiatan;
// Officer Performance memakai operatorPenutup + OPERATOR_PALEMBANG +
// rriRepresentatives; MoU per officer memakai pic dan PIC non-operator
// diringkas di catatan "Other PICs" (bukan dipaksa ke baris officer);
// Commitment TIDAK dipecah per officer (tidak ada field operator) —
// catatan jujur tampil; komputasi ketiga laporan lama (Monthly PNBP /
// Receivables & Deposits / Head Office) dan aksi sahkanLaporan tetap ada.
// Pindah 7 seksi ke sub-navigasi kiri (instruksi pengguna 02/12/2026
// 14:07 WIB): item panel LAPORAN dirender dari TABS Reporting.tsx;
// Reporting tidak lagi merender TabBar atas; bagian dikendalikan App.tsx
// (prop `bagian`, default Dashboard); pemilih periode tetap ada di area
// konten. Modul Analytics Dashboard tidak lagi tercantum sebagai item
// panel (modul + data tetap utuh).
// Skrip ini membaca berkas sebagai teks. Keluar bukan-nol bila ada
// asersi gagal.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_NYATA } from '../src/lib/seedNyata';
import { kontrakDalamPeriode } from '../src/lib/derive';
import { totalDendaKontrak } from '../src/lib/realisasi';
import { OPERATOR_PALEMBANG } from '../src/lib/master';

const reporting = readFileSync(join(process.cwd(), 'src/modules/Reporting.tsx'), 'utf8');
const app = readFileSync(join(process.cwd(), 'src/App.tsx'), 'utf8');
const master = readFileSync(join(process.cwd(), 'src/lib/master.ts'), 'utf8');
const derive = readFileSync(join(process.cwd(), 'src/lib/derive.ts'), 'utf8');

let gagal = 0;
const cek = (nama: string, lolos: boolean, detail = '') => {
  console.log(`${lolos ? 'OK' : 'GAGAL'} ${nama}${detail ? `: ${detail}` : ''}`);
  if (!lolos) gagal += 1;
};

// --- 7 bagian + label seksi. ---
const TABS: [string, string][] = [
  ['dashboard', 'Dashboard'],
  ['work-unit', 'Kinerja Satuan Kerja'],
  ['officer', 'Kinerja Operator'],
  ['contract', 'Contract / PNBP Report'],
  ['mou', 'MoU Report'],
  ['commitment', 'Service Support Report'],
  ['receivables', 'Receivables & Deposits Report'],
];
TABS.forEach(([id, label]) => {
  cek(
    `bagian '${id}' ada dengan label '${label}'`,
    reporting.includes(`{ id: '${id}', label: '${label}' }`),
  );
});
cek(
  'tepat 7 bagian di TABS',
  (reporting.match(/\{ id: '(dashboard|work-unit|officer|contract|mou|commitment|receivables)', label: /g) ?? []).length === 7,
);

// --- 7 seksi di sub-navigasi kiri (pindah dari tab atas 02/12/2026). ---
cek(
  'Reporting.tsx TIDAK lagi merender TabBar atas',
  !reporting.includes('<TabBar'),
);
cek(
  'Reporting menerima bagian sebagai prop (dikendalikan App.tsx)',
  reporting.includes('bagian: BagianLaporan;'),
);
cek(
  'pindah bagian mereset status verifikasi (dulu pilihBagian)',
  reporting.includes('bagianSebelumnya.current !== bagian') &&
    reporting.includes('resetSnapshot()'),
);
cek(
  'App.tsx memakai daftar seksi dari Reporting.tsx (TABS)',
  app.includes("import Reporting, { TABS as SEKSI_LAPORAN } from './modules/Reporting'"),
);
cek(
  'App.tsx punya state seksiLaporan (default Dashboard)',
  app.includes("const [seksiLaporan, setSeksiLaporan] = useState<BagianLaporan>('dashboard')"),
);
cek(
  'App.tsx meneruskan seksi ke Reporting',
  app.includes('<Reporting {...propsModul} bagian={seksiLaporan}'),
);
cek(
  'panel LAPORAN merender ketujuh seksi (bukan sub-item modul)',
  app.includes("panelInduk.id === 'reporting'") &&
    app.includes('SEKSI_LAPORAN.map((seksi)'),
);
cek(
  'klik seksi memilih seksi itu di panel Laporan',
  app.includes('const tanganiKlikSeksiLaporan') &&
    app.includes('setSeksiLaporan(id)') &&
    app.includes("setActive('reporting')"),
);
cek(
  'seksi aktif diberi penanda aktif di panel',
  app.includes('seksi.id === seksiLaporan'),
);
cek(
  'pemilih Report Period tetap ada di area konten Reporting',
  reporting.includes('Report Period') && reporting.includes('PERIODE_2026.map'),
);

// --- Target tahunan: konstanta 0 = belum ditetapkan; tidak ada angka karangan. ---
cek(
  'TARGET_PNBP_TAHUNAN ada di master.ts',
  master.includes('export const TARGET_PNBP_TAHUNAN'),
);
cek(
  'TARGET_PNBP_TAHUNAN = 0 (belum ditetapkan)',
  /export const TARGET_PNBP_TAHUNAN = 0;/.test(master),
);
cek(
  'Capaian Target memakai TARGET_PNBP_TAHUNAN (bukan angka hardcode)',
  reporting.includes('capaianTarget(pembayaranTerverifikasiYtd, TARGET_PNBP_TAHUNAN)') &&
    reporting.includes('capaianTarget(b.nilaiKontrak, targetPerOperator)'),
);
cek(
  "target belum ditetapkan tampil '—' + 'Target not set yet'",
  reporting.includes("return target > 0 ?") &&
    reporting.includes('Target not set yet'),
);
cek(
  'target per officer = target satker ÷ jumlah operator (bagi rata)',
  reporting.includes('TARGET_PNBP_TAHUNAN / jumlahOperator'),
);
cek(
  'tidak ada angka target Rupiah hardcode di Reporting.tsx',
  !/TARGET_PNBP_TAHUNAN = [1-9]/.test(master) &&
    !/targetTahunan\s*=\s*[1-9][0-9]{6,}/.test(reporting),
);

// --- Kantor Pusat sebagai sub-tampilan di dalam Contract / PNBP Report. ---
cek(
  "sub-tampilan 'Bulanan' / 'Kantor Pusat' ada di bagian contract",
  reporting.includes("tombolSub('bulanan', 'Bulanan')") &&
    reporting.includes("tombolSub('kantor-pusat', 'Kantor Pusat')"),
);
cek(
  'Kantor Pusat TIDAK lagi jadi tab top-level (hanya subKontrak)',
  !reporting.includes("{ id: 'kantor-pusat'"),
);
cek(
  'judul Laporan Kantor Pusat / Laporan PNBP Bulanan / Laporan Piutang & Penyetoran tetap dipakai di sub-tampilan',
  reporting.includes("'Laporan Kantor Pusat'") &&
    reporting.includes("'Laporan PNBP Bulanan'") &&
    reporting.includes("'Laporan Piutang & Penyetoran'"),
);

// --- Laporan baru: MoU & Dukungan memakai tanggal yang benar. ---
cek(
  'laporan MoU memakai tanggalTandaTangan sebagai basis periode',
  reporting.includes('periodeDariTanggal(m.tanggalTandaTangan) === periode'),
);
cek(
  'laporan MoU merinci per kategori, per jenis, dan per PIC',
  reporting.includes('mouPerKategori') &&
    reporting.includes('mouPerJenis') &&
    reporting.includes('mouPerPic'),
);
cek(
  'laporan Dukungan memakai tanggalKegiatan sebagai basis periode',
  reporting.includes('periodeDariTanggal(c.tanggalKegiatan) === periode'),
);
cek(
  'laporan Dukungan menjumlah totalDukungan (bukan nilai karangan)',
  reporting.includes('nilaiDukunganPeriode') &&
    reporting.includes('nilaiDukunganSemua'),
);
cek(
  'catatan jujur: data Commitment seluruhnya di luar periode 2026',
  reporting.includes('All Commitment') && reporting.includes('rentangCommitment'),
);

// --- Officer Performance: atribusi yang sudah ada, bukan aturan baru. ---
cek(
  'Officer memakai rankingOperator (atribusi operatorPenutup yang sudah ada)',
  reporting.includes("rankingOperator(data, 'bulan', periode)"),
);
cek(
  'satu baris per operator Palembang (OPERATOR_PALEMBANG)',
  reporting.includes('OPERATOR_PALEMBANG.map((operator)'),
);
cek(
  'riwayat meeting memakai rriRepresentatives',
  reporting.includes('(m.rriRepresentatives ?? []).includes(operator)'),
);
cek(
  'klien yang dimiliki = klien unik dari kontrak operator itu',
  reporting.includes('new Set(kontrakOperator.map((k) => k.klienId))'),
);
cek(
  'MoU per officer memakai pic; PIC non-operator diringkas di catatan',
  reporting.includes('mouPeriode.filter((m) => m.pic === operator)') &&
    reporting.includes('MoU signed by other PICs'),
);
cek(
  'Commitment TIDAK dipecah per officer — catatan jujur tampil',
  reporting.includes('Commitment records') &&
    reporting.includes('carry no operator field'),
);
cek(
  'kontrak tanpa operator penutup dicatat jujur (tidak masuk baris officer)',
  reporting.includes('have no closing operator yet'),
);

// --- Nilai Kerja Sama Kontrak = Σ (nilaiKontrak + denda) = Total Revenue
// (keputusan pengguna 23/11/2026 14:11 WIB; sebelumnya Σ nilaiKontrak saja).
// Denda per kontrak = totalDendaKontrak (Σ Denda.jumlah atas tagihan
// kontrak itu, status selain "Dihapus"). Angka di bawah dihitung dari
// DATA_NYATA — bukan karangan. ---
cek(
  'Nilai Kerja Sama memakai totalDendaKontrak (nilaiKontrak + denda)',
  reporting.includes("import { totalDendaKontrak } from '../lib/realisasi'") &&
    reporting.includes('totalDendaKontrak(k, data.tagihan, data.denda)'),
);
cek(
  'nilaiKontrakPeriode = Σ (nilaiKontrak + denda)',
  reporting.includes('const nilaiKontrakPeriode = kontrakPeriode.reduce(') &&
    reporting.includes(
      '(s, k) => s + k.nilaiKontrak + totalDendaKontrak(k, data.tagihan, data.denda)',
    ),
);
cek(
  'baris officer: nilaiKontrak dihitung lokal dari kontrakOperator (bukan r?.nilai)',
  reporting.includes('nilaiKontrak: kontrakOperator.reduce(') &&
    !reporting.includes('nilaiKontrak: r?.nilai'),
);
cek(
  'definisi Total Revenue tertulis di komentar header Reporting.tsx',
  reporting.includes('Nilai Kerja Sama Kontrak = Σ (nilaiKontrak + denda)'),
);
cek(
  'UI menyebut denda termasuk dalam nilai (keterangan kartu + catatan kaki)',
  reporting.includes('Includes fines.') &&
    reporting.includes('includes fines (Total Revenue = contract value'),
);
const nilaiPlusDenda = (k: (typeof DATA_NYATA.kontrak)[number]) =>
  k.nilaiKontrak + totalDendaKontrak(k, DATA_NYATA.tagihan, DATA_NYATA.denda);
const nilaiKerjaSamaSemua = DATA_NYATA.kontrak.reduce((s, k) => s + nilaiPlusDenda(k), 0);
cek(
  'sepanjang waktu: Nilai Kerja Sama = Rp448.082.625 (nilaiKontrak 441.863.375 + denda 6.219.250)',
  nilaiKerjaSamaSemua === 448082625,
  `Rp${nilaiKerjaSamaSemua.toLocaleString('id-ID')}`,
);
const kontrakFeb = DATA_NYATA.kontrak.filter(
  (k) => k.satker.kode === '41' && kontrakDalamPeriode(k, 'bulan', '2026-02'),
);
const nilaiKerjaSamaFeb = kontrakFeb.reduce((s, k) => s + nilaiPlusDenda(k), 0);
cek(
  'Feb 2026: 13 kontrak, Nilai Kerja Sama = Rp132.078.542 (nilaiKontrak 125.949.292 + denda 6.129.250)',
  kontrakFeb.length === 13 && nilaiKerjaSamaFeb === 132078542,
  `${kontrakFeb.length} kontrak, Rp${nilaiKerjaSamaFeb.toLocaleString('id-ID')}`,
);
const nilaiPerOfficerFeb: Record<string, number> = {};
for (const op of OPERATOR_PALEMBANG) {
  nilaiPerOfficerFeb[op] = kontrakFeb
    .filter((k) => k.operatorPenutup === op)
    .reduce((s, k) => s + nilaiPlusDenda(k), 0);
}
cek(
  'Feb 2026 per officer (Total Revenue): Ja\'far 29.768.840, Meliyana 7.800.000, Nadya Pratita 55.309.702, Dessi Maya Sari 10.440.000, A. Kadir Kurniawan 28.760.000',
  nilaiPerOfficerFeb["Ja'far"] === 29768840 &&
    nilaiPerOfficerFeb['Meliyana'] === 7800000 &&
    nilaiPerOfficerFeb['Nadya Pratita'] === 55309702 &&
    nilaiPerOfficerFeb['Dessi Maya Sari'] === 10440000 &&
    nilaiPerOfficerFeb['A. Kadir Kurniawan'] === 28760000,
  Object.entries(nilaiPerOfficerFeb)
    .map(([op, v]) => `${op}=${v.toLocaleString('id-ID')}`)
    .join(', '),
);
const jumlahOfficerFeb = Object.values(nilaiPerOfficerFeb).reduce((s, v) => s + v, 0);
const tanpaOperatorFeb = kontrakFeb
  .filter((k) => !k.operatorPenutup)
  .reduce((s, k) => s + nilaiPlusDenda(k), 0);
cek(
  'Feb 2026: nilai officer + tanpa operator = total periode',
  jumlahOfficerFeb + tanpaOperatorFeb === nilaiKerjaSamaFeb,
  `${jumlahOfficerFeb.toLocaleString('id-ID')} + ${tanpaOperatorFeb.toLocaleString('id-ID')} = ${(jumlahOfficerFeb + tanpaOperatorFeb).toLocaleString('id-ID')}`,
);

// --- Komputasi laporan lama + aksi verifikasi tetap ada (logika tidak berubah). ---
['hitungTotalKontrol', 'sisaTagihan', 'dibayarTerverifikasi', 'statusTagihan',
 'kelompokUmurPiutang', 'perKodeAkunDariBaris', 'rekapCocok', 'piutangCocok',
 'sahkanLaporan', 'kunciLaporan'].forEach((nama) => {
  cek(`komputasi/aksi lama '${nama}' tetap ada`, reporting.includes(nama));
});
cek(
  'Verify Report hanya untuk bagian contract + receivables',
  reporting.includes("const adaVerifikasi = bagian === 'contract' || bagian === 'receivables'"),
);
cek(
  'Dashboard ringkasan memakai totalBulanan + kontrol (bukan modul Analytics)',
  reporting.includes('totalBulanan.qty') && reporting.includes('kontrol.nilaiKontrak'),
);

// --- derive.ts: fungsi ranking yang dipakai tetap ada. ---
['kontrakDalamPeriode', 'rankingOperator', 'ringkasanPeriodeRanking'].forEach((nama) => {
  cek(`derive.ts mengekspor '${nama}'`, derive.includes(`export function ${nama}`));
});

if (gagal > 0) {
  console.log(`\n${gagal} asersi GAGAL`);
  process.exit(1);
}
console.log('\nSemua asersi lolos.');
