const mockKeychain = {
  getSupportedBiometryType: jest.fn(),
  hasGenericPassword: jest.fn(),
};
jest.mock('react-native-keychain', () => mockKeychain);

type Biometrics = typeof import('../src/shared/biometrics');

function load(nativeModule: object | null = {}): Biometrics {
  jest.resetModules();
  const {TurboModuleRegistry} = require('react-native');
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(nativeModule as never);
  return require('../src/shared/biometrics');
}

beforeEach(() => {
  jest.useFakeTimers();
  mockKeychain.getSupportedBiometryType.mockReset().mockResolvedValue('Fingerprint');
  mockKeychain.hasGenericPassword.mockReset().mockResolvedValue(true);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const read = async (mod: Biometrics) => {
  const pending = mod.reloadBiometrics();
  await jest.advanceTimersByTimeAsync(10_000);
  return pending;
};

it('lỗi đọc lúc đầu (vừa khởi động lại sau OTA) thì thử lại và vẫn bật khóa', async () => {
  mockKeychain.hasGenericPassword
    .mockRejectedValueOnce(new Error('There are multiple DataStores active'))
    .mockRejectedValueOnce(new Error('There are multiple DataStores active'));
  const state = await read(load());
  expect(state).toMatchObject({ready: true, enabled: true, failed: false});
});

it('đọc lỗi mãi thì khóa lại, không bao giờ tự mở', async () => {
  mockKeychain.hasGenericPassword.mockRejectedValue(new Error('x'));
  const state = await read(load());
  expect(state).toMatchObject({ready: true, enabled: true, failed: true});
});

it('đã bật khóa mà sinh trắc học đang không dùng được thì vẫn khóa', async () => {
  mockKeychain.getSupportedBiometryType.mockResolvedValue(null);
  expect(await read(load())).toMatchObject({supported: false, enabled: true, failed: false});
});

it('chưa bật khóa thì không khóa', async () => {
  mockKeychain.hasGenericPassword.mockResolvedValue(false);
  expect(await read(load())).toMatchObject({enabled: false, failed: false});
});

it('bản app không có phần native thì coi như không hỗ trợ', async () => {
  expect(await read(load(null))).toMatchObject({ready: true, supported: false, enabled: false, failed: false});
});
