import { Candlestick, TradingSignal } from '../types/trading';
import { TechnicalIndicators } from '../indicators/technicalIndicators';
import { TRADING_CONFIG } from '../config/constants';

interface TimeframeAnalysis {
  interval: string;
  trend: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  strength: number;
  rsi: number;
  macd: any;
  ma50: number;
  ma200: number;
  ichimoku: any;
  reasons: string[];
}

export class MultiTimeframeSignalGenerator {
  private candleData: { [key: string]: Candlestick[] } = {
    '1m': [],
    '15m': []
  };
  private maxCandles = 500;

  addCandle(interval: string, candle: Candlestick): void {
    if (!this.candleData[interval]) {
      this.candleData[interval] = [];
    }
    
    this.candleData[interval].push(candle);
    if (this.candleData[interval].length > this.maxCandles) {
      this.candleData[interval].shift();
    }
  }

  generateMultiTimeframeSignal(): TradingSignal | null {
    // Her iki timeframe için yeterli veri olmalı
    if (this.candleData['1m'].length < 200 || this.candleData['15m'].length < 50) {
      return null;
    }

    // Her timeframe için ayrı analiz yap
    const m1Analysis = this.analyzeTimeframe('1m');
    const m15Analysis = this.analyzeTimeframe('15m');

    if (!m1Analysis || !m15Analysis) return null;

    // Multi-timeframe karar algoritması
    const signal = this.combineTimeframeSignals(m1Analysis, m15Analysis);
    
    //console.log(`\n🔍 MULTI-TIMEFRAME ANALİZ:
    //📊 1m Trend: ${m1Analysis.trend} (${m1Analysis.strength})
    //📊 15m Trend: ${m15Analysis.trend} (${m15Analysis.strength})
    //🎯 Sonuç: ${signal.type} (Güç: ${signal.strength})
    //`);

    return signal;
  }

  private analyzeTimeframe(interval: string): TimeframeAnalysis | null {
    const candles = this.candleData[interval];
    if (!candles || candles.length < 50) return null;

    const closes = candles.map(c => c.close);
    const highs = candles.map(c => c.high);
    const lows = candles.map(c => c.low);
    const volumes = candles.map(c => c.volume);

    // Teknik indikatörler
    const rsi = TechnicalIndicators.calculateRSI(closes, interval === '1m' ? 14 : 21);
    const macd = TechnicalIndicators.calculateMACD(
      closes, 
      interval === '1m' ? 12 : 21, 
      interval === '1m' ? 26 : 55, 
      interval === '1m' ? 9 : 13
    );
    const sma50 = TechnicalIndicators.calculateSMA(closes, interval === '1m' ? 50 : 20);
    const sma200 = TechnicalIndicators.calculateSMA(closes, interval === '1m' ? 200 : 50);
    const ichimoku = TechnicalIndicators.calculateIchimoku(highs, lows, closes);

    const currentPrice = closes[closes.length - 1];
    const currentRSI = rsi[rsi.length - 1];
    const currentMACD = macd.macd[macd.macd.length - 1];
    const currentSignal = macd.signal[macd.signal.length - 1];
    const currentSMA50 = sma50[sma50.length - 1];
    const currentSMA200 = sma200[sma200.length - 1];

    // Ichimoku değerleri
    const currentTenkan = ichimoku.tenkanSen[ichimoku.tenkanSen.length - 1];
    const currentKijun = ichimoku.kijunSen[ichimoku.kijunSen.length - 1];
    const currentSenkouA = ichimoku.senkouSpanA[ichimoku.senkouSpanA.length - 1];
    const currentSenkouB = ichimoku.senkouSpanB[ichimoku.senkouSpanB.length - 1];

    const cloudTop = Math.max(currentSenkouA, currentSenkouB);
    const cloudBottom = Math.min(currentSenkouA, currentSenkouB);

    let strength = 0;
    const reasons: string[] = [];

    // Timeframe'e göre farklı ağırlıklar
    const multiplier = interval === '15m' ? 2 : 1; // 15m daha güçlü

    // Trend Analizi
    if (interval === '15m') {
      // 15m: Uzun vadeli trend belirleme
      if (currentPrice > cloudTop && currentTenkan > currentKijun && currentSMA50 > currentSMA200) {
        strength += 4 * multiplier;
        reasons.push(`🔥 ${interval} GÜÇLÜ YUKSELIŞ TRENDI`);
      } else if (currentPrice < cloudBottom && currentTenkan < currentKijun && currentSMA50 < currentSMA200) {
        strength -= 4 * multiplier;
        reasons.push(`🔥 ${interval} GÜÇLÜ DÜŞÜŞ TRENDI`);
      }

      // 15m için momentum analizi
      if (currentRSI > 60 && currentRSI < 80 && currentMACD > currentSignal) {
        strength += 2 * multiplier;
        reasons.push(`📈 ${interval} Güçlü momentum`);
      } else if (currentRSI < 40 && currentRSI > 20 && currentMACD < currentSignal) {
        strength -= 2 * multiplier;
        reasons.push(`📉 ${interval} Zayıf momentum`);
      }

    } else {
      // 1m: Entry/Exit timing
      const prevMACD = macd.macd[macd.macd.length - 2];
      const prevSignal = macd.signal[macd.signal.length - 2];

      // MACD cross sinyalleri
      if (prevMACD <= prevSignal && currentMACD > currentSignal) {
        strength += 3;
        reasons.push(`⚡ ${interval} MACD Golden Cross`);
      } else if (prevMACD >= prevSignal && currentMACD < currentSignal) {
        strength -= 3;
        reasons.push(`⚡ ${interval} MACD Death Cross`);
      }

      // RSI timing
      if (currentRSI < 30) {
        strength += 2;
        reasons.push(`💪 ${interval} RSI oversold (${currentRSI.toFixed(1)})`);
      } else if (currentRSI > 70) {
        strength -= 2;
        reasons.push(`💪 ${interval} RSI overbought (${currentRSI.toFixed(1)})`);
      }

      // Kısa vadeli momentum
      const recentCandles = candles.slice(-5);
      const upCandles = recentCandles.filter(c => c.close > c.open).length;
      if (upCandles >= 4) {
        strength += 1;
        reasons.push(`🕯️ ${interval} 5 mumun 4'ü yeşil`);
      } else if (upCandles <= 1) {
        strength -= 1;
        reasons.push(`🕯️ ${interval} 5 mumun 4'ü kırmızı`);
      }
    }

    // Trend belirleme
    let trend: 'BULLISH' | 'BEARISH' | 'NEUTRAL' = 'NEUTRAL';
    if (strength > 3) {
      trend = 'BULLISH';
    } else if (strength < -3) {
      trend = 'BEARISH';
    }

    return {
      interval,
      trend,
      strength,
      rsi: currentRSI,
      macd: { macd: currentMACD, signal: currentSignal },
      ma50: currentSMA50,
      ma200: currentSMA200,
      ichimoku: { tenkan: currentTenkan, kijun: currentKijun },
      reasons
    };
  }

  private combineTimeframeSignals(m1: TimeframeAnalysis, m15: TimeframeAnalysis): TradingSignal {
    const currentPrice = this.candleData['1m'][this.candleData['1m'].length - 1].close;
    
    let finalStrength = 0;
    let finalReasons: string[] = [];
    let signalType: 'BUY' | 'SELL' | 'HOLD' = 'HOLD';

    // Timeframe uyumu kontrol et
    //console.log(`\n🔍 TIMEFRAME UYUMU:
    //📊 15m trend: ${m15.trend} (${m15.strength})
    //📊 1m trend: ${m1.trend} (${m1.strength})`);

    // Ana strateji: 15m trend + 1m timing
    if (m15.trend === 'BULLISH') {
      finalReasons.push('🎯 15m YÜKSELIŞ trendi teyidi');
      
      if (m1.trend === 'BULLISH' || m1.strength > 2) {
        // Her iki timeframe yükselişte
        finalStrength = Math.min(15, m15.strength + m1.strength);
        finalReasons.push('⚡ 1m giriş sinyali pozitif');
        finalReasons = [...finalReasons, ...m1.reasons.slice(0, 2), ...m15.reasons.slice(0, 1)];
        
        if (finalStrength >= 8) {
          signalType = 'BUY';
        }
        
      } else if (m1.trend === 'NEUTRAL' && m1.strength > -2) {
        // 15m yükselişte, 1m nötr - bekle
        finalStrength = m15.strength * 0.5;
        finalReasons.push('⏳ 1m belirsiz - bekleme modunda');
        
      } else {
        // 15m yükselişte ama 1m düşüşte - çelişki
        finalStrength = (m15.strength + m1.strength) * 0.3;
        finalReasons.push('⚠️ Timeframe çelişkisi - risk yüksek');
      }
      
    } else if (m15.trend === 'BEARISH') {
      finalReasons.push('🎯 15m DÜŞÜŞ trendi teyidi');
      
      if (m1.trend === 'BEARISH' || m1.strength < -2) {
        // Her iki timeframe düşüşte
        finalStrength = Math.max(-15, m15.strength + m1.strength);
        finalReasons.push('⚡ 1m giriş sinyali negatif');
        finalReasons = [...finalReasons, ...m1.reasons.slice(0, 2), ...m15.reasons.slice(0, 1)];
        
        if (finalStrength <= -8) {
          signalType = 'SELL';
        }
        
      } else if (m1.trend === 'NEUTRAL' && m1.strength < 2) {
        // 15m düşüşte, 1m nötr - bekle  
        finalStrength = m15.strength * 0.5;
        finalReasons.push('⏳ 1m belirsiz - bekleme modunda');
        
      } else {
        // 15m düşüşte ama 1m yükselişte - çelişki
        finalStrength = (m15.strength + m1.strength) * 0.3;
        finalReasons.push('⚠️ Timeframe çelişkisi - risk yüksek');
      }
      
    } else {
      // 15m nötr - sadece güçlü 1m sinyalleri al
      if (Math.abs(m1.strength) >= 4) {
        finalStrength = m1.strength * 0.7;
        finalReasons.push('📊 15m nötr, güçlü 1m sinyali');
        finalReasons = [...finalReasons, ...m1.reasons.slice(0, 3)];
        
        if (finalStrength >= 5) {
          signalType = 'BUY';
        } else if (finalStrength <= -5) {
          signalType = 'SELL';
        }
      } else {
        finalStrength = 0;
        finalReasons.push('😴 Her iki timeframe belirsiz - bekle');
      }
    }

    return {
      type: signalType,
      strength: Math.round(finalStrength * 10) / 10,
      price: currentPrice,
      timestamp: Date.now(),
      indicators: {
        rsi: m1.rsi,
        macd: m1.macd,
        ma50: m1.ma50,
        ma200: m1.ma200,
        volume: 0 // Will be filled by server
      },
      reasons: finalReasons.slice(0, 5) // Max 5 reason
    };
  }
}