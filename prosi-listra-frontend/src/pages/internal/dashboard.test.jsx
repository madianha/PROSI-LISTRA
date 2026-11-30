import { fireEvent, screen, waitFor, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderRoute } from "../../test/renderRoute";

vi.mock("../../api/dashboard", () => ({ getDashboard: vi.fn() }));
vi.mock("../../utils/laporanPdf", () => ({ unduhPdfBagian: vi.fn(), unduhPdfEvent: vi.fn() }));

import InternalDashboard from "./dashboard";
import { getDashboard } from "../../api/dashboard";
import { unduhPdfBagian, unduhPdfEvent } from "../../utils/laporanPdf";

const acara = {
  id_acara: 7,
  tipe_acara: "job_external",
  nama_acara: "Festival Budaya Kota Bandung",
  nama_klien: "Dinas Kebudayaan",
  lokasi: "Taman Budaya",
  is_privat: false,
  status: "aktif",
  alasan_batal: null,
  cancelled_at: null,
  acara_pj: [],
  acara_jasa: [],
  tanggal_mulai: "2026-11-15",
  tanggal_selesai: "2026-11-17",
  kecukupan: { terisi: 7, dibutuhkan: 11, kurang: 4 },
};

const DATA = {
  rentang: { dari: "2026-10-30", sampai: "2026-11-28" },
  ringkasan: {
    event: { total: 10, job_external: 7, listra: 2, dibatalkan: 1 },
    pentas: { total: 18, tari: 11, musik: 7 },
    anggota: { tampil: 14, aktif: 16 },
  },
  jasa: [{ id_jasa: 9, nama: "Angklung Kreasi", tipe_jasa: "musik", is_aktif: true, dipentaskan: 5, anggota_tampil: 4, penguasa: 2, min_performer: 6 }],
  anggota: [{ id_anggota: 15, nama: "Rina Oktaviani", angkatan_unpar: 2024, peran: "anggota", is_aktif: true, penampilan: 6, event: 6 }],
  testimoni: { rata_rata: 4.75, jumlah_berating: 4, sebaran: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 3 }, status: { menunggu: 1, disetujui: 4, ditolak: 1 } },
  acara: [acara],
};

const bagian = (nama) => screen.getByRole("region", { name: nama });
const tampilkan = () => renderRoute(InternalDashboard, { path: "/internal/dashboard" });

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-28T10:00:00"));
  getDashboard.mockResolvedValue(DATA);
});
afterEach(() => vi.useRealTimers());

describe("Dashboard", () => {
  it("default 30 hari terakhir; angka dari API tampil", async () => {
    tampilkan();

    expect(await screen.findByText("14 / 16")).toBeTruthy();
    expect(getDashboard.mock.calls[0][0]).toEqual({ dari: "2026-10-30", sampai: "2026-11-28" });
    expect(within(bagian("Ringkasan")).getByText("4,75 / 5")).toBeTruthy();
    expect(within(bagian("Testimoni")).getByText("4,75 / 5")).toBeTruthy();
    expect(screen.getByText("30 Okt – 28 Nov 2026")).toBeTruthy();
    expect(screen.getByRole("button", { name: "30 hari terakhir" }).getAttribute("aria-pressed")).toBe("true");
    const ringkasan = bagian("Ringkasan");
    expect(within(ringkasan).getByText("14 / 16")).toBeTruthy();
    expect(within(ringkasan).getByText("Job External 7 · Acara LISTRA 2 · Dibatalkan 1")).toBeTruthy();
    expect(within(ringkasan).getByText("Tari 11 · Musik 7")).toBeTruthy();
    expect(within(bagian("Anggota")).getByText("Rina Oktaviani")).toBeTruthy();
    expect(within(bagian("Testimoni")).getByText("Masuk di rentang ini: Menunggu 1 · Disetujui 4 · Ditolak 1")).toBeTruthy();
    const link = within(bagian("Rekap event")).getByRole("link", { name: "Festival Budaya Kota Bandung" });
    expect(link.getAttribute("href")).toBe("/internal/kalender/7");
  });

  it("ganti preset memuat ulang dengan rentang baru", async () => {
    tampilkan();
    await screen.findByText("14 / 16");

    fireEvent.click(screen.getByRole("button", { name: "1 tahun terakhir" }));
    await waitFor(() => expect(getDashboard).toHaveBeenCalledTimes(2));
    expect(getDashboard.mock.calls[1][0]).toEqual({ dari: "2025-11-29", sampai: "2026-11-28" });

    fireEvent.click(screen.getByRole("button", { name: "Semua data" }));
    await waitFor(() => expect(getDashboard).toHaveBeenCalledTimes(3));
    expect(getDashboard.mock.calls[2][0]).toEqual({});
    expect(await screen.findByText("Semua data", { selector: "p" })).toBeTruthy();
  });

  it("respons lama yang telat tidak menimpa rentang baru", async () => {
    let selesaikanLama;
    getDashboard
      .mockImplementationOnce(() => new Promise((resolve) => (selesaikanLama = resolve)))
      .mockResolvedValueOnce({ ...DATA, ringkasan: { ...DATA.ringkasan, anggota: { tampil: 9, aktif: 16 } } });
    tampilkan();

    fireEvent.click(screen.getByRole("button", { name: "1 tahun terakhir" }));
    expect(await screen.findByText("9 / 16")).toBeTruthy();
    selesaikanLama(DATA);
    await Promise.resolve();

    expect(screen.queryByText("14 / 16")).toBeNull();
    expect(screen.getByText("9 / 16")).toBeTruthy();
  });

  it("selama rentang baru dimuat, tombol PDF bagian nonaktif (angka lama tidak diberi label rentang baru)", async () => {
    let selesai;
    getDashboard.mockResolvedValueOnce(DATA).mockImplementationOnce(() => new Promise((resolve) => (selesai = resolve)));
    tampilkan();
    await screen.findByText("14 / 16");

    fireEvent.click(screen.getByRole("button", { name: "Semua data" }));
    await waitFor(() => expect(getDashboard).toHaveBeenCalledTimes(2));
    const tombol = within(bagian("Jasa")).getByRole("button", { name: "Unduh PDF" });
    expect(tombol.disabled).toBe(true);
    fireEvent.click(tombol);
    expect(unduhPdfBagian).not.toHaveBeenCalled();

    selesai({ ...DATA, rentang: { dari: null, sampai: null } });
    await waitFor(() => expect(within(bagian("Jasa")).getByRole("button", { name: "Unduh PDF" }).disabled).toBe(false));
  });

  it("gagal memuat: pesan + Coba lagi memanggil ulang", async () => {
    getDashboard.mockRejectedValueOnce(new Error("Tidak bisa terhubung ke server. Coba lagi nanti."));
    tampilkan();

    expect(await screen.findByText(/Tidak bisa terhubung ke server/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Coba lagi" }));

    expect(await screen.findByText("14 / 16")).toBeTruthy();
    expect(getDashboard).toHaveBeenCalledTimes(2);
  });

  it("Unduh PDF memanggil unduhPdfBagian dengan bagian, data, dan pilihan rentang", async () => {
    tampilkan();
    await screen.findByText("14 / 16");

    fireEvent.click(within(bagian("Jasa")).getByRole("button", { name: "Unduh PDF" }));

    await waitFor(() =>
      expect(unduhPdfBagian).toHaveBeenCalledWith("jasa", DATA, {
        label: "30 hari terakhir",
        rentang: { dari: "2026-10-30", sampai: "2026-11-28" },
      }),
    );
    fireEvent.click(within(bagian("Rekap event")).getByRole("button", { name: "Unduh PDF event Festival Budaya Kota Bandung" }));
    await waitFor(() => expect(unduhPdfEvent).toHaveBeenCalledWith(acara));
  });

  it("PDF gagal: pesan di dekat tombol, tombol aktif lagi", async () => {
    unduhPdfBagian.mockRejectedValue(new Error("jsPDF gagal"));
    vi.spyOn(console, "error").mockImplementation(() => {});
    tampilkan();
    await screen.findByText("14 / 16");
    const tombol = within(bagian("Anggota")).getByRole("button", { name: "Unduh PDF" });

    fireEvent.click(tombol);

    expect(await within(bagian("Anggota")).findByRole("alert")).toHaveProperty("textContent", "Gagal membuat PDF. Coba lagi.");
    expect(tombol.disabled).toBe(false);
  });

  it("section kosong: tombol PDF nonaktif", async () => {
    getDashboard.mockResolvedValue({
      ...DATA,
      acara: [],
      testimoni: { rata_rata: null, jumlah_berating: 0, sebaran: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, status: { menunggu: 0, disetujui: 0, ditolak: 0 } },
    });
    tampilkan();

    expect(await within(await screen.findByRole("region", { name: "Rekap event" })).findByText("Tidak ada event di rentang ini.")).toBeTruthy();
    expect(within(bagian("Rekap event")).getByRole("button", { name: "Unduh PDF" }).disabled).toBe(true);
    expect(within(bagian("Testimoni")).getByText("Belum ada testimoni di rentang ini.")).toBeTruthy();
    expect(within(bagian("Testimoni")).getByRole("button", { name: "Unduh PDF" }).disabled).toBe(true);
    expect(within(bagian("Ringkasan")).getByRole("button", { name: "Unduh PDF" }).disabled).toBe(false);
  });

  it("ada testimoni masuk tapi belum ada yang berating disetujui", async () => {
    getDashboard.mockResolvedValue({
      ...DATA,
      testimoni: { rata_rata: null, jumlah_berating: 0, sebaran: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, status: { menunggu: 1, disetujui: 0, ditolak: 1 } },
    });
    tampilkan();

    const testimoni = await screen.findByRole("region", { name: "Testimoni" });
    expect(await within(testimoni).findByText("Belum ada testimoni berating di rentang ini.")).toBeTruthy();
    expect(within(testimoni).getByRole("button", { name: "Unduh PDF" }).disabled).toBe(false);
  });

  it("Penguasa kurang dari minimal berwarna merah", async () => {
    tampilkan();
    await screen.findByText("14 / 16");

    expect(within(bagian("Jasa")).getByText("2").className).toContain("text-red-700");
  });
});
