/**
 * Nomor identitas arsip: ARS-<tahun registrasi>-<urut 6 digit>-<digit cek>.
 *
 * Nomor tidak memuat klasifikasi atau lokasi karena keduanya bisa berubah,
 * sedangkan identitas arsip tidak boleh berubah. Digit cek (Luhn) menangkap
 * salah ketik saat nomor disalin dari label boks atau berkas fisik.
 */
const PATTERN = /^ARS-(\d{4})-(\d{6,})-(\d)$/;

function luhnCheckDigit(digits: string): number {
  let sum = 0;
  let double = true;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = Number(digits[i]);
    if (double) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    double = !double;
  }
  return (10 - (sum % 10)) % 10;
}

export function formatArchiveId(year: number, sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new Error('Nomor urut arsip harus bilangan bulat positif');
  }
  const seq = String(sequence).padStart(6, '0');
  return `ARS-${year}-${seq}-${luhnCheckDigit(`${year}${seq}`)}`;
}

export function isValidArchiveId(id: string): boolean {
  const match = PATTERN.exec(id);
  return match !== null && luhnCheckDigit(match[1] + match[2]) === Number(match[3]);
}
