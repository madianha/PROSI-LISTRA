// PDF Dashboard & Laporan (file asli lewat jsPDF, bukan dialog print).
// Modul ini dimuat dengan import() saat tombol Unduh PDF diklik, jadi jsPDF tidak ikut dimuat saat halaman dibuka.
// Isi tabel memakai definisi kolom yang sama dengan tabel di layar (utils/laporan.js).
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import logoUrl from "../img/logo-listra.png";
import {
  formatRating,
  hariEvent,
  infoEvent,
  isiTabel,
  KETERANGAN_JASA,
  KOLOM_ANGGOTA,
  KOLOM_JASA,
  KOLOM_REKAP,
  labelRentang,
  namaFilePdf,
  namaFilePdfEvent,
} from "./laporan";

// warna situs dalam RGB
const MARUN = [57, 0, 10];
const KREM = [245, 239, 235];
const TEKS = [48, 41, 41];
const ABU = [104, 88, 86];
const MERAH = [185, 28, 28]; // = text-red-700 di layar
const TEPI = 14; // margin kiri/kanan (mm)

const JUDUL = { ringkasan: "Ringkasan", jasa: "Layanan", anggota: "Anggota", testimoni: "Testimoni", "rekap-event": "Rekap event" };
const LANDSCAPE = new Set(["jasa", "anggota", "rekap-event"]);

const GAYA_TABEL = {
  styles: { font: "helvetica", fontSize: 9, textColor: TEKS },
  headStyles: { fillColor: MARUN, textColor: 255, fontStyle: "bold" },
  alternateRowStyles: { fillColor: KREM },
  margin: { left: TEPI, right: TEPI },
};

/** Logo sebagai byte PNG; null bila gagal dimuat (PDF tetap dibuat tanpa logo). */
async function muatLogo() {
  try {
    const res = await fetch(logoUrl);
    return res.ok ? new Uint8Array(await res.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

/** "28 Nov 2026, 14.05" */
const waktuSekarang = () =>
  new Date().toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

/** Kop: logo, LISTRA UNPAR, judul, lalu baris keterangan. Mengembalikan posisi y untuk isi. */
async function kop(doc, judul, keterangan) {
  const logo = await muatLogo();
  const x = logo ? TEPI + 17 : TEPI;
  // "FAST": logo dikompres (tanpa ini tiap PDF ±725 KB)
  if (logo) doc.addImage(logo, "PNG", TEPI, 10, 14, 14, undefined, "FAST");
  doc.setTextColor(...MARUN);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("LISTRA UNPAR", x, 15);
  doc.setFont("times", "bold"); // judul serif seperti di situs
  doc.setFontSize(16);
  // nama event bisa sampai 150 karakter: dibungkus ke lebar halaman, bukan terpotong di tepi
  const barisJudul = doc.splitTextToSize(judul, doc.internal.pageSize.getWidth() - x - TEPI);
  doc.text(barisJudul, x, 22);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...ABU);
  let y = 30 + (barisJudul.length - 1) * 7; // 7 mm per baris judul tambahan
  for (const baris of keterangan) {
    doc.text(baris, TEPI, y);
    y += 5;
  }
  return y + 2;
}

/** Tabel autotable bergaya situs; mengembalikan posisi y di bawah tabel. */
function tabel(doc, y, head, body, tambahan = {}) {
  autoTable(doc, { ...GAYA_TABEL, startY: y, head: head ? [head] : undefined, body, ...tambahan });
  return doc.lastAutoTable.finalY + 8;
}

/** Tabel dari definisi kolom (sama dengan layar); sel yang kurang (kolom.kurang) ditulis merah tebal. */
function tabelKolom(doc, y, kolom, data) {
  return tabel(doc, y, kolom.map((k) => k.judul), isiTabel(kolom, data), {
    didParseCell: (sel) => {
      if (sel.section === "body" && kolom[sel.column.index].kurang?.(data[sel.row.index])) {
        sel.cell.styles.textColor = MERAH;
        sel.cell.styles.fontStyle = "bold";
      }
    },
  });
}

/** Keterangan kecil di bawah tabel, dibungkus ke lebar halaman. */
function catatan(doc, teks, y) {
  if (y > doc.internal.pageSize.getHeight() - 20) {
    doc.addPage();
    y = 20;
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...ABU);
  doc.text(doc.splitTextToSize(teks, doc.internal.pageSize.getWidth() - TEPI * 2), TEPI, y - 3);
}

/** Satu baris teks; pindah halaman bila sudah dekat bawah. */
function paragraf(doc, teks, y, { tebal = false } = {}) {
  if (y > doc.internal.pageSize.getHeight() - 25) {
    doc.addPage();
    y = 20;
  }
  doc.setFont("helvetica", tebal ? "bold" : "normal");
  doc.setFontSize(10);
  doc.setTextColor(...TEKS);
  doc.text(teks, TEPI, y);
  return y + 6;
}

/** "Halaman x dari y" di bawah kanan setiap halaman. */
function footer(doc) {
  const jumlah = doc.getNumberOfPages();
  const lebar = doc.internal.pageSize.getWidth();
  const tinggi = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= jumlah; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...ABU);
    doc.text(`Halaman ${i} dari ${jumlah}`, lebar - TEPI, tinggi - 8, { align: "right" });
  }
}

const baruA4 = (orientation) => new jsPDF({ orientation, unit: "mm", format: "a4", compress: true });

function isiRingkasan(doc, y, d) {
  const { event, pentas, anggota } = d.ringkasan;
  const t = d.testimoni;
  tabel(
    doc,
    y,
    ["Bagian", "Angka", "Rincian"],
    [
      ["Event", String(event.total), `Job External ${event.job_external} · Acara LISTRA ${event.listra} · Dibatalkan ${event.dibatalkan}`],
      ["Pentas layanan", String(pentas.total), `Tari ${pentas.tari} · Musik ${pentas.musik}`],
      ["Rating", formatRating(t.rata_rata), t.jumlah_berating ? `dari ${t.jumlah_berating} testimoni` : "Belum ada testimoni berating"],
      ["Anggota tampil", `${anggota.tampil} / ${anggota.aktif}`, "anggota aktif"],
    ],
  );
}

function isiTestimoni(doc, y, d) {
  const t = d.testimoni;
  y = paragraf(
    doc,
    t.jumlah_berating
      ? `Rata-rata ${formatRating(t.rata_rata)} dari ${t.jumlah_berating} testimoni berating`
      : "Belum ada testimoni berating di rentang ini.",
    y,
  );
  y = tabel(doc, y + 2, ["Bintang", "Jumlah"], [5, 4, 3, 2, 1].map((n) => [String(n), String(t.sebaran[n] ?? 0)]));
  paragraf(doc, `Masuk di rentang ini: Menunggu ${t.status.menunggu} · Disetujui ${t.status.disetujui} · Ditolak ${t.status.ditolak}`, y);
}

/**
 * PDF satu section dashboard.
 * pilihan = { label: label preset, atau null untuk tanggal pilihan sendiri; rentang: { dari, sampai } }.
 */
export async function buatPdfBagian(bagian, dashboard, pilihan) {
  const doc = baruA4(LANDSCAPE.has(bagian) ? "landscape" : "portrait");
  const baris = pilihan.rentang?.dari ? [pilihan.label, labelRentang(pilihan.rentang)].filter(Boolean).join(" · ") : "Semua data";
  const y = await kop(doc, JUDUL[bagian], [baris, `Diunduh ${waktuSekarang()}`]);

  if (bagian === "ringkasan") isiRingkasan(doc, y, dashboard);
  else if (bagian === "testimoni") isiTestimoni(doc, y, dashboard);
  else if (bagian === "jasa") catatan(doc, KETERANGAN_JASA, tabelKolom(doc, y, KOLOM_JASA, dashboard.jasa));
  else if (bagian === "anggota") tabelKolom(doc, y, KOLOM_ANGGOTA, dashboard.anggota);
  else if (bagian === "rekap-event") tabelKolom(doc, y, KOLOM_REKAP, dashboard.acara);

  footer(doc);
  return doc;
}

// Jam, Jasa, Kecukupan lebar tetap (mm), Performer mengisi sisanya: kolom tabel semua hari sejajar
const KOLOM_HARI = { 0: { cellWidth: 26 }, 1: { cellWidth: 46 }, 3: { cellWidth: 32 } };
// judul hari + kepala tabel + minimal satu baris (mm); bila sisa halaman kurang, judul pindah bersama tabelnya
const RUANG_HARI = 40;

/** PDF satu event, isinya sama dengan halaman Detail Event. */
export async function buatPdfEvent(acara) {
  const doc = baruA4("portrait");
  let y = await kop(doc, acara.nama_acara, [`Diunduh ${waktuSekarang()}`]);
  // info event: dua kolom tanpa judul, label tebal
  y = tabel(doc, y, null, infoEvent(acara), {
    theme: "plain",
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 45 } },
  });
  for (const hari of hariEvent(acara)) {
    if (y > doc.internal.pageSize.getHeight() - RUANG_HARI) {
      doc.addPage();
      y = 20;
    }
    y = paragraf(doc, hari.judul, y, { tebal: true });
    y = tabel(doc, y - 2, ["Jam", "Layanan", "Performer", "Kecukupan"], hari.baris, { columnStyles: KOLOM_HARI });
  }
  footer(doc);
  return doc;
}

export async function unduhPdfBagian(bagian, dashboard, pilihan) {
  (await buatPdfBagian(bagian, dashboard, pilihan)).save(namaFilePdf(bagian, pilihan.rentang));
}

export async function unduhPdfEvent(acara) {
  (await buatPdfEvent(acara)).save(namaFilePdfEvent(acara.id_acara));
}
