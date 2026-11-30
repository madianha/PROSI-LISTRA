import { fireEvent, screen, waitFor } from "@solidjs/testing-library";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderRoute } from "../../test/renderRoute";

vi.mock("../../api/acara", () => ({ getAcara: vi.fn(), cancelAcara: vi.fn(), updateAcara: vi.fn(), listAcara: vi.fn() }));
vi.mock("../../utils/laporanPdf", () => ({ unduhPdfEvent: vi.fn() }));

import InternalAcaraDetail from "./acara-detail";
import { getAcara } from "../../api/acara";
import { unduhPdfEvent } from "../../utils/laporanPdf";

const acara = (status) => ({
  id_acara: 5,
  tipe_acara: "job_external",
  nama_acara: "Resepsi Pernikahan Keluarga Wijaya",
  nama_klien: "Keluarga Wijaya",
  lokasi: "Gedung Resepsi, Bandung",
  is_privat: false,
  status,
  alasan_batal: status === "dibatalkan" ? "Klien membatalkan" : null,
  cancelled_at: status === "dibatalkan" ? "2026-11-28T05:00:00.000Z" : null,
  acara_pj: [],
  acara_jasa: [],
  tanggal_mulai: "2026-12-12",
  tanggal_selesai: "2026-12-13",
  kecukupan: { terisi: 0, dibutuhkan: 0, kurang: 0 },
});

beforeEach(() => vi.resetAllMocks());

describe("Detail Event: Unduh PDF", () => {
  it.each(["aktif", "dibatalkan"])("tombol Unduh PDF ada untuk event %s dan mengunduh event ini", async (status) => {
    const data = acara(status);
    getAcara.mockResolvedValue(data);
    renderRoute(InternalAcaraDetail, { path: "/internal/kalender/:id", url: "/internal/kalender/5" });

    fireEvent.click(await screen.findByRole("button", { name: "Unduh PDF" }));

    await waitFor(() => expect(unduhPdfEvent).toHaveBeenCalledWith(data));
  });
});

describe("Detail Event: event tanpa hari", () => {
  it("tanggal ditulis 'Belum ada tanggal', bukan Invalid Date", async () => {
    getAcara.mockResolvedValue({ ...acara("aktif"), tanggal_mulai: null, tanggal_selesai: null });
    renderRoute(InternalAcaraDetail, { path: "/internal/kalender/:id", url: "/internal/kalender/5" });

    expect(await screen.findByText(/Belum ada tanggal/)).toBeTruthy();
    expect(screen.queryByText(/Invalid Date/)).toBeNull();
  });
});
