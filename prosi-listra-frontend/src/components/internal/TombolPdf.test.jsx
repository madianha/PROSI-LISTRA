import { fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import { describe, expect, it } from "vitest";
import TombolPdf from "./TombolPdf";

describe("TombolPdf", () => {
  it("selama PDF dibuat, pembaca layar mendengar 'Menyiapkan PDF…' (nama tombol tetap)", async () => {
    let selesai;
    render(() => <TombolPdf ikonSaja label="Unduh PDF event Resepsi" onUnduh={() => new Promise((r) => (selesai = r))} />);
    expect(screen.getByRole("status").textContent).toBe("");

    fireEvent.click(screen.getByRole("button", { name: "Unduh PDF event Resepsi" }));

    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Menyiapkan PDF…"));
    selesai();
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe(""));
  });
});
