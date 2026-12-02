import { GoogleGenAI } from '@google/genai';
import { logger } from '../utils/logger.js';
import { extractJsonObject } from '../utils/textUtils.js';

export class GeminiLLMClient {
  private client: GoogleGenAI | null = null;
  private modelName: string;

  constructor() {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    this.modelName = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';
    if (apiKey) {
      this.client = new GoogleGenAI({ apiKey });
      logger.info('Gemini API client configured', { model: this.modelName });
    } else {
      logger.warn(
        'GEMINI_API_KEY não configurada — operando em modo de fallback local controlado (defina GEMINI_API_KEY no backend/.env para usar a Gemini API).'
      );
    }
  }

  isConfigured(): boolean {
    return this.client !== null;
  }

  getModelName(): string {
    return this.modelName;
  }

  async generateJson<T>(systemInstruction: string, userPrompt: string): Promise<T | null> {
    if (!this.client) return null;
    try {
      const response = await this.client.models.generateContent({
        model: this.modelName,
        contents: userPrompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      });
      const text = response.text?.trim();
      if (!text) return null;
      return extractJsonObject<T>(text);
    } catch (err) {
      logger.error('Gemini generateJson failed, falling back safely', {
        error: err instanceof Error ? err.message : String(err),
      });
      return null;
    }
  }
}

let llmSingleton: GeminiLLMClient | null = null;

export function getLLMClient(): GeminiLLMClient {
  if (!llmSingleton) {
    llmSingleton = new GeminiLLMClient();
  }
  return llmSingleton;
}
