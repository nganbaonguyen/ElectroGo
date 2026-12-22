import React, {useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Image,
  ImageSourcePropType,
  Modal,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {Ionicons} from '@react-native-vector-icons/ionicons/static';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {saveImageToGallery} from '../../../shared/media/saveToGallery';
import {colors, radius, spacing} from '../../../shared/theme';

type Props = {
  visible: boolean;
  source: ImageSourcePropType;
  onClose: () => void;
};

type Toast = {text: string; kind: 'loading' | 'success' | 'error'} | null;

const TOP_BAR = 52; // chiều cao thanh trên cùng (nút đóng, nút ba chấm), chưa tính tai thỏ
const TOAST_MS = 2500;
const FALLBACK_RATIO = 3 / 4; // ảnh dọc, dùng khi chưa biết kích thước thật

/**
 * Xem ảnh đại diện toàn màn hình. Nút "⋯" góc phải mở menu, chọn "Lưu ảnh" để lưu vào Thư viện ảnh.
 * Ảnh đóng sẵn trong app (require) không có đường dẫn file, nên chụp chính khung ảnh đang hiển thị ra file tạm
 * (đúng kích thước gốc của ảnh) rồi lưu: chạy giống nhau ở Debug/Release và iOS/Android.
 */
export default function AvatarViewer({visible, source, onClose}: Props) {
  const insets = useSafeAreaInsets();
  const {width: winW, height: winH} = useWindowDimensions();
  const imageRef = useRef<React.ComponentRef<typeof View>>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<Toast>(null);

  // Kích thước gốc của ảnh: để khung ảnh đúng tỉ lệ và lưu ra đúng độ nét gốc.
  const natural = Image.resolveAssetSource(source);
  const ratio = natural?.width && natural?.height ? natural.width / natural.height : FALLBACK_RATIO;
  const areaH = winH - insets.top - TOP_BAR - insets.bottom - spacing.xl;
  const boxW = Math.min(winW, areaH * ratio);
  const boxH = boxW / ratio;

  useEffect(
    () => () => {
      if (toastTimer.current) {
        clearTimeout(toastTimer.current);
      }
    },
    [],
  );

  const showToast = (next: Toast, autoHide = true) => {
    if (toastTimer.current) {
      clearTimeout(toastTimer.current);
    }
    setToast(next);
    if (next && autoHide) {
      toastTimer.current = setTimeout(() => setToast(null), TOAST_MS);
    }
  };

  const close = () => {
    setMenuOpen(false);
    setToast(null);
    onClose();
  };

  const save = async () => {
    setMenuOpen(false);
    if (saving || !imageRef.current) {
      return;
    }
    setSaving(true);
    showToast({text: 'Đang lưu ảnh...', kind: 'loading'}, false);
    try {
      // Nạp lúc bấm (không import đầu file) để thiếu module native không làm sập màn hình.
      const {captureRef} = require('react-native-view-shot') as typeof import('react-native-view-shot');
      const file = await captureRef(imageRef, {
        format: 'jpg',
        quality: 1,
        result: 'tmpfile',
        width: natural?.width,
        height: natural?.height,
      });
      const saved = await saveImageToGallery(file.startsWith('file://') ? file : `file://${file}`);
      showToast(
        saved
          ? {text: 'Đã lưu ảnh vào Thư viện ảnh', kind: 'success'}
          : {text: 'Chưa cấp quyền lưu ảnh. Hãy bật quyền trong Cài đặt máy.', kind: 'error'},
      );
    } catch (e) {
      const code = (e as {code?: string; message?: string})?.code ?? '';
      const message = (e as {message?: string})?.message ?? '';
      console.warn('[AvatarViewer] Lưu ảnh lỗi:', code, message);
      let text = 'Không lưu được ảnh. Vui lòng thử lại.';
      if (/could not be found|RNViewShot|RNCCameraRoll/i.test(message)) {
        text = 'Bản ứng dụng này chưa hỗ trợ lưu ảnh. Hãy cập nhật lên bản mới nhất.';
      } else if (/AUTH_DENIED|AUTH_RESTRICTED/i.test(code)) {
        text = 'Chưa cấp quyền lưu ảnh. Hãy bật quyền Ảnh trong Cài đặt máy.';
      }
      showToast({text: __DEV__ && (code || message) ? `${text} (${code || message})` : text, kind: 'error'});
    } finally {
      setSaving(false);
    }
  };

  const topInset = insets.top;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={close}>
      <StatusBar barStyle="light-content" />
      <View style={styles.backdrop}>
        {/* Ảnh nằm giữa vùng còn lại dưới thanh trên cùng. */}
        <View style={[styles.stage, {paddingTop: topInset + TOP_BAR, paddingBottom: insets.bottom}]}>
          <View
            ref={imageRef}
            collapsable={false}
            style={{width: boxW, height: boxH}}
            pointerEvents="none">
            <Image source={source} style={styles.image} resizeMode="cover" />
          </View>
        </View>

        {/* Thanh trên cùng: đóng bên trái, ba chấm bên phải. */}
        <View style={[styles.topBar, {paddingTop: topInset}]}>
          <Pressable
            onPress={close}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Đóng"
            style={({pressed}) => [styles.roundButton, pressed && styles.pressed]}>
            <Ionicons name="close" size={22} color={colors.textOnPrimary} />
          </Pressable>
          <Pressable
            onPress={() => setMenuOpen(open => !open)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Tùy chọn ảnh"
            accessibilityState={{expanded: menuOpen}}
            style={({pressed}) => [styles.roundButton, pressed && styles.pressed]}>
            <Ionicons name="ellipsis-horizontal" size={22} color={colors.textOnPrimary} />
          </Pressable>
        </View>

        {menuOpen ? (
          <>
            {/* Chạm ra ngoài để đóng menu. */}
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setMenuOpen(false)}
              accessibilityLabel="Đóng menu"
            />
            <View style={[styles.menu, {top: topInset + TOP_BAR - spacing.xs}]}>
              <Pressable
                onPress={save}
                accessibilityRole="menuitem"
                accessibilityLabel="Lưu ảnh"
                style={({pressed}) => [styles.menuItem, pressed && styles.menuItemPressed]}>
                <Ionicons name="download-outline" size={20} color={colors.textPrimary} />
                <Text style={styles.menuText}>Lưu ảnh</Text>
              </Pressable>
            </View>
          </>
        ) : null}

        {toast ? (
          <View
            pointerEvents="none"
            style={[styles.toastWrap, {bottom: insets.bottom + spacing.xl}]}>
            <View style={styles.toast}>
              {toast.kind === 'loading' ? (
                <ActivityIndicator size="small" color={colors.textOnPrimary} />
              ) : (
                <Ionicons
                  name={toast.kind === 'success' ? 'checkmark-circle' : 'alert-circle'}
                  size={20}
                  color={toast.kind === 'success' ? '#6EE7A8' : '#FFB4B4'}
                />
              )}
              <Text style={styles.toastText}>{toast.text}</Text>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {flex: 1, backgroundColor: '#000'},
  stage: {flex: 1, alignItems: 'center', justifyContent: 'center'},
  image: {width: '100%', height: '100%'},
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  roundButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {opacity: 0.6},
  menu: {
    position: 'absolute',
    right: spacing.lg,
    minWidth: 180,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.35,
        shadowRadius: 16,
        shadowOffset: {width: 0, height: 8},
      },
      android: {elevation: 12},
    }),
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
  },
  menuItemPressed: {backgroundColor: colors.background},
  menuText: {fontSize: 15, fontWeight: '600', color: colors.textPrimary},
  toastWrap: {position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: spacing.lg},
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(40,40,44,0.96)',
  },
  toastText: {color: colors.textOnPrimary, fontSize: 14, flexShrink: 1},
});
