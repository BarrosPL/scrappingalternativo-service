require('dotenv').config();
const express = require('express');
const axios = require('axios');
const cors = require('cors');

const app = express();

// Middlewares
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Configurações
const PORT = process.env.PORT || 3000;
const SCRAPINGBEE_API_KEY = process.env.SCRAPINGBEE_API_KEY || 'MEDDGCRTTRJY8Q7YZILVP54SKPX5QK7ZIT2D4KQC356S8MNFY3EVYTWEDGMGRXWG9QUM9TNRIN0YNXOK';

// Health Check
app.get('/', (req, res) => {
  res.json({ 
    status: 'online', 
    service: 'ScrapingBee Microservice',
    timestamp: new Date().toISOString()
  });
});

// Endpoint principal de scraping
app.post('/scrape', async (req, res) => {
  console.log('📥 Recebendo requisição de scraping...');
  
  const { url, instructions } = req.body;
  
  // Validação
  if (!url) {
    return res.status(400).json({ 
      success: false, 
      error: 'URL é obrigatória' 
    });
  }

  try {
    console.log('🚀 Iniciando scraping para:', url);
    
    // Construir URL da ScrapingBee
    const scrapingbeeUrl = `https://app.scrapingbee.com/api/v1/?api_key=${SCRAPINGBEE_API_KEY}&url=${encodeURIComponent(url)}&render_js=true&block_ads=true&timeout=30000`;
    
    console.log('📤 Chamando ScrapingBee API...');
    
    const response = await axios.get(scrapingbeeUrl, {
      headers: {
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      timeout: 35000,
      responseType: 'text'
    });

    console.log('✅ ScrapingBee respondeu:', response.status);

    if (response.status === 200 && response.data) {
      console.log('📝 Processando HTML, tamanho:', response.data.length);
      
      // Processar HTML
      const text = response.data
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
        .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .substring(0, 50000);

      // Extrair links
      const linkRegex = /href=["']([^"']+)["']/gi;
      const matches = [];
      let match;
      
      while ((match = linkRegex.exec(response.data)) !== null) {
        matches.push(match[1]);
      }

      const links = matches
        .map(link => {
          try {
            if (link.startsWith('/')) {
              const urlObj = new URL(url);
              return urlObj.origin + link;
            }
            return link.startsWith('http') ? link : null;
          } catch (e) {
            return null;
          }
        })
        .filter(link => link && link.includes(new URL(url).hostname))
        .slice(0, 10);

      console.log('🎉 Scraping finalizado!', {
        textLength: text.length,
        linksFound: links.length
      });

      return res.json({
        url: url,
        instructions: instructions || '',
        success: true,
        method: 'scrapingbee',
        mainContent: text,
        links: links,
        contentLength: text.length,
        linksFound: links.length,
        fallbackUsed: true,
        timestamp: new Date().toISOString()
      });
    } else {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

  } catch (error) {
    console.log('❌ Erro no scraping:', error.message);
    
    return res.json({
      url: url,
      instructions: instructions || '',
      success: false,
      error: 'ScrapingBee failed: ' + error.message,
      method: 'scrapingbee',
      fallbackUsed: true,
      timestamp: new Date().toISOString()
    });
  }
});

// Endpoint de status
app.get('/status', (req, res) => {
  res.json({
    status: 'online',
    service: 'ScrapingBee Microservice',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// Error handling
app.use((error, req, res, next) => {
  console.error('💥 Erro não tratado:', error);
  res.status(500).json({
    success: false,
    error: 'Internal server error',
    message: error.message
  });
});

// Iniciar servidor
app.listen(PORT, () => {
  console.log(`🟢 ScrapingBee Microservice running on port ${PORT}`);
  console.log(`🔗 Health check: http://localhost:${PORT}/`);
  console.log(`🔗 Status: http://localhost:${PORT}/status`);
});