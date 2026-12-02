// Verifikasi irisan 2 audit panel admin — "Shell & perilaku data"
// (temuan #3, #5, #7, #10, #6, #11, #9, #8 —
// audit-panel-admin-2026-11-25-revalidasi-main.md, daftar aksi 5–12).
// TANPA Firestore.
// - #3: sidebar jadi drawer overlay di bawah `md` (hamburger di header,
//   backdrop, tutup saat memilih menu); lebar tetap hanya untuk `md:` ke
//   atas; desktop tidak berubah.
// - #5: state `memuat` + banner "Memuat data…" + skeleton di App.tsx,
//   diteruskan lewat ModulProps; banner mode-data ditunda sampai
//   pemuatan selesai/gagal; data contoh tidak tampil seolah data nyata.
// - #7: satu input pencarian lokal di tiap modul Tugas, Chat, Meeting
//   (digabung kata kunci global `cari` yang saat ini selalu '');
//   plumbing `cari` TIDAK dihapus.
// - #10: layar awal login tetap Home (PR #59) — yang diperbaiki hanya
//   komentar App.tsx yang masih menyatakan awalnya Dashboard; state
//   awal TIDAK diubah ke 'dashboard'.
// - #6: klaim "Locked snapshot … this version remains saved." dihapus
//   dari Reporting.tsx (Verify/Lock hanya setStatus lokal, tidak ada
//   versi yang disimpan); teks baru jujur (sesi saja, kembali ke Draft).
//   Tombol Lock TIDAK dinonaktifkan — transisi status lokalnya konsisten
//   dengan Verify yang dipertahankan pengguna.
// - #11: baris TabelPermintaanLayanan bisa diklik ke detail
//   (DetailPermintaanLayanan, semua field dari record-nya sendiri) +
//   tombol ubah status lewat action baru ubahStatusPermintaanLayanan
//   (pola sama seperti ubahStatusOrder); tanpa perubahan firestore.rules
//   (ketiga koleksi sudah di allow update operator).
// - #9: pesan kosong Meeting dibedakan (mendatang kosong tapi ada yang
//   lampau / tidak ada pertemuan / tidak ada hasil pencarian) + jumlah
//   hasil ditampilkan; filter default 'mendatang' tetap.
// - #8: ref pada wadah utas Chat + gulir ke bawah setiap kali
//   utas/terpilih berubah; pemisah tanggal saat hari berganti.
// Keluar bukan-nol bila ada asersi gagal.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DATA_NYATA } from '../src/lib/seedNyata';

// Dijalankan dari root repo — berkas dibaca saat runtime, jadi path
// diambil dari cwd, bukan dari lokasi bundle.
const baca = (relatif: string) =>
  readFileSync(join(process.cwd(), relatif), 'utf8');
const app = baca('src/App.tsx');
const store = baca('src/lib/store.ts');
const todo = baca('src/modules/Todo.tsx');
const chat = baca('src/modules/Chat.tsx');
const sales = baca('src/modules/Sales.tsx');
const reporting = baca('src/modules/Reporting.tsx');
const pengajuan = baca('src/modules/Pengajuan.tsx');

let gagal = 0;
const cek = (nama: string, lolos: boolean, detail = '') => {
  console.log(`${lolos ? 'OK' : 'GAGAL'} ${nama}${detail ? `: ${detail}` : ''}`);
  if (!lolos) gagal += 1;
};

// ---------- #3: sidebar drawer di bawah md ----------
cek(
  "App.tsx: hamburger drawer ada (hanya di bawah md, aria-label Buka/Tutup menu)",
  app.includes("aria-label={sidebarSelulerTerbuka ? 'Tutup menu' : 'Buka menu'}") &&
    app.includes('aria-expanded={sidebarSelulerTerbuka}') &&
    app.includes('className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#0d2569] hover:bg-[#2573e2]/10 md:hidden"') &&
    app.includes('Menu,') &&
    app.includes('{sidebarSelulerTerbuka ? <X size={20} /> : <Menu size={20} />}'),
);
cek(
  'App.tsx: state drawer seluler ada (default tertutup)',
  app.includes(
    'const [sidebarSelulerTerbuka, setSidebarSelulerTerbuka] = useState(false);',
  ),
);
cek(
  'App.tsx: aside jadi drawer overlay di bawah md (fixed, geser dari kiri)',
  app.includes('max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:w-60') &&
    app.includes("sidebarSelulerTerbuka\n            ? 'max-md:translate-x-0'\n            : 'max-md:-translate-x-full'") &&
    app.includes('max-md:shadow-xl max-md:transition-transform max-md:duration-300'),
);
cek(
  'App.tsx: backdrop drawer ada (klik menutup, hanya di bawah md)',
  app.includes('className="fixed inset-0 z-30 bg-[#0d2569]/40 md:hidden"') &&
    app.includes('onClick={() => setSidebarSelulerTerbuka(false)}'),
);
cek(
  'App.tsx: memilih menu menutup drawer (nav utama + panel + admin)',
  (app.match(/setSidebarSelulerTerbuka\(false\)/g) ?? []).length >= 4,
);
cek(
  'App.tsx: desktop tidak berubah (aside md:relative, lebar w-60 / w-[72px] tetap)',
  app.includes('md:relative') &&
    app.includes("sidebarCiut ? 'w-[72px]' : 'w-60'") &&
    app.includes('max-md:hidden'),
);

// ---------- #5: state memuat + skeleton/banner ----------
cek(
  'App.tsx: state memuat ada (default false)',
  app.includes('const [memuat, setMemuat] = useState(false);'),
);
cek(
  'App.tsx: pemuatan Firestore menghidupkan memuat + mematikannya di finally',
  app.includes('setMemuat(true);') &&
    app.includes('} finally {\n        if (!batal) setMemuat(false);\n      }'),
);
cek(
  "App.tsx: banner 'Memuat data…' tampil selama memuat",
  app.includes('<strong>Memuat data…</strong>'),
);
cek(
  'App.tsx: banner mode-data ditunda sampai pemuatan selesai/gagal',
  app.includes("{!memuat && modeData !== 'firestore' && (") &&
    !app.includes("\n          {modeData !== 'firestore' && ("),
);
cek(
  'App.tsx: skeleton gantikan konten modul selama memuat (animate-pulse + role status)',
  app.includes('{memuat ? (') &&
    app.includes('role="status"') &&
    app.includes('aria-label="Memuat data"') &&
    app.includes('animate-pulse rounded bg-[#2573e2]/10'),
);
cek(
  'store.ts: ModulProps membawa flag memuat',
  store.includes('memuat: boolean;'),
);
cek(
  'App.tsx: propsModul meneruskan memuat ke modul',
  app.includes('cari,\n    memuat,'),
);
cek(
  'Pengajuan.tsx: memuat diteruskan ke AntreanPortalKlien',
  pengajuan.includes(
    '<AntreanPortalKlien data={data} user={user} actions={actions} cari={cari} memuat={memuat} />',
  ),
);

// ---------- #7: pencarian lokal Tugas / Chat / Meeting ----------
cek(
  'Todo.tsx: input pencarian lokal ada (Cari tugas)',
  todo.includes("const [pencarian, setPencarian] = useState('');") &&
    todo.includes('aria-label="Cari tugas"') &&
    todo.includes('placeholder="Cari tugas…"'),
);
cek(
  'Todo.tsx: pencarian lokal digabung kata kunci global',
  todo.includes('`${cari} ${pencarian}`.trim().toLowerCase()'),
);
cek(
  'Chat.tsx: input pencarian lokal ada (Cari percakapan)',
  chat.includes("const [pencarian, setPencarian] = useState('');") &&
    chat.includes('aria-label="Cari percakapan"') &&
    chat.includes('placeholder="Cari percakapan…"'),
);
cek(
  'Chat.tsx: pencarian lokal digabung kata kunci global',
  chat.includes('`${cari} ${pencarian}`.trim().toLowerCase()'),
);
cek(
  'Sales.tsx: TabMeeting punya input pencarian lokal (Cari pertemuan)',
  sales.includes('aria-label="Cari pertemuan"') &&
    sales.includes('placeholder="Agenda, prospek, klien…"') &&
    sales.includes('<Label>Cari pertemuan</Label>'),
);
cek(
  "Sales.tsx: pencarian lokal TabMeeting digabung kata kunci global (bukan TabProspek/TabOrder)",
  sales.includes(
    "  /** Pencarian lokal panel (temuan #7) digabung kata kunci global. */\n  const kataKunci = `${cari} ${pencarian}`.trim().toLowerCase();\n  const meetingTersaring = data.meeting",
  ),
);
cek(
  "App.tsx: plumbing `cari` dipertahankan (bukan dihapus)",
  app.includes("const [cari] = useState('');") &&
    app.includes('cari,\n    memuat,'),
);

// ---------- #10: komentar layar awal (bukan state awal) ----------
// Ekor asersi diperbarui 02/12/2026 (pindah seksi Laporan ke sub-nav):
// "Dashboard hanya sub-item" tidak lagi akurat — modul Analytics tidak
// lagi tercantum sebagai item panel; yang dijaga tetap awal login Home.
cek(
  'App.tsx: komentar Dashboard diperbarui — awal login adalah Home (PR #59), BUKAN Dashboard',
  app.includes('tampilan awal saat login adalah Home (kosong, PR #59,') &&
    app.includes('16/11/2026) — BUKAN Dashboard.') &&
    !app.includes('tampilan awal saat login tetap Dashboard.'),
);
cek(
  "App.tsx: state awal TETAP 'home' (tidak diubah ke 'dashboard')",
  app.includes("useState<ModuleId>('home')") &&
    !app.includes("useState<ModuleId>('dashboard')"),
);

// ---------- #6: klaim snapshot Reporting dihapus ----------
cek(
  'Reporting.tsx: klaim "this version remains saved" sudah tidak ada',
  !reporting.includes('this version remains saved') &&
    !reporting.includes('create a new version') &&
    !reporting.includes('Locked snapshot for submission'),
);
cek(
  'Reporting.tsx: teks baru jujur — tidak ada salinan yang disimpan, kembali ke Draft',
  reporting.includes('tidak ada salinan yang disimpan') &&
    reporting.includes('kembali ke Draft') &&
    reporting.includes('hanya berlaku pada sesi ini'),
);
cek(
  'Reporting.tsx: Verify/Lock tetap transisi status lokal (bukan penyimpanan nyata)',
  reporting.includes("const sahkanLaporan = () => {\n    setStatus('Diverifikasi');") &&
    reporting.includes("const kunciLaporan = () => {\n    setStatus('Terkunci');") &&
    !reporting.includes('simpanKeFirestore'),
);

// ---------- #11: detail + ubah status permintaan layanan ----------
cek(
  'Sales.tsx: DetailPermintaanLayanan ada (tampilkan semua field record)',
  sales.includes('function DetailPermintaanLayanan({') &&
    sales.includes('{permintaan.id} — {permintaan.namaKlien}') &&
    sales.includes('{permintaan.institusi}') &&
    sales.includes('{permintaan.layanan}') &&
    sales.includes('{formatTanggal(permintaan.tanggalPermintaan)}') &&
    sales.includes('{permintaan.keperluan}') &&
    sales.includes('{permintaan.kontak}') &&
    sales.includes('{permintaan.email}') &&
    sales.includes('{permintaan.jumlahPeserta} peserta') &&
    sales.includes('<StatusBadge status={labelStatusPermintaan(permintaan.status)} />'),
);
cek(
  'Sales.tsx: statusPermintaanBerikutnya memetakan transisi yang sah',
  sales.includes("case 'Baru':\n      return ['Diproses', 'Ditolak'];") &&
    sales.includes("case 'Diproses':\n      return ['Selesai', 'Ditolak'];"),
);
cek(
  'Sales.tsx: detail permintaan punya tombol ubah status (gate kelolaOrder)',
  sales.includes(
    'const ubahStatus = (status: StatusPermintaan) => {\n    const hasil = actions.ubahStatusPermintaanLayanan(',
  ) &&
    sales.includes("s === 'Diproses'\n                    ? 'Proses permintaan'") &&
    sales.includes("s === 'Selesai'\n                      ? 'Tandai selesai'") &&
    sales.includes("statusPermintaanBerikutnya(permintaan.status).map((s) => ("),
);
cek(
  'Sales.tsx: baris TabelPermintaanLayanan bisa diklik ke detail',
  sales.includes('<Baris key={r.id} onClick={() => onPilih(r.id)}>') &&
    sales.includes('onPilih: (id: string) => void;'),
);
cek(
  'Sales.tsx: kelima tabel layanan meneruskan onPilih ke detail',
  (sales.match(/onPilih=\{pilihPermintaan\('/g) ?? []).length === 5,
);
cek(
  'store.ts: action ubahStatusPermintaanLayanan ada (3 koleksi)',
  store.includes('ubahStatusPermintaanLayanan: (') &&
    store.includes(
      "koleksi: 'venueBookOrder' | 'spaceRentOrder' | 'partnershipRequest',",
    ) &&
    store.includes('permintaan: PermintaanLayanan,') &&
    store.includes('status: StatusPermintaan,'),
);
cek(
  'App.tsx: ubahStatusPermintaanLayanan diimplementasi (validasi + simpan + audit)',
  app.includes(
    'ubahStatusPermintaanLayanan: (koleksi, permintaan, status) => {',
  ) &&
    app.includes("Baru: ['Diproses', 'Ditolak'],") &&
    app.includes("Diproses: ['Selesai', 'Ditolak'],") &&
    app.includes(
      'simpanKeFirestore(koleksi, permintaan.id, { ...permintaan, status });',
    ) &&
    app.includes("'Status permintaan diubah',"),
);

// ---------- #9: pesan kosong Meeting dibedakan + jumlah hasil ----------
cek(
  "Sales.tsx: filter default TabMeeting TETAP 'mendatang'",
  sales.includes(
    "const [filterWaktu, setFilterWaktu] = useState<'mendatang' | 'semua'>(\n    'mendatang',\n  );",
  ),
);
cek(
  'Sales.tsx: jumlah rapat lampau dihitung dari tanggal < hari ini',
  sales.includes(
    'const jumlahLampau = data.meeting.filter((m) => m.tanggal < hariIni).length;',
  ),
);
cek(
  'Sales.tsx: pesan kosong dibedakan — rapat lampau tersembunyi disebut jumlahnya',
  sales.includes(
    '`Belum ada rapat mendatang — ${jumlahLampau} rapat lampau tersembunyi, pilih Semua untuk melihatnya.`',
  ) &&
    sales.includes("'Belum ada rapat mendatang.'") &&
    sales.includes("'Belum ada pertemuan.'") &&
    sales.includes('<PesanKosong teks={teksKosongMeeting} />'),
);
cek(
  'Sales.tsx: jumlah hasil ditampilkan di atas tabel Meeting',
  sales.includes(
    'Menampilkan {meetingTersaring.length} dari {data.meeting.length}',
  ),
);
cek(
  '#9 perilaku: kedua meeting seed lampau per 25/11/2026 → pesan tersembunyi berbunyi 2 rapat',
  (() => {
    const hariIni = '2026-11-25';
    const jumlahLampau = DATA_NYATA.meeting.filter(
      (m) => m.tanggal < hariIni,
    ).length;
    const jumlahMendatang = DATA_NYATA.meeting.filter(
      (m) => m.tanggal >= hariIni,
    ).length;
    return jumlahLampau === 2 && jumlahMendatang === 0;
  })(),
  `${DATA_NYATA.meeting.length} meeting seed`,
);

// ---------- #8: auto-scroll + pemisah tanggal Chat ----------
cek(
  'Chat.tsx: ref wadah utas ada dan dipasang pada kontainer pesan',
  chat.includes('const refWadahUtas = useRef<HTMLDivElement | null>(null);') &&
    chat.includes('ref={refWadahUtas}'),
);
cek(
  'Chat.tsx: efek gulir ke bawah saat utas/terpilih berubah',
  chat.includes('wadah.scrollTop = wadah.scrollHeight;') &&
    chat.includes('}, [terpilih, utas.length, utas[utas.length - 1]?.id]);'),
);
cek(
  'Chat.tsx: pemisah tanggal saat hari berganti (gantiHari + formatTanggal)',
  chat.includes(
    'const gantiHari =\n                      i === 0 ||\n                      utas[i - 1].tanggal.slice(0, 10) !== tanggalPesan;',
  ) &&
    chat.includes('utas.map((p, i) => {') &&
    chat.includes('formatTanggal(tanggalPesan)') &&
    chat.includes("? 'Hari ini'"),
);
cek(
  'Chat.tsx: Fragment dipakai untuk pemisah + gelembung pesan',
  chat.includes(
    'import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent }',
  ) &&
    chat.includes('<Fragment key={p.id}>'),
);

if (gagal > 0) {
  console.error(`\n${gagal} asersi GAGAL.`);
  process.exitCode = 1;
} else {
  console.log('\nSemua asersi irisan 2 shell & perilaku data lolos.');
}
