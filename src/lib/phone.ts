/**
 * Penyeragaman nomor telepon customer — acuan "1 nomor = 1 customer".
 *
 * Aturannya HARUS sama dengan fungsi database `normalize_phone()` di
 * supabase/migrations/013_phone_normalization.sql:
 *   "0812-3456-7890", "+62 812 3456 7890", "62812...", "812..."  →  "081234567890"
 *   kosong, "-", atau kurang dari 8 digit                        →  null
 */
export function normalizePhone(raw: string | null | undefined): string | null {
  const digits = (raw ?? '').replace(/\D/g, '')
  let num = digits
  if (digits.startsWith('62')) {
    num = '0' + digits.slice(2)
  } else if (digits.startsWith('8')) {
    num = '0' + digits
  }
  return num.length >= 8 ? num : null
}

/** true kalau dua nomor dianggap sama setelah diseragamkan (nomor kosong tidak pernah sama). */
export function isSamePhone(a: string | null | undefined, b: string | null | undefined): boolean {
  const na = normalizePhone(a)
  return na !== null && na === normalizePhone(b)
}
