import React, { useMemo } from 'react';
import { Dimensions, View, StyleSheet } from 'react-native';
import {
  Canvas,
  RoundedRect,
  Group,
} from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  useSharedValue,
  useDerivedValue,
  runOnJS,
  SharedValue,
} from 'react-native-reanimated';
import { DataPoint } from '../utils';

const SCREEN_WIDTH = Dimensions.get('window').width;
const CHART_HEIGHT = 200;
const CHART_PADDING = 10;

interface BarProps {
  x: number;
  y: number;
  width: number;
  height: number;
  index: number;
  selectedIndex: SharedValue<number>;
  touchX: SharedValue<number>;
}

// Separate Komponente für jeden Balken (damit useDerivedValue funktioniert)
const Bar: React.FC<BarProps> = ({
  x,
  y,
  width,
  height,
  index,
  selectedIndex,
  touchX,
}) => {
  const color = useDerivedValue(() => {
    if (touchX.value === -1 || selectedIndex.value === -1) {
      return '#FFD700'; // Nichts gedrückt -> Alle Gold
    }
    if (selectedIndex.value === index) {
      return '#FFD700'; // Dieser ist ausgewählt
    }
    return '#555555'; // Alle anderen dunkelgrau
  });

  const opacity = useDerivedValue(() => {
    if (touchX.value === -1 || selectedIndex.value === -1) {
      return 1; // Alle sichtbar wenn nichts ausgewählt
    }
    if (selectedIndex.value === index) {
      return 1; // Ausgewählter sichtbar
    }
    return 0.3; // Andere gedimmt
  });

  const isSelected = useDerivedValue(() => selectedIndex.value === index);

  return (
    <Group>
      {/* Glow-Effekt für ausgewählten Balken */}
      <Group opacity={isSelected}>
        <RoundedRect
          x={x - 2}
          y={y - 2}
          width={width + 4}
          height={height + 4}
          r={6}
          color="rgba(255, 215, 0, 0.3)"
        />
      </Group>

      {/* Balken */}
      <RoundedRect
        x={x}
        y={y}
        width={width}
        height={height}
        r={4}
        color={color}
        opacity={opacity}
      />
    </Group>
  );
};

interface InteractiveBarChartProps {
  data: DataPoint[];
  width?: number;
  height?: number;
  onValueChange?: (value: number, date: Date, index: number) => void;
  yAxisMax?: number;
  barWidth?: number;
  gap?: number;
}

export const InteractiveBarChart: React.FC<InteractiveBarChartProps> = ({
  data,
  width = SCREEN_WIDTH - 40 - 48,
  height = CHART_HEIGHT,
  onValueChange,
  yAxisMax,
  barWidth = 15,
  gap = 10,
}) => {
  const maxValue = yAxisMax || Math.max(...data.map((d) => d.value), 1000);

  // Shared Value für Touch-Position
  const touchX = useSharedValue(-1);
  const selectedIndex = useSharedValue<number>(-1);

  const updateSelectedIndex = (x: number) => {
    'worklet';
    const totalBarWidth = barWidth + gap;
    const startX = CHART_PADDING;
    const index = Math.floor((x - startX) / totalBarWidth);

    if (index >= 0 && index < data.length) {
      selectedIndex.value = index;
      const point = data[index];
      if (onValueChange) {
        runOnJS(onValueChange)(point.value, point.date, index);
      }
    } else {
      selectedIndex.value = -1;
    }
  };

  // Geste
  const gesture = Gesture.Pan()
    .onBegin((e) => {
      touchX.value = e.x;
      updateSelectedIndex(e.x);
    })
    .onUpdate((e) => {
      touchX.value = e.x;
      updateSelectedIndex(e.x);
    })
    .onFinalize(() => {
      touchX.value = -1;
      selectedIndex.value = -1;
    });

  // Berechne Positionen für jeden Balken
  const barPositions = useMemo(() => {
    return data.map((item, index) => {
      const x = index * (barWidth + gap) + CHART_PADDING;
      const barHeight = (item.value / maxValue) * (height - CHART_PADDING * 2);
      const y = height - CHART_PADDING - barHeight;

      return {
        x,
        y,
        width: barWidth,
        height: barHeight,
        value: item.value,
        index,
      };
    });
  }, [data, barWidth, gap, maxValue, height]);

  return (
    <View style={styles.container}>
      <GestureDetector gesture={gesture}>
        <Canvas style={{ width, height }}>
          {barPositions.map((bar) => (
            <Bar
              key={bar.index}
              x={bar.x}
              y={bar.y}
              width={bar.width}
              height={bar.height}
              index={bar.index}
              selectedIndex={selectedIndex}
              touchX={touchX}
            />
          ))}
        </Canvas>
      </GestureDetector>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: 'transparent',
  },
});
