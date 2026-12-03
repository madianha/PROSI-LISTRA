import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/db", () => ({ pool: { query: vi.fn(), connect: vi.fn() } }));

import { pool } from "../src/db";
import * as d from "../src/repositories/dashboardRepository";

// Angka-angkanya dihitung PostgreSQL, jadi di sini hanya dicek: blok SQL mana yang dijalankan, dengan parameter apa,
// dan bentuk hasilnya. Query terakhir = blok SQL itu (yang pertama bisa ALTER TABLE dari ensureAcaraSchema).
const terakhir = () => vi.mocked(pool.query).mock.calls.at(-1)!;
const sql = () => String(terakhir()[0]);
const params = () => terakhir()[1];

beforeEach(() => {
  vi.mocked(pool.query).mockReset();
  vi.mocked(pool.query).mockResolvedValue({ rows: [{}] } as any);
});

describe("dashboardRepository: satu blok SQL per kartu / tabel", () => {
  it.each([
    ["kartuEvent", d.kartuEvent, d.SQL_KARTU_EVENT],
    ["kartuPentas", d.kartuPentas, d.SQL_KARTU_PENTAS],
    ["kartuRating", d.kartuRating, d.SQL_KARTU_RATING],
    ["kartuAnggotaTampil", d.kartuAnggotaTampil, d.SQL_KARTU_ANGGOTA_TAMPIL],
    ["tabelJasa", d.tabelJasa, d.SQL_TABEL_JASA],
    ["tabelAnggota", d.tabelAnggota, d.SQL_TABEL_ANGGOTA],
    ["bagianTestimoni", d.bagianTestimoni, d.SQL_TESTIMONI],
    ["tabelRekapEvent", d.tabelRekapEvent, d.SQL_REKAP_EVENT],
  ] as const)("%s: menjalankan bloknya sendiri, rentang dikirim sebagai $1/$2 (batas kosong = null)", async (_nama, fungsi, blok) => {
    await fungsi({ dari: "2026-11-01" });
    expect(sql()).toBe(blok);
    expect(params()).toEqual(["2026-11-01", null]);

    await fungsi({ sampai: "2026-11-28" });
    expect(params()).toEqual([null, "2026-11-28"]);

    await fungsi({});
    expect(params()).toEqual([null, null]);
  });

  it("event dibatalkan hanya dihitung di Dibatalkan; tanpa rentang = semua event", () => {
    expect(d.SQL_KARTU_EVENT).toContain("a.status <> 'dibatalkan' AND a.tipe_acara = 'job_external'");
    expect(d.SQL_KARTU_EVENT).toContain("($1::date IS NULL AND $2::date IS NULL)");
    for (const blok of [d.SQL_KARTU_PENTAS, d.SQL_KARTU_ANGGOTA_TAMPIL, d.SQL_TABEL_JASA, d.SQL_TABEL_ANGGOTA]) {
      expect(blok).toContain("a.status <> 'dibatalkan'");
    }
  });

  it("Admin tidak pernah dihitung", () => {
    for (const blok of [d.SQL_KARTU_ANGGOTA_TAMPIL, d.SQL_TABEL_JASA, d.SQL_TABEL_ANGGOTA]) {
      expect(blok).toContain("ag.peran <> 'admin'");
    }
  });

  it("rating dan sebaran bintang hanya dari testimoni yang disetujui; tanggal dari tanggal_input", () => {
    expect(d.SQL_KARTU_RATING).toContain("WHERE t.status = 'disetujui'");
    expect(d.SQL_TESTIMONI).toContain("t.status = 'disetujui' AND t.rating = 5");
    expect(d.SQL_TESTIMONI).toContain("t.tanggal_input::date >= $1::date");
  });

  it("bagianTestimoni: kolom bintang_n dan status disusun jadi sebaran & status", async () => {
    vi.mocked(pool.query).mockResolvedValue({
      rows: [{ bintang_1: 0, bintang_2: 1, bintang_3: 0, bintang_4: 2, bintang_5: 4, menunggu: 3, disetujui: 7, ditolak: 1 }],
    } as any);
    expect(await d.bagianTestimoni({})).toEqual({
      sebaran: { 1: 0, 2: 1, 3: 0, 4: 2, 5: 4 },
      status: { menunggu: 3, disetujui: 7, ditolak: 1 },
    });
  });

  it("rekap event: kecukupan tidak menghitung jasa Tidak spesifik, terisi paling banyak min_performer", () => {
    expect(d.SQL_REKAP_EVENT).toContain("FILTER (WHERE NOT aj.is_tidak_spesifik)");
    expect(d.SQL_REKAP_EVENT).toContain("LEAST(");
    expect(d.SQL_REKAP_EVENT).toContain("ORDER BY MIN(aj.tanggal) NULLS LAST, a.id_acara");
  });
});
