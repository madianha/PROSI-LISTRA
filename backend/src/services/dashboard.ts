import type { Acara, RentangTanggal } from "../repositories/acaraRepository";

// Semua angka Dashboard dihitung di sini dari daftar mentah, supaya aturan hitungnya bisa dites tanpa database.
// Aturan (spec Dashboard & Laporan):
// - Event masuk bila punya minimal satu hari di rentang (sama dengan GET /api/acara).
// - Hitungan per baris (pentas, penampilan, anggota tampil) hanya dari hari yang tanggalnya di rentang.
// - Event dibatalkan hanya dihitung di "Dibatalkan" (dan tetap ada di daftar acara).
// - Akun Admin tidak pernah ikut terhitung.

export interface JasaDasar {
  id_jasa: number;
  nama: string;
  tipe_jasa: "tari" | "musik";
  is_aktif: boolean;
  min_performer: number;
  penguasa: number; // anggota aktif (bukan Admin) yang punya jasa ini di spesialisasi
}

export interface AnggotaDasar {
  id_anggota: number;
  nama: string;
  angkatan_unpar: number | null;
  peran: string;
  is_aktif: boolean;
}

export interface TestimoniDasar {
  rating: number | null;
  status: "menunggu" | "disetujui" | "ditolak";
}

export interface DataDashboard {
  acara: Acara[];
  jasa: JasaDasar[];
  anggota: AnggotaDasar[]; // tanpa Admin
  testimoni: TestimoniDasar[]; // yang masuk di rentang
}

export interface Dashboard {
  rentang: { dari: string | null; sampai: string | null };
  ringkasan: {
    event: { total: number; job_external: number; listra: number; dibatalkan: number };
    pentas: { total: number; tari: number; musik: number };
    anggota: { tampil: number; aktif: number };
  };
  jasa: (JasaDasar & { dipentaskan: number; anggota_tampil: number })[];
  anggota: (AnggotaDasar & { penampilan: number; event: number })[];
  testimoni: {
    rata_rata: number | null;
    jumlah_berating: number;
    sebaran: Record<1 | 2 | 3 | 4 | 5, number>;
    status: { menunggu: number; disetujui: number; ditolak: number };
  };
  acara: Acara[];
}

const urutBanyakLaluNama = <T extends { nama: string }>(banyak: (x: T) => number) => (a: T, b: T) =>
  banyak(b) - banyak(a) || a.nama.localeCompare(b.nama, "id");

export function susunDashboard(data: DataDashboard, rentang: RentangTanggal): Dashboard {
  const diRentang = (tanggal: string) =>
    (!rentang.dari || tanggal >= rentang.dari) && (!rentang.sampai || tanggal <= rentang.sampai);
  const aktif = data.acara.filter((a) => a.status !== "dibatalkan");

  const perJasa = new Map<number, { dipentaskan: number; anggota: Set<number> }>();
  const perAnggota = new Map<number, { penampilan: number; event: Set<number> }>();
  const pentas = { total: 0, tari: 0, musik: 0 };

  for (const a of aktif) {
    for (const r of a.acara_jasa) {
      if (!diRentang(r.tanggal)) continue;
      const j = r.jasa ? perJasa.get(r.jasa.id_jasa) ?? { dipentaskan: 0, anggota: new Set<number>() } : null;
      if (r.jasa && j) {
        perJasa.set(r.jasa.id_jasa, j);
        j.dipentaskan += 1;
        pentas.total += 1;
        pentas[r.jasa.tipe_jasa] += 1;
      }
      for (const p of r.acara_performer) {
        // non-anggota (nama_performer) dan akun Admin tidak dihitung
        if (p.id_anggota === null || p.anggota?.peran === "admin") continue;
        j?.anggota.add(p.id_anggota);
        const hitung = perAnggota.get(p.id_anggota) ?? { penampilan: 0, event: new Set<number>() };
        hitung.penampilan += 1;
        hitung.event.add(a.id_acara);
        perAnggota.set(p.id_anggota, hitung);
      }
    }
  }

  const jasa = data.jasa
    .map((j) => ({ ...j, dipentaskan: perJasa.get(j.id_jasa)?.dipentaskan ?? 0, anggota_tampil: perJasa.get(j.id_jasa)?.anggota.size ?? 0 }))
    .filter((j) => j.is_aktif || j.dipentaskan > 0)
    .sort(urutBanyakLaluNama((j) => j.dipentaskan));

  const anggota = data.anggota
    .filter((a) => a.peran !== "admin")
    .map((a) => ({ ...a, penampilan: perAnggota.get(a.id_anggota)?.penampilan ?? 0, event: perAnggota.get(a.id_anggota)?.event.size ?? 0 }))
    .filter((a) => a.is_aktif || a.penampilan > 0)
    .sort(urutBanyakLaluNama((a) => a.penampilan));
  const anggotaAktif = anggota.filter((a) => a.is_aktif);

  const berating = data.testimoni.filter((t) => t.status === "disetujui" && t.rating !== null);
  const sebaran = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const t of berating) sebaran[t.rating as 1 | 2 | 3 | 4 | 5] += 1;
  const status = { menunggu: 0, disetujui: 0, ditolak: 0 };
  for (const t of data.testimoni) status[t.status] += 1;
  const jumlahRating = berating.reduce((n, t) => n + (t.rating as number), 0);

  return {
    rentang: { dari: rentang.dari ?? null, sampai: rentang.sampai ?? null },
    ringkasan: {
      event: {
        total: data.acara.length,
        job_external: aktif.filter((a) => a.tipe_acara === "job_external").length,
        listra: aktif.filter((a) => a.tipe_acara === "listra").length,
        dibatalkan: data.acara.length - aktif.length,
      },
      pentas,
      anggota: { tampil: anggotaAktif.filter((a) => a.penampilan > 0).length, aktif: anggotaAktif.length },
    },
    jasa,
    anggota,
    testimoni: {
      rata_rata: berating.length ? Math.round((jumlahRating / berating.length) * 100) / 100 : null,
      jumlah_berating: berating.length,
      sebaran,
      status,
    },
    acara: data.acara,
  };
}
