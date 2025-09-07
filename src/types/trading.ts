export interface Candlestick {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  isFinal?: boolean;
}

export interface TradingSignal {
  type: 'BUY' | 'SELL' | 'HOLD';
  strength: number;
  price: number;
  timestamp: number;
  indicators: {
    rsi?: number;
    macd?: {
      macd: number;
      signal: number;
      histogram: number;
    };
    ma50?: number;
    ma200?: number;
    volume?: number;
  };
  reasons: string[];
}

export interface MarketData {
  symbol: string;
  price: number;
  change24h: number;
  volume24h: number;
  high24h: number;
  low24h: number;
  timestamp: number;
}

export interface TechnicalIndicators {
  rsi: number[];
  macd: {
    macd: number[];
    signal: number[];
    histogram: number[];
  };
  sma50: number[];
  sma200: number[];
  ema12: number[];
  ema26: number[];
  bollinger: {
    upper: number[];
    middle: number[];
    lower: number[];
  };
}