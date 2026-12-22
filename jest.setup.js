// Các thư viện dưới đây cần module native, không có trong môi trường jest nên thay bằng bản giả.
jest.mock('@react-native-camera-roll/camera-roll', () => ({
  CameraRoll: {saveAsset: jest.fn(() => Promise.resolve({node: {}}))},
}));
jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(() => Promise.resolve('/tmp/avatar.jpg')),
}));
