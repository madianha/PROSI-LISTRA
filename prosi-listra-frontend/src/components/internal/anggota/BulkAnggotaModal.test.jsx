import { createEvent, fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../../api/anggota", () => ({ createAnggotaBulk: vi.fn() }));

import BulkAnggotaModal from "./BulkAnggotaModal";
import { createAnggotaBulk } from "../../../api/anggota";

/** Tempel teks ke sebuah sel, seperti Ctrl+V dari spreadsheet. */
function tempel(sel, teks) {
  const e = createEvent.paste(sel, { clipboardData: { getData: () => teks } });
  fireEvent(sel, e);
}

const SALINAN_SHEETS =
  "Nama\tEmail\tNPM\tAngkatan\tJabatan\tPeran\tPenari\tPemusik\tAktif\n" +
  "Sari\tsari@student.unpar.ac.id\t6182301001\t2023\tAnggota\tAnggota\tYa\tTidak\tYa\n" +
  "Budi\tbudi@student.unpar.ac.id\t\t2022\t\tAlumni\tTidak\tYa\tYa\n";

beforeEach(() => vi.resetAllMocks());

describe("Tambah Massal Anggota", () => {
  it("tempel dari Google Sheets (dengan judul kolom) mengisi tabel lalu disimpan sekaligus", async () => {
    createAnggotaBulk.mockResolvedValue({ jumlah: 2 });
    const onSelesai = vi.fn();
    render(() => <BulkAnggotaModal onSelesai={onSelesai} onTutup={() => {}} />);

    tempel(screen.getByLabelText("Nama baris 1"), SALINAN_SHEETS);
    expect(screen.getByLabelText("Email baris 2").value).toBe("budi@student.unpar.ac.id");
    expect(screen.getByLabelText("Peran baris 2").value).toBe("Alumni");
    expect(screen.getByText("2 baris terisi")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Simpan 2 anggota" }));
    // seluruh balasan server diteruskan (jumlah + NPM buatan) untuk pesan berhasil
    await waitFor(() => expect(onSelesai).toHaveBeenCalledWith({ jumlah: 2 }));
    expect(createAnggotaBulk.mock.calls[0][0]).toEqual([
      { nama: "Sari", email: "sari@student.unpar.ac.id", npm: "6182301001", angkatan_unpar: "2023", jabatan: "Anggota", peran: "Anggota", is_penari: "Ya", is_pemusik: "Tidak", is_aktif: "Ya" },
      { nama: "Budi", email: "budi@student.unpar.ac.id", npm: "", angkatan_unpar: "2022", jabatan: "", peran: "Alumni", is_penari: "Tidak", is_pemusik: "Ya", is_aktif: "Ya" },
    ]);
  });

  it("judul kolom yang tidak dikenal dilewati tanpa menggeser kolom lain", () => {
    render(() => <BulkAnggotaModal onSelesai={() => {}} onTutup={() => {}} />);
    tempel(screen.getByLabelText("Nama baris 1"), "Nama\tCatatan\tEmail\nSari\tanggota baru\tsari@x.id");
    expect(screen.getByLabelText("Nama baris 1").value).toBe("Sari");
    expect(screen.getByLabelText("Email baris 1").value).toBe("sari@x.id");
  });

  it("tempel tanpa judul kolom mulai dari sel yang dipilih; tabel bertambah baris bila perlu", () => {
    render(() => <BulkAnggotaModal onSelesai={() => {}} onTutup={() => {}} />);
    const baris = Array.from({ length: 7 }, (_, i) => `Orang ${i + 1}\torang${i + 1}@x.id`).join("\n");
    tempel(screen.getByLabelText("Nama baris 1"), baris);
    expect(screen.getByLabelText("Nama baris 7").value).toBe("Orang 7");
    expect(screen.getByLabelText("Email baris 7").value).toBe("orang7@x.id");
  });

  it("kesalahan dari server ditandai di sel yang tepat dan didaftar; tidak ada yang tersimpan", async () => {
    const error = new Error("Ada 1 kesalahan. Tidak ada anggota yang disimpan.");
    error.kesalahan = [{ baris: 2, kolom: "email", pesan: "Email sudah terdaftar." }];
    createAnggotaBulk.mockRejectedValue(error);
    const onSelesai = vi.fn();
    render(() => <BulkAnggotaModal onSelesai={onSelesai} onTutup={() => {}} />);

    tempel(screen.getByLabelText("Nama baris 1"), SALINAN_SHEETS);
    fireEvent.click(screen.getByRole("button", { name: "Simpan 2 anggota" }));

    expect(await screen.findByText("Baris 2 · Email: Email sudah terdaftar.")).toBeTruthy();
    expect(screen.getByLabelText("Email baris 2").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText("Email baris 1").getAttribute("aria-invalid")).toBeNull();
    expect(onSelesai).not.toHaveBeenCalled();
  });

  it("tabel kosong tidak dikirim", () => {
    render(() => <BulkAnggotaModal onSelesai={() => {}} onTutup={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Simpan 0 anggota" }));
    expect(screen.getByRole("alert").textContent).toMatch(/Tabel masih kosong/);
    expect(createAnggotaBulk).not.toHaveBeenCalled();
  });

  describe("NPM & email: dikoreksi dan diisi otomatis sebelum disimpan", () => {
    const JUDUL = "Nama\tEmail\tNPM\tAngkatan\tJabatan\tPeran\n";
    const bukaDanTempel = (baris) => {
      render(() => <BulkAnggotaModal onSelesai={() => {}} onTutup={() => {}} />);
      tempel(screen.getByLabelText("Nama baris 1"), JUDUL + baris);
    };

    it("email student yang beda dengan NPM dikoreksi dan ditandai", () => {
      bukaDanTempel("Sari\t6182301040@student.unpar.ac.id\t6182301004\t\t\tAnggota");

      const email = screen.getByLabelText("Email baris 1");
      expect(email.value).toBe("6182301004@student.unpar.ac.id");
      expect(email.getAttribute("title")).toBe("Dikoreksi dari 6182301040@student.unpar.ac.id");
      expect(screen.getByRole("status").textContent).toBe("1 email dikoreksi mengikuti NPM. Periksa sel kuning sebelum menyimpan.");
    });

    it("Pelatih tidak dikoreksi", () => {
      bukaDanTempel("Sri\t6182301041@student.unpar.ac.id\t6182301005\t\t\tPelatih");

      const email = screen.getByLabelText("Email baris 1");
      expect(email.value).toBe("6182301041@student.unpar.ac.id");
      expect(email.getAttribute("title")).toBe("");
      expect(screen.queryByRole("status")).toBeNull();
    });

    it("alumni dengan NPM tanpa email: email terisi otomatis", () => {
      bukaDanTempel("Maya\t\t6181901011\t\t\tAlumni");

      const email = screen.getByLabelText("Email baris 1");
      expect(email.value).toBe("6181901011@student.unpar.ac.id");
      expect(email.getAttribute("title")).toBe("Diisi otomatis");
      expect(screen.getByRole("status").textContent).toBe("1 sel diisi otomatis. Periksa sel kuning sebelum menyimpan.");
    });

    it("alumni tanpa NPM & email: sel menampilkan otomatis, nomornya dibuat server", () => {
      bukaDanTempel("Maya\t\t\t\t\tAlumni");

      for (const kolom of ["NPM", "Email"]) {
        const sel = screen.getByLabelText(`${kolom} baris 1`);
        expect(sel.value).toBe("");
        expect(sel.getAttribute("placeholder")).toBe("otomatis");
      }
    });

    it("unggah .csv mendapat koreksi yang sama", async () => {
      render(() => <BulkAnggotaModal onSelesai={() => {}} onTutup={() => {}} />);
      const file = new File(["nama,email,npm,peran\nSari,6182301040@student.unpar.ac.id,6182301004,Anggota\n"], "a.csv", {
        type: "text/csv",
      });

      fireEvent.change(screen.getByLabelText("Unggah .csv"), { target: { files: [file] } });

      await waitFor(() => expect(screen.getByLabelText("Email baris 1").value).toBe("6182301004@student.unpar.ac.id"));
      expect(screen.getByLabelText("Email baris 1").getAttribute("title")).toBe("Dikoreksi dari 6182301040@student.unpar.ac.id");
    });

    it("mengubah NPM lalu keluar dari sel menjalankan koreksi lagi", () => {
      bukaDanTempel("Sari\t6182301004@student.unpar.ac.id\t6182301004\t\t\tAnggota");
      const npm = screen.getByLabelText("NPM baris 1");

      fireEvent.input(npm, { target: { value: "6182301009" } });
      fireEvent.change(npm);

      const email = screen.getByLabelText("Email baris 1");
      expect(email.value).toBe("6182301009@student.unpar.ac.id");
      expect(email.getAttribute("title")).toBe("Dikoreksi dari 6182301004@student.unpar.ac.id");
    });

    it("keluar dari sel Peran tidak menghapus tanda email yang sudah dikoreksi", () => {
      bukaDanTempel("Sari\t6182301040@student.unpar.ac.id\t6182301004\t\t\tAnggota");

      fireEvent.change(screen.getByLabelText("Peran baris 1"));

      expect(screen.getByLabelText("Email baris 1").getAttribute("title")).toBe("Dikoreksi dari 6182301040@student.unpar.ac.id");
    });

    it("alumni: email yang dibetulkan pengguna dipakai, NPM otomatis ikut email baru", () => {
      bukaDanTempel("Maya\t6181901011@student.unpar.ac.id\t\t\t\tAlumni");
      const email = screen.getByLabelText("Email baris 1");

      fireEvent.input(email, { target: { value: "6181901022@student.unpar.ac.id" } });
      fireEvent.change(email);

      expect(email.value).toBe("6181901022@student.unpar.ac.id");
      expect(email.getAttribute("title")).toBe("");
      expect(screen.getByLabelText("NPM baris 1").value).toBe("6181901022");
      expect(screen.getByLabelText("NPM baris 1").getAttribute("title")).toBe("Diisi otomatis");
    });

    it("peran diganti ke Pelatih: email yang tadi dikoreksi kembali ke isian asli", () => {
      bukaDanTempel("Sri\t6182301041@student.unpar.ac.id\t6182301005\t\t\tAnggota");
      const peran = screen.getByLabelText("Peran baris 1");

      fireEvent.input(peran, { target: { value: "Pelatih" } });
      fireEvent.change(peran);

      const email = screen.getByLabelText("Email baris 1");
      expect(email.value).toBe("6182301041@student.unpar.ac.id");
      expect(email.getAttribute("title")).toBe("");
      expect(screen.queryByRole("status")).toBeNull();
    });

    it("email yang diisi dari NPM tetap 'Diisi otomatis' setelah NPM diubah", () => {
      bukaDanTempel("Maya\t\t6181901011\t\t\tAlumni");
      const npm = screen.getByLabelText("NPM baris 1");

      fireEvent.input(npm, { target: { value: "6181901022" } });
      fireEvent.change(npm);

      const email = screen.getByLabelText("Email baris 1");
      expect(email.value).toBe("6181901022@student.unpar.ac.id");
      expect(email.getAttribute("title")).toBe("Diisi otomatis");
    });

    it("tempel banyak baris tetap cepat: waktunya naik sebanding jumlah baris, tidak kuadratik", () => {
      const tempelBaris = (n) => {
        // modal memakai Portal: cari di seluruh dokumen (screen), bukan di container render
        const { unmount } = render(() => <BulkAnggotaModal onSelesai={() => {}} onTutup={() => {}} />);
        // setiap baris punya email student yang beda dengan NPM, jadi setiap baris mendapat tanda
        const teks = Array.from(
          { length: n },
          (_, k) => `Orang ${k}\t618230${String(k).padStart(4, "0")}@student.unpar.ac.id\t618231${String(k).padStart(4, "0")}`,
        ).join("\n");
        const mulai = performance.now();
        tempel(screen.getByLabelText("Nama baris 1"), teks);
        const lama = performance.now() - mulai;
        unmount();
        return lama;
      };
      tempelBaris(50); // pemanasan
      const t100 = tempelBaris(100);
      const t400 = tempelBaris(400);
      // 4x baris: sebanding ≈ 4x waktu; kuadratik ≈ 16x
      expect(t400).toBeLessThan(t100 * 8);
    }, 60000);

    it("menghapus baris di atas tidak menghilangkan tanda baris di bawahnya", () => {
      bukaDanTempel("Budi\tbudi@x.id\t\t\t\tAnggota\nSari\t6182301040@student.unpar.ac.id\t6182301004\t\t\tAnggota");

      fireEvent.click(screen.getByRole("button", { name: "Hapus baris 1" }));

      const email = screen.getByLabelText("Email baris 1");
      expect(email.value).toBe("6182301004@student.unpar.ac.id");
      expect(email.getAttribute("title")).toBe("Dikoreksi dari 6182301040@student.unpar.ac.id");
    });
  });
});
