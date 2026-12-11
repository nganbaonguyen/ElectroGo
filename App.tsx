/**
 * ElectroGo super app (host).
 * File này chỉ gắn các provider; giao diện nằm trong src/ (xem src/app và src/features).
 *
 * @format
 */

import React, {useCallback, useState} from 'react';
import {StyleSheet, View} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import BiometricLock from './src/app/BiometricLock';
import OtaUpdateBanner from './src/app/OtaUpdateBanner';
import RootNavigator from './src/app/RootNavigator';
import {withOta} from './src/app/ota';
import {SplashScreen} from './src/features/splash';
import {initMonitoring} from './src/shared/monitoring/crashlytics';

initMonitoring();

function App() {
  const [showSplash, setShowSplash] = useState(true);
  const hideSplash = useCallback(() => setShowSplash(false), []);

  return (
    <SafeAreaProvider>
      <RootNavigator />
      <BiometricLock hold={showSplash} />
      {showSplash && (
        <View style={styles.splash} collapsable={false}>
          <SplashScreen onFinish={hideSplash} />
        </View>
      )}
      <OtaUpdateBanner />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {...StyleSheet.absoluteFill, zIndex: 200, elevation: 200},
});

// Bản Release tự nhận cập nhật OTA (src/app/ota.tsx)
export default withOta(App);
