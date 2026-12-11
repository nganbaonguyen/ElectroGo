import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Animated, AppState, Easing, Image, Pressable, StatusBar, StyleSheet, Text, View} from 'react-native';
import {Ionicons} from '@react-native-vector-icons/ionicons/static';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {LOGO} from '../assets/images';
import {authenticate, reloadBiometrics, useBiometrics} from '../shared/biometrics';
import {colors, radius, spacing, typography} from '../shared/theme';

type Props = {
  hold?: boolean;
};

export default function BiometricLock({hold = false}: Props) {
  const {ready, supported, enabled, label, failed} = useBiometrics();
  const insets = useSafeAreaInsets();
  const [locked, setLocked] = useState(true);
  const busy = useRef(false);
  const wentBackground = useRef(false);
  const lockedRef = useRef(locked);
  lockedRef.current = locked;
  const staleRef = useRef(false);
  staleRef.current = failed || !supported;
  const intro = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (locked && !hold) {
      intro.setValue(0);
      Animated.timing(intro, {toValue: 1, duration: 520, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true}).start();
    }
  }, [locked, hold, intro]);

  const unlock = useCallback(async () => {
    if (busy.current) {
      return;
    }
    busy.current = true;
    try {
      if (staleRef.current) {
        const next = await reloadBiometrics();
        if (next.failed || !next.enabled) {
          return;
        }
      }
      if (await authenticate()) {
        setLocked(false);
      }
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    if (!ready) {
      return;
    }
    if (!enabled) {
      setLocked(false);
    } else if (!hold && lockedRef.current) {
      unlock();
    }
  }, [ready, hold, enabled, unlock]);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const sub = AppState.addEventListener('change', next => {
      if (next === 'background' && !busy.current) {
        wentBackground.current = true;
        setLocked(true);
      } else if (next === 'active' && wentBackground.current) {
        wentBackground.current = false;
        unlock();
      }
    });
    return () => sub.remove();
  }, [enabled, unlock]);

  if (!locked || (ready && !enabled)) {
    return null;
  }

  if (!ready) {
    return <View style={styles.container} />;
  }

  const isFace = /face|khuôn/i.test(label);
  let hint = `Dùng ${label} để tiếp tục`;
  if (failed) {
    hint = 'Không đọc được khóa. Bấm Mở khóa để thử lại, hoặc tắt hẳn app rồi mở lại.';
  } else if (!supported) {
    hint = 'Sinh trắc học đang không dùng được. Khóa rồi mở lại điện thoại bằng mật mã, hoặc kiểm tra vân tay/khuôn mặt trong cài đặt máy.';
  }

  return (
    <View
      accessibilityViewIsModal
      style={[styles.container, {paddingTop: insets.top, paddingBottom: insets.bottom}]}>
      <StatusBar barStyle="light-content" />
      <View style={[styles.glow, styles.glowLarge]} />
      <View style={[styles.glow, styles.glowSmall]} />

      <View style={styles.center}>
        <Animated.View
          style={{
            opacity: intro,
            transform: [{scale: intro.interpolate({inputRange: [0, 1], outputRange: [0.8, 1]})}],
          }}>
          <View style={styles.logoGlow} />
          <Image source={LOGO} style={styles.logo} accessibilityLabel="ElectroGo" />
        </Animated.View>

        <View style={styles.lockRow}>
          <Ionicons name="lock-closed" size={16} color={colors.accent} />
          <Text style={styles.title}>ElectroGo đang khóa</Text>
        </View>
        <Text style={styles.hint}>{hint}</Text>
      </View>

      <Pressable
        onPress={unlock}
        accessibilityRole="button"
        accessibilityLabel={`Mở khóa bằng ${label}`}
        style={({pressed}) => [styles.button, pressed && styles.pressed]}>
        <Ionicons name={isFace ? 'scan-outline' : 'finger-print'} size={24} color={colors.primary} />
        <Text style={styles.buttonText}>Mở khóa bằng {label}</Text>
      </Pressable>
    </View>
  );
}

const LOGO_SIZE = 132;

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    zIndex: 100,
    elevation: 100,
  },
  glow: {position: 'absolute', borderRadius: radius.pill, backgroundColor: colors.primaryLight, opacity: 0.35},
  glowLarge: {width: 320, height: 320, top: -120, right: -100},
  glowSmall: {width: 200, height: 200, bottom: -70, left: -60},
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md},
  logoGlow: {
    position: 'absolute',
    alignSelf: 'center',
    top: -26,
    width: LOGO_SIZE + 52,
    height: LOGO_SIZE + 52,
    borderRadius: (LOGO_SIZE + 52) / 2,
    backgroundColor: colors.primaryLight,
    opacity: 0.45,
  },
  logo: {width: LOGO_SIZE, height: LOGO_SIZE, borderRadius: 32},
  lockRow: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.xl},
  title: {...typography.headline, color: colors.textOnPrimary},
  hint: {...typography.body, color: colors.onPrimaryMuted, textAlign: 'center', paddingHorizontal: spacing.xxl},
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xxl,
    paddingVertical: spacing.md + 2,
    paddingHorizontal: spacing.xxl,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  buttonText: {...typography.body, fontWeight: '700', color: colors.primary},
  pressed: {opacity: 0.8},
});
