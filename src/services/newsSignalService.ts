import { EventEmitter } from 'events';

export interface NewsSignal {
  type: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  strength: number; // 1-5
  category: string;
  keywords: string[];
  headline: string;
  sentiment: number; // -1 to 1
  timestamp: number;
  source?: string;
}

export class NewsSignalService extends EventEmitter {
  private bullishKeywords = [
    // Teknolojik gelişmeler
    'firedancer', '100k', 'tps', 'upgrade', 'development', 'innovation',
    'breakthrough', 'scaling', 'performance', 'optimization',
    
    // DeFi/NFT büyümesi
    'defi', 'nft', 'ecosystem', 'tvl', 'total value locked', 'growth',
    'adoption', 'dapp', 'volume', 'activity',
    
    // Kurumsal yatırımlar
    'institutional', 'investment', 'etf', 'fund', 'backing', 'partnership',
    'enterprise', 'corporate', 'venture capital', 'funding',
    
    // Pozitif gelişmeler
    'launch', 'mainnet', 'integration', 'collaboration', 'alliance',
    'expansion', 'milestone', 'achievement', 'success'
  ];

  private bearishKeywords = [
    // Ağ sorunları
    'outage', 'downtime', 'network issues', 'halt', 'congestion',
    'bug', 'exploit', 'hack', 'vulnerability', 'security',
    
    // Düzenleyici baskılar
    'regulation', 'ban', 'restriction', 'lawsuit', 'sec', 'investigation',
    'compliance', 'crackdown', 'prohibited', 'illegal',
    
    // Piyasa düşüşü
    'crash', 'dump', 'sell-off', 'liquidation', 'bearish', 'decline',
    'drop', 'fall', 'plunge', 'correction'
  ];

  private lastNewsCheck = 0;
  private newsCheckInterval = 60000; // 1 dakika
  private simulatedNews: Array<{headline: string, sentiment: number, keywords: string[]}> = [];

  constructor() {
    super();
    this.initializeSimulatedNews();
    this.startNewsMonitoring();
  }

  private initializeSimulatedNews() {
    // Solana ile ilgili simüle edilmiş haber başlıkları
    this.simulatedNews = [
      {
        headline: "Solana Labs Announces Firedancer Testnet Performance Breakthrough",
        sentiment: 0.8,
        keywords: ['firedancer', 'performance', 'breakthrough', 'testnet']
      },
      {
        headline: "Major DeFi Protocol Chooses Solana for Low-Cost Transactions",
        sentiment: 0.7,
        keywords: ['defi', 'protocol', 'low-cost', 'transactions']
      },
      {
        headline: "Solana Network Experiences Brief Congestion Issues",
        sentiment: -0.6,
        keywords: ['network', 'congestion', 'issues']
      },
      {
        headline: "Institutional Fund Adds $50M SOL to Portfolio",
        sentiment: 0.9,
        keywords: ['institutional', 'fund', 'portfolio', 'investment']
      },
      {
        headline: "New NFT Marketplace Launches on Solana Ecosystem",
        sentiment: 0.6,
        keywords: ['nft', 'marketplace', 'ecosystem', 'launch']
      },
      {
        headline: "Crypto Regulations Tighten, Impact on Solana Unclear",
        sentiment: -0.4,
        keywords: ['regulation', 'tighten', 'impact']
      },
      {
        headline: "Solana TVL Reaches New All-Time High of $12B",
        sentiment: 0.8,
        keywords: ['tvl', 'all-time high', 'growth']
      },
      {
        headline: "Large Whale Dumps 1M SOL Tokens on Exchange",
        sentiment: -0.7,
        keywords: ['whale', 'dump', 'tokens', 'sell-off']
      },
      {
        headline: "Solana Validator Performance Improves 25% After Update",
        sentiment: 0.7,
        keywords: ['validator', 'performance', 'improves', 'update']
      },
      {
        headline: "Security Researchers Find Minor Bug in Solana Smart Contract",
        sentiment: -0.3,
        keywords: ['security', 'bug', 'smart contract']
      }
    ];
  }

  private startNewsMonitoring() {
    setInterval(() => {
      this.checkForNews();
    }, this.newsCheckInterval);
  }

  private checkForNews() {
    const now = Date.now();
    
    // Simulate news with 15% probability each minute
    if (Math.random() < 0.15) {
      const randomNews = this.simulatedNews[Math.floor(Math.random() * this.simulatedNews.length)];
      this.analyzeNews(randomNews.headline, randomNews.keywords, randomNews.sentiment);
    }
  }

  private analyzeNews(headline: string, keywords: string[], baseSentiment: number) {
    let bullishScore = 0;
    let bearishScore = 0;
    let matchedKeywords: string[] = [];

    // Check for bullish keywords
    this.bullishKeywords.forEach(keyword => {
      if (headline.toLowerCase().includes(keyword.toLowerCase()) || 
          keywords.some(k => k.toLowerCase().includes(keyword.toLowerCase()))) {
        bullishScore += 1;
        matchedKeywords.push(keyword);
      }
    });

    // Check for bearish keywords  
    this.bearishKeywords.forEach(keyword => {
      if (headline.toLowerCase().includes(keyword.toLowerCase()) ||
          keywords.some(k => k.toLowerCase().includes(keyword.toLowerCase()))) {
        bearishScore += 1;
        matchedKeywords.push(keyword);
      }
    });

    // Calculate signal based on sentiment and keyword matching
    let signalType: 'BULLISH' | 'BEARISH' | 'NEUTRAL' = 'NEUTRAL';
    let strength = 1;

    if (bullishScore > bearishScore && baseSentiment > 0.3) {
      signalType = 'BULLISH';
      strength = Math.min(5, Math.ceil((bullishScore + baseSentiment * 2) / 2));
    } else if (bearishScore > bullishScore && baseSentiment < -0.3) {
      signalType = 'BEARISH';
      strength = Math.min(5, Math.ceil((bearishScore + Math.abs(baseSentiment) * 2) / 2));
    }

    // Only emit signals with strength >= 2
    if (strength >= 2) {
      const signal: NewsSignal = {
        type: signalType,
        strength,
        category: this.categorizeNews(matchedKeywords),
        keywords: matchedKeywords,
        headline,
        sentiment: baseSentiment,
        timestamp: Date.now(),
        source: 'News Analysis'
      };

      //console.log(`📰 News Signal: ${signalType} (${strength}/5) - ${headline.substring(0, 60)}...`);
      this.emit('news_signal', signal);
    }
  }

  private categorizeNews(keywords: string[]): string {
    if (keywords.some(k => ['firedancer', 'tps', 'performance', 'upgrade'].includes(k))) {
      return 'Teknolojik Gelişme';
    }
    if (keywords.some(k => ['defi', 'nft', 'tvl', 'ecosystem'].includes(k))) {
      return 'Ekosistem Büyümesi';
    }
    if (keywords.some(k => ['institutional', 'etf', 'fund', 'investment'].includes(k))) {
      return 'Kurumsal Yatırım';
    }
    if (keywords.some(k => ['outage', 'bug', 'hack', 'security'].includes(k))) {
      return 'Teknik Sorun';
    }
    if (keywords.some(k => ['regulation', 'ban', 'sec', 'lawsuit'].includes(k))) {
      return 'Düzenleyici Gelişme';
    }
    if (keywords.some(k => ['whale', 'dump', 'sell-off', 'liquidation'].includes(k))) {
      return 'Piyasa Hareketi';
    }
    return 'Genel';
  }

  // Manual news injection for testing
  injectNews(headline: string, sentiment: number = 0) {
    const keywords = headline.toLowerCase().split(' ');
    this.analyzeNews(headline, keywords, sentiment);
  }
}