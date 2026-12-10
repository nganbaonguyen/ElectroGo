import React, {useCallback, useEffect, useRef, useState} from 'react';
import {AppState, Pressable, StatusBar, StyleSheet, Text, View} from 'react-native';
import {Ionicons} from '@react-native-vector-icons/ionicons/static';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {authenticate, useBiometrics} from '../shared/biometrics';
import {colors, radius, spacing, typography} from '../shared/theme';

/** Ra nền quá bấy nhiêu giây rồi quay lại thì khóa lại (đổi app chớp nhoáng không bị hỏi lại). */
const RELOCK_AFTER_MS = 30_000;

/**
 * Màn khóa phủ toàn app khi bật khóa sinh trắc học: hiện lúc mở app và khi quay lại sau khi ra nền lâu.
 * Tự hiện hộp xác thực; hủy thì ở lại màn khóa với nút "Mở khóa" để thử lại.
 */
export default function BiometricLock() {
  const {ready, enabled, label} = useBiometrics();
  const insets = useSafeAreaInsets();
  const [locked, setLocked] = useState(true); // true từ đầu: không lộ nội dung trước khi biết có bật khóa không
  const busy = useRef(false);
  const leftAt = useRef<number | null>(null);

  const unlock = useCallback(async () => {
    if (busy.current) {
      return;
    }
    busy.current = true;
    try {
      if (await authenticate()) {
        setLocked(false);
      }
    } finally {
      busy.current = false;
    }
  }, []);

  // Đã biết trạng thái: không bật khóa thì mở luôn, bật thì hỏi sinh trắc học
  useEffect(() => {
    if (!ready) {
      return;
    }
    if (enabled) {
      unlock();
    } else {
      setLocked(false);
    }
  }, [ready, enabled, unlock]);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const sub = AppState.addEventListener('change', next => {
      if (next === 'background') {
        leftAt.current = Date.now();
      } else if (next === 'active' && leftAt.current !== null) {
        const away = Date.now() - leftAt.current;
        leftAt.current = null;
        if (away > RELOCK_AFTER_MS) {
          setLocked(true);
          unlock();
        }
      }
    });
    return () => sub.remove();
  }, [enabled, unlock]);

  if (!locked) {
    return null;
  }

  return (
    <View style={[styles.container, {paddingTop: insets.top, paddingBottom: insets.bottom}]}>
      <StatusBar barStyle="light-content" />
      <View style={styles.center}>
        <View style={styles.badge}>
          <Ionicons name="lock-closed" size={40} color={colors.textOnPrimary} />
        </View>
        <Text style={styles.title}>ElectroGo đang khóa</Text>
        {ready && enabled && <Text style={styles.hint}>Dùng {label} để tiếp tục</Text>}
      </View>
      {ready && enabled && (
        <Pressable
          onPress={unlock}
          accessibilityRole="button"
          accessibilityLabel={`Mở khóa bằng ${label}`}
          style={({pressed}) => [styles.button, pressed && styles.pressed]}>
          <Ionicons name="finger-print" size={22} color={colors.primary} />
          <Text style={styles.buttonText}>Mở khóa</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    elevation: 100,
  },
  center: {flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md},
  badge: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.onPrimarySoft,
    borderWidth: 1,
    borderColor: colors.onPrimaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {...typography.headline, color: colors.textOnPrimary},
  hint: {...typography.body, color: colors.onPrimaryMuted},
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xxl,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xxl,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  buttonText: {...typography.body, fontWeight: '700', color: colors.primary},
  pressed: {opacity: 0.8},
});
