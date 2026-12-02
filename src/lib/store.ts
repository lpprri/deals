// Aksi store — diimplementasikan App.tsx, dipakai semua modul Fase A.
// Setiap aksi yang mengubah data sensitif juga menulis entri audit
// (PRD Bab 10). Modul tidak pernah mengubah `data` langsung.

import type {
  Advertisement,
  AppData,
  ArtikelKB,
  Denda,
  DokumenItem,
  Event,
  JenisPengajuanKlien,
  Klien,
  Kontrak,
  Meeting,
  Order,
  Pembayaran,
  Pengajuan,
  PengajuanKlien,
  PermintaanLayanan,
  PrioritasTugas,
  Prospect,
  Quotation,
  StatusDokumen,
  StatusOrder,
  StatusPermintaan,
  StatusQuotation,
  StatusTask,
  StatusTiket,
  TahapPengajuan,
  TahapPipeline,
  Task,
  Tiket,
  UmpanBalik,
} from './types';
import type { DummyUser } from './dummyUsers';

export interface PembayaranInput {
  tagihanId: string;
  tanggalBayar: string;
  jumlah: number;
  metode: string;
  buktiSetor?: string;
  penyetor: string;
}

export interface KlienInput {
  nama: string;
  jenis: string;
  alamat: string;
  kontakNama: string;
  kontakJabatan: string;
  telepon: string;
  email: string;
  npwp?: string;
  catatan?: string;
}

export interface LayananInput {
  kategori: string;
  satuan: string;
  tarif: number;
  jumlah: number;
  programa?: string;
}

export interface KontrakInput {
  nomorPks: string;
  klienId: string;
  kategoriLayanan: string;
  programa?: string;
  /** Tanggal kontrak ditandatangani (Q-09) — opsional; kosong = fallback tanggalMulai. */
  tanggalTandaTangan?: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  penanggungJawab: string;
  /** Operator penutup (Q-09) — opsional; kosong = diisi nama operator yang login. */
  operatorPenutup?: string;
  catatan?: string;
  layanan: LayananInput[];
}

export interface PengajuanInput {
  jenis: 'Kerja Sama Baru' | 'Sewa Baru';
  pemohon: string;
  tanggalMasuk: string;
  kebutuhan: string;
  penanggungJawab: string;
  nilaiPerkiraan?: number;
}

export interface PengajuanPublikInput {
  namaPemohon: string;
  namaInstitusi: string;
  kontakEmail: string;
  kontakTelepon?: string;
  jenis: JenisPengajuanKlien;
  judul: string;
  uraian: string;
  nilaiPerkiraan?: number;
}

/**
 * Input permintaan free call dari kartu booking landing (PR
 * landing-booking-ke-meeting, 2026-11-17): pengunjung memilih tanggal +
 * jam (slot basis WIB) lalu mengisi form singkat. Jam disimpan WIB —
 * zona tampilan yang dipilih pengunjung hanya memengaruhi tampilan jam
 * di kartu, bukan jam meeting yang tersimpan.
 */
export interface BookingPublikInput {
  /** Tanggal slot, 'yyyy-mm-dd'. */
  tanggal: string;
  /** Jam mulai slot basis WIB, 'HH:mm' (24 jam). */
  jam: string;
  /** Nama pengunjung (Contact Person / Client Representative). */
  nama: string;
  /** Perusahaan/institusi pengunjung (opsional). */
  perusahaan?: string;
  /** Kontak pengunjung (WA/telepon). */
  kontak: string;
  /** Email pengunjung — kanal kirim link Google Meet (wajib). */
  email: string;
  /** Topik/agenda yang ingin dibahas. */
  topik: string;
}

/**
 * Input permintaan booking venue dari halaman publik "Book a Venue"
 * (2026-11-21): pengunjung memilih venue + tanggal lalu menyampaikan
 * occasion/keperluan. Ditulis sebagai PermintaanLayanan (koleksi
 * 'venueBookOrder', id 'VBR-…').
 */
export interface PermintaanVenuePublikInput {
  /** Nama venue yang dipilih, mis. 'Auditorium'. */
  venue: string;
  /** Tanggal booking, 'yyyy-mm-dd'. */
  tanggal: string;
  /** Tanggal selesai (CHECK-OUT), 'yyyy-mm-dd' — opsional, hanya bila
      berbeda dari tanggal (booking multi-hari). */
  tanggalSelesai?: string;
  /** Occasion/keperluan penggunaan venue. */
  keperluan: string;
  /** Nama pengunjung. */
  nama: string;
  /** Kontak pengunjung (WA/telepon). */
  kontak: string;
  /** Email pengunjung. */
  email: string;
  /** Jumlah peserta — dari stepper Who / form booking (opsional). */
  jumlahPeserta?: number;
}

/**
 * Input inquiry lahan dari halaman publik "Rent a Space" (2026-11-21):
 * pengunjung memilih lahan lalu mengirim inquiry. Ditulis sebagai
 * PermintaanLayanan (koleksi 'spaceRentOrder', id 'SRR-…').
 */
export interface PermintaanSpacePublikInput {
  /** Nama lahan yang dipilih, mis. 'Open Land — Kenten'. */
  space: string;
  /** Nama pengunjung. */
  nama: string;
  /** Kontak pengunjung (WA/telepon). */
  kontak: string;
  /** Email pengunjung. */
  email: string;
  /** Pesan inquiry (opsional). */
  pesan?: string;
}

/**
 * Input pendaftaran dari halaman publik "Get a Journalism Training"
 * (2026-11-21): pengunjung memilih Scheduled Course lalu mendaftar
 * sebagai peserta. Ditulis sebagai PermintaanLayanan (koleksi
 * 'trainingOrder', id 'TRN-…').
 */
export interface PermintaanTrainingPublikInput {
  /** Judul course yang dipilih. */
  course: string;
  /** Tanggal jadwal course yang dipilih, 'yyyy-mm-dd'. */
  tanggalCourse: string;
  /** Nama pengunjung. */
  nama: string;
  /** Email pengunjung. */
  email: string;
  /** Telepon pengunjung. */
  telepon: string;
}

export interface PermintaanPartnershipPublikInput {
  /** Nama pemohon. */
  nama: string;
  /** Institusi/organisasi pemohon. */
  institusi: string;
  /** Email pemohon. */
  email: string;
  /** Jenis kemitraan: Media Partner / Join Our Event / MoU / Event Support / Other. */
  jenisKemitraan: string;
  /** Pesan pengajuan kemitraan. */
  pesan: string;
}

export interface DendaInput {
  tagihanId: string;
  dasar: string;
  jumlah: number;
}

// --- Input Fase B (PRD Bab 6.12, 7.2, 7.3, 7.7) ---

export interface ProspectInput {
  namaInstansi: string;
  kontakNama: string;
  kontakJabatan?: string;
  telepon: string;
  email?: string;
  sumber: string;
  layananDiminati: string;
  penanggungJawab: string;
  tanggalTindakLanjut?: string;
  nilaiPerkiraan: number;
  catatan?: string;
  pengajuanId?: string;
}

export interface QuotationLayananInput {
  kategori: string;
  satuan: string;
  /**
   * Tarif penawaran per satuan, diisi operator di form (master kategori
   * layanan Fase A tidak memuat tarif — sama seperti tarif layanan pada
   * form kontrak Fase A). Disimpan sebagai snapshot di quotation dan
   * tidak berubah bila master berubah.
   */
  tarif: number;
  jumlah: number;
  programa?: string;
}

export interface QuotationInput {
  prospectId: string;
  berlakuSampai: string;
  catatan?: string;
  layanan: QuotationLayananInput[];
}

export interface OrderInput {
  quotationId: string;
  catatan?: string;
}

export interface MeetingInput {
  tanggal: string;
  jam: string;
  prospectId?: string;
  klienId?: string;
  agenda: string;
  hasil?: string;
  /** Nama-nama klien yang ditemui (kolom Client Representative). */
  clientRepresentatives: string[];
  contactPersonNama: string;
  contactPersonTelepon: string;
  /** Email Contact Person (opsional di form operator; wajib dari form booking publik). */
  contactPersonEmail?: string;
  /** Petugas Layanan & Pengembangan Usaha yang hadir (minimal 1). */
  rriRepresentatives: string[];
  alamatKlien: string;
}

export interface EventInput {
  nama: string;
  tanggal: string;
  penyelenggara: string;
  biaya: number;
  hasil?: string;
  prospectId?: string;
}

export interface AdvertisementInput {
  nama: string;
  media: string;
  periodeMulai: string;
  periodeSelesai: string;
  biaya: number;
  hasil?: string;
}

export interface TaskInput {
  pemilik: string;
  /** Nama operator yang membuat tugas (dicatat otomatis dari user login). */
  dibuatOleh?: string;
  judul: string;
  tenggat: string;
  terkaitId?: string;
  terkaitLabel?: string;
  /** Bidang ala Todoist (opsional; default Proyek=Kotak Masuk, Tanggal=Hari Ini di Quick Add). */
  deskripsi?: string;
  proyek?: string;
  bagian?: string;
  prioritas?: PrioritasTugas;
  label?: string[];
  pengulangan?: string;
  pengingat?: string;
}

/** Perubahan field tugas lewat dialog detail (bukan status — status hanya
 * lewat ubahStatusTask; bukan id/satker). */
export type TaskPatch = Partial<
  Omit<Task, 'id' | 'status' | 'satker'>
>;

export interface DisposisiInput {
  pemberiDisposisi: string;
  penerima: string;
  judul: string;
  instruksi: string;
  tenggat: string;
  terkaitId?: string;
  terkaitLabel?: string;
}

// --- Input Fase C — Service (PRD Bab 7.8; Q-12) ---

export interface TiketInput {
  kategori: string;
  judul: string;
  isi: string;
}

export interface UmpanBalikInput {
  kontrakId: string;
  /** Skor 1–5 per pertanyaan (MASTER_PERTANYAAN_SURVEI), urutan bebas. */
  jawaban: { pertanyaan: string; skor: number }[];
  komentar?: string;
}

export interface ArtikelKBInput {
  judul: string;
  nomor?: string;
  kategori?: string;
  tanggalBerlaku?: string;
  ringkasan: string;
  isi?: string;
  tautan?: string;
}

// --- Input Fase C — Chat antar operator 1-to-1 (PR #45) ---

export interface PesanInput {
  /** Kunci alamat penerima (email Auth asli atau kunci internal turunan nama). */
  penerimaEmail: string;
  isi: string;
}

export interface StoreActions {
  tambahKlien: (input: KlienInput) => string | null;
  tambahKontrak: (input: KontrakInput) => string | null;
  /**
   * Ubah atribusi kontrak (Q-09; keputusan 2026-11-15): operator penutup
   * dan/atau tanggal tanda tangan. Dipakai untuk menugaskan operator ke
   * kontrak impor yang belum punya operatorPenutup. Kontrak lain tidak
   * berubah; perubahan tercatat di audit.
   */
  ubahAtribusiKontrak: (
    kontrak: Kontrak,
    input: { operatorPenutup?: string; tanggalTandaTangan?: string },
  ) => string | null;
  /**
   * Atribusi massal acak (keputusan pengguna 2026-11-15): distribusikan
   * operator Palembang secara acak (deterministik, pembagian merata) ke
   * SEMUA kontrak yang belum punya operatorPenutup; tanggal tanda tangan
   * diisi tanggal mulai bila masih kosong. Kontrak yang sudah punya
   * operator TIDAK diubah. Satu entri audit merangkum aksi ini.
   * Mengembalikan ringkasan hasil, atau null bila tidak ada kontrak
   * tanpa operator.
   */
  terapkanAtribusiAcak: () => {
    diterapkan: number;
    perOperator: { operator: string; jumlah: number; nilai: number }[];
  } | null;
  catatPembayaran: (input: PembayaranInput) => string | null;
  verifikasiPembayaran: (id: string) => void;
  tambahDenda: (input: DendaInput) => string | null;
  ubahStatusDokumen: (dokumen: DokumenItem, status: StatusDokumen) => void;
  tambahPengajuan: (input: PengajuanInput) => string | null;
  ubahTahapPengajuan: (pengajuan: Pengajuan, tahap: TahapPengajuan, alasan?: string) => void;
  konversiPengajuan: (pengajuan: Pengajuan) => string | null;
  // Fase C — Form submission publik (REVISI KOREKSI 2026-11-15: klien
  // TIDAK punya akun/login; submission berasal dari form publik tanpa
  // akun, status awal 'Menunggu'). Approval Operator TIDAK membuat
  // entitas order kedua: submission yang disetujui menjadi Prospect baru
  // lewat alur Sales yang sudah ada (prospect → quotation → order →
  // kontrak); submission menautkannya lewat `prospectId`.
  /**
   * Operator menyetujui submission: status 'Disetujui' + Prospect baru
   * (tahap 'Prospek Baru', sumber 'Pengajuan') + tautan `prospectId`.
   * Bila submission berasal dari calon klien yang belum tercatat
   * (klienId kosong), dibuatkan Klien baru dari data submission.
   */
  setujuiPengajuanKlien: (
    submission: PengajuanKlien,
    catatan?: string,
  ) => string | null;
  /** Operator menolak submission: status 'Ditolak', catatan wajib, audit tercatat. */
  tolakPengajuanKlien: (submission: PengajuanKlien, catatan: string) => string | null;
  // Fase B — Sales (PRD Bab 7.3, 9.5).
  tambahProspect: (input: ProspectInput) => string | null;
  /** Pindah tahap pipeline dengan catatan tindak lanjut (dicatat di audit + riwayat prospek). */
  ubahTahapProspect: (prospect: Prospect, tahap: TahapPipeline, catatan: string) => string | null;
  tambahTindakLanjut: (prospect: Prospect, catatan: string, tanggal?: string) => void;
  tambahQuotation: (input: QuotationInput) => string | null;
  ubahStatusQuotation: (quotation: Quotation, status: StatusQuotation) => string | null;
  tambahOrder: (input: OrderInput) => string | null;
  ubahStatusOrder: (order: Order, status: StatusOrder) => string | null;
  /** Ubah status permintaan layanan publik (venue/space/partnership —
   * temuan #11 audit 25/11/2026): dipakai DetailPermintaanLayanan;
   * pola sama seperti ubahStatusOrder (validasi transisi + simpan
   * Firestore + audit). */
  ubahStatusPermintaanLayanan: (
    koleksi: 'venueBookOrder' | 'spaceRentOrder' | 'partnershipRequest',
    permintaan: PermintaanLayanan,
    status: StatusPermintaan,
  ) => string | null;
  /** Order Selesai -> Kontrak/PKS (Draft) via alur kontrak Fase A; prospek jadi Diterima. */
  konversiOrder: (order: Order) => string | null;
  tambahMeeting: (input: MeetingInput) => string | null;
  /** Ubah meeting yang sudah ada (fitur Update, PR #73) — validasi sama seperti tambah. */
  ubahMeeting: (id: string, input: MeetingInput) => string | null;
  /** Simpan penanda sinkronisasi Google Calendar (id event + waktu sync). */
  tandaiMeetingTersinkron: (id: string, googleEventId: string) => void;
  // Fase B — Marketing (PRD Bab 7.2).
  tambahEvent: (input: EventInput) => string | null;
  tambahAdvertisement: (input: AdvertisementInput) => string | null;
  // Fase B — To-Do List (PRD Bab 7.7, 9.6).
  tambahTask: (input: TaskInput) => string | null;
  ubahStatusTask: (task: Task, status: StatusTask) => void;
  /** Ubah field tugas (dialog detail ala Todoist): judul, deskripsi,
   * proyek/bagian, tenggat, prioritas, label, pengulangan, pengingat,
   * sub-tugas, komentar. Tersimpan ke Firestore seperti tambahTask. */
  ubahTask: (task: Task, patch: TaskPatch) => void;
  /** Duplikat tugas (Menu More actions ala Todoist): salinan baru dengan
   * status Belum Dikerjakan, sub-tugas belum selesai, tanpa komentar. */
  duplikatTask: (task: Task) => void;
  /** Hapus tugas (Menu More actions ala Todoist): hapus dari data lokal
   * dan dokumen Firestore `task` (aturan sudah mengizinkan delete). */
  hapusTask: (task: Task) => void;
  /** Disposisi (Alur F): pemberi menugaskan staf; tersimpan sebagai Task + riwayat. */
  tambahDisposisi: (input: DisposisiInput) => string | null;
  /** Pemberi disposisi menutup tugas yang sudah Selesai. */
  tutupDisposisi: (task: Task) => string | null;
  // Fase C — Service (PRD Bab 7.8; Q-12).
  /** Buat tiket konsultasi Help-Desk ke Direktorat Layanan & Pengembangan Usaha. */
  tambahTiket: (input: TiketInput) => string | null;
  /**
   * Tambah jawaban/tindak lanjut ke tiket. Balasan pertama mengubah status
   * Terbuka -> Dijawab. Tiket Ditutup tidak bisa dibalas (buka kembali dulu).
   */
  tambahBalasanTiket: (tiket: Tiket, isi: string) => string | null;
  /** Ubah status tiket (Terbuka/Dijawab/Ditutup; Ditutup bisa dibuka kembali). */
  ubahStatusTiket: (tiket: Tiket, status: StatusTiket) => void;
  /** Simpan survei kepuasan klien untuk satu kontrak (satu survei per kontrak). */
  tambahUmpanBalik: (input: UmpanBalikInput) => string | null;
  /** Tambah entri Regulasi & SOP ke Knowledge Base (nasional, tanpa satker). */
  tambahArtikelKB: (input: ArtikelKBInput) => string | null;
  /**
   * Tambah artikel regulasi yang belum ada dari daftar kanonis
   * (PR #49, ARTIKEL_REGULASI) — idempotent, tanpa duplikasi.
   * Mengembalikan jumlah yang ditambah dan yang sudah ada.
   */
  seedArtikelKBRegulasi: () => { ditambah: number; sudahAda: number };
  /**
   * Tambah entri FAQ yang belum ada dari daftar kanonis (PR #49,
   * FAQ_REGULASI) — idempotent, tanpa duplikasi.
   */
  seedFaqRegulasi: () => { ditambah: number; sudahAda: number };
  // Fase C — Chat antar operator 1-to-1 (PR #45, 16/11/2026).
  /**
   * Kirim pesan ke satu operator. Pesan TIDAK menulis entri audit:
   * chat bersifat percakapan, bukan transaksi (seperti submission
   * publik yang juga tanpa audit).
   */
  kirimPesan: (input: PesanInput) => string | null;
  /** Tandai semua pesan belum dibaca di satu percakapan sebagai dibaca. */
  tandaiPesanDibaca: (idPercakapan: string) => void;
}

export interface ModulProps {
  data: AppData;
  user: DummyUser;
  actions: StoreActions;
  /** Kata kunci pencarian global dari top bar. */
  cari: string;
  /** Data Firestore sedang dimuat (temuan #5 audit 25/11/2026) — modul
   * boleh menampilkan skeleton sendiri; App sudah menampilkan banner +
   * skeleton selama flag ini true. */
  memuat: boolean;
  /**
   * Klien yang harus terpilih saat menu Clients dibuka dari Detail
   * Kontrak (nama klien bisa diklik, keputusan draft 16/11/2026).
   * Diatur App.tsx; MenuKlien menyelaraskan pilihan lokalnya.
   */
  klienIdTerpilihLuar?: string | null;
  /** Navigasi ke menu Clients dengan klien tertentu terpilih. */
  onNavigasiKlien?: (klienId: string) => void;
  /** Navigasi ke modul lain (dipakai pop-up Cari di panel Tugas). */
  onNavigasiModul?: (modul: string) => void;
}

export type {
  Advertisement,
  AppData,
  ArtikelKB,
  Denda,
  DokumenItem,
  Event,
  Klien,
  Kontrak,
  Meeting,
  Order,
  Pembayaran,
  Pengajuan,
  PengajuanKlien,
  Prospect,
  Quotation,
  Task,
  Tiket,
  UmpanBalik,
};
