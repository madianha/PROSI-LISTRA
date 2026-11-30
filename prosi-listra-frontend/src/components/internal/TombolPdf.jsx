import { createSignal, Show } from "solid-js";
import { faFilePdf } from "@fortawesome/free-solid-svg-icons";
import Icon from "../Icon";

/**
 * Tombol Unduh PDF (Dashboard dan Detail Event): "Menyiapkan…" selama PDF dibuat, pesan kecil bila gagal.
 * props.onUnduh = fungsi async yang membuat & menyimpan PDF; props.label = nama tombol untuk pembaca layar;
 * props.nonaktif = tidak bisa diklik (mis. bagian kosong); props.ikonSaja = tombol kecil berikon saja (baris tabel).
 */
export default function TombolPdf(props) {
  const [menyiapkan, setMenyiapkan] = createSignal(false);
  const [gagal, setGagal] = createSignal(false);
  const klik = async () => {
    setMenyiapkan(true);
    setGagal(false);
    try {
      await props.onUnduh();
    } catch (error) {
      console.error("Gagal membuat PDF:", error);
      setGagal(true);
    } finally {
      setMenyiapkan(false);
    }
  };
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        aria-label={props.label ?? "Unduh PDF"}
        disabled={props.nonaktif || menyiapkan()}
        onClick={klik}
        // min-h-11 = tinggi 44px agar mudah diketuk; disabled:opacity-50 = tombol pudar saat tidak bisa dipakai
        className={`inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg text-sm font-semibold text-[#54141d] hover:bg-[#fdf7f7] disabled:cursor-not-allowed disabled:opacity-50 ${
          props.ikonSaja ? "min-w-11 justify-center" : "border border-[#e6cfcf] bg-white px-3"
        }`}
      >
        <Icon icon={faFilePdf} />
        <Show when={!props.ikonSaja}>{menyiapkan() ? "Menyiapkan…" : "Unduh PDF"}</Show>
      </button>
      {/* aria-label menutupi teks "Menyiapkan…" di tombol, jadi pembaca layar diberi tahu lewat status ini */}
      <span role="status" className="sr-only">
        {menyiapkan() ? "Menyiapkan PDF…" : ""}
      </span>
      <Show when={gagal()}>
        <p role="alert" className="text-xs text-red-700">
          Gagal membuat PDF. Coba lagi.
        </p>
      </Show>
    </div>
  );
}
