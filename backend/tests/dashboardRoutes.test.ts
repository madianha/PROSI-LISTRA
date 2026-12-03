import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/repositories/dashboardRepository", () => ({
  kartuEvent: vi.fn(),
  kartuPentas: vi.fn(),
  kartuRating: vi.fn(),
  kartuAnggotaTampil: vi.fn(),
  tabelJasa: vi.fn(),
  tabelAnggota: vi.fn(),
  bagianTestimoni: vi.fn(),
  tabelRekapEvent: vi.fn(),
}));

import app from "../src/app";
import { signJwt } from "../src/controllers/authController";
import * as dashboardRepo from "../src/repositories/dashboardRepository";

const LOGIN = `Bearer ${signJwt({ id_anggota: 2, peran: "listra" }, "listra_dev_secret")}`;
const SEMUA_BLOK = [
  dashboardRepo.kartuEvent,
  dashboardRepo.kartuPentas,
  dashboardRepo.kartuRating,
  dashboardRepo.kartuAnggotaTampil,
  dashboardRepo.tabelJasa,
  dashboardRepo.tabelAnggota,
  dashboardRepo.bagianTestimoni,
  dashboardRepo.tabelRekapEvent,
];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(dashboardRepo.kartuEvent).mockResolvedValue({ total: 1, job_external: 1, listra: 0, dibatalkan: 0 });
  vi.mocked(dashboardRepo.kartuPentas).mockResolvedValue({ total: 2, tari: 1, musik: 1 });
  vi.mocked(dashboardRepo.kartuRating).mockResolvedValue({ rata_rata: 5, jumlah_berating: 1 });
  vi.mocked(dashboardRepo.kartuAnggotaTampil).mockResolvedValue({ tampil: 0, aktif: 1 });
  vi.mocked(dashboardRepo.tabelJasa).mockResolvedValue([
    { id_jasa: 1, nama: "Tari Merak", tipe_jasa: "tari", is_aktif: true, min_performer: 4, penguasa: 2, dipentaskan: 0 },
  ]);
  vi.mocked(dashboardRepo.tabelAnggota).mockResolvedValue([
    { id_anggota: 5, nama: "Ana", angkatan_unpar: 2023, peran: "anggota", is_aktif: true },
  ]);
  vi.mocked(dashboardRepo.bagianTestimoni).mockResolvedValue({
    sebaran: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 },
    status: { menunggu: 0, disetujui: 1, ditolak: 0 },
  });
  vi.mocked(dashboardRepo.tabelRekapEvent).mockResolvedValue([]);
});

describe("GET /api/dashboard", () => {
  it("tanpa login = 401", async () => {
    expect((await request(app).get("/api/dashboard")).status).toBe(401);
  });

  it.each(["dari=2026-13-01", "dari=2026-12-10&sampai=2026-12-01"])("rentang salah (%s) = 400", async (qs) => {
    const res = await request(app).get(`/api/dashboard?${qs}`).set("Authorization", LOGIN);
    expect(res.status).toBe(400);
    for (const blok of SEMUA_BLOK) expect(blok).not.toHaveBeenCalled();
  });

  it("200: rentang diteruskan ke semua blok SQL, hasil disusun per bagian", async () => {
    const res = await request(app).get("/api/dashboard?dari=2026-11-01&sampai=2026-11-28").set("Authorization", LOGIN);

    expect(res.status).toBe(200);
    for (const blok of SEMUA_BLOK) expect(blok).toHaveBeenCalledWith({ dari: "2026-11-01", sampai: "2026-11-28" });
    expect(Object.keys(res.body).sort()).toEqual(["acara", "anggota", "jasa", "rentang", "ringkasan", "testimoni"]);
    expect(res.body.rentang).toEqual({ dari: "2026-11-01", sampai: "2026-11-28" });
    expect(res.body.ringkasan).toEqual({
      event: { total: 1, job_external: 1, listra: 0, dibatalkan: 0 },
      pentas: { total: 2, tari: 1, musik: 1 },
      anggota: { tampil: 0, aktif: 1 },
    });
    expect(res.body.jasa[0]).toMatchObject({ nama: "Tari Merak", dipentaskan: 0, penguasa: 2 });
    // kartu Rating + bagian Testimoni digabung di testimoni
    expect(res.body.testimoni).toEqual({
      rata_rata: 5,
      jumlah_berating: 1,
      sebaran: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 1 },
      status: { menunggu: 0, disetujui: 1, ditolak: 0 },
    });
  });

  it("query gagal = 500", async () => {
    vi.mocked(dashboardRepo.tabelJasa).mockRejectedValue(new Error("db mati"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await request(app).get("/api/dashboard").set("Authorization", LOGIN);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: "Terjadi kesalahan pada server." });
  });
});
