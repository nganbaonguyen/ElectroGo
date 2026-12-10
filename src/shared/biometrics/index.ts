import {useEffect, useSyncExternalStore} from 'react';

const SERVICE = 'electrogo.biometric-lock';

export type BiometricState = {
  ready: boolean;
  supported: boolean;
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
    return false;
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
