import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/ai/chat', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Chưa tìm thấy GEMINI_API_KEY trên máy chủ. Vui lòng kiểm tra cấu hình trong Settings > Secrets.',
      });
      return;
    }

    const { prompt, systemInstruction, history } = req.body ?? {};
    const cleanPrompt = typeof prompt === 'string' ? prompt.trim() : '';
    if (!cleanPrompt) {
      res.status(400).json({ error: 'Nội dung tin nhắn không được để trống.' });
      return;
    }
    if (cleanPrompt.length > 8000) {
      res.status(400).json({ error: 'Nội dung tin nhắn vượt quá giới hạn cho phép (8.000 ký tự).' });
      return;
    }

    const cleanSystem =
      typeof systemInstruction === 'string' && systemInstruction.trim()
        ? systemInstruction.trim().slice(0, 4000)
        : 'Bạn là trợ lý doanh nghiệp ROAR AI chuyên nghiệp. Trả lời rõ ràng, ngắn gọn, ưu tiên tiếng Việt.';

    // Build stateless multi-turn input when prior messages are provided
    let input: unknown = cleanPrompt;
    if (Array.isArray(history) && history.length > 0) {
      const turns = history
        .slice(-10)
        .filter((h) => h && typeof h.text === 'string' && (h.role === 'user' || h.role === 'model'))
        .map((h) => ({
          type: h.role === 'user' ? 'user_input' : 'model_output',
          content: [{ type: 'text', text: String(h.text).slice(0, 4000) }],
        }));
      if (turns.length > 0) {
        input = [
          ...turns,
          { type: 'user_input', content: [{ type: 'text', text: cleanPrompt }] },
        ];
      }
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: input as string,
        system_instruction: cleanSystem,
        store: false,
      });

      const reply = interaction.output_text?.trim() ?? '';
      res.json({ reply, model: 'gemini-helium' });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Lỗi không xác định khi gọi Gemini API.';
      console.error('Gemini /api/ai/chat error:', message);
      res.status(502).json({
        error: `Không thể kết nối dịch vụ AI: ${message}`,
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ROAR ERP server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
