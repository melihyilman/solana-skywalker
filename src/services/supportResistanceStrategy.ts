import { RealBacktester } from './backtester';

interface CandleData {
    timestamp: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
}

interface SupportResistanceLevel {
    level: number;
    strength: number;
    type: 'support' | 'resistance';
    touches: number;
    lastTouch: number;
}

export class SupportResistanceStrategy {
    private name = 'Support/Resistance Breakout';
    private lookbackPeriod = 50;
    private minTouches = 2;
    private breakoutThreshold = 0.005; // 0.5% breakout
    private volumeMultiplier = 1.5; // Volume confirmation
    
    // Find key support and resistance levels
    private findSupportResistanceLevels(candles: CandleData[], index: number): SupportResistanceLevel[] {
        const levels: SupportResistanceLevel[] = [];
        const startIndex = Math.max(0, index - this.lookbackPeriod);
        const relevantCandles = candles.slice(startIndex, index + 1);
        
        // Find potential levels from highs and lows
        const highs = relevantCandles.map(c => c.high);
        const lows = relevantCandles.map(c => c.low);
        
        // Group similar levels together (within 0.2% of each other)
        const groupTolerance = 0.002;
        const processedLevels = new Set<number>();
        
        // Process highs for resistance
        for (let i = 0; i < highs.length; i++) {
            const high = highs[i];
            if (processedLevels.has(high)) continue;
            
            let touches = 0;
            let lastTouch = 0;
            
            // Count touches within tolerance
            for (let j = 0; j < relevantCandles.length; j++) {
                const candle = relevantCandles[j];
                if (Math.abs(candle.high - high) / high < groupTolerance ||
                    Math.abs(candle.low - high) / high < groupTolerance ||
                    Math.abs(candle.close - high) / high < groupTolerance) {
                    touches++;
                    lastTouch = candle.timestamp;
                }
                processedLevels.add(candle.high);
            }
            
            if (touches >= this.minTouches) {
                levels.push({
                    level: high,
                    strength: touches,
                    type: 'resistance',
                    touches,
                    lastTouch
                });
            }
        }
        
        // Process lows for support
        for (let i = 0; i < lows.length; i++) {
            const low = lows[i];
            if (processedLevels.has(low)) continue;
            
            let touches = 0;
            let lastTouch = 0;
            
            // Count touches within tolerance
            for (let j = 0; j < relevantCandles.length; j++) {
                const candle = relevantCandles[j];
                if (Math.abs(candle.high - low) / low < groupTolerance ||
                    Math.abs(candle.low - low) / low < groupTolerance ||
                    Math.abs(candle.close - low) / low < groupTolerance) {
                    touches++;
                    lastTouch = candle.timestamp;
                }
                processedLevels.add(candle.low);
            }
            
            if (touches >= this.minTouches) {
                levels.push({
                    level: low,
                    strength: touches,
                    type: 'support',
                    touches,
                    lastTouch
                });
            }
        }
        
        // Sort by strength and return top levels
        return levels.sort((a, b) => b.strength - a.strength).slice(0, 10);
    }
    
    analyzeSignal(candles: CandleData[], index: number): 'BUY' | 'SELL' | 'HOLD' {
        if (index < this.lookbackPeriod) return 'HOLD';
        
        const currentCandle = candles[index];
        const previousCandle = candles[index - 1];
        
        // Find current support/resistance levels
        const levels = this.findSupportResistanceLevels(candles, index - 1);
        
        if (levels.length === 0) return 'HOLD';
        
        // Volume confirmation
        const avgVolume = candles.slice(Math.max(0, index - 20), index)
            .reduce((sum, c) => sum + c.volume, 0) / Math.min(20, index);
        const volumeConfirmation = currentCandle.volume > avgVolume * this.volumeMultiplier;
        
        // Check for breakouts
        for (const level of levels) {
            const breakoutDistance = Math.abs(currentCandle.close - level.level) / level.level;
            
            if (level.type === 'resistance') {
                // Resistance breakout (bullish)
                const breakingUp = previousCandle.close <= level.level && 
                                 currentCandle.close > level.level * (1 + this.breakoutThreshold);
                
                if (breakingUp && volumeConfirmation) {
                    return 'BUY';
                }
            } else {
                // Support breakdown (bearish)
                const breakingDown = previousCandle.close >= level.level && 
                                   currentCandle.close < level.level * (1 - this.breakoutThreshold);
                
                if (breakingDown && volumeConfirmation) {
                    return 'SELL';
                }
            }
        }
        
        return 'HOLD';
    }
    
    async runBacktest(historicalData: CandleData[]) {
        const backtester = new RealBacktester();
        
        console.log(`🚀 Running backtest for ${this.name}...`);
        console.log(`📈 Lookback: ${this.lookbackPeriod}, Min Touches: ${this.minTouches}`);
        console.log(`📊 Breakout Threshold: ${this.breakoutThreshold * 100}%, Volume Multiplier: ${this.volumeMultiplier}x`);
        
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
        if (currentCandles.length < this.lookbackPeriod) {
            return {
                signal: 'HOLD',
                confidence: 0,
                reason: 'Insufficient data for support/resistance analysis',
                indicators: {}
            };
        }
        
        const index = currentCandles.length - 1;
        const signal = this.analyzeSignal(currentCandles, index);
        const currentCandle = currentCandles[index];
        
        const levels = this.findSupportResistanceLevels(currentCandles, index - 1);
        const nearestLevel = levels.length > 0 ? levels[0] : null;
        
        let confidence = 50;
        let reason = '';
        
        if (nearestLevel) {
            const distance = Math.abs(currentCandle.close - nearestLevel.level) / nearestLevel.level * 100;
            
            // Higher confidence for stronger levels
            confidence += Math.min(nearestLevel.strength * 5, 30);
            
            // Higher confidence for recent touches
            const timeSinceTouch = currentCandle.timestamp - nearestLevel.lastTouch;
            const hoursSinceTouch = timeSinceTouch / (1000 * 60 * 60);
            if (hoursSinceTouch < 24) confidence += 15; // Recent touch
            
            // Volume confirmation
            const avgVolume = currentCandles.slice(Math.max(0, index - 20), index)
                .reduce((sum, c) => sum + c.volume, 0) / Math.min(20, index);
            if (currentCandle.volume > avgVolume * this.volumeMultiplier) {
                confidence += 15;
            }
            
            if (signal === 'BUY') {
                reason = `Resistance breakout at $${nearestLevel.level.toFixed(3)} (${nearestLevel.touches} touches, strength: ${nearestLevel.strength})`;
            } else if (signal === 'SELL') {
                reason = `Support breakdown at $${nearestLevel.level.toFixed(3)} (${nearestLevel.touches} touches, strength: ${nearestLevel.strength})`;
            } else {
                reason = `Price at $${currentCandle.close.toFixed(3)}, nearest ${nearestLevel.type} at $${nearestLevel.level.toFixed(3)} (${distance.toFixed(2)}% away)`;
            }
        } else {
            reason = 'No significant support/resistance levels identified';
        }
        
        confidence = Math.min(confidence, 90);
        
        return {
            signal,
            confidence,
            reason,
            indicators: {
                nearestLevel: nearestLevel?.level,
                levelType: nearestLevel?.type,
                levelStrength: nearestLevel?.strength,
                allLevels: levels,
                currentPrice: currentCandle.close,
                volume: currentCandle.volume
            }
        };
    }
}