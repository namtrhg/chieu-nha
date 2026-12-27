# Chiếu Nhà

Game bài 3D nhiều người chơi trên trình duyệt, ưu tiên điện thoại: 3 cây và xì dách. Không cần đăng nhập. Tiền trong game chỉ là con số ghi vào sổ, không có giao dịch thật. Cần Node.js 18 trở lên.

    npm install
    npm start        # http://localhost:3300, đổi cổng: PORT=8080 npm start
    npm test

Chơi cùng Wi-Fi: bấm nút "Mời" trong bàn để chép link có địa chỉ mạng nội bộ rồi gửi cho bạn bè.

- `shared/rules.js`: luật hai trò, mệnh giá tiền, mức cược tối đa
- `room.js`: một bàn chơi (vòng chơi, sổ lời lỗ, máy, giữ chỗ khi mất mạng); thời gian mỗi lượt nằm ở đầu file
- `server.js`: HTTP và WebSocket
- `public/`: giao diện và cảnh 3D (Three.js)

## Đưa lên Internet

Đường đi: đẩy code lên `main` → GitHub Actions chạy test, build image, chơi thử trên image đó → đạt thì Render tự triển khai bản mới. Không cần khai báo secret nào.

Cài một lần:

1. Đẩy thư mục này lên một repo GitHub, nhánh `main`.
2. Trên [Render](https://dashboard.render.com/blueprints): New Blueprint, chọn repo đó. Render đọc `render.yaml` và tạo sẵn dịch vụ.
3. Xong thì kiểm tra bản đang chạy: `npm run smoke -- https://ten-dich-vu.onrender.com`

Từ đó mỗi lần đẩy lên `main` là tự triển khai khi CI đạt. Cần quay lại bản cũ thì bấm Rollback trong trang dịch vụ trên Render.

Host khác (VPS, Fly.io, Railway...) dùng thẳng `Dockerfile`:

    docker build -t chieu-nha .
    docker run -d --restart unless-stopped -p 80:3300 chieu-nha

Server đọc biến `PORT` và trả lời kiểm tra sức khoẻ ở `/healthz`. Nếu đặt sau proxy thì proxy phải cho WebSocket đi qua.

### Giới hạn cần biết

- Chỉ chạy **một** máy chủ. Bàn chơi và sổ nằm trong bộ nhớ, chạy hai bản thì người cùng mã bàn có thể rơi vào hai nơi.
- Triển khai bản mới hay khởi động lại là mất các bàn đang chơi và sổ của bàn đó. Người chơi được báo trước khi bàn đóng.
- Gói miễn phí của Render ngủ sau 15 phút không có ai dùng; người vào đầu tiên chờ khoảng một phút. Render cũng có thể khởi động lại gói này bất cứ lúc nào.
