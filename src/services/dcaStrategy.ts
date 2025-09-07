import { Candlestick, TradingSignal } from '../types/trading';
import { TechnicalIndicators } from '../indicators/technicalIndicators';
import { EventEmitter } from 'events';

interface DCAPosition {
  entryPrice: number;
  amount: number;
  timestamp: number;
  active: boolean;
}

interface DCAConfig {
  baseAmount: number; // Initial buy amount in USDT
  maxPositions: number; // Maximum number of DCA positions
  dropPercentage: number; // Price drop % to trigger next DCA buy
  takeProfitPercentage: number; // Take profit %
  maxDrawdown: number; // Maximum allowed drawdown %
}

export class DCAStrategy extends EventEmitter {
  private positions: DCAPosition[] = [];
  private config: DCAConfig;
  private currentPrice: number = 0;
  private recentCandles: Candlestick[] = [];
  private isActive: boolean = false;
  private totalProfit: number = 0;
  private totalTrades: number = 0;
  private winningTrades: number = 0;
  private averageEntryPrice: number = 0;
  private totalInvested: number = 0;

  constructor() {
    super();
    this.config = {
      baseAmount: 100, // Start with $100
      maxPositions: 5, // Maximum 5 DCA positions
      dropPercentage: 2.5, // Buy more every 2.5% drop
      takeProfitPercentage: 3, // Take profit at 3%
      maxDrawdown: 15 // Stop DCA if down more than 15%
    };
  }

  updatePrice(candlestick: Candlestick): void {
    this.currentPrice = candlestick.close;
    this.recentCandles.push(candlestick);
    
    if (this.recentCandles.length > 200) {
      this.recentCandles.shift();
    }

    // Start DCA if we have enough data and no active positions
    if (this.recentCandles.length >= 50 && this.positions.length === 0) {
      this.initializeDCA();
    }

    // Check for DCA triggers
    if (this.isActive) {
      this.checkDCATriggers();
    }
  }

  private initializeDCA(): void {
    const trend = this.analyzeTrend();
    
    // Only start DCA in neutral or slightly bearish conditions
    if (trend > 0.05) {
      return; // Too bullish to start DCA
    }

    this.isActive = true;
    //console.log("Multiline comment replaced");
  }

  private checkDCATriggers(): void {
    // Check for initial entry or DCA entry
    if (this.positions.length === 0) {
      this.enterInitialPosition();
    } else {
      this.checkDCAEntry();
      this.checkTakeProfit();
    }
  }

  private enterInitialPosition(): void {
    const rsi = this.calculateRSI();
    
    // Enter initial position when RSI < 45 (not oversold but starting to decline)
    if (rsi < 45) {
      this.addPosition(this.config.baseAmount);
    //console.log("Multiline comment replaced");
    }
  }

  private checkDCAEntry(): void {
    if (this.positions.length >= this.config.maxPositions) {
      return; // Max positions reached
    }

    const currentDrawdown = this.getCurrentDrawdown();
    
    // Stop DCA if drawdown too high
    if (currentDrawdown > this.config.maxDrawdown) {
      //console.log(`🛑 DCA DURDURULDU: Max drawdown (${currentDrawdown.toFixed(1)}%) aşıldı`);
      return;
    }

    // Check if price dropped enough for next DCA
    const dropFromAverage = ((this.averageEntryPrice - this.currentPrice) / this.averageEntryPrice) * 100;
    
    if (dropFromAverage >= this.config.dropPercentage) {
      // Calculate DCA amount (increasing with each position for faster recovery)
      const dcaAmount = this.config.baseAmount * (1 + (this.positions.length * 0.5));
      this.addPosition(dcaAmount);
      
    //console.log("Multiline comment replaced");
    }
  }

  private checkTakeProfit(): void {
    if (this.positions.length === 0) return;

    const profitPercent = ((this.currentPrice - this.averageEntryPrice) / this.averageEntryPrice) * 100;
    
    if (profitPercent >= this.config.takeProfitPercentage) {
      this.closeAllPositions();
      
      const profit = this.totalInvested * (profitPercent / 100);
      this.totalProfit += profit;
      this.totalTrades++;
      this.winningTrades++;
      
    //console.log("Multiline comment replaced");
      
      // Emit take profit signal
      this.emitTakeProfitSignal(profit, profitPercent);
    }
  }

  private addPosition(amount: number): void {
    this.positions.push({
      entryPrice: this.currentPrice,
      amount,
      timestamp: Date.now(),
      active: true
    });

    this.totalInvested += amount;
    this.calculateAverageEntry();

    // Emit DCA buy signal
    const signal: TradingSignal = {
      type: 'BUY',
      strength: 9, // DCA signals are very reliable
      price: this.currentPrice,
      timestamp: Date.now(),
      indicators: {
        rsi: this.calculateRSI(),
        macd: { macd: 0, signal: 0, histogram: 0 },
        ma50: this.currentPrice,
        ma200: this.currentPrice,
        volume: 0
      },
      reasons: [
        `📊 DCA BUY stratejisi (${this.positions.length}/${this.config.maxPositions})`,
        `💰 Miktar: $${amount.toFixed(2)}`,
        `📈 Ortalama giriş: $${this.averageEntryPrice.toFixed(3)}`,
        `🎯 Hedef kar: %${this.config.takeProfitPercentage}`,
        `💵 Toplam yatırım: $${this.totalInvested.toFixed(2)}`
      ]
    };

    this.emit('dca_signal', signal);
  }

  private closeAllPositions(): void {
    this.positions = [];
    this.totalInvested = 0;
    this.averageEntryPrice = 0;
  }

  private calculateAverageEntry(): void {
    if (this.positions.length === 0) {
      this.averageEntryPrice = 0;
      return;
    }

    let totalValue = 0;
    let totalAmount = 0;

    for (const pos of this.positions) {
      totalValue += pos.entryPrice * pos.amount;
      totalAmount += pos.amount;
    }

    this.averageEntryPrice = totalValue / totalAmount;
  }

  private getCurrentDrawdown(): number {
    if (this.averageEntryPrice === 0) return 0;
    return Math.max(0, ((this.averageEntryPrice - this.currentPrice) / this.averageEntryPrice) * 100);
  }

  private calculateRSI(): number {
    if (this.recentCandles.length < 14) return 50;
    
    const closes = this.recentCandles.map(c => c.close);
    const rsi = TechnicalIndicators.calculateRSI(closes, 14);
    return rsi[rsi.length - 1] || 50;
  }

  private analyzeTrend(): number {
    if (this.recentCandles.length < 20) return 0;

    const closes = this.recentCandles.slice(-20).map(c => c.close);
    const firstPrice = closes[0];
    const lastPrice = closes[closes.length - 1];
    
    return (lastPrice - firstPrice) / firstPrice;
  }

  private emitTakeProfitSignal(profit: number, profitPercent: number): void {
    const signal: TradingSignal = {
      type: 'SELL',
      strength: 10, // Take profit signals are maximum strength
      price: this.currentPrice,
      timestamp: Date.now(),
      indicators: {
        rsi: this.calculateRSI(),
        macd: { macd: 0, signal: 0, histogram: 0 },
        ma50: this.currentPrice,
        ma200: this.currentPrice,
        volume: 0
      },
      reasons: [
        `🎉 DCA KAR AL hedefine ulaşıldı`,
        `💚 Kar: $${profit.toFixed(2)} (%${profitPercent.toFixed(1)})`,
        `📊 Pozisyon sayısı: ${this.positions.length}`,
        `💰 Ortalama giriş: $${this.averageEntryPrice.toFixed(3)}`,
        `🎯 Başarılı DCA stratejisi tamamlandı`
      ]
    };

    this.emit('dca_signal', signal);
  }

  generateSignal(): TradingSignal | null {
    if (!this.isActive || this.recentCandles.length < 20) {
      return null;
    }

    const rsi = this.calculateRSI();
    const trend = this.analyzeTrend();

    // Generate signals only in appropriate market conditions
    if (this.positions.length === 0) {
      // Looking for initial entry
      if (rsi < 50 && trend < 0.02) {
        return {
          type: 'BUY',
          strength: 6,
          price: this.currentPrice,
          timestamp: Date.now(),
          indicators: {
            rsi: rsi,
            macd: { macd: 0, signal: 0, histogram: 0 },
            ma50: this.currentPrice,
            ma200: this.currentPrice,
            volume: 0
          },
          reasons: [
            `📊 DCA başlangıç fırsatı (RSI: ${rsi.toFixed(1)})`,
            `🎯 Nötr/düşüş trendi`,
            `💰 Başlangıç miktarı: $${this.config.baseAmount}`,
            `📈 Ortalama maliyetli strateji`
          ]
        };
      }
    }

    return null;
  }

  getDCAStatus() {
    return {
      isActive: this.isActive,
      totalPositions: this.positions.length,
      maxPositions: this.config.maxPositions,
      totalInvested: this.totalInvested,
      averageEntryPrice: this.averageEntryPrice,
      currentDrawdown: this.getCurrentDrawdown(),
      totalProfit: this.totalProfit,
      totalTrades: this.totalTrades,
      winRate: this.totalTrades > 0 ? (this.winningTrades / this.totalTrades) * 100 : 0,
      config: this.config
    };
  }

  resetDCA(): void {
    this.positions = [];
    this.isActive = false;
    this.totalInvested = 0;
    this.averageEntryPrice = 0;
    this.totalProfit = 0;
    //console.log('📊 DCA strategy reset edildi');
  }
}