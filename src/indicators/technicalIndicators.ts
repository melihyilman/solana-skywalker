import { Candlestick } from '../types/trading';

export class TechnicalIndicators {
  
  static calculateSMA(data: number[], period: number): number[] {
    const sma: number[] = [];
    for (let i = 0; i < data.length; i++) {
      if (i < period - 1) {
        sma.push(NaN);
      } else {
        const sum = data.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0);
        sma.push(sum / period);
      }
    }
    return sma;
  }

  static calculateEMA(data: number[], period: number): number[] {
    const ema: number[] = [];
    const multiplier = 2 / (period + 1);
    
    if (data.length === 0) return ema;
    
    const sma = data.slice(0, period).reduce((a, b) => a + b, 0) / period;
    ema.push(sma);
    
    for (let i = period; i < data.length; i++) {
      const emaValue = (data[i] - ema[ema.length - 1]) * multiplier + ema[ema.length - 1];
      ema.push(emaValue);
    }
    
    while (ema.length < data.length) {
      ema.unshift(NaN);
    }
    
    return ema;
  }

  static calculateRSI(data: number[], period: number = 14): number[] {
    const rsi: number[] = [];
    const gains: number[] = [];
    const losses: number[] = [];
    
    for (let i = 1; i < data.length; i++) {
      const difference = data[i] - data[i - 1];
      gains.push(difference > 0 ? difference : 0);
      losses.push(difference < 0 ? -difference : 0);
    }
    
    for (let i = 0; i < gains.length; i++) {
      if (i < period - 1) {
        rsi.push(NaN);
      } else {
        const avgGain = gains.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0) / period;
        const avgLoss = losses.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0) / period;
        
        if (avgLoss === 0) {
          rsi.push(100);
        } else {
          const rs = avgGain / avgLoss;
          rsi.push(100 - (100 / (1 + rs)));
        }
      }
    }
    
    rsi.unshift(NaN);
    return rsi;
  }

  static calculateMACD(data: number[], fastPeriod: number = 12, slowPeriod: number = 26, signalPeriod: number = 9) {
    const ema12 = this.calculateEMA(data, fastPeriod);
    const ema26 = this.calculateEMA(data, slowPeriod);
    
    const macdLine: number[] = [];
    for (let i = 0; i < data.length; i++) {
      if (isNaN(ema12[i]) || isNaN(ema26[i])) {
        macdLine.push(NaN);
      } else {
        macdLine.push(ema12[i] - ema26[i]);
      }
    }
    
    const validMacd = macdLine.filter(v => !isNaN(v));
    const signalLine = this.calculateEMA(validMacd, signalPeriod);
    
    let signalIndex = 0;
    const fullSignal: number[] = [];
    for (let i = 0; i < macdLine.length; i++) {
      if (isNaN(macdLine[i])) {
        fullSignal.push(NaN);
      } else {
        fullSignal.push(signalLine[signalIndex++] || NaN);
      }
    }
    
    const histogram: number[] = [];
    for (let i = 0; i < data.length; i++) {
      if (isNaN(macdLine[i]) || isNaN(fullSignal[i])) {
        histogram.push(NaN);
      } else {
        histogram.push(macdLine[i] - fullSignal[i]);
      }
    }
    
    return {
      macd: macdLine,
      signal: fullSignal,
      histogram
    };
  }

  static calculateBollingerBands(data: number[], period: number = 20, stdDev: number = 2) {
    const sma = this.calculateSMA(data, period);
    const upper: number[] = [];
    const lower: number[] = [];
    
    for (let i = 0; i < data.length; i++) {
      if (isNaN(sma[i])) {
        upper.push(NaN);
        lower.push(NaN);
      } else {
        const slice = data.slice(Math.max(0, i - period + 1), i + 1);
        const mean = sma[i];
        const variance = slice.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / slice.length;
        const std = Math.sqrt(variance);
        
        upper.push(mean + (stdDev * std));
        lower.push(mean - (stdDev * std));
      }
    }
    
    return {
      upper,
      middle: sma,
      lower
    };
  }

  static calculateStochastic(high: number[], low: number[], close: number[], period: number = 14) {
    const k: number[] = [];
    
    for (let i = 0; i < close.length; i++) {
      if (i < period - 1) {
        k.push(NaN);
      } else {
        const highestHigh = Math.max(...high.slice(i - period + 1, i + 1));
        const lowestLow = Math.min(...low.slice(i - period + 1, i + 1));
        const currentClose = close[i];
        
        if (highestHigh === lowestLow) {
          k.push(50);
        } else {
          k.push(((currentClose - lowestLow) / (highestHigh - lowestLow)) * 100);
        }
      }
    }
    
    const d = this.calculateSMA(k.filter(v => !isNaN(v)), 3);
    
    return { k, d };
  }

  static calculateATR(high: number[], low: number[], close: number[], period: number = 14): number[] {
    const tr: number[] = [];
    
    for (let i = 0; i < high.length; i++) {
      if (i === 0) {
        tr.push(high[i] - low[i]);
      } else {
        const highLow = high[i] - low[i];
        const highClose = Math.abs(high[i] - close[i - 1]);
        const lowClose = Math.abs(low[i] - close[i - 1]);
        tr.push(Math.max(highLow, highClose, lowClose));
      }
    }
    
    return this.calculateEMA(tr, period);
  }

  static calculateIchimoku(high: number[], low: number[], close: number[]) {
    const tenkanPeriod = 9;   // Conversion Line
    const kijunPeriod = 26;   // Base Line
    const senkouBPeriod = 52; // Leading Span B
    const displacement = 26;   // Displacement for Senkou Spans
    
    const tenkanSen: number[] = [];
    const kijunSen: number[] = [];
    const senkouSpanA: number[] = [];
    const senkouSpanB: number[] = [];
    const chikouSpan: number[] = [];
    
    // Calculate Tenkan-sen (Conversion Line) - (9-period high + 9-period low) / 2
    for (let i = 0; i < close.length; i++) {
      if (i < tenkanPeriod - 1) {
        tenkanSen.push(NaN);
      } else {
        const periodHigh = Math.max(...high.slice(i - tenkanPeriod + 1, i + 1));
        const periodLow = Math.min(...low.slice(i - tenkanPeriod + 1, i + 1));
        tenkanSen.push((periodHigh + periodLow) / 2);
      }
    }
    
    // Calculate Kijun-sen (Base Line) - (26-period high + 26-period low) / 2
    for (let i = 0; i < close.length; i++) {
      if (i < kijunPeriod - 1) {
        kijunSen.push(NaN);
      } else {
        const periodHigh = Math.max(...high.slice(i - kijunPeriod + 1, i + 1));
        const periodLow = Math.min(...low.slice(i - kijunPeriod + 1, i + 1));
        kijunSen.push((periodHigh + periodLow) / 2);
      }
    }
    
    // Calculate Senkou Span A - (Tenkan-sen + Kijun-sen) / 2, shifted 26 periods ahead
    for (let i = 0; i < close.length; i++) {
      if (isNaN(tenkanSen[i]) || isNaN(kijunSen[i])) {
        senkouSpanA.push(NaN);
      } else {
        senkouSpanA.push((tenkanSen[i] + kijunSen[i]) / 2);
      }
    }
    
    // Calculate Senkou Span B - (52-period high + 52-period low) / 2, shifted 26 periods ahead
    for (let i = 0; i < close.length; i++) {
      if (i < senkouBPeriod - 1) {
        senkouSpanB.push(NaN);
      } else {
        const periodHigh = Math.max(...high.slice(i - senkouBPeriod + 1, i + 1));
        const periodLow = Math.min(...low.slice(i - senkouBPeriod + 1, i + 1));
        senkouSpanB.push((periodHigh + periodLow) / 2);
      }
    }
    
    // Calculate Chikou Span - Current close shifted back 26 periods
    for (let i = 0; i < close.length; i++) {
      if (i >= displacement) {
        chikouSpan.push(close[i - displacement]);
      } else {
        chikouSpan.push(NaN);
      }
    }
    
    return {
      tenkanSen,      // Conversion Line (fast)
      kijunSen,       // Base Line (slow)
      senkouSpanA,    // Leading Span A (cloud edge)
      senkouSpanB,    // Leading Span B (cloud edge) 
      chikouSpan,     // Lagging Span
      displacement    // Used for cloud projection
    };
  }

  static detectSupportResistance(candles: Candlestick[], lookback: number = 20): { support: number[], resistance: number[] } {
    const support: number[] = [];
    const resistance: number[] = [];
    
    for (let i = lookback; i < candles.length; i++) {
      const slice = candles.slice(i - lookback, i);
      const lows = slice.map(c => c.low);
      const highs = slice.map(c => c.high);
      
      const minLow = Math.min(...lows);
      const maxHigh = Math.max(...highs);
      
      support.push(minLow);
      resistance.push(maxHigh);
    }
    
    return { support, resistance };
  }
}