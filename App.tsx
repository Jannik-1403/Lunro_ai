import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  Platform,
  TouchableOpacity,
  ScrollView,
  Dimensions,
  Animated,
  LayoutAnimation,
  UIManager,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather } from '@expo/vector-icons';
import { InteractiveLineChart } from './components/InteractiveLineChart';
import { InteractiveBarChart } from './components/InteractiveBarChart';
import { convertToDataPoints, DataPoint } from './utils';

// LayoutAnimation für Android aktivieren
if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

const App: React.FC = () => {
  const [selectedFilter, setSelectedFilter] = useState('7D');
  const [chartMode, setChartMode] = useState<'smooth' | 'bars'>('smooth');
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [currentValue, setCurrentValue] = useState<number | null>(null);
  const [currentDate, setCurrentDate] = useState<Date | null>(null);
  
  // Animationen
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const chartOpacity = useRef(new Animated.Value(1)).current;
  
  // Cross-Fade Animation beim Chart-Mode-Wechsel
  const animateChartTransition = (newMode: 'smooth' | 'bars') => {
    LayoutAnimation.configureNext({
      duration: 300,
      create: {
        type: LayoutAnimation.Types.easeInEaseOut,
        property: LayoutAnimation.Properties.opacity,
      },
      update: {
        type: LayoutAnimation.Types.easeInEaseOut,
      },
    });
    
    Animated.sequence([
      Animated.timing(chartOpacity, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(chartOpacity, {
        toValue: 1,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start();
  };

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.5,
          duration: 1000,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 1000,
          useNativeDriver: true,
        }),
      ])
    );
    pulse.start();
    return () => {
      pulse.stop();
      // Stoppe auch Tooltip-Animationen beim Unmount
      if (tooltipAnimationRef.current) {
        tooltipAnimationRef.current.stop();
        tooltipAnimationRef.current = null;
      }
    };
  }, [pulseAnim]);

  // Funktion zur Generierung von Chart-Daten und Labels basierend auf Filter
  const getChartData = (filter: string): { data: number[]; labels: string[] } => {
    const now = new Date();
    
    switch (filter) {
      case '1M': {
        // DATA DOWNSAMPLING: Generiere viele Rohdaten, dann optimiere auf 60 Punkte
        const rawData: number[] = [];
        const rawLabels: string[] = [];
        const rawPointCount = 150; // Viele Rohdaten für Realismus
        const baseValue = 5000;
        const volatility = 15; // Kleine Volatilität für organische Bewegung
        let currentValue = baseValue;
        
        for (let i = 0; i < rawPointCount; i++) {
          // Rückwärts: letzter = jetzt, erster = vor 60 Sekunden
          const secondsAgo = ((rawPointCount - 1 - i) / rawPointCount) * 60;
          const time = new Date(now.getTime() - secondsAgo * 1000);
          const seconds = time.getSeconds();
          
          // RANDOM WALK: Neuer Wert basiert auf vorherigem Wert (organisch, nicht zufällig)
          const randomWalk = (Math.random() - 0.5) * volatility;
          currentValue = currentValue + randomWalk;
          currentValue = Math.max(2000, Math.min(9800, currentValue));
          rawData.push(Math.round(currentValue));
          
          // Labels für alle Punkte (werden beim Binning optimiert)
          if (i % 5 === 0 || i === rawPointCount - 1) {
            rawLabels.push(`:${String(seconds).padStart(2, '0')}`);
          } else {
            rawLabels.push('');
          }
        }
        
        // DATA DOWNSAMPLING: Reduziere auf 60 Punkte (1 pro Sekunde, geglättet)
        return optimizeChartData(rawData, rawLabels, 60);
      }
      
      case '30M': {
        // DATA DOWNSAMPLING: Generiere viele Rohdaten, dann optimiere auf 60 Punkte
        const rawData: number[] = [];
        const rawLabels: string[] = [];
        const rawPointCount = 150; // Viele Rohdaten
        const baseValue = 4500;
        const volatility = 25; // Moderate Volatilität
        let currentValue = baseValue;
        
        for (let i = 0; i < rawPointCount; i++) {
          // Rückwärts: letzter = jetzt, erster = vor 30 Minuten
          const minutesAgo = ((rawPointCount - 1 - i) / rawPointCount) * 30;
          const time = new Date(now.getTime() - minutesAgo * 60 * 1000);
          const hours = time.getHours();
          const mins = time.getMinutes();
          
          // RANDOM WALK: Organische Bewegung
          const randomWalk = (Math.random() - 0.5) * volatility;
          currentValue = currentValue + randomWalk;
          currentValue = Math.max(2000, Math.min(9800, currentValue));
          rawData.push(Math.round(currentValue));
          
          // Labels für alle Punkte (werden beim Binning optimiert)
          if (i % 5 === 0 || i === rawPointCount - 1) {
            rawLabels.push(`${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`);
          } else {
            rawLabels.push('');
          }
        }
        
        // DATA DOWNSAMPLING: Reduziere auf 60 Punkte (1 alle 30 Sekunden, geglättet)
        return optimizeChartData(rawData, rawLabels, 60);
      }
      
      case '1H': {
        // DATA DOWNSAMPLING: Generiere viele Rohdaten, dann optimiere auf 60 Punkte (1 pro Minute)
        const rawData: number[] = [];
        const rawLabels: string[] = [];
        const rawPointCount = 150; // Viele Rohdaten für Realismus
        const baseValue = 3500;
        const volatility = 30; // Moderate Volatilität für organische Bewegung
        let currentValue = baseValue;
        
        for (let i = 0; i < rawPointCount; i++) {
          // Rückwärts: letzter = jetzt, erster = vor 60 Minuten
          const minutesAgo = ((rawPointCount - 1 - i) / rawPointCount) * 60;
          const time = new Date(now.getTime() - minutesAgo * 60 * 1000);
          const hours = time.getHours();
          const mins = time.getMinutes();
          
          // RANDOM WALK: Organische Bewegung
          const randomWalk = (Math.random() - 0.5) * volatility;
          currentValue = currentValue + randomWalk;
          currentValue = Math.max(2000, Math.min(9800, currentValue));
          rawData.push(Math.round(currentValue));
          
          // Labels für alle Punkte (werden beim Binning optimiert)
          if (i % 5 === 0 || i === rawPointCount - 1) {
            rawLabels.push(`${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`);
          } else {
            rawLabels.push('');
          }
        }
        
        // DATA DOWNSAMPLING: Reduziere auf 60 Punkte (1 pro Minute, geglättet)
        // Das verhindert "zittrige" Pointer-Bewegungen durch zu viele Datenpunkte
        return optimizeChartData(rawData, rawLabels, 60);
      }
      
      case '2H': {
        // DATA DOWNSAMPLING: Generiere viele Rohdaten, dann optimiere auf 60 Punkte
        const rawData: number[] = [];
        const rawLabels: string[] = [];
        const rawPointCount = 150; // Viele Rohdaten
        const baseValue = 3500;
        const volatility = 35; // Moderate Volatilität
        let currentValue = baseValue;
        
        for (let i = 0; i < rawPointCount; i++) {
          // Rückwärts: letzter = jetzt, erster = vor 120 Minuten
          const minutesAgo = ((rawPointCount - 1 - i) / rawPointCount) * 120;
          const time = new Date(now.getTime() - minutesAgo * 60 * 1000);
          const hours = time.getHours();
          const mins = time.getMinutes();
          
          // RANDOM WALK: Organische Bewegung
          const randomWalk = (Math.random() - 0.5) * volatility;
          currentValue = currentValue + randomWalk;
          currentValue = Math.max(2000, Math.min(9800, currentValue));
          rawData.push(Math.round(currentValue));
          
          // Labels für alle Punkte (werden beim Binning optimiert)
          if (i % 5 === 0 || i === rawPointCount - 1) {
            rawLabels.push(`${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`);
          } else {
            rawLabels.push('');
          }
        }
        
        // DATA DOWNSAMPLING: Reduziere auf 60 Punkte (1 alle 2 Minuten, geglättet)
        return optimizeChartData(rawData, rawLabels, 60);
      }
      
      case '7D': {
        // FIX: DATE-LOGIC - 7D bedeutet EXAKT 7 Tage (heute - 6 Tage bis heute = 7 Tage)
        // FIX: ECHTE DATEN-VARIATION - 7D: GLATTER TREND mit kleinen, stetigen Sprüngen
        const data: number[] = [];
        const labels: string[] = [];
        const weekdays = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
        const baseValue = 2800; // Startwert
        const dailyGrowth = 180; // Kleine, stetige tägliche Zunahme (+180 jeden Tag)
        const smallVolatility = 80; // Sehr kleine Schwankungen für glatten Trend
        
        // EXAKT 7 Tage: Startdatum = heute - 6 Tage, Enddatum = heute
        for (let i = 0; i < 7; i++) {
          // Rückwärts: letzter = heute (i=6), erster = vor 6 Tagen (i=0)
          // daysAgo = 6 - i: i=0 → 6 Tage, i=6 → 0 Tage (heute)
          const daysAgo = 6 - i;
          const date = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
          const dayOfWeek = date.getDay();
          labels.push(weekdays[dayOfWeek]);
          
          // GLATTER TREND: Kleine, stetige Sprünge jeden Tag
          // Jeder Tag ist ca. +180 höher als der vorherige, mit minimaler Volatilität
          const trend = baseValue + (i * dailyGrowth);
          const noise = (Math.random() - 0.5) * smallVolatility; // Nur kleine Schwankungen
          data.push(Math.max(2000, Math.min(9800, Math.round(trend + noise))));
        }
        return { data, labels };
      }
      
      case '2W': {
        // 2 Wochen: 14 Tage mit Datum (rückwärts von heute)
        const data: number[] = [];
        const labels: string[] = [];
        const months = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
        const baseValue = 2500; // Skaliert auf 10k-Skala
        
        for (let i = 0; i < 14; i++) {
          // Rückwärts: letzter = heute, erster = vor 13 Tagen
          const daysAgo = 13 - i;
          const date = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
          const day = date.getDate();
          const month = months[date.getMonth()];
          
          // Zeige nicht jeden Tag als Label, sonst wird es zu eng
          if (i === 0 || i === 3 || i === 6 || i === 9 || i === 13) {
            labels.push(`${day}. ${month}`);
          } else {
            labels.push(''); // Leeres Label für bessere Verteilung
          }
          
          // Langfristiger Wachstumstrend, skaliert auf 10k
          const weekMultiplier = i < 7 ? 1 + (i * 0.12) : 1.7 + ((i - 7) * 0.15);
          const trend = baseValue * weekMultiplier;
          const noise = (Math.random() - 0.5) * 250;
          data.push(Math.max(2000, Math.min(9800, Math.round(trend + noise))));
        }
        return { data, labels };
      }
      
      default: {
        // Fallback - skaliert auf 10k
        return {
          data: [4000, 5000, 6000, 7000, 8000, 9000],
          labels: ['12:00', '13:00', '14:00', '15:00', '16:00', '17:00'],
        };
      }
    }
  };

  // DATA DOWNSAMPLING & BINNING - Optimiert Chart-Daten vor dem Rendern
  // Verhindert "zittrige" Pointer-Bewegungen durch zu viele Datenpunkte
  // Regel: Chart darf NIEMALS mehr Punkte haben als Pixel breit (ca. 50-80 Punkte optimal)
  const optimizeChartData = (rawData: number[], rawLabels: string[], targetPoints: number = 60): { data: number[]; labels: string[] } => {
    // Wenn bereits wenige Punkte: Keine Optimierung nötig
    if (rawData.length <= targetPoints) {
      return { data: rawData, labels: rawLabels };
    }
    
    const optimizedData: number[] = [];
    const optimizedLabels: string[] = [];
    
    // Berechne Bucket Size (Schrittgröße)
    const bucketSize = Math.ceil(rawData.length / targetPoints);
    
    // Iteriere durch Rohdaten und fasse jeweils bucketSize Punkte zusammen
    for (let i = 0; i < rawData.length; i += bucketSize) {
      const bucketEnd = Math.min(i + bucketSize, rawData.length);
      
      // Berechne Durchschnittswert für diesen Bucket (Glättung gegen Noise)
      let sum = 0;
      let count = 0;
      for (let j = i; j < bucketEnd; j++) {
        sum += rawData[j];
        count++;
      }
      
      const average = count > 0 ? sum / count : rawData[i];
      optimizedData.push(Math.round(average));
      
      // Label: Verwende das Label vom mittleren Element im Bucket
      const middleIndex = Math.floor((i + bucketEnd) / 2);
      if (middleIndex < rawLabels.length) {
        optimizedLabels.push(rawLabels[middleIndex] || '');
      } else {
        optimizedLabels.push('');
      }
    }
    
    return { data: optimizedData, labels: optimizedLabels };
  };

  // APPLE LOGIC IN REACT NATIVE - High-Density Spline Interpolation
  // Generiert aus wenigen originalen Punkten viele interpolierte Punkte (150+)
  // Die Kurve ist bereits in den interpolierten Daten berechnet, daher curvature=0
  // Das ist der "Heilige Gral": Mehr Datenpunkte = Perfekte Kurve + Perfekter Pointer
  const generateSmoothData = (originalData: number[], originalLabels: string[], steps: number = 150): { data: number[]; labels: string[] } => {
    if (originalData.length < 2) return { data: originalData, labels: originalLabels };
    
    const interpolatedData: number[] = [];
    const interpolatedLabels: string[] = [];
    
    // Berechne wie viele Punkte pro Segment (zwischen zwei originalen Punkten)
    const pointsPerSegment = Math.ceil(steps / (originalData.length - 1));
    
    for (let segment = 0; segment < originalData.length - 1; segment++) {
      const p0 = segment > 0 ? originalData[segment - 1] : originalData[segment];
      const p1 = originalData[segment];
      const p2 = originalData[segment + 1];
      const p3 = segment < originalData.length - 2 ? originalData[segment + 2] : originalData[segment + 1];
      
      // Generiere interpolierte Punkte für dieses Segment
      for (let i = 0; i < pointsPerSegment; i++) {
        const t = i / pointsPerSegment; // 0 bis 1 innerhalb des Segments
        
        // Catmull-Rom Spline Interpolation (glatte Kurve)
        const t2 = t * t;
        const t3 = t2 * t;
        
        const value = 0.5 * (
          (2 * p1) +
          (-p0 + p2) * t +
          (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
          (-p0 + 3 * p1 - 3 * p2 + p3) * t3
        );
        
        interpolatedData.push(Math.round(value));
        
        // Labels: Nur beim ersten Punkt jedes Segments (originale Datenpunkte)
        if (i === 0) {
          interpolatedLabels.push(originalLabels[segment] || '');
        } else {
          interpolatedLabels.push(''); // Leeres Label für interpolierte Punkte
        }
      }
    }
    
    // Füge den letzten Punkt hinzu
    interpolatedData.push(originalData[originalData.length - 1]);
    interpolatedLabels.push(originalLabels[originalLabels.length - 1] || '');
    
    return { data: interpolatedData, labels: interpolatedLabels };
  };
  
  // Chart-Daten und Labels basierend auf aktuellem Filter
  // WICHTIG: optimizeChartData wird bereits IN getChartData aufgerufen für High-Density Filter
  const chartDataConfig = useMemo(() => getChartData(selectedFilter), [selectedFilter]);
  const originalData = chartDataConfig.data;
  const originalLabels = chartDataConfig.labels;
  
  // DATA DOWNSAMPLING & BINNING - Daten sind bereits in getChartData optimiert
  // Für 1H, 30M, 1M, 2H: Bereits auf 60 Punkte reduziert (optimizeChartData)
  // Für 7D, 2W: Interpoliere auf 150+ Punkte für glatte Kurve
  const needsInterpolation = ['7D', '2W'].includes(selectedFilter);
  
  let processedConfig: { data: number[]; labels: string[] };
  
  if (needsInterpolation) {
    // INTERPOLATION: Erhöhe wenige Punkte (7 → 150+)
    // Catmull-Rom Spline für glatte Kurve
    processedConfig = generateSmoothData(originalData, originalLabels, 150);
  } else {
    // High-Density Filter: Daten sind bereits optimiert (60 Punkte)
    // Verwende direkt die optimierten Daten
    processedConfig = { data: originalData, labels: originalLabels };
  }
  
  const chartData = processedConfig.data;
  const xAxisLabels = processedConfig.labels;
  
  // Konvertiere zu DataPoint[] für Skia-Charts
  const chartDataPoints: DataPoint[] = useMemo(() => {
    const now = new Date();
    return convertToDataPoints(chartData, xAxisLabels, now, selectedFilter);
  }, [chartData, xAxisLabels, selectedFilter]);
  
  // Für Bar Chart: Aggregiere auf max 15 Balken
  const barChartDataPoints: DataPoint[] = useMemo(() => {
    if (chartMode === 'bars' && chartDataPoints.length > 15) {
      // Verwende aggregateData für Binning
      const { aggregateData } = require('./utils');
      return aggregateData(chartDataPoints, 15);
    }
    return chartDataPoints;
  }, [chartDataPoints, chartMode]);
  
  // FIX: DATE-LOGIC - Funktion zur Berechnung des dynamischen Datums
  const getDisplayDate = (): string => {
    const now = new Date();
    const months = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];
    
    // Wenn Pointer aktiv ist: Zeige Datum/Uhrzeit des ausgewählten Punktes
    if (currentDate) {
      const date = currentDate;
      
      switch (selectedFilter) {
        case '1M': {
          const secondsAgo = (5 - index) * 10;
          const time = new Date(now.getTime() - secondsAgo * 1000);
          const hours = time.getHours();
          const mins = time.getMinutes();
          return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
        }
        case '30M': {
          const minutesAgo = (5 - index) * 5;
          const time = new Date(now.getTime() - minutesAgo * 60 * 1000);
          const hours = time.getHours();
          const mins = time.getMinutes();
          return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
        }
        case '1H': {
          const minutesAgo = (6 - index) * 10;
          const time = new Date(now.getTime() - minutesAgo * 60 * 1000);
          const hours = time.getHours();
          const mins = time.getMinutes();
          return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
        }
        case '2H': {
          const minutesAgo = (5 - index) * 20;
          const time = new Date(now.getTime() - minutesAgo * 60 * 1000);
          const hours = time.getHours();
          const mins = time.getMinutes();
          return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
        }
        case '7D': {
          const daysAgo = 6 - index;
          const date = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
          const day = date.getDate();
          const month = months[date.getMonth()];
          return `${day}. ${month}`;
        }
        case '2W': {
          const daysAgo = 13 - index;
          const date = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
          const day = date.getDate();
          const month = months[date.getMonth()];
          return `${day}. ${month}`;
        }
        default:
          return now.toLocaleDateString('de-DE');
      }
    }
    
    // Wenn kein Pointer aktiv: Zeige Datum des letzten Datenpunkts (heute)
    const day = now.getDate();
    const month = months[now.getMonth()];
    const year = now.getFullYear();
    return `${day}. ${month} ${year}`;
  };
  
  const displayDate = getDisplayDate();
  
  // GESETZ 1: MATHEMATISCHE WAHRHEIT - Berechne maxValue dynamisch und korrekt
  const maxDataValue = Math.max(...chartData.map(item => item));
  const roundToNiceNumber = (value: number): number => {
    if (value <= 0) return 1000;
    // Runde auf nächste 100er-Schritt für Werte < 1000
    if (value < 1000) {
      return Math.ceil(value / 100) * 100;
    }
    // Runde auf nächste 500er-Schritt für Werte 1000-5000
    if (value < 5000) {
      return Math.ceil(value / 500) * 500;
    }
    // Runde auf nächsten 1000er-Schritt für Werte >= 5000
    return Math.ceil(value / 1000) * 1000;
  };
  const yAxisMaxValue = roundToNiceNumber(maxDataValue);
  
  const chartHeight = 200;
  // Chart-Breite berechnen
  const baseChartWidth = Dimensions.get('window').width - 24 - 40 - 48; // Screen width - margins - yAxis - padding
  const chartWidth = baseChartWidth;

  const filters = ['1M', '30M', '1H', '2H', '7D', '2W'];

  // Refs für laufende Animationen (um sie zu stoppen, wenn nötig)
  const tooltipAnimationRef = useRef<Animated.CompositeAnimation | null>(null);
  // APPLE LOGIC - Haptik nur beim Index-Wechsel (Debouncing)
  const lastHapticIndex = useRef<number | null>(null);

  // Funktion zur Behandlung von Touch-Events auf dem Chart (wird bei jedem Move aufgerufen)
  // WICHTIG: Der Parameter 'y' (Finger-Y-Position) wird IGNORIERT - Y wird nur durch Kurve bestimmt
  const handleChartTouch = (x: number, y: number, isInitialTouch: boolean = false) => {
    // Begrenze x auf Chart-Bereich
    const clampedX = Math.max(0, Math.min(x, chartWidth));
    
    if (chartMode === 'bars') {
      // Bar Chart: Finde den angeklickten Balken
      const barWidth = chartWidth / chartData.length;
      const index = Math.floor(clampedX / barWidth);
      const clampedIndex = Math.max(0, Math.min(index, chartData.length - 1));
      if (clampedIndex >= 0 && clampedIndex < chartData.length && selectedIndex !== clampedIndex) {
        // HIGH DENSITY & NO HAPTICS - Keine Vibration, analoges Gleiten
        setSelectedIndex(clampedIndex);
      }
    } else {
      // ACTIVATE MAGNETIC SNAPPING - Pointer rastet nur auf echten Datenpunkten ein
      // Apple Weather App Style: Kein Gleiten zwischen Werten, nur exakte Datenpunkte
      const pointWidth = chartWidth / (chartData.length - 1);
      const exactIndex = clampedX / pointWidth;
      
      // MAGNETIC SNAP: Runde zum nächstgelegenen Datenpunkt (Nearest Neighbor)
      const snappedIndex = Math.round(exactIndex);
      const clampedSnappedIndex = Math.max(0, Math.min(snappedIndex, chartData.length - 1));
      
      // APPLE LOGIC - Haptik nur beim Index-Wechsel (Debouncing)
      if (lastHapticIndex.current !== clampedSnappedIndex) {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        lastHapticIndex.current = clampedSnappedIndex;
      }
      
      // X-Position exakt auf Datenpunkt (nicht Finger-Position)
      const targetX = (clampedSnappedIndex / (chartData.length - 1)) * chartWidth;
      
      // Exakter Datenwert (keine Interpolation)
      const exactValue = chartData[clampedSnappedIndex];
      
      // NaN-Check
      if (exactValue === undefined || isNaN(exactValue) || !isFinite(exactValue) || yAxisMaxValue === 0) {
        return;
      }
      
      // Y-Position EXAKT auf Datenpunkt (nicht auf Kurve, sondern exakter Wert)
      // Bei High-Density (150 Punkte) oder interpolierten Daten ist der Unterschied minimal, aber garantiert Präzision
      const valueY = chartHeight - (exactValue / yAxisMaxValue) * chartHeight;
      
      // NaN/Infinity-Check für Y-Position
      if (isNaN(valueY) || !isFinite(valueY)) {
        return;
      }
      
      // Sofortige Reaktion
      if (isInitialTouch) {
        // Setze initiale Werte beim ersten Touch
        tooltipX.setValue(targetX);
        tooltipY.setValue(valueY);
        tooltipOpacity.setValue(1); // Sofort sichtbar
      }
      
      // Stoppe vorherige Animation, falls vorhanden
      if (tooltipAnimationRef.current) {
        tooltipAnimationRef.current.stop();
      }
      
      // MAGNETIC SNAP: Update mit exakter Datenpunkt-Position
      tooltipX.setValue(targetX);
      tooltipY.setValue(valueY);
      
      // Setze Touch-Position mit exaktem Datenwert
      setTouchPosition({
        x: targetX, // Exakt auf Datenpunkt
        y: valueY, // Exakt auf Datenpunkt
        index: clampedSnappedIndex,
        interpolatedValue: exactValue, // Exakter Wert, keine Interpolation
      });
    }
  };

  // ACTIVATE MAGNETIC SNAPPING - PanResponder mit Snap auf Datenpunkte (Apple Weather Style)
  const chartPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (evt) => {
        // Sofortige Reaktion, keine Haptik
        const { locationX, locationY } = evt.nativeEvent;
        handleChartTouch(locationX, locationY, true); // true = initial touch
      },
      onPanResponderMove: (evt) => {
        // MAGNETIC SNAPPING: Pointer springt zum nächstgelegenen Datenpunkt
        const { locationX, locationY } = evt.nativeEvent;
        handleChartTouch(locationX, locationY, false); // false = drag, kein initial touch
      },
      onPanResponderRelease: () => {
        // APPLE LOGIC - Reset Haptik-Index beim Loslassen
        lastHapticIndex.current = null;
        
        if (chartMode === 'smooth') {
          // Stoppe vorherige Animation
          if (tooltipAnimationRef.current) {
            tooltipAnimationRef.current.stop();
          }
          
          // Sanftes Ausblenden
          Animated.timing(tooltipOpacity, {
            toValue: 0,
            duration: 200,
            useNativeDriver: false, // Muss false sein, da es mit left/top verwendet wird
          }).start(() => {
            setTouchPosition(null);
            tooltipAnimationRef.current = null;
          });
        } else {
          // Bei Bar Chart bleibt der letzte ausgewählte Balken sichtbar
        }
      },
    })
  ).current;

  // FIX: GHOST DOT & LINEAR PRECISION - Funktion zur Erstellung eines Paths
  // High-Density (curvature=1000): Gerade Linien zwischen Punkten (100% Deckungsgleichheit)
  // Low-Density (curvature=4): Sanfte Catmull-Rom Kurven für Optik
  const createSmoothPath = (data: number[], width: number, height: number, maxVal: number, curvature: number, useCurved: boolean): string => {
    const points = data.map((value, index) => {
      const x = (index / (data.length - 1)) * width;
      const y = height - (value / maxVal) * height; // Y-Achse: 0 unten, max oben - MATHEMATISCH KORREKT
      return { x, y };
    });

    if (points.length < 2) return '';

    // FIX: LINEAR PRECISION - Bei High-Density: Gerade Linien (curved=false)
    // Das garantiert 100% Deckungsgleichheit zwischen Linie und Pointer
    if (!useCurved || curvature >= 1000) {
      // Gerade Linien zwischen Punkten (lineare Segmente)
      // Bei vielen Datenpunkten sieht das Auge trotzdem eine Kurve, aber technisch ist es linear
      let path = `M ${points[0].x} ${points[0].y}`;
      for (let i = 1; i < points.length; i++) {
        path += ` L ${points[i].x} ${points[i].y}`;
      }
      return path;
    }

    // Für Low-Density: Sanfte Catmull-Rom Kurven (curved=true)
    let path = `M ${points[0].x} ${points[0].y}`;

    for (let i = 0; i < points.length - 1; i++) {
      const p0 = i > 0 ? points[i - 1] : points[i];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = i < points.length - 2 ? points[i + 2] : points[i + 1];

      // Catmull-Rom zu Cubic Bezier Konvertierung mit dynamischer Curvature
      const cp1x = p1.x + (p2.x - p0.x) / curvature;
      const cp1y = p1.y + (p2.y - p0.y) / curvature;
      const cp2x = p2.x - (p3.x - p1.x) / curvature;
      const cp2y = p2.y - (p3.y - p1.y) / curvature;

      path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
    }

    return path;
  };

  // FIX: LINEAR PRECISION - Berechne Y-Position exakt auf der Linie
  // Bei High-Density (curved=false): Lineare Interpolation zwischen zwei Punkten
  // Bei Low-Density (curved=true): Bezier-Kurven Interpolation
  const getYPositionOnCurve = (x: number, data: number[], width: number, height: number, maxVal: number, curvature: number, useCurved: boolean): number => {
    if (data.length < 2) return height;
    
    // Clamp x auf gültigen Bereich
    const clampedX = Math.max(0, Math.min(x, width));
    
    // Finde das Segment, in dem x liegt
    const pointWidth = width / (data.length - 1);
    const exactIndex = clampedX / pointWidth;
    const segmentIndex = Math.floor(exactIndex);
    
    // Edge Cases: Am Anfang oder Ende
    if (segmentIndex >= data.length - 1) {
      const lastValue = data[data.length - 1];
      return height - (lastValue / maxVal) * height;
    }
    
    if (segmentIndex < 0) {
      const firstValue = data[0];
      return height - (firstValue / maxVal) * height;
    }
    
    // FIX: LINEAR PRECISION - Bei High-Density: Lineare Interpolation (curved=false)
    // Das garantiert 100% Deckungsgleichheit zwischen Linie und Pointer
    if (!useCurved || curvature >= 1000) {
      // Lineare Interpolation zwischen zwei Punkten
      const index1 = segmentIndex;
      const index2 = Math.min(segmentIndex + 1, data.length - 1);
      
      const x1 = (index1 / (data.length - 1)) * width;
      const x2 = (index2 / (data.length - 1)) * width;
      const y1 = height - (data[index1] / maxVal) * height;
      const y2 = height - (data[index2] / maxVal) * height;
      
      // Lineare Interpolation: y = y1 + (y2 - y1) * ((x - x1) / (x2 - x1))
      if (x2 === x1) return y1;
      const fraction = (clampedX - x1) / (x2 - x1);
      const y = y1 + (y2 - y1) * fraction;
      
      return Math.max(0, Math.min(height, y));
    }
    
    // Für Low-Density: Bezier-Kurven Interpolation (curved=true)
    const p0Index = segmentIndex > 0 ? segmentIndex - 1 : 0;
    const p1Index = segmentIndex;
    const p2Index = segmentIndex + 1;
    const p3Index = segmentIndex + 2 < data.length ? segmentIndex + 2 : segmentIndex + 1;
    
    // Berechne Punkt-Koordinaten (mathematisch korrekt skaliert)
    const points = [
      { x: (p0Index / (data.length - 1)) * width, y: height - (data[p0Index] / maxVal) * height },
      { x: (p1Index / (data.length - 1)) * width, y: height - (data[p1Index] / maxVal) * height },
      { x: (p2Index / (data.length - 1)) * width, y: height - (data[p2Index] / maxVal) * height },
      { x: (p3Index / (data.length - 1)) * width, y: height - (data[p3Index] / maxVal) * height },
    ];
    
    // Catmull-Rom zu Cubic Bezier Kontrollpunkte mit dynamischer Curvature
    const cp1x = points[1].x + (points[2].x - points[0].x) / curvature;
    const cp1y = points[1].y + (points[2].y - points[0].y) / curvature;
    const cp2x = points[2].x - (points[3].x - points[1].x) / curvature;
    const cp2y = points[2].y - (points[3].y - points[1].y) / curvature;
    
    // Finde t (0-1) für diesen x-Wert im Bezier-Segment
    let t = (clampedX - points[1].x) / (points[2].x - points[1].x);
    t = Math.max(0, Math.min(1, t));
    
    // Iterative Verfeinerung für präzise t-Bestimmung (Newton-Raphson)
    for (let i = 0; i < 8; i++) {
      const mt = 1 - t;
      const mt2 = mt * mt;
      const mt3 = mt2 * mt;
      const t2 = t * t;
      const t3 = t2 * t;
      
      // Berechne X(t) auf der Bezier-Kurve
      const bezierX = mt3 * points[1].x + 
                      3 * mt2 * t * cp1x + 
                      3 * mt * t2 * cp2x + 
                      t3 * points[2].x;
      
      // Berechne Ableitung dX/dt für Newton-Raphson
      const dXdt = 3 * mt2 * (cp1x - points[1].x) + 
                    6 * mt * t * (cp2x - cp1x) + 
                    3 * t2 * (points[2].x - cp2x);
      
      // Wenn Ableitung zu klein, stoppe
      if (Math.abs(dXdt) < 0.0001) break;
      
      // Newton-Raphson Schritt
      const error = bezierX - clampedX;
      const deltaT = error / dXdt;
      t = t - deltaT;
      t = Math.max(0, Math.min(1, t));
      
      // Wenn Fehler klein genug, stoppe
      if (Math.abs(error) < 0.01) break;
    }
    
    // Finale Y-Berechnung auf der Bezier-Kurve mit gefundenem t
    const mt = 1 - t;
    const mt2 = mt * mt;
    const mt3 = mt2 * mt;
    const t2 = t * t;
    const t3 = t2 * t;
    
    const y = mt3 * points[1].y + 
              3 * mt2 * t * cp1y + 
              3 * mt * t2 * cp2y + 
              t3 * points[2].y;
    
    // Sicherstellen, dass Y im gültigen Bereich liegt
    return Math.max(0, Math.min(height, y));
  };

  // Area Path (schließt den Pfad nach unten für Gradient-Fill)
  const createAreaPath = (data: number[], width: number, height: number, maxVal: number, curvature: number, useCurved: boolean): string => {
    const linePath = createSmoothPath(data, width, height, maxVal, curvature, useCurved);
    const lastX = ((data.length - 1) / (data.length - 1)) * width;
    return `${linePath} L ${lastX} ${height} L 0 ${height} Z`;
  };


  return (
    <>
      <StatusBar barStyle="light" />
      <View style={styles.container}>
        <SafeAreaView style={styles.safeArea}>
          <ScrollView 
            style={styles.scrollView}
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Große Hauptzahl oben */}
            <View style={styles.mainCounterContainer}>
              <Text style={styles.mainCounter}>1280</Text>
              <View style={styles.percentageContainer}>
                <Text style={styles.percentageSymbol}>↑</Text>
                <Text style={styles.percentageValue}>7,9%</Text>
                <Text style={styles.percentageLabel}>USD</Text>
              </View>
            </View>

            {/* Chart Section */}
            <View style={styles.chartSection}>
              {/* Toggle Button oben rechts */}
              <View style={styles.chartHeader}>
                <View style={styles.toggleContainer}>
                  <TouchableOpacity
                    style={[
                      styles.toggleButton,
                      chartMode === 'smooth' && styles.toggleButtonActive,
                    ]}
                    onPress={() => {
                      // HIGH DENSITY & NO HAPTICS - Keine Vibration
                      animateChartTransition('smooth');
                      setChartMode('smooth');
                      setSelectedIndex(null);
                      setTouchPosition(null);
                    }}
                  >
                    <Feather
                      name="activity"
                      size={18}
                      color={chartMode === 'smooth' ? '#FFFFFF' : '#666666'}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.toggleButton,
                      chartMode === 'bars' && styles.toggleButtonActive,
                    ]}
                    onPress={() => {
                      // HIGH DENSITY & NO HAPTICS - Keine Vibration
                      animateChartTransition('bars');
                      setChartMode('bars');
                      setSelectedIndex(null);
                      setTouchPosition(null);
                    }}
                  >
                    <Feather
                      name="bar-chart-2"
                      size={18}
                      color={chartMode === 'bars' ? '#FFFFFF' : '#666666'}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Chart Wrapper - Column Layout für Chart + X-Achse */}
              <View style={styles.chartWrapperContainer}>
                {/* Chart Container - Row Layout für Y-Achse + Chart */}
                <View style={styles.chartContainer}>
                  {/* Y-Achse Labels - Dynamisch basierend auf yAxisMaxValue (GESETZ 1: Mathematische Wahrheit) */}
                  <View style={styles.yAxisContainer}>
                    <Text style={styles.yAxisLabel}>
                      {yAxisMaxValue >= 1000 ? `${Math.round(yAxisMaxValue / 1000)}k` : yAxisMaxValue}
                    </Text>
                    <Text style={styles.yAxisLabel}>
                      {yAxisMaxValue >= 1000 ? `${Math.round(yAxisMaxValue / 2 / 1000)}k` : Math.round(yAxisMaxValue / 2)}
                    </Text>
                    <Text style={styles.yAxisLabel}>0</Text>
                  </View>

                  {/* Chart Area */}
                  <View style={styles.chartArea}>
                    {/* Chart Container mit Cross-Fade Animation */}
                    <Animated.View 
                      key={selectedFilter}
                      style={[
                        styles.chartWrapper,
                        { opacity: chartOpacity }
                      ]}
                    >
                      {chartMode === 'smooth' ? (
                        <>
                          <InteractiveLineChart
                            data={chartDataPoints}
                            width={chartWidth}
                            height={chartHeight}
                            yAxisMax={yAxisMaxValue}
                            onValueChange={(value, date) => {
                              setCurrentValue(value);
                              setCurrentDate(date);
                            }}
                          />
                        </>
                      ) : (
                        <InteractiveBarChart
                          data={barChartDataPoints}
                          width={chartWidth}
                          height={chartHeight}
                          yAxisMax={yAxisMaxValue}
                          onValueChange={(value, date, index) => {
                            setCurrentValue(value);
                            setCurrentDate(date);
                            setSelectedIndex(index);
                          }}
                        />
                      )}
                      
                      {/* Tooltip für beide Chart-Modi */}
                      {currentValue !== null && (
                        <View style={styles.tooltipMinimal}>
                          <Text style={styles.tooltipTextMinimal}>
                            {Math.round(currentValue)}
                          </Text>
                        </View>
                      )}
                    </Animated.View>
                  </View>
                </View>

                {/* X-Achse Labels - UNTER dem Chart (außerhalb von chartContainer) */}
                <View style={styles.xAxisContainer}>
                  {xAxisLabels.map((label, index) => {
                    // Zeige nur Labels die nicht leer sind, oder alle wenn <= 7
                    if (xAxisLabels.length <= 7) {
                      return (
                        <Text key={index} style={styles.xAxisLabel}>
                          {label}
                        </Text>
                      );
                    } else {
                      // Für mehr Datenpunkte: zeige nur nicht-leere Labels
                      return label ? (
                        <Text key={index} style={styles.xAxisLabel}>
                          {label}
                        </Text>
                      ) : (
                        <Text key={index} style={styles.xAxisLabel}></Text>
                      );
                    }
                  })}
                </View>
              </View>

              {/* Filter Buttons */}
              <View style={styles.filterContainer}>
                {filters.map((filter) => (
                  <TouchableOpacity
                    key={filter}
                    style={[
                      styles.filterButton,
                      selectedFilter === filter && styles.filterButtonActive,
                    ]}
                    onPress={() => {
                      // HIGH DENSITY & NO HAPTICS - Keine Vibration
                      // LayoutAnimation für flüssige Übergänge
                      LayoutAnimation.configureNext({
                        duration: 500,
                        create: {
                          type: LayoutAnimation.Types.easeInEaseOut,
                          property: LayoutAnimation.Properties.opacity,
                        },
                        update: {
                          type: LayoutAnimation.Types.easeInEaseOut,
                          property: LayoutAnimation.Properties.scaleXY,
                        },
                      });
                      // Cross-Fade Animation für Chart-Datenwechsel
                      Animated.sequence([
                        Animated.timing(chartOpacity, {
                          toValue: 0.3,
                          duration: 150,
                          useNativeDriver: true,
                        }),
                        Animated.timing(chartOpacity, {
                          toValue: 1,
                          duration: 350,
                          useNativeDriver: true,
                        }),
                      ]).start();
                      setSelectedFilter(filter);
                      setSelectedIndex(null);
                      setTouchPosition(null);
                    }}
                  >
                    <Text
                      style={[
                        styles.filterButtonText,
                        selectedFilter === filter && styles.filterButtonTextActive,
                      ]}
                    >
                      {filter}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Chart Info */}
              <View style={styles.chartInfoContainer}>
                <Text style={styles.chartInfoLabel}>Tracking Chart</Text>
                <View style={styles.chartInfoDateContainer}>
                  <TouchableOpacity>
                    <Text style={styles.chartInfoArrow}>←</Text>
                  </TouchableOpacity>
                  {/* FIX: DATE-LOGIC - Dynamisches Datum basierend auf ausgewähltem Punkt oder letztem Datenpunkt */}
                  <Text style={styles.chartInfoDate}>{displayDate}</Text>
                  <TouchableOpacity>
                    <Text style={styles.chartInfoArrow}>→</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },
  safeArea: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: Platform.OS === 'ios' ? 20 : 40,
    paddingBottom: 40,
  },
  // Main Counter Styles
  mainCounterContainer: {
    alignItems: 'center',
    marginTop: 40,
    marginBottom: 20,
  },
  mainCounter: {
    fontSize: 72,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: -2,
    marginBottom: 8,
  },
  percentageContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  percentageSymbol: {
    fontSize: 16,
    color: '#FFD700',
    fontWeight: '600',
  },
  percentageValue: {
    fontSize: 18,
    fontWeight: '600',
    color: '#FFD700',
  },
  percentageLabel: {
    fontSize: 14,
    color: '#FFFFFF',
    opacity: 0.7,
    marginLeft: 4,
  },
  // Chart Section Styles
  chartSection: {
    marginHorizontal: 24,
    marginTop: 40,
  },
  chartHeader: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: 12,
  },
  toggleContainer: {
    flexDirection: 'row',
    backgroundColor: '#111111',
    borderRadius: 20,
    padding: 3,
    borderWidth: 1,
    borderColor: '#333333',
  },
  toggleButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    marginHorizontal: 2,
  },
  toggleButtonActive: {
    backgroundColor: '#1A1A1A',
  },
  chartWrapperContainer: {
    flexDirection: 'column',
    marginBottom: 24,
  },
  chartContainer: {
    flexDirection: 'row',
    marginBottom: 0, // Kein Margin mehr, da X-Achse jetzt außerhalb ist
  },
  yAxisContainer: {
    width: 40,
    justifyContent: 'space-between',
    paddingBottom: 20,
  },
  yAxisLabel: {
    fontSize: 11,
    color: '#FFFFFF',
    opacity: 0.5,
    fontWeight: '500',
  },
  chartArea: {
    flex: 1,
    position: 'relative',
  },
  chartWrapper: {
    height: 200,
    position: 'relative',
    marginBottom: 0, // Kein Margin mehr, da X-Achse jetzt außerhalb ist
  },
  chartSvg: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  chartValueContainerAbsolute: {
    position: 'absolute',
    width: 60,
    alignItems: 'center',
  },
  pulseCircle: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#FFD700',
    opacity: 0.3,
  },
  chartValue: {
    fontSize: 10,
    color: '#FFD700',
    fontWeight: '600',
    backgroundColor: '#000000',
    paddingHorizontal: 4,
    paddingVertical: 2,
    borderRadius: 4,
  },
  xAxisContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
    paddingHorizontal: 40, // Padding links für Y-Achse, damit Labels mit Chart ausgerichtet sind
    paddingRight: 48, // Padding rechts für Ausrichtung
    height: 20, // Feste Höhe, damit Labels nicht über Chart schweben
    position: 'relative', // Sicherstellen, dass es unter dem Chart ist
    top: 0, // Explizit keine negative Position
  },
  xAxisLabel: {
    fontSize: 11,
    color: '#FFFFFF',
    opacity: 0.5,
    fontWeight: '500',
  },
  // Filter Buttons Styles
  filterContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 24,
    justifyContent: 'center',
  },
  filterButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: '#1A1A1A',
    borderWidth: 1,
    borderColor: '#333333',
  },
  filterButtonActive: {
    backgroundColor: '#FFD700',
    borderColor: '#FFD700',
  },
  filterButtonText: {
    fontSize: 12,
    color: '#FFFFFF',
    opacity: 0.7,
    fontWeight: '500',
  },
  filterButtonTextActive: {
    color: '#000000',
    opacity: 1,
    fontWeight: '600',
  },
  // Chart Info Styles
  chartInfoContainer: {
    alignItems: 'center',
    marginTop: 8,
  },
  chartInfoLabel: {
    fontSize: 12,
    color: '#FFFFFF',
    opacity: 0.7,
    marginBottom: 8,
    fontWeight: '500',
  },
  chartInfoDateContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  chartInfoDate: {
    fontSize: 14,
    color: '#FFFFFF',
    fontWeight: '600',
  },
  chartInfoArrow: {
    fontSize: 16,
    color: '#FFD700',
    fontWeight: '600',
  },
  // Tooltip Styles
  tooltip: {
    position: 'absolute',
    backgroundColor: '#1A1A1A',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FFD700',
    alignItems: 'center',
    minWidth: 60,
    shadowColor: '#FFD700',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 12,
    elevation: 8,
  },
  tooltipValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFD700',
    marginBottom: 2,
  },
  tooltipLabel: {
    fontSize: 10,
    color: '#FFFFFF',
    opacity: 0.7,
  },
  // Minimalistisches Tooltip: Nur Text ohne Box
  tooltipMinimal: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tooltipTextMinimal: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    textShadowColor: '#000000',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
    letterSpacing: -0.5,
  },
});

export default App;
