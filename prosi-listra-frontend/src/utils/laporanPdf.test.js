import { beforeEach, describe, expect, it, vi } from "vitest";

// jsPDF palsu: mencatat teks, tabel, halaman, dan nama file yang disimpan
const { doc, autoTable, jsPDF } = vi.hoisted(() => {
  const doc = {
    text: vi.fn(),
    setFont: vi.fn(),
    setFontSize: vi.fn(),
    setTextColor: vi.fn(),
    addImage: vi.fn(),
    addPage: vi.fn(),
    setPage: vi.fn(),
    save: vi.fn(),
    getNumberOfPages: vi.fn(() => 1),
    splitTextToSize: vi.fn((teks) => [teks]),
    internal: { pageSize: { getWidth: () => 210, getHeight: () => 297 } },
    lastAutoTable: { finalY: 60 },
  };
  return { doc, autoTable: vi.fn(), jsPDF: vi.fn(function () { return doc; }) };
});
vi.mock("jspdf", () => ({ jsPDF }));
vi.mock("jspdf-autotable", () => ({ default: autoTable }));

import { unduhPdfBagian, unduhPdfEvent } from "./laporanPdf";
import { isiTabel, KETERANGAN_JASA, KOLOM_JASA } from "./laporan";

const PILIHAN_30 = { label: "30 hari terakhir", rentang: { dari: "2026-10-30", sampai: "2026-11-28" } };

const dashboard = {
  rentang: { dari: "2026-10-30", sampai: "2026-11-28" },
  ringkasan: {
    event: { total: 4, job_external: 2, listra: 1, dibatalkan: 1 },
    pentas: { total: 4, tari: 3, musik: 1 },
    anggota: { tampil: 6, aktif: 16 },
  },
  jasa: [{ id_jasa: 9, nama: "Angklung Kreasi", tipe_jasa: "musik", is_aktif: true, dipentaskan: 3, penguasa: 3, min_performer: 6 }],
  anggota: [{ id_anggota: 15, nama: "Rina Oktaviani", angkatan_unpar: 2024, peran: "anggota", is_aktif: true }],
  testimoni: { rata_rata: 4.75, jumlah_berating: 4, sebaran: { 1: 0, 2: 0, 3: 0, 4: 1, 5: 3 }, status: { menunggu: 1, disetujui: 4, ditolak: 1 } },
  acara: [],
};

const acaraDasar = {
  id_acara: 8,
  tipe_acara: "listra",
  nama_acara: "Latihan",
  nama_klien: null,
  lokasi: null,
  is_privat: false,
  status: "aktif",
  alasan_batal: null,
  cancelled_at: null,
  acara_pj: [],
  acara_jasa: [],
  tanggal_mulai: null,
  tanggal_selesai: null,
  kecukupan: { terisi: 0, dibutuhkan: 0, kurang: 0 },
};

const semuaTeks = () => [
  ...doc.text.mock.calls.flatMap(([teks]) => (Array.isArray(teks) ? teks : [teks]).map(String)),
  ...autoTable.mock.calls.flatMap(([, opsi]) => [...(opsi.head ?? []).flat(), ...(opsi.body ?? []).flat()].map(String)),
];

beforeEach(() => {
  vi.clearAllMocks();
  doc.lastAutoTable.finalY = 60;
  doc.getNumberOfPages.mockReturnValue(1);
  doc.splitTextToSize.mockImplementation((teks) => [teks]);
  // logo gagal dimuat: PDF tetap dibuat tanpa logo
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
});

describe("PDF per section", () => {
  it("Layanan: landscape, tabel memakai KOLOM_JASA, baris rentang, nama file mengikuti rentang", async () => {
    await unduhPdfBagian("jasa", dashboard, PILIHAN_30);

    expect(jsPDF).toHaveBeenCalledWith(expect.objectContaining({ orientation: "landscape", format: "a4" }));
    const [, opsi] = autoTable.mock.calls[0];
<<<<<<< HEAD
    expect(opsi.head).toEqual([["Layanan", "Jenis", "Dipentaskan", "Anggota tampil", "Anggota menguasai", "Min. performer"]]);
=======
    expect(opsi.head).toEqual([["Jasa", "Jenis", "Dipentaskan", "Anggota menguasai", "Min. performer"]]);
>>>>>>> 668ef60c99d5ee52f55089f301e45ddee43cb5db
    expect(opsi.body).toEqual(isiTabel(KOLOM_JASA, dashboard.jasa));
    expect(opsi.headStyles.fillColor).toEqual([57, 0, 10]);
    expect(semuaTeks()).toContain("Layanan");
    expect(semuaTeks()).toContain("30 hari terakhir · 30 Okt – 28 Nov 2026");
    expect(doc.save).toHaveBeenCalledWith("listra-layanan-2026-10-30_2026-11-28.pdf");
  });

  it("Layanan: sel Anggota menguasai yang kurang ditulis merah tebal seperti di layar; keterangan di bawah tabel", async () => {
    await unduhPdfBagian("jasa", dashboard, PILIHAN_30);

    const [, opsi] = autoTable.mock.calls[0];
    const sel = (kolom) => ({ section: "body", column: { index: kolom }, row: { index: 0 }, cell: { styles: {} } });
    const menguasai = sel(3); // Angklung Kreasi: 3 anggota menguasai < min 6
    opsi.didParseCell(menguasai);
    expect(menguasai.cell.styles).toEqual({ textColor: [185, 28, 28], fontStyle: "bold" });
    const nama = sel(0);
    opsi.didParseCell(nama);
    expect(nama.cell.styles).toEqual({});
    expect(semuaTeks()).toContain(KETERANGAN_JASA);
  });

  it("rentang pilihan sendiri (tanpa label preset): baris rentang hanya tanggal", async () => {
    await unduhPdfBagian("jasa", dashboard, { label: null, rentang: { dari: "2026-11-01", sampai: "2026-11-20" } });

    expect(semuaTeks()).toContain("1–20 Nov 2026");
    expect(doc.save).toHaveBeenCalledWith("listra-layanan-2026-11-01_2026-11-20.pdf");
  });

  it("semua data: baris rentang 'Semua data', nama file -semua", async () => {
    await unduhPdfBagian("anggota", dashboard, { label: "Semua data", rentang: {} });

    expect(semuaTeks()).toContain("Semua data");
    expect(doc.save).toHaveBeenCalledWith("listra-anggota-semua.pdf");
  });

  it("Ringkasan & Testimoni: portrait, rating ditulis angka tanpa bintang", async () => {
    await unduhPdfBagian("ringkasan", dashboard, PILIHAN_30);
    await unduhPdfBagian("testimoni", dashboard, PILIHAN_30);

    expect(jsPDF.mock.calls.map(([opsi]) => opsi.orientation)).toEqual(["portrait", "portrait"]);
    const teks = semuaTeks();
    expect(teks).toContain("4,75 / 5");
    expect(teks.some((t) => t.includes("★"))).toBe(false);
    expect(teks).toContain("Masuk di rentang ini: Menunggu 1 · Disetujui 4 · Ditolak 1");
  });

  it("footer 'Halaman x dari y' di setiap halaman", async () => {
    doc.getNumberOfPages.mockReturnValue(2);

    await unduhPdfBagian("rekap-event", dashboard, PILIHAN_30);

    expect(doc.setPage.mock.calls.map(([n]) => n)).toEqual([1, 2]);
    expect(semuaTeks()).toEqual(expect.arrayContaining(["Halaman 1 dari 2", "Halaman 2 dari 2"]));
  });
});

describe("judul panjang", () => {
  it("judul dibungkus ke lebar halaman, baris di bawahnya ikut turun", async () => {
    // jsPDF mengukur teks; di sini anggap judul ini butuh 3 baris
    doc.splitTextToSize.mockImplementation((teks, lebar) => (teks.length > 60 ? ["Baris satu", "Baris dua", "Baris tiga"] : [teks]));
    const judulPanjang = "Festival Budaya Nusantara Kota Bandung dalam rangka Hari Jadi ke-216 bersama Dinas Kebudayaan";

    await unduhPdfBagian("ringkasan", { ...dashboard, acara: [] }, PILIHAN_30);
    const yBiasa = doc.text.mock.calls.find(([t]) => String(t).startsWith("Diunduh"))[2];
    vi.clearAllMocks();
    doc.splitTextToSize.mockImplementation((teks) => (teks.length > 60 ? ["Baris satu", "Baris dua", "Baris tiga"] : [teks]));
    const { unduhPdfEvent: unduh } = await import("./laporanPdf");
    await unduh({ ...acaraDasar, nama_acara: judulPanjang });

    const judul = doc.text.mock.calls.find(([t]) => Array.isArray(t) && t[0] === "Baris satu");
    expect(judul).toBeTruthy();
    const [lebarDiminta] = doc.splitTextToSize.mock.calls.find(([t]) => t === judulPanjang).slice(1);
    expect(lebarDiminta).toBeLessThanOrEqual(210 - 14 * 2);
    const yDiunduh = doc.text.mock.calls.find(([t]) => String(t).startsWith("Diunduh"))[2];
    expect(yDiunduh).toBeGreaterThan(yBiasa);
  });
});

describe("PDF per event", () => {
  const jasa = { id_jasa: 1, nama: "Tari Jaipong", tipe_jasa: "tari", min_performer: 4, is_aktif: true, kecocokan: [] };
  const baris = (id, tanggal) => ({
    id_acara_jasa: id,
    tanggal,
    jam_mulai: "16:00",
    jam_selesai: "18:00",
    is_tidak_spesifik: false,
    id_jasa: 1,
    jasa,
    acara_performer: [],
  });
  const acara = {
    id_acara: 5,
    tipe_acara: "job_external",
    nama_acara: "Resepsi Pernikahan Keluarga Wijaya",
    nama_klien: "Keluarga Wijaya",
    lokasi: "Gedung Resepsi, Bandung",
    is_privat: false,
    status: "aktif",
    alasan_batal: null,
    cancelled_at: null,
    acara_pj: [],
    acara_jasa: [baris(1, "2026-12-12"), baris(2, "2026-12-13")],
    tanggal_mulai: "2026-12-12",
    tanggal_selesai: "2026-12-13",
    kecukupan: { terisi: 0, dibutuhkan: 8, kurang: 8 },
  };

  it("portrait, judul = nama event, satu tabel per hari, tanpa baris rentang", async () => {
    await unduhPdfEvent(acara);

    expect(jsPDF).toHaveBeenCalledWith(expect.objectContaining({ orientation: "portrait", format: "a4" }));
    expect(semuaTeks()).toContain("Resepsi Pernikahan Keluarga Wijaya");
    const tabelHari = autoTable.mock.calls.filter(([, opsi]) => opsi.head);
    expect(tabelHari).toHaveLength(2);
    expect(tabelHari[0][1].head).toEqual([["Jam", "Layanan", "Performer", "Kecukupan"]]);
    expect(semuaTeks()).toEqual(expect.arrayContaining(["Hari 1 · Sab, 12 Des 2026", "Hari 2 · Min, 13 Des 2026", "Keluarga Wijaya"]));
    expect(semuaTeks().some((t) => t.includes("terakhir") || t === "Semua data")).toBe(false);
    expect(doc.save).toHaveBeenCalledWith("listra-event-5.pdf");
  });

  it("judul hari tidak tertinggal sendirian di bawah halaman: pindah ke halaman baru bersama tabelnya", async () => {
    doc.lastAutoTable.finalY = 254; // tabel sebelumnya berakhir dekat bawah halaman (A4 portrait = 297 mm)

    await unduhPdfEvent(acara);

    expect(doc.addPage).toHaveBeenCalled();
    const judul = doc.text.mock.calls.find(([t]) => t === "Hari 1 · Sab, 12 Des 2026");
    expect(judul[2]).toBe(20); // y = atas halaman baru
  });

  it("ada ruang cukup: judul hari tetap di halaman yang sama", async () => {
    await unduhPdfEvent(acara);

    expect(doc.addPage).not.toHaveBeenCalled();
  });

  it("tabel tiap hari memakai lebar kolom yang sama (Jam, Jasa, Kecukupan tetap; Performer sisanya)", async () => {
    await unduhPdfEvent(acara);

    const lebar = autoTable.mock.calls.filter(([, opsi]) => opsi.head).map(([, opsi]) => opsi.columnStyles);
    expect(lebar).toHaveLength(2);
    for (const kolom of [0, 1, 3]) expect(lebar[0]?.[kolom]?.cellWidth).toEqual(expect.any(Number));
    expect(lebar[0]?.[2]).toBeUndefined();
    expect(lebar[1]).toEqual(lebar[0]);
  });
});

describe("ukuran file", () => {
  it("PDF dikompres dan logo disisipkan dengan kompresi FAST", async () => {
    // logo berhasil dimuat, jadi addImage dipanggil
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));

    await unduhPdfBagian("ringkasan", dashboard, PILIHAN_30);
    await unduhPdfEvent(acaraDasar);

    expect(jsPDF.mock.calls.map(([opsi]) => opsi.compress)).toEqual([true, true]);
    expect(doc.addImage).toHaveBeenCalledTimes(2);
    // addImage(data, format, x, y, lebar, tinggi, alias, kompresi)
    expect(doc.addImage.mock.calls.map((argumen) => argumen[7])).toEqual(["FAST", "FAST"]);
  });
});
