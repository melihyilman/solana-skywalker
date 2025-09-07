import WebSocket from 'ws';
import { EventEmitter } from 'events';
import { Candlestick, MarketData } from '../types/trading';

export class BinanceWebSocketService extends EventEmitter {
  private ws: WebSocket | null = null;
  private symbol: string;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 5000;
  private pingInterval: NodeJS.Timeout | null = null;

  constructor(symbol: string = 'solusdt') {
    super();
    this.symbol = symbol.toLowerCase();
  }

  connect(): void {
    const streams = [
      // SOL streams
      `${this.symbol}@kline_1m`,
      `${this.symbol}@kline_3m`,
      `${this.symbol}@kline_5m`,
      `${this.symbol}@kline_15m`,
      `${this.symbol}@kline_1h`,
      `${this.symbol}@ticker`,
      `${this.symbol}@depth20@100ms`,
      // BTC streams
      'btcusdt@kline_1m',
      'btcusdt@ticker'
    ].join('/');

    const wsUrl = `wss://stream.binance.com:9443/stream?streams=${streams}`;
    
    //console.log(`Connecting to Binance WebSocket for ${this.symbol.toUpperCase()} + BTC...`);
    
    this.ws = new WebSocket(wsUrl);

    this.ws.on('open', () => {
      //console.log('WebSocket connection established');
      this.reconnectAttempts = 0;
      this.setupPing();
      this.emit('connected');
    });

    this.ws.on('message', (data: WebSocket.Data) => {
      try {
        const message = JSON.parse(data.toString());
        this.handleMessage(message);
      } catch (error) {
        console.error('Error parsing WebSocket message:', error);
      }
    });

    this.ws.on('error', (error) => {
      console.error('WebSocket error:', error);
      this.emit('error', error);
    });

    this.ws.on('close', () => {
      //console.log('WebSocket connection closed');
      this.cleanup();
      this.emit('disconnected');
      this.attemptReconnect();
    });
  }

  private handleMessage(message: any): void {
    if (!message.data) return;

    const { stream, data } = message;
    
    if (stream.includes('@kline')) {
      const interval = stream.split('_')[1];
      const candlestick = this.parseKlineData(data);
      
      // Check if this is BTC or SOL
      if (stream.startsWith('btcusdt@')) {
        this.emit('btc_candlestick', { interval, data: candlestick });
      } else {
        this.emit('candlestick', { interval, data: candlestick });
      }
    } else if (stream.includes('@ticker')) {
      const marketData = this.parseTickerData(data);
      
      // Check if this is BTC or SOL
      if (stream.startsWith('btcusdt@')) {
        this.emit('btc_ticker', marketData);
      } else {
        this.emit('ticker', marketData);
      }
    } else if (stream.includes('@depth')) {
      // Order book sadece SOL için
      this.emit('orderbook', data);
    }
  }

  private parseKlineData(data: any): Candlestick {
    const k = data.k;
    return {
      time: k.t,
      open: parseFloat(k.o),
      high: parseFloat(k.h),
      low: parseFloat(k.l),
      close: parseFloat(k.c),
      volume: parseFloat(k.v),
      isFinal: k.x
    };
  }

  private parseTickerData(data: any): MarketData {
    return {
      symbol: data.s,
      price: parseFloat(data.c),
      change24h: parseFloat(data.p),
      volume24h: parseFloat(data.v),
      high24h: parseFloat(data.h),
      low24h: parseFloat(data.l),
      timestamp: Date.now()
    };
  }

  private setupPing(): void {
    this.pingInterval = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.ping();
      }
    }, 30000);
  }

  private cleanup(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private attemptReconnect(): void {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      this.reconnectAttempts++;
      //console.log(`Attempting to reconnect (${this.reconnectAttempts}/${this.maxReconnectAttempts})...`);
      setTimeout(() => this.connect(), this.reconnectDelay);
    } else {
      console.error('Max reconnection attempts reached');
      this.emit('max_reconnect_failed');
    }
  }

  disconnect(): void {
    this.cleanup();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  getHistoricalData(interval: string = '1m', limit: number = 100): Promise<Candlestick[]> {
    return fetch(`https://api.binance.com/api/v3/klines?symbol=${this.symbol.toUpperCase()}&interval=${interval}&limit=${limit}`)
      .then(res => res.json())
      .then(data => data.map((k: any) => ({
        time: k[0],
        open: parseFloat(k[1]),
        high: parseFloat(k[2]),
        low: parseFloat(k[3]),
        close: parseFloat(k[4]),
        volume: parseFloat(k[5])
      })));
  }
}