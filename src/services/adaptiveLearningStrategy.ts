import { Candlestick, TradingSignal } from '../types/trading';
import { EventEmitter } from 'events';

interface TradeHistory {
  signal: TradingSignal;
  entryPrice: number;
  exitPrice?: number;
  profit?: number;
  profitPercent?: number;
  timestamp: number;
  duration?: number;
  marketConditions: {
    volatility: number;
    trend: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
    volume: number;
    rsi: number;
    timeOfDay: number; // Hour of day (0-23)
  };
  result?: 'WIN' | 'LOSS' | 'PENDING';
}

interface PatternRecognition {
  winningPatterns: Map<string, number>; // Pattern -> success rate
  losingPatterns: Map<string, number>;
  bestTimeFrames: Map<number, number>; // Hour -> success rate
  optimalConditions: {
    rsi: { min: number; max: number };
    volatility: { min: number; max: number };
    volume: { min: number; max: number };
  };
}

export class AdaptiveLearningStrategy extends EventEmitter {
  private tradeHistory: TradeHistory[] = [];
  private recentCandles: Candlestick[] = [];
  private patterns: PatternRecognition;
  private wins = 0;
  private losses = 0;
  private currentWinRate = 0;
  private profitFactor = 0; // Total wins / Total losses
  private isLearning = true;
  private minTradesForLearning = 50;
  
  // Adaptive parameters (these adjust based on performance)
  private adaptiveParams = {
    rsiOversold: 30,
    rsiOverbought: 70,
    stopLoss: 2.5, // %
    takeProfit: 3.5, // %
    minVolatility: 0.5, // %
    maxVolatility: 3.0, // %
    confidence: 0.6, // Minimum confidence for trade
    cooldownPeriod: 60000, // 1 minute cooldown between trades
    maxOpenPositions: 3 // Maximum simultaneous positions
  };
  
  private lastSignalTime = 0;
  private openPositions = 0;

  constructor() {
    super();
    this.patterns = {
      winningPatterns: new Map(),
      losingPatterns: new Map(),
      bestTimeFrames: new Map(),
      optimalConditions: {
        rsi: { min: 25, max: 75 },
        volatility: { min: 0.3, max: 2.5 },
        volume: { min: 100000, max: 10000000 }
      }
    };
    
    //console.log("Multiline comment replaced");
  }

  updatePrice(candlestick: Candlestick): void {
    this.recentCandles.push(candlestick);
    if (this.recentCandles.length > 500) {
      this.recentCandles.shift();
    }

    // Check and close pending trades
    this.evaluateOpenTrades(candlestick);
    
    // Learn from history if we have enough data
    if (this.tradeHistory.length >= this.minTradesForLearning && this.isLearning) {
      this.learnFromHistory();
    }
  }

  private evaluateOpenTrades(candlestick: Candlestick): void {
    const pendingTrades = this.tradeHistory.filter(t => t.result === 'PENDING');
    
    for (const trade of pendingTrades) {
      const priceChange = ((candlestick.close - trade.entryPrice) / trade.entryPrice) * 100;
      
      // Check stop loss or take profit
      if (trade.signal.type === 'BUY') {
        if (priceChange >= this.adaptiveParams.takeProfit) {
          this.closeTrade(trade, candlestick.close, 'WIN');
        } else if (priceChange <= -this.adaptiveParams.stopLoss) {
          this.closeTrade(trade, candlestick.close, 'LOSS');
        }
      } else if (trade.signal.type === 'SELL') {
        if (priceChange <= -this.adaptiveParams.takeProfit) {
          this.closeTrade(trade, candlestick.close, 'WIN');
        } else if (priceChange >= this.adaptiveParams.stopLoss) {
          this.closeTrade(trade, candlestick.close, 'LOSS');
        }
      }
    }
  }

  private closeTrade(trade: TradeHistory, exitPrice: number, result: 'WIN' | 'LOSS'): void {
    trade.exitPrice = exitPrice;
    trade.result = result;
    trade.duration = Date.now() - trade.timestamp;
    trade.profit = (exitPrice - trade.entryPrice) * (trade.signal.type === 'SELL' ? -1 : 1);
    trade.profitPercent = (trade.profit / trade.entryPrice) * 100;
    
    if (result === 'WIN') {
      this.wins++;
      this.recordWinningPattern(trade);
    } else {
      this.losses++;
      this.recordLosingPattern(trade);
    }
    
    this.currentWinRate = this.wins / (this.wins + this.losses);
    this.openPositions = Math.max(0, this.openPositions - 1); // Decrement open positions
    
    //console.log("Multiline comment replaced");
    
    // Emit learning signal every 10 trades
    if ((this.wins + this.losses) % 10 === 0) {
      this.emitLearningUpdate();
    }
  }

  private recordWinningPattern(trade: TradeHistory): void {
    const pattern = this.extractPattern(trade);
    const count = this.patterns.winningPatterns.get(pattern) || 0;
    this.patterns.winningPatterns.set(pattern, count + 1);
    
    // Record best time frames
    const hour = trade.marketConditions.timeOfDay;
    const hourSuccess = this.patterns.bestTimeFrames.get(hour) || 0;
    this.patterns.bestTimeFrames.set(hour, hourSuccess + 1);
  }

  private recordLosingPattern(trade: TradeHistory): void {
    const pattern = this.extractPattern(trade);
    const count = this.patterns.losingPatterns.get(pattern) || 0;
    this.patterns.losingPatterns.set(pattern, count + 1);
  }

  private extractPattern(trade: TradeHistory): string {
    const { trend, volatility, rsi } = trade.marketConditions;
    const volLevel = volatility < 1 ? 'LOW' : volatility < 2 ? 'MID' : 'HIGH';
    const rsiLevel = rsi < 30 ? 'OVERSOLD' : rsi > 70 ? 'OVERBOUGHT' : 'NEUTRAL';
    
    return `${trend}_${volLevel}_${rsiLevel}`;
  }

  private learnFromHistory(): void {
    // Analyze all completed trades
    const completedTrades = this.tradeHistory.filter(t => t.result !== 'PENDING');
    if (completedTrades.length < this.minTradesForLearning) return;
    
    // Find optimal RSI ranges
    const winningTrades = completedTrades.filter(t => t.result === 'WIN');
    const losingTrades = completedTrades.filter(t => t.result === 'LOSS');
    
    if (winningTrades.length > 0) {
      const winningRSIs = winningTrades.map(t => t.marketConditions.rsi);
      this.patterns.optimalConditions.rsi.min = Math.min(...winningRSIs);
      this.patterns.optimalConditions.rsi.max = Math.max(...winningRSIs);
      
      // Adjust adaptive parameters based on success
      const avgWinProfit = winningTrades.reduce((sum, t) => sum + (t.profitPercent || 0), 0) / winningTrades.length;
      const avgLossProfit = losingTrades.reduce((sum, t) => sum + Math.abs(t.profitPercent || 0), 0) / losingTrades.length;
      
      // Optimize take profit and stop loss
      if (avgWinProfit > 0 && avgLossProfit > 0) {
        this.adaptiveParams.takeProfit = Math.max(2, Math.min(5, avgWinProfit * 1.1));
        this.adaptiveParams.stopLoss = Math.max(1.5, Math.min(3, avgLossProfit * 0.8));
      }
      
      // Find best volatility range
      const winVolatilities = winningTrades.map(t => t.marketConditions.volatility);
      this.patterns.optimalConditions.volatility.min = 
        winVolatilities.reduce((a, b) => a + b) / winVolatilities.length * 0.8;
      this.patterns.optimalConditions.volatility.max = 
        winVolatilities.reduce((a, b) => a + b) / winVolatilities.length * 1.2;
    }
    
    this.isLearning = false;
    //console.log("Multiline comment replaced");
  }

  generateSignal(): TradingSignal | null {
    if (this.recentCandles.length < 100) return null;
    
    // Only generate signal on closed candles, not every tick
    const lastCandle = this.recentCandles[this.recentCandles.length - 1];
    if (!lastCandle.isFinal) return null;
    
    // Check cooldown period
    const now = Date.now();
    if (now - this.lastSignalTime < this.adaptiveParams.cooldownPeriod) {
      return null; // Still in cooldown
    }
    
    // Check max open positions
    if (this.openPositions >= this.adaptiveParams.maxOpenPositions) {
      return null; // Too many open positions
    }
    
    const currentPrice = this.recentCandles[this.recentCandles.length - 1].close;
    const marketConditions = this.analyzeMarketConditions();
    
    // Check if we're in optimal conditions
    const pattern = `${marketConditions.trend}_${marketConditions.volLevel}_${marketConditions.rsiLevel}`;
    const winCount = this.patterns.winningPatterns.get(pattern) || 0;
    const lossCount = this.patterns.losingPatterns.get(pattern) || 0;
    const totalCount = winCount + lossCount;
    
    if (totalCount === 0 && this.tradeHistory.length < this.minTradesForLearning) {
      // Not enough data, use default strategy
      return this.generateDefaultSignal(marketConditions, currentPrice);
    }
    
    const patternWinRate = totalCount > 0 ? winCount / totalCount : 0.5;
    
    // Only trade if pattern has good success rate
    if (patternWinRate < this.adaptiveParams.confidence) {
      return null;
    }
    
    // Check for optimal conditions
    const { rsi, volatility, trend } = marketConditions;
    const { optimalConditions } = this.patterns;
    
    let signal: TradingSignal | null = null;
    
    // Generate BUY signal
    if (trend === 'OVERSOLD' || (trend === 'BEARISH' && rsi < 35)) {
      if (rsi >= optimalConditions.rsi.min && rsi <= optimalConditions.rsi.max &&
          volatility >= optimalConditions.volatility.min && 
          volatility <= optimalConditions.volatility.max) {
        
        signal = {
          type: 'BUY',
          strength: Math.min(10, Math.round(patternWinRate * 10)),
          price: currentPrice,
          timestamp: Date.now(),
          indicators: {
            rsi,
            macd: { macd: 0, signal: 0, histogram: 0 },
            ma50: currentPrice,
            ma200: currentPrice,
            volume: marketConditions.volume
          },
          reasons: [
            `🧠 AI Öğrenme: Pattern başarı %${(patternWinRate * 100).toFixed(0)}`,
            `📊 Optimal koşullar sağlandı`,
            `🎯 RSI: ${rsi.toFixed(1)} (Optimal: ${optimalConditions.rsi.min}-${optimalConditions.rsi.max})`,
            `📈 Volatilite: ${volatility.toFixed(2)}% (Optimal range)`,
            `✅ Win Rate: ${(this.currentWinRate * 100).toFixed(1)}% (${this.wins}/${this.wins + this.losses})`
          ]
        };
      }
    }
    
    // Generate SELL signal
    else if (trend === 'OVERBOUGHT' || (trend === 'BULLISH' && rsi > 65)) {
      if (rsi >= optimalConditions.rsi.min && rsi <= optimalConditions.rsi.max &&
          volatility >= optimalConditions.volatility.min && 
          volatility <= optimalConditions.volatility.max) {
        
        signal = {
          type: 'SELL',
          strength: Math.min(10, Math.round(patternWinRate * 10)),
          price: currentPrice,
          timestamp: Date.now(),
          indicators: {
            rsi,
            macd: { macd: 0, signal: 0, histogram: 0 },
            ma50: currentPrice,
            ma200: currentPrice,
            volume: marketConditions.volume
          },
          reasons: [
            `🧠 AI Öğrenme: Pattern başarı %${(patternWinRate * 100).toFixed(0)}`,
            `📊 Optimal satış koşulları`,
            `🎯 RSI: ${rsi.toFixed(1)} (Optimal: ${optimalConditions.rsi.min}-${optimalConditions.rsi.max})`,
            `📈 Volatilite: ${volatility.toFixed(2)}% (Optimal range)`,
            `✅ Win Rate: ${(this.currentWinRate * 100).toFixed(1)}% (${this.wins}/${this.wins + this.losses})`
          ]
        };
      }
    }
    
    // Record new trade
    if (signal) {
      const trade: TradeHistory = {
        signal,
        entryPrice: currentPrice,
        timestamp: Date.now(),
        marketConditions: {
          volatility,
          trend: marketConditions.trend === 'OVERSOLD' || marketConditions.trend === 'OVERBOUGHT' 
                 ? 'SIDEWAYS' : marketConditions.trend as any,
          volume: marketConditions.volume,
          rsi,
          timeOfDay: new Date().getHours()
        },
        result: 'PENDING'
      };
      
      this.tradeHistory.push(trade);
      this.openPositions++; // Increment open positions
      this.lastSignalTime = Date.now(); // Update last signal time
      
      // Keep only last 1000 trades
      if (this.tradeHistory.length > 1000) {
        this.tradeHistory.shift();
      }
    }
    
    return signal;
  }

  private generateDefaultSignal(marketConditions: any, currentPrice: number): TradingSignal | null {
    const { rsi, trend, volatility } = marketConditions;
    
    // Simple default strategy before learning
    if (rsi < 30 && trend !== 'BULLISH') {
      return {
        type: 'BUY',
        strength: 6,
        price: currentPrice,
        timestamp: Date.now(),
        indicators: {
          rsi,
          macd: { macd: 0, signal: 0, histogram: 0 },
          ma50: currentPrice,
          ma200: currentPrice,
          volume: marketConditions.volume
        },
        reasons: [
          `🤖 AI Öğrenme modu (${this.tradeHistory.length}/${this.minTradesForLearning} trade)`,
          `📊 RSI Oversold: ${rsi.toFixed(1)}`,
          `📈 Volatilite: ${volatility.toFixed(2)}%`,
          `🎯 Default strateji kullanılıyor`
        ]
      };
    } else if (rsi > 70 && trend !== 'BEARISH') {
      return {
        type: 'SELL',
        strength: 6,
        price: currentPrice,
        timestamp: Date.now(),
        indicators: {
          rsi,
          macd: { macd: 0, signal: 0, histogram: 0 },
          ma50: currentPrice,
          ma200: currentPrice,
          volume: marketConditions.volume
        },
        reasons: [
          `🤖 AI Öğrenme modu (${this.tradeHistory.length}/${this.minTradesForLearning} trade)`,
          `📊 RSI Overbought: ${rsi.toFixed(1)}`,
          `📈 Volatilite: ${volatility.toFixed(2)}%`,
          `🎯 Default strateji kullanılıyor`
        ]
      };
    }
    
    return null;
  }

  private analyzeMarketConditions(): any {
    const prices = this.recentCandles.map(c => c.close);
    const volumes = this.recentCandles.map(c => c.volume);
    
    // Calculate RSI
    const rsi = this.calculateRSI(prices);
    
    // Calculate volatility
    const volatility = this.calculateVolatility(prices);
    
    // Determine trend
    const sma20 = prices.slice(-20).reduce((a, b) => a + b) / 20;
    const sma50 = prices.slice(-50).reduce((a, b) => a + b) / 50;
    const currentPrice = prices[prices.length - 1];
    
    let trend = 'SIDEWAYS';
    if (currentPrice > sma20 && sma20 > sma50) trend = 'BULLISH';
    else if (currentPrice < sma20 && sma20 < sma50) trend = 'BEARISH';
    else if (rsi < 30) trend = 'OVERSOLD';
    else if (rsi > 70) trend = 'OVERBOUGHT';
    
    const volLevel = volatility < 1 ? 'LOW' : volatility < 2 ? 'MID' : 'HIGH';
    const rsiLevel = rsi < 30 ? 'OVERSOLD' : rsi > 70 ? 'OVERBOUGHT' : 'NEUTRAL';
    
    return {
      rsi,
      volatility,
      trend,
      volLevel,
      rsiLevel,
      volume: volumes[volumes.length - 1] || 0
    };
  }

  private calculateRSI(prices: number[], period = 14): number {
    if (prices.length < period + 1) return 50;
    
    let gains = 0;
    let losses = 0;
    
    for (let i = prices.length - period; i < prices.length; i++) {
      const change = prices[i] - prices[i - 1];
      if (change > 0) gains += change;
      else losses += Math.abs(change);
    }
    
    const avgGain = gains / period;
    const avgLoss = losses / period;
    
    if (avgLoss === 0) return 100;
    
    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
  }

  private calculateVolatility(prices: number[]): number {
    if (prices.length < 20) return 0;
    
    const returns = [];
    for (let i = prices.length - 20; i < prices.length; i++) {
      if (i > 0) {
        returns.push((prices[i] - prices[i - 1]) / prices[i - 1]);
      }
    }
    
    const mean = returns.reduce((a, b) => a + b) / returns.length;
    const variance = returns.reduce((sum, ret) => sum + Math.pow(ret - mean, 2), 0) / returns.length;
    
    return Math.sqrt(variance) * 100; // Return as percentage
  }

  private emitLearningUpdate(): void {
    const signal: TradingSignal = {
      type: 'HOLD',
      strength: 10,
      price: this.recentCandles[this.recentCandles.length - 1]?.close || 0,
      timestamp: Date.now(),
      indicators: {
        rsi: 50,
        macd: { macd: 0, signal: 0, histogram: 0 },
        ma50: 0,
        ma200: 0,
        volume: 0
      },
      reasons: [
        `🧠 AI ÖĞRENME GÜNCELLEMESİ`,
        `📊 Başarı Oranı: ${(this.currentWinRate * 100).toFixed(1)}% (${this.wins}W/${this.losses}L)`,
        `💰 Take Profit: ${this.adaptiveParams.takeProfit.toFixed(1)}% | Stop Loss: ${this.adaptiveParams.stopLoss.toFixed(1)}%`,
        `🎯 En iyi pattern: ${Array.from(this.patterns.winningPatterns.keys())[0] || 'Öğreniyor...'}`,
        `📈 Profit Factor: ${this.profitFactor.toFixed(2)}`
      ]
    };
    
    this.emit('learning_update', signal);
  }

  getLearningStatus() {
    return {
      isLearning: this.isLearning,
      totalTrades: this.tradeHistory.length,
      wins: this.wins,
      losses: this.losses,
      winRate: this.currentWinRate,
      profitFactor: this.profitFactor,
      bestPatterns: Array.from(this.patterns.winningPatterns.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3),
      adaptiveParams: this.adaptiveParams,
      optimalConditions: this.patterns.optimalConditions
    };
  }

  // Method to inject historical data for faster learning
  injectHistoricalData(wins: number, losses: number): void {
    this.wins = wins;
    this.losses = losses;
    this.currentWinRate = wins / (wins + losses);
    
    //console.log("Multiline comment replaced");
    
    // Adjust initial parameters based on historical win rate
    if (this.currentWinRate < 0.5) {
      // Poor performance - be more conservative
      this.adaptiveParams.stopLoss = 2.0;
      this.adaptiveParams.takeProfit = 4.0;
      this.adaptiveParams.confidence = 0.7;
    } else if (this.currentWinRate > 0.65) {
      // Good performance - can be more aggressive
      this.adaptiveParams.stopLoss = 3.0;
      this.adaptiveParams.takeProfit = 3.0;
      this.adaptiveParams.confidence = 0.5;
    }
  }
}