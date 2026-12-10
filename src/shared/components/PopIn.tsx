import React, {useEffect} from 'react';
import {Animated, Easing, StyleProp, ViewStyle} from 'react-native';

type Props = {
  index?: number;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
};

const STEP_MS = 32;
const MAX_DELAY_MS = 420;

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
