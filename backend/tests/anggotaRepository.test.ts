import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/db", () => ({
  pool: {
    query: vi.fn(),
    connect: vi.fn(),
  },
}));

import { pool } from "../src/db";
import { buatNpmBuatan, createAnggota, createAnggotaBulk, updateAnggota } from "../src/repositories/anggotaRepository";

const mockedPool = vi.mocked(pool);

type BarisAnggota = { npm: string; email: string };

/**
 * Client transaksi palsu yang menjawab seperti PostgreSQL: MAX NPM buatan yang sudah ada, dan
 * baris yang NPM atau emailnya ada di daftar kandidat (seperti `npm = ANY($1) OR LOWER(email) = ANY($2)`).
 */
function buatClient({ maks = null, terpakai = [] }: { maks?: string | null; terpakai?: BarisAnggota[] } = {}) {
  return {
    query: vi.fn(async (sql: string, params: unknown[] = []) => {
      if (sql.includes("MAX(npm)")) return { rows: [{ maks }], rowCount: 1 };
      if (sql.includes("npm = ANY")) {
        const [npms, emails] = params as [string[], string[]];
        const rows = terpakai.filter((r) => npms.includes(r.npm) || emails.includes(r.email.toLowerCase()));
        return { rows, rowCount: rows.length };
      }
      if (sql.includes("INSERT INTO anggota")) return { rows: [{ id_anggota: 50 }], rowCount: 1 };
      if (sql.includes("UPDATE anggota")) return { rows: [{ id_anggota: 7 }], rowCount: 1 };
      return { rows: [], rowCount: 0 };
    }),
    release: vi.fn(),
  };
}

const sqlDari = (client: ReturnType<typeof buatClient>) => client.query.mock.calls.map(([sql]) => String(sql));
const insertDari = (client: ReturnType<typeof buatClient>) =>
  client.query.mock.calls.filter(([sql]) => String(sql).includes("INSERT INTO anggota")).map(([, params]) => params as unknown[]);

const anggota = (ubah: Record<string, unknown> = {}) => ({
  nama: "Contoh",
  email: null,
  npm: null,
  angkatan_unpar: null,
  jabatan: null,
  peran: "alumni",
  is_penari: false,
  is_pemusik: false,
  is_aktif: true,
  ...ubah,
});

beforeEach(() => {
  vi.resetAllMocks();
  mockedPool.query.mockResolvedValue({ rows: [{ id_anggota: 50, nama: "Contoh", peran: "alumni", spesialisasi: [] }], rowCount: 1 } as any);
});

describe("buatNpmBuatan", () => {
  it("NPM buatan pertama 0000000000, berurutan, setelah mengunci", async () => {
    const client = buatClient();

    expect(await buatNpmBuatan(client, 2)).toEqual(["0000000000", "0000000001"]);
    expect(sqlDari(client)[0]).toContain("pg_advisory_xact_lock");
  });

  it("lanjut dari NPM buatan terbesar", async () => {
    expect(await buatNpmBuatan(buatClient({ maks: "0000000004" }), 1)).toEqual(["0000000005"]);
  });

  it("melewati nomor yang NPM atau emailnya sudah dipakai, termasuk oleh baris lain di tabel yang sama", async () => {
    const client = buatClient({
      maks: "0000000004",
      terpakai: [
        { npm: "0000000005", email: "x@x.id" },
        { npm: "6182301001", email: "0000000006@student.unpar.ac.id" },
      ],
    });

    expect(await buatNpmBuatan(client, 2, { npms: ["0000000007"], emails: [] })).toEqual(["0000000008", "0000000009"]);
  });
});

describe("NPM buatan saat menyimpan", () => {
  it("createAnggotaBulk: alumni tanpa NPM dibuatkan NPM (dan email bila kosong) dalam satu transaksi", async () => {
    const client = buatClient();
    mockedPool.connect.mockResolvedValue(client as any);

    const hasil = await createAnggotaBulk([
      anggota({ nama: "Alumni Tanpa Data" }),
      anggota({ nama: "Sari", email: "6182301001@student.unpar.ac.id", npm: "6182301001", peran: "anggota" }),
      anggota({ nama: "Budi", email: "budi@x.id" }),
    ]);

    expect(hasil).toEqual({ jumlah: 3, npm_dibuat: ["0000000000", "0000000001"] });
    const [baris1, baris2, baris3] = insertDari(client);
    expect([baris1[0], baris1[3]]).toEqual(["0000000000@student.unpar.ac.id", "0000000000"]);
    expect([baris2[0], baris2[3]]).toEqual(["6182301001@student.unpar.ac.id", "6182301001"]);
    expect([baris3[0], baris3[3]]).toEqual(["budi@x.id", "0000000001"]);
    const sql = sqlDari(client);
    expect(sql[0]).toBe("BEGIN");
    expect(sql[1]).toContain("pg_advisory_xact_lock");
    expect(sql[sql.length - 1]).toBe("COMMIT");
  });

  it("createAnggotaBulk tanpa alumni yang perlu NPM: tidak ada kunci", async () => {
    const client = buatClient();
    mockedPool.connect.mockResolvedValue(client as any);

    const hasil = await createAnggotaBulk([
      anggota({ email: "6181901011@student.unpar.ac.id", npm: "6181901011" }),
      anggota({ email: "sari@x.id", peran: "anggota" }),
    ]);

    expect(hasil).toEqual({ jumlah: 2, npm_dibuat: [] });
    expect(sqlDari(client).some((s) => s.includes("pg_advisory_xact_lock"))).toBe(false);
  });

  it("createAnggota alumni tanpa NPM & email", async () => {
    const client = buatClient();
    mockedPool.connect.mockResolvedValue(client as any);

    await createAnggota({ ...anggota(), spesialisasi_ids: [] });

    const [params] = insertDari(client);
    expect(params[0]).toBe("0000000000@student.unpar.ac.id");
    expect(params[3]).toBe("0000000000");
  });

  it("updateAnggota alumni tanpa NPM: NPM buatan dan email dari NPM", async () => {
    const client = buatClient({ maks: "0000000002" });
    mockedPool.connect.mockResolvedValue(client as any);

    await updateAnggota(7, anggota());

    const update = client.query.mock.calls.find(([sql]) => String(sql).includes("UPDATE anggota"));
    const params = update?.[1] as unknown[];
    expect(params[1]).toBe("0000000003@student.unpar.ac.id");
    expect(params[2]).toBe("0000000003");
  });
});
