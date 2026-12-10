import React, {useEffect} from 'react';
import {AccessibilityInfo, Animated, Easing, StyleSheet} from 'react-native';

type Props = {
  size: number;
  color: string;
  rings?: number;
};

const CYCLE_MS = 2400;
const MAX_SCALE = 1.7;

export default function PulseRings({size, color, rings = 2}: Props) {
  const progress = React.useRef(Array.from({length: rings}, () => new Animated.Value(0))).current;

  useEffect(() => {
    const loops: Animated.CompositeAnimation[] = [];
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(reduce => {
        if (cancelled || reduce) {
          return;
        }
        progress.forEach((value, i) => {
          const loop = Animated.loop(
            Animated.sequence([
              Animated.delay((CYCLE_MS / rings) * i),
              Animated.timing(value, {toValue: 1, duration: CYCLE_MS, easing: Easing.out(Easing.quad), useNativeDriver: true}),
              Animated.timing(value, {toValue: 0, duration: 0, useNativeDriver: true}),
            ]),
          );
          loops.push(loop);
          loop.start();
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      loops.forEach(l => l.stop());
    };
  }, [progress, rings]);

  return (
    <>
      {progress.map((value, i) => (
        <Animated.View
          key={i}
          pointerEvents="none"
          style={[
            styles.ring,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              borderColor: color,
              opacity: value.interpolate({inputRange: [0, 0.15, 1], outputRange: [0, 0.55, 0]}),
              transform: [{scale: value.interpolate({inputRange: [0, 1], outputRange: [1, MAX_SCALE]})}],
            },
          ]}
        />
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  ring: {position: 'absolute', top: 0, alignSelf: 'center', borderWidth: 2},
});
