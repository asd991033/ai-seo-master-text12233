/** Nội dung email tiếng Việt (Việt Nam): nhắc thanh toán, thông báo gửi hàng và thông tin thanh toán. */

/** Tương ứng COPY.en trong src/lib/recover-mail.ts */
export const recover = {
  subject: [(b: string) => `Đơn hàng ${b} của bạn đang chờ thanh toán`, (b: string) => `Nhắc nhở cuối cùng: thiết kế của bạn vẫn đang được lưu | ${b}`],
  hi: (n: string) => `Xin chào ${n},`,
  lead: ["Đơn hàng của bạn đã được đặt, nhưng chúng tôi chưa nhận được thanh toán. Ngay khi bạn thanh toán, chúng tôi sẽ duyệt thiết kế và bắt đầu sản xuất.", "Những sản phẩm bạn đã thiết kế vẫn đang chờ bạn — đây là lời nhắc cuối cùng của chúng tôi. Hãy hoàn tất thanh toán và chúng tôi sẽ sản xuất đúng như thiết kế bạn đã duyệt. Nếu bạn không còn cần đơn hàng này, chỉ cần bỏ qua email này, chúng tôi sẽ không liên hệ lại về đơn hàng này nữa."],
  order: "Mã đơn hàng", qty: "SL", shipping: "Phí vận chuyển", total: "Tổng cộng", cta: "Hoàn tất thanh toán", help: "Gặp khó khăn khi thanh toán? Hãy trả lời email này hoặc nhắn tin cho", chat: "bộ phận hỗ trợ trực tuyến", line: "LINE",
  stop: "Ngừng nhận lời nhắc cho đơn hàng này", why: "Bạn nhận được email này vì bạn đã đặt một đơn hàng trên trang web của chúng tôi nhưng chưa thanh toán.", free: "Miễn phí",
};

/** Tương ứng COPY.en trong src/lib/ship-mail.ts */
export const ship = {
  subject: (b: string, no: string) => `Đơn hàng của bạn đã được gửi đi | ${b} ${no}`,
  hi: (n: string) => `Xin chào ${n},`,
  lead: "Đơn hàng của bạn đang trên đường giao. Dùng mã vận đơn bên dưới để theo dõi kiện hàng.",
  note: "Thông tin theo dõi có thể mất 1–2 ngày để hiển thị sau khi tạo vận đơn.",
  order: "Mã đơn hàng", carrier: "Đơn vị vận chuyển", tracking: "Mã vận đơn", qty: "SL", cta: "Theo dõi kiện hàng", view: "Xem đơn hàng", help: "Có câu hỏi? Bạn chỉ cần trả lời email này.",
  why: "Bạn nhận được email này vì đơn hàng bạn đặt trên trang web của chúng tôi đã được gửi đi.",
};

/** Tương ứng PAYINFO_COPY.en trong src/lib/payinfo-mail.ts */
export const payinfo = {
  title: { atm: "Thông tin chuyển khoản ngân hàng", cvs: "Mã thanh toán tại cửa hàng tiện lợi", barcode: "Mã vạch thanh toán tại cửa hàng tiện lợi" },
  bank: "Mã ngân hàng", account: "Số tài khoản", code: "Mã thanh toán", barcode: "Mã vạch", amount: "Số tiền cần thanh toán", expire: "Thanh toán trước",
  note: { atm: "Vui lòng chuyển đúng số tiền vào tài khoản trên trước hạn thanh toán. Đơn hàng sẽ tự động chuyển sang trạng thái đã thanh toán khi nhận được tiền.", cvs: "Nhập mã thanh toán tại máy kiosk của cửa hàng tiện lợi trước hạn thanh toán, sau đó thanh toán tại quầy. Đơn hàng sẽ tự động chuyển sang trạng thái đã thanh toán.", barcode: "Thanh toán bằng mã vạch tại quầy của cửa hàng tiện lợi trước hạn thanh toán. Đơn hàng sẽ tự động chuyển sang trạng thái đã thanh toán." },
  subject: (b: string) => `Thông tin thanh toán cho đơn hàng ${b} của bạn`, hi: (n: string) => `Xin chào ${n},`, lead: "Dưới đây là thông tin để bạn hoàn tất thanh toán trước hạn:", order: "Mã đơn hàng", view: "Xem đơn hàng",
};

/** 對應 src/lib/account-mail.ts 的 COPY.en */
export const account = {
  resetSubject: (b: string) => `Đặt lại mật khẩu ${b} của bạn`, hi: (n: string) => `Chào ${n},`,
  resetLead: "Chúng tôi đã nhận được yêu cầu đặt lại mật khẩu của bạn. Nhấn nút bên dưới để tạo mật khẩu mới.", resetCta: "Tạo mật khẩu mới",
  resetNote: "Liên kết có hiệu lực trong 1 giờ và chỉ dùng được một lần. Nếu bạn không yêu cầu, hãy bỏ qua email này, mật khẩu của bạn sẽ không thay đổi.",
  linkSubject: (b: string) => `Xác nhận email để thêm các đơn hàng trước vào tài khoản ${b}`,
  linkLead: (n: number) => `Chúng tôi tìm thấy ${n} đơn hàng đặt bằng email này trước khi bạn có tài khoản. Xác nhận đó là bạn, các đơn hàng sẽ được thêm vào tài khoản của bạn.`,
  linkCta: "Xác nhận và thêm đơn hàng", linkNote: "Liên kết có hiệu lực trong 7 ngày. Nếu bạn không tạo tài khoản trên trang của chúng tôi, hãy bỏ qua email này.",
};
