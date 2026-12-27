#!/usr/bin/env bash
# Cài một lần trên máy chủ, bằng root: bash setup-server.sh (đặt cạnh file chieu-nha-deploy). Chạy lại nhiều lần vẫn an toàn.
set -euo pipefail
trap 'echo "DỪNG LẠI ở dòng $LINENO, các bước sau chưa chạy" >&2' ERR

key='command="/usr/local/bin/chieu-nha-deploy",restrict ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAICSwKthF9vb5vhcNLx7XLa3yG/cLS9Z7C35/6ZIDF5TV chieu-nha-ci'
keys=/home/deploy/.ssh/authorized_keys
caddy=daily-report-caddy-1
network=daily-report_default
here=$(cd "$(dirname "$0")" && pwd)

echo "1. Kiểm tra Caddy và mạng Docker"
docker network inspect "$network" --format '{{range .Containers}}{{println .Name}}{{end}}' | grep -x "$caddy"

echo "2. Lấy Caddyfile mới từ repo miso.com.vn"
cd "$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$caddy")"
owner=$(stat -c %U .git)
sudo -u "$owner" git pull --ff-only
grep 'chieu-nha:3300' deploy/Caddyfile

echo "3. Cài script deploy và thêm khoá của CI (giữ nguyên khoá cũ)"
install -o root -g root -m 755 "$here/chieu-nha-deploy" /usr/local/bin/chieu-nha-deploy
if ! grep -qF "$key" "$keys"; then
  cp -p "$keys" "$keys.truoc-chieu-nha"
  printf '\n%s\n' "$key" >> "$keys"
fi

echo "4. Nạp lại Caddy"
docker exec -i "$caddy" caddy reload --config - --adapter caddyfile < deploy/Caddyfile

echo "CÀI XONG"
