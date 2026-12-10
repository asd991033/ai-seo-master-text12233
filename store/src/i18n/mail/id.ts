/** Teks email berbahasa Indonesia: pengingat pembayaran, pemberitahuan pengiriman, dan informasi pembayaran. */

/** Cermin dari COPY.en di src/lib/recover-mail.ts */
export const recover = {
  subject: [(b: string) => `Pesanan ${b} kamu menunggu pembayaran`, (b: string) => `Pengingat terakhir: desain custom kamu masih tersimpan | ${b}`],
  hi: (n: string) => `Hai ${n},`,
  lead: ["Pesanan kamu sudah kami terima, tapi pembayarannya belum masuk. Setelah kamu bayar, kami akan mengecek desainmu lalu langsung memulai produksi.", "Barang yang kamu desain masih menunggu kamu — ini pengingat terakhir dari kami. Selesaikan pembayaran dan kami akan membuatnya persis seperti yang sudah kamu setujui. Kalau kamu sudah tidak memerlukan pesanan ini, abaikan saja email ini dan kami tidak akan menghubungimu lagi soal pesanan ini."],
  order: "Nomor pesanan", qty: "Jml", shipping: "Ongkir", total: "Total", cta: "Selesaikan pembayaran", help: "Ada kendala saat membayar? Balas email ini atau kirim pesan ke", chat: "layanan pelanggan online", line: "LINE",
  stop: "Berhenti menerima pengingat untuk pesanan ini", why: "Kamu menerima email ini karena kamu membuat pesanan di situs kami yang belum dibayar.", free: "Gratis",
};

/** Cermin dari COPY.en di src/lib/ship-mail.ts */
export const ship = {
  subject: (b: string, no: string) => `Pesanan kamu sudah dikirim | ${b} ${no}`,
  hi: (n: string) => `Hai ${n},`,
  lead: "Pesanan kamu sedang dalam perjalanan. Gunakan nomor resi di bawah ini untuk melacak paketmu.",
  note: "Info pelacakan bisa baru muncul 1–2 hari setelah label pengiriman dibuat.",
  order: "Nomor pesanan", carrier: "Kurir", tracking: "Nomor resi", qty: "Jml", cta: "Lacak paket", view: "Lihat pesanan", help: "Ada pertanyaan? Cukup balas email ini.",
  why: "Kamu menerima email ini karena pesananmu di situs kami sudah dikirim.",
};

/** Cermin dari PAYINFO_COPY.en di src/lib/payinfo-mail.ts */
export const payinfo = {
  title: { atm: "Detail transfer bank", cvs: "Kode pembayaran minimarket", barcode: "Barcode pembayaran minimarket" },
  bank: "Kode bank", account: "Nomor rekening", code: "Kode pembayaran", barcode: "Barcode", amount: "Jumlah tagihan", expire: "Bayar sebelum",
  note: { atm: "Transfer jumlah yang tepat ke rekening di atas sebelum batas waktu. Status pesanan otomatis berubah menjadi lunas setelah pembayaran diterima.", cvs: "Masukkan kode pembayaran di mesin minimarket sebelum batas waktu, lalu bayar di kasir. Status pesanan otomatis berubah menjadi lunas.", barcode: "Bayar dengan barcode di kasir minimarket sebelum batas waktu. Status pesanan otomatis berubah menjadi lunas." },
  subject: (b: string) => `Detail pembayaran untuk pesanan ${b} kamu`, hi: (n: string) => `Hai ${n},`, lead: "Berikut detail untuk menyelesaikan pembayaranmu sebelum batas waktu:", order: "Nomor pesanan", view: "Lihat pesanan",
};

/** 對應 src/lib/account-mail.ts 的 COPY.en */
export const account = {
  resetSubject: (b: string) => `Atur ulang kata sandi ${b} Anda`, hi: (n: string) => `Halo ${n},`,
  resetLead: "Kami menerima permintaan untuk mengatur ulang kata sandi Anda. Gunakan tombol di bawah untuk membuat kata sandi baru.", resetCta: "Buat kata sandi baru",
  resetNote: "Tautan berlaku 1 jam dan hanya dapat digunakan sekali. Jika Anda tidak memintanya, abaikan email ini dan kata sandi Anda tidak akan berubah.",
  linkSubject: (b: string) => `Konfirmasi email untuk menambahkan pesanan sebelumnya ke akun ${b} Anda`,
  linkLead: (n: number) => `Kami menemukan ${n} pesanan yang dibuat dengan email ini sebelum Anda memiliki akun. Konfirmasi bahwa ini Anda, dan pesanan tersebut akan ditambahkan ke akun Anda.`,
  linkCta: "Konfirmasi dan tambahkan pesanan", linkNote: "Tautan berlaku 7 hari. Jika Anda tidak membuat akun di situs kami, abaikan email ini.",
};
