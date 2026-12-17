# Panduan Admin: Transaksi & Invoice WhatsApp

Panduan singkat untuk admin toko. Berlaku untuk versi dengan fitur invoice (Desember 2026).

---

## 1. Input transaksi

**Customer baru:** Database Customer → **Tambah Customer**.
1. Isi **nomor telepon** dulu. Kalau nomor sudah terdaftar, muncul kotak kuning → klik
   **Pakai customer ini** (jangan buat customer ganda).
2. Isi kendaraan dan aki #1.
3. Customer beli lebih dari satu aki? Klik **Tambah aki lain di transaksi ini**. Pilih aki itu
   untuk mobil yang sama, mobil lain milik customer, atau **+ Kendaraan baru**.
4. Cek **Ringkasan Invoice** di samping form (item dan total).
5. Klik **Simpan & Kirim Invoice** (langsung kirim) atau **Simpan saja** (kirim nanti).

**Customer lama (repeat order):** buka detail customer → **Tambah Transaksi**. Form langsung
memakai data customer itu; pilih kendaraannya lalu isi aki seperti di atas.

> **Satu kali simpan = satu invoice.** Semua aki dalam satu form masuk ke invoice yang sama.
> Jadi masukkan semua aki satu kunjungan dalam **satu form**, jangan disimpan satu per satu.

---

## 2. Kirim invoice

Popup invoice bisa dibuka dari:
- popup **Transaksi tersimpan** setelah klik Simpan & Kirim Invoice,
- tombol **Kirim Invoice WhatsApp** di daftar customer atau di detail customer,
- tombol **Invoice** di setiap kartu pembelian (detail customer).

Di popup:
- **Kirim via WhatsApp**: membuka chat customer dengan pesan invoice dan **link invoice**.
  Pesan bisa diedit dulu. Tekan kirim di WhatsApp.
- **Salin gambar invoice**: lalu di chat WhatsApp tekan **Ctrl+V** untuk mengirim gambar invoice.
- **Unduh PDF**: menyimpan invoice A4.
- **Kirim ulang** memakai nomor invoice dan link yang sama (tidak membuat invoice baru).

Status di kartu pembelian: **Belum dikirim** (kuning), **Terkirim** (hijau), **Dibatalkan** (merah, dicoret).

**Link invoice** (`…/i/…`) bisa dibuka customer di HP tanpa login, berisi invoice dan tombol
unduh PDF / simpan gambar. Nomor HP customer di halaman itu disamarkan.

---

## 3. Salah input? Edit, batalkan, atau hapus

| Kejadian | Yang terjadi | Yang perlu dilakukan |
|---|---|---|
| Data aki/harga diedit setelah invoice dibuat | Muncul label oranye **Data pembelian berubah**. Invoice masih memakai data lama. | Owner / Super Admin: buka invoice → **Buat ulang invoice dari data terbaru**. |
| Invoice salah dan perlu ditarik | — | Owner / Super Admin: buka invoice → **Batalkan invoice ini** → isi alasan → **Batalkan & buat invoice baru** atau **Batalkan saja**. |
| Pembelian atau kendaraan dihapus | Invoice yang berisi pembelian itu **otomatis dibatalkan** (diberi tahu di konfirmasi hapus). | Kalau masih ada aki lain di invoice itu, buka invoice-nya lagi untuk membuat yang baru. |

Invoice yang dibatalkan tetap tercatat (dicoret, ada alasannya) dan **link-nya berhenti berlaku**.
Kalau invoice lama sudah terkirim, kirim invoice baru ke customer.

---

## 4. Filter cepat di Database Customer

Tombol di bawah kotak cari:
- **Garansi habis ≤ 30 hari**: customer untuk diingatkan ganti aki.
- **Penjualan bulan ini**: transaksi bulan berjalan.
- **Agen / Dealer** dan **Tukar tambah**.
- **Garansi sudah habis**: peluang penjualan ulang.

Tombol **Filter** membuka pilihan lengkap (tanggal beli, cabang, merek aki, status garansi).
**Reset semua** menghapus semua filter. **Export** mengunduh data sesuai filter aktif.

---

## 5. Tips WhatsApp

- Kirim dari nomor WhatsApp toko, satu per satu ke customer yang baru belanja.
- Minta customer menyimpan nomor toko atau membalas pesan saat di kasir.
- Jangan pakai pemendek link (bit.ly dan sejenisnya) dan jangan pakai nomor ini untuk promo massal.
