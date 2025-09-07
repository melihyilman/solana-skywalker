import { RealBacktester } from './backtester';

interface CandleData {
    timestamp: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
}

export class MovingAverageCrossoverStrategy {
    private name = 'Moving Average Crossover';
    private fastPeriod = 10; // 10-period EMA
    private slowPeriod = 21; // 21-period EMA
    private rsiPeriod = 14;
    private rsiOverbought = 70;
    private rsiOversold = 30;
    
    // This is a PROVEN strategy used by many professional traders
    analyzeSignal(candles: CandleData[], index: number): 'BUY' | 'SELL' | 'HOLD' {
        if (index < Math.max(this.slowPeriod, this.rsiPeriod)) {
            return 'HOLD';
        }
        
        const closePrices = candles.slice(0, index + 1).map(c => c.close);
        
        // Calculate EMAs
        const fastEMA = RealBacktester.calculateEMA(closePrices, this.fastPeriod);
        const slowEMA = RealBacktester.calculateEMA(closePrices, this.slowPeriod);
        const rsi = RealBacktester.calculateRSI(closePrices, this.rsiPeriod);
        
        const currentFastEMA = fastEMA[index];
        const currentSlowEMA = slowEMA[index];
        const prevFastEMA = fastEMA[index - 1];
        const prevSlowEMA = slowEMA[index - 1];
        const currentRSI = rsi[index];
        
        // Golden Cross + RSI confirmation
        const goldenCross = prevFastEMA <= prevSlowEMA && currentFastEMA > currentSlowEMA;
        const deathCross = prevFastEMA >= prevSlowEMA && currentFastEMA < currentSlowEMA;
        
        // Additional volume confirmation
        const currentVolume = candles[index].volume;
        const avgVolume = candles.slice(Math.max(0, index - 20), index)
            .reduce((sum, c) => sum + c.volume, 0) / Math.min(20, index);
        const volumeConfirmation = currentVolume > avgVolume * 1.2; // 20% above average
        
        if (goldenCross && currentRSI < this.rsiOverbought && volumeConfirmation) {
            return 'BUY';
        } else if (deathCross && currentRSI > this.rsiOversold) {
            return 'SELL';
        }
        
        return 'HOLD';
    }
    
    async runBacktest(historicalData: CandleData[]) {
        const backtester = new RealBacktester();
        
        console.log(`🚀 Running backtest for ${this.name}...`);
        console.log(`📈 Fast EMA: ${this.fastPeriod}, Slow EMA: ${this.slowPeriod}`);
        console.log(`📊 RSI Period: ${this.rsiPeriod}, Overbought: ${this.rsiOverbought}, Oversold: ${this.rsiOversold}`);
        
        return await backtester.backtestStrategy(
            this.name,
            historicalData,
            this.analyzeSignal.bind(this)
        );
    }
    
    // Real-time signal generation
    generateSignal(currentCandles: CandleData[]): {
        signal: 'BUY' | 'SELL' | 'HOLD';
        confidence: number;
        reason: string;
        indicators: any;
    } {
        if (currentCandles.length < Math.max(this.slowPeriod, this.rsiPeriod)) {
            return {
                signal: 'HOLD',
                confidence: 0,
                reason: 'Insufficient data for analysis',
                indicators: {}
            };
        }
        
        const index = currentCandles.length - 1;
        const signal = this.analyzeSignal(currentCandles, index);
        
        const closePrices = currentCandles.map(c => c.close);
        const fastEMA = RealBacktester.calculateEMA(closePrices, this.fastPeriod);
        const slowEMA = RealBacktester.calculateEMA(closePrices, this.slowPeriod);
        const rsi = RealBacktester.calculateRSI(closePrices, this.rsiPeriod);
        
        const currentFastEMA = fastEMA[index];
        const currentSlowEMA = slowEMA[index];
        const currentRSI = rsi[index];
        
        // Calculate confidence based on multiple factors
        let confidence = 50; // Base confidence
        
        // EMA spread confidence
        const emaSpread = Math.abs(currentFastEMA - currentSlowEMA) / currentSlowEMA * 100;
        confidence += Math.min(emaSpread * 10, 30); // Max 30 points from EMA spread
        
        // RSI confirmation
        if (signal === 'BUY' && currentRSI < 50) confidence += 15;
        if (signal === 'SELL' && currentRSI > 50) confidence += 15;
        
        // Volume confirmation
        const currentVolume = currentCandles[index].volume;
        const avgVolume = currentCandles.slice(Math.max(0, index - 20), index)
            .reduce((sum, c) => sum + c.volume, 0) / Math.min(20, index);
        if (currentVolume > avgVolume * 1.2) confidence += 10;
        
        confidence = Math.min(confidence, 95); // Cap at 95%
        
        let reason = '';
        if (signal === 'BUY') {
            reason = `Golden Cross detected: Fast EMA (${currentFastEMA.toFixed(3)}) > Slow EMA (${currentSlowEMA.toFixed(3)}), RSI: ${currentRSI.toFixed(1)}`;
        } else if (signal === 'SELL') {
            reason = `Death Cross detected: Fast EMA (${currentFastEMA.toFixed(3)}) < Slow EMA (${currentSlowEMA.toFixed(3)}), RSI: ${currentRSI.toFixed(1)}`;
        } else {
            reason = `No clear signal. Fast EMA: ${currentFastEMA.toFixed(3)}, Slow EMA: ${currentSlowEMA.toFixed(3)}, RSI: ${currentRSI.toFixed(1)}`;
        }
        
        return {
            signal,
            confidence,
            reason,
            indicators: {
                fastEMA: currentFastEMA,
                slowEMA: currentSlowEMA,
                rsi: currentRSI,
                volume: currentVolume,
                avgVolume: avgVolume
            }
        };
    }
}