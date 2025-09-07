import { Candlestick, TradingSignal } from '../types/trading';
import { TechnicalIndicators } from '../indicators/technicalIndicators';
import { TRADING_CONFIG, SIGNAL_STRENGTH } from '../config/constants';

export class SignalGenerator {
  private candles: Candlestick[] = [];
  private maxCandles = 500;

  addCandle(candle: Candlestick): void {
    this.candles.push(candle);
    if (this.candles.length > this.maxCandles) {
      this.candles.shift();
    }
  }

  generateSignal(): TradingSignal | null {
    if (this.candles.length < 200) {
      return null;
    }

    const closes = this.candles.map(c => c.close);
    const highs = this.candles.map(c => c.high);
    const lows = this.candles.map(c => c.low);
    const volumes = this.candles.map(c => c.volume);
    
    const rsi = TechnicalIndicators.calculateRSI(closes, TRADING_CONFIG.RSI_PERIOD);
    const macd = TechnicalIndicators.calculateMACD(closes, TRADING_CONFIG.MACD_FAST, TRADING_CONFIG.MACD_SLOW, TRADING_CONFIG.MACD_SIGNAL);
    const sma50 = TechnicalIndicators.calculateSMA(closes, TRADING_CONFIG.MA_SHORT);
    const sma200 = TechnicalIndicators.calculateSMA(closes, TRADING_CONFIG.MA_LONG);
    const bollinger = TechnicalIndicators.calculateBollingerBands(closes, 20, 2);
    const stochastic = TechnicalIndicators.calculateStochastic(highs, lows, closes, 14);
    const ichimoku = TechnicalIndicators.calculateIchimoku(highs, lows, closes);
    
    const currentPrice = closes[closes.length - 1];
    const currentRSI = rsi[rsi.length - 1];
    const currentMACD = macd.macd[macd.macd.length - 1];
    const currentSignal = macd.signal[macd.signal.length - 1];
    const currentHistogram = macd.histogram[macd.histogram.length - 1];
    const currentSMA50 = sma50[sma50.length - 1];
    const currentSMA200 = sma200[sma200.length - 1];
    const currentBollingerUpper = bollinger.upper[bollinger.upper.length - 1];
    const currentBollingerLower = bollinger.lower[bollinger.lower.length - 1];
    const currentStochasticK = stochastic.k[stochastic.k.length - 1];
    
    const avgVolume = volumes.slice(-20).reduce((a, b) => a + b, 0) / 20;
    const currentVolume = volumes[volumes.length - 1];
    const volumeRatio = currentVolume / avgVolume;
    
    // Ichimoku values
    const currentTenkan = ichimoku.tenkanSen[ichimoku.tenkanSen.length - 1];
    const currentKijun = ichimoku.kijunSen[ichimoku.kijunSen.length - 1];
    const currentSenkouA = ichimoku.senkouSpanA[ichimoku.senkouSpanA.length - 1 - 26] || ichimoku.senkouSpanA[ichimoku.senkouSpanA.length - 1] || 0;
    const currentSenkouB = ichimoku.senkouSpanB[ichimoku.senkouSpanB.length - 1 - 26] || ichimoku.senkouSpanB[ichimoku.senkouSpanB.length - 1] || 0;
    const currentChikou = ichimoku.chikouSpan[ichimoku.chikouSpan.length - 1];
    
    // Cloud status - Kritik Ichimoku analizi
    const cloudTop = Math.max(currentSenkouA, currentSenkouB);
    const cloudBottom = Math.min(currentSenkouA, currentSenkouB);
    const priceAboveCloud = currentPrice > cloudTop;
    const priceBelowCloud = currentPrice < cloudBottom;
    const priceInCloud = !priceAboveCloud && !priceBelowCloud;
    
    let signalStrength = 0;
    const reasons: string[] = [];
    
    // Ichimoku MAJOR SIGNALS - En güçlü sinyaller
    if (currentTenkan > currentKijun && priceAboveCloud && currentPrice > currentTenkan) {
      signalStrength += 4;
      reasons.push('🔥 Ichimoku GÜÇLÜ YUKSELIŞ: Fiyat cloud üstünde, Tenkan>Kijun');
    } else if (currentTenkan < currentKijun && priceBelowCloud && currentPrice < currentTenkan) {
      signalStrength -= 4;
      reasons.push('🔥 Ichimoku GÜÇLÜ DÜŞÜŞ: Fiyat cloud altında, Tenkan<Kijun');
    }
    
    // Tenkan-Kijun crossover (çok güçlü sinyal)
    const prevTenkan = ichimoku.tenkanSen[ichimoku.tenkanSen.length - 2];
    const prevKijun = ichimoku.kijunSen[ichimoku.kijunSen.length - 2];
    if (prevTenkan <= prevKijun && currentTenkan > currentKijun && priceAboveCloud) {
      signalStrength += 5;
      reasons.push('⚡ Ichimoku TK Cross YUKARI + Cloud üstü');
    } else if (prevTenkan >= prevKijun && currentTenkan < currentKijun && priceBelowCloud) {
      signalStrength -= 5;
      reasons.push('⚡ Ichimoku TK Cross AŞAĞI + Cloud altı');
    }
    
    // Cloud breakout/breakdown
    if (currentPrice > cloudTop && closes[closes.length - 2] <= cloudTop) {
      signalStrength += 3;
      reasons.push('💥 Ichimoku Cloud BREAKOUT (Bulut kırılımı YUKARI)');
    } else if (currentPrice < cloudBottom && closes[closes.length - 2] >= cloudBottom) {
      signalStrength -= 3;
      reasons.push('💥 Ichimoku Cloud BREAKDOWN (Bulut kırılımı AŞAĞI)');
    }
    
    // Price in cloud = sadece zayıflatı, engelleme
    if (priceInCloud && Math.abs(signalStrength) < 3) {
      signalStrength = signalStrength * 0.7; // Cloud içindeki ZAYIF sinyalleri zayıflatı
      reasons.push('⚠️ Fiyat Ichimoku Cloud içinde (hafif belirsizlik)');
    }
    
    // RSI - aşırı durumlar ve orta seviyeler
    if (currentRSI < 25) {
      signalStrength += priceAboveCloud ? 2.5 : 1.5; // Cloud üstündeyse daha güçlü
      reasons.push(`💪 RSI aşırı satım (${currentRSI.toFixed(2)}) - AL fırsatı`);
    } else if (currentRSI > 75) {
      signalStrength -= priceBelowCloud ? 2.5 : 1.5; // Cloud altındaysa daha güçlü
      reasons.push(`💪 RSI aşırı alım (${currentRSI.toFixed(2)}) - SAT fırsatı`);
    } else if (currentRSI > 55 && currentRSI < 65 && priceAboveCloud) {
      signalStrength += 1;
      reasons.push(`📊 RSI sağlıklı seviyede (${currentRSI.toFixed(2)}) + Cloud üstü`);
    }
    
    // MACD - cross sinyalleri ve momentum
    const prevMACD = macd.macd[macd.macd.length - 2];
    const prevSignal = macd.signal[macd.signal.length - 2];
    
    // MACD Golden/Death Cross
    if (prevMACD <= prevSignal && currentMACD > currentSignal) {
      signalStrength += priceAboveCloud && currentTenkan > currentKijun ? 3 : 2;
      reasons.push('🚀 MACD Golden Cross' + (priceAboveCloud ? ' + Ichimoku conf.' : ''));
    } else if (prevMACD >= prevSignal && currentMACD < currentSignal) {
      signalStrength -= priceBelowCloud && currentTenkan < currentKijun ? 3 : 2;
      reasons.push('🚀 MACD Death Cross' + (priceBelowCloud ? ' + Ichimoku conf.' : ''));
    }
    
    // MACD Histogram momentum
    if (currentHistogram > 0 && currentHistogram > macd.histogram[macd.histogram.length - 2]) {
      signalStrength += 1;
      reasons.push('📈 MACD momentum yükseliyor');
    } else if (currentHistogram < 0 && currentHistogram < macd.histogram[macd.histogram.length - 2]) {
      signalStrength -= 1;
      reasons.push('📉 MACD momentum düşüyor');
    }
    
    if (currentSMA50 > currentSMA200) {
      signalStrength += 1;
      reasons.push('MA50 > MA200 (Yükseliş trendi)');
    } else {
      signalStrength -= 1;
      reasons.push('MA50 < MA200 (Düşüş trendi)');
    }
    
    if (currentPrice > currentSMA50 && currentPrice > currentSMA200) {
      signalStrength += 1;
      reasons.push('Fiyat her iki MA üzerinde');
    } else if (currentPrice < currentSMA50 && currentPrice < currentSMA200) {
      signalStrength -= 1;
      reasons.push('Fiyat her iki MA altında');
    }
    
    if (currentPrice <= currentBollingerLower) {
      signalStrength += 1;
      reasons.push('Fiyat Bollinger alt bandında');
    } else if (currentPrice >= currentBollingerUpper) {
      signalStrength -= 1;
      reasons.push('Fiyat Bollinger üst bandında');
    }
    
    if (currentStochasticK < 20) {
      signalStrength += 1;
      reasons.push(`Stochastic aşırı satımda (${currentStochasticK.toFixed(2)})`);
    } else if (currentStochasticK > 80) {
      signalStrength -= 1;
      reasons.push(`Stochastic aşırı alımda (${currentStochasticK.toFixed(2)})`);
    }
    
    if (volumeRatio > TRADING_CONFIG.VOLUME_THRESHOLD) {
      reasons.push(`Yüksek hacim (${(volumeRatio * 100).toFixed(0)}% ortalama üzerinde)`);
      signalStrength = signalStrength * 1.2;
    }
    
    for (const support of TRADING_CONFIG.SUPPORT_LEVELS) {
      if (Math.abs(currentPrice - support) / currentPrice < 0.01) {
        signalStrength += 1;
        reasons.push(`Destek seviyesine yakın ($${support})`);
        break;
      }
    }
    
    for (const resistance of TRADING_CONFIG.RESISTANCE_LEVELS) {
      if (Math.abs(currentPrice - resistance) / currentPrice < 0.01) {
        signalStrength -= 1;
        reasons.push(`Direnç seviyesine yakın ($${resistance})`);
        break;
      }
    }
    
    // Çok esnek sinyal eşikleri - daha fazla sinyal üret
    let signalType: 'BUY' | 'SELL' | 'HOLD';
    if (signalStrength >= 2) {
      signalType = 'BUY';
    } else if (signalStrength <= -2) {
      signalType = 'SELL';
    } else {
      signalType = 'HOLD';
    }
    
    // Signal strength booster for better manual trading
    if (signalType !== 'HOLD') {
      // Boost strong signals even more
      if (Math.abs(signalStrength) >= 6) {
        signalStrength = signalStrength * 1.5; // 50% boost for very strong signals
      } else if (Math.abs(signalStrength) >= 4) {
        signalStrength = signalStrength * 1.3; // 30% boost for strong signals
      } else if (Math.abs(signalStrength) >= 2) {
        signalStrength = signalStrength * 1.2; // 20% boost for medium signals
      }
      
      // Add volatility boost - higher volatility = stronger signals
      if (volumeRatio > 1.5) {
        signalStrength = signalStrength * 1.2; // Volume boost
        reasons.push(`🚀 Yüksek hacim güçlendirici (${(volumeRatio * 100).toFixed(0)}%)`);
      }
      
      // Add momentum boost for multiple confluence
      if (reasons.length >= 4) {
        signalStrength = signalStrength * 1.1; // Confluence boost
        reasons.push(`💪 Çoklu gösterge konfirmasyonu (${reasons.length} sinyal)`);
      }
    }
    
    // Signal strength'i mutlak değere çevir ve minimum 3 yap for trading quality
    const finalStrength = Math.max(Math.abs(signalStrength), signalType !== 'HOLD' ? 3 : 0);
    
    return {
      type: signalType,
      strength: finalStrength,
      price: currentPrice,
      timestamp: Date.now(),
      indicators: {
        rsi: currentRSI,
        macd: {
          macd: currentMACD,
          signal: currentSignal,
          histogram: currentHistogram
        },
        ma50: currentSMA50,
        ma200: currentSMA200,
        volume: currentVolume
      },
      reasons
    };
  }

  analyzePattern(): string[] {
    const patterns: string[] = [];
    
    if (this.candles.length < 50) return patterns;
    
    const recentCandles = this.candles.slice(-10);
    const closes = recentCandles.map(c => c.close);
    
    if (this.isHammerPattern(recentCandles[recentCandles.length - 1])) {
      patterns.push('Hammer formasyonu (Potansiyel dip)');
    }
    
    if (this.isDojiPattern(recentCandles[recentCandles.length - 1])) {
      patterns.push('Doji formasyonu (Kararsızlık)');
    }
    
    if (this.isEngulfingPattern(recentCandles.slice(-2))) {
      patterns.push('Engulfing pattern tespit edildi');
    }
    
    if (this.detectTrendPattern(closes) === 'ascending') {
      patterns.push('Yükselen trend kanalı');
    } else if (this.detectTrendPattern(closes) === 'descending') {
      patterns.push('Düşen trend kanalı');
    }
    
    const support = this.findNearestSupport(closes[closes.length - 1]);
    const resistance = this.findNearestResistance(closes[closes.length - 1]);
    
    if (support) patterns.push(`En yakın destek: $${support.toFixed(2)}`);
    if (resistance) patterns.push(`En yakın direnç: $${resistance.toFixed(2)}`);
    
    return patterns;
  }

  private isHammerPattern(candle: Candlestick): boolean {
    const body = Math.abs(candle.close - candle.open);
    const lowerWick = Math.min(candle.open, candle.close) - candle.low;
    const upperWick = candle.high - Math.max(candle.open, candle.close);
    
    return lowerWick > body * 2 && upperWick < body * 0.5;
  }

  private isDojiPattern(candle: Candlestick): boolean {
    const body = Math.abs(candle.close - candle.open);
    const range = candle.high - candle.low;
    
    return body < range * 0.1;
  }

  private isEngulfingPattern(candles: Candlestick[]): boolean {
    if (candles.length < 2) return false;
    
    const [prev, current] = candles;
    const prevBullish = prev.close > prev.open;
    const currentBullish = current.close > current.open;
    
    if (prevBullish && !currentBullish) {
      return current.open > prev.close && current.close < prev.open;
    } else if (!prevBullish && currentBullish) {
      return current.close > prev.open && current.open < prev.close;
    }
    
    return false;
  }

  private detectTrendPattern(closes: number[]): 'ascending' | 'descending' | 'neutral' {
    let higherHighs = 0;
    let lowerLows = 0;
    
    for (let i = 1; i < closes.length; i++) {
      if (closes[i] > closes[i - 1]) higherHighs++;
      else if (closes[i] < closes[i - 1]) lowerLows++;
    }
    
    if (higherHighs > closes.length * 0.6) return 'ascending';
    if (lowerLows > closes.length * 0.6) return 'descending';
    return 'neutral';
  }

  private findNearestSupport(currentPrice: number): number | null {
    const supportLevels = [...TRADING_CONFIG.SUPPORT_LEVELS];
    const dynamicSupports = this.calculateDynamicSupports();
    supportLevels.push(...dynamicSupports);
    
    const belowPrice = supportLevels.filter(s => s < currentPrice);
    if (belowPrice.length === 0) return null;
    
    return Math.max(...belowPrice);
  }

  private findNearestResistance(currentPrice: number): number | null {
    const resistanceLevels = [...TRADING_CONFIG.RESISTANCE_LEVELS];
    const dynamicResistances = this.calculateDynamicResistances();
    resistanceLevels.push(...dynamicResistances);
    
    const abovePrice = resistanceLevels.filter(r => r > currentPrice);
    if (abovePrice.length === 0) return null;
    
    return Math.min(...abovePrice);
  }

  private calculateDynamicSupports(): number[] {
    if (this.candles.length < 50) return [];
    
    const recentLows = this.candles.slice(-50).map(c => c.low);
    const sorted = [...recentLows].sort((a, b) => a - b);
    
    return [sorted[0], sorted[Math.floor(sorted.length * 0.1)]];
  }

  private calculateDynamicResistances(): number[] {
    if (this.candles.length < 50) return [];
    
    const recentHighs = this.candles.slice(-50).map(c => c.high);
    const sorted = [...recentHighs].sort((a, b) => b - a);
    
    return [sorted[0], sorted[Math.floor(sorted.length * 0.1)]];
  }
}