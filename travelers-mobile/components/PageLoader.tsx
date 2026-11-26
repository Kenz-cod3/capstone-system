import { useEffect, useRef } from "react";
import { View, Text, Image, Animated, Easing, StyleSheet } from "react-native";
import Svg, { Circle } from "react-native-svg";

// Adjust this path to where your logo really is, relative to this file
const logo = require("../assets/logoL.png");

const GREEN = "#14966E";
const GOLD = "#C9A227";
const TRACK = "rgba(0,0,0,0.08)";

type PageLoaderProps = {
  /** Text below the spinner. Pass "" to hide it. */
  label?: string;
  /** Total size of spinner + logo in px */
  size?: number;
  /** Background behind the loader */
  backgroundColor?: string;
};

export default function PageLoader({
  label = "Loading...",
  size = 150,
  backgroundColor = "#F5F1E6",
}: PageLoaderProps) {
  const outerSpin = useRef(new Animated.Value(0)).current;
  const innerSpin = useRef(new Animated.Value(0)).current;

  useEffect(() => {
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
  }, [outerSpin, innerSpin]);

  // Clockwise / counter-clockwise
  const outerRotate = outerSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "360deg"],
  });

  const innerRotate = innerSpin.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "-360deg"],
  });

  // Geometry scales with size
  const stroke = Math.max(2, Math.round(size / 24));
  const spacing = Math.round(stroke * 1.5);
  const center = size / 2;
  const outerRadius = (size - stroke) / 2;
  const innerRadius = outerRadius - spacing;
  const outerCirc = 2 * Math.PI * outerRadius;
  const innerCirc = 2 * Math.PI * innerRadius;

  const logoGap = Math.max(4, Math.round(size * 0.05));
  const logoSize = Math.max(0, size - 2 * (stroke + spacing + logoGap));

  return (
    <View style={[styles.container, { backgroundColor }]}>
      <View style={{ width: size, height: size }}>
        {/* OUTER RING - green, clockwise */}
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

        {/* INNER RING - gold, counter-clockwise */}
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

        {/* STEADY LOGO (no animation) */}
        <View style={[StyleSheet.absoluteFill, styles.logoWrap]}>
          <Image
            source={logo}
            style={{ width: logoSize, height: logoSize }}
            resizeMode="contain"
          />
        </View>
      </View>

      {!!label && <Text style={styles.label}>{label}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  logoWrap: {
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    marginTop: 14,
    fontSize: 12,
    fontWeight: "500",
    color: "#7B8580",
  },
});