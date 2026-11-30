import type { Request, Response } from "express";
import { listAcara } from "../repositories/acaraRepository";
import { listAnggotaDashboard, listJasaDashboard, listTestimoniDashboard } from "../repositories/dashboardRepository";
import { susunDashboard } from "../services/dashboard";
import { bacaRentang } from "../validation/acaraValidation";

/** GET /api/dashboard?dari=YYYY-MM-DD&sampai=YYYY-MM-DD (keduanya opsional; tanpa keduanya = semua data). */
export async function getDashboard(req: Request, res: Response): Promise<void> {
  const rentang = bacaRentang(req.query);
  if (!rentang.ok) {
    res.status(400).json({ message: rentang.message });
    return;
  }
  try {
    const [acara, jasa, anggota, testimoni] = await Promise.all([
      listAcara(rentang.rentang),
      listJasaDashboard(),
      listAnggotaDashboard(),
      listTestimoniDashboard(rentang.rentang),
    ]);
    res.json(susunDashboard({ acara, jasa, anggota, testimoni }, rentang.rentang));
  } catch (error) {
    console.error("Gagal memuat dashboard:", error);
    res.status(500).json({ message: "Terjadi kesalahan pada server." });
  }
}
