import { describe, expect, it } from "vitest";
import type { Acara, AcaraJasa } from "../src/repositories/acaraRepository";
import { susunDashboard, type AnggotaDasar, type JasaDasar, type TestimoniDasar } from "../src/services/dashboard";

const RENTANG = { dari: "2026-11-01", sampai: "2026-11-28" };

const anggota: AnggotaDasar[] = [
  { id_anggota: 1, nama: "Ana", angkatan_unpar: 2023, peran: "anggota", is_aktif: true },
  { id_anggota: 2, nama: "Budi", angkatan_unpar: 2019, peran: "alumni", is_aktif: true },
  { id_anggota: 3, nama: "Citra", angkatan_unpar: null, peran: "anggota", is_aktif: false },
];

const jasa: JasaDasar[] = [
  { id_jasa: 11, nama: "Tari Merak", tipe_jasa: "tari", is_aktif: true, min_performer: 4, penguasa: 1 },
  { id_jasa: 12, nama: "Gamelan Sunda", tipe_jasa: "musik", is_aktif: true, min_performer: 2, penguasa: 0 },
  { id_jasa: 13, nama: "Tari Lenggang", tipe_jasa: "tari", is_aktif: false, min_performer: 3, penguasa: 0 },
  { id_jasa: 14, nama: "Tari Topeng", tipe_jasa: "tari", is_aktif: false, min_performer: 3, penguasa: 0 },
];

let nomor = 100;
const performerAnggota = (id: number, nama: string, peran = "anggota") => ({
  id_acara_performer: nomor++,
  id_anggota: id,
  nama_performer: null,
  anggota: { nama, jabatan: null, peran },
});
const performerLuar = (nama: string) => ({ id_acara_performer: nomor++, id_anggota: null, nama_performer: nama, anggota: null });

function baris(tanggal: string, idJasa: number | null, performer: AcaraJasa["acara_performer"]): AcaraJasa {
  const j = jasa.find((x) => x.id_jasa === idJasa);
  return {
    id_acara_jasa: nomor++,
    tanggal,
    jam_mulai: "10:00",
    jam_selesai: "11:00",
    is_tidak_spesifik: false,
    id_jasa: idJasa,
    jasa: j ? { id_jasa: j.id_jasa, nama: j.nama, tipe_jasa: j.tipe_jasa, min_performer: j.min_performer, is_aktif: j.is_aktif, kecocokan: [] } : null,
    acara_performer: performer,
  };
}

function event(id: number, tipe: Acara["tipe_acara"], status: Acara["status"], acaraJasa: AcaraJasa[]): Acara {
  const tanggal = acaraJasa.map((r) => r.tanggal).sort();
  return {
    id_acara: id,
    tipe_acara: tipe,
    nama_acara: `Event ${id}`,
    nama_klien: null,
    lokasi: null,
    is_privat: false,
    status,
    alasan_batal: null,
    cancelled_at: null,
    acara_pj: [],
    acara_jasa: acaraJasa,
    tanggal_mulai: tanggal[0] ?? null,
    tanggal_selesai: tanggal[tanggal.length - 1] ?? null,
    kecukupan: { terisi: 0, dibutuhkan: 0, kurang: 0 },
  };
}

// E1 punya hari di luar rentang (29 Nov); E3 dibatalkan; id 99 = akun Admin (tidak boleh terhitung)
const acara: Acara[] = [
  event(1, "job_external", "aktif", [
    baris("2026-11-27", 11, [performerAnggota(1, "Ana"), performerAnggota(3, "Citra"), performerLuar("Raka"), performerAnggota(99, "Admin", "admin")]),
    baris("2026-11-29", 12, [performerAnggota(1, "Ana")]),
  ]),
  event(2, "listra", "aktif", [baris("2026-11-10", 13, [performerAnggota(2, "Budi")]), baris("2026-11-10", null, [])]),
  event(3, "job_external", "dibatalkan", [baris("2026-11-15", 11, [performerAnggota(2, "Budi")])]),
];

const testimoni: TestimoniDasar[] = [
  { rating: 5, status: "disetujui" },
  { rating: 4, status: "disetujui" },
  { rating: null, status: "disetujui" },
  { rating: 1, status: "menunggu" },
  { rating: 2, status: "ditolak" },
];

const susun = (rentang: { dari?: string; sampai?: string } = RENTANG, ubah: Partial<Parameters<typeof susunDashboard>[0]> = {}) =>
  susunDashboard({ acara, jasa, anggota, testimoni, ...ubah }, rentang);

describe("susunDashboard", () => {
  it("ringkasan: event per jenis & dibatalkan, pentas hanya hari di rentang dan event aktif", () => {
    const { ringkasan, rentang } = susun();

    expect(rentang).toEqual({ dari: "2026-11-01", sampai: "2026-11-28" });
    expect(ringkasan).toEqual({
      event: { total: 3, job_external: 1, listra: 1, dibatalkan: 1 },
      pentas: { total: 2, tari: 2, musik: 0 },
      anggota: { tampil: 2, aktif: 2 },
    });
  });

  it("jasa: aktif + nonaktif yang dipentaskan, urut dipentaskan lalu nama; admin & non-anggota tidak dihitung", () => {
    const hasil = susun().jasa;

    expect(hasil.map((j) => j.nama)).toEqual(["Tari Lenggang", "Tari Merak", "Gamelan Sunda"]);
    expect(hasil[1]).toEqual({
      id_jasa: 11,
      nama: "Tari Merak",
      tipe_jasa: "tari",
      is_aktif: true,
      dipentaskan: 1,
      anggota_tampil: 2,
      penguasa: 1,
      min_performer: 4,
    });
    expect(hasil[0]).toMatchObject({ is_aktif: false, dipentaskan: 1, anggota_tampil: 1 });
    expect(hasil[2]).toMatchObject({ dipentaskan: 0, anggota_tampil: 0 });
  });

  it("anggota: aktif + nonaktif yang tampil, dengan penampilan & event", () => {
    const hasil = susun().anggota;

    expect(hasil).toEqual([
      { id_anggota: 1, nama: "Ana", angkatan_unpar: 2023, peran: "anggota", is_aktif: true, penampilan: 1, event: 1 },
      { id_anggota: 2, nama: "Budi", angkatan_unpar: 2019, peran: "alumni", is_aktif: true, penampilan: 1, event: 1 },
      { id_anggota: 3, nama: "Citra", angkatan_unpar: null, peran: "anggota", is_aktif: false, penampilan: 1, event: 1 },
    ]);
  });

  it("anggota nonaktif tanpa penampilan tidak tampil; anggota aktif tanpa penampilan tetap tampil di bawah", () => {
    // 1–20 Nov: hanya E2 (Budi); Ana aktif tanpa penampilan, Citra nonaktif tanpa penampilan
    const hasil = susun({ dari: "2026-11-01", sampai: "2026-11-20" }).anggota;

    expect(hasil.map((a) => [a.nama, a.penampilan])).toEqual([
      ["Budi", 1],
      ["Ana", 0],
    ]);
  });

  it("testimoni: rata-rata dari yang disetujui berating, sebaran, status", () => {
    expect(susun().testimoni).toEqual({
      rata_rata: 4.5,
      jumlah_berating: 2,
      sebaran: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 1 },
      status: { menunggu: 1, disetujui: 3, ditolak: 1 },
    });
    const tigaRating = [5, 4, 4].map((rating) => ({ rating, status: "disetujui" as const }));
    expect(susun(RENTANG, { testimoni: tigaRating }).testimoni.rata_rata).toBe(4.33);
    expect(susun(RENTANG, { testimoni: [{ rating: 3, status: "menunggu" }] }).testimoni).toMatchObject({
      rata_rata: null,
      jumlah_berating: 0,
    });
  });

  it("semua data: semua hari dihitung", () => {
    const hasil = susun({});

    expect(hasil.rentang).toEqual({ dari: null, sampai: null });
    expect(hasil.ringkasan.pentas).toEqual({ total: 3, tari: 2, musik: 1 });
  });

  it("acara diteruskan apa adanya", () => {
    expect(susun().acara).toBe(acara);
  });
});
