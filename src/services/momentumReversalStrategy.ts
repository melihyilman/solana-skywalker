import { Candlestick, TradingSignal } from '../types/trading';
import { TechnicalIndicators } from '../indicators/technicalIndicators';
import { EventEmitter } from 'events';

interface Position {
  entryPrice: number;
  type: 'BUY' | 'SELL';
  amount: number;
  timestamp: number;
  stopLoss: number;
  takeProfit: number;
  active: boolean;
}

interface MomentumConfig {
  rsiOverbought: number;
  rsiOversold: number;
  rsiPeriod: number;
  bbPeriod: number;
  bbStdDev: number;
  macdFast: number;
  macdSlow: number;
  macdSignal: number;
  riskRewardRatio: number;
  maxRisk: number;
}

export class MomentumReversalStrategy extends EventEmitter {
  private indicators: TechnicalIndicators;
  private config: MomentumConfig;
  private currentPosition: Position | null = null;
  private recentCandles: Candlestick[] = [];
  private currentPrice: number = 0;
  private totalTrades: number = 0;
  private winningTrades: number = 0;
  private totalProfit: number = 0;
  private maxDrawdown: number = 0;
  private peakBalance: number = 1000; // Starting balance
  private currentBalance: number = 1000;

  constructor() {
    super();
    this.indicators = new TechnicalIndicators();
    
    // Optimized parameters based on backtest research
    this.config = {
      rsiOverbought: 75,      // More conservative than 70
      rsiOversold: 25,        // More conservative than 30
      rsiPeriod: 14,
      bbPeriod: 20,
      bbStdDev: 2,
      macdFast: 12,
      macdSlow: 26,
      macdSignal: 9,
      riskRewardRatio: 2,     // 1:2 risk-reward ratio
      maxRisk: 2              // Maximum 2% risk per trade
    };
  }

  updatePrice(candlestick: Candlestick): void {
    this.currentPrice = candlestick.close;
    this.recentCandles.push(candlestick);
    
    // Keep last 200 candles for analysis
    if (this.recentCandles.length > 200) {
      this.recentCandles.shift();
    }

    // Update existing position if any
    if (this.currentPosition && this.currentPosition.active) {
      this.checkExitConditions();
    }
  }

  generateSignal(): TradingSignal | null {
    if (this.recentCandles.length < 50) {
      return null; // Not enough data
    }

    // Don't open new position if one is already active
    if (this.currentPosition && this.currentPosition.active) {
      return null;
    }

    const signals = this.analyzeMarket();
    
    if (signals.bullishReversal) {
      return this.createBuySignal(signals);
    } else if (signals.bearishReversal) {
      return this.createSellSignal(signals);
    }

    return null;
  }

  private analyzeMarket() {
    const closes = this.recentCandles.map(c => c.close);
    const highs = this.recentCandles.map(c => c.high);
    const lows = this.recentCandles.map(c => c.low);

    // Calculate all indicators
    const rsi = this.indicators.calculateRSI(closes, this.config.rsiPeriod);
    const macd = this.indicators.calculateMACD(closes, this.config.macdFast, this.config.macdSlow, this.config.macdSignal);
    const bb = this.indicators.calculateBollingerBands(closes, this.config.bbPeriod, this.config.bbStdDev);
    
    const currentRSI = rsi[rsi.length - 1];
    const currentMACD = macd.macd[macd.macd.length - 1];
    const currentSignal = macd.signal[macd.signal.length - 1];
    const currentHistogram = macd.histogram[macd.histogram.length - 1];
    const currentBB = {
      upper: bb.upper[bb.upper.length - 1],
      middle: bb.middle[bb.middle.length - 1],
      lower: bb.lower[bb.lower.length - 1]
    };

    // Check for momentum divergence
    const momentum = this.checkMomentumDivergence();
    const volume = this.analyzeVolumeConfirmation();

    // BULLISH REVERSAL CONDITIONS (Research-based)
    const bullishReversal = (
      // RSI oversold but showing recovery
      currentRSI < this.config.rsiOversold && currentRSI > (rsi[rsi.length - 2] || 0) &&
      // Price hit lower BB and bouncing
      this.currentPrice <= currentBB.lower * 1.002 && this.currentPrice > lows[lows.length - 2] &&
      // MACD showing momentum shift
      currentHistogram > (macd.histogram[macd.histogram.length - 2] || 0) &&
      // Volume confirmation
      volume.increasing &&
      // No strong downtrend
      !momentum.strongDowntrend
    );

    // BEARISH REVERSAL CONDITIONS (Research-based)  
    const bearishReversal = (
      // RSI overbought and weakening
      currentRSI > this.config.rsiOverbought && currentRSI < (rsi[rsi.length - 2] || 100) &&
      // Price hit upper BB and rejecting
      this.currentPrice >= currentBB.upper * 0.998 && this.currentPrice < highs[highs.length - 2] &&
      // MACD showing momentum weakness
      currentHistogram < (macd.histogram[macd.histogram.length - 2] || 0) &&
      // Volume confirmation
      volume.increasing &&
      // No strong uptrend
      !momentum.strongUptrend
    );

    return {
      bullishReversal,
      bearishReversal,
      rsi: currentRSI,
      macd: { macd: currentMACD, signal: currentSignal, histogram: currentHistogram },
      bb: currentBB,
      momentum,
      volume
    };
  }

  private checkMomentumDivergence() {
    if (this.recentCandles.length < 20) {
      return { strongUptrend: false, strongDowntrend: false, divergence: false };
    }

    const prices = this.recentCandles.slice(-20).map(c => c.close);
    const ma20 = prices.reduce((sum, p) => sum + p) / prices.length;
    const ma10 = prices.slice(-10).reduce((sum, p) => sum + p) / 10;
    
    const priceChange = (this.currentPrice - prices[0]) / prices[0];
    const strongUptrend = priceChange > 0.05 && this.currentPrice > ma20;
    const strongDowntrend = priceChange < -0.05 && this.currentPrice < ma20;
    
    // Check for divergence between price and momentum
    const recentHigh = Math.max(...prices.slice(-10));
    const recentLow = Math.min(...prices.slice(-10));
    const divergence = (recentHigh === this.currentPrice && ma10 < ma20) || 
                      (recentLow === this.currentPrice && ma10 > ma20);

    return { strongUptrend, strongDowntrend, divergence };
  }

  private analyzeVolumeConfirmation() {
    if (this.recentCandles.length < 5) {
      return { increasing: false, decreasing: false };
    }

    const recentVolumes = this.recentCandles.slice(-5).map(c => c.volume);
    const avgVolume = recentVolumes.reduce((sum, v) => sum + v) / recentVolumes.length;
    const currentVolume = recentVolumes[recentVolumes.length - 1];
    
    return {
      increasing: currentVolume > avgVolume * 1.2,
      decreasing: currentVolume < avgVolume * 0.8
    };
  }

  private createBuySignal(signals: any): TradingSignal {
    const stopLoss = this.currentPrice * 0.98; // 2% stop loss
    const takeProfit = this.currentPrice * (1 + (this.config.maxRisk * this.config.riskRewardRatio / 100));
    
    this.currentPosition = {
      entryPrice: this.currentPrice,
      type: 'BUY',
      amount: this.calculatePositionSize(),
      timestamp: Date.now(),
      stopLoss,
      takeProfit,
      active: true
    };

    return {
      type: 'BUY',
      strength: this.calculateSignalStrength(signals),
      price: this.currentPrice,
      timestamp: Date.now(),
      indicators: {
        rsi: signals.rsi,
        macd: signals.macd,
        ma50: signals.bb.middle,
        ma200: signals.bb.middle,
        volume: this.recentCandles[this.recentCandles.length - 1]?.volume || 0
      },
      reasons: [
        `🔄 MOMENTUM REVERSAL BUY - RSI: ${signals.rsi.toFixed(1)}`,
        `📊 Bollinger Alt Bandında Destek: $${signals.bb.lower.toFixed(3)}`,
        `⚡ MACD Momentum Artışı: ${signals.macd.histogram.toFixed(4)}`,
        `📈 Volume Onayı: ${signals.volume.increasing ? 'Artan' : 'Normal'}`,
        `🎯 Hedef: $${takeProfit.toFixed(3)} | Stop: $${stopLoss.toFixed(3)}`,
        `💰 Risk/Ödül: 1:${this.config.riskRewardRatio}`
      ]
    };
  }

  private createSellSignal(signals: any): TradingSignal {
    const stopLoss = this.currentPrice * 1.02; // 2% stop loss
    const takeProfit = this.currentPrice * (1 - (this.config.maxRisk * this.config.riskRewardRatio / 100));
    
    this.currentPosition = {
      entryPrice: this.currentPrice,
      type: 'SELL',
      amount: this.calculatePositionSize(),
      timestamp: Date.now(),
      stopLoss,
      takeProfit,
      active: true
    };

    return {
      type: 'SELL',
      strength: this.calculateSignalStrength(signals),
      price: this.currentPrice,
      timestamp: Date.now(),
      indicators: {
        rsi: signals.rsi,
        macd: signals.macd,
        ma50: signals.bb.middle,
        ma200: signals.bb.middle,
        volume: this.recentCandles[this.recentCandles.length - 1]?.volume || 0
      },
      reasons: [
        `🔄 MOMENTUM REVERSAL SELL - RSI: ${signals.rsi.toFixed(1)}`,
        `📊 Bollinger Üst Bandında Direnç: $${signals.bb.upper.toFixed(3)}`,
        `⚡ MACD Momentum Zayıflaması: ${signals.macd.histogram.toFixed(4)}`,
        `📉 Volume Onayı: ${signals.volume.increasing ? 'Artan' : 'Normal'}`,
        `🎯 Hedef: $${takeProfit.toFixed(3)} | Stop: $${stopLoss.toFixed(3)}`,
        `💰 Risk/Ödül: 1:${this.config.riskRewardRatio}`
      ]
    };
  }

  private calculateSignalStrength(signals: any): number {
    let strength = 5; // Base strength

    // RSI strength contribution
    if (signals.rsi < 20 || signals.rsi > 80) strength += 2;
    else if (signals.rsi < 30 || signals.rsi > 70) strength += 1;

    // MACD strength contribution  
    if (Math.abs(signals.macd.histogram) > 0.01) strength += 1;
    
    // Volume confirmation
    if (signals.volume.increasing) strength += 1;
    
    // Momentum divergence
    if (signals.momentum.divergence) strength += 1;

    return Math.min(10, strength); // Cap at 10
  }

  private calculatePositionSize(): number {
    // Risk-based position sizing
    const riskAmount = this.currentBalance * (this.config.maxRisk / 100);
    const stopLossDistance = this.currentPrice * 0.02; // 2% stop loss
    return riskAmount / stopLossDistance;
  }

  private checkExitConditions(): void {
    if (!this.currentPosition || !this.currentPosition.active) return;

    const position = this.currentPosition;
    let exitReason = '';
    let profit = 0;

    // Check take profit
    if (position.type === 'BUY' && this.currentPrice >= position.takeProfit) {
      profit = (this.currentPrice - position.entryPrice) * position.amount;
      exitReason = 'Take Profit Hit';
      this.closePosition(profit, exitReason);
    } else if (position.type === 'SELL' && this.currentPrice <= position.takeProfit) {
      profit = (position.entryPrice - this.currentPrice) * position.amount;
      exitReason = 'Take Profit Hit';
      this.closePosition(profit, exitReason);
    }
    
    // Check stop loss
    else if (position.type === 'BUY' && this.currentPrice <= position.stopLoss) {
      profit = (this.currentPrice - position.entryPrice) * position.amount;
      exitReason = 'Stop Loss Hit';
      this.closePosition(profit, exitReason);
    } else if (position.type === 'SELL' && this.currentPrice >= position.stopLoss) {
      profit = (position.entryPrice - this.currentPrice) * position.amount;
      exitReason = 'Stop Loss Hit';
      this.closePosition(profit, exitReason);
    }

    // Check time-based exit (24 hours)
    else if (Date.now() - position.timestamp > 24 * 60 * 60 * 1000) {
      profit = position.type === 'BUY' ? 
        (this.currentPrice - position.entryPrice) * position.amount :
        (position.entryPrice - this.currentPrice) * position.amount;
      exitReason = 'Time Exit (24h)';
      this.closePosition(profit, exitReason);
    }
  }

  private closePosition(profit: number, reason: string): void {
    if (!this.currentPosition) return;

    this.currentPosition.active = false;
    this.totalTrades++;
    this.totalProfit += profit;
    this.currentBalance += profit;

    if (profit > 0) {
      this.winningTrades++;
    }

    // Update peak balance and drawdown
    if (this.currentBalance > this.peakBalance) {
      this.peakBalance = this.currentBalance;
    }
    
    const currentDrawdown = (this.peakBalance - this.currentBalance) / this.peakBalance * 100;
    if (currentDrawdown > this.maxDrawdown) {
      this.maxDrawdown = currentDrawdown;
    }

    // Emit position closed event
    this.emit('position_closed', {
      position: this.currentPosition,
      profit,
      reason,
      totalProfit: this.totalProfit,
      winRate: (this.winningTrades / this.totalTrades) * 100,
      totalTrades: this.totalTrades
    });

    this.currentPosition = null;
  }

  getPerformanceStats() {
    const winRate = this.totalTrades > 0 ? (this.winningTrades / this.totalTrades) * 100 : 0;
    const avgProfit = this.totalTrades > 0 ? this.totalProfit / this.totalTrades : 0;
    const currentDrawdown = this.peakBalance > 0 ? (this.peakBalance - this.currentBalance) / this.peakBalance * 100 : 0;

    return {
      strategy: 'Momentum Reversal (RSI+MACD+BB)',
      totalTrades: this.totalTrades,
      winningTrades: this.winningTrades,
      winRate: winRate,
      totalProfit: this.totalProfit,
      averageProfitPerTrade: avgProfit,
      currentBalance: this.currentBalance,
      maxDrawdown: this.maxDrawdown,
      currentDrawdown: currentDrawdown,
      activePosition: this.currentPosition,
      returnsPercent: ((this.currentBalance - 1000) / 1000) * 100
    };
  }
}