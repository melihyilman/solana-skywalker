interface BacktestResult {
    strategy: string;
    totalTrades: number;
    winningTrades: number;
    winRate: number;
    totalReturn: number;
    maxDrawdown: number;
    sharpeRatio: number;
    profitFactor: number;
    averageWin: number;
    averageLoss: number;
    trades: Trade[];
    equityCurve: { timestamp: number; equity: number }[];
}

interface Trade {
    entryTime: number;
    exitTime: number;
    type: 'LONG' | 'SHORT';
    entryPrice: number;
    exitPrice: number;
    quantity: number;
    pnl: number;
    pnlPercent: number;
    reason: string;
}

interface CandleData {
    timestamp: number;
    open: number;
    high: number;
    low: number;
    close: number;
    volume: number;
}

export class RealBacktester {
    private initialCapital: number = 10000; // $10,000 starting capital
    private commission: number = 0.001; // 0.1% per trade
    private slippage: number = 0.0005; // 0.05% slippage

    async backtestStrategy(
        strategyName: string, 
        data: CandleData[], 
        strategyLogic: (candles: CandleData[], index: number) => 'BUY' | 'SELL' | 'HOLD'
    ): Promise<BacktestResult> {
        
        let capital = this.initialCapital;
        let position: 'LONG' | 'SHORT' | null = null;
        let entryPrice = 0;
        let entryTime = 0;
        let trades: Trade[] = [];
        let equityCurve: { timestamp: number; equity: number }[] = [];
        
        console.log(`🔬 Starting backtest for ${strategyName} with ${data.length} candles`);
        
        for (let i = 50; i < data.length - 1; i++) { // Start from 50 to have enough data for indicators
            const signal = strategyLogic(data, i);
            const currentCandle = data[i];
            const nextCandle = data[i + 1]; // Use next candle for execution price
            
            // Record equity curve
            equityCurve.push({
                timestamp: currentCandle.timestamp,
                equity: capital
            });
            
            if (signal === 'BUY' && position !== 'LONG') {
                // Close SHORT position if exists
                if (position === 'SHORT') {
                    const exitPrice = nextCandle.open * (1 + this.slippage);
                    const pnl = (entryPrice - exitPrice) / entryPrice;
                    const tradeValue = capital;
                    capital = capital * (1 + pnl - this.commission);
                    
                    trades.push({
                        entryTime,
                        exitTime: nextCandle.timestamp,
                        type: 'SHORT',
                        entryPrice,
                        exitPrice,
                        quantity: tradeValue / entryPrice,
                        pnl: capital - this.initialCapital,
                        pnlPercent: pnl * 100,
                        reason: 'Exit SHORT for LONG'
                    });
                }
                
                // Open LONG position
                position = 'LONG';
                entryPrice = nextCandle.open * (1 + this.slippage);
                entryTime = nextCandle.timestamp;
                
            } else if (signal === 'SELL' && position !== 'SHORT') {
                // Close LONG position if exists
                if (position === 'LONG') {
                    const exitPrice = nextCandle.open * (1 - this.slippage);
                    const pnl = (exitPrice - entryPrice) / entryPrice;
                    const tradeValue = capital;
                    capital = capital * (1 + pnl - this.commission);
                    
                    trades.push({
                        entryTime,
                        exitTime: nextCandle.timestamp,
                        type: 'LONG',
                        entryPrice,
                        exitPrice,
                        quantity: tradeValue / entryPrice,
                        pnl: capital - this.initialCapital,
                        pnlPercent: pnl * 100,
                        reason: 'Exit LONG for SHORT'
                    });
                }
                
                // Open SHORT position
                position = 'SHORT';
                entryPrice = nextCandle.open * (1 - this.slippage);
                entryTime = nextCandle.timestamp;
            }
        }
        
        // Close any remaining position
        if (position && data.length > 0) {
            const lastCandle = data[data.length - 1];
            const exitPrice = position === 'LONG' 
                ? lastCandle.close * (1 - this.slippage)
                : lastCandle.close * (1 + this.slippage);
            
            const pnl = position === 'LONG' 
                ? (exitPrice - entryPrice) / entryPrice
                : (entryPrice - exitPrice) / entryPrice;
            
            capital = capital * (1 + pnl - this.commission);
            
            trades.push({
                entryTime,
                exitTime: lastCandle.timestamp,
                type: position,
                entryPrice,
                exitPrice,
                quantity: capital / entryPrice,
                pnl: capital - this.initialCapital,
                pnlPercent: pnl * 100,
                reason: 'Close at end'
            });
        }
        
        return this.calculateResults(strategyName, trades, equityCurve, capital);
    }
    
    private calculateResults(
        strategyName: string, 
        trades: Trade[], 
        equityCurve: { timestamp: number; equity: number }[],
        finalCapital: number
    ): BacktestResult {
        
        const winningTrades = trades.filter(t => t.pnlPercent > 0);
        const losingTrades = trades.filter(t => t.pnlPercent < 0);
        
        const totalReturn = ((finalCapital - this.initialCapital) / this.initialCapital) * 100;
        const winRate = trades.length > 0 ? (winningTrades.length / trades.length) * 100 : 0;
        
        // Calculate maximum drawdown
        let maxDrawdown = 0;
        let peak = this.initialCapital;
        for (const point of equityCurve) {
            if (point.equity > peak) peak = point.equity;
            const drawdown = ((peak - point.equity) / peak) * 100;
            if (drawdown > maxDrawdown) maxDrawdown = drawdown;
        }
        
        // Calculate Sharpe ratio (simplified)
        const returns = equityCurve.map((point, i) => {
            if (i === 0) return 0;
            return (point.equity - equityCurve[i-1].equity) / equityCurve[i-1].equity;
        }).slice(1);
        
        const avgReturn = returns.reduce((sum, r) => sum + r, 0) / returns.length;
        const stdDev = Math.sqrt(returns.reduce((sum, r) => sum + Math.pow(r - avgReturn, 2), 0) / returns.length);
        const sharpeRatio = stdDev > 0 ? (avgReturn / stdDev) * Math.sqrt(365) : 0;
        
        // Profit factor
        const totalWins = winningTrades.reduce((sum, t) => sum + Math.abs(t.pnlPercent), 0);
        const totalLosses = losingTrades.reduce((sum, t) => sum + Math.abs(t.pnlPercent), 0);
        const profitFactor = totalLosses > 0 ? totalWins / totalLosses : totalWins > 0 ? 999 : 1;
        
        const averageWin = winningTrades.length > 0 ? totalWins / winningTrades.length : 0;
        const averageLoss = losingTrades.length > 0 ? totalLosses / losingTrades.length : 0;
        
        console.log(`📊 ${strategyName} Backtest Results:`);
        console.log(`   Total Trades: ${trades.length}`);
        console.log(`   Win Rate: ${winRate.toFixed(2)}%`);
        console.log(`   Total Return: ${totalReturn.toFixed(2)}%`);
        console.log(`   Max Drawdown: ${maxDrawdown.toFixed(2)}%`);
        console.log(`   Profit Factor: ${profitFactor.toFixed(2)}`);
        
        return {
            strategy: strategyName,
            totalTrades: trades.length,
            winningTrades: winningTrades.length,
            winRate: winRate,
            totalReturn: totalReturn,
            maxDrawdown: maxDrawdown,
            sharpeRatio: sharpeRatio,
            profitFactor: profitFactor,
            averageWin: averageWin,
            averageLoss: averageLoss,
            trades: trades,
            equityCurve: equityCurve
        };
    }
    
    // Technical indicators for strategies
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
        
        for (let i = 0; i < data.length; i++) {
            if (i === 0) {
                ema.push(data[i]);
            } else {
                ema.push((data[i] * multiplier) + (ema[i - 1] * (1 - multiplier)));
            }
        }
        return ema;
    }
    
    static calculateRSI(data: number[], period: number = 14): number[] {
        const rsi: number[] = [];
        const gains: number[] = [];
        const losses: number[] = [];
        
        for (let i = 0; i < data.length; i++) {
            if (i === 0) {
                gains.push(0);
                losses.push(0);
                rsi.push(NaN);
            } else {
                const change = data[i] - data[i - 1];
                gains.push(change > 0 ? change : 0);
                losses.push(change < 0 ? Math.abs(change) : 0);
                
                if (i >= period) {
                    const avgGain = gains.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0) / period;
                    const avgLoss = losses.slice(i - period + 1, i + 1).reduce((a, b) => a + b, 0) / period;
                    
                    if (avgLoss === 0) {
                        rsi.push(100);
                    } else {
                        const rs = avgGain / avgLoss;
                        rsi.push(100 - (100 / (1 + rs)));
                    }
                } else {
                    rsi.push(NaN);
                }
            }
        }
        return rsi;
    }
}