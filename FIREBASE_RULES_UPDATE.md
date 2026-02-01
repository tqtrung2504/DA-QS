# Hướng dẫn cập nhật Firebase Realtime Database Rules

## Vấn đề
Nếu bạn gặp lỗi `PERMISSION_DENIED` khi gửi tin nhắn, có thể do Firebase Realtime Database Rules chưa được cập nhật đúng.

## Cách cập nhật Rules

### Bước 1: Mở Firebase Console
1. Truy cập [Firebase Console](https://console.firebase.google.com/)
2. Chọn project của bạn (project-quiz-1c195)
3. Vào **Realtime Database** (hoặc **Build** > **Realtime Database**)

### Bước 2: Cập nhật Rules
1. Click vào tab **Rules**
2. Copy toàn bộ nội dung từ file `firebase_realtime_rules.json` trong project
3. Paste vào editor trong Firebase Console
4. Click **Publish** để lưu rules

### Bước 3: Kiểm tra Rules cho Messages
Đảm bảo rules cho messages có dạng:
```json
"messages": {
  "$conversationId": {
    ".read": "auth != null",
    ".write": "auth != null",
    "$messageId": {
      ".read": "auth != null",
      ".write": "auth != null && newData.child('senderId').val() == auth.uid"
    }
  }
}
```

### Bước 4: Test lại
Sau khi publish rules, thử gửi tin nhắn lại. Nếu vẫn gặp lỗi:
1. Kiểm tra xem user đã đăng nhập chưa (auth != null)
2. Kiểm tra console để xem có lỗi gì khác không
3. Đảm bảo `senderId` trong message data khớp với `auth.uid`

## Lưu ý
- Rules sẽ có hiệu lực ngay sau khi publish
- Nếu rules quá chặt, có thể tạm thời dùng rules đơn giản hơn để test:
  ```json
  "messages": {
    "$conversationId": {
      ".read": "auth != null",
      ".write": "auth != null"
    }
  }
  ```
