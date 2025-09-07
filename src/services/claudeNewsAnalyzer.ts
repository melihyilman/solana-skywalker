import Anthropic from '@anthropic-ai/sdk';
import axios from 'axios';
import { EventEmitter } from 'events';
import dotenv from 'dotenv';

dotenv.config();

export interface ClaudeNewsSignal {
  type: 'BULLISH' | 'BEARISH' | 'NEUTRAL';
  strength: number; // 1-5
  headline: string;
  summary: string;
  impact: string;
  reasons: string[];
  sentiment: number; // -1 to 1
  timestamp: number;
  source: string;
}

export class ClaudeNewsAnalyzer extends EventEmitter {
  private anthropic: Anthropic;
  private checkInterval: NodeJS.Timeout | null = null;
  private lastCheck = 0;
  private newsCheckFrequency = 60000; // 1 dakika
  private analyzedNews = new Set<string>(); // Prevent duplicate analysis

  constructor() {
    super();
    this.anthropic = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY || '',
    });
    
    if (!process.env.ANTHROPIC_API_KEY) {
      console.error('⚠️ ANTHROPIC_API_KEY not found in environment');
    } else {
      //console.log('✅ Claude News Analyzer initialized');
      this.startNewsMonitoring();
      this.fetchInitialNews(); // Fetch news on startup
    }
  }

  private async fetchInitialNews() {
    //console.log('📰 Fetching initial Solana news...');
    const news = await this.fetchSolanaNews();
    if (news.length > 0) {
      //console.log(`Found ${news.length} news items to analyze`);
      for (const item of news.slice(0, 3)) { // Analyze top 3 news
        await this.analyzeNewsWithClaude(item);
      }
    }
  }

  private startNewsMonitoring() {
    // Check for news every minute
    this.checkInterval = setInterval(async () => {
      await this.checkForLatestNews();
    }, this.newsCheckFrequency);
  }

  private async checkForLatestNews() {
    //console.log('🔍 Checking for latest Solana news...');
    const news = await this.fetchSolanaNews();
    
    // Analyze new news items only
    for (const item of news) {
      if (!this.analyzedNews.has(item.title)) {
        this.analyzedNews.add(item.title);
        await this.analyzeNewsWithClaude(item);
        break; // Analyze one news item per cycle to avoid API limits
      }
    }
  }

  private async fetchSolanaNews(): Promise<any[]> {
    try {
      // Using CryptoCompare News API (free tier)
      const response = await axios.get('https://min-api.cryptocompare.com/data/v2/news/', {
        params: {
          categories: 'SOL,Solana,Blockchain',
          excludeCategories: 'Sponsored'
        }
      });
      
      const allNews = response.data.Data || [];
      
      // Filter for Solana-related news
      const solanaNews = allNews.filter((item: any) => {
        const text = (item.title + ' ' + item.body).toLowerCase();
        return text.includes('solana') || text.includes('sol ') || text.includes('$sol');
      });
      
      return solanaNews.slice(0, 10); // Return top 10 news
    } catch (error) {
      console.error('Error fetching news:', error);
      
      // Fallback: Use mock news for testing
      return this.getMockNews();
    }
  }

  private getMockNews() {
    return [
      {
        title: "Solana Network Sees Record Transaction Volume Amid DeFi Boom",
        body: "The Solana blockchain has processed over 100 million transactions in the past 24 hours, marking a new milestone for the network.",
        published_on: Date.now() / 1000,
        source: "Mock News"
      },
      {
        title: "Major Investment Fund Adds $200M in SOL to Portfolio",
        body: "A leading institutional investor has announced a significant allocation to Solana, citing the network's scalability and growing ecosystem.",
        published_on: Date.now() / 1000,
        source: "Mock News"
      },
      {
        title: "Solana Faces Brief Network Congestion During Peak Trading",
        body: "The Solana network experienced temporary congestion issues during high trading volume, but validators quickly resolved the issue.",
        published_on: Date.now() / 1000,
        source: "Mock News"
      }
    ];
  }

  private async analyzeNewsWithClaude(newsItem: any) {
    try {
      const prompt = `
Sen bir kripto para uzmanısın. Aşağıdaki Solana (SOL) ile ilgili haberi analiz et ve yatırımcılar için önemini değerlendir.

Haber Başlığı: ${newsItem.title}
Haber İçeriği: ${newsItem.body || newsItem.title}
Tarih: ${new Date(newsItem.published_on * 1000).toLocaleString('tr-TR')}

Lütfen bu haberi şu kriterlere göre analiz et:

1. Bu haber Solana için BULLISH (yükseliş), BEARISH (düşüş) veya NEUTRAL (nötr) mü?
2. 1-5 arası güç değeri (1=zayıf, 5=çok güçlü)
3. Sentiment değeri (-1 ile +1 arası, -1=çok negatif, +1=çok pozitif)
4. Haberin Solana fiyatına potansiyel etkisi nedir?
5. Bu haberin arkasındaki ana nedenler nelerdir? (3-4 madde)

Yanıtını JSON formatında ver:
{
  "type": "BULLISH/BEARISH/NEUTRAL",
  "strength": 1-5,
  "sentiment": -1 ile 1 arası,
  "impact": "kısa açıklama",
  "reasons": ["neden1", "neden2", "neden3"],
  "summary": "haberin özeti (1-2 cümle)"
}`;

      const response = await this.anthropic.messages.create({
        model: 'claude-3-haiku-20240307',
        max_tokens: 500,
        temperature: 0.3,
        messages: [
          {
            role: 'user',
            content: prompt
          }
        ]
      });

      const content = response.content[0];
      if (content.type === 'text') {
        try {
          // Extract JSON from response
          const jsonMatch = content.text.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const analysis = JSON.parse(jsonMatch[0]);
            
            const signal: ClaudeNewsSignal = {
              type: analysis.type || 'NEUTRAL',
              strength: Math.min(5, Math.max(1, analysis.strength || 1)),
              headline: newsItem.title,
              summary: analysis.summary || newsItem.title.substring(0, 100),
              impact: analysis.impact || 'Belirsiz etki',
              reasons: analysis.reasons || ['Haber analiz edildi'],
              sentiment: Math.min(1, Math.max(-1, analysis.sentiment || 0)),
              timestamp: Date.now(),
              source: newsItem.source || 'Crypto News'
            };
            
    //console.log("Multiline comment replaced");
            
            this.emit('claude_news_signal', signal);
            return signal;
          }
        } catch (parseError) {
          console.error('Error parsing Claude response:', parseError);
        }
      }
    } catch (error: any) {
      console.error('Claude API Error - using fallback analysis');
      
      // Fallback to enhanced analysis if Claude fails
      this.performEnhancedAnalysis(newsItem);
    }
  }

  private performEnhancedAnalysis(newsItem: any) {
    const text = (newsItem.title + ' ' + (newsItem.body || '')).toLowerCase();
    
    // Enhanced keyword analysis based on solana.txt
    const strongBullish = ['breakthrough', 'institutional', 'etf', 'adoption', 'tvl', 'partnership', 'upgrade', 'mainnet'];
    const bullishKeywords = ['rise', 'surge', 'gain', 'rally', 'bullish', 'growth', 'investment', 'positive', 'increase'];
    const strongBearish = ['hack', 'exploit', 'outage', 'crash', 'sec', 'lawsuit', 'ban', 'regulation'];
    const bearishKeywords = ['fall', 'drop', 'bearish', 'concern', 'issue', 'problem', 'decline', 'negative'];
    
    let bullishScore = 0;
    let bearishScore = 0;
    let reasons: string[] = [];
    
    // Check strong keywords (worth 2 points)
    strongBullish.forEach(keyword => {
      if (text.includes(keyword)) {
        bullishScore += 2;
        reasons.push(`Güçlü pozitif: ${keyword}`);
      }
    });
    
    strongBearish.forEach(keyword => {
      if (text.includes(keyword)) {
        bearishScore += 2;
        reasons.push(`Güçlü negatif: ${keyword}`);
      }
    });
    
    // Check normal keywords (worth 1 point)
    bullishKeywords.forEach(keyword => {
      if (text.includes(keyword)) bullishScore++;
    });
    
    bearishKeywords.forEach(keyword => {
      if (text.includes(keyword)) bearishScore++;
    });
    
    // Determine signal type and strength
    let type: 'BULLISH' | 'BEARISH' | 'NEUTRAL' = 'NEUTRAL';
    let strength = 1;
    let sentiment = 0;
    
    if (bullishScore > bearishScore + 2) {
      type = 'BULLISH';
      strength = Math.min(5, Math.ceil(bullishScore / 2));
      sentiment = Math.min(1, bullishScore / 10);
      if (reasons.length === 0) reasons.push('Pozitif kelimeler tespit edildi');
    } else if (bearishScore > bullishScore + 2) {
      type = 'BEARISH';
      strength = Math.min(5, Math.ceil(bearishScore / 2));
      sentiment = Math.max(-1, -bearishScore / 10);
      if (reasons.length === 0) reasons.push('Negatif kelimeler tespit edildi');
    } else {
      reasons.push('Karışık sinyaller');
    }
    
    // Add more context reasons
    if (text.includes('solana') && text.includes('network')) {
      reasons.push('Ağ ile ilgili haber');
    }
    if (text.includes('defi') || text.includes('nft')) {
      reasons.push('Ekosistem gelişimi');
    }
    if (text.includes('price') || text.includes('$')) {
      reasons.push('Fiyat hareketi haberi');
    }
    
    const signal: ClaudeNewsSignal = {
      type,
      strength,
      headline: newsItem.title,
      summary: newsItem.body ? newsItem.body.substring(0, 150) + '...' : newsItem.title,
      impact: type === 'BULLISH' ? 'Fiyat artışı beklentisi' : 
              type === 'BEARISH' ? 'Fiyat düşüşü riski' : 
              'Belirsiz etki',
      reasons: reasons.slice(0, 3),
      sentiment,
      timestamp: Date.now(),
      source: newsItem.source || 'Crypto News'
    };
    
    //console.log("Multiline comment replaced");
    
    this.emit('claude_news_signal', signal);
  }

  private performBasicAnalysis(newsItem: any) {
    const text = (newsItem.title + ' ' + (newsItem.body || '')).toLowerCase();
    
    const bullishKeywords = ['rise', 'surge', 'gain', 'rally', 'bullish', 'growth', 'adoption', 'partnership', 'investment', 'upgrade'];
    const bearishKeywords = ['fall', 'drop', 'crash', 'bearish', 'concern', 'issue', 'problem', 'hack', 'exploit', 'regulation'];
    
    let bullishScore = 0;
    let bearishScore = 0;
    
    bullishKeywords.forEach(keyword => {
      if (text.includes(keyword)) bullishScore++;
    });
    
    bearishKeywords.forEach(keyword => {
      if (text.includes(keyword)) bearishScore++;
    });
    
    const signal: ClaudeNewsSignal = {
      type: bullishScore > bearishScore ? 'BULLISH' : bearishScore > bullishScore ? 'BEARISH' : 'NEUTRAL',
      strength: Math.min(3, Math.max(bullishScore, bearishScore)),
      headline: newsItem.title,
      summary: newsItem.title.substring(0, 100),
      impact: 'Otomatik analiz',
      reasons: ['Anahtar kelime analizi yapıldı'],
      sentiment: (bullishScore - bearishScore) / 5,
      timestamp: Date.now(),
      source: newsItem.source || 'News Feed'
    };
    
    this.emit('claude_news_signal', signal);
  }

  stop() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }
}