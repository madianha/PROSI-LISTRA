import type { Request, Response } from "express";
import {
  bagianTestimoni,
  kartuAnggotaTampil,
  kartuEvent,
  kartuPentas,
  kartuRating,
  tabelAnggota,
  tabelJasa,
  tabelRekapEvent,
} from "../repositories/dashboardRepository";
import { bacaRentang } from "../validation/acaraValidation";

/** GET /api/dashboard?dari=YYYY-MM-DD&sampai=YYYY-MM-DD (keduanya opsional; tanpa keduanya = semua data). */
export async function getDashboard(req: Request, res: Response): Promise<void> {
  const rentang = bacaRentang(req.query);
  if (!rentang.ok) {
    res.status(400).json({ message: rentang.message });
    return;
  }
  const r = rentang.rentang;
  try {
    // satu blok SQL per kartu / tabel (lihat dashboardRepository.ts); di sini hanya dikumpulkan jadi satu jawaban
    const [event, pentas, rating, anggotaTampil, jasa, anggota, testimoni, acara] = await Promise.all([
      kartuEvent(r),
      kartuPentas(r),
      kartuRating(r),
      kartuAnggotaTampil(r),
      tabelJasa(r),
      tabelAnggota(r),
      bagianTestimoni(r),
      tabelRekapEvent(r),
    ]);
    res.json({
      rentang: { dari: r.dari ?? null, sampai: r.sampai ?? null },
      ringkasan: { event, pentas, anggota: anggotaTampil },
      jasa,
      anggota,
      testimoni: { ...rating, ...testimoni },
      acara,
    });
  } catch (error) {
    console.error("Gagal memuat dashboard:", error);
    res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
}
