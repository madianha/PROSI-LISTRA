import { pool } from "../db";
import { ensureAcaraSchema, type RentangTanggal } from "./acaraRepository";

// Semua isi halaman Laporan (Dashboard) diambil lewat SQL di file ini: satu blok SQL per kartu / tabel.
// Setiap SQL bisa disalin apa adanya ke psql untuk dicoba; ganti $1 dan $2 dengan tanggal, mis.
// '2026-11-01' dan '2026-11-30', atau NULL untuk "Semua data".
//
//   $1 = dari   (tanggal awal rentang, NULL = tanpa batas awal)
//   $2 = sampai (tanggal akhir rentang, NULL = tanpa batas akhir)
//
// Aturan yang dipakai semua blok:
// - Satu "pentas" = satu baris acara_jasa (satu jasa pada satu hari).
// - Event dibatalkan hanya dihitung di "Dibatalkan".
// - Akun Admin tidak pernah ikut terhitung.
// COUNT() di PostgreSQL = bigint, yang dikirim pg sebagai teks: selalu ::int supaya jadi angka.

/** Jalankan satu blok SQL dengan rentang sebagai $1 dan $2. */
async function jalankan<T>(sql: string, rentang: RentangTanggal): Promise<T[]> {
  await ensureAcaraSchema();
  const result = await pool.query(sql, [rentang.dari ?? null, rentang.sampai ?? null]);
  return result.rows as T[];
}

// =====================================================================
// Kartu "Event": jumlah event di rentang, dipecah Job External / Acara LISTRA / Dibatalkan.
// Event masuk bila punya minimal satu hari di rentang; tanpa rentang = semua event.
// =====================================================================
export const SQL_KARTU_EVENT = `
SELECT
  COUNT(*)::int                                                                     AS total,
  COUNT(*) FILTER (WHERE a.status <> 'dibatalkan' AND a.tipe_acara = 'job_external')::int AS job_external,
  COUNT(*) FILTER (WHERE a.status <> 'dibatalkan' AND a.tipe_acara = 'listra')::int       AS listra,
  COUNT(*) FILTER (WHERE a.status =  'dibatalkan')::int                                   AS dibatalkan
FROM acara a
WHERE ($1::date IS NULL AND $2::date IS NULL)
   OR EXISTS (
        SELECT 1
        FROM acara_jasa aj
        WHERE aj.id_acara = a.id_acara
          AND ($1::date IS NULL OR aj.tanggal >= $1::date)
          AND ($2::date IS NULL OR aj.tanggal <= $2::date)
      )
`;

export interface KartuEvent {
  total: number;
  job_external: number;
  listra: number;
  dibatalkan: number;
}

export async function kartuEvent(rentang: RentangTanggal): Promise<KartuEvent> {
  return (await jalankan<KartuEvent>(SQL_KARTU_EVENT, rentang))[0];
}

// =====================================================================
// Kartu "Pentas jasa": berapa kali jasa dipentaskan di rentang, dipecah Tari / Musik.
// =====================================================================
export const SQL_KARTU_PENTAS = `
SELECT
  COUNT(*)::int                                     AS total,
  COUNT(*) FILTER (WHERE j.tipe_jasa = 'tari')::int  AS tari,
  COUNT(*) FILTER (WHERE j.tipe_jasa = 'musik')::int AS musik
FROM acara_jasa aj
JOIN acara a ON a.id_acara = aj.id_acara
JOIN jasa  j ON j.id_jasa  = aj.id_jasa
WHERE a.status <> 'dibatalkan'
  AND ($1::date IS NULL OR aj.tanggal >= $1::date)
  AND ($2::date IS NULL OR aj.tanggal <= $2::date)
`;

export interface KartuPentas {
  total: number;
  tari: number;
  musik: number;
}

export async function kartuPentas(rentang: RentangTanggal): Promise<KartuPentas> {
  return (await jalankan<KartuPentas>(SQL_KARTU_PENTAS, rentang))[0];
}

// =====================================================================
// Kartu "Rating": rata-rata bintang testimoni yang disetujui dan masuk di rentang.
// Tanpa testimoni berating, rata_rata = NULL (tampil "-").
// =====================================================================
export const SQL_KARTU_RATING = `
SELECT
  ROUND(AVG(t.rating), 2)::float8 AS rata_rata,
  COUNT(t.rating)::int            AS jumlah_berating
FROM testimoni t
WHERE t.status = 'disetujui'
  AND ($1::date IS NULL OR t.tanggal_input::date >= $1::date)
  AND ($2::date IS NULL OR t.tanggal_input::date <= $2::date)
`;

export interface KartuRating {
  rata_rata: number | null;
  jumlah_berating: number;
}

export async function kartuRating(rentang: RentangTanggal): Promise<KartuRating> {
  return (await jalankan<KartuRating>(SQL_KARTU_RATING, rentang))[0];
}

// =====================================================================
// Kartu "Anggota tampil": anggota aktif (bukan Admin) yang tampil minimal sekali di rentang,
// dibanding jumlah anggota aktif.
// =====================================================================
export const SQL_KARTU_ANGGOTA_TAMPIL = `
SELECT
  COUNT(*) FILTER (WHERE EXISTS (
    SELECT 1
    FROM acara_performer ap
    JOIN acara_jasa aj ON aj.id_acara_jasa = ap.id_acara_jasa
    JOIN acara      a  ON a.id_acara       = aj.id_acara
    WHERE ap.id_anggota = ag.id_anggota
      AND a.status <> 'dibatalkan'
      AND ($1::date IS NULL OR aj.tanggal >= $1::date)
      AND ($2::date IS NULL OR aj.tanggal <= $2::date)
  ))::int       AS tampil,
  COUNT(*)::int AS aktif
FROM anggota ag
WHERE ag.is_aktif
  AND ag.peran <> 'admin'
`;

export interface KartuAnggotaTampil {
  tampil: number;
  aktif: number;
}

export async function kartuAnggotaTampil(rentang: RentangTanggal): Promise<KartuAnggotaTampil> {
  return (await jalankan<KartuAnggotaTampil>(SQL_KARTU_ANGGOTA_TAMPIL, rentang))[0];
}

// =====================================================================
// Tabel "Jasa": jasa aktif + jasa nonaktif yang tetap dipentaskan di rentang.
// penguasa = anggota aktif (bukan Admin) yang punya jasa ini di Spesialisasi.
// Paling sering dipentaskan di atas.
// =====================================================================
export const SQL_TABEL_JASA = `
SELECT *
FROM (
  SELECT
    j.id_jasa,
    j.nama,
    j.tipe_jasa,
    j.is_aktif,
    j.min_performer,
    (SELECT COUNT(*)
     FROM spesialisasi s
     JOIN anggota ag ON ag.id_anggota = s.id_anggota
     WHERE s.id_jasa = j.id_jasa
       AND ag.is_aktif
       AND ag.peran <> 'admin')::int AS penguasa,
    (SELECT COUNT(*)
     FROM acara_jasa aj
     JOIN acara a ON a.id_acara = aj.id_acara
     WHERE aj.id_jasa = j.id_jasa
       AND a.status <> 'dibatalkan'
       AND ($1::date IS NULL OR aj.tanggal >= $1::date)
       AND ($2::date IS NULL OR aj.tanggal <= $2::date))::int AS dipentaskan
  FROM jasa j
) x
WHERE x.is_aktif OR x.dipentaskan > 0
ORDER BY x.dipentaskan DESC, x.nama
`;

export interface BarisJasa {
  id_jasa: number;
  nama: string;
  tipe_jasa: "tari" | "musik";
  is_aktif: boolean;
  min_performer: number;
  penguasa: number;
  dipentaskan: number;
}

export async function tabelJasa(rentang: RentangTanggal): Promise<BarisJasa[]> {
  return jalankan<BarisJasa>(SQL_TABEL_JASA, rentang);
}

// =====================================================================
// Tabel "Anggota" (tanpa Admin): anggota aktif + anggota nonaktif yang tetap tampil di rentang.
// Urut nama.
// =====================================================================
export const SQL_TABEL_ANGGOTA = `
SELECT
  ag.id_anggota,
  ag.nama,
  ag.angkatan_unpar,
  ag.peran,
  ag.is_aktif
FROM anggota ag
WHERE ag.peran <> 'admin'
  AND (
    ag.is_aktif
    OR EXISTS (
      SELECT 1
      FROM acara_performer ap
      JOIN acara_jasa aj ON aj.id_acara_jasa = ap.id_acara_jasa
      JOIN acara      a  ON a.id_acara       = aj.id_acara
      WHERE ap.id_anggota = ag.id_anggota
        AND a.status <> 'dibatalkan'
        AND ($1::date IS NULL OR aj.tanggal >= $1::date)
        AND ($2::date IS NULL OR aj.tanggal <= $2::date)
    )
  )
ORDER BY ag.nama
`;

export interface BarisAnggota {
  id_anggota: number;
  nama: string;
  angkatan_unpar: number | null;
  peran: string;
  is_aktif: boolean;
}

export async function tabelAnggota(rentang: RentangTanggal): Promise<BarisAnggota[]> {
  return jalankan<BarisAnggota>(SQL_TABEL_ANGGOTA, rentang);
}

// =====================================================================
// Bagian "Testimoni": sebaran bintang (hanya yang disetujui) dan jumlah per status,
// dari testimoni yang masuk (tanggal_input) di rentang.
// =====================================================================
export const SQL_TESTIMONI = `
SELECT
  COUNT(*) FILTER (WHERE t.status = 'disetujui' AND t.rating = 1)::int AS bintang_1,
  COUNT(*) FILTER (WHERE t.status = 'disetujui' AND t.rating = 2)::int AS bintang_2,
  COUNT(*) FILTER (WHERE t.status = 'disetujui' AND t.rating = 3)::int AS bintang_3,
  COUNT(*) FILTER (WHERE t.status = 'disetujui' AND t.rating = 4)::int AS bintang_4,
  COUNT(*) FILTER (WHERE t.status = 'disetujui' AND t.rating = 5)::int AS bintang_5,
  COUNT(*) FILTER (WHERE t.status = 'menunggu')::int                   AS menunggu,
  COUNT(*) FILTER (WHERE t.status = 'disetujui')::int                  AS disetujui,
  COUNT(*) FILTER (WHERE t.status = 'ditolak')::int                    AS ditolak
FROM testimoni t
WHERE ($1::date IS NULL OR t.tanggal_input::date >= $1::date)
  AND ($2::date IS NULL OR t.tanggal_input::date <= $2::date)
`;

export interface BagianTestimoni {
  sebaran: Record<1 | 2 | 3 | 4 | 5, number>;
  status: { menunggu: number; disetujui: number; ditolak: number };
}

export async function bagianTestimoni(rentang: RentangTanggal): Promise<BagianTestimoni> {
  const [b] = await jalankan<Record<string, number>>(SQL_TESTIMONI, rentang);
  return {
    sebaran: { 1: b.bintang_1, 2: b.bintang_2, 3: b.bintang_3, 4: b.bintang_4, 5: b.bintang_5 },
    status: { menunggu: b.menunggu, disetujui: b.disetujui, ditolak: b.ditolak },
  };
}

// =====================================================================
// Tabel "Rekap event": satu baris per event di rentang (termasuk yang dibatalkan).
// tanggal_mulai / tanggal_selesai, daftar jasa, dan kecukupan performer dihitung dari semua hari event.
// Kecukupan: per jasa (bukan "Tidak spesifik") terisi = jumlah performer, paling banyak min_performer.
// Urut tanggal mulai; event tanpa hari di paling bawah.
// =====================================================================
export const SQL_REKAP_EVENT = `
SELECT
  a.id_acara,
  a.nama_acara,
  a.tipe_acara,
  a.nama_klien,
  a.status,
  to_char(MIN(aj.tanggal), 'YYYY-MM-DD')                         AS tanggal_mulai,
  to_char(MAX(aj.tanggal), 'YYYY-MM-DD')                         AS tanggal_selesai,
  COALESCE(string_agg(DISTINCT j.nama, ', ' ORDER BY j.nama), 'Tanpa layanan') AS jasa,
  COALESCE(SUM(j.min_performer) FILTER (WHERE NOT aj.is_tidak_spesifik), 0)::int AS performer_dibutuhkan,
  COALESCE(SUM(LEAST(
    j.min_performer,
    (SELECT COUNT(*) FROM acara_performer ap WHERE ap.id_acara_jasa = aj.id_acara_jasa)
  )) FILTER (WHERE NOT aj.is_tidak_spesifik), 0)::int           AS performer_terisi
FROM acara a
LEFT JOIN acara_jasa aj ON aj.id_acara = a.id_acara
LEFT JOIN jasa       j  ON j.id_jasa   = aj.id_jasa
WHERE ($1::date IS NULL AND $2::date IS NULL)
   OR EXISTS (
        SELECT 1
        FROM acara_jasa r
        WHERE r.id_acara = a.id_acara
          AND ($1::date IS NULL OR r.tanggal >= $1::date)
          AND ($2::date IS NULL OR r.tanggal <= $2::date)
      )
GROUP BY a.id_acara
ORDER BY MIN(aj.tanggal) NULLS LAST, a.id_acara
`;

export interface BarisRekapEvent {
  id_acara: number;
  nama_acara: string;
  tipe_acara: "job_external" | "listra";
  nama_klien: string | null;
  status: "aktif" | "dibatalkan";
  tanggal_mulai: string | null;
  tanggal_selesai: string | null;
  jasa: string;
  performer_dibutuhkan: number;
  performer_terisi: number;
}

export async function tabelRekapEvent(rentang: RentangTanggal): Promise<BarisRekapEvent[]> {
  return jalankan<BarisRekapEvent>(SQL_REKAP_EVENT, rentang);
}
