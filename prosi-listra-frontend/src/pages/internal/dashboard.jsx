import { A } from "@solidjs/router";
import { batch, createMemo, createResource, createSignal, createUniqueId, For, Match, onCleanup, onMount, Show, Switch } from "solid-js";
import { faStar } from "@fortawesome/free-solid-svg-icons";
import Icon from "../../components/Icon";
import { WARNA_BATAL, WARNA_TIPE } from "../../components/KalenderBulan";
import TombolPdf from "../../components/internal/TombolPdf";
import { getAcara } from "../../api/acara";
import { getDashboard } from "../../api/dashboard";
import { useJudulHalaman } from "../../utils/judulHalaman";
import {
  cekRentangTanggal,
  formatRating,
  KETERANGAN_JASA,
  KOLOM_ANGGOTA,
  KOLOM_JASA,
  KOLOM_REKAP,
  PRESET_RENTANG,
  rentangDariPreset,
} from "../../utils/laporan";

// jsPDF baru dimuat saat tombol Unduh PDF diklik (import()), jadi halaman tetap ringan
const modulPdf = () => import("../../utils/laporanPdf");

/** Kartu putih berjudul untuk satu bagian dashboard; aria-labelledby menjadikannya "region" bernama judulnya. */
function Bagian(props) {
  const idJudul = createUniqueId();
  return (
    <section aria-labelledby={idJudul} className="mt-6 rounded-xl border border-[#f0dedf] bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 id={idJudul} className="font-serif text-lg font-bold text-[#39000a]">
          {props.judul}
        </h2>
        {/* nonaktif juga selama rentang baru dimuat: angka lama tidak boleh dicetak dengan label rentang baru */}
        <TombolPdf label="Unduh PDF" nonaktif={props.kosong || props.memuat} onUnduh={props.onUnduh} />
      </div>
      <div className="mt-3">{props.children}</div>
    </section>
  );
}

/**
 * Tabel dari definisi kolom (sama dengan tabel di PDF, lihat utils/laporan.js).
 * kolom.tautan(baris) -> isi sel jadi link; kolom.kurang(baris) = true -> angka merah tebal (aturan yang sama dipakai PDF).
 */
function Tabel(props) {
  return (
    // overflow-x-auto = tabel lebar bisa digeser ke samping di HP tanpa membuat halaman ikut melebar.
    // relative = teks sr-only (position: absolute) di dalam tabel ikut terpotong di sini; tanpa ini
    // teks itu keluar dari kotak geser dan membuat seluruh halaman bisa digeser ke samping di HP.
    <div className="relative overflow-x-auto rounded-lg border border-[#ece2e0]">
      <table className="w-full min-w-[640px] border-collapse text-sm">
        <thead className="bg-[#f7f1ee] text-left text-xs font-semibold text-[#685856]">
          <tr>
            <For each={props.kolom}>{(k) => <th scope="col" className="px-3 py-2">{k.judul}</th>}</For>
            <Show when={props.kolomAkhir}>
              <th scope="col" className="px-3 py-2">
                <span className="sr-only">{props.kolomAkhir}</span>
              </th>
            </Show>
          </tr>
        </thead>
        <tbody>
          <For each={props.data}>
            {(baris) => (
              // odd:/even: = warna baris selang-seling
              <tr className="border-t border-[#f3ebe8] odd:bg-white even:bg-[#fcfaf9]">
                <For each={props.kolom}>
                  {(k) => (
                    <td className="px-3 py-2 text-[#302929]">
                      {k.tautan ? (
                        <A href={k.tautan(baris)} className="font-semibold text-[#54141d] underline-offset-2 hover:underline">
                          {k.isi(baris)}
                        </A>
                      ) : k.kurang?.(baris) ? (
                        <>
                          <span className="font-semibold text-red-700">{k.isi(baris)}</span>
                          {/* warna saja tidak terbaca pembaca layar */}
                          <span className="sr-only"> (kurang)</span>
                        </>
                      ) : (
                        k.isi(baris)
                      )}
                    </td>
                  )}
                </For>
                <Show when={props.akhir}>
                  <td className="px-1 py-1 text-right">{props.akhir(baris)}</td>
                </Show>
              </tr>
            )}
          </For>
        </tbody>
      </table>
    </div>
  );
}

const KOTAK_NETRAL = "border border-[#ece2e0] bg-white text-[#39000a]";
const KELAS_TANGGAL = "min-h-11 rounded-md border border-[#e5d5d3] bg-white px-2 text-[#302929]";
// isian tanggal diterapkan setelah jeda ini: saat tahun diketik, Chrome sempat memberi 0002, 0020, 0202 sebelum 2025
const JEDA_KETIK = 400;

/** Kartu angka ringkasan. kotak = rincian per kategori, satu kotak per kategori (angka besar + nama); rincian = keterangan teks. */
function Kartu(props) {
  return (
    <div className={`rounded-lg border border-[#f0dedf] bg-[#fbf8f6] p-3 ${props.class ?? ""}`}>
      <p className="text-xs font-semibold text-[#685856]">{props.judul}</p>
      <p className="mt-1 font-serif text-2xl font-bold text-[#39000a]">{props.angka}</p>
      <Show when={props.kotak} fallback={<p className="mt-1 text-xs text-[#685856]">{props.rincian}</p>}>
        <ul
          aria-label={`Rincian ${props.judul}`}
          className="mt-2 grid gap-1.5"
          style={{ "grid-template-columns": `repeat(${props.kotak.length}, minmax(0, 1fr))` }}
        >
          <For each={props.kotak}>
            {(k) => (
              <li className={`flex flex-col rounded-md px-2 py-1.5 ${k.warna}`}>
                <span className="text-lg font-bold leading-none">{k.angka}</span>{" "}
                <span className="mt-1 text-[11px] leading-tight">{k.label}</span>
              </li>
            )}
          </For>
        </ul>
      </Show>
    </div>
  );
}

/** Dashboard & Laporan: ringkasan data per rentang waktu, dengan unduhan PDF per bagian dan per event. */
export default function InternalDashboard() {
  useJudulHalaman(() => "Dashboard");
  // preset = id PRESET_RENTANG, atau "pilih" saat kolom Dari–Sampai diisi sendiri
  const [preset, setPreset] = createSignal("30-hari");
  // rentang kolom Dari–Sampai yang sudah diterapkan ({} = Semua data = kolom kosong)
  const [tanggal, setTanggal] = createSignal(rentangDariPreset("30-hari"));

  // Kolom tanggal sengaja tidak diikat ke signal: menulis value saat pengguna mengetik
  // mereset ketikan per bagian (bulan/tanggal/tahun) di Chrome. Kolom hanya ditulis saat preset dipilih.
  let kolomDari;
  let kolomSampai;
  let isian = tanggal(); // isi kolom saat ini, termasuk yang belum diterapkan
  let jeda;
  onCleanup(() => clearTimeout(jeda));
  const tulisKolom = (r) => {
    isian = r;
    kolomDari.value = r.dari ?? "";
    kolomSampai.value = r.sampai ?? "";
  };
  onMount(() => tulisKolom(tanggal()));

  const pilihPreset = (id) => {
    clearTimeout(jeda);
    const r = rentangDariPreset(id);
    tulisKolom(r);
    batch(() => {
      setPreset(id);
      setTanggal(r);
    });
  };
  const ubahTanggal = (kunci, nilai) => {
    isian = { ...isian, [kunci]: nilai };
    clearTimeout(jeda);
    jeda = setTimeout(
      () =>
        batch(() => {
          setPreset("pilih");
          setTanggal(isian);
        }),
      JEDA_KETIK,
    );
  };
  const pesanTanggal = () => (preset() === "pilih" ? cekRentangTanggal(tanggal()) : null);

  // rentang yang dipakai data & PDF. Isian tanggal yang belum sah tidak mengganti rentang terakhir,
  // jadi angka di layar dan label PDF tetap cocok. label null = tanggal pilihan sendiri.
  const pilihan = createMemo((lama) => {
    if (preset() !== "pilih") {
      return { label: PRESET_RENTANG.find((p) => p.id === preset()).label, rentang: rentangDariPreset(preset()) };
    }
    const { dari, sampai } = tanggal();
    return cekRentangTanggal({ dari, sampai }) ? lama : { label: null, rentang: { dari, sampai } };
  });

  // ganti rentang = permintaan lama dibatalkan; createResource juga hanya memakai jawaban permintaan terakhir
  let pengendali = null;
  onCleanup(() => pengendali?.abort());
  const [data, { refetch }] = createResource(
    () => pilihan().rentang,
    (rentang) => {
      pengendali?.abort();
      pengendali = new AbortController();
      return getDashboard(rentang, { signal: pengendali.signal });
    },
  );

  const unduhBagian = async (bagian) => (await modulPdf()).unduhPdfBagian(bagian, data(), pilihan());
  // baris Rekap hanya berisi ringkasan dari SQL; PDF event butuh detail lengkap (PJ, jasa per hari, performer)
  const unduhEvent = async (baris) => {
    const [pdf, acara] = await Promise.all([modulPdf(), getAcara(baris.id_acara)]);
    return pdf.unduhPdfEvent(acara);
  };

  const t = () => data().testimoni;
  const testimoniMasuk = () => t().status.menunggu + t().status.disetujui + t().status.ditolak;
  const terbanyak = () => Math.max(1, ...Object.values(t().sebaran));

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="font-serif text-2xl font-bold text-[#39000a]">Dashboard</h1>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Rentang waktu" className="inline-flex flex-wrap gap-1 rounded-lg bg-white p-1 shadow-sm">
          <For each={PRESET_RENTANG}>
            {(p) => (
              <button
                type="button"
                aria-pressed={preset() === p.id ? "true" : "false"}
                onClick={() => pilihPreset(p.id)}
                className={`min-h-11 cursor-pointer rounded-md px-3 text-sm font-semibold ${
                  preset() === p.id ? "bg-[#39000a] text-white" : "text-[#54141d] hover:bg-[#fdf7f7]"
                }`}
              >
                {p.label}
              </button>
            )}
          </For>
        </div>
        {/* rentang sendiri lewat kalender bawaan browser; kolom ini juga menampilkan rentang preset yang aktif */}
        <div className="flex flex-wrap items-center gap-2 text-sm text-[#685856]">
          <label className="flex items-center gap-2">
            Dari
            {/* tanpa min/max: rentang bisa digeser maju atau mundur mulai dari kolom mana pun */}
            <input ref={kolomDari} type="date" onInput={(e) => ubahTanggal("dari", e.currentTarget.value)} className={KELAS_TANGGAL} />
          </label>
          <label className="flex items-center gap-2">
            Sampai
            <input ref={kolomSampai} type="date" onInput={(e) => ubahTanggal("sampai", e.currentTarget.value)} className={KELAS_TANGGAL} />
          </label>
        </div>
        <p aria-live="polite" className="text-sm text-red-700">
          {pesanTanggal()}
        </p>
      </div>

      <Switch>
        <Match when={data.error}>
          <div className="mt-6 rounded-xl border border-[#f0dedf] bg-white p-8 text-center text-sm text-[#685856]">
            {/* selama dimuat ulang (Coba lagi / ganti rentang), pesan gagal lama diganti tulisan memuat */}
            <Show when={!data.loading} fallback="Memuat dashboard…">
              {data.error.message}{" "}
              <button type="button" onClick={refetch} className="min-h-11 cursor-pointer px-2 font-semibold text-[#54141d] underline">
                Coba lagi
              </button>
            </Show>
          </div>
        </Match>
        <Match when={data.loading && !data.latest}>
          <p className="mt-6 p-8 text-center text-sm text-[#685856]">Memuat dashboard…</p>
        </Match>
        <Match when={data.latest}>
          {/* aria-busy + opacity-60 = data lama dipudarkan selama rentang baru dimuat */}
          <div aria-busy={data.loading ? "true" : "false"} className={data.loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
            <Bagian judul="Ringkasan" memuat={data.loading} onUnduh={() => unduhBagian("ringkasan")}>
              {/* HP: kartu berkotak selebar layar, Rating & Anggota berdampingan; sm: 2 kolom; xl: 4 kolom
                  (4 kolom baru di xl karena kotak rincian butuh lebar, dan sidebar sudah tampil mulai md).
                  Kartu Event sedikit lebih lebar agar 3 kotaknya muat tanpa nama terlipat. */}
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-[1.4fr_1fr_1fr_1fr]">
                <Kartu
                  class="col-span-2 sm:col-span-1"
                  judul="Event"
                  angka={data().ringkasan.event.total}
                  // warna sama dengan kalender: Job External marun, Acara LISTRA emas, Dibatalkan abu-abu
                  kotak={[
                    { angka: data().ringkasan.event.job_external, label: "Job External", warna: WARNA_TIPE.job_external },
                    { angka: data().ringkasan.event.listra, label: "Acara LISTRA", warna: WARNA_TIPE.listra },
                    { angka: data().ringkasan.event.dibatalkan, label: "Dibatalkan", warna: WARNA_BATAL },
                  ]}
                />
                <Kartu
                  class="col-span-2 sm:col-span-1"
                  judul="Pentas jasa"
                  angka={data().ringkasan.pentas.total}
                  kotak={[
                    { angka: data().ringkasan.pentas.tari, label: "Tari", warna: KOTAK_NETRAL },
                    { angka: data().ringkasan.pentas.musik, label: "Musik", warna: KOTAK_NETRAL },
                  ]}
                />
                <Kartu
                  judul="Rating"
                  angka={formatRating(t().rata_rata)}
                  rincian={t().jumlah_berating ? `dari ${t().jumlah_berating} testimoni` : "Belum ada testimoni berating"}
                />
                <Kartu
                  judul="Anggota tampil"
                  angka={`${data().ringkasan.anggota.tampil} / ${data().ringkasan.anggota.aktif}`}
                  rincian="anggota aktif"
                />
              </div>
            </Bagian>

            <Bagian judul="Jasa" memuat={data.loading} kosong={data().jasa.length === 0} onUnduh={() => unduhBagian("jasa")}>
              <Tabel kolom={KOLOM_JASA} data={data().jasa} />
              <p className="mt-2 text-xs text-[#685856]">{KETERANGAN_JASA}</p>
            </Bagian>

            <Bagian judul="Anggota" memuat={data.loading} kosong={data().anggota.length === 0} onUnduh={() => unduhBagian("anggota")}>
              <Tabel kolom={KOLOM_ANGGOTA} data={data().anggota} />
            </Bagian>

            <Bagian judul="Testimoni" memuat={data.loading} kosong={testimoniMasuk() === 0} onUnduh={() => unduhBagian("testimoni")}>
              <Show when={testimoniMasuk() > 0} fallback={<p className="text-sm text-[#685856]">Belum ada testimoni di rentang ini.</p>}>
                <p className="text-sm text-[#302929]">
                  Rata-rata <strong>{formatRating(t().rata_rata)}</strong>
                  <Show when={t().jumlah_berating}> dari {t().jumlah_berating} testimoni berating</Show>
                </p>
                <Show
                  when={t().jumlah_berating > 0}
                  fallback={<p className="mt-2 text-sm text-[#685856]">Belum ada testimoni berating di rentang ini.</p>}
                >
                  <ul className="mt-3 max-w-md space-y-1.5" aria-label="Sebaran rating">
                    <For each={[5, 4, 3, 2, 1]}>
                      {(n) => (
                        <li className="flex items-center gap-2 text-sm">
                          <span className="inline-flex w-8 shrink-0 items-center gap-1 text-[#685856]">
                            {n} <Icon icon={faStar} class="text-xs text-[#d4af37]" />
                          </span>
                          {/* panjang bar = jumlah / jumlah terbanyak */}
                          <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#f5efeb]" aria-hidden="true">
                            <span className="block h-full rounded-full bg-[#39000a]" style={{ width: `${(t().sebaran[n] / terbanyak()) * 100}%` }} />
                          </span>
                          <span className="w-6 text-right text-[#302929]">{t().sebaran[n]}</span>
                        </li>
                      )}
                    </For>
                  </ul>
                </Show>
                <p className="mt-3 text-sm text-[#685856]">
                  {`Masuk di rentang ini: Menunggu ${t().status.menunggu} · Disetujui ${t().status.disetujui} · Ditolak ${t().status.ditolak}`}
                </p>
              </Show>
            </Bagian>

            <Bagian judul="Rekap event" memuat={data.loading} kosong={data().acara.length === 0} onUnduh={() => unduhBagian("rekap-event")}>
              <Show when={data().acara.length > 0} fallback={<p className="text-sm text-[#685856]">Tidak ada event di rentang ini.</p>}>
                <Tabel
                  kolom={KOLOM_REKAP}
                  data={data().acara}
                  kolomAkhir="PDF"
                  akhir={(a) => <TombolPdf ikonSaja label={`Unduh PDF event ${a.nama_acara}`} onUnduh={() => unduhEvent(a)} />}
                />
              </Show>
            </Bagian>
          </div>
        </Match>
      </Switch>
    </div>
  );
}
