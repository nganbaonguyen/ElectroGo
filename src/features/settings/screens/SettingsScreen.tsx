import React, {useEffect, useState} from 'react';
import {ActivityIndicator, Alert, BackHandler, Pressable, ScrollView, StyleSheet, Switch, Text, View} from 'react-native';
import type {ImageSourcePropType} from 'react-native';
import {Ionicons} from '@react-native-vector-icons/ionicons/static';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Avatar from '../../../shared/components/Avatar';
import {authenticate, disableBiometricLock, enableBiometricLock, useBiometrics} from '../../../shared/biometrics';
import MiniAppHeader from '../../../shared/components/MiniAppHeader';
import {colors, radius, shadow, spacing, typography} from '../../../shared/theme';

type Props = {
  user: {employeeId: string; fullName: string; avatar?: ImageSourcePropType; avatarUri?: string};
  onClose: () => void;
  onOpenProfile: () => void;
  /** Dòng phiên bản, ví dụ "Phiên bản 1.0(v7) · LIVE" (host truyền vào). */
  versionText: string;
  /** Kiểm tra bản OTA; trả chuỗi kết quả để hiện cho người dùng. */
  onCheckUpdate: () => Promise<string>;
  /** Đăng xuất (host xử lý). */
  onLogout: () => void;
};

/**
 * Cài đặt, gồm 3 khối: thẻ cá nhân (mở hồ sơ), Thông báo, Cài đặt chung (kiểm tra cập nhật, đăng xuất),
 * và dòng phiên bản ở cuối.
 */
export default function SettingsScreen({user, onClose, onOpenProfile, versionText, onCheckUpdate, onLogout}: Props) {
  const insets = useSafeAreaInsets();
  const [checking, setChecking] = useState(false);
  const [updateNote, setUpdateNote] = useState<string | null>(null);
  const bio = useBiometrics();
  const [bioBusy, setBioBusy] = useState(false);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  const checkUpdate = async () => {
    if (checking) {
      return;
    }
    setChecking(true);
    setUpdateNote(null);
    try {
      setUpdateNote(await onCheckUpdate());
    } finally {
      setChecking(false);
    }
  };

  // Bật: tạo khóa rồi xác thực thử. Tắt: bắt xác thực trước để người khác cầm máy không tắt được.
  const toggleBiometric = async (next: boolean) => {
    if (bioBusy) {
      return;
    }
    setBioBusy(true);
    try {
      if (next) {
        const error = await enableBiometricLock();
        if (error) {
          Alert.alert(bio.label, error);
        }
      } else if (await authenticate()) {
        await disableBiometricLock();
      }
    } finally {
      setBioBusy(false);
    }
  };

  const confirmLogout = () =>
    Alert.alert('Đăng xuất', 'Bạn có chắc muốn đăng xuất khỏi ElectroGo?', [
      {text: 'Hủy', style: 'cancel'},
      {text: 'Đăng xuất', style: 'destructive', onPress: onLogout},
    ]);

  return (
    <View style={[styles.container, {paddingTop: insets.top}]}>
      <MiniAppHeader title="Cài đặt" onBack={onClose} />
      <ScrollView contentContainerStyle={[styles.content, {paddingBottom: insets.bottom + spacing.xl}]}>
        {/* Thẻ cá nhân */}
        <Pressable
          onPress={onOpenProfile}
          accessibilityRole="button"
          accessibilityLabel="Xem thông tin cá nhân"
          style={({pressed}) => [styles.card, styles.profile, pressed && styles.pressed]}>
          <Avatar name={user.fullName} source={user.avatar} uri={user.avatarUri} size={48} />
          <View style={styles.rowText}>
            <Text style={styles.profileName} numberOfLines={1}>
              {user.employeeId} - {user.fullName}
            </Text>
            <Text style={styles.note}>Thông tin cá nhân</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.primaryLight} />
        </Pressable>

        {/* Thông báo */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Thông báo</Text>
          <Row
            icon="notifications-outline"
            label="Cài đặt thông báo"
            onPress={() => Alert.alert('Cài đặt thông báo', 'Tính năng sắp ra mắt')}
          />
        </View>

        {/* Cài đặt chung */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Cài đặt</Text>
          <View style={styles.row}>
            <Ionicons name="finger-print-outline" size={22} color={colors.primaryLight} />
            <View style={styles.rowText}>
              <Text style={styles.label}>Mở khóa bằng {bio.label}</Text>
              <Text style={styles.note}>
                {bio.supported
                  ? 'Yêu cầu xác thực khi mở app'
                  : 'Thiết bị chưa cài sinh trắc học hoặc cần cài bản app mới'}
              </Text>
            </View>
            <Switch
              value={bio.enabled}
              onValueChange={toggleBiometric}
              disabled={!bio.supported || bioBusy}
              trackColor={{true: colors.primaryLight}}
              accessibilityLabel={`Mở khóa bằng ${bio.label}`}
            />
          </View>
          <Row
            divider
            icon="cloud-download-outline"
            label="Kiểm tra cập nhật"
            note={updateNote ?? undefined}
            onPress={checkUpdate}
            right={checking ? <ActivityIndicator color={colors.primary} /> : undefined}
          />
          <Row icon="log-out-outline" label="Đăng xuất" onPress={confirmLogout} divider />
        </View>

        <Text style={styles.version}>{versionText}</Text>
      </ScrollView>
    </View>
  );
}

type RowProps = {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  note?: string;
  onPress: () => void;
  right?: React.ReactNode;
  divider?: boolean; // vạch ngăn với dòng phía trên
};

function Row({icon, label, note, onPress, right, divider}: RowProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({pressed}) => [styles.row, divider && styles.divider, pressed && styles.pressed]}>
      <Ionicons name={icon} size={22} color={colors.primaryLight} />
      <View style={styles.rowText}>
        <Text style={styles.label}>{label}</Text>
        {note ? <Text style={styles.note}>{note}</Text> : null}
      </View>
      {right ?? <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.background},
  content: {padding: spacing.lg, gap: spacing.md},
  card: {backgroundColor: colors.surface, borderRadius: radius.md, overflow: 'hidden', ...shadow},
  profile: {flexDirection: 'row', alignItems: 'center', padding: spacing.lg},
  profileName: {...typography.body, fontWeight: '600', color: colors.textPrimary},
  sectionTitle: {...typography.body, color: colors.textSecondary, paddingHorizontal: spacing.lg, paddingTop: spacing.md},
  row: {flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, paddingHorizontal: spacing.lg},
  divider: {borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(17,24,39,0.12)'},
  pressed: {backgroundColor: colors.background},
  rowText: {flex: 1, marginLeft: spacing.md},
  label: {...typography.body, color: colors.textPrimary},
  note: {...typography.caption, color: colors.textSecondary, marginTop: 2},
  version: {...typography.caption, color: colors.textSecondary, textAlign: 'center', marginTop: spacing.lg},
});
