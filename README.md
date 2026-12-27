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

Game chạy ở https://game.miso.com.vn bằng Docker, đứng sau Caddy trên máy chủ riêng.

Đẩy code lên `main` → GitHub Actions chạy test, build image, chơi thử trên image đó → gửi image qua SSH → máy chủ chạy thử bản mới, đạt thì mới thay bản cũ → CI chơi thử lại trên địa chỉ thật. Bản mới không chạy được thì máy chủ tự quay về bản trước.

Bước deploy chỉ chạy khi đã khai báo `DEPLOY_HOST`; chưa có thì CI chỉ test.

### Cài máy chủ (một lần)

Máy chủ dùng chung với `miso.com.vn`: Caddy chạy trong Docker, thuộc dự án `daily-report`, và user `deploy` đã có sẵn. Game vào chung mạng `daily-report_default` với Caddy, không mở cổng nào ra ngoài. Mạng khác tên thì sửa ở đầu `deploy/chieu-nha-deploy`.

1. Chép `deploy/chieu-nha-deploy` lên máy, rồi bằng quyền root: `install -o root -g root -m 755 chieu-nha-deploy /usr/local/bin/`
2. Tạo cặp khoá riêng cho CI, **thêm** khoá công khai thành một dòng mới trong `/home/deploy/.ssh/authorized_keys` (giữ nguyên các dòng cũ của dự án khác). Phần đầu dòng khiến khoá này chỉ gọi được script deploy, không mở được shell:

       command="/usr/local/bin/chieu-nha-deploy",restrict ssh-ed25519 AAAA...

3. Thêm khối này vào `deploy/Caddyfile` **trong repo `miso.com.vn`**. Đừng sửa thẳng trên máy chủ: CI của repo đó chạy `git pull --ff-only`, file bị sửa tay sẽ làm nó hỏng.

       game.miso.com.vn {
           encode zstd gzip
           reverse_proxy chieu-nha:3300
       }

4. Sau khi máy chủ đã `git pull`, nạp lại Caddy từ thư mục của repo đó. Đọc qua stdin vì container vẫn giữ file cũ cho tới khi khởi động lại; các trang khác không bị gián đoạn:

       docker exec -i daily-report-caddy-1 caddy reload --config - --adapter caddyfile < deploy/Caddyfile

### Khai báo trên GitHub

Settings → Secrets and variables → Actions:

| Loại | Tên | Giá trị |
|---|---|---|
| Secret | `DEPLOY_SSH_KEY` | khoá riêng `chieu-nha-ci` |
| Variable | `DEPLOY_KNOWN_HOSTS` | kết quả `ssh-keyscan -p <cổng> <máy chủ>`, đã đối chiếu vân tay |
| Variable | `DEPLOY_HOST` | địa chỉ máy chủ |
| Variable | `DEPLOY_PORT` | cổng SSH, bỏ trống nếu là 22 |
| Variable | `DEPLOY_USER` | bỏ trống nếu là `deploy` |

Quay lại bản cũ: `git revert` rồi đẩy lên `main`. Kiểm tra bản đang chạy: `npm run smoke -- https://game.miso.com.vn`

### Giới hạn cần biết

- Chỉ chạy **một** máy chủ. Bàn chơi và sổ nằm trong bộ nhớ, chạy hai bản thì người cùng mã bàn có thể rơi vào hai nơi.
- Mỗi lần deploy hay khởi động lại là mất các bàn đang chơi và sổ của bàn đó. Người chơi được báo trước khi bàn đóng.
