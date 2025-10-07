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
    
    // 🔥 URL OTIMIZADA DO SCRAPINGBEE - MAIS RECURSOS
    const scrapingbeeUrl = `https://app.scrapingbee.com/api/v1/?api_key=${SCRAPINGBEE_API_KEY}&url=${encodeURIComponent(url)}&render_js=true&block_ads=true&timeout=30000&wait=2000&premium_proxy=true`;
    
    console.log('📤 Chamando ScrapingBee API...');
    
    const response = await axios.get(scrapingbeeUrl, {
      headers: {
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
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

      // 🔥 EXTRAÇÃO MELHORADA DE LINKS
      console.log('🔍 Extraindo links...');
      
      // Múltiplos padrões para capturar mais links
      const linkPatterns = [
        /href=["']([^"']+)["']/gi,           // href="..."
        /src=["']([^"']+)["']/gi,            // src="..."
        /action=["']([^"']+)["']/gi,         // form action="..."
        /data-href=["']([^"']+)["']/gi,      // data-href="..."
        /data-url=["']([^"']+)["']/gi,       // data-url="..."
        /content=["']([^"']+)["']/gi         // meta content="..."
      ];

      const allMatches = [];
      
      // Buscar em todos os padrões
      linkPatterns.forEach(pattern => {
        let match;
        while ((match = pattern.exec(response.data)) !== null) {
          allMatches.push(match[1]);
        }
      });

      console.log(`📎 Links brutos encontrados: ${allMatches.length}`);

      // 🔥 PROCESSAMENTO MELHORADO DE LINKS
      const processedLinks = allMatches
        .map(link => {
          try {
            // Limpar link
            let cleanLink = link.split('#')[0].split('?')[0];
            
            // Ignorar links inválidos
            if (cleanLink.startsWith('javascript:') || 
                cleanLink.startsWith('mailto:') || 
                cleanLink.startsWith('tel:') ||
                cleanLink.startsWith('data:') ||
                cleanLink.trim() === '' ||
                cleanLink === '/' ||
                cleanLink === '#') {
              return null;
            }

            // Resolver URLs relativas
            if (cleanLink.startsWith('/')) {
              const urlObj = new URL(url);
              return urlObj.origin + cleanLink;
            }
            
            // Se já é URL absoluta
            if (cleanLink.startsWith('http')) {
              return cleanLink;
            }
            
            // URLs relativas sem barra
            if (!cleanLink.startsWith('http') && !cleanLink.startsWith('/')) {
              const urlObj = new URL(url);
              // Verificar se é um caminho relativo válido
              if (cleanLink.includes('.') || cleanLink.length > 3) {
                // Adicionar barra se necessário
                const basePath = urlObj.pathname.endsWith('/') ? urlObj.pathname : urlObj.pathname + '/';
                return urlObj.origin + basePath + cleanLink;
              }
            }

            return null;
          } catch (e) {
            console.log('❌ Erro processando link:', link, e.message);
            return null;
          }
        })
        .filter(link => {
          // Filtrar links válidos
          if (!link) return false;
          
          try {
            const linkObj = new URL(link);
            const originalObj = new URL(url);
            
            // Manter links do mesmo domínio OU domínios externos relevantes
            const isSameDomain = linkObj.hostname === originalObj.hostname;
            const isSubdomain = linkObj.hostname.endsWith('.' + originalObj.hostname);
            const isCommonDomain = linkObj.hostname.includes('.com') || 
                                 linkObj.hostname.includes('.org') || 
                                 linkObj.hostname.includes('.net') ||
                                 linkObj.hostname.includes('.io');
            
            return isSameDomain || isSubdomain || isCommonDomain;
          } catch (e) {
            return false;
          }
        })
        // Remover duplicatas
        .filter((link, index, array) => array.indexOf(link) === index)
        .slice(0, 15);  // 🔥 Pegar mais links

      console.log(`🎯 Links processados: ${processedLinks.length}`, processedLinks);

      return res.json({
        url: url,
        instructions: instructions || '',
        success: true,
        method: 'scrapingbee',
        mainContent: text,
        links: processedLinks,
        contentLength: text.length,
        linksFound: processedLinks.length,
        fallbackUsed: true,
        timestamp: new Date().toISOString(),
        // 🔥 INFO ADICIONAL PARA DEBUG
        debugInfo: {
          rawLinksFound: allMatches.length,
          patternsUsed: linkPatterns.length
        }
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

// 🔥 NOVO ENDPOINT PARA TESTE RÁPIDO
app.post('/test-links', async (req, res) => {
  const { url } = req.body;
  
  if (!url) {
    return res.status(400).json({ error: 'URL required' });
  }

  try {
    const scrapingbeeUrl = `https://app.scrapingbee.com/api/v1/?api_key=${SCRAPINGBEE_API_KEY}&url=${encodeURIComponent(url)}&render_js=true&block_ads=true&timeout=30000&wait=2000`;
    
    const response = await axios.get(scrapingbeeUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      timeout: 35000,
      responseType: 'text'
    });

    // Apenas extrair e retornar links para debug
    const linkRegex = /href=["']([^"']+)["']/gi;
    const matches = [];
    let match;
    
    while ((match = linkRegex.exec(response.data)) !== null) {
      matches.push(match[1]);
    }

    res.json({
      url: url,
      totalLinksFound: matches.length,
      links: matches.slice(0, 20),
      htmlLength: response.data.length
    });

  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Endpoint de status
app.get('/status', (req, res) => {
  res.json({
    status: 'online',
    service: 'ScrapingBee Microservice',
    version: '2.0.0', // 🔥 Versão atualizada
    features: 'Improved link extraction',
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
  console.log(`🟢 ScrapingBee Microservice v2.0 running on port ${PORT}`);
  console.log(`🔗 Health check: http://localhost:${PORT}/`);
  console.log(`🔗 Status: http://localhost:${PORT}/status`);
  console.log(`🔗 Test links: http://localhost:${PORT}/test-links`);
});