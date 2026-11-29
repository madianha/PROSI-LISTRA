import { pool } from "../db";
import { emailStudent } from "../validation/anggotaNpmEmail";

export interface Spesialisasi {
  id_spesialisasi: number;
  nama_spesialisasi: string;
  kategori: string;
  id_jasa?: number;
  nama?: string;
  nama_jasa?: string;
  tipe_jasa?: string;
}

export interface Anggota {
  id_anggota: number;
  nama: string;
  email: string | null;
  npm: string | null;
  peran: string;
  angkatan_unpar: number | null;
  jabatan: string | null;
  is_penari: boolean;
  is_pemusik: boolean;
  is_aktif: boolean;
  spesialisasi: Array<{
    id_spesialisasi: number;
    nama_spesialisasi: string;
    kategori: string;
    id_jasa?: number;
    nama?: string;
    nama_jasa?: string;
    tipe_jasa?: string;
  }>;
}

export interface AnggotaInput {
  nama: string;
  email?: string | null;
  npm?: string | null;
  peran?: string;
  angkatan_unpar?: number | null;
  jabatan?: string | null;
  is_penari?: boolean;
  is_pemusik?: boolean;
  is_aktif?: boolean;
  spesialisasi_ids?: number[];
}

export interface FilterAnggota {
  search?: string;
  peran?: string;
  angkatan?: number;
}

const DB_TO_PERAN_LABEL: Record<string, string> = {
  admin: "Admin",
  listra: "Kepengurusan",
  humas: "Humas",
  pelatih: "Pelatih",
  anggota: "Anggota",
  alumni: "Alumni",
};

function mapAnggotaRow(row: Anggota): Anggota {
  return {
    ...row,
    peran: DB_TO_PERAN_LABEL[row.peran] ?? row.peran,
  };
}

// hash bcrypt dari "password123" = kata sandi awal setiap anggota baru (bisa diganti sendiri di Profil)
const DEFAULT_PASSWORD_HASH = "$2b$10$51hy9WpPoBTAetHUOAGFFOe.rxh0I4VKAL3TRBMn4Kpvu5TVZ5XL2";

type Kueri = { query: (sql: string, params?: unknown[]) => Promise<{ rows: any[] }> };

/**
 * Ambil `jumlah` NPM buatan berikutnya untuk alumni tanpa NPM: 10 digit berawalan 0, berurutan dari
 * NPM buatan terbesar (`0000000000` bila belum ada). Nomor yang NPM-nya atau email
 * `<nomor>@student.unpar.ac.id`-nya sudah dipakai (di database atau di `dipakai`) dilewati.
 * Wajib dipanggil di dalam transaksi: kuncinya baru lepas saat COMMIT/ROLLBACK, jadi dua penyimpanan
 * yang bersamaan tidak mendapat nomor yang sama.
 */
export async function buatNpmBuatan(
  client: Kueri,
  jumlah: number,
  dipakai: { npms: string[]; emails: string[] } = { npms: [], emails: [] }
): Promise<string[]> {
  await client.query("SELECT pg_advisory_xact_lock(hashtext('anggota_npm_buatan'))");
  const { rows } = await client.query("SELECT MAX(npm) AS maks FROM anggota WHERE npm ~ '^0[0-9]{9}$'");
  let berikut = rows[0]?.maks ? Number(rows[0].maks) + 1 : 0;
  const npmDipakai = new Set(dipakai.npms);
  const emailDipakai = new Set(dipakai.emails.map((e) => e.toLowerCase()));

  const hasil: string[] = [];
  while (hasil.length < jumlah) {
    const kandidat = Array.from({ length: jumlah - hasil.length }, (_, i) => String(berikut + i).padStart(10, "0"));
    berikut += kandidat.length;
    const terpakai = await client.query(
      `SELECT npm, LOWER(email) AS email FROM anggota WHERE npm = ANY($1::text[]) OR LOWER(email) = ANY($2::text[])`,
      [kandidat, kandidat.map(emailStudent)]
    );
    for (const r of terpakai.rows) {
      if (r.npm) npmDipakai.add(r.npm);
      if (r.email) emailDipakai.add(r.email);
    }
    hasil.push(...kandidat.filter((n) => !npmDipakai.has(n) && !emailDipakai.has(emailStudent(n))));
  }
  return hasil;
}

/**
 * Alumni tanpa NPM di `daftar` mendapat NPM buatan; yang juga tanpa email mendapat
 * `<NPM>@student.unpar.ac.id`. Mengubah isi `daftar`. Tanpa alumni yang perlu NPM: tidak ada query.
 */
async function lengkapiNpmAlumni(client: Kueri, daftar: AnggotaInput[]): Promise<string[]> {
  const perlu = daftar.filter((d) => d.peran === "alumni" && !d.npm);
  if (perlu.length === 0) return [];
  const npmBaru = await buatNpmBuatan(client, perlu.length, {
    npms: daftar.map((d) => d.npm).filter((n): n is string => Boolean(n)),
    emails: daftar.map((d) => d.email).filter((e): e is string => Boolean(e)),
  });
  perlu.forEach((d, i) => {
    d.npm = npmBaru[i];
    if (!d.email) d.email = emailStudent(npmBaru[i]);
  });
  return npmBaru;
}

export async function getSpesialisasiList(): Promise<Spesialisasi[]> {
  const result = await pool.query<Spesialisasi>(
    `SELECT 
       id_jasa AS id_spesialisasi,
       nama AS nama_spesialisasi,
       tipe_jasa AS kategori,
       id_jasa,
       nama AS nama_jasa,
       tipe_jasa
     FROM jasa
     WHERE is_aktif = TRUE
     ORDER BY tipe_jasa ASC, nama ASC;`
  );
  return result.rows;
}

export async function getAnggota(filters: FilterAnggota = {}): Promise<Anggota[]> {
  // akun Admin tidak pernah tampil di daftar anggota (emailnya tidak boleh terlihat pengguna lain)
  const conditions: string[] = ["a.peran <> 'admin'"];
  const values: any[] = [];
  let paramIdx = 1;

  if (filters.search && filters.search.trim()) {
    const term = `%${filters.search.trim()}%`;
    conditions.push(
      `(a.nama ILIKE $${paramIdx} OR a.npm ILIKE $${paramIdx} OR a.email ILIKE $${paramIdx})`
    );
    values.push(term);
    paramIdx++;
  }

  if (filters.peran && filters.peran.trim() && filters.peran !== "Semua") {
    conditions.push(`a.peran = $${paramIdx}`);
    values.push(filters.peran.trim());
    paramIdx++;
  }

  const angkatanStr = filters.angkatan !== undefined && filters.angkatan !== null ? String(filters.angkatan).trim() : "";
  if (angkatanStr && angkatanStr !== "Semua") {
    conditions.push(`CAST(a.angkatan_unpar AS TEXT) ILIKE $${paramIdx}`);
    values.push(`%${angkatanStr}%`);
    paramIdx++;
  }

  const whereClause = `WHERE ${conditions.join(" AND ")}`;

  const query = `
    SELECT 
      a.id_anggota, 
      a.email, 
      a.nama, 
      a.npm, 
      a.angkatan_unpar, 
      a.jabatan, 
      a.peran, 
      a.is_penari, 
      a.is_pemusik, 
      a.is_aktif,
      COALESCE(
        json_agg(
          json_build_object(
            'id_jasa', j.id_jasa,
            'id_spesialisasi', j.id_jasa,
            'nama', j.nama,
            'nama_spesialisasi', j.nama,
            'nama_jasa', j.nama,
            'kategori', j.tipe_jasa,
            'tipe_jasa', j.tipe_jasa
          ) ORDER BY j.tipe_jasa ASC, j.nama ASC
        ) FILTER (WHERE j.id_jasa IS NOT NULL),
        '[]'
      ) AS spesialisasi
    FROM anggota a
    LEFT JOIN spesialisasi s ON a.id_anggota = s.id_anggota
    LEFT JOIN jasa j ON s.id_jasa = j.id_jasa
    ${whereClause}
    GROUP BY a.id_anggota
    ORDER BY a.id_anggota ASC
  `;

  const result = await pool.query(query, values);
  return result.rows.map(mapAnggotaRow);
}

/** Admin tidak ikut kecuali `termasukAdmin` (hanya untuk /api/auth/me: data akun yang sedang login). */
export async function getAnggotaById(id: number, opsi: { termasukAdmin?: boolean } = {}): Promise<Anggota | null> {
  const query = `
    SELECT 
      a.id_anggota, 
      a.email, 
      a.nama, 
      a.npm, 
      a.angkatan_unpar, 
      a.jabatan, 
      a.peran, 
      a.is_penari, 
      a.is_pemusik, 
      a.is_aktif,
      COALESCE(
        json_agg(
          json_build_object(
            'id_jasa', j.id_jasa,
            'id_spesialisasi', j.id_jasa,
            'nama', j.nama,
            'nama_spesialisasi', j.nama,
            'nama_jasa', j.nama,
            'kategori', j.tipe_jasa,
            'tipe_jasa', j.tipe_jasa
          ) ORDER BY j.tipe_jasa ASC, j.nama ASC
        ) FILTER (WHERE j.id_jasa IS NOT NULL),
        '[]'
      ) AS spesialisasi
    FROM anggota a
    LEFT JOIN spesialisasi s ON a.id_anggota = s.id_anggota
    LEFT JOIN jasa j ON s.id_jasa = j.id_jasa
    WHERE a.id_anggota = $1${opsi.termasukAdmin ? "" : " AND a.peran <> 'admin'"}
    GROUP BY a.id_anggota
  `;

  const result = await pool.query(query, [id]);
  return result.rows[0] ? mapAnggotaRow(result.rows[0]) : null;
}

export async function createAnggota(input: AnggotaInput): Promise<Anggota> {
  const data = { ...input };
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    let isPenari = Boolean(data.is_penari);
    let isPemusik = Boolean(data.is_pemusik);

    const spIds = data.spesialisasi_ids ?? [];
    if (spIds.length > 0) {
      const jasaCheck = await client.query<{ tipe_jasa: string }>(
        `SELECT DISTINCT tipe_jasa FROM jasa WHERE id_jasa = ANY($1::int[])`,
        [spIds]
      );
      for (const row of jasaCheck.rows) {
        const tipe = String(row.tipe_jasa || "").toLowerCase();
        if (tipe === "tari" || tipe.includes("tari")) isPenari = true;
        if (tipe === "musik" || tipe.includes("musik")) isPemusik = true;
      }
    }

    await lengkapiNpmAlumni(client, [data]);

    const insertAnggotaQuery = `
      INSERT INTO anggota (
        email, password_hash, nama, npm, angkatan_unpar, jabatan, peran, is_penari, is_pemusik, is_aktif
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING id_anggota
    `;
    const anggotaResult = await client.query(insertAnggotaQuery, [
      data.email ?? null,
      DEFAULT_PASSWORD_HASH,
      data.nama,
      data.npm ?? null,
      data.angkatan_unpar ?? null,
      data.jabatan ?? null,
      data.peran ?? "listra",
      isPenari,
      isPemusik,
      data.is_aktif ?? true,
    ]);

    const newId = anggotaResult.rows[0].id_anggota;

    if (spIds.length > 0) {
      for (const spId of spIds) {
        await client.query(
          `INSERT INTO spesialisasi (id_anggota, id_jasa)
           VALUES ($1, $2)
           ON CONFLICT (id_anggota, id_jasa) DO NOTHING`,
          [newId, spId]
        );
      }
    }

    await client.query("COMMIT");

    const created = await getAnggotaById(newId);
    return created!;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function updateAnggota(id: number, input: AnggotaInput): Promise<Anggota | null> {
  const data = { ...input };
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    let isPenari = Boolean(data.is_penari);
    let isPemusik = Boolean(data.is_pemusik);

    const spIds = data.spesialisasi_ids;
    if (spIds && spIds.length > 0) {
      const jasaCheck = await client.query<{ tipe_jasa: string }>(
        `SELECT DISTINCT tipe_jasa FROM jasa WHERE id_jasa = ANY($1::int[])`,
        [spIds]
      );
      for (const row of jasaCheck.rows) {
        const tipe = String(row.tipe_jasa || "").toLowerCase();
        if (tipe === "tari" || tipe.includes("tari")) isPenari = true;
        if (tipe === "musik" || tipe.includes("musik")) isPemusik = true;
      }
    }

    await lengkapiNpmAlumni(client, [data]);

    const updateQuery = `
      UPDATE anggota
      SET nama = $1, email = $2, npm = $3, peran = $4,
          angkatan_unpar = $5, jabatan = $6, is_penari = $7, is_pemusik = $8, is_aktif = $9
      WHERE id_anggota = $10 AND peran <> 'admin'
      RETURNING id_anggota
    `;
    const result = await client.query(updateQuery, [
      data.nama,
      data.email ?? null,
      data.npm ?? null,
      data.peran ?? "listra",
      data.angkatan_unpar ?? null,
      data.jabatan ?? null,
      isPenari,
      isPemusik,
      data.is_aktif ?? true,
      id,
    ]);

    if (result.rowCount === 0) {
      await client.query("ROLLBACK");
      return null;
    }

    if (spIds !== undefined) {
      await client.query(`DELETE FROM spesialisasi WHERE id_anggota = $1`, [id]);
      if (spIds.length > 0) {
        for (const spId of spIds) {
          await client.query(
            `INSERT INTO spesialisasi (id_anggota, id_jasa)
             VALUES ($1, $2)
             ON CONFLICT (id_anggota, id_jasa) DO NOTHING`,
            [id, spId]
          );
        }
      }
    }

    await client.query("COMMIT");
    return await getAnggotaById(id);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function toggleStatusAktif(id: number, is_aktif: boolean): Promise<Anggota | null> {
  const result = await pool.query(
    `UPDATE anggota SET is_aktif = $1 WHERE id_anggota = $2 AND peran <> 'admin' RETURNING id_anggota`,
    [is_aktif, id]
  );
  if (result.rowCount === 0) {
    return null;
  }
  return await getAnggotaById(id);
}

/** Email & NPM yang sudah terdaftar (email dibandingkan tanpa beda huruf besar/kecil). */
export async function cariTerdaftar(emails: string[], npms: string[]): Promise<{ emails: string[]; npms: string[] }> {
  const result = await pool.query<{ email: string; npm: string | null }>(
    `SELECT email, npm FROM anggota
     WHERE LOWER(email) = ANY($1::text[]) OR npm = ANY($2::text[])`,
    [emails.map((e) => e.toLowerCase()), npms]
  );
  return {
    emails: result.rows.map((r) => r.email.toLowerCase()),
    npms: result.rows.map((r) => r.npm).filter((n): n is string => Boolean(n)),
  };
}

export type AnggotaBulkInput = Omit<AnggotaInput, "spesialisasi_ids">;

/**
 * Tambah banyak anggota sekaligus dalam satu transaksi: gagal satu = tidak ada yang tersimpan.
 * `npm_dibuat` = NPM buatan untuk alumni tanpa NPM, urut sesuai barisnya.
 */
export async function createAnggotaBulk(list: AnggotaBulkInput[]): Promise<{ jumlah: number; npm_dibuat: string[] }> {
  const daftar = list.map((d) => ({ ...d }));
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const npm_dibuat = await lengkapiNpmAlumni(client, daftar);
    for (const data of daftar) {
      await client.query(
        `INSERT INTO anggota (email, password_hash, nama, npm, angkatan_unpar, jabatan, peran, is_penari, is_pemusik, is_aktif)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [
          data.email,
          DEFAULT_PASSWORD_HASH,
          data.nama,
          data.npm ?? null,
          data.angkatan_unpar ?? null,
          data.jabatan ?? null,
          data.peran,
          Boolean(data.is_penari),
          Boolean(data.is_pemusik),
          data.is_aktif ?? true,
        ]
      );
    }
    await client.query("COMMIT");
    return { jumlah: daftar.length, npm_dibuat };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
