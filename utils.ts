/**
 * Utility-Funktionen für Datenaggregation und Binning
 */

export interface DataPoint {
  date: Date;
  value: number;
}

/**
 * Konvertiert number[] und string[] zu DataPoint[]
 * Berechnet Datum basierend auf Filter-Typ und Index
 */
export function convertToDataPoints(
  values: number[],
  labels: string[],
  baseDate: Date = new Date(),
  filter?: string
): DataPoint[] {
  return values.map((value, index) => {
    const now = baseDate;
    let date = new Date(now);
    
    // Berechne Datum basierend auf Filter-Typ
    if (filter) {
      switch (filter) {
        case '1M': {
          // 60 Sekunden zurück, 1 Sekunde pro Punkt
          const secondsAgo = (values.length - 1 - index);
          date = new Date(now.getTime() - secondsAgo * 1000);
          break;
        }
        case '30M': {
          // 30 Minuten zurück, 30 Sekunden pro Punkt
          const secondsAgo = (values.length - 1 - index) * 30;
          date = new Date(now.getTime() - secondsAgo * 1000);
          break;
        }
        case '1H': {
          // 60 Minuten zurück, 1 Minute pro Punkt
          const minutesAgo = (values.length - 1 - index);
          date = new Date(now.getTime() - minutesAgo * 60 * 1000);
          break;
        }
        case '2H': {
          // 120 Minuten zurück, 2 Minuten pro Punkt
          const minutesAgo = (values.length - 1 - index) * 2;
          date = new Date(now.getTime() - minutesAgo * 60 * 1000);
          break;
        }
        case '7D': {
          // 7 Tage zurück, 1 Tag pro Punkt
          const daysAgo = (values.length - 1 - index);
          date = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
          break;
        }
        case '2W': {
          // 14 Tage zurück, 1 Tag pro Punkt
          const daysAgo = (values.length - 1 - index);
          date = new Date(now.getTime() - daysAgo * 24 * 60 * 60 * 1000);
          break;
        }
        default: {
          // Fallback: 1 Minute pro Punkt
          const minutesAgo = (values.length - 1 - index);
          date = new Date(now.getTime() - minutesAgo * 60 * 1000);
        }
      }
    } else {
      // Kein Filter: Standard-Berechnung (1 Minute pro Punkt)
      const minutesAgo = (values.length - 1 - index);
      date = new Date(now.getTime() - minutesAgo * 60 * 1000);
    }
    
    return { date, value };
  });
}

/**
 * Reduziert große Datenmengen auf eine optimale Anzahl von Balken (max 15)
 * durch Binning und Durchschnittsberechnung
 */
export function aggregateData(
  data: DataPoint[],
  targetBars: number = 15
): DataPoint[] {
  if (data.length <= targetBars) {
    return data;
  }

  const aggregated: DataPoint[] = [];
  const bucketSize = Math.ceil(data.length / targetBars);

  for (let i = 0; i < data.length; i += bucketSize) {
    const bucketEnd = Math.min(i + bucketSize, data.length);
    const bucket = data.slice(i, bucketEnd);

    // Berechne Durchschnittswert für diesen Bucket
    const sum = bucket.reduce((acc, point) => acc + point.value, 0);
    const average = sum / bucket.length;

    // Verwende das Datum vom mittleren Element im Bucket
    const middleIndex = Math.floor((i + bucketEnd) / 2);
    const middleDate = data[Math.min(middleIndex, data.length - 1)].date;

    aggregated.push({
      date: middleDate,
      value: Math.round(average),
    });
  }

  return aggregated;
}

/**
 * Optimiert Chart-Daten durch Downsampling auf eine Zielanzahl von Punkten
 * Verhindert "zittrige" Pointer-Bewegungen durch zu viele Datenpunkte
 */
export function optimizeChartData(
  rawData: number[],
  rawLabels: string[],
  targetPoints: number = 60
): { data: number[]; labels: string[] } {
  if (rawData.length <= targetPoints) {
    return { data: rawData, labels: rawLabels };
  }

  const optimizedData: number[] = [];
  const optimizedLabels: string[] = [];
  const bucketSize = Math.ceil(rawData.length / targetPoints);

  for (let i = 0; i < rawData.length; i += bucketSize) {
    const bucketEnd = Math.min(i + bucketSize, rawData.length);

    // Berechne Durchschnittswert für diesen Bucket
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
}
