import { Candlestick, TradingSignal } from '../types/trading';
import { TechnicalIndicators } from '../indicators/technicalIndicators';
import { EventEmitter } from 'events';

interface MeanReversionPosition {
  entryPrice: number;
  type: 'BUY' | 'SELL';
  amount: number;
  timestamp: number;
  stopLoss: number;
  takeProfit: number;
  active: boolean;
  entryReason: string;
}

interface MeanReversionConfig {
  bbPeriod: number;
  bbStdDev: number;
  volumePeriod: number;
  rsiPeriod: number;
  meanReversionThreshold: number;
  takeProfitPercent: number;
  stopLossPercent: number;
  maxPositionTime: number; // in minutes
  volumeConfirmationMultiplier: number;
}

export class MeanReversionStrategy extends EventEmitter {
  private indicators: TechnicalIndicators;
  private config: MeanReversionConfig;
  private currentPosition: MeanReversionPosition | null = null;
  private recentCandles: Candlestick[] = [];
  private currentPrice: number = 0;
  private totalTrades: number = 0;
  private winningTrades: number = 0;
  private totalProfit: number = 0;
  private maxDrawdown: number = 0;
  private peakBalance: number = 1000;
  private currentBalance: number = 1000;
  private consecutiveLosses: number = 0;
  private maxConsecutiveLosses: number = 3; // Stop trading after 3 losses

  constructor() {
    super();
    this.indicators = new TechnicalIndicators();
    
    // Research-optimized parameters for mean reversion
    this.config = {
      bbPeriod: 20,
      bbStdDev: 2,
      volumePeriod: 20,
      rsiPeriod: 14,
      meanReversionThreshold: 0.015, // 1.5% from bands for entry
      takeProfitPercent: 1.5, // Conservative 1.5% take profit  
      stopLossPercent: 2.5,   // 2.5% stop loss for 1:1.67 ratio
      maxPositionTime: 240,   // 4 hours max position
      volumeConfirmationMultiplier: 1.3 // 30% above average volume
    };
  }

  updatePrice(candlestick: Candlestick): void {
    this.currentPrice = candlestick.close;
    this.recentCandles.push(candlestick);
    
    // Keep last 100 candles for analysis
    if (this.recentCandles.length > 100) {
      this.recentCandles.shift();
    }

    // Update existing position if any
    if (this.currentPosition && this.currentPosition.active) {
      this.checkExitConditions();
    }
  }

  generateSignal(): TradingSignal | null {
    if (this.recentCandles.length < this.config.bbPeriod + 10) {
      return null; // Not enough data
    }

    // Stop trading after consecutive losses (risk management)
    if (this.consecutiveLosses >= this.maxConsecutiveLosses) {
      return null;
    }

    // Don't open new position if one is already active
    if (this.currentPosition && this.currentPosition.active) {
      return null;
    }

    // Analyze market conditions
    const analysis = this.analyzeMeanReversionOpportunity();
    
    if (analysis.buySignal) {
      return this.createBuySignal(analysis);
    } else if (analysis.sellSignal) {
      return this.createSellSignal(analysis);
    }

    return null;
  }

  private analyzeMeanReversionOpportunity() {
    const closes = this.recentCandles.map(c => c.close);
    const volumes = this.recentCandles.map(c => c.volume);
    
    // Calculate indicators
    const bb = TechnicalIndicators.calculateBollingerBands(closes, this.config.bbPeriod, this.config.bbStdDev);
    const rsi = TechnicalIndicators.calculateRSI(closes, this.config.rsiPeriod);
    
    const currentBB = {
      upper: bb.upper[bb.upper.length - 1],
      middle: bb.middle[bb.middle.length - 1], // This is the mean
      lower: bb.lower[bb.lower.length - 1]
    };
    
    const currentRSI = rsi[rsi.length - 1];
    
    // Volume analysis
    const avgVolume = this.calculateAverageVolume(volumes, this.config.volumePeriod);
    const currentVolume = volumes[volumes.length - 1];
    const volumeConfirmed = currentVolume >= avgVolume * this.config.volumeConfirmationMultiplier;
    
    // Price position relative to bands
    const distanceFromUpper = (this.currentPrice - currentBB.upper) / currentBB.upper;
    const distanceFromLower = (currentBB.lower - this.currentPrice) / currentBB.lower;
    const distanceFromMean = Math.abs(this.currentPrice - currentBB.middle) / currentBB.middle;
    
    // Trend filter (avoid mean reversion in strong trends)
    const trendStrength = this.calculateTrendStrength();
    const isSidewaysMarket = Math.abs(trendStrength) < 0.03; // Less than 3% trend
    
    // Mean reversion conditions
    const isOversoldForBuy = (
      distanceFromLower > this.config.meanReversionThreshold &&
      this.currentPrice <= currentBB.lower * (1 + this.config.meanReversionThreshold) &&
      currentRSI < 35 && // Oversold but not extreme
      volumeConfirmed &&
      isSidewaysMarket
    );
    
    const isOverboughtForSell = (
      distanceFromUpper > this.config.meanReversionThreshold &&
      this.currentPrice >= currentBB.upper * (1 - this.config.meanReversionThreshold) &&
      currentRSI > 65 && // Overbought but not extreme
      volumeConfirmed &&
      isSidewaysMarket
    );

    // Additional confirmation: Price action
    const priceAction = this.analyzePriceAction();
    
    // Enhanced entry conditions with price action confirmation
    const buySignal = isOversoldForBuy && priceAction.bullishRejection;
    const sellSignal = isOverboughtForSell && priceAction.bearishRejection;

    return {
      buySignal,
      sellSignal,
      bb: currentBB,
      rsi: currentRSI,
      volume: { current: currentVolume, average: avgVolume, confirmed: volumeConfirmed },
      trend: { strength: trendStrength, sideways: isSidewaysMarket },
      distances: { upper: distanceFromUpper, lower: distanceFromLower, mean: distanceFromMean },
      priceAction
    };
  }

  private calculateAverageVolume(volumes: number[], period: number): number {
    if (volumes.length < period) {
      return volumes.reduce((sum, v) => sum + v) / volumes.length;
    }
    return volumes.slice(-period).reduce((sum, v) => sum + v) / period;
  }

  private calculateTrendStrength(): number {
    if (this.recentCandles.length < 20) return 0;
    
    const prices = this.recentCandles.slice(-20).map(c => c.close);
    const firstPrice = prices[0];
    const lastPrice = prices[prices.length - 1];
    
    return (lastPrice - firstPrice) / firstPrice;
  }

  private analyzePriceAction() {
    if (this.recentCandles.length < 3) {
      return { bullishRejection: false, bearishRejection: false };
    }

    const last3 = this.recentCandles.slice(-3);
    const [prev2, prev1, current] = last3;

    // Bullish rejection: Lower shadow after touching support
    const bullishRejection = (
      current.low < prev1.low && 
      current.close > (current.low + (current.high - current.low) * 0.6) &&
      current.close > prev1.close
    );

    // Bearish rejection: Upper shadow after touching resistance  
    const bearishRejection = (
      current.high > prev1.high &&
      current.close < (current.high - (current.high - current.low) * 0.6) &&
      current.close < prev1.close
    );

    return { bullishRejection, bearishRejection };
  }

  private createBuySignal(analysis: any): TradingSignal {
    const stopLoss = this.currentPrice * (1 - this.config.stopLossPercent / 100);
    const takeProfit = this.currentPrice * (1 + this.config.takeProfitPercent / 100);
    
    this.currentPosition = {
      entryPrice: this.currentPrice,
      type: 'BUY',
      amount: this.calculatePositionSize(),
      timestamp: Date.now(),
      stopLoss,
      takeProfit,
      active: true,
      entryReason: 'Oversold Mean Reversion'
    };

    const strength = this.calculateSignalStrength(analysis, 'BUY');

    return {
      type: 'BUY',
      strength,
      price: this.currentPrice,
      timestamp: Date.now(),
      indicators: {
        rsi: analysis.rsi,
        macd: { macd: 0, signal: 0, histogram: 0 },
        ma50: analysis.bb.middle,
        ma200: analysis.bb.middle,
        volume: analysis.volume.current
      },
      reasons: [
        `📈 MEAN REVERSION BUY - Bollinger Alt Bandında`,
        `📊 RSI Oversold: ${analysis.rsi.toFixed(1)} (Hedef: <35)`,
        `📈 Fiyat BB Alt Bandından: ${(analysis.distances.lower * 100).toFixed(2)}% uzakta`,
        `📊 Volume Onayı: ${analysis.volume.confirmed ? 'Güçlü' : 'Normal'} (${(analysis.volume.current/analysis.volume.average).toFixed(2)}x)`,
        `⚖️ Yan Trend Piyasası: Trend Gücü ${(analysis.trend.strength * 100).toFixed(2)}%`,
        `🎯 Hedef: $${takeProfit.toFixed(3)} (+${this.config.takeProfitPercent}%)`,
        `🛡️ Stop Loss: $${stopLoss.toFixed(3)} (-${this.config.stopLossPercent}%)`,
        `💡 Risk/Ödül Oranı: 1:${(this.config.takeProfitPercent/this.config.stopLossPercent).toFixed(2)}`
      ]
    };
  }

  private createSellSignal(analysis: any): TradingSignal {
    const stopLoss = this.currentPrice * (1 + this.config.stopLossPercent / 100);
    const takeProfit = this.currentPrice * (1 - this.config.takeProfitPercent / 100);
    
    this.currentPosition = {
      entryPrice: this.currentPrice,
      type: 'SELL',
      amount: this.calculatePositionSize(),
      timestamp: Date.now(),
      stopLoss,
      takeProfit,
      active: true,
      entryReason: 'Overbought Mean Reversion'
    };

    const strength = this.calculateSignalStrength(analysis, 'SELL');

    return {
      type: 'SELL',
      strength,
      price: this.currentPrice,
      timestamp: Date.now(),
      indicators: {
        rsi: analysis.rsi,
        macd: { macd: 0, signal: 0, histogram: 0 },
        ma50: analysis.bb.middle,
        ma200: analysis.bb.middle,
        volume: analysis.volume.current
      },
      reasons: [
        `📉 MEAN REVERSION SELL - Bollinger Üst Bandında`,
        `📊 RSI Overbought: ${analysis.rsi.toFixed(1)} (Hedef: >65)`,
        `📉 Fiyat BB Üst Bandından: ${(analysis.distances.upper * 100).toFixed(2)}% uzakta`,
        `📊 Volume Onayı: ${analysis.volume.confirmed ? 'Güçlü' : 'Normal'} (${(analysis.volume.current/analysis.volume.average).toFixed(2)}x)`,
        `⚖️ Yan Trend Piyasası: Trend Gücü ${(analysis.trend.strength * 100).toFixed(2)}%`,
        `🎯 Hedef: $${takeProfit.toFixed(3)} (-${this.config.takeProfitPercent}%)`,
        `🛡️ Stop Loss: $${stopLoss.toFixed(3)} (+${this.config.stopLossPercent}%)`,
        `💡 Risk/Ödül Oranı: 1:${(this.config.takeProfitPercent/this.config.stopLossPercent).toFixed(2)}`
      ]
    };
  }

  private calculateSignalStrength(analysis: any, type: 'BUY' | 'SELL'): number {
    let strength = 5; // Base strength

    // Volume strength
    if (analysis.volume.confirmed) strength += 2;
    
    // Trend confirmation (sideways is good for mean reversion)
    if (analysis.trend.sideways) strength += 2;
    
    // RSI extremes
    if (type === 'BUY' && analysis.rsi < 30) strength += 1;
    if (type === 'SELL' && analysis.rsi > 70) strength += 1;
    
    // Distance from bands
    const relevantDistance = type === 'BUY' ? analysis.distances.lower : analysis.distances.upper;
    if (relevantDistance > 0.02) strength += 1; // More than 2% from bands
    
    // Price action confirmation
    if ((type === 'BUY' && analysis.priceAction.bullishRejection) ||
        (type === 'SELL' && analysis.priceAction.bearishRejection)) {
      strength += 1;
    }

    return Math.min(10, strength);
  }

  private calculatePositionSize(): number {
    // Conservative position sizing: 2% risk per trade
    const riskAmount = this.currentBalance * 0.02;
    const stopLossDistance = this.currentPrice * (this.config.stopLossPercent / 100);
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
      exitReason = 'Take Profit - Mean Reversion Completed';
      this.closePosition(profit, exitReason);
    } else if (position.type === 'SELL' && this.currentPrice <= position.takeProfit) {
      profit = (position.entryPrice - this.currentPrice) * position.amount;
      exitReason = 'Take Profit - Mean Reversion Completed';
      this.closePosition(profit, exitReason);
    }
    
    // Check stop loss
    else if (position.type === 'BUY' && this.currentPrice <= position.stopLoss) {
      profit = (this.currentPrice - position.entryPrice) * position.amount;
      exitReason = 'Stop Loss - Mean Reversion Failed';
      this.closePosition(profit, exitReason);
    } else if (position.type === 'SELL' && this.currentPrice >= position.stopLoss) {
      profit = (position.entryPrice - this.currentPrice) * position.amount;
      exitReason = 'Stop Loss - Mean Reversion Failed';
      this.closePosition(profit, exitReason);
    }

    // Check time-based exit
    else if (Date.now() - position.timestamp > this.config.maxPositionTime * 60 * 1000) {
      profit = position.type === 'BUY' ? 
        (this.currentPrice - position.entryPrice) * position.amount :
        (position.entryPrice - this.currentPrice) * position.amount;
      exitReason = `Time Exit (${this.config.maxPositionTime}min)`;
      this.closePosition(profit, exitReason);
    }

    // Emergency exit if trend becomes too strong (>5%)
    const currentTrend = this.calculateTrendStrength();
    if (Math.abs(currentTrend) > 0.05) {
      profit = position.type === 'BUY' ? 
        (this.currentPrice - position.entryPrice) * position.amount :
        (position.entryPrice - this.currentPrice) * position.amount;
      exitReason = 'Emergency Exit - Strong Trend Detected';
      this.closePosition(profit, exitReason);
    }
  }

  private closePosition(profit: number, reason: string): void {
    if (!this.currentPosition) return;

    this.currentPosition.active = false;
    this.totalTrades++;
    this.totalProfit += profit;
    this.currentBalance += profit;

    // Update consecutive losses counter
    if (profit > 0) {
      this.winningTrades++;
      this.consecutiveLosses = 0; // Reset on win
    } else {
      this.consecutiveLosses++;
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
      totalTrades: this.totalTrades,
      consecutiveLosses: this.consecutiveLosses
    });

    this.currentPosition = null;

    // Reset consecutive losses after some time of no trading
    if (this.consecutiveLosses >= this.maxConsecutiveLosses) {
      setTimeout(() => {
        this.consecutiveLosses = 0;
      }, 60 * 60 * 1000); // Reset after 1 hour
    }
  }

  getPerformanceStats() {
    const winRate = this.totalTrades > 0 ? (this.winningTrades / this.totalTrades) * 100 : 0;
    const avgProfit = this.totalTrades > 0 ? this.totalProfit / this.totalTrades : 0;
    const currentDrawdown = this.peakBalance > 0 ? (this.peakBalance - this.currentBalance) / this.peakBalance * 100 : 0;

    return {
      strategy: 'Mean Reversion (Bollinger Bands + Volume)',
      totalTrades: this.totalTrades,
      winningTrades: this.winningTrades,
      winRate: winRate,
      totalProfit: this.totalProfit,
      averageProfitPerTrade: avgProfit,
      currentBalance: this.currentBalance,
      maxDrawdown: this.maxDrawdown,
      currentDrawdown: currentDrawdown,
      activePosition: this.currentPosition,
      consecutiveLosses: this.consecutiveLosses,
      returnsPercent: ((this.currentBalance - 1000) / 1000) * 100,
      riskManagement: {
        stopAfterConsecutiveLosses: this.consecutiveLosses >= this.maxConsecutiveLosses,
        maxAllowedLosses: this.maxConsecutiveLosses
      }
    };
  }
}
