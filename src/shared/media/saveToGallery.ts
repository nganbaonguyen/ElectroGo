import {PermissionsAndroid, Platform} from 'react-native';

/**
 * Lưu một file ảnh (đường dẫn file://) vào Thư viện ảnh của máy.
 * - iOS: cần NSPhotoLibraryAddUsageDescription trong Info.plist (hệ thống tự hỏi quyền lần đầu).
 * - Android 9 trở xuống: phải xin quyền ghi bộ nhớ; từ Android 10 lưu thẳng, không cần quyền.
 * Trả về true nếu đã lưu, false nếu người dùng từ chối quyền. Lỗi khác được ném ra.
 *
 * Thư viện camera-roll được nạp lúc gọi (không import ở đầu file): bản app cài trước khi có module native này
 * mà nhận JS mới (OTA) chỉ lỗi ở nút tải ảnh, không làm sập cả app lúc khởi động.
 */
export async function saveImageToGallery(fileUri: string): Promise<boolean> {
  if (Platform.OS === 'android' && Number(Platform.Version) < 29) {
    const granted = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
    );
    if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
      return false;
    }
  }
  const {CameraRoll} =
    require('@react-native-camera-roll/camera-roll') as typeof import('@react-native-camera-roll/camera-roll');
  // iOS: không đặt album, vì lưu vào album có tên cần quyền đọc/ghi toàn bộ thư viện; ảnh vào mục Gần đây là đủ và
  // app chỉ xin quyền "thêm ảnh". Android: gom ảnh vào thư mục Pictures/ElectroGo.
  await CameraRoll.saveAsset(fileUri, Platform.OS === 'android' ? {type: 'photo', album: 'ElectroGo'} : {type: 'photo'});
  return true;
}
