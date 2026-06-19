import express from 'express';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json());

  // Initialize Gemini
  const apiKey = process.env.GEMINI_API_KEY;
  const ai = new GoogleGenAI({
    apiKey: apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  // API endpoints
  app.post('/api/expand', async (req: any, res: any) => {
    try {
      const { concept, contextHistory } = req.body;
      if (!concept) {
        return res.status(400).json({ error: 'Concept is required' });
      }

      if (!apiKey) {
        return res.status(500).json({ error: 'GEMINI_API_KEY is not defined on the server' });
      }

      const systemInstruction = `You are a learning visual map architect. Your goal is to design simple, visual, and educational breakdown mappings of concepts. 
Break down the requested concept into exactly 3 or 4 meaningful, logical, and distinct sub-topics or sub-components. 
Keep labels and explanations readable, concise, and focused on clear teaching values. Avoid generic placeholders.`;

      const prompt = `Expand the concept "${concept}". ${
        contextHistory && contextHistory.length > 0 
          ? `Context path of parent nodes is: ${contextHistory.join(' > ')}` 
          : ''
      }.
      Provide a concise 1-sentence definition of "${concept}" as 'description'.
      Provide exactly 3 to 4 offspring/sub-topics. For each sub-topic, provide:
      - title: A short literal title (2-4 words)
      - description: A brief summary line (8-14 words)
      - facts: 2 key concrete examples or insights (each 10-18 words)
      - questions: 2 stimulating self-study questions or challenges about this subtopic (each 10-18 words).`;

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              description: {
                type: Type.STRING,
                description: 'A concise definition or summary of the concept.',
              },
              subtopics: {
                type: Type.ARRAY,
                description: 'Exactly 3 to 4 highly-relevant sub-topics.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING, description: 'Literal title of the subtopic.' },
                    description: { type: Type.STRING, description: 'One liner summary of the subtopic.' },
                    facts: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: 'Two interesting or crucial examples/facts/insights.'
                    },
                    questions: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                      description: 'Two stimulating questions for deep exploration.'
                    }
                  },
                  required: ['title', 'description', 'facts', 'questions']
                },
              },
            },
            required: ['description', 'subtopics'],
          },
        },
      });

      const responseText = response.text || '{}';
      const parsedData = JSON.parse(responseText);
      res.json(parsedData);
    } catch (error: any) {
      console.error('Error in /api/expand:', error);
      res.status(500).json({ error: 'AI generation failed: ' + (error.message || error) });
    }
  });

  app.post('/api/chat', async (req: any, res: any) => {
    try {
      const { message, selectedNode, history } = req.body;
      if (!message || !selectedNode) {
        return res.status(400).json({ error: 'Message and selectedNode are required' });
      }

      if (!apiKey) {
        return res.status(500).json({ error: 'GEMINI_API_KEY is not defined on the server' });
      }

      const systemInstruction = `You are a learning mentor who is helpful, conversational, and direct. You are helping a student study a mind map.
The student is viewing the node "${selectedNode.title}" (Description: "${selectedNode.description}").
Respond directly, warmly, and helpfully to their question or request. Keep responses compact, clean, and organized using markdown (bullet points are great!). Respond in 2-3 short paragraphs at most, fits perfectly in a small details panel. Ask a follow-up or suggest their next step in their learning journey if appropriate.`;

      const chatHistory = history ? history.map((h: any) => ({
        role: h.role === 'user' ? 'user' : 'model',
        parts: [{ text: h.content }]
      })) : [];

      chatHistory.push({
        role: 'user',
        parts: [{ text: `Topic context of node "${selectedNode.title}": ${selectedNode.description}. Here is my message: ${message}` }]
      });

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: chatHistory,
        config: {
          systemInstruction,
        }
      });

      res.json({ text: response.text });
    } catch (error: any) {
      console.error('Error in /api/chat:', error);
      res.status(500).json({ error: 'Chat tutor failed: ' + (error.message || error) });
    }
  });

  // Handle Vite
  if (isProd) {
    app.use(express.static('dist'));
    app.get('*', (req: any, res: any) => {
      res.sendFile(path.resolve('dist/index.html'));
    });
  } else {
    // Integrate Vite in middleware mode
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    // Serve HTML
    app.get('*', async (req: any, res: any, next: any) => {
      const url = req.originalUrl;
      try {
        // Read index.html
        let template = await vite.transformIndexHtml(url, `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>AI Mind Mapper</title>
  </head>
  <body class="bg-gray-50 text-slate-800">
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>`);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  }

  const port = 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Full-stack server running at http://0.0.0.0:${port}`);
  });
}

startServer();
