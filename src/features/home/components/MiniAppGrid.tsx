import React from 'react';
import {StyleSheet, View} from 'react-native';
import PopIn from '../../../shared/components/PopIn';
import {spacing} from '../../../shared/theme';
import {HomeItem} from '../types';
import MiniAppTile from './MiniAppTile';

const COLUMNS = 4;

type Props = {
  items: HomeItem[];
  onPressItem: (item: HomeItem) => void;
  accent?: string;
  accentBg?: string;
  /** Có giá trị thì từng ô hiện lần lượt (nảy lên); số này là thứ tự ô đầu tiên của lưới trong cả trang. */
  popInFrom?: number;
};

/** Lưới 4 cột. Ô trống được chèn thêm để hàng cuối không bị kéo giãn. */
export default function MiniAppGrid({items, onPressItem, accent, accentBg, popInFrom}: Props) {
  const padding = (COLUMNS - (items.length % COLUMNS)) % COLUMNS;

  return (
    <View style={styles.grid}>
      {items.map((item, i) => {
        const tile = <MiniAppTile item={item} onPress={onPressItem} accent={accent} accentBg={accentBg} />;
        return (
          <View key={item.key} style={styles.cell}>
            {popInFrom === undefined ? tile : <PopIn index={popInFrom + i} style={styles.pop}>{tile}</PopIn>}
          </View>
        );
      })}
      {Array.from({length: padding}).map((_, i) => (
        <View key={`pad-${i}`} style={styles.cell} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -spacing.xs},
  pop: {flex: 1},
  cell: {width: '25%', paddingHorizontal: spacing.xs, paddingVertical: spacing.sm, flexDirection: 'row'},
});
