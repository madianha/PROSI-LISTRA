import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/repositories/anggotaRepository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/repositories/anggotaRepository")>()),
  createAnggota: vi.fn(),
  updateAnggota: vi.fn(),
}));

import app from "../src/app";
import { signJwt } from "../src/controllers/authController";
import * as repo from "../src/repositories/anggotaRepository";

const LOGIN = `Bearer ${signJwt({ id_anggota: 2, peran: "listra" }, "listra_dev_secret")}`;
const mocked = vi.mocked(repo);

const tambah = (body: Record<string, unknown>) => request(app).post("/api/anggota").set("Authorization", LOGIN).send(body);
const ubah = (body: Record<string, unknown>) => request(app).put("/api/anggota/5").set("Authorization", LOGIN).send(body);
const dataKeRepo = (fn: typeof mocked.createAnggota | typeof mocked.updateAnggota) => fn.mock.calls[0].at(-1) as repo.AnggotaInput;

beforeEach(() => {
  vi.resetAllMocks();
  mocked.createAnggota.mockImplementation(async (d) => ({ id_anggota: 9, ...d }) as any);
  mocked.updateAnggota.mockImplementation(async (id, d) => ({ id_anggota: id, ...d }) as any);
});

describe("Tambah Anggota satuan (POST /api/anggota)", () => {
  it("alumni tanpa email & NPM diterima; NPM & email dibuat repository", async () => {
    const res = await tambah({ nama: "Maya", peran: "Alumni" });

    expect(res.status).toBe(201);
    expect(dataKeRepo(mocked.createAnggota)).toMatchObject({ peran: "alumni", email: null, npm: null });
  });

  it("alumni dengan NPM tanpa email: email dari NPM", async () => {
    await tambah({ nama: "Maya", npm: "6181901011", peran: "Alumni" });

    expect(dataKeRepo(mocked.createAnggota)).toMatchObject({ npm: "6181901011", email: "6181901011@student.unpar.ac.id" });
  });

  it("peran selain Alumni tanpa email = 400", async () => {
    const res = await tambah({ nama: "Sari", npm: "6182301004", peran: "Anggota" });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Email wajib diisi.");
    expect(mocked.createAnggota).not.toHaveBeenCalled();
  });

  it("email student yang angkanya beda dengan NPM dikoreksi mengikuti NPM", async () => {
    await tambah({ nama: "Sari", npm: "6182301004", email: "6182301040@student.unpar.ac.id", peran: "Anggota" });

    expect(dataKeRepo(mocked.createAnggota).email).toBe("6182301004@student.unpar.ac.id");
  });

  it("NPM yang bukan 6-12 angka = 400", async () => {
    const res = await tambah({ nama: "Sari", npm: "12", email: "sari@x.id", peran: "Anggota" });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("NPM harus 6-12 angka.");
    expect(mocked.createAnggota).not.toHaveBeenCalled();
  });
});

describe("Ubah Anggota (PUT /api/anggota/:id)", () => {
  it("email tidak dikoreksi supaya email login anggota lama tidak berubah diam-diam", async () => {
    await ubah({ nama: "Sari", npm: "6182301004", email: "6182301040@student.unpar.ac.id", peran: "Anggota" });

    expect(dataKeRepo(mocked.updateAnggota).email).toBe("6182301040@student.unpar.ac.id");
  });

  it("alumni tanpa email dengan NPM: email dari NPM", async () => {
    await ubah({ nama: "Maya", npm: "6181901011", email: "", peran: "Alumni" });

    expect(dataKeRepo(mocked.updateAnggota).email).toBe("6181901011@student.unpar.ac.id");
  });

  it("peran selain Alumni tanpa email = 400", async () => {
    const res = await ubah({ nama: "Sari", npm: "6182301004", email: "", peran: "Anggota" });

    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Email wajib diisi.");
    expect(mocked.updateAnggota).not.toHaveBeenCalled();
  });
});
