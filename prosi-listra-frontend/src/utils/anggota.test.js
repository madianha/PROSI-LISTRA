import { describe, expect, it } from "vitest";
import { adalahAlumni, pesanTambahMassal, rapikanNpmEmail, ringkasNpmDibuat } from "./anggota";

const S = "@student.unpar.ac.id";

describe("rapikanNpmEmail (pratinjau Tambah Massal, sama dengan aturan backend)", () => {
  it.each([
    // alumni tanpa NPM: NPM dari email student (6-12 angka)
    ["Alumni", "", `6181901011${S}`, "6181901011", `6181901011${S}`, { npm: { jenis: "otomatis" } }],
    ["Alumni", "", `123${S}`, "", `123${S}`, {}],
    ["Alumni", "", "", "", "", {}],
    // alumni tanpa email: email dari NPM
    ["Alumni", "6181901011", "", "6181901011", `6181901011${S}`, { email: { jenis: "otomatis" } }],
    ["Alumni", "6181901011", `6181901099${S}`, "6181901011", `6181901011${S}`, { email: { jenis: "dikoreksi", dari: `6181901099${S}` } }],
    // koreksi email student yang angkanya beda dengan NPM
    ["Anggota", "6182301004", `6182301040${S}`, "6182301004", `6182301004${S}`, { email: { jenis: "dikoreksi", dari: `6182301040${S}` } }],
    ["Kepengurusan", "6182301004", `6182301040${S}`, "6182301004", `6182301004${S}`, { email: { jenis: "dikoreksi", dari: `6182301040${S}` } }],
    ["Pelatih", "6182301004", `6182301040${S}`, "6182301004", `6182301040${S}`, {}],
    // NPM yang belum sah tidak dipakai untuk mengoreksi
    ["Anggota", "12", `6182301040${S}`, "12", `6182301040${S}`, {}],
    // email lain tidak disentuh
    ["Anggota", "6182301004", "budi@gmail.com", "6182301004", "budi@gmail.com", {}],
    ["Anggota", "6182301004", "6182301004@unpar.ac.id", "6182301004", "6182301004@unpar.ac.id", {}],
    // NPM dari email hanya untuk alumni
    ["Anggota", "", `6182301004${S}`, "", `6182301004${S}`, {}],
    ["Anggota", "", "", "", "", {}],
  ])("%s, npm '%s', email '%s' → npm '%s', email '%s'", (peran, npm, email, npmBaru, emailBaru, tanda) => {
    expect(rapikanNpmEmail({ peran, npm, email })).toEqual({ npm: npmBaru, email: emailBaru, tanda });
  });

  it("peran Alumni dikenali tanpa beda huruf/spasi", () => {
    expect(adalahAlumni(" ALUMNI ")).toBe(true);
    expect(adalahAlumni("Anggota")).toBe(false);
    expect(rapikanNpmEmail({ peran: "alumni", npm: "6181901011", email: "" }).email).toBe(`6181901011${S}`);
  });

  it("email dengan spasi dan huruf besar tetap dikenali sebagai email student", () => {
    expect(rapikanNpmEmail({ peran: "Anggota", npm: "6182301004", email: " 6182301040@STUDENT.UNPAR.AC.ID " }).email).toBe(
      `6182301004${S}`,
    );
  });
});

describe("pesan setelah Tambah Massal", () => {
  it("ringkasNpmDibuat menyebut jumlah dan rentang NPM buatan", () => {
    expect(ringkasNpmDibuat([])).toBe("");
    expect(ringkasNpmDibuat(["0000000003"])).toBe("1 alumni dibuatkan NPM 0000000003.");
    expect(ringkasNpmDibuat(["0000000003", "0000000004", "0000000005"])).toBe("3 alumni dibuatkan NPM 0000000003–0000000005.");
  });

  it("pesanTambahMassal", () => {
    expect(pesanTambahMassal({ jumlah: 2, npm_dibuat: [] })).toBe("2 anggota ditambahkan. Kata sandi awal mereka: password123.");
    expect(pesanTambahMassal({ jumlah: 2 })).toBe("2 anggota ditambahkan. Kata sandi awal mereka: password123.");
    expect(pesanTambahMassal({ jumlah: 3, npm_dibuat: ["0000000000"] })).toBe(
      "3 anggota ditambahkan. 1 alumni dibuatkan NPM 0000000000. Kata sandi awal mereka: password123.",
    );
  });
});
