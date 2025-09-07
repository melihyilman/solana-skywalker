# 🚀 Solana Skywalker Trading Bot

Solana (SOL/USDT) için gelişmiş teknik analiz ve otomatik sinyal üretimi yapan profesyonel trading botu.

## 🎯 Özellikler

### Teknik İndikatörler
- **RSI (Relative Strength Index)**: Aşırı alım/satım bölgelerini tespit
- **MACD**: Trend değişimlerini yakala
- **Moving Averages (MA50/MA200)**: Golden/Death Cross sinyalleri
- **Bollinger Bands**: Volatilite analizi
- **Stochastic Oscillator**: Momentum analizi
- **Volume Analysis**: Hacim bazlı onaylama

### Trading Sinyalleri
- Gerçek zamanlı AL/SAT/BEKLE sinyalleri
- Sinyal gücü göstergesi (1-5 seviye)
- Detaylı sinyal açıklamaları
- Çoklu indikatör konfirmasyonu

### Formasyon Tespiti
- Hammer ve Doji mum formasyonları
- Engulfing pattern
- Trend kanalları
- Dinamik destek/direnç seviyeleri

### Gerçek Zamanlı Veri
- Binance WebSocket üzerinden canlı fiyat akışı
- 1m, 5m, 15m zaman aralıkları
- Otomatik yeniden bağlanma

## 📦 Kurulum

```bash
# Bağımlılıkları yükle
npm install

# Development modunda çalıştır
npm run dev

# Production build
npm run build
npm start
```

## 🌐 Kullanım

1. Server başlatıldıktan sonra tarayıcınızda açın:
   ```
   http://localhost:3000
   ```

2. Dashboard üzerinden:
   - Anlık fiyat ve piyasa verilerini takip edin
   - Trading sinyallerini görüntüleyin
   - Teknik indikatör değerlerini izleyin
   - Tespit edilen formasyonları inceleyin

## 📊 API Endpoints

- `GET /api/status` - Sistem durumu
- `GET /api/signals` - Son 50 sinyal
- `GET /api/candles/:interval` - Mum verileri
- `GET /api/analysis` - Anlık analiz

## 🔧 Konfigürasyon

`.env` dosyasında:
```env
PORT=3000
SYMBOL=SOLUSDT
INTERVAL=1m
```

## 📈 Trading Stratejisi

### Alım Sinyali Kriterleri:
- RSI < 30 (Aşırı satım)
- MACD golden cross
- MA50 > MA200
- Destek seviyesine yakınlık
- Yüksek hacim onayı

### Satım Sinyali Kriterleri:
- RSI > 70 (Aşırı alım)
- MACD death cross
- MA50 < MA200
- Direnç seviyesine yakınlık

## ⚠️ Risk Uyarısı

Bu bot sadece eğitim ve araştırma amaçlıdır. Gerçek para ile işlem yapmadan önce:
- Kendi araştırmanızı yapın
- Risk yönetimi uygulayın
- Sadece kaybetmeyi göze alabileceğiniz parayla işlem yapın

## 🛠️ Teknolojiler

- **Backend**: Node.js, TypeScript, Express
- **WebSocket**: Socket.io, Binance WS API
- **Frontend**: HTML5, Chart.js
- **Analiz**: Özel teknik indikatör kütüphanesi