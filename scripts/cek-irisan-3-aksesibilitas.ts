// Verifikasi irisan 3 audit aksesibilitas keyboard (temuan #12, #13, #16,
// #17, #32, #49/#58, #79 — audit-panel-admin-2026-11-25-revalidasi-main.md)
// — TANPA Firestore.
// - #12: Baris yang bisa diklik bisa diakses keyboard (tabIndex + onKeyDown
//   Enter/Space + aria-selected), diperbaiki di ui.tsx, bukan per modul.
// - #13: gaya focus-visible di TombolUtama, TombolSekunder, tombol TabBar,
//   inputClass (dan inputTodo di Todo); aria-selected pada tab aktif.
// - #16: tiap form dibungkus <form onSubmit={e => {e.preventDefault();
//   simpan();}}> dan tombol utama type="submit" (Sales 7, Marketing 1,
//   Pengajuan 1, Service 3, Deals 2, MasterPage 2, Revenue 2, Todo 3).
//   Tombol Batal tetap type="button". Handler Enter lama yang menduplikasi
//   submit dihapus (Todo: judul, sub-tugas, komentar).
// - #17: Label/LabelTodo menerima prop htmlFor; tiap label yang diikuti
//   kontrol mendapat htmlFor + id unik per file (148 pasangan); tiap nilai
//   htmlFor harus punya id yang cocok di file yang sama. Label tanpa kontrol
//   (tombol rating, badge, teks tampil, dropdown Perwakilan RRI) sengaja
//   dibiarkan.
// - #32: TabBar role="tablist", tombol role="tab" + aria-selected.
// - #49/#58: dropdown Perwakilan RRI punya aria-expanded/aria-haspopup dan
//   menutup saat klik di luar / Esc (useRef + useEffect di Sales.tsx).
// - #79 (UNCHECKABLE di audit, TERKONFIRMASI di main c9cabee7): tombol
//   buka-tutup FAQ di Service.tsx tanpa aria-expanded — diperbaiki.
// Keluar bukan-nol bila ada asersi gagal.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Dijalankan dari root repo — berkas dibaca saat runtime, jadi path
// diambil dari cwd, bukan dari lokasi bundle.
const baca = (relatif: string) =>
  readFileSync(join(process.cwd(), relatif), 'utf8');
const ui = baca('src/components/ui.tsx');
const sales = baca('src/modules/Sales.tsx');
const marketing = baca('src/modules/Marketing.tsx');
const pengajuan = baca('src/modules/Pengajuan.tsx');
const revenue = baca('src/modules/Revenue.tsx');
const service = baca('src/modules/Service.tsx');
const todo = baca('src/modules/Todo.tsx');
const master = baca('src/modules/MasterPage.tsx');
const deals = baca('src/modules/Deals.tsx');
const kerjasama = baca('src/modules/KerjaSama.tsx');
const ajukan = baca('src/modules/Ajukan.tsx');
const reporting = baca('src/modules/Reporting.tsx');

let gagal = 0;
const cek = (nama: string, lolos: boolean) => {
  if (lolos) {
    console.log(`OK ${nama}`);
  } else {
    gagal += 1;
    console.log(`GAGAL ${nama}`);
  }
};
const hitung = (teks: string, pola: RegExp) =>
  (teks.match(pola) ?? []).length;

// --- #12: Baris bisa diklik bisa diakses keyboard (ui.tsx) ---
cek(
  'Baris: tabIndex={0} hanya bila ada onClick',
  ui.includes('tabIndex={onClick ? 0 : undefined}'),
);
cek(
  'Baris: onKeyDown Enter/Space memicu onClick',
  ui.includes("if (e.key === 'Enter' || e.key === ' ')") &&
    ui.includes('onClick();'),
);
cek(
  'Baris: aria-selected hanya bila ada onClick',
  ui.includes('aria-selected={onClick ? false : undefined}'),
);
cek(
  'Baris: outline focus-visible pada baris yang bisa diklik',
  ui.includes('focus-visible:outline-2 focus-visible:outline-[#0d2569]'),
);

// --- #13: gaya focus-visible ---
const FOKUS =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0d2569]';
cek('TombolUtama: focus-visible', ui.includes(FOKUS));
cek(
  'TombolSekunder: focus-visible + prop type',
  ui.includes(FOKUS) && ui.includes("type?: 'button' | 'submit'"),
);
cek(
  'TabBar: tombol punya focus-visible',
  ui.includes('focus-visible:outline-2 focus-visible:outline-offset-2'),
);
cek(
  'inputClass: focus-visible',
  ui.includes('focus-visible:outline-2 focus-visible:outline-[#0d2569]'),
);
cek(
  'inputTodo: focus-visible (Todo)',
  todo.includes('focus-visible:outline-2 focus-visible:outline-[#0D2569]'),
);

// --- #32 + #13: TabBar semantik ---
cek('TabBar: pembungkus role="tablist"', ui.includes('role="tablist"'));
cek(
  'TabBar: tombol role="tab" + aria-selected',
  ui.includes('role="tab"') && ui.includes('aria-selected={t.id === aktif}'),
);

// --- #17: Label menerima htmlFor ---
cek(
  'Label (ui.tsx): prop htmlFor',
  ui.includes('htmlFor?: string') && ui.includes('<label\n      htmlFor={htmlFor}'),
);
cek(
  'LabelTodo (Todo.tsx): prop htmlFor',
  todo.includes('htmlFor?: string') &&
    todo.includes('<label\n      htmlFor={htmlFor}'),
);

// --- #17: 148 pasangan htmlFor/id, dan tiap htmlFor punya id yang cocok ---
const PASANGAN: [string, string, number][] = [
  ['Sales.tsx', sales, 39],
  ['Marketing.tsx', marketing, 6],
  ['Pengajuan.tsx', pengajuan, 10],
  ['Revenue.tsx', revenue, 8],
  ['Service.tsx', service, 17],
  ['Deals.tsx', deals, 32],
  ['KerjaSama.tsx', kerjasama, 1],
  ['Ajukan.tsx', ajukan, 8],
  ['Reporting.tsx', reporting, 1],
  ['Todo.tsx', todo, 15],
  ['MasterPage.tsx', master, 11],
];
for (const [nama, teks, jumlah] of PASANGAN) {
  const htmlFors = [...teks.matchAll(/htmlFor="([^"]+)"/g)].map((m) => m[1]);
  const ids = new Set([...teks.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]));
  cek(
    `${nama}: tepat ${jumlah} htmlFor (baru, dari pasangan label)`,
    htmlFors.length === jumlah,
  );
  const tanpaId = htmlFors.filter((h) => !ids.has(h));
  cek(
    `${nama}: semua htmlFor punya id yang cocok`,
    tanpaId.length === 0,
  );
  const duplikat = htmlFors.filter((h, i) => htmlFors.indexOf(h) !== i);
  cek(`${nama}: tidak ada id duplikat`, duplikat.length === 0);
}

// --- #16: tiap form dibungkus <form onSubmit> + tombol utama type="submit" ---
const FORM: [string, string, number][] = [
  ['Sales.tsx', sales, 7],
  ['Marketing.tsx', marketing, 1],
  ['Pengajuan.tsx', pengajuan, 1],
  ['Service.tsx', service, 3],
  ['Deals.tsx', deals, 2],
  ['MasterPage.tsx', master, 2],
  ['Revenue.tsx', revenue, 2],
  ['Todo.tsx', todo, 3],
];
for (const [nama, teks, jumlah] of FORM) {
  cek(
    `${nama}: tepat ${jumlah} <form onSubmit`,
    hitung(teks, /<form\n\s+onSubmit/g) === jumlah,
  );
  cek(
    `${nama}: tepat ${jumlah} type="submit"`,
    hitung(teks, /type="submit"/g) === jumlah,
  );
}
cek(
  'tidak ada lagi TombolUtama onClick={simpan}',
  !sales.includes('<TombolUtama onClick={simpan}>') &&
    !marketing.includes('<TombolUtama onClick={simpan}>') &&
    !pengajuan.includes('<TombolUtama onClick={simpan}>') &&
    !service.includes('<TombolUtama onClick={simpan}>') &&
    !deals.includes('<TombolUtama onClick={simpan}>'),
);
cek(
  'Sales: pindahTahap + tambahTindakLanjut + pindah jadi submit',
  sales.includes('<TombolUtama type="submit">Ubah tahap</TombolUtama>') &&
    sales.includes('<TombolUtama type="submit">\n              Simpan tindak lanjut') &&
    sales.includes('<TombolSekunder type="submit">Ubah tahap</TombolSekunder>'),
);
cek(
  'MasterPage: tanganiUndang + tanganiBuat jadi submit (disabled dipertahankan)',
  master.includes('<TombolUtama type="submit" disabled={proses || !onUndangKlien}>') &&
    master.includes('<TombolUtama type="submit" disabled={proses || !onBuatAkunInternal}>'),
);
cek(
  'Todo: handler Enter lama yang menduplikasi submit sudah dihapus',
  !todo.includes("if (e.key === 'Enter') simpan()") &&
    !todo.includes("if (e.key === 'Enter') tambahSub()") &&
    !todo.includes("if (e.key === 'Enter') tambahKomentar()"),
);
cek(
  'Todo: QuickAdd + sub-tugas + komentar memakai onSubmit preventDefault',
  hitung(todo, /onSubmit=\{\(e\) => \{\n\s+e\.preventDefault\(\);/g) === 3,
);

// --- #49/#58: dropdown Perwakilan RRI ---
cek(
  'Sales: tombol dropdown punya aria-expanded + aria-haspopup',
  sales.includes('aria-expanded={tampilOpsiRri}') &&
    sales.includes('aria-haspopup="listbox"'),
);
cek(
  'Sales: useRef + useEffect menutup dropdown saat klik di luar / Esc',
  sales.includes('const refOpsiRri = useRef<HTMLDivElement>(null)') &&
    sales.includes("document.addEventListener('mousedown', tutupLuar)") &&
    sales.includes("if (e.key === 'Escape') setTampilOpsiRri(false)"),
);
cek(
  'Sales: pembungkus dropdown memakai ref',
  sales.includes('<div className="relative" ref={refOpsiRri}>'),
);

// --- #79: FAQ tanpa aria-expanded (terkonfirmasi di main) ---
cek(
  'Service: tombol buka-tutup FAQ punya aria-expanded',
  service.includes('aria-expanded={terbukaId === f.id}'),
);

if (gagal > 0) {
  console.log(`\n${gagal} asersi GAGAL.`);
  process.exit(1);
}
console.log('\nSemua asersi irisan 3 aksesibilitas keyboard lolos.');
