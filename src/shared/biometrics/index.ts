import {useEffect, useSyncExternalStore} from 'react';

/**
 * Khóa app bằng sinh trắc học (Face ID / Touch ID / vân tay).
 * Cách làm: lưu một mục trong Keychain (iOS) / Keystore (Android) được bảo vệ bằng sinh trắc học.
 *   - Có mục này  = đang bật khóa.
 *   - Đọc mục này = hệ điều hành tự hiện hộp xác thực; đọc được nghĩa là xác thực thành công.
 * Không lưu dữ liệu nhạy cảm nào, mục chỉ là "cái khóa" để buộc hệ điều hành hỏi sinh trắc học.
 *
 * Thư viện native (react-native-keychain) nạp lười và bọc try/catch: bản app cũ chưa có phần native,
 * chế độ dev trên máy chưa build lại, hay jest đều chỉ coi như "thiết bị không hỗ trợ" chứ không văng lỗi.
 */

const SERVICE = 'electrogo.biometric-lock';

export type BiometricState = {
  /** Đã đọc xong trạng thái ban đầu */
  ready: boolean;
  /** Thiết bị có và đã cài sinh trắc học, và app có phần native */
  supported: boolean;
  /** Tên hiển thị: "Face ID", "Touch ID", "Vân tay"... */
  label: string;
  enabled: boolean;
};

let state: BiometricState = {ready: false, supported: false, label: 'Sinh trắc học', enabled: false};
const listeners = new Set<() => void>();
let initPromise: Promise<void> | null = null;

function setState(patch: Partial<BiometricState>) {
  state = {...state, ...patch};
  listeners.forEach(l => l());
}

function lib(): typeof import('react-native-keychain') | null {
  try {
    return require('react-native-keychain');
  } catch {
    return null;
  }
}

function labelOf(type: string | null): string {
  switch (type) {
    case 'FaceID':
      return 'Face ID';
    case 'TouchID':
      return 'Touch ID';
    case 'OpticID':
      return 'Optic ID';
    case 'Face':
      return 'Khuôn mặt';
    case 'Fingerprint':
      return 'Vân tay';
    default:
      return 'Sinh trắc học';
  }
}

function init(): Promise<void> {
  initPromise ??= (async () => {
    try {
      const Keychain = lib();
      const type = Keychain ? await Keychain.getSupportedBiometryType() : null;
      if (!Keychain || type === null) {
        setState({ready: true, supported: false, enabled: false});
        return;
      }
      const enabled = await Keychain.hasGenericPassword({service: SERVICE});
      setState({ready: true, supported: true, label: labelOf(type), enabled});
    } catch {
      setState({ready: true, supported: false, enabled: false});
    }
  })();
  return initPromise;
}

/** Hiện hộp xác thực của hệ điều hành. true = xác thực thành công. */
export async function authenticate(): Promise<boolean> {
  const Keychain = lib();
  if (!Keychain) {
    return false;
  }
  try {
    const result = await Keychain.getGenericPassword({
      service: SERVICE,
      authenticationPrompt: {title: 'Mở khóa ElectroGo', cancel: 'Hủy'},
    });
    return result !== false;
  } catch {
    return false; // người dùng hủy hoặc sai nhiều lần
  }
}

/** Bật khóa: tạo mục được bảo vệ rồi xác thực thử một lần để chắc chắn dùng được. Trả null nếu thành công, ngược lại là lý do. */
export async function enableBiometricLock(): Promise<string | null> {
  const Keychain = lib();
  if (!Keychain || !state.supported) {
    return 'Thiết bị chưa cài sinh trắc học hoặc bản app này chưa hỗ trợ';
  }
  try {
    await Keychain.setGenericPassword('lock', '1', {
      service: SERVICE,
      accessControl: Keychain.ACCESS_CONTROL.BIOMETRY_ANY,
      accessible: Keychain.ACCESSIBLE.WHEN_PASSCODE_SET_THIS_DEVICE_ONLY,
    });
    if (!(await authenticate())) {
      await Keychain.resetGenericPassword({service: SERVICE});
      return 'Xác thực không thành công, chưa bật khóa';
    }
    setState({enabled: true});
    return null;
  } catch {
    try {
      await Keychain.resetGenericPassword({service: SERVICE});
    } catch {}
    return 'Không bật được khóa sinh trắc học';
  }
}

/** Tắt khóa. Gọi sau khi đã xác thực (host yêu cầu xác thực trước khi tắt). */
export async function disableBiometricLock(): Promise<void> {
  try {
    await lib()?.resetGenericPassword({service: SERVICE});
  } finally {
    setState({enabled: false});
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useBiometrics(): BiometricState {
  useEffect(() => {
    init();
  }, []);
  return useSyncExternalStore(subscribe, () => state);
}
