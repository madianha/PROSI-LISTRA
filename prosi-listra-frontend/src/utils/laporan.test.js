import { describe, expect, it } from "vitest";
import {
  cekRentangTanggal,
  formatRating,
  hariEvent,
  infoEvent,
  isiTabel,
  KOLOM_ANGGOTA,
  KOLOM_JASA,
  KOLOM_REKAP,
  labelRentang,
  namaFilePdf,
  namaFilePdfEvent,
  rentangDariPreset,
} from "./laporan";

const jasaMerak = { id_jasa: 1, nama: "Tari Jaipong", tipe_jasa: "tari", min_performer: 4, is_aktif: true, kecocokan: [] };

/** Satu baris acara_jasa seperti dari API. */
const baris = (ubah = {}) => ({
  id_acara_jasa: 1,
  tanggal: "2026-12-12",
  jam_mulai: "16:00",
  jam_selesai: "18:00",
  is_tidak_spesifik: false,
  id_jasa: 1,
  jasa: jasaMerak,
  acara_performer: [],
  ...ubah,
});

const acara = (ubah = {}) => ({
  id_acara: 5,
  tipe_acara: "job_external",
  nama_acara: "Resepsi Pernikahan Keluarga Wijaya",
  nama_klien: "Keluarga Wijaya",
  lokasi: "Gedung Resepsi, Bandung",
  is_privat: false,
  status: "aktif",
  alasan_batal: null,
  cancelled_at: null,
  acara_pj: [{ id_anggota: 3, nama: "Bagas Nugroho", jabatan: "Koor Humas" }],
  acara_jasa: [baris()],
  tanggal_mulai: "2026-12-12",
  tanggal_selesai: "2026-12-13",
  kecukupan: { terisi: 3, dibutuhkan: 5, kurang: 2 },
  ...ubah,
});

describe("rentang waktu", () => {
  it("preset dihitung dari hari ini", () => {
    expect(rentangDariPreset("30-hari", "2026-11-28")).toEqual({ dari: "2026-10-30", sampai: "2026-11-28" });
    expect(rentangDariPreset("1-tahun", "2026-11-28")).toEqual({ dari: "2025-11-29", sampai: "2026-11-28" });
    expect(rentangDariPreset("semua", "2026-11-28")).toEqual({});
  });

  it("label rentang", () => {
    expect(labelRentang({ dari: "2026-10-30", sampai: "2026-11-28" })).toBe("30 Okt – 28 Nov 2026");
    expect(labelRentang({})).toBe("Semua data");
  });

  it("rating 2 desimal dengan koma, '-' bila tidak ada", () => {
    expect(formatRating(4.75)).toBe("4,75 / 5");
    expect(formatRating(4.5)).toBe("4,50 / 5");
    expect(formatRating(null)).toBe("-");
  });

  it("rentang pilihan sendiri: wajib lengkap dan tidak terbalik", () => {
    expect(cekRentangTanggal({ dari: "2026-11-01", sampai: "2026-11-20" })).toBeNull();
    expect(cekRentangTanggal({ dari: "2026-11-20", sampai: "2026-11-20" })).toBeNull();
    expect(cekRentangTanggal({ dari: "2026-11-01", sampai: "" })).toBe("Isi tanggal awal dan akhir.");
    expect(cekRentangTanggal({})).toBe("Isi tanggal awal dan akhir.");
    expect(cekRentangTanggal({ dari: "2026-11-20", sampai: "2026-11-01" })).toBe("Tanggal akhir tidak boleh sebelum tanggal awal.");
  });

  it("nama file PDF", () => {
    expect(namaFilePdf("jasa", { dari: "2026-10-30", sampai: "2026-11-28" })).toBe("listra-layanan-2026-10-30_2026-11-28.pdf");
    expect(namaFilePdf("jasa", {})).toBe("listra-layanan-semua.pdf");
    expect(namaFilePdfEvent(7)).toBe("listra-event-7.pdf");
  });
});

describe("tabel (sama untuk layar dan PDF)", () => {
<<<<<<< HEAD
  it("Layanan: judul kolom, nonaktif ditandai, jenis dalam kata", () => {
    expect(KOLOM_JASA.map((k) => k.judul)).toEqual(["Layanan", "Jenis", "Dipentaskan", "Anggota tampil", "Anggota menguasai", "Min. performer"]);
    const jasa = { id_jasa: 13, nama: "Tari Lenggang", tipe_jasa: "tari", is_aktif: false, dipentaskan: 1, anggota_tampil: 2, penguasa: 0, min_performer: 3 };
    expect(isiTabel(KOLOM_JASA, [jasa])).toEqual([["Tari Lenggang (nonaktif)", "Tari", "1", "2", "0", "3"]]);
=======
  it("Jasa: judul kolom, nonaktif ditandai, jenis dalam kata", () => {
    expect(KOLOM_JASA.map((k) => k.judul)).toEqual(["Jasa", "Jenis", "Dipentaskan", "Anggota menguasai", "Min. performer"]);
    const jasa = { id_jasa: 13, nama: "Tari Lenggang", tipe_jasa: "tari", is_aktif: false, dipentaskan: 1, penguasa: 0, min_performer: 3 };
    expect(isiTabel(KOLOM_JASA, [jasa])).toEqual([["Tari Lenggang (nonaktif)", "Tari", "1", "0", "3"]]);
>>>>>>> 668ef60c99d5ee52f55089f301e45ddee43cb5db
  });

  it("Anggota menguasai di bawah Min. performer ditandai kurang (merah di layar dan PDF)", () => {
    const kolom = KOLOM_JASA.find((k) => k.judul === "Anggota menguasai");
    expect(kolom.kurang({ penguasa: 3, min_performer: 6 })).toBe(true);
    expect(kolom.kurang({ penguasa: 4, min_performer: 4 })).toBe(false);
    expect(KOLOM_JASA.filter((k) => k.kurang)).toHaveLength(1);
  });

  it("Anggota: angkatan kosong, label peran, status", () => {
    expect(KOLOM_ANGGOTA.map((k) => k.judul)).toEqual(["Nama", "Angkatan", "Peran", "Status"]);
    const a = { id_anggota: 2, nama: "LISTRA", angkatan_unpar: null, peran: "listra", is_aktif: false };
    expect(isiTabel(KOLOM_ANGGOTA, [a])).toEqual([["LISTRA", "-", "Kepengurusan", "Nonaktif"]]);
  });

<<<<<<< HEAD
  it("Rekap event: layanan unik, tanpa layanan, kecukupan, dibatalkan, event tanpa hari", () => {
    expect(KOLOM_REKAP.map((k) => k.judul)).toEqual(["Tanggal", "Event", "Jenis", "Klien", "Layanan", "Performer", "Status"]);
=======
  it("Rekap event: baris SQL jadi teks; kecukupan, dibatalkan, event tanpa hari", () => {
    expect(KOLOM_REKAP.map((k) => k.judul)).toEqual(["Tanggal", "Event", "Jenis", "Klien", "Jasa", "Performer", "Status"]);
    // baris dari SQL_REKAP_EVENT (backend): jasa dan kecukupan performer sudah dihitung
    const rekap = (ubah = {}) => ({
      id_acara: 5,
      nama_acara: "Resepsi Pernikahan Keluarga Wijaya",
      tipe_acara: "job_external",
      nama_klien: "Keluarga Wijaya",
      status: "aktif",
      tanggal_mulai: "2026-12-12",
      tanggal_selesai: "2026-12-13",
      jasa: "Tari Jaipong",
      performer_terisi: 3,
      performer_dibutuhkan: 5,
      ...ubah,
    });
>>>>>>> 668ef60c99d5ee52f55089f301e45ddee43cb5db
    const [aktif, batal, kosong, tanpaHari] = isiTabel(KOLOM_REKAP, [
      rekap(),
      rekap({ status: "dibatalkan" }),
      rekap({ tipe_acara: "listra", nama_klien: null, jasa: "Tanpa jasa", performer_terisi: 0, performer_dibutuhkan: 0 }),
      rekap({ tanggal_mulai: null, tanggal_selesai: null, jasa: "Tanpa jasa", performer_terisi: 0, performer_dibutuhkan: 0 }),
    ]);
    expect(aktif).toEqual([
      "12–13 Des 2026",
      "Resepsi Pernikahan Keluarga Wijaya",
      "Acara Job External",
      "Keluarga Wijaya",
      "Tari Jaipong",
      "3 / 5 · kurang 2",
      "Aktif",
    ]);
    expect([batal[5], batal[6]]).toEqual(["-", "Dibatalkan"]);
    expect([kosong[2], kosong[3], kosong[4]]).toEqual(["Acara LISTRA", "-", "Tanpa layanan"]);
    expect([tanpaHari[0], tanpaHari[4], tanpaHari[5]]).toEqual(["-", "Tanpa layanan", "-"]);
  });

  it("Rekap: kolom Event membuka Detail Event (tautan ditandai di definisi kolom, bukan lewat teks judul)", () => {
    const bertautan = KOLOM_REKAP.filter((k) => k.tautan);
    expect(bertautan.map((k) => k.judul)).toEqual(["Event"]);
    expect(bertautan[0].tautan(acara())).toBe("/internal/kalender/5");
  });
});

describe("isi PDF per event", () => {
  it("hari: judul, jam, jasa, performer anggota & non-anggota, kecukupan", () => {
    const [hari1] = hariEvent(
      acara({
        acara_jasa: [
          baris({
            acara_performer: [
              { id_acara_performer: 1, id_anggota: 7, nama_performer: null, anggota: { nama: "Arya Mahendra", jabatan: "Ketua", peran: "anggota" } },
              { id_acara_performer: 2, id_anggota: null, nama_performer: "Dimas Saputra", anggota: null },
            ],
          }),
        ],
      }),
    );
    expect(hari1.judul).toBe("Hari 1 · Sab, 12 Des 2026");
    expect(hari1.baris).toEqual([["16.00–18.00", "Tari Jaipong (Tari)", "Arya Mahendra (Ketua), Dimas Saputra (non-anggota)", "2 / 4 · kurang 2"]]);
  });

  it("hari: tidak spesifik, belum ada performer, jasa nonaktif, tanpa jasa, hari kedua", () => {
    const hari = hariEvent(
      acara({
        acara_jasa: [
          baris({ is_tidak_spesifik: true }),
          baris({ id_acara_jasa: 2, jam_mulai: "19:00", jam_selesai: "21:00", jasa: { ...jasaMerak, is_aktif: false } }),
          baris({ id_acara_jasa: 3, tanggal: "2026-12-13", jam_mulai: "09:00", jam_selesai: "10:00", id_jasa: null, jasa: null }),
        ],
      }),
    );
    expect(hari.map((h) => h.judul)).toEqual(["Hari 1 · Sab, 12 Des 2026", "Hari 2 · Min, 13 Des 2026"]);
    expect(hari[0].baris).toEqual([
      ["16.00–18.00", "Tari Jaipong (Tari)", "Tidak spesifik: performer tidak dicatat.", "-"],
      ["19.00–21.00", "Tari Jaipong (Tari, nonaktif)", "Belum ada performer.", "0 / 4 · kurang 4"],
    ]);
    expect(hari[1].baris).toEqual([["09.00–10.00", "Tanpa layanan", "-", "-"]]);
  });

  it("info event: PJ, Nama Client hanya Job External, kecukupan, batal, privat", () => {
    const info = Object.fromEntries(infoEvent(acara()));
    expect(info).toMatchObject({
      Jenis: "Acara Job External",
      Tanggal: "12–13 Des 2026",
      Lokasi: "Gedung Resepsi, Bandung",
      "Penanggung Jawab": "Bagas Nugroho",
      "Nama Client": "Keluarga Wijaya",
      "Kecukupan performer": "3 / 5 · kurang 2",
    });
    expect(info.Status).toBeUndefined();

    const lain = Object.fromEntries(
      infoEvent(
        acara({
          tipe_acara: "listra",
          acara_pj: [],
          is_privat: true,
          kecukupan: { terisi: 0, dibutuhkan: 0, kurang: 0 },
          status: "dibatalkan",
          alasan_batal: "Hujan deras",
        }),
      ),
    );
    expect(lain["Penanggung Jawab"]).toBe("PJ Tidak Spesifik");
    expect(lain["Nama Client"]).toBeUndefined();
    expect(lain["Kecukupan performer"]).toBe("Tidak ada layanan yang perlu performer");
    expect(lain.Status).toBe("Dibatalkan");
    expect(lain.Alasan).toBe("Hujan deras");

    // jam pembatalan ikut, seperti di halaman Detail Event (12.00 UTC = 28 Nov di zona waktu mana pun dari UTC-11 sampai UTC+11)
    const batal = Object.fromEntries(infoEvent(acara({ status: "dibatalkan", cancelled_at: "2026-11-28T12:00:00.000Z" })));
    expect(batal.Status).toMatch(/^Dibatalkan pada 28 Nov 2026, \d{2}\.\d{2}$/);
    expect(lain.Catatan).toBe("Nama disembunyikan di jadwal publik");
  });

  it("info event tanpa hari: Tanggal 'Belum ada tanggal' (sama dengan halaman Detail Event)", () => {
    const info = Object.fromEntries(infoEvent(acara({ acara_jasa: [], tanggal_mulai: null, tanggal_selesai: null })));
    expect(info.Tanggal).toBe("Belum ada tanggal");
  });
});
