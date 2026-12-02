const STOPWORDS_PT = new Set([
  'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas', 'de', 'do', 'da', 'dos', 'das',
  'em', 'no', 'na', 'nos', 'nas', 'por', 'para', 'com', 'sem', 'sob', 'sobre',
  'que', 'qual', 'quais', 'quem', 'onde', 'como', 'quando', 'porque', 'por que',
  'eu', 'me', 'meu', 'minha', 'meus', 'minhas', 'voce', 'voces', 'ele', 'ela',
  'nosso', 'nossa', 'seu', 'sua', 'seus', 'suas', 'isso', 'isto', 'aquilo',
  'e', 'ou', 'mas', 'se', 'ja', 'mais', 'menos', 'muito', 'muita', 'pouco',
  'ser', 'estar', 'ter', 'fazer', 'ir', 'vir', 'poder', 'preciso', 'precisar',
  'quero', 'gostaria', 'saber', 'posso', 'faco', 'consigo', 'oi', 'ola', 'bom',
  'dia', 'boa', 'tarde', 'noite', 'tudo', 'bem', 'obrigado', 'obrigada', 'por favor',
  'aqui', 'ali', 'la', 'tambem', 'ainda', 'entao', 'pois', 'pelo', 'pela', 'ao', 'aos',
]);

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizePt(text: string): string[] {
  const normalized = normalizeText(text);
  if (!normalized) return [];
  return normalized
    .split(' ')
    .filter((token) => token.length >= 2 && !STOPWORDS_PT.has(token));
}

export function stemPtLite(word: string): string {
  if (word.length <= 4) return word;
  return word
    .replace(/(coes|soes|mentos|mento|idades|idade|acoes|acao|oes|ais|eis|ois|res|zes|ns|is|s)$/, '')
    .replace(/(ando|endo|indo|aram|eram|iram|ar|er|ir)$/, '');
}

export function extractJsonObject<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1)) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}
