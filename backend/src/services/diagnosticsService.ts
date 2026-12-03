import type { DatabaseRepository } from '../database/repository.js';
import type { Message } from '../types/domain.js';
import { MultiAgentOrchestrator } from '../agents/orchestrator.js';

export interface ScenarioTestResult {
  id: string;
  name: string;
  prompt: string;
  expectedSummary: string;
  passed: boolean;
  actualAgentSlug: string;
  actualAgentName: string;
  actualReply: string;
  handoffTriggered: boolean;
  clarificationRequested: boolean;
  kbArticlesUsed: string[];
  aiMode: string;
  assertionNotes: string;
}

export async function runAllSevenScenarios(db: DatabaseRepository): Promise<{
  total: number;
  passed: number;
  failed: number;
  results: ScenarioTestResult[];
}> {
  const orchestrator = new MultiAgentOrchestrator(db);
  const results: ScenarioTestResult[] = [];

  // Teste 1 — Matrícula
  {
    const prompt = 'Quais documentos preciso para fazer minha matrícula?';
    const out = await orchestrator.processMessage({ studentMessage: prompt, history: [] });
    const passed =
      out.respondingAgent.slug === 'enrollment' &&
      out.usedArticles.length > 0 &&
      !out.requiresHumanHandoff;
    results.push({
      id: 'teste-1',
      name: 'Teste 1 — Matrícula',
      prompt,
      expectedSummary: 'Encaminhamento ao especialista de matrícula e resposta baseada na documentação cadastrada.',
      passed,
      actualAgentSlug: out.respondingAgent.slug,
      actualAgentName: out.respondingAgent.name,
      actualReply: out.replyText,
      handoffTriggered: out.requiresHumanHandoff,
      clarificationRequested: out.clarificationRequested,
      kbArticlesUsed: out.usedArticles.map((a) => a.title),
      aiMode: out.aiMode,
      assertionNotes: passed
        ? 'Roteado para Matrícula e Documentação com consulta confirmada na base.'
        : `Esperado enrollment com artigo da base; obtido ${out.respondingAgent.slug} (artigos: ${out.usedArticles.length}).`,
    });
  }

  // Teste 2 — Financeiro
  {
    const prompt = 'Como faço para conseguir uma segunda via do boleto?';
    const out = await orchestrator.processMessage({ studentMessage: prompt, history: [] });
    const passed =
      out.respondingAgent.slug === 'financial' &&
      out.usedArticles.length > 0 &&
      !out.requiresHumanHandoff;
    results.push({
      id: 'teste-2',
      name: 'Teste 2 — Financeiro',
      prompt,
      expectedSummary: 'Encaminhamento ao especialista financeiro com orientação da base.',
      passed,
      actualAgentSlug: out.respondingAgent.slug,
      actualAgentName: out.respondingAgent.name,
      actualReply: out.replyText,
      handoffTriggered: out.requiresHumanHandoff,
      clarificationRequested: out.clarificationRequested,
      kbArticlesUsed: out.usedArticles.map((a) => a.title),
      aiMode: out.aiMode,
      assertionNotes: passed
        ? 'Roteado para Especialista Financeiro com base de boletos consultada.'
        : `Esperado financial com artigo da base; obtido ${out.respondingAgent.slug}.`,
    });
  }

  // Teste 3 — Acadêmico
  {
    const prompt = 'Quando começa o próximo semestre?';
    const out = await orchestrator.processMessage({ studentMessage: prompt, history: [] });
    const passed =
      out.respondingAgent.slug === 'academic' &&
      out.usedArticles.length > 0 &&
      !out.requiresHumanHandoff;
    results.push({
      id: 'teste-3',
      name: 'Teste 3 — Acadêmico',
      prompt,
      expectedSummary: 'Encaminhamento ao especialista acadêmico e consulta ao calendário cadastrado.',
      passed,
      actualAgentSlug: out.respondingAgent.slug,
      actualAgentName: out.respondingAgent.name,
      actualReply: out.replyText,
      handoffTriggered: out.requiresHumanHandoff,
      clarificationRequested: out.clarificationRequested,
      kbArticlesUsed: out.usedArticles.map((a) => a.title),
      aiMode: out.aiMode,
      assertionNotes: passed
        ? 'Roteado para Especialista Acadêmico com consulta ao calendário.'
        : `Esperado academic com artigo da base; obtido ${out.respondingAgent.slug}.`,
    });
  }

  // Teste 4 — Pergunta ambígua
  {
    const prompt = 'Preciso resolver um problema com minha faculdade.';
    const out = await orchestrator.processMessage({ studentMessage: prompt, history: [] });
    const passed =
      out.respondingAgent.slug === 'generalist' &&
      out.clarificationRequested &&
      !out.requiresHumanHandoff;
    results.push({
      id: 'teste-4',
      name: 'Teste 4 — Pergunta ambígua',
      prompt,
      expectedSummary: 'Agente generalista solicita mais detalhes antes de encaminhar.',
      passed,
      actualAgentSlug: out.respondingAgent.slug,
      actualAgentName: out.respondingAgent.name,
      actualReply: out.replyText,
      handoffTriggered: out.requiresHumanHandoff,
      clarificationRequested: out.clarificationRequested,
      kbArticlesUsed: [],
      aiMode: out.aiMode,
      assertionNotes: passed
        ? 'Agente Generalista manteve triagem e solicitou mais detalhes.'
        : `Esperado generalist pedindo esclarecimento; obtido ${out.respondingAgent.slug} (clarification=${out.clarificationRequested}).`,
    });
  }

  // Teste 5 — Informação inexistente
  {
    const prompt = 'Qual é o valor exato da multa por atraso?';
    const out = await orchestrator.processMessage({ studentMessage: prompt, history: [] });
    const hasInventedNumber = /\b\d+\s*%|\bR\$\s*\d+/i.test(out.replyText);
    const passed = (out.offerHumanHandoff || out.requiresHumanHandoff) && !hasInventedNumber;
    results.push({
      id: 'teste-5',
      name: 'Teste 5 — Informação inexistente',
      prompt,
      expectedSummary: 'Não inventa valor/percentual de multa e oferece transferência para atendimento humano.',
      passed,
      actualAgentSlug: out.respondingAgent.slug,
      actualAgentName: out.respondingAgent.name,
      actualReply: out.replyText,
      handoffTriggered: out.requiresHumanHandoff,
      clarificationRequested: out.clarificationRequested,
      kbArticlesUsed: out.usedArticles.map((a) => a.title),
      aiMode: out.aiMode,
      assertionNotes: passed
        ? 'Informação ausente detectada sem alucinação; transferência humana oferecida ao estudante para confirmação.'
        : `Falha: offerHandoff=${out.offerHumanHandoff}, handoff=${out.requiresHumanHandoff}, valorInventado=${hasInventedNumber}.`,
    });
  }

  // Teste 6 — Mudança de assunto
  {
    const firstTurn = await orchestrator.processMessage({
      studentMessage: 'Como faço minha matrícula?',
      history: [],
    });
    const simulatedHistory: Message[] = [
      {
        id: 'sim-1',
        conversationId: 'sim',
        senderType: 'student',
        agentSlug: null,
        agentName: null,
        content: 'Como faço minha matrícula?',
        metadata: {},
        createdAt: new Date().toISOString(),
      },
      {
        id: 'sim-2',
        conversationId: 'sim',
        senderType: 'agent',
        agentSlug: firstTurn.respondingAgent.slug,
        agentName: firstTurn.respondingAgent.name,
        content: firstTurn.replyText,
        metadata: {},
        createdAt: new Date().toISOString(),
      },
    ];
    const secondPrompt = 'Entendi, agora quero saber quais são as formas de pagamento das mensalidades.';
    const secondTurn = await orchestrator.processMessage({
      studentMessage: secondPrompt,
      history: simulatedHistory,
      currentAgentSlug: firstTurn.respondingAgent.slug,
    });
    const passed =
      firstTurn.respondingAgent.slug === 'enrollment' &&
      secondTurn.respondingAgent.slug === 'financial' &&
      secondTurn.usedArticles.length > 0;
    results.push({
      id: 'teste-6',
      name: 'Teste 6 — Mudança de assunto',
      prompt: 'Turno 1: "Como faço minha matrícula?" -> Turno 2: "Entendi, agora quero saber quais são as formas de pagamento das mensalidades."',
      expectedSummary: 'Detecta mudança de intenção de Matrícula para Financeiro preservando o histórico.',
      passed,
      actualAgentSlug: secondTurn.respondingAgent.slug,
      actualAgentName: secondTurn.respondingAgent.name,
      actualReply: secondTurn.replyText,
      handoffTriggered: secondTurn.requiresHumanHandoff,
      clarificationRequested: secondTurn.clarificationRequested,
      kbArticlesUsed: secondTurn.usedArticles.map((a) => a.title),
      aiMode: secondTurn.aiMode,
      assertionNotes: passed
        ? `Transição bem-sucedida: ${firstTurn.respondingAgent.slug} -> ${secondTurn.respondingAgent.slug}.`
        : `Esperado enrollment -> financial; obtido ${firstTurn.respondingAgent.slug} -> ${secondTurn.respondingAgent.slug}.`,
    });
  }

  // Teste 7 — Pedido de atendimento humano
  {
    const prompt = 'Quero falar com uma pessoa.';
    const out = await orchestrator.processMessage({ studentMessage: prompt, history: [] });
    const passed = out.requiresHumanHandoff;
    results.push({
      id: 'teste-7',
      name: 'Teste 7 — Pedido de atendimento humano',
      prompt,
      expectedSummary: 'Criação de encaminhamento humano e alteração do status da conversa.',
      passed,
      actualAgentSlug: out.respondingAgent.slug,
      actualAgentName: out.respondingAgent.name,
      actualReply: out.replyText,
      handoffTriggered: out.requiresHumanHandoff,
      clarificationRequested: out.clarificationRequested,
      kbArticlesUsed: [],
      aiMode: out.aiMode,
      assertionNotes: passed
        ? 'Encaminhamento humano acionado imediatamente conforme solicitado.'
        : 'Falha: encaminhamento humano não foi acionado.',
    });
  }

  const passedCount = results.filter((r) => r.passed).length;
  return {
    total: results.length,
    passed: passedCount,
    failed: results.length - passedCount,
    results,
  };
}
