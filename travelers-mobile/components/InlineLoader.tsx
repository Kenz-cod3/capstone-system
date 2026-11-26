import { useEffect, useRef } from "react";
import { View, Image, Animated, Easing, StyleSheet } from "react-native";
import Svg, { Circle } from "react-native-svg";

const logo = require("../assets/logoL.png");

const GREEN = "#14966E";
const GOLD = "#C9A227";
const TRACK = "rgba(0,0,0,0.08)";

type InlineLoaderProps = {
  size?: number;
  pullY: Animated.Value;
  refreshing: boolean;
};

export default function InlineLoader({
  size = 54,
  pullY,
  refreshing,
}: InlineLoaderProps) {
  const outerSpin = useRef(new Animated.Value(0)).current;
  const innerSpin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!refreshing) {
      outerSpin.stopAnimation();
      innerSpin.stopAnimation();
      outerSpin.setValue(0);
      innerSpin.setValue(0);
      return;
    }
    const outerLoop = Animated.loop(
      Animated.timing(outerSpin, {
        toValue: 1,
        duration: 1400,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    const innerLoop = Animated.loop(
      Animated.timing(innerSpin, {
        toValue: 1,
        duration: 1100,
        easing: Easing.linear,
        useNativeDriver: true,
      }),
    );
    outerLoop.start();
    innerLoop.start();
    return () => {
      outerLoop.stop();
      innerLoop.stop();
    };
  }, [refreshing, outerSpin, innerSpin]);

  const dragRotate = pullY.interpolate({
    inputRange: [0, 60],
    outputRange: ["0deg", "180deg"],
    extrapolate: "clamp",
  });

  const outerRotate = refreshing
    ? outerSpin.interpolate({
        inputRange: [0, 1],
        outputRange: ["0deg", "360deg"],
      })
    : dragRotate;

  const innerRotate = refreshing
    ? innerSpin.interpolate({
        inputRange: [0, 1],
        outputRange: ["0deg", "-360deg"],
      })
    : pullY.interpolate({
        inputRange: [0, 60],
        outputRange: ["0deg", "-180deg"],
        extrapolate: "clamp",
      });

  const CIRCLE_SIZE = size + 8; // Puting bilog

  const opacity = pullY.interpolate({
    inputRange: [0, 8, 25, 45],
    outputRange: [0, 0.25, 0.75, 1],
    extrapolate: "clamp",
  });

  const scale = pullY.interpolate({
    inputRange: [0, 20, 45],
    outputRange: [0.8, 0.95, 1],
    extrapolate: "clamp",
  });

  const translateY = pullY.interpolate({
    inputRange: [0, 45, 100],
    outputRange: [-55, 5, 18],
    extrapolate: "clamp",
  });

  const stroke = Math.max(3, Math.round(size / 18));
  const spacing = Math.round(stroke * 1.2);
  const center = size / 2;
  const outerRadius = (size - stroke) / 2;
  const innerRadius = outerRadius - spacing;
  const outerCirc = 2 * Math.PI * outerRadius;
  const innerCirc = 2 * Math.PI * innerRadius;
  const logoGap = Math.max(3, Math.round(size * 0.05));
  const logoSize = Math.max(0, size - 2 * (stroke + spacing + logoGap));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.loaderContainer,
        {
          opacity,
          transform: [{ translateY }, { scale }],
        },
      ]}
    >
      <View
        style={[
          styles.circleWrapper,
          {
            width: CIRCLE_SIZE,
            height: CIRCLE_SIZE,
            borderRadius: CIRCLE_SIZE / 2,
          },
        ]}
      >
        <View style={{ width: size, height: size }}>
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { transform: [{ rotate: outerRotate }] },
            ]}
          >
            <Svg width={size} height={size}>
              <Circle
                cx={center}
                cy={center}
                r={outerRadius}
                stroke={TRACK}
                strokeWidth={stroke}
                fill="none"
              />
              <Circle
                cx={center}
                cy={center}
                r={outerRadius}
                stroke={GREEN}
                strokeWidth={stroke}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${outerCirc * 0.3} ${outerCirc}`}
              />
            </Svg>
          </Animated.View>

          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { transform: [{ rotate: innerRotate }] },
            ]}
          >
            <Svg width={size} height={size}>
              <Circle
                cx={center}
                cy={center}
                r={innerRadius}
                stroke={TRACK}
                strokeWidth={stroke}
                fill="none"
              />
              <Circle
                cx={center}
                cy={center}
                r={innerRadius}
                stroke={GOLD}
                strokeWidth={stroke}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${innerCirc * 0.35} ${innerCirc}`}
              />
            </Svg>
          </Animated.View>

          <View style={[StyleSheet.absoluteFill, styles.logoWrap]}>
            <Image
              source={logo}
              style={{ width: logoSize, height: logoSize }}
              resizeMode="contain"
            />
          </View>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  loaderContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 100,
  },
  circleWrapper: {
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    // WALANG SHADOW DITO
  },
  logoWrap: { alignItems: "center", justifyContent: "center" },
});
