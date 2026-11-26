import { useRef, useState, useMemo, useCallback } from "react";
import {
  Animated,
  PanResponder,
  Easing,
  NativeScrollEvent,
  NativeSyntheticEvent,
} from "react-native";

export const PULL_CONFIG = {
  THRESHOLD: 45,
  HOLD: 45,
  MAX_PULL: 100,
  RESISTANCE: 0.65,
  START_DY: 3,
};

export function usePullToRefresh(onRefresh: () => Promise<any> | void) {
  const { THRESHOLD, HOLD, MAX_PULL, RESISTANCE, START_DY } = PULL_CONFIG;

  const pullY = useRef(new Animated.Value(0)).current;
  const scrollOffset = useRef(0);
  const refreshingRef = useRef(false);

  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const [active, setActive] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [armed, setArmed] = useState(false);

  const animateTo = useCallback(
    (to: number, callback?: () => void) => {
      Animated.timing(pullY, {
        toValue: to,
        duration: 250,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) callback?.();
      });
    },
    [pullY],
  );

  const reset = useCallback(() => {
    animateTo(0, () => {
      setActive(false);
      setArmed(false);
    });
  }, [animateTo]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onStartShouldSetPanResponderCapture: () => false,

        // ITO ANG PINAKAMAHALAGA: Capture agad pag pababa ang galaw
        onMoveShouldSetPanResponderCapture: (_, gesture) => {
          if (refreshingRef.current) return false;

          // Only activate when FlatList is at the top
          if (scrollOffset.current > 2) return false;

          // Must be a downward gesture
          if (gesture.dy < START_DY) return false;

          // Ignore horizontal gestures
          if (Math.abs(gesture.dy) < Math.abs(gesture.dx) * 1.3) {
            return false;
          }

          return true;
        },

        // HUWAG HAYAANG AGAWIN NG FLATLIST ANG DALIRI
        onPanResponderTerminationRequest: () => false,

        onPanResponderGrant: () => {
          pullY.stopAnimation();
          setActive(true);
        },

        onPanResponderMove: (_, gesture) => {
          const raw = Math.max(0, gesture.dy) * RESISTANCE;
          const clamped = Math.min(raw, MAX_PULL);
          pullY.setValue(clamped);
          setArmed(clamped >= THRESHOLD);
        },

        onPanResponderRelease: async (_, gesture) => {
          const distance = Math.min(
            Math.max(0, gesture.dy) * RESISTANCE,
            MAX_PULL,
          );

          if (distance >= THRESHOLD && !refreshingRef.current) {
            refreshingRef.current = true;
            setRefreshing(true);
            setArmed(false);
            animateTo(HOLD);

            try {
              await onRefreshRef.current();
            } catch (error) {
              console.log("Pull refresh error:", error);
            } finally {
              refreshingRef.current = false;
              setRefreshing(false);
              reset();
            }
          } else {
            reset();
          }
        },

        onPanResponderTerminate: () => {
          if (!refreshingRef.current) reset();
        },
      }),
    [THRESHOLD, HOLD, MAX_PULL, RESISTANCE, START_DY, pullY, animateTo, reset],
  );

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollOffset.current = Math.max(0, event.nativeEvent.contentOffset.y);
    },
    [],
  );

  const resetScrollOffset = useCallback(() => {
    scrollOffset.current = 0;
  }, []);

  return {
    pullY,
    active,
    refreshing,
    armed,
    panHandlers: panResponder.panHandlers,
    onScroll,
    resetScrollOffset,
  };
}
