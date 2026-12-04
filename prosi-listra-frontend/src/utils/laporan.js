// Bantuan Dashboard & Laporan: rentang waktu, format angka, dan definisi kolom tabel.
// Definisi kolom dipakai bersama oleh tabel di layar dan tabel di PDF (utils/laporanPdf.js),
// jadi isi keduanya tidak bisa berbeda.
import {
  formatJam,
  formatRentang,
  formatTanggal,
  formatWaktuBatal,
  hariIni,
  NAMA_TIPE,
  selisihHari,
  tambahHari,
  teksKecukupan,
  teksTanggalAcara,
} from "./kalender";

export const PRESET_RENTANG = [
  { id: "30-hari", label: "30 hari terakhir" },
  { id: "1-tahun", label: "1 tahun terakhir" },
  { id: "semua", label: "Semua data" },
];

/** { dari, sampai } untuk preset; {} = semua data. Tanggal dihitung dari hari ini menurut jam pengguna. */
export function rentangDariPreset(id, hari = hariIni()) {
  if (id === "30-hari") return { dari: tambahHari(hari, -29), sampai: hari };
  if (id === "1-tahun") return { dari: tambahHari(hari, -364), sampai: hari };
  return {};
}

/** Rentang pilihan sendiri (kolom Dari–Sampai): pesan bila belum bisa dipakai, null bila sah. */
export function cekRentangTanggal({ dari, sampai } = {}) {
  if (!dari || !sampai) return "Isi tanggal awal dan akhir.";
  if (sampai < dari) return "Tanggal akhir tidak boleh sebelum tanggal awal.";
  return null;
}

/** "30 Okt – 28 Nov 2026" atau "Semua data". */
export function labelRentang({ dari, sampai } = {}) {
  return dari && sampai ? formatRentang(dari, sampai) : "Semua data";
}

/** 4.75 -> "4,75 / 5"; null -> "-". */
export function formatRating(nilai) {
  return nilai === null || nilai === undefined ? "-" : `${nilai.toFixed(2).replace(".", ",")} / 5`;
}

export const LABEL_PERAN = {
  admin: "Admin",
  listra: "Kepengurusan",
  humas: "Humas",
  pelatih: "Pelatih",
  anggota: "Anggota",
  alumni: "Alumni",
};

const JENIS_JASA = { tari: "Tari", musik: "Musik" };

<<<<<<< HEAD
/** Nama layanan unik di sebuah event, dipisah koma; "Tanpa layanan" bila tidak ada. */
function daftarJasa(acara) {
  const nama = [...new Set(acara.acara_jasa.filter((r) => r.jasa).map((r) => r.jasa.nama))];
  return nama.length ? nama.join(", ") : "Tanpa layanan";
}

=======
>>>>>>> 668ef60c99d5ee52f55089f301e45ddee43cb5db
// Kolom tabel: { judul, isi(baris) -> teks }, ditambah bila perlu:
// kurang(baris) -> true = angka merah tebal (layar dan PDF);
// tautan(baris) -> alamat = isi sel jadi link (hanya di layar; PDF tetap teks).
export const KOLOM_JASA = [
  { judul: "Layanan", isi: (j) => (j.is_aktif ? j.nama : `${j.nama} (nonaktif)`) },
  { judul: "Jenis", isi: (j) => JENIS_JASA[j.tipe_jasa] ?? j.tipe_jasa },
  { judul: "Dipentaskan", isi: (j) => String(j.dipentaskan) },
  { judul: "Anggota menguasai", isi: (j) => String(j.penguasa), kurang: (j) => j.penguasa < j.min_performer },
  { judul: "Min. performer", isi: (j) => String(j.min_performer) },
];

/** Keterangan di bawah tabel Layanan (layar dan PDF). */
export const KETERANGAN_JASA =
  "Anggota menguasai = anggota aktif yang punya layanan ini di Spesialisasi. Angka merah = kurang dari Min. performer.";

export const KOLOM_ANGGOTA = [
  { judul: "Nama", isi: (a) => a.nama },
  { judul: "Angkatan", isi: (a) => (a.angkatan_unpar ? String(a.angkatan_unpar) : "-") },
  { judul: "Peran", isi: (a) => LABEL_PERAN[a.peran] ?? a.peran },
  { judul: "Status", isi: (a) => (a.is_aktif ? "Aktif" : "Nonaktif") },
];

export const KOLOM_REKAP = [
  { judul: "Tanggal", isi: (a) => (a.tanggal_mulai ? formatRentang(a.tanggal_mulai, a.tanggal_selesai) : "-") },
  { judul: "Event", isi: (a) => a.nama_acara, tautan: (a) => `/internal/kalender/${a.id_acara}` },
  { judul: "Jenis", isi: (a) => NAMA_TIPE[a.tipe_acara] ?? a.tipe_acara },
  { judul: "Klien", isi: (a) => a.nama_klien || "-" },
<<<<<<< HEAD
  { judul: "Layanan", isi: daftarJasa },
  { judul: "Performer", isi: (a) => (a.status === "dibatalkan" ? "-" : teksKecukupan(a.kecukupan ?? {}) ?? "-") },
=======
  // jasa & kecukupan performer sudah dihitung di SQL (backend: SQL_REKAP_EVENT)
  { judul: "Jasa", isi: (a) => a.jasa },
  {
    judul: "Performer",
    isi: (a) =>
      a.status === "dibatalkan" ? "-" : teksKecukupan({ terisi: a.performer_terisi, dibutuhkan: a.performer_dibutuhkan }) ?? "-",
  },
>>>>>>> 668ef60c99d5ee52f55089f301e45ddee43cb5db
  { judul: "Status", isi: (a) => (a.status === "dibatalkan" ? "Dibatalkan" : "Aktif") },
];

/** Baris tabel (teks) dari daftar data, mengikuti definisi kolom. */
export function isiTabel(kolom, data) {
  return data.map((baris) => kolom.map((k) => k.isi(baris)));
}

/** "listra-layanan-2026-10-30_2026-11-28.pdf" / "listra-layanan-semua.pdf" */
export function namaFilePdf(bagian, { dari, sampai } = {}) {
  const nama = bagian === "jasa" ? "layanan" : bagian;
  return dari && sampai ? `listra-${nama}-${dari}_${sampai}.pdf` : `listra-${nama}-semua.pdf`;
}

export function namaFilePdfEvent(idAcara) {
  return `listra-event-${idAcara}.pdf`;
}

/** Baris "label: isi" bagian atas PDF event, sama dengan informasi di halaman Detail Event. */
export function infoEvent(acara) {
  const info = [
    ["Jenis", NAMA_TIPE[acara.tipe_acara] ?? acara.tipe_acara],
    ["Tanggal", teksTanggalAcara(acara)],
    ["Lokasi", acara.lokasi || "-"],
    ["Penanggung Jawab", acara.acara_pj.length ? acara.acara_pj.map((p) => p.nama).join(", ") : "PJ Tidak Spesifik"],
  ];
  if (acara.tipe_acara === "job_external") info.push(["Nama Client", acara.nama_klien || "-"]);
  info.push(["Kecukupan performer", teksKecukupan(acara.kecukupan ?? {}) ?? "Tidak ada layanan yang perlu performer"]);
  if (acara.is_privat) info.push(["Catatan", "Nama disembunyikan di jadwal publik"]);
  if (acara.status === "dibatalkan") {
    const waktu = formatWaktuBatal(acara.cancelled_at);
    info.push(["Status", waktu ? `Dibatalkan pada ${waktu}` : "Dibatalkan"]);
    if (acara.alasan_batal) info.push(["Alasan", acara.alasan_batal]);
  }
  return info;
}

function teksPerformer(r) {
  if (!r.jasa) return "-";
  if (r.is_tidak_spesifik) return "Tidak spesifik: performer tidak dicatat.";
  if (r.acara_performer.length === 0) return "Belum ada performer.";
  return r.acara_performer
    .map((p) => {
      if (!p.id_anggota) return `${p.nama_performer} (non-anggota)`;
      const nama = p.anggota?.nama ?? "";
      return p.anggota?.jabatan ? `${nama} (${p.anggota.jabatan})` : nama;
    })
    .join(", ");
}

/** Hari demi hari untuk PDF event: { judul: "Hari 1 · Sab, 12 Des 2026", baris: [[Jam, Jasa, Performer, Kecukupan]] }. */
export function hariEvent(acara) {
  const perTanggal = new Map();
  for (const r of acara.acara_jasa) perTanggal.set(r.tanggal, [...(perTanggal.get(r.tanggal) ?? []), r]);
  return [...perTanggal.entries()].map(([tanggal, daftar]) => ({
    judul: `Hari ${selisihHari(acara.tanggal_mulai, tanggal) + 1} · ${formatTanggal(tanggal)}`,
    baris: daftar.map((r) => [
      `${formatJam(r.jam_mulai)}–${formatJam(r.jam_selesai)}`,
      r.jasa ? `${r.jasa.nama} (${JENIS_JASA[r.jasa.tipe_jasa] ?? r.jasa.tipe_jasa}${r.jasa.is_aktif ? "" : ", nonaktif"})` : "Tanpa layanan",
      teksPerformer(r),
      r.jasa && !r.is_tidak_spesifik
        ? teksKecukupan({ terisi: Math.min(r.acara_performer.length, r.jasa.min_performer), dibutuhkan: r.jasa.min_performer })
        : "-",
    ]),
  }));
}
