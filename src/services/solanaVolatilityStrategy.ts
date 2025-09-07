import { RealBacktester } from './backtester';

interface CandleData {
    timestamp: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
}

export class SolanaVolatilityStrategy {
    private name = 'SOL Volatility Breakout';
    private atrPeriod = 14;
    private atrMultiplier = 2.5; // SOL'un yüksek volatilitesi için optimize
    private volumeThreshold = 1.8; // Volume confirmation
    private rsiPeriod = 14;
    private rsiOversold = 25; // SOL için daha agresif
    private rsiOverbought = 75;
    
    // SOL'un karakteristiğine özel optimizasyon
    private calculateATR(candles: CandleData[], period: number): number[] {
        const atr: number[] = [];
        const trueRanges: number[] = [];
        
        for (let i = 0; i < candles.length; i++) {
            if (i === 0) {
                trueRanges.push(candles[i].high - candles[i].low);
            } else {
                const tr1 = candles[i].high - candles[i].low;
                const tr2 = Math.abs(candles[i].high - candles[i - 1].close);
                const tr3 = Math.abs(candles[i].low - candles[i - 1].close);
                trueRanges.push(Math.max(tr1, tr2, tr3));
            }
            
            if (i < period - 1) {
                atr.push(NaN);
            } else {
                const avgTR = trueRanges.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0) / period;
                atr.push(avgTR);
            }
        }
        return atr;
    }
    
    private calculateVolatilityScore(candles: CandleData[], index: number): number {
        if (index < 20) return 0;
        
        // Son 20 mum için volatilite analizi
        const recent = candles.slice(index - 19, index + 1);
        const ranges = recent.map(c => (c.high - c.low) / c.close * 100);
        const avgRange = ranges.reduce((a, b) => a + b, 0) / ranges.length;
        
        // SOL için volatilite skorlama (>3% günlük range normal)
        if (avgRange > 5) return 100; // Çok yüksek volatilite
        if (avgRange > 3.5) return 80; // Yüksek volatilite
        if (avgRange > 2.5) return 60; // Orta volatilite
        return 20; // Düşük volatilite
    }
    
    analyzeSignal(candles: CandleData[], index: number): 'BUY' | 'SELL' | 'HOLD' {
        if (index < Math.max(this.atrPeriod, this.rsiPeriod, 20)) return 'HOLD';
        
        const closePrices = candles.slice(0, index + 1).map(c => c.close);
        const atr = this.calculateATR(candles, this.atrPeriod);
        const rsi = RealBacktester.calculateRSI(closePrices, this.rsiPeriod);
        
        const currentCandle = candles[index];
        const prevCandle = candles[index - 1];
        const currentATR = atr[index];
        const currentRSI = rsi[index];
        
        if (isNaN(currentATR) || isNaN(currentRSI)) return 'HOLD';
        
        // Volatilite skoru
        const volatilityScore = this.calculateVolatilityScore(candles, index);
        if (volatilityScore < 40) return 'HOLD'; // Düşük volatilitede trade etme
        
        // Volume confirmation
        const avgVolume = candles.slice(Math.max(0, index - 20), index)
            .reduce((sum, c) => sum + c.volume, 0) / Math.min(20, index);
        const volumeConfirmation = currentCandle.volume > avgVolume * this.volumeThreshold;
        
        // ATR breakout sinyali
        const atrBreakout = currentATR * this.atrMultiplier;
        const priceChange = Math.abs(currentCandle.close - prevCandle.close);
        
        // SOL'un trend momentumu
        const sma5 = closePrices.slice(-5).reduce((a, b) => a + b, 0) / 5;
        const sma20 = closePrices.slice(-20).reduce((a, b) => a + b, 0) / 20;
        const trendBullish = sma5 > sma20;
        
        // BUY sinyali: Yukarı breakout + volume + RSI oversold recovery
        if (priceChange > atrBreakout && 
            currentCandle.close > prevCandle.close &&
            volumeConfirmation &&
            currentRSI > this.rsiOversold && 
            currentRSI < 65 &&
            trendBullish) {
            return 'BUY';
        }
        
        // SELL sinyali: Aşağı breakout + volume + RSI overbought
        if (priceChange > atrBreakout && 
            currentCandle.close < prevCandle.close &&
            volumeConfirmation &&
            currentRSI < this.rsiOverbought && 
            currentRSI > 35 &&
            !trendBullish) {
            return 'SELL';
        }
        
        return 'HOLD';
    }
    
    async runBacktest(historicalData: CandleData[]) {
        const backtester = new RealBacktester();
        
        console.log(`🚀 Running SOL-optimized backtest for ${this.name}...`);
        console.log(`⚡ ATR Period: ${this.atrPeriod}, Multiplier: ${this.atrMultiplier}`);
        console.log(`📊 RSI: ${this.rsiPeriod} (${this.rsiOversold}-${this.rsiOverbought})`);
        console.log(`🔊 Volume Threshold: ${this.volumeThreshold}x`);
        
        return await backtester.backtestStrategy(
            this.name,
            historicalData,
            this.analyzeSignal.bind(this)
        );
    }
    
    generateSignal(currentCandles: CandleData[]): {
        signal: 'BUY' | 'SELL' | 'HOLD';
        confidence: number;
        reason: string;
        indicators: any;
    } {
        if (currentCandles.length < Math.max(this.atrPeriod, this.rsiPeriod, 20)) {
            return {
                signal: 'HOLD',
                confidence: 0,
                reason: 'Insufficient data for SOL volatility analysis',
                indicators: {}
            };
        }
        
        const index = currentCandles.length - 1;
        const signal = this.analyzeSignal(currentCandles, index);
        
        const closePrices = currentCandles.map(c => c.close);
        const atr = this.calculateATR(currentCandles, this.atrPeriod);
        const rsi = RealBacktester.calculateRSI(closePrices, this.rsiPeriod);
        
        const currentATR = atr[index];
        const currentRSI = rsi[index];
        const volatilityScore = this.calculateVolatilityScore(currentCandles, index);
        
        let confidence = 50;
        let reason = '';
        
        // Volatilite bazlı confidence
        confidence += Math.min(volatilityScore * 0.3, 25);
        
        // ATR bazlı confidence
        if (currentATR) {
            const atrRatio = currentATR / currentCandles[index].close * 100;
            if (atrRatio > 4) confidence += 20; // Yüksek ATR = yüksek güven
        }
        
        // RSI confirmation
        if (signal === 'BUY' && currentRSI < 50) confidence += 15;
        if (signal === 'SELL' && currentRSI > 50) confidence += 15;
        
        // Volume confirmation
        const avgVolume = currentCandles.slice(Math.max(0, index - 20), index)
            .reduce((sum, c) => sum + c.volume, 0) / Math.min(20, index);
        if (currentCandles[index].volume > avgVolume * this.volumeThreshold) {
            confidence += 15;
        }
        
        confidence = Math.min(confidence, 95);
        
        if (signal === 'BUY') {
            reason = `SOL Volatility BUY: ATR breakout ${currentATR?.toFixed(3)}, RSI: ${currentRSI?.toFixed(1)}, Volatility: ${volatilityScore}%`;
        } else if (signal === 'SELL') {
            reason = `SOL Volatility SELL: ATR breakout ${currentATR?.toFixed(3)}, RSI: ${currentRSI?.toFixed(1)}, Volatility: ${volatilityScore}%`;
        } else {
            reason = `SOL analysis: ATR: ${currentATR?.toFixed(3)}, RSI: ${currentRSI?.toFixed(1)}, Volatility: ${volatilityScore}% (waiting for setup)`;
        }
        
        return {
            signal,
            confidence,
            reason,
            indicators: {
                atr: currentATR,
                rsi: currentRSI,
                volatilityScore,
                volume: currentCandles[index].volume,
                avgVolume: avgVolume,
                volumeRatio: currentCandles[index].volume / avgVolume
            }
        };
    }
}