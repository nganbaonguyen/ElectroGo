import React, {useEffect} from 'react';
import {AccessibilityInfo, Animated, Easing, StyleSheet, View} from 'react-native';
import {Ionicons} from '@react-native-vector-icons/ionicons/static';

type Props = {
  size?: number;
  color: string;
};

export default function ScanIcon({size = 30, color}: Props) {
  const sweep = React.useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then(reduce => {
        if (cancelled || reduce) {
          return;
        }
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(sweep, {toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true}),
            Animated.timing(sweep, {toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: true}),
          ]),
        );
        loop.start();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [sweep]);

  const travel = size * 0.24;
  const translateY = sweep.interpolate({inputRange: [0, 1], outputRange: [-travel, travel]});

  return (
    <View style={{width: size, height: size}}>
      <Ionicons name="scan-outline" size={size} color={color} />
      <View style={styles.center} pointerEvents="none">
        <Animated.View style={[styles.sweep, {transform: [{translateY}]}]}>
          <View
            style={[
              styles.band,
              {width: size * 0.66, height: size * 0.2, borderRadius: size, backgroundColor: color},
            ]}
          />
          <View
            style={{
              width: size * 0.56,
              height: Math.max(2, size * 0.07),
              borderRadius: size,
              backgroundColor: color,
            }}
          />
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sweep: {alignItems: 'center', justifyContent: 'center'},
  band: {position: 'absolute', opacity: 0.22},
  center: {...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center'},
});
