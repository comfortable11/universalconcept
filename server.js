require('dotenv').config();
const express = require('express');
const OpenAI = require('openai'); 
const app = express();

app.set('trust proxy', 1);
app.use((q, r, n) => {
  r.set({
    'Access-Control-Allow-Origin': process.env.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'POST,OPTIONS'
  });
  q.method === 'OPTIONS' ? r.sendStatus(204) : n();
});
app.use(express.json({ limit: '50kb' }));
app.use(express.static('public'));

const apiKey = process.env.GROQ_API_KEY;
const modelName = process.env.GROQ_MODEL || 'openai/gpt-oss-120b';

const ai = apiKey ? new OpenAI({
  apiKey: apiKey,
  baseURL: 'https://api.groq.com/openai/v1'
}) : null;

const hits = new Map();
const SYS = 'You are UniversalConcept AI, a helpful assistant for school students in Kazakhstan. You help with UNT (ЕНТ), finance, time management, English, and careers. Be clear, concise, and friendly. Never give investment advice.';

app.post('/api/ai', async (req, res) => {
  const ip = req.ip, now = Date.now();
  const h = (hits.get(ip) || []).filter(t => now - t < 60000);
  
  if (h.length >= 20) {
    return res.status(429).json({ error: 'Тым жиі сұраныс. Бір минут күтіңіз.' });
  }
  
  h.push(now);
  hits.set(ip, h);
  
  const { prompt, history } = req.body || {};
  
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 6000) {
    return res.status(400).json({ error: 'Сұраныс дұрыс емес.' });
  }
  
  if (!ai) {
    return res.status(500).json({ error: '.env файлында GROQ_API_KEY көрсетілмеген.' });
  }
  
  const messages = [
    { role: 'system', content: SYS },
    ...(Array.isArray(history) ? history.slice(-6) : [])
      .filter(m => m && typeof m.text === 'string' && ['user', 'model'].includes(m.role))
      .map(m => ({ 
        role: m.role === 'model' ? 'assistant' : 'user', 
        content: m.text.slice(0, 3000) 
      })),
    { role: 'user', content: prompt }
  ];
  
  try {
    const completion = await ai.chat.completions.create({
      model: modelName,
      messages: messages,
      temperature: 0.7
    });
    
    const reply = completion.choices[0]?.message?.content;
    if (!reply) throw new Error('Бос жауап келді');
    
    res.json({ text: reply });
  } catch (e) {
    console.error('Groq Error:', e.message);
    const isBusy = /429|rate limit|quota/i.test(e.message);
    res.status(isBusy ? 503 : 502).json({
      error: isBusy ? 'Groq қазір өте көп жүктелген. Сәл кейінірек қайталаңыз.' : 'Groq қатесі: ' + String(e.message).slice(0, 200)
    });
  }
});

app.listen(process.env.PORT || 3000, () => console.log('UC: http://localhost:' + (process.env.PORT || 3000)));