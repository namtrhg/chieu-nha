// Nạp game. Máy không dựng được hình 3D hoặc rớt mạng giữa chừng thì nói rõ, đừng để sảnh đứng im.
const $ = (id) => document.getElementById(id);
function fail(text) {
  $('lobbyError').textContent = text;
  $('roomsNote').textContent = '';
  for (const e of $('joinForm').querySelectorAll('input, button, fieldset')) e.disabled = true;
  const again = document.createElement('button');
  again.type = 'button';
  again.textContent = 'Tải lại trang';
  again.onclick = () => location.reload();
  $('lobbyError').after(again);
  again.scrollIntoView({ block: 'end' }); // màn thấp: đừng để câu báo nằm dưới mép
}
if (!document.createElement('canvas').getContext('webgl2')) {
  $('joinForm').addEventListener('submit', (e) => e.preventDefault());
  fail('Trình duyệt này không vẽ được hình 3D nên chưa chơi được. Cập nhật trình duyệt, bật “tăng tốc phần cứng” trong cài đặt của nó, hoặc mở bằng Chrome hay Safari bản mới.');
} else {
  try { await import('/main.js'); } catch (e) {
    console.error(e);
    fail('Chưa tải được game. Kiểm tra mạng rồi tải lại trang.');
  }
}
