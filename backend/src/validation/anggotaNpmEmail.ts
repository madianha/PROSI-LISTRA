// Aturan NPM & email anggota (spec feat/alumniHandle). Frontend punya salinannya di
// prosi-listra-frontend/src/utils/anggota.js untuk pratinjau Tambah Massal; ubah keduanya bersamaan.

/** Peran yang emailnya tidak pernah dikoreksi mengikuti NPM. */
export const PERAN_TANPA_KOREKSI_EMAIL = ["pelatih", "admin"];

const EMAIL_STUDENT = /^(\d+)@student\.unpar\.ac\.id$/i;
const NPM_SAH = /^\d{6,12}$/;

export function emailStudent(npm: string): string {
  return `${npm}@student.unpar.ac.id`;
}

/** Angka di depan email student (`6182301004@student.unpar.ac.id` → `6182301004`); email lain → null. */
export function angkaEmailStudent(email: string | null | undefined): string | null {
  const cocok = EMAIL_STUDENT.exec(String(email ?? "").trim());
  return cocok ? cocok[1] : null;
}

/**
 * Lengkapi dan rapikan NPM & email satu anggota. `peran` = nilai database (alumni, anggota, ...).
 * 1. Alumni tanpa NPM dengan email student: NPM = angka email itu.
 * 2. `koreksi`: email student yang angkanya beda dengan NPM menjadi `<NPM>@student.unpar.ac.id`
 *    (kecuali Pelatih dan Admin). Email lain tidak disentuh.
 * 3. Alumni tanpa email: email = `<NPM>@student.unpar.ac.id`.
 * Alumni yang tetap tanpa NPM mendapat NPM buatan dari repository saat disimpan.
 */
export function rapikanNpmEmail(
  data: { peran: string; npm: string | null; email: string | null },
  opsi: { koreksi: boolean }
): { npm: string | null; email: string | null } {
  const alumni = data.peran === "alumni";
  let { npm, email } = data;
  const angka = angkaEmailStudent(email);

  if (alumni && !npm && angka && NPM_SAH.test(angka)) npm = angka;

  const npmSah = Boolean(npm && NPM_SAH.test(npm));
  if (opsi.koreksi && npmSah && angka !== null && angka !== npm && !PERAN_TANPA_KOREKSI_EMAIL.includes(data.peran)) {
    email = emailStudent(npm as string);
  }

  if (alumni && !email && npmSah) email = emailStudent(npm as string);

  return { npm, email };
}
