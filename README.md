# Xóm Quậy

Sân chơi 3D nhiều người trên trình duyệt, ưu tiên điện thoại, trộn nhiều trò chứ không chỉ chơi bài: Đua Kart (5 đường, drift, nhặt xu, nhảy bục, ném dép, 3 vòng), Chaos Race (đua vượt chướng ngại 2 đến 12 người), ném đồ và đi dạo quanh sân, bầu cua, cờ tỉ phú (tối đa 6 người), 3 cây, xì dách (đặt 1 đến 3 cửa), tiến lên miền Nam (tối đa 6 người một ván). Không cần đăng nhập. Tiền trong game chỉ là con số ghi vào sổ, không có giao dịch thật. Cần Node.js 18 trở lên.

    npm install
    npm start        # http://localhost:3300, đổi cổng: PORT=8080 npm start
    npm test

Chơi cùng Wi-Fi: bấm nút "Mời" trong bàn để chép link có địa chỉ mạng nội bộ rồi gửi cho bạn bè.

- `shared/rules.js`: luật 3 cây và xì dách, mệnh giá tiền, mức cược tối đa, số cửa tối đa
- `shared/baucua.js`: luật bầu cua, đặt cửa, tính tiền, máy đặt
- `shared/typhu.js`: luật cờ tỉ phú, 28 ô, lá bài, và cách máy đi (dùng trong test); `public/typhu.js` dựng bàn cờ 3D, `public/town.js` dựng quán xá quanh bàn
- `shared/race/`: Chaos Race. `track.js` là phần chung của sân và chướng ngại (hàm thuần theo số tick), `maps.js` là 4 đường đua, `physics.js` là chạy, nhảy, rơi, va chạm, `race.js` là một ván do máy chủ giữ (đồ đạc, bẫy, cổng, thứ hạng, điểm), `bot.js` là máy chạy đua. Máy khách ở `public/race/` chỉ gửi phím đang giữ, đoán trước đường của mình và nội suy người khác (`draw.js` vẽ sân, `themes.js` là màu và cảnh riêng của từng đường); 20 tick và khoảng 13 ảnh chụp mỗi giây
- `shared/gp/`: Đua Kart. `track.js` là 5 đường đua (Vịnh, Đồi, Chợ Đêm, Đỉnh Tuyết, Núi Lửa) cùng hộp quà, xu, bục nhảy, vạch tăng tốc và phép tính vị trí trên đường; `car.js` là vật lý kart, người chơi tự cầm lái (drift tích ba cấp bứt tốc, giữ đủ xu thì nhanh hơn, làm trò trên không, ga đúng nhịp đèn để xuất phát tên lửa, gió hút); `items.js` là đồ trong hộp quà (xe càng ở sau càng dễ được món mạnh); `race.js` là một chặng do máy chủ giữ (xuất phát, đếm vòng, hộp quà, xu và đồ chọc nhau, thứ hạng, điểm); `bot.js` là máy đua (dẫn xa người thì chùng lại, tụt xa thì rướn lên). Máy khách ở `public/gp/` gửi phím và góc lái, đoán trước xe mình và ngoại suy xe khác (`world.js` dựng 3D và góc máy, `car3d.js` dựng kart và người lái, `scenery.js` và `themes.js` dựng cảnh từng đường, `props.js` dựng hộp quà, xu, bục nhảy và đồ trên đường, `audio.js` tổng hợp tiếng máy, `highlights.js` ghi lại vị trí xe quanh khoảnh khắc hay rồi dựng lại thành video ngắn ở bảng kết quả, chỉ giữ trong bộ nhớ trình duyệt). Mọi hình và tiếng máy tạo bằng mã; nhân vật, đồ và đường đua đều là của riêng game
- `shared/tienlen.js`: luật tiến lên, tính tiền chặt heo, thối heo, cóng, tới trắng, và cách máy chọn bài
- `shared/fun.js`: tình huống nào kêu tiếng gì, câu chọc nhau, câu máy nói, câu MC, danh hiệu, các món ném được, hình phạt người thua, động tác nhân vật; bản thân các tiếng nằm ở `public/sound.js`, file thu thật và nguồn ở `public/sfx/`
- `public/props.js`: hình 3D của đồ ném, mảnh vụn và pháo giấy; `public/music.js`: nhạc nền tự soạn (đàn tranh, sáo). Bảng Cài đặt chỉnh nhạc, tiếng động, MC, rung, lưu trong máy người chơi. MC đọc bằng giọng tiếng Việt cài sẵn trong máy, máy không có thì nút tự ẩn
- `room.js`: một bàn chơi (vòng chơi, sổ lời lỗ, máy, giữ chỗ khi mất mạng); thời gian mỗi lượt nằm ở đầu file
- `server.js`: HTTP và WebSocket; `/rooms` là danh sách bàn hiện ở sảnh (chỉ bàn công khai, bàn riêng không lộ mã)
- Mặt gấu trúc tự bật: ăn, thua, cháy túi, bị ném, bị đá, bị chích điện, chặt heo, còn 1 lá, lâu không đánh, rớt mạng. Ảnh nằm ở `public/panda/`; máy chủ chọn ảnh và câu rồi gửi đi, nên cả bàn cùng thấy một mặt
- Mặt emoji: lúc đi dạo có thanh chọn mặt phía trên hàng đồ ném, bấm là thay mặt nhân vật, bấm lại thì về mặt thật, cả bàn đều thấy. Ô “Đội nón” kế bên để đội hoặc cởi nón, mặc định là đầu trần. Ảnh nằm ở `public/masks/`, tên nút ở `MASKS` trong `shared/fun.js`
- Rớt mạng: giữ ghế 30 giây (đóng hẳn tab thì 5 giây) rồi gỡ khỏi bàn; cùng tab đó quay lại vẫn nhận lại tên và sổ khi bàn còn. Cả bàn cùng rớt thì bàn được giữ 5 phút
- Đi dạo: ai không ở trong ván thì bấm nút Đi dạo để đứng dậy, đi quanh phòng (W A S D, Space để nhảy; điện thoại có cần gạt), vừa đi vừa ném đồ (E hoặc chạm vào người đó; món đang chọn hiện trên tay nhân vật), lại gần thì đá văng (F), chích điện (R), soi gần (Q), nhảy lên bàn đi vòng vòng (T; người đang trong ván chỉ thấy bóng mờ, chạm xuyên qua được), leo lên ô tô đồ chơi chạy quanh phòng (X hoặc nút Lên xe; chạy nhanh gần gấp đôi, có trớn), cả bàn đều thấy. Ván mới bắt đầu vẫn đi tiếp, không bị kéo về; bấm Về ghế thì được chia bài từ ván sau. Chỉ là nhìn từ chỗ khác: máy chủ vẫn không gửi bài úp của ai cho người đi dạo
- Du côn và chuồng: ném hay chích điện trúng người dồn dập thì bị nhắc, quá tay thì du côn chích điện rồi dẫn về chuồng (chích hụt không tính). Đang có tiền trong ván thì chơi nốt, hết ván mới bị bắt. Ngồi chuồng thì nghỉ một ván; bàn không đủ người thì hết giờ được thả. Trong chuồng vẫn đi lại và nhảy được, cả bàn đều thấy. Luật nằm ở máy chủ
- Chuộc thân: đang bị bắt mà trong sổ đang lời từ 500k thì bấm nút (hai lần) để được thả ngay. Tiền chuyển sang dòng “Du côn” trong sổ nên sổ vẫn cân
- Sổ đen dựng cạnh chuồng: mặt gấu trúc người bị bắt gần nhất, số lần ném và chích, số lần tái phạm, con dấu “Đã chuộc”, tên hai người trước đó
- Góc hút thuốc: đang đi dạo mà đứng vào góc đó thì tự châm một điếu, cả bàn thấy khói; về ghế hoặc bước ra là dập
- `public/`: giao diện và cảnh 3D (Three.js)

## Đưa lên Internet

Game chạy ở https://game.miso.com.vn bằng Docker, đứng sau Caddy trên máy chủ riêng.

Đẩy code lên `main` → GitHub Actions chạy test, build image, chơi thử trên image đó → gửi image qua SSH → máy chủ chạy thử bản mới, đạt thì mới thay bản cũ → CI chơi thử lại trên địa chỉ thật. Bản mới không chạy được thì máy chủ tự quay về bản trước.

Bước deploy chỉ chạy khi đã khai báo `DEPLOY_HOST`; chưa có thì CI chỉ test.

### Cài máy chủ (một lần)

Máy chủ dùng chung với `miso.com.vn`: Caddy chạy trong Docker, thuộc dự án `daily-report`, và user `deploy` đã có sẵn. Game vào chung mạng `daily-report_default` với Caddy, không mở cổng nào ra ngoài. Mạng khác tên thì sửa ở đầu `deploy/chieu-nha-deploy`.

    scp deploy/chieu-nha-deploy deploy/setup-server.sh root@222.255.215.245:/root/
    ssh root@222.255.215.245 bash /root/setup-server.sh

Script cài lệnh deploy, thêm khoá của CI vào user `deploy` (khoá này chỉ gọi được lệnh deploy, không mở được shell) và nạp lại Caddy mà không làm gián đoạn các trang khác. Đổi khoá CI thì sửa dòng `key=` trong script.

Khối `game.miso.com.vn` nằm ở `deploy/Caddyfile` **trong repo `miso.com.vn`**. Đừng sửa thẳng trên máy chủ: CI của repo đó chạy `git pull --ff-only`, file bị sửa tay có thể làm nó hỏng.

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
