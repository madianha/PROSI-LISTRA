import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/db", () => ({ pool: { query: vi.fn(), connect: vi.fn() } }));

import { pool } from "../src/db";
import { listAnggotaDashboard, listJasaDashboard, listTestimoniDashboard } from "../src/repositories/dashboardRepository";

const sql = () => String(vi.mocked(pool.query).mock.calls[0][0]);
const params = () => vi.mocked(pool.query).mock.calls[0][1];

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(pool.query).mockResolvedValue({ rows: [] } as any);
});

describe("dashboardRepository", () => {
  it("anggota tanpa Admin", async () => {
    await listAnggotaDashboard();
    expect(sql()).toContain("peran <> 'admin'");
  });

  it("penguasa jasa hanya anggota aktif bukan Admin, dihitung sebagai angka", async () => {
    await listJasaDashboard();
    expect(sql()).toMatch(/FILTER \(WHERE a\.is_aktif AND a\.peran <> 'admin'\)::int/);
  });

  it("testimoni hanya memakai batas rentang yang diberikan", async () => {
    await listTestimoniDashboard({ dari: "2026-11-01" });
    expect(params()).toEqual(["2026-11-01"]);
    expect(sql()).toContain("tanggal_input::date >= $1");
    expect(sql()).not.toContain("<=");

    vi.mocked(pool.query).mockClear();
    await listTestimoniDashboard({ dari: "2026-11-01", sampai: "2026-11-28" });
    expect(params()).toEqual(["2026-11-01", "2026-11-28"]);
    expect(sql()).toContain("tanggal_input::date <= $2");

    vi.mocked(pool.query).mockClear();
    await listTestimoniDashboard({});
    expect(params()).toEqual([]);
    expect(sql()).not.toContain("WHERE");
  });
});
