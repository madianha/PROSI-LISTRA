// Panggilan backend untuk Dashboard & Laporan (internal, wajib login).

/** GET /api/dashboard?dari&sampai; tanpa dari/sampai = semua data. */
export async function getDashboard({ dari, sampai } = {}, { signal } = {}) {
  const params = new URLSearchParams();
  if (dari) params.set("dari", dari);
  if (sampai) params.set("sampai", sampai);
  const qs = params.toString();
  const token = localStorage.getItem("listra_token");

  let res;
  try {
    res = await fetch(`/api/dashboard${qs ? `?${qs}` : ""}`, {
      signal,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch (err) {
    if (err?.name === "AbortError") throw err;
    throw new Error("Tidak bisa terhubung ke server. Coba lagi nanti.");
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.message ?? "Dashboard gagal dimuat. Coba lagi.");
  return body;
}
