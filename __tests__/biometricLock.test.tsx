import React from 'react';
import {AppState, Text} from 'react-native';
import ReactTestRenderer, {act} from 'react-test-renderer';
import BiometricLock from '../src/app/BiometricLock';
import {authenticate, useBiometrics} from '../src/shared/biometrics';

jest.mock('../src/shared/biometrics', () => ({useBiometrics: jest.fn(), authenticate: jest.fn()}));
jest.mock('react-native-safe-area-context', () => ({useSafeAreaInsets: () => ({top: 0, bottom: 0, left: 0, right: 0})}));

const mockState = (ready: boolean, enabled: boolean) =>
  (useBiometrics as jest.Mock).mockReturnValue({ready, enabled, supported: true, label: 'Face ID'});
const mockAuth = authenticate as jest.Mock;

const covered = (r: ReactTestRenderer.ReactTestRenderer) => r.toJSON() !== null;
const hasLockText = (r: ReactTestRenderer.ReactTestRenderer) =>
  r.root.findAllByType(Text).some(t => t.props.children === 'ElectroGo đang khóa');

let emit: (state: string) => void;
let now = 0;

beforeEach(() => {
  mockAuth.mockReset().mockReturnValue(new Promise(() => {}));
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener: any) => {
    emit = listener;
    return {remove: jest.fn()} as any;
  });
  jest.spyOn(Date, 'now').mockImplementation(() => now);
});
afterEach(() => jest.restoreAllMocks());

const render = (hold: boolean) => {
  let r!: ReactTestRenderer.ReactTestRenderer;
  act(() => {
    r = ReactTestRenderer.create(<BiometricLock hold={hold} />);
  });
  return r;
};

it('đã che ngay từ khung đầu, kể cả khi chưa đọc xong Keychain', () => {
  mockState(false, false);
  expect(covered(render(true))).toBe(true);
});

it('có bật khóa: màn khóa nằm sẵn dưới splash, splash xong vẫn che và mới hỏi sinh trắc học', () => {
  mockState(true, true);
  const r = render(true);
  expect(hasLockText(r)).toBe(true);
  expect(mockAuth).not.toHaveBeenCalled();

  act(() => r.update(<BiometricLock hold={false} />));
  expect(hasLockText(r)).toBe(true);
  expect(mockAuth).toHaveBeenCalledTimes(1);
});

it('không bật khóa: không che gì', () => {
  mockState(true, false);
  expect(covered(render(true))).toBe(false);
});

it('xác thực thành công thì mở; ra nền là che ngay, quay lại nhanh thì mở, lâu thì hỏi lại', async () => {
  mockState(true, true);
  mockAuth.mockResolvedValueOnce(true);
  const r = render(false);
  await act(async () => {});
  expect(covered(r)).toBe(false);

  now = 0;
  act(() => emit('background'));
  expect(covered(r)).toBe(true);
  now = 5_000;
  act(() => emit('active'));
  expect(covered(r)).toBe(false);

  act(() => emit('background'));
  now = 60_000;
  act(() => emit('active'));
  expect(covered(r)).toBe(true);
  expect(mockAuth).toHaveBeenCalledTimes(2);
});

it('đang khóa mà ra nền rồi quay lại nhanh thì vẫn khóa (không lách được)', () => {
  mockState(true, true);
  const r = render(false);
  now = 0;
  act(() => emit('background'));
  now = 2_000;
  act(() => emit('active'));
  expect(covered(r)).toBe(true);
});
