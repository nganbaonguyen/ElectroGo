import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  BackHandler,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {Ionicons} from '@react-native-vector-icons/ionicons/static';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {colors, radius, shadow, spacing, typography} from '../../../shared/theme';
import {SEARCH_ENTRIES, SearchEntry} from '../data/miniApps';
import {HomeItem, isMiniApp} from '../types';

type Props = {
  onClose: () => void;
  /** Chọn một kết quả: host đóng màn tìm kiếm rồi mở mini app (hoặc báo sắp ra mắt). */
  onSelect: (item: HomeItem) => void;
};

/** Bỏ dấu tiếng Việt và viết thường để gõ "cham cong" vẫn ra "Chấm công". */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

/** Lọc các ô theo từ khóa (tên ô hoặc tên nhóm); từ khóa rỗng thì trả hết. */
export function filterEntries(entries: SearchEntry[], query: string): SearchEntry[] {
  const q = normalizeText(query);
  if (q === '') {
    return entries;
  }
  return entries.filter(
    e => normalizeText(e.item.label).includes(q) || normalizeText(e.sectionTitle).includes(q),
  );
}

/** Tìm nhanh các chức năng trên Home. Mở là hiện bàn phím, kết quả lọc ngay khi gõ. */
export default function SearchScreen({onClose, onSelect}: Props) {
  const insets = useSafeAreaInsets();
  const inputRef = useRef<React.ElementRef<typeof TextInput>>(null);
  const [query, setQuery] = useState('');
  const results = useMemo(() => filterEntries(SEARCH_ENTRIES, query), [query]);

  // Nút Back của Android đóng màn tìm kiếm thay vì thoát app
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={[styles.top, {paddingTop: insets.top + spacing.md}]}>
        <View style={styles.inputWrap}>
          <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
          <TextInput
            ref={inputRef}
            value={query}
            onChangeText={setQuery}
            autoFocus
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            placeholder="Tìm chức năng..."
            placeholderTextColor={colors.textSecondary}
            style={styles.input}
          />
          {query !== '' && (
            <Pressable
              onPress={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Xóa từ khóa">
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </Pressable>
          )}
        </View>
        <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel="Đóng tìm kiếm">
          <Text style={styles.cancel}>Hủy</Text>
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={[styles.list, {paddingBottom: insets.bottom + spacing.xl}]}>
        <Text style={styles.heading}>
          {query.trim() === '' ? 'Tất cả chức năng' : `${results.length} kết quả`}
        </Text>

        {results.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="search-outline" size={40} color={colors.textSecondary} />
            <Text style={styles.emptyTitle}>Không tìm thấy “{query.trim()}”</Text>
            <Text style={styles.emptyHint}>Thử gõ tên khác, ví dụ “lương” hoặc “đơn hàng”.</Text>
          </View>
        ) : (
          <View style={styles.card}>
            {results.map(({item, sectionTitle, accent, accentBg}, i) => (
              <Pressable
                key={item.key}
                onPress={() => onSelect(item)}
                accessibilityRole="button"
                accessibilityLabel={`${item.label}, ${sectionTitle}`}
                style={({pressed}) => [styles.row, i > 0 && styles.divider, pressed && styles.pressed]}>
                <View style={[styles.tile, {backgroundColor: accentBg}]}>
                  <Ionicons name={item.icon} size={20} color={accent} />
                </View>
                <View style={styles.rowText}>
                  <Text style={styles.label}>{item.label}</Text>
                  <Text style={styles.section}>{sectionTitle}</Text>
                </View>
                {!isMiniApp(item) && <Text style={styles.soon}>Sắp ra mắt</Text>}
                <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: colors.background},
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    backgroundColor: colors.primary,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  input: {flex: 1, ...typography.body, color: colors.textPrimary, paddingVertical: 0},
  cancel: {...typography.body, color: colors.textOnPrimary, fontWeight: '600'},
  list: {padding: spacing.lg},
  heading: {...typography.caption, color: colors.textSecondary, marginBottom: spacing.sm, marginLeft: spacing.xs},
  card: {backgroundColor: colors.surface, borderRadius: radius.md, overflow: 'hidden', ...shadow},
  row: {flexDirection: 'row', alignItems: 'center', paddingVertical: spacing.md, paddingHorizontal: spacing.lg},
  divider: {borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.background},
  pressed: {backgroundColor: colors.background},
  tile: {width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center'},
  rowText: {flex: 1, marginLeft: spacing.md},
  label: {...typography.body, fontWeight: '600', color: colors.textPrimary},
  section: {...typography.caption, color: colors.textSecondary},
  soon: {...typography.caption, color: colors.textSecondary, marginRight: spacing.sm},
  empty: {alignItems: 'center', paddingTop: spacing.xxl * 2, gap: spacing.sm},
  emptyTitle: {...typography.title, color: colors.textPrimary, textAlign: 'center'},
  emptyHint: {...typography.body, color: colors.textSecondary, textAlign: 'center'},
});
