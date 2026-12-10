import React, {useEffect} from 'react';
import {Animated, Easing, StyleProp, ViewStyle} from 'react-native';

type Props = {
  /** Thứ tự phần tử, phần tử sau hiện trễ hơn một nhịp (hiệu ứng lần lượt). */
  index?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
};

const STEP_MS = 32;
const MAX_DELAY_MS = 420; // danh sách dài cũng không bắt người dùng chờ lâu

/**
 * Hiện dần và nảy nhẹ từ nhỏ lên đúng cỡ. Dùng cho từng ô icon, không đặt lên thẻ có đổ bóng
 * (Android vẽ sai viền khi lớp cha có elevation đổi opacity, xem FadeInView).
 */
export default function PopIn({index = 0, style, children}: Props) {
  const progress = React.useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration: 380,
      delay: Math.min(index * STEP_MS, MAX_DELAY_MS),
      easing: Easing.out(Easing.back(1.6)),
      useNativeDriver: true,
    }).start();
  }, [index, progress]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress.interpolate({inputRange: [0, 0.6], outputRange: [0, 1], extrapolate: 'clamp'}),
          transform: [{scale: progress.interpolate({inputRange: [0, 1], outputRange: [0.6, 1]})}],
        },
      ]}>
      {children}
    </Animated.View>
  );
}
