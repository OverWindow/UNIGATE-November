import type { Language } from "./landing-content";
import type { CreditEntry } from "./writing/writing-api";

export const billingEmail = "billing@unigate.kr";
export const paymentHistoryContent = {
  ko: {
    refundTitle: "일회성 크레딧 환불", orders: "내 충전 주문", loginForOrders: "로그인하고 내 주문 보기",
    policy: "일회성으로 충전한 크레딧이 해당 주문에 모두 남아 있으면 결제 금액 전액을 환불받을 수 있습니다. 일부를 사용했다면 해당 주문의 ‘고객 문의’로 남은 유료 크레딧의 환불을 문의해 주세요.",
    back: "크레딧으로 돌아가기", empty: "아직 일회성 충전 결제가 없습니다.", refund: "전액 환불", contact: "고객 문의",
    remaining: "잔여", held: "크레딧 보류 중", processing: "환불 처리 중", refunded: "전액 환불 완료", no_payment: "결제 금액 없음",
    confirming: "환불 접수 확인", error: "환불 상태를 확인하지 못했습니다. 내역을 다시 확인해 주세요.",
    failed: "환불이 완료되지 않았습니다. 다시 시도하거나 결제 문의를 이용해 주세요.",
    inquiry: {
      email: "받는 사람 이메일", order: "주문번호", copy: "복사", copied: "복사됨", close: "닫기",
      instructions: "Gmail이나 네이버 메일 등 평소 쓰시는 메일에서 새 메일을 열어 주세요. 아래 이메일 주소를 받는 사람에 붙여넣고, 본문에 주문번호와 문의 내용을 함께 적어 보내 주세요.",
      example: "환불을 원하시면 주문번호와 함께 “이 주문에 남아 있는 크레딧을 환불받고 싶습니다”라고 적어 주세요.",
      manualCopy: "자동 복사를 사용할 수 없습니다. 이메일 주소나 주문번호를 선택하거나 길게 눌러 직접 복사해 주세요.",
    },
    confirm: (amount: string, credits: string) => `${amount} 전액을 환불하고 ${credits}크레딧을 회수할까요?`,
  },
  en: {
    refundTitle: "One-time credit refunds", orders: "My top-ups", loginForOrders: "Sign in to view my top-ups",
    policy: "You can get a full refund for a one-time top-up if all the credits from that order are unused. If you’ve used some, select “Contact billing” on the order to ask about a refund for the remaining paid credits.",
    back: "Back to credits", empty: "No one-time top-ups yet.", refund: "Full refund", contact: "Contact billing",
    remaining: "Remaining", held: "Credits on hold", processing: "Refund processing", refunded: "Fully refunded", no_payment: "No payment",
    confirming: "Check refund request", error: "Couldn’t confirm the refund status. Refresh your payment history.",
    failed: "The refund did not complete. Try again or contact billing.",
    inquiry: {
      email: "Recipient email", order: "Order number", copy: "Copy", copied: "Copied", close: "Close",
      instructions: "Open a new message in your usual email service, such as Gmail. Paste the address below into the To field and include your order number and question in the message before sending.",
      example: "For a refund, include your order number and a short message such as “I’d like a refund for the remaining credits on this order.”",
      manualCopy: "Automatic copying is blocked. Select the email address or order number, or press and hold it, then choose Copy.",
    },
    confirm: (amount: string, credits: string) => `Refund ${amount} in full and return ${credits} credits?`,
  },
  id: {
    refundTitle: "Pengembalian dana isi ulang satu kali", orders: "Pesanan isi ulang saya", loginForOrders: "Masuk untuk melihat pesanan saya",
    policy: "Kamu bisa meminta pengembalian dana penuh jika semua kredit dari pesanan isi ulang satu kali masih tersisa. Jika sebagian sudah digunakan, pilih “Hubungi layanan pembayaran” pada pesanan tersebut untuk menanyakan pengembalian dana atas sisa kredit berbayar.",
    back: "Kembali ke kredit", empty: "Belum ada pembayaran isi ulang satu kali.", refund: "Pengembalian dana penuh", contact: "Hubungi layanan pembayaran",
    remaining: "Sisa", held: "Kredit ditahan", processing: "Pengembalian dana diproses", refunded: "Dana dikembalikan penuh", no_payment: "Tidak ada pembayaran",
    confirming: "Periksa permintaan", error: "Status pengembalian dana belum terkonfirmasi. Muat ulang riwayat pembayaran.",
    failed: "Pengembalian dana belum selesai. Coba lagi atau hubungi layanan pembayaran.",
    inquiry: {
      email: "Email penerima", order: "Nomor pesanan", copy: "Salin", copied: "Tersalin", close: "Tutup",
      instructions: "Buat pesan baru di layanan email yang biasa kamu gunakan, seperti Gmail. Tempel alamat di bawah ini di kolom penerima, lalu tulis nomor pesanan dan pertanyaanmu di isi pesan sebelum mengirimnya.",
      example: "Untuk meminta pengembalian dana, sertakan nomor pesanan dan pesan singkat seperti “Saya ingin meminta pengembalian dana untuk sisa kredit pada pesanan ini.”",
      manualCopy: "Penyalinan otomatis diblokir. Pilih atau tekan lama alamat email atau nomor pesanan, lalu pilih Salin.",
    },
    confirm: (amount: string, credits: string) => `Kembalikan dana penuh ${amount} dan tarik ${credits} kredit?`,
  },
  zh: {
    refundTitle: "单次积分充值退款", orders: "我的充值订单", loginForOrders: "登录查看我的订单",
    policy: "如果某笔单次充值订单的积分尚未使用，您可以申请全额退款。如果已使用部分积分，请选择该订单的“联系客服”，咨询剩余付费积分的退款事宜。",
    back: "返回积分页面", empty: "暂无单次充值订单。", refund: "全额退款", contact: "联系客服",
    remaining: "剩余", held: "积分已冻结", processing: "退款处理中", refunded: "已全额退款", no_payment: "无付款金额",
    confirming: "确认退款申请", error: "无法确认退款状态，请重新查看付款记录。",
    failed: "退款未完成，请重试或联系客服。",
    inquiry: {
      email: "收件人邮箱", order: "订单号", copy: "复制", copied: "已复制", close: "关闭",
      instructions: "请在您常用的邮箱（如 Gmail）中新建邮件，将下方邮箱地址粘贴到收件人栏，并在正文中写明订单号和咨询内容后发送。",
      example: "如需退款，请附上订单号，并注明“我想申请退还此订单中剩余积分对应的款项”。",
      manualCopy: "无法自动复制。请选中或长按邮箱地址或订单号，手动复制。",
    },
    confirm: (amount: string, credits: string) => `确认全额退还 ${amount} 并收回 ${credits} 积分吗？`,
  },
  vi: {
    refundTitle: "Hoàn tiền cho lần nạp điểm lẻ", orders: "Đơn nạp điểm của tôi", loginForOrders: "Đăng nhập để xem đơn nạp điểm",
    policy: "Bạn có thể được hoàn toàn bộ số tiền của một lần nạp lẻ nếu chưa dùng điểm nào từ đơn đó. Nếu đã dùng một phần, hãy chọn “Liên hệ hỗ trợ” trên đơn để hỏi về việc hoàn tiền cho số điểm đã mua còn lại.",
    back: "Quay lại trang điểm", empty: "Chưa có giao dịch nạp điểm lẻ nào.", refund: "Hoàn tiền toàn bộ", contact: "Liên hệ hỗ trợ",
    remaining: "Còn lại", held: "Điểm đang được tạm giữ", processing: "Đang xử lý hoàn tiền", refunded: "Đã hoàn tiền toàn bộ", no_payment: "Không phát sinh thanh toán",
    confirming: "Kiểm tra yêu cầu hoàn tiền", error: "Không thể xác nhận trạng thái hoàn tiền. Vui lòng kiểm tra lại lịch sử thanh toán.",
    failed: "Chưa hoàn tất việc hoàn tiền. Vui lòng thử lại hoặc liên hệ hỗ trợ thanh toán.",
    inquiry: {
      email: "Email người nhận", order: "Mã đơn hàng", copy: "Sao chép", copied: "Đã sao chép", close: "Đóng",
      instructions: "Hãy soạn thư mới trong ứng dụng email bạn thường dùng, chẳng hạn như Gmail. Dán địa chỉ bên dưới vào ô người nhận, ghi mã đơn hàng và nội dung cần hỗ trợ trong thư rồi gửi.",
      example: "Để yêu cầu hoàn tiền, hãy ghi mã đơn hàng kèm lời nhắn như “Tôi muốn được hoàn tiền cho số điểm còn lại trong đơn hàng này.”",
      manualCopy: "Không thể tự động sao chép. Hãy chọn hoặc nhấn giữ địa chỉ email hay mã đơn hàng để sao chép thủ công.",
    },
    confirm: (amount: string, credits: string) => `Bạn muốn hoàn lại toàn bộ ${amount} và thu hồi ${credits} điểm?`,
  },
};

interface Copy {
  title: string;
  available: string; balance: string; reserved: string; unit: string;
  pendingRefund: (amount: string) => string;
  transactions: string; transactionNote: string; balanceAfter: string; reservedAfter: string;
  empty: string; loading: string; error: string; retry: string; refresh: string;
  loginRequired: string; previous: string; next: string; page: string;
  topup: string; checkAgain: string; priceLoading: string; priceUnavailable: string;
  cardIssuerNotice: string; paymentHistory: string;
  checkout: Record<"opening" | "checking" | "delayed" | "fulfilled" | "expired" | "startError" | "checkError" | "unavailable" | "priceChanged", string>;
  kinds: Record<CreditEntry["kind"], string>;
}

export const creditsContent: Record<Language, Copy> = {
  ko: {
    title: "내 크레딧",
    available: "사용 가능", balance: "남은 크레딧", reserved: "보류 크레딧", unit: "크레딧",
    pendingRefund: amount => `환불로 차감할 크레딧이 ${amount}개 남았습니다. 새로 적립되거나 보류가 해제될 때 자동으로 차감됩니다.`,
    transactions: "크레딧 내역", transactionNote: "가입하면 100크레딧을 받습니다. 쓰기 세트를 처음 열 때 100크레딧을 사용합니다. 한 번 연 세트는 다시 열 수 있고, 문항당 AI 첨삭을 최대 20회 받을 수 있습니다.",
    balanceAfter: "남은 크레딧", reservedAfter: "보류 크레딧",
    empty: "아직 크레딧 내역이 없습니다.", loading: "크레딧 정보를 불러오는 중입니다.",
    error: "크레딧 정보를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.", retry: "다시 시도", refresh: "새로고침",
    loginRequired: "로그인하면 내 크레딧 내역을 확인할 수 있습니다.", previous: "이전", next: "다음", page: "페이지",
    topup: "충전", checkAgain: "결제 상태 다시 확인",
    cardIssuerNotice: "결제 시 한국 밖에서 발급된 카드를 사용해 주세요.",
    priceLoading: "충전 가격을 불러오는 중입니다.", priceUnavailable: "충전 가격을 불러올 수 없습니다.",
    paymentHistory: "결제 내역",
    checkout: {
      opening: "Stripe 결제창을 여는 중입니다.", checking: "결제 확인 중입니다.",
      delayed: "결제 확인에 시간이 걸리고 있습니다. 잠시 후 상태를 다시 확인해 주세요.",
      fulfilled: "1,000크레딧을 충전했습니다.", expired: "결제 시간이 만료되었습니다. 새로 충전할 수 있습니다.",
      startError: "결제창을 열지 못했습니다. 잠시 후 충전 버튼을 다시 눌러 주세요.",
      checkError: "결제 상태를 불러오지 못했습니다.", unavailable: "이 주문을 찾을 수 없습니다.",
      priceChanged: "충전 가격이 변경되었습니다. 새 가격을 확인한 뒤 결제를 진행해 주세요.",
    },
    kinds: { grant: "지급", reserve: "보류 크레딧", capture: "평가 사용", release: "보류 해제", welcome: "신규 가입 지급", unlock: "세트 열람", purchase: "유료 충전", plan_bonus: "플랜 지급", refund: "환불 차감", restore: "환불 복원" },
  },
  en: {
    title: "My credits",
    available: "Available", balance: "Remaining credits", reserved: "Credits on hold", unit: "credits",
    pendingRefund: amount => `${amount} credits are still due for a refund. They will be deducted as credits are added or released from hold.`,
    transactions: "Credit history", transactionNote: "Get 100 credits when you sign up. 100 credits unlock a writing set. You can reopen it anytime and get up to 20 AI reviews per question.",
    balanceAfter: "Remaining credits", reservedAfter: "Credits on hold",
    empty: "No credit activity yet.", loading: "Loading your credits…",
    error: "Unable to load your credits. Please try again shortly.", retry: "Try again", refresh: "Refresh",
    loginRequired: "Sign in to view your credit history.", previous: "Previous", next: "Next", page: "Page",
    topup: "Top up", checkAgain: "Check payment status",
    cardIssuerNotice: "Please use a card issued outside South Korea.",
    priceLoading: "Loading the purchase price…", priceUnavailable: "Couldn’t load the purchase price.",
    paymentHistory: "Payment history",
    checkout: {
      opening: "Opening Stripe Checkout…", checking: "Confirming your payment…",
      delayed: "Your payment is still being confirmed. Check its status again shortly.",
      fulfilled: "1,000 credits added.", expired: "Checkout expired. You can start a new purchase.",
      startError: "Couldn’t open checkout. Try the purchase button again shortly.",
      checkError: "Couldn’t load the payment status.", unavailable: "Order not found.",
      priceChanged: "The price has changed. Review the new price before continuing.",
    },
    kinds: { grant: "Granted", reserve: "On hold", capture: "Charged", release: "Released", welcome: "Signup bonus", unlock: "Set access", purchase: "Credit purchase", plan_bonus: "Plan bonus", refund: "Refund deduction", restore: "Refund reversal" },
  },
  id: {
    title: "Kredit saya",
    available: "Tersedia", balance: "Sisa kredit", reserved: "Kredit ditahan", unit: "kredit",
    pendingRefund: amount => `Masih ada ${amount} kredit yang perlu dipotong karena pengembalian dana. Kredit akan dipotong saat saldo bertambah atau kredit yang ditahan dilepas.`,
    transactions: "Riwayat kredit", transactionNote: "Dapatkan 100 kredit saat mendaftar. Gunakan 100 kredit untuk membuka satu paket menulis. Paket dapat dibuka kembali kapan saja dan mencakup hingga 20 ulasan AI per soal.",
    balanceAfter: "Sisa kredit", reservedAfter: "Kredit ditahan",
    empty: "Belum ada riwayat kredit.", loading: "Memuat informasi kredit…",
    error: "Informasi kredit tidak dapat dimuat. Silakan coba lagi sebentar.", retry: "Coba lagi", refresh: "Muat ulang",
    loginRequired: "Masuk untuk melihat riwayat kredit Anda.", previous: "Sebelumnya", next: "Berikutnya", page: "Halaman",
    topup: "Isi ulang", checkAgain: "Periksa status pembayaran",
    cardIssuerNotice: "Gunakan kartu yang diterbitkan di luar Korea Selatan.",
    priceLoading: "Memuat harga kredit…", priceUnavailable: "Harga kredit tidak dapat dimuat.",
    paymentHistory: "Riwayat pembayaran",
    checkout: {
      opening: "Membuka halaman pembayaran Stripe…", checking: "Mengonfirmasi pembayaran…",
      delayed: "Pembayaran masih diproses. Periksa kembali statusnya sebentar lagi.",
      fulfilled: "1.000 kredit telah ditambahkan.", expired: "Sesi pembayaran berakhir. Anda dapat memulai pembelian baru.",
      startError: "Halaman pembayaran tidak dapat dibuka. Coba lagi sebentar.",
      checkError: "Status pembayaran tidak dapat dimuat.", unavailable: "Pesanan tidak ditemukan.",
      priceChanged: "Harga telah berubah. Periksa harga baru sebelum melanjutkan pembayaran.",
    },
    kinds: { grant: "Diberikan", reserve: "Ditahan", capture: "Dipotong", release: "Dilepas", welcome: "Bonus pendaftaran", unlock: "Akses paket", purchase: "Pembelian kredit", plan_bonus: "Bonus paket", refund: "Potongan pengembalian dana", restore: "Pemulihan kredit" },
  },
  zh: {
    title: "我的积分",
    available: "可用积分", balance: "剩余积分", reserved: "冻结积分", unit: "积分",
    pendingRefund: amount => `退款后尚需扣回 ${amount} 积分。积分到账或解冻时将自动扣回。`,
    transactions: "积分明细", transactionNote: "注册即送 100 积分。首次打开一套写作练习需使用 100 积分。解锁后可随时重新打开，每道题最多可获得 20 次 AI 批改。",
    balanceAfter: "剩余积分", reservedAfter: "冻结积分",
    empty: "暂无积分记录。", loading: "正在加载积分信息。",
    error: "无法加载积分信息，请稍后重试。", retry: "重试", refresh: "刷新",
    loginRequired: "登录后即可查看积分明细。", previous: "上一页", next: "下一页", page: "页码",
    topup: "充值", checkAgain: "重新查看付款状态",
    cardIssuerNotice: "请使用在韩国境外发行的银行卡付款。",
    priceLoading: "正在加载充值价格。", priceUnavailable: "无法加载充值价格。",
    paymentHistory: "付款记录",
    checkout: {
      opening: "正在打开 Stripe 付款页面。", checking: "正在确认付款。",
      delayed: "付款确认需要一些时间，请稍后再次查看状态。",
      fulfilled: "已充值 1,000 积分。", expired: "付款已超时，您可以重新充值。",
      startError: "无法打开付款页面，请稍后再次点击充值按钮。",
      checkError: "无法加载付款状态。", unavailable: "找不到此订单。",
      priceChanged: "充值价格已变更，请确认新价格后再付款。",
    },
    kinds: { grant: "发放", reserve: "积分冻结", capture: "批改扣除", release: "积分解冻", welcome: "注册赠送", unlock: "解锁练习", purchase: "付费充值", plan_bonus: "套餐赠送", refund: "退款扣回", restore: "退款撤销返还" },
  },
  vi: {
    title: "Điểm của tôi",
    available: "Điểm khả dụng", balance: "Điểm còn lại", reserved: "Điểm tạm giữ", unit: "điểm",
    pendingRefund: amount => `Còn ${amount} điểm cần trừ do hoàn tiền. Hệ thống sẽ tự động trừ khi bạn nhận thêm điểm hoặc khi điểm được giải tỏa.`,
    transactions: "Lịch sử điểm", transactionNote: "Bạn được tặng 100 điểm khi đăng ký. Lần đầu mở một bộ đề viết sẽ tốn 100 điểm. Bạn có thể mở lại bộ đề bất cứ lúc nào và nhận tối đa 20 lượt AI chữa bài cho mỗi câu.",
    balanceAfter: "Điểm còn lại", reservedAfter: "Điểm tạm giữ",
    empty: "Chưa có giao dịch điểm nào.", loading: "Đang tải thông tin điểm…",
    error: "Không thể tải thông tin điểm. Vui lòng thử lại sau.", retry: "Thử lại", refresh: "Làm mới",
    loginRequired: "Đăng nhập để xem lịch sử điểm của bạn.", previous: "Trước", next: "Sau", page: "Trang",
    topup: "Nạp điểm", checkAgain: "Kiểm tra lại trạng thái thanh toán",
    cardIssuerNotice: "Vui lòng thanh toán bằng thẻ phát hành ngoài Hàn Quốc.",
    priceLoading: "Đang tải giá nạp điểm…", priceUnavailable: "Không thể tải giá nạp điểm.",
    paymentHistory: "Lịch sử thanh toán",
    checkout: {
      opening: "Đang mở trang thanh toán Stripe…", checking: "Đang xác nhận thanh toán…",
      delayed: "Việc xác nhận thanh toán cần thêm thời gian. Vui lòng kiểm tra lại trạng thái sau.",
      fulfilled: "Đã nạp 1.000 điểm.", expired: "Phiên thanh toán đã hết hạn. Bạn có thể nạp lại.",
      startError: "Không thể mở trang thanh toán. Vui lòng nhấn lại nút nạp điểm sau.",
      checkError: "Không thể tải trạng thái thanh toán.", unavailable: "Không tìm thấy đơn hàng này.",
      priceChanged: "Giá nạp điểm đã thay đổi. Vui lòng kiểm tra giá mới trước khi thanh toán.",
    },
    kinds: { grant: "Cộng điểm", reserve: "Tạm giữ", capture: "Trừ điểm chấm bài", release: "Bỏ tạm giữ", welcome: "Điểm tặng khi đăng ký", unlock: "Mở bộ đề", purchase: "Nạp điểm", plan_bonus: "Điểm tặng theo gói", refund: "Trừ điểm do hoàn tiền", restore: "Khôi phục điểm do hủy hoàn tiền" },
  },
};
