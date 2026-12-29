// Lumière douce qui fait le tour d'un bouton (même effet que sur les boutons du site). Purement décoratif :
// ne capte pas le toucher, et reste absent si le téléphone demande de réduire les animations.
import React, { useEffect, useRef, useState } from "react";
import { View, Animated, Easing } from "react-native";
import Svg, { Rect } from "react-native-svg";
import { isReduceMotion } from "../motion";

const ARect = Animated.createAnimatedComponent(Rect);
const OUT = 14; // place laissée autour du bouton pour le halo
// [épaisseur, part du tour, opacité, clair] : traits empilés, de plus en plus courts vers le centre pour que les bouts s'effacent en douceur
const LAYERS = [[24, 0.1, 0.06], [18, 0.15, 0.09], [12, 0.19, 0.13], [7, 0.23, 0.2], [3.5, 0.34, 0.14, 1], [3.5, 0.28, 0.2, 1], [3.5, 0.21, 0.28, 1], [3.5, 0.13, 0.4, 1]];

export default function Beam({ children, radius = 18, color = "#FFC93C", core = "#FFF1B8", duration = 4200, active = true, style }) {
  const [size, setSize] = useState(null);
  const v = useRef(new Animated.Value(0)).current;
  const on = active && !isReduceMotion();
  useEffect(() => {
    if (!on || !size) return;
    v.setValue(0);
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: false, isInteraction: false }));
    a.start();
    return () => a.stop();
  }, [on, size && size.w, size && size.h]);
  const around = size ? 2 * (size.w + size.h) - 8 * radius + 2 * Math.PI * radius : 0;
  return (
    <View style={style} onLayout={(e) => { const { width: w, height: h } = e.nativeEvent.layout; if (!size || size.w !== w || size.h !== h) setSize({ w, h }); }}>
      {children}
      {on && size ? (
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", left: -OUT, top: -OUT, width: size.w + 2 * OUT, height: size.h + 2 * OUT, zIndex: 2, elevation: 6 }}>
          <Svg width={size.w + 2 * OUT} height={size.h + 2 * OUT}>
            {LAYERS.map(([width, part, opacity, light], i) => {
              const len = around * part;
              return (
                <ARect key={i} x={OUT} y={OUT} width={size.w} height={size.h} rx={radius} ry={radius} fill="none" strokeLinecap="round"
                  stroke={light ? core : color} strokeWidth={width} strokeOpacity={opacity} strokeDasharray={[len, around - len]}
                  strokeDashoffset={v.interpolate({ inputRange: [0, 1], outputRange: [len / 2 + around, len / 2] })} />
              );
            })}
          </Svg>
        </View>
      ) : null}
    </View>
  );
}
