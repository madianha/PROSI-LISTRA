import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/repositories/dashboardRepository", () => ({
  listJasaDashboard: vi.fn(),
  listAnggotaDashboard: vi.fn(),
  listTestimoniDashboard: vi.fn(),
}));
vi.mock("../src/repositories/acaraRepository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/repositories/acaraRepository")>()),
  listAcara: vi.fn(),
}));

import app from "../src/app";
import { signJwt } from "../src/controllers/authController";
import * as acaraRepo from "../src/repositories/acaraRepository";
import * as dashboardRepo from "../src/repositories/dashboardRepository";

const LOGIN = `Bearer ${signJwt({ id_anggota: 2, peran: "listra" }, "listra_dev_secret")}`;

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(acaraRepo.listAcara).mockResolvedValue([]);
  vi.mocked(dashboardRepo.listJasaDashboard).mockResolvedValue([
    { id_jasa: 1, nama: "Tari Merak", tipe_jasa: "tari", is_aktif: true, min_performer: 4, penguasa: 2 },
  ]);
  vi.mocked(dashboardRepo.listAnggotaDashboard).mockResolvedValue([
    { id_anggota: 5, nama: "Ana", angkatan_unpar: 2023, peran: "anggota", is_aktif: true },
  ]);
  vi.mocked(dashboardRepo.listTestimoniDashboard).mockResolvedValue([{ rating: 5, status: "disetujui" }]);
});

describe("GET /api/dashboard", () => {
  it("tanpa login = 401", async () => {
    expect((await request(app).get("/api/dashboard")).status).toBe(401);
  });

  it.each(["dari=2026-13-01", "dari=2026-12-10&sampai=2026-12-01"])("rentang salah (%s) = 400", async (qs) => {
    const res = await request(app).get(`/api/dashboard?${qs}`).set("Authorization", LOGIN);
    expect(res.status).toBe(400);
    expect(acaraRepo.listAcara).not.toHaveBeenCalled();
  });

  it("200: rentang diteruskan ke listAcara dan testimoni, hasil disusun", async () => {
    const res = await request(app).get("/api/dashboard?dari=2026-11-01&sampai=2026-11-28").set("Authorization", LOGIN);

    expect(res.status).toBe(200);
    expect(acaraRepo.listAcara).toHaveBeenCalledWith({ dari: "2026-11-01", sampai: "2026-11-28" });
    expect(dashboardRepo.listTestimoniDashboard).toHaveBeenCalledWith({ dari: "2026-11-01", sampai: "2026-11-28" });
    expect(Object.keys(res.body).sort()).toEqual(["acara", "anggota", "jasa", "rentang", "ringkasan", "testimoni"]);
    expect(res.body.rentang).toEqual({ dari: "2026-11-01", sampai: "2026-11-28" });
    expect(res.body.jasa[0]).toMatchObject({ nama: "Tari Merak", dipentaskan: 0, penguasa: 2 });
    expect(res.body.ringkasan.anggota).toEqual({ tampil: 0, aktif: 1 });
    expect(res.body.testimoni.rata_rata).toBe(5);
  });

  it("query gagal = 500", async () => {
    vi.mocked(dashboardRepo.listJasaDashboard).mockRejectedValue(new Error("db mati"));
    vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await request(app).get("/api/dashboard").set("Authorization", LOGIN);

    expect(res.status).toBe(500);
    expect(res.body).toEqual({ message: "Terjadi kesalahan pada server." });
  });
});
