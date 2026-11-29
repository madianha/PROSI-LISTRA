export function normalizeYear(val) {
  if (val === null || val === undefined || val === "") return null;

  const cleanStr = String(val).replace(/\D/g, "");
  if (!cleanStr) return null;

  const num = parseInt(cleanStr, 10);
  if (Number.isNaN(num) || num <= 0) return null;

  if (num < 100) {
    return 2000 + num;
  }
  return num;
}

export function extractUnparEmail(email) {
  if (!email || typeof email !== "string") return null;
  const trimmed = email.trim();
  const match = trimmed.match(/^(\d+)@student\.unpar\.ac\.id$/i);
  if (!match) return null;

  const npm = match[1];
  // NPM Unpar standar: 10 digit, contoh: 6182301002
  // Digit 1-3 kode prodi (misal 618), digit 4-5 angkatan (misal 23)
  let angkatan = null;
  if (npm.length >= 5) {
    const rawAngkatan = npm.substring(3, 5);
    const parsed = parseInt(rawAngkatan, 10);
    if (!Number.isNaN(parsed) && parsed > 0) {
      angkatan = parsed;
    }
  }

  return { npm, angkatan };
}

// ===== Aturan NPM & email (salinan backend/src/validation/anggotaNpmEmail.ts; ubah keduanya bersamaan) =====
// Di sini hanya untuk pratinjau tabel Tambah Massal: backend tetap yang menentukan saat menyimpan.

const NPM_SAH = /^\d{6,12}$/;
const PERAN_TANPA_KOREKSI_EMAIL = ["pelatih", "admin"];

const normalPeran = (peran) => String(peran ?? "").trim().toLowerCase();

/** Label peran di tabel ("Alumni", "alumni", " ALUMNI ") = Alumni. */
export const adalahAlumni = (peran) => normalPeran(peran) === "alumni";

export const emailStudent = (npm) => `${npm}@student.unpar.ac.id`;

/**
 * Satu baris tabel (teks): lengkapi NPM/email alumni dan koreksi email student yang angkanya beda dengan NPM.
 * Hasil `tanda` menandai sel yang diubah: { npm?: {jenis:"otomatis"}, email?: {jenis:"dikoreksi", dari} | {jenis:"otomatis"} }.
 * Alumni yang tetap tanpa NPM mendapat NPM buatan dari server saat disimpan.
 */
export function rapikanNpmEmail({ peran, npm, email }) {
  const alumni = adalahAlumni(peran);
  let npmBaru = String(npm ?? "").trim();
  let emailBaru = String(email ?? "").trim();
  const angka = extractUnparEmail(emailBaru)?.npm ?? null;
  const tanda = {};

  if (alumni && !npmBaru && angka && NPM_SAH.test(angka)) {
    npmBaru = angka;
    tanda.npm = { jenis: "otomatis" };
  }

  const npmSah = NPM_SAH.test(npmBaru);
  if (npmSah && angka !== null && angka !== npmBaru && !PERAN_TANPA_KOREKSI_EMAIL.includes(normalPeran(peran))) {
    tanda.email = { jenis: "dikoreksi", dari: emailBaru };
    emailBaru = emailStudent(npmBaru);
  }

  if (alumni && !emailBaru && npmSah) {
    emailBaru = emailStudent(npmBaru);
    tanda.email = { jenis: "otomatis" };
  }

  return { npm: npmBaru, email: emailBaru, tanda };
}

/** "3 alumni dibuatkan NPM 0000000003–0000000005." ("" bila tidak ada NPM buatan). */
export function ringkasNpmDibuat(npmDibuat = []) {
  if (npmDibuat.length === 0) return "";
  if (npmDibuat.length === 1) return `1 alumni dibuatkan NPM ${npmDibuat[0]}.`;
  return `${npmDibuat.length} alumni dibuatkan NPM ${npmDibuat[0]}–${npmDibuat[npmDibuat.length - 1]}.`;
}

/** Pesan berhasil setelah Tambah Massal, dari balasan server { jumlah, npm_dibuat }. */
export function pesanTambahMassal({ jumlah, npm_dibuat = [] }) {
  const ringkas = ringkasNpmDibuat(npm_dibuat);
  return `${jumlah} anggota ditambahkan.${ringkas ? ` ${ringkas}` : ""} Kata sandi awal mereka: password123.`;
}
