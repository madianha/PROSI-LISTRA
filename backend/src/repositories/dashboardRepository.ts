import { pool } from "../db";
import type { RentangTanggal } from "./acaraRepository";
import type { AnggotaDasar, JasaDasar, TestimoniDasar } from "../services/dashboard";

// Daftar mentah untuk Dashboard; angka-angkanya dihitung di services/dashboard.ts.
// count() di PostgreSQL = bigint, yang dikirim pg sebagai teks: selalu ::int supaya jadi number.

/** Semua jasa + jumlah penguasa (anggota aktif, bukan Admin, yang punya jasa ini di spesialisasi). */
export async function listJasaDashboard(): Promise<JasaDasar[]> {
  const result = await pool.query<JasaDasar>(
    `SELECT j.id_jasa, j.nama, j.tipe_jasa, j.is_aktif, j.min_performer,
            COUNT(s.id_anggota) FILTER (WHERE a.is_aktif AND a.peran <> 'admin')::int AS penguasa
     FROM jasa j
     LEFT JOIN spesialisasi s ON s.id_jasa = j.id_jasa
     LEFT JOIN anggota a ON a.id_anggota = s.id_anggota
     GROUP BY j.id_jasa
     ORDER BY j.nama`
  );
  return result.rows;
}

/** Semua anggota kecuali akun Admin. */
export async function listAnggotaDashboard(): Promise<AnggotaDasar[]> {
  const result = await pool.query<AnggotaDasar>(
    `SELECT id_anggota, nama, angkatan_unpar, peran, is_aktif
     FROM anggota
     WHERE peran <> 'admin'
     ORDER BY nama`
  );
  return result.rows;
}

/** Testimoni yang masuk (tanggal_input) di rentang; tanpa batas = semua. */
export async function listTestimoniDashboard(rentang: RentangTanggal): Promise<TestimoniDasar[]> {
  const syarat: string[] = [];
  const values: string[] = [];
  if (rentang.dari) {
    values.push(rentang.dari);
    syarat.push(`tanggal_input::date >= $${values.length}`);
  }
  if (rentang.sampai) {
    values.push(rentang.sampai);
    syarat.push(`tanggal_input::date <= $${values.length}`);
  }
  const where = syarat.length ? `WHERE ${syarat.join(" AND ")}` : "";
  const result = await pool.query<TestimoniDasar>(`SELECT rating, status FROM testimoni ${where}`, values);
  return result.rows;
}
