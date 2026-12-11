import {useEffect, useSyncExternalStore} from 'react';
import {TurboModuleRegistry} from 'react-native';

const SERVICE = 'electrogo.biometric-lock';
const RETRY_DELAYS_MS = [200, 400, 800, 1600, 3000];

export type BiometricState = {
  ready: boolean;
  supported: boolean;
  label: string;
  enabled: boolean;
  failed: boolean;
};

let state: BiometricState = {ready: false, supported: false, label: 'Sinh trắc học', enabled: false, failed: false};
const listeners = new Set<() => void>();
let initPromise: Promise<void> | null = null;
let prompting = 0;

function setState(patch: Partial<BiometricState>) {
  state = {...state, ...patch};
  listeners.forEach(l => l());
}

function lib(): typeof import('react-native-keychain') | null {
  if (TurboModuleRegistry.get('RNKeychainManager') == null) {
    return null;
  }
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

async function readState(): Promise<Partial<BiometricState>> {
  const Keychain = lib();
  if (!Keychain) {
    return {supported: false, enabled: false};
  }
  // `enabled` chỉ dựa vào khóa đã lưu: sinh trắc học đang tạm không dùng được (bị khóa do thử sai...) thì app vẫn phải khóa
  const enabled = await Keychain.hasGenericPassword({service: SERVICE});
  const type = await Keychain.getSupportedBiometryType();
  return {supported: type !== null, label: labelOf(type), enabled};
}

function init(): Promise<void> {
  initPromise ??= (async () => {
    for (let attempt = 0; ; attempt++) {
      try {
        const next = await readState();
        setState({...next, ready: true, failed: false});
        return;
      } catch {
        if (attempt >= RETRY_DELAYS_MS.length) {
          break;
        }
        await new Promise<void>(resolve => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
      }
    }
    initPromise = null;
    setState({ready: true, supported: true, enabled: true, failed: true});
  })();
  return initPromise;
}

export async function reloadBiometrics(): Promise<BiometricState> {
  initPromise = null;
  await init();
  return state;
}

export function isAuthenticating(): boolean {
  return prompting > 0;
}

export async function authenticate(): Promise<boolean> {
  const Keychain = lib();
  if (!Keychain) {
    return false;
  }
  prompting++;
  try {
    const result = await Keychain.getGenericPassword({
      service: SERVICE,
      authenticationPrompt: {title: 'Mở khóa ElectroGo', cancel: 'Hủy'},
    });
    return result !== false;
  } catch {
    return false;
  } finally {
    prompting--;
  }
}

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
