import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/repositories/anggotaRepository", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/repositories/anggotaRepository")>()),
  cariTerdaftar: vi.fn(),
  createAnggotaBulk: vi.fn(),
}));

import app from "../src/app";
import { signJwt } from "../src/controllers/authController";
import * as repo from "../src/repositories/anggotaRepository";

const LOGIN = `Bearer ${signJwt({ id_anggota: 2, peran: "listra" }, "listra_dev_secret")}`;
const mocked = vi.mocked(repo);

const baris = (ubah: Record<string, unknown> = {}) => ({
  nama: "Sari",
  email: "sari@student.unpar.ac.id",
  npm: "6182301001",
  angkatan_unpar: "2023",
  jabatan: "Anggota",
  peran: "Anggota",
  is_penari: "ya",
  is_pemusik: "tidak",
  is_aktif: "",
  ...ubah,
});

const kirim = (anggota: unknown[]) => request(app).post("/api/anggota/bulk").set("Authorization", LOGIN).send({ anggota });

beforeEach(() => {
  vi.resetAllMocks();
  mocked.cariTerdaftar.mockResolvedValue({ emails: [], npms: [] });
  mocked.createAnggotaBulk.mockImplementation(async (list) => ({ jumlah: list.length, npm_dibuat: [] }));
});

describe("POST /api/anggota/bulk", () => {
  it("menyimpan semua baris valid dalam satu kali simpan; teks Ya/Tidak dan peran label dirapikan", async () => {
    const res = await kirim([baris(), baris({ nama: "Budi", email: "budi@x.id", npm: "", angkatan_unpar: "", peran: "alumni", is_penari: true })]);

    expect(res.status).toBe(201);
    expect(res.body.jumlah).toBe(2);
    expect(mocked.createAnggotaBulk).toHaveBeenCalledWith([
      { nama: "Sari", email: "sari@student.unpar.ac.id", npm: "6182301001", angkatan_unpar: 2023, jabatan: "Anggota", peran: "anggota", is_penari: true, is_pemusik: false, is_aktif: true },
      { nama: "Budi", email: "budi@x.id", npm: null, angkatan_unpar: null, jabatan: "Anggota", peran: "alumni", is_penari: true, is_pemusik: false, is_aktif: true },
    ]);
  });

  it("ada baris salah = tidak ada yang disimpan; kesalahan per baris & kolom", async () => {
    const res = await kirim([
      baris(),
      baris({ email: "bukan-email", npm: "12", angkatan_unpar: "23", peran: "Admin", is_aktif: "mungkin" }),
      baris({ nama: "", email: "lain@x.id", npm: "6182301002", peran: "" }),
    ]);

    expect(res.status).toBe(400);
    expect(mocked.createAnggotaBulk).not.toHaveBeenCalled();
    const ringkas = res.body.kesalahan.map((k: any) => `${k.baris}:${k.kolom}`);
    expect(ringkas).toEqual(expect.arrayContaining(["2:email", "2:npm", "2:angkatan_unpar", "2:peran", "2:is_aktif", "3:nama", "3:peran"]));
    expect(ringkas.some((r: string) => r.startsWith("1:"))).toBe(false);
  });

  it("email/NPM ganda di dalam tabel dan yang sudah terdaftar di database ditolak", async () => {
    mocked.cariTerdaftar.mockResolvedValue({ emails: ["lama@x.id"], npms: [] });
    const res = await kirim([baris(), baris({ email: "SARI@student.unpar.ac.id", npm: "6182301009" }), baris({ email: "lama@x.id", npm: "6182301001" })]);

    expect(res.status).toBe(400);
    expect(res.body.kesalahan).toEqual(
      expect.arrayContaining([
        { baris: 2, kolom: "email", pesan: "Email sama dengan baris 1." },
        { baris: 3, kolom: "npm", pesan: "NPM sama dengan baris 1." },
        { baris: 3, kolom: "email", pesan: "Email sudah terdaftar." },
      ]),
    );
    expect(mocked.createAnggotaBulk).not.toHaveBeenCalled();
  });

  it("tabel kosong atau terlalu banyak baris = 400", async () => {
    expect((await kirim([])).status).toBe(400);
    expect((await kirim(Array.from({ length: 501 }, (_, i) => baris({ email: `a${i}@x.id`, npm: "" })))).status).toBe(400);
  });

  it("dua alumni tanpa email tidak dianggap email ganda; email kosong tidak ikut dicek ke database", async () => {
    const res = await kirim([
      baris({ nama: "Maya", email: "", npm: "", peran: "Alumni" }),
      baris({ nama: "Rizky", email: "", npm: "", peran: "Alumni" }),
    ]);

    expect(res.status).toBe(201);
    expect(mocked.cariTerdaftar.mock.calls[0][0]).toEqual([]);
    expect(mocked.createAnggotaBulk.mock.calls[0][0].map((d) => [d.email, d.npm])).toEqual([
      [null, null],
      [null, null],
    ]);
  });

  it("email student yang angkanya beda dengan NPM dikoreksi, kecuali Pelatih", async () => {
    const res = await kirim([
      baris({ nama: "Sari", email: "6182301040@student.unpar.ac.id", npm: "6182301004", peran: "Anggota" }),
      baris({ nama: "Sri", email: "6182301041@student.unpar.ac.id", npm: "6182301005", peran: "Pelatih", jabatan: "" }),
    ]);

    expect(res.status).toBe(201);
    expect(mocked.createAnggotaBulk.mock.calls[0][0].map((d) => d.email)).toEqual([
      "6182301004@student.unpar.ac.id",
      "6182301041@student.unpar.ac.id",
    ]);
  });

  it("alumni dengan email student tanpa NPM: NPM dari email, ikut dicek ganda", async () => {
    mocked.cariTerdaftar.mockResolvedValue({ emails: [], npms: ["6181901011"] });

    const res = await kirim([baris({ nama: "Maya", email: "6181901011@student.unpar.ac.id", npm: "", peran: "Alumni" })]);

    expect(res.status).toBe(400);
    expect(mocked.cariTerdaftar.mock.calls[0][1]).toEqual(["6181901011"]);
    expect(res.body.kesalahan).toEqual([{ baris: 1, kolom: "npm", pesan: "NPM sudah terdaftar." }]);
  });

  it("peran selain Alumni tanpa email ditolak", async () => {
    const res = await kirim([baris({ email: "", peran: "Anggota" })]);

    expect(res.status).toBe(400);
    expect(res.body.kesalahan).toEqual([{ baris: 1, kolom: "email", pesan: "Email wajib diisi." }]);
  });

  it("alumni dengan NPM tanpa email: email = <npm>@student.unpar.ac.id", async () => {
    await kirim([baris({ nama: "Maya", email: "", npm: "6181901011", peran: "Alumni" })]);

    expect(mocked.createAnggotaBulk.mock.calls[0][0][0]).toMatchObject({ npm: "6181901011", email: "6181901011@student.unpar.ac.id" });
  });

  it("balasan berhasil memuat NPM buatan", async () => {
    mocked.createAnggotaBulk.mockResolvedValue({ jumlah: 1, npm_dibuat: ["0000000000"] });

    const res = await kirim([baris({ nama: "Maya", email: "maya@x.id", npm: "", peran: "Alumni" })]);

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ message: "1 anggota ditambahkan.", jumlah: 1, npm_dibuat: ["0000000000"] });
  });

  it("tanpa login = 401", async () => {
    const res = await request(app).post("/api/anggota/bulk").send({ anggota: [baris()] });
    expect(res.status).toBe(401);
  });
});
