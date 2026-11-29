import { describe, expect, it } from "vitest";
import { angkaEmailStudent, rapikanNpmEmail } from "../src/validation/anggotaNpmEmail";

describe("rapikanNpmEmail", () => {
  it.each([
    // alumni tanpa NPM: NPM diambil dari email student (6-12 angka saja)
    ["alumni", null, "6181901011@student.unpar.ac.id", true, "6181901011", "6181901011@student.unpar.ac.id"],
    ["alumni", null, "123@student.unpar.ac.id", true, null, "123@student.unpar.ac.id"],
    // alumni tanpa NPM & email: dibiarkan kosong, NPM buatan dibuat repository saat simpan
    ["alumni", null, null, true, null, null],
    // alumni tanpa email: email dari NPM
    ["alumni", "6181901011", null, true, "6181901011", "6181901011@student.unpar.ac.id"],
    ["alumni", "6181901011", "6181901099@student.unpar.ac.id", true, "6181901011", "6181901011@student.unpar.ac.id"],
    // email student yang angkanya beda dengan NPM dikoreksi mengikuti NPM
    ["anggota", "6182301004", "6182301040@student.unpar.ac.id", true, "6182301004", "6182301004@student.unpar.ac.id"],
    ["anggota", "6182301004", "6182301040@student.unpar.ac.id", false, "6182301004", "6182301040@student.unpar.ac.id"],
    ["listra", "6182301004", "6182301040@student.unpar.ac.id", true, "6182301004", "6182301004@student.unpar.ac.id"],
    ["pelatih", "6182301004", "6182301040@student.unpar.ac.id", true, "6182301004", "6182301040@student.unpar.ac.id"],
    // email lain tidak disentuh
    ["anggota", "6182301004", "budi@gmail.com", true, "6182301004", "budi@gmail.com"],
    ["anggota", "6182301004", "6182301004@unpar.ac.id", true, "6182301004", "6182301004@unpar.ac.id"],
    // NPM dari email hanya untuk alumni
    ["anggota", null, "6182301004@student.unpar.ac.id", true, null, "6182301004@student.unpar.ac.id"],
    ["anggota", null, null, true, null, null],
  ])("%s, npm %s, email %s, koreksi %s → npm %s, email %s", (peran, npm, email, koreksi, npmBaru, emailBaru) => {
    expect(rapikanNpmEmail({ peran, npm, email }, { koreksi })).toEqual({ npm: npmBaru, email: emailBaru });
  });
});

describe("angkaEmailStudent", () => {
  it("spasi dan huruf besar tetap dikenali; email student tanpa angka bukan email student", () => {
    expect(angkaEmailStudent(" 6182301040@STUDENT.UNPAR.AC.ID ")).toBe("6182301040");
    expect(angkaEmailStudent("budi@student.unpar.ac.id")).toBeNull();
    expect(angkaEmailStudent(null)).toBeNull();
  });
});
