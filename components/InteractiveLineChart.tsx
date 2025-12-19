import React, { useMemo } from 'react';
import { Dimensions, View, Text, StyleSheet } from 'react-native';
import {
  Canvas,
  Path,
  Circle,
  Group,
  LinearGradient,
  vec,
  RoundedRect,
} from '@shopify/react-native-skia';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import {
  useSharedValue,
  useDerivedValue,
  runOnJS,
} from 'react-native-reanimated';
import * as d3 from 'd3';
import { DataPoint } from '../utils';

const SCREEN_WIDTH = Dimensions.get('window').width;
const CHART_HEIGHT = 200;
const CHART_PADDING = 10;

interface InteractiveLineChartProps {
  data: DataPoint[];
  width?: number;
  height?: number;
  onValueChange?: (value: number, date: Date) => void;
  yAxisMax?: number;
}

export const InteractiveLineChart: React.FC<InteractiveLineChartProps> = ({
  data,
  width = SCREEN_WIDTH - 40 - 48, // Screen width - margins - yAxis - padding
  height = CHART_HEIGHT,
  onValueChange,
  yAxisMax,
}) => {
  // Skalen erstellen
  const xDomain = useMemo(
    () => [data[0]?.date || new Date(), data[data.length - 1]?.date || new Date()],
    [data]
  );

  const maxValue = yAxisMax || Math.max(...data.map((d) => d.value), 1000);
  const yDomain = useMemo(() => [0, maxValue], [maxValue]);

  const xScale = useMemo(
    () =>
      d3
        .scaleTime()
        .domain(xDomain)
        .range([CHART_PADDING, width - CHART_PADDING]),
    [xDomain, width]
  );

  const yScale = useMemo(
    () =>
      d3
        .scaleLinear()
        .domain(yDomain)
        .range([height - CHART_PADDING, CHART_PADDING]),
    [yDomain, height]
  );

  // Pfad generieren (Curved Line mit Catmull-Rom)
  const path = useMemo(() => {
    if (data.length < 2) return '';

    const lineGenerator = d3
      .line<DataPoint>()
      .x((d) => xScale(d.date))
      .y((d) => yScale(d.value))
      .curve(d3.curveCatmullRom.alpha(0.5));

    return lineGenerator(data) || '';
  }, [data, xScale, yScale]);

  // Area Path für Gradient Fill
  const areaPath = useMemo(() => {
    if (data.length < 2 || !path) return '';

    const areaGenerator = d3
      .area<DataPoint>()
      .x((d) => xScale(d.date))
      .y0(height - CHART_PADDING)
      .y1((d) => yScale(d.value))
      .curve(d3.curveCatmullRom.alpha(0.5));

    return areaGenerator(data) || '';
  }, [data, xScale, yScale, height, path]);

  // Shared Values für Interaktion
  const touchX = useSharedValue(-1);
  const active = useSharedValue(false);
  const currentY = useSharedValue(0);
  const currentValue = useSharedValue(0);
  const currentDate = useSharedValue<Date | null>(null);

  // Geste
  const gesture = Gesture.Pan()
    .onBegin((e) => {
      active.value = true;
      touchX.value = e.x;
    })
    .onUpdate((e) => {
      touchX.value = e.x;

      // Lineare Interpolation zwischen Datenpunkten
      const step = (width - CHART_PADDING * 2) / (data.length - 1);
      const index = Math.floor((e.x - CHART_PADDING) / step);

      if (index >= 0 && index < data.length - 1) {
        const p1 = data[index];
        const p2 = data[index + 1];

        const x1 = xScale(p1.date);
        const x2 = xScale(p2.date);

        // Wie weit sind wir zwischen p1 und p2? (0.0 bis 1.0)
        const progress = Math.max(0, Math.min(1, (e.x - x1) / (x2 - x1 || 1)));

        // Interpoliere Y (Linear)
        const y1 = yScale(p1.value);
        const y2 = yScale(p2.value);

        currentY.value = y1 + (y2 - y1) * progress;

        // Interpoliere Value
        currentValue.value = p1.value + (p2.value - p1.value) * progress;

        // Interpoliere Date
        const timeDiff = p2.date.getTime() - p1.date.getTime();
        const interpolatedDate = new Date(
          p1.date.getTime() + timeDiff * progress
        );
        currentDate.value = interpolatedDate;

        // Callback auf JS Thread
        if (onValueChange) {
          runOnJS(onValueChange)(
            currentValue.value,
            currentDate.value || p1.date
          );
        }
      } else if (index >= data.length - 1) {
        // Am Ende: Verwende letzten Punkt
        const lastPoint = data[data.length - 1];
        currentY.value = yScale(lastPoint.value);
        currentValue.value = lastPoint.value;
        currentDate.value = lastPoint.date;

        if (onValueChange) {
          runOnJS(onValueChange)(lastPoint.value, lastPoint.date);
        }
      } else if (index < 0) {
        // Am Anfang: Verwende ersten Punkt
        const firstPoint = data[0];
        currentY.value = yScale(firstPoint.value);
        currentValue.value = firstPoint.value;
        currentDate.value = firstPoint.date;

        if (onValueChange) {
          runOnJS(onValueChange)(firstPoint.value, firstPoint.date);
        }
      }
    })
    .onFinalize(() => {
      active.value = false;
      touchX.value = -1;
    });

  // Vertikale Linie (Cursor)
  const cursorLine = useDerivedValue(() => {
    if (touchX.value < 0 || !active.value) return '';

    const p = d3.path();
    p.moveTo(touchX.value, 0);
    p.lineTo(touchX.value, height);
    return p.toString();
  });

  // Opacity für Cursor
  const cursorOpacity = useDerivedValue(() => (active.value ? 1 : 0));

  return (
    <View style={styles.container}>
      <GestureDetector gesture={gesture}>
        <Canvas style={{ width, height }}>
          {/* Area Fill mit Gradient */}
          {areaPath && (
            <Path path={areaPath}>
              <LinearGradient
                start={vec(0, 0)}
                end={vec(0, height)}
                colors={['rgba(255, 215, 0, 0.5)', 'rgba(212, 175, 55, 0.2)', 'rgba(255, 215, 0, 0)']}
              />
            </Path>
          )}

          {/* Die Linie */}
          {path && (
            <>
              {/* Glow-Effekt */}
              <Path
                path={path}
                style="stroke"
                strokeWidth={6}
                color="rgba(255, 215, 0, 0.3)"
              />
              {/* Hauptlinie */}
              <Path
                path={path}
                style="stroke"
                strokeWidth={3}
                color="#FFD700"
                strokeCap="round"
                strokeJoin="round"
              />
            </>
          )}

          {/* Cursor (nur sichtbar wenn aktiv) */}
          <Group opacity={cursorOpacity}>
            {/* Vertikale Linie */}
            <Path
              path={cursorLine}
              color="rgba(255, 255, 255, 0.5)"
              style="stroke"
              strokeWidth={1}
            />

            {/* Der Punkt (Magnetisch auf der Linie) */}
            <Circle cx={touchX} cy={currentY} r={10} color="#FFFFFF" />
            <Circle
              cx={touchX}
              cy={currentY}
              r={10}
              color="#FFD700"
              style="stroke"
              strokeWidth={3}
            />
          </Group>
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
