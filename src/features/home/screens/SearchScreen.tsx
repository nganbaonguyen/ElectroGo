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
import {colors, GUTTER, radius, spacing, typography} from '../../../shared/theme';
import MenuSection from '../components/MenuSection';
import {HOME_SECTIONS} from '../data/miniApps';
import {HomeItem, HomeSection} from '../types';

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

/**
 * Lọc các nhóm menu theo từ khóa: giữ ô có tên khớp; từ khóa khớp tên nhóm thì giữ cả nhóm.
 * Nhóm không còn ô nào thì bỏ. Từ khóa rỗng trả hết.
 */
export function filterSections(sections: HomeSection[], query: string): HomeSection[] {
  const q = normalizeText(query);
  if (q === '') {
    return sections;
  }
  return sections
    .map(section =>
      normalizeText(section.title).includes(q)
        ? section
        : {...section, items: section.items.filter(item => normalizeText(item.label).includes(q))},
    )
    .filter(section => section.items.length > 0);
}

/** Tìm nhanh các chức năng trên Home. Mở là hiện bàn phím, kết quả lọc ngay khi gõ. */
export default function SearchScreen({onClose, onSelect}: Props) {
  const insets = useSafeAreaInsets();
  const inputRef = useRef<React.ElementRef<typeof TextInput>>(null);
  const [query, setQuery] = useState('');
  const sections = useMemo(() => filterSections(HOME_SECTIONS, query), [query]);
  const total = sections.reduce((n, section) => n + section.items.length, 0);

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
          {query.trim() === '' ? 'Tất cả chức năng' : `${total} kết quả`}
        </Text>

        {sections.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="search-outline" size={40} color={colors.textSecondary} />
            <Text style={styles.emptyTitle}>Không tìm thấy “{query.trim()}”</Text>
            <Text style={styles.emptyHint}>Thử gõ tên khác, ví dụ “lương” hoặc “đơn hàng”.</Text>
          </View>
        ) : (
          sections.map((section, i) => (
            <View key={section.key} style={styles.section}>
              {/* Ô icon hiện lần lượt (nảy lên) từ trên xuống qua các nhóm */}
              <MenuSection
                section={section}
                onPressItem={onSelect}
                popInFrom={sections.slice(0, i).reduce((n, s2) => n + s2.items.length, 0)}
              />
            </View>
          ))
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
  list: {paddingHorizontal: GUTTER, paddingTop: spacing.lg},
  heading: {...typography.caption, color: colors.textSecondary, marginBottom: spacing.sm, marginLeft: spacing.md},
  section: {marginBottom: spacing.lg},
  empty: {alignItems: 'center', paddingTop: spacing.xxl * 2, gap: spacing.sm},
  emptyTitle: {...typography.title, color: colors.textPrimary, textAlign: 'center'},
  emptyHint: {...typography.body, color: colors.textSecondary, textAlign: 'center'},
});
