import { render, screen } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

// halaman yang ikut dimuat butuh data; cukup kosong untuk test rute
vi.mock("./api/jasa", () => ({ listJasa: vi.fn(async () => []), getJasa: vi.fn(), getProvinsiList: vi.fn(async () => []) }));
vi.mock("./api/berita", () => ({ listBerita: vi.fn(async () => []), getBerita: vi.fn() }));
vi.mock("./api/testimoni", () => ({ listTestimoni: vi.fn(async () => []), listSemuaTestimoni: vi.fn(async () => []) }));
vi.mock("./api/kontak", () => ({ getKontak: vi.fn(async () => null), linkWhatsApp: () => null }));
vi.mock("./api/dashboard", () => ({ getDashboard: vi.fn() }));

import { getDashboard } from "./api/dashboard";

const DASHBOARD_KOSONG = {
  rentang: { dari: null, sampai: null },
  ringkasan: { event: { total: 0, job_external: 0, listra: 0, dibatalkan: 0 }, pentas: { total: 0, tari: 0, musik: 0 }, anggota: { tampil: 0, aktif: 0 } },
  jasa: [],
  anggota: [],
  testimoni: { rata_rata: null, jumlah_berating: 0, sebaran: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }, status: { menunggu: 0, disetujui: 0, ditolak: 0 } },
  acara: [],
};

const storage = (isi = {}) => {
  const peta = new Map(Object.entries(isi));
  return { getItem: (k) => peta.get(k) ?? null, setItem: (k, v) => peta.set(k, v), removeItem: (k) => peta.delete(k) };
};
const token = () => `x.${btoa(JSON.stringify({ id_anggota: 2, exp: Date.now() / 1000 + 3600 })).replace(/=+$/, "")}.y`;
const buka = (url) => {
  window.history.replaceState({}, "", url);
  return render(() => <App />);
};

// hitungan panggilan getDashboard tidak boleh terbawa dari test lain
beforeEach(() => getDashboard.mockReset());
afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState({}, "", "/");
});

describe("alamat yang tidak ada", () => {
  it("publik: halaman 404 dengan tautan ke Beranda", async () => {
    vi.stubGlobal("localStorage", storage());
    buka("/halaman-asal");
    expect(await screen.findByRole("heading", { name: "Halaman tidak ditemukan" })).toBeTruthy();
    expect(screen.getByText("/halaman-asal")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ke Beranda" }).getAttribute("href")).toBe("/");
  });

  it("internal tanpa login: diarahkan ke login dengan pesan (bukan layar kosong)", async () => {
    vi.stubGlobal("localStorage", storage());
    buka("/internal/berita/list");
    expect(await screen.findByText("You haven't Login, please login to access /internal")).toBeTruthy();
  });

  it("internal sudah login: halaman 404 dengan tautan ke Kalender Event", async () => {
    vi.stubGlobal("localStorage", storage({ listra_token: token(), listra_user: '{"nama":"Humas"}' }));
    // InternalLayout memverifikasi sesi ke /api/auth/me sebelum menampilkan halaman
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ nama: "Humas", is_aktif: true }) }));
    buka("/internal/berita/list");
    expect(await screen.findByRole("heading", { name: "Halaman tidak ditemukan" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ke Kalender Event" }).getAttribute("href")).toBe("/internal/kalender");
  });

  it("internal tanpa login: /internal/dashboard juga diarahkan ke login", async () => {
    vi.stubGlobal("localStorage", storage());
    buka("/internal/dashboard");
    expect(await screen.findByText("You haven't Login, please login to access /internal")).toBeTruthy();
    expect(getDashboard).not.toHaveBeenCalled();
  });

  it("alamat yang ada tetap normal (bukan 404)", async () => {
    vi.stubGlobal("localStorage", storage());
    buka("/internal/login");
    expect(await screen.findByRole("button", { name: "Masuk" })).toBeTruthy();
    expect(screen.queryByText("Halaman tidak ditemukan")).toBeNull();
  });
});

describe("Dashboard lewat routing aplikasi", () => {
  it("/internal/dashboard: halaman Dashboard di dalam layout internal, menu Dashboard aktif, data dimuat", async () => {
    getDashboard.mockResolvedValue(DASHBOARD_KOSONG);
    vi.stubGlobal("localStorage", storage({ listra_token: token(), listra_user: '{"nama":"LISTRA"}' }));
    // InternalLayout memverifikasi sesi ke /api/auth/me sebelum menampilkan halaman
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ nama: "LISTRA", is_aktif: true }) }));
    buka("/internal/dashboard");

    expect(await screen.findByRole("heading", { level: 1, name: "Dashboard" })).toBeTruthy();
    expect(await screen.findByText("0 / 0")).toBeTruthy(); // kartu Anggota tampil, dari data dashboard
    expect(getDashboard).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("region", { name: "Ringkasan" })).toBeTruthy();
    // sidebar layout internal: tautan Dashboard menunjuk halaman ini dan ditandai aktif
    const menu = screen.getAllByRole("link", { name: "Dashboard" });
    expect(menu.map((a) => [a.getAttribute("href"), a.getAttribute("aria-current")])).toEqual(
      menu.map(() => ["/internal/dashboard", "page"]),
    );
    expect(screen.queryByText("Halaman tidak ditemukan")).toBeNull();
    expect(document.title).toBe("Dashboard | LISTRA UNPAR");
  });
});
