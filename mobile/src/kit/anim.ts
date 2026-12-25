import { useState } from 'react';
import { Animated } from 'react-native';
// One animated number for a component's whole life (react-native-web has no useAnimatedValue)
export function useAnimatedValue(v: number) { return useState(() => new Animated.Value(v))[0]; }
