import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { Server as SocketIOServer } from 'socket.io';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  SEED_CATEGORIES,
  SEED_PRODUCTS,
  SEED_TAX_RULES,
  SEED_WAREHOUSES,
  SEED_WAREHOUSE_STOCK,
} from './src/data/seedCatalog.ts';
import type { Product } from './src/types/marketplace.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

const app = express();
const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  },
});

app.use(express.json({ limit: '1mb' }));

// --- Simple In-Memory Rate Limiter for REST API Protection ---
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests = 120, windowMs = 60_000) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({
        success: false,
        error: 'Rate limit exceeded. Please retry shortly.',
        retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000),
      });
      return;
    }
    bucket.count += 1;
    next();
  };
}

app.use('/api', rateLimit(180, 60_000));

// --- Gemini AI Client (Server-Side Only) ---
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// --- REST API Store (mirrors JSON/REST API endpoints from curriculum) ---
const restProducts = [...SEED_PRODUCTS];
const restCarts = new Map<string, Array<{ productId: string; quantity: number }>>();
const restOrders: Array<Record<string, unknown>> = [];

// --- Socket.IO Real-Time Services ---
io.on('connection', (socket) => {
  socket.on('join:user', (userId: string) => {
    if (typeof userId === 'string' && userId.length > 0 && userId.length <= 128) {
      socket.join(`user:${userId}`);
    }
  });

  socket.on('join:conversation', (convId: string) => {
    if (typeof convId === 'string' && convId.length > 0 && convId.length <= 128) {
      socket.join(`conv:${convId}`);
    }
  });

  socket.on('chat:broadcast', (payload: { convId: string; message: Record<string, unknown> }) => {
    if (payload?.convId && payload?.message) {
      io.to(`conv:${payload.convId}`).emit('chat:message', payload);
    }
  });

  socket.on('order:status_changed', (payload: { userId: string; orderNumber: string; status: string }) => {
    if (payload?.userId) {
      io.to(`user:${payload.userId}`).emit('notification:order_update', {
        title: `Order ${payload.orderNumber} updated`,
        message: `Status changed to ${payload.status}`,
        status: payload.status,
        timestamp: new Date().toISOString(),
      });
    }
  });

  socket.on('stock:alert', (payload: { productId: string; title: string; totalStock: number }) => {
    io.emit('stock:updated', payload);
  });
});

// --- REST API Endpoints (GET, POST, PUT/PATCH, DELETE with JSON validation) ---

app.get('/api/health', (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    service: 'Meridian Market Node.js + Express + Socket.IO API',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/products', (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';

  const filtered = restProducts.filter((item) => {
    const matchesCategory = !category || category === 'All' || item.category === category;
    const matchesQuery =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.sku.toLowerCase().includes(q) ||
      item.vendorName.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q);
    return matchesCategory && matchesQuery;
  });

  res.status(200).json({
    success: true,
    count: filtered.length,
    data: filtered,
  });
});

app.get('/api/products/:id', (req: Request, res: Response) => {
  const product = restProducts.find((p) => p.id === req.params.id);
  if (!product) {
    res.status(404).json({ success: false, error: 'Product not found' });
    return;
  }
  res.status(200).json({ success: true, data: product });
});

app.get('/api/categories', (_req: Request, res: Response) => {
  res.status(200).json({ success: true, data: SEED_CATEGORIES });
});

app.get('/api/warehouses', (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    locations: SEED_WAREHOUSES,
    stock: SEED_WAREHOUSE_STOCK,
  });
});

app.get('/api/tax-rules', (_req: Request, res: Response) => {
  res.status(200).json({ success: true, data: SEED_TAX_RULES });
});

app.get('/api/cart', (req: Request, res: Response) => {
  const sessionId = String(req.header('x-session-id') || 'guest');
  const items = restCarts.get(sessionId) || [];
  res.status(200).json({ success: true, sessionId, items });
});

app.post('/api/cart', (req: Request, res: Response) => {
  const sessionId = String(req.header('x-session-id') || 'guest');
  const { productId, quantity } = req.body || {};

  if (typeof productId !== 'string' || !productId.trim()) {
    res.status(400).json({ success: false, error: 'Valid productId is required.' });
    return;
  }
  const qty = Number(quantity ?? 1);
  if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
    res.status(400).json({ success: false, error: 'Quantity must be an integer between 1 and 99.' });
    return;
  }

  const product = restProducts.find((p) => p.id === productId);
  if (!product) {
    res.status(404).json({ success: false, error: 'Product does not exist.' });
    return;
  }

  const current = restCarts.get(sessionId) || [];
  const existingIdx = current.findIndex((i) => i.productId === productId);
  if (existingIdx >= 0) {
    current[existingIdx].quantity = Math.min(99, current[existingIdx].quantity + qty);
  } else {
    current.push({ productId, quantity: qty });
  }
  restCarts.set(sessionId, current);
  res.status(201).json({ success: true, items: current });
});

app.patch('/api/cart/:productId', (req: Request, res: Response) => {
  const sessionId = String(req.header('x-session-id') || 'guest');
  const { quantity } = req.body || {};
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
    res.status(400).json({ success: false, error: 'Quantity must be between 1 and 99.' });
    return;
  }
  const current = restCarts.get(sessionId) || [];
  const item = current.find((i) => i.productId === req.params.productId);
  if (!item) {
    res.status(404).json({ success: false, error: 'Cart item not found.' });
    return;
  }
  item.quantity = qty;
  res.status(200).json({ success: true, items: current });
});

app.delete('/api/cart/:productId', (req: Request, res: Response) => {
  const sessionId = String(req.header('x-session-id') || 'guest');
  const current = restCarts.get(sessionId) || [];
  const nextItems = current.filter((i) => i.productId !== req.params.productId);
  restCarts.set(sessionId, nextItems);
  res.status(200).json({ success: true, items: nextItems });
});

app.get('/api/orders', (_req: Request, res: Response) => {
  res.status(200).json({ success: true, count: restOrders.length, data: restOrders });
});

app.post('/api/orders', (req: Request, res: Response) => {
  const { orderNumber, totalUsd, status } = req.body || {};
  if (!orderNumber || typeof totalUsd !== 'number') {
    res.status(400).json({ success: false, error: 'orderNumber and numeric totalUsd are required.' });
    return;
  }
  const record = {
    orderNumber,
    totalUsd,
    status: status || 'processing',
    createdAt: new Date().toISOString(),
  };
  restOrders.unshift(record);
  res.status(201).json({ success: true, data: record });
});

app.post('/api/notifications/emit', (req: Request, res: Response) => {
  const { userId, title, message, type } = req.body || {};
  if (!userId || !title || !message) {
    res.status(400).json({ success: false, error: 'userId, title, and message are required.' });
    return;
  }
  io.to(`user:${userId}`).emit('notification:order_update', {
    title,
    message,
    type: type || 'order',
    timestamp: new Date().toISOString(),
  });
  res.status(200).json({ success: true, deliveredTo: userId });
});

app.get('/api/docs', (_req: Request, res: Response) => {
  res.status(200).json({
    openapi: '3.0.3',
    info: {
      title: 'Meridian Market REST & Real-Time API',
      version: '1.0.0',
    },
    endpoints: [
      { method: 'GET', path: '/api/products', description: 'List/search products with query (?q=&category=)' },
      { method: 'GET', path: '/api/products/:id', description: 'Retrieve single product details' },
      { method: 'GET', path: '/api/categories', description: 'List bilingual product categories' },
      { method: 'GET', path: '/api/warehouses', description: 'List fulfillment hubs and warehouse stock' },
      { method: 'GET', path: '/api/tax-rules', description: 'Retrieve active marketplace tax rules' },
      { method: 'GET/POST', path: '/api/cart', description: 'Retrieve or add items to session cart' },
      { method: 'PATCH/DELETE', path: '/api/cart/:productId', description: 'Update quantity or remove item' },
      { method: 'GET/POST', path: '/api/orders', description: 'Read or record REST order snapshot' },
      { method: 'POST', path: '/api/ai/recommend', description: 'Gemini AI product recommendations' },
      { method: 'POST', path: '/api/ai/support', description: 'Gemini AI customer support assistant' },
    ],
  });
});

// --- Gemini AI Endpoints ---
app.post('/api/ai/recommend', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      success: false,
      error: 'Gemini API key is not configured on the server.',
    });
    return;
  }

  try {
    const { viewedTitles = [], cartTitles = [], catalog = [] } = req.body || {};
    const catalogSummary = (Array.isArray(catalog) && catalog.length > 0 ? catalog : restProducts).map((p: Product) => ({
      id: p.id,
      title: p.title,
      category: p.category,
      priceUsd: p.priceUsd,
      totalStock: p.totalStock,
    }));

    const prompt = `You are a commercial marketplace merchandising engine.
Customer viewed: ${JSON.stringify(viewedTitles)}.
Customer cart: ${JSON.stringify(cartTitles)}.
Available catalog: ${JSON.stringify(catalogSummary)}.
Pick up to 3 in-stock product IDs from the available catalog that best complement the customer's interest and explain each concisely in 1 sentence.`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  productId: { type: Type.STRING },
                  reason: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text || '{"recommendations":[]}').trim());
    res.status(200).json({ success: true, ...parsed });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'AI recommendation failed';
    res.status(500).json({ success: false, error: msg });
  }
});

app.post('/api/ai/support', async (req: Request, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      success: false,
      error: 'Gemini API key is not configured on the server.',
    });
    return;
  }

  try {
    const { message, language = 'en', catalog = [] } = req.body || {};
    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ success: false, error: 'Support message is required.' });
      return;
    }

    const catalogSummary = (Array.isArray(catalog) && catalog.length > 0 ? catalog : restProducts)
      .map((p: Product) => `${p.title} ($${p.priceUsd}, stock: ${p.totalStock}, vendor: ${p.vendorName})`)
      .join('; ');

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: message.trim().slice(0, 1000),
      config: {
        systemInstruction: `You are Meridian Market Support Concierge. Respond concisely, politely, and accurately in ${
          language === 'ur' ? 'Urdu' : 'English'
        }. Marketplace policies: Cash on Delivery (COD) and Card payments supported; 8.5% VAT + 1.5% fulfillment levy; 14-day returns; multi-warehouse dispatch from Karachi (KHI-01), Lahore (LHR-02), and Islamabad (ISB-03). Live catalog: ${catalogSummary}. Never invent unavailable products or fake order numbers.`,
      },
    });

    res.status(200).json({
      success: true,
      reply: response.text || 'I am here to help with your Meridian Market inquiry.',
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'AI support request failed';
    res.status(500).json({ success: false, error: msg });
  }
});

// --- Vite Middleware (Dev) or Static Dist (Production) ---
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Meridian Market server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
