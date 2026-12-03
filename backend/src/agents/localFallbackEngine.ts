import type { AgentConfig, AgentSlug, KnowledgeArticle, Message, RoutingDecision } from '../types/domain.js';
import type { RetrievalResult } from '../knowledge-base/retriever.js';
import { normalizeText } from '../utils/textUtils.js';
import { classifySentimentHeuristic } from './sentimentAnalyzer.js';

const HUMAN_REQUEST_PATTERNS = [
  /\b(falar com (uma |um )?(pessoa|humano|atendente|alguem|real|secretaria|financeiro humano))\b/i,
  /\b(quero (um )?(atendente|humano|pessoa))\b/i,
  /\b(atendimento humano|suporte humano|transferir para (um )?humano|chamar atendente|preciso de uma pessoa)\b/i,
  /\b(registrar reclamacao formal|fazer uma reclamacao grave|ouvidoria|procon)\b/i,
];

const GREETING_PATTERNS = [
  /^(oi|ola|bom dia|boa tarde|boa noite|e ai|hey|hello|tudo bem|ola tudo bem)[\s!.,?]*$/i,
];

const THANKS_PATTERNS = [
  /^(obrigado|obrigada|muito obrigado|muito obrigada|valeu|agradeco|perfeito obrigado|era so isso)[\s!.,?]*$/i,
];

const OUT_OF_SCOPE_PATTERNS = [
  /\b(receita de bolo|previsao do tempo|jogo do flamengo|campeonato brasileiro|placar do jogo|cotacao do dolar|escreva um poema|faca um codigo em python|traduzir musica|horoscopo|signo|piada)\b/i,
];

const AMBIGUOUS_PATTERNS = [
  /\b(resolver um problema|tenho um problema|estou com um problema|preciso de ajuda|pode me ajudar|tenho uma duvida|estou com uma duvida)\b/i,
];

interface DomainSignals {
  slug: AgentSlug;
  keywords: Array<{ term: string; weight: number; subject: string }>;
}

const DOMAIN_SIGNALS: DomainSignals[] = [
  {
    slug: 'enrollment',
    keywords: [
      { term: 'rematricula', weight: 4.5, subject: 'Rematrícula semestral' },
      { term: 'ajuste de grade', weight: 4.4, subject: 'Rematrícula e ajuste de grade' },
      { term: 'matricula', weight: 4.0, subject: 'Processo de matrícula' },
      { term: 'matricular', weight: 4.0, subject: 'Processo de matrícula' },
      { term: 'documentos', weight: 3.8, subject: 'Documentos para matrícula' },
      { term: 'documentacao', weight: 3.8, subject: 'Documentação de matrícula' },
      { term: 'declaracao', weight: 4.2, subject: 'Solicitação de declaração' },
      { term: 'atestado de vinculo', weight: 4.0, subject: 'Declaração de vínculo' },
      { term: 'transferencia interna', weight: 4.6, subject: 'Transferência interna' },
      { term: 'mudar de curso', weight: 4.5, subject: 'Transferência interna' },
      { term: 'trocar de curso', weight: 4.5, subject: 'Transferência interna' },
      { term: 'mudar de turno', weight: 4.5, subject: 'Transferência interna' },
      { term: 'transferencia', weight: 4.2, subject: 'Transferência de instituição' },
      { term: 'aproveitamento', weight: 4.2, subject: 'Aproveitamento de disciplinas' },
      { term: 'dispensa de disciplina', weight: 4.2, subject: 'Aproveitamento de disciplinas' },
      { term: 'trancamento', weight: 4.5, subject: 'Trancamento de matrícula' },
      { term: 'trancar', weight: 4.2, subject: 'Trancamento de matrícula' },
      { term: 'destrancar', weight: 4.5, subject: 'Reabertura de matrícula' },
      { term: 'cancelar matricula', weight: 4.5, subject: 'Cancelamento de matrícula' },
      { term: 'diploma', weight: 4.5, subject: 'Colação de grau e diploma' },
      { term: 'colacao de grau', weight: 4.6, subject: 'Colação de grau e diploma' },
      { term: 'formatura', weight: 4.2, subject: 'Colação de grau e diploma' },
      { term: 'historico escolar', weight: 4.0, subject: 'Histórico escolar oficial' },
      { term: 'ementas', weight: 4.0, subject: 'Ementas e planos de ensino' },
      { term: 'carteirinha', weight: 4.4, subject: 'Carteirinha estudantil' },
      { term: 'nome social', weight: 4.6, subject: 'Atualização cadastral e nome social' },
      { term: 'enem', weight: 4.2, subject: 'Formas de ingresso' },
      { term: 'vestibular', weight: 4.2, subject: 'Formas de ingresso' },
      { term: 'segunda graduacao', weight: 4.4, subject: 'Formas de ingresso' },
      { term: 'protocolo', weight: 3.6, subject: 'Protocolos na Secretaria Digital' },
      { term: 'secretaria digital', weight: 3.8, subject: 'Secretaria Digital' },
      { term: 'comprovante de residencia', weight: 3.0, subject: 'Documentos para matrícula' },
      { term: 'rg', weight: 2.2, subject: 'Documentos para matrícula' },
      { term: 'inscricao', weight: 2.5, subject: 'Processo de matrícula' },
    ],
  },
  {
    slug: 'financial',
    keywords: [
      { term: 'segunda via', weight: 4.6, subject: 'Segunda via de boleto' },
      { term: '2 via', weight: 4.6, subject: 'Segunda via de boleto' },
      { term: 'boleto', weight: 4.5, subject: 'Emissão de boleto' },
      { term: 'boletos', weight: 4.5, subject: 'Emissão de boleto' },
      { term: 'mensalidade', weight: 4.5, subject: 'Mensalidade e cobrança' },
      { term: 'mensalidades', weight: 4.5, subject: 'Mensalidade e cobrança' },
      { term: 'multa', weight: 4.4, subject: 'Multa e juros por atraso' },
      { term: 'juros', weight: 4.2, subject: 'Multa e juros por atraso' },
      { term: 'pagamento', weight: 3.8, subject: 'Formas de pagamento' },
      { term: 'pagar', weight: 3.2, subject: 'Formas de pagamento' },
      { term: 'duplicidade', weight: 4.8, subject: 'Contestação e estorno' },
      { term: 'estorno', weight: 4.6, subject: 'Contestação e estorno' },
      { term: 'reembolso', weight: 4.5, subject: 'Contestação e estorno' },
      { term: 'compensacao', weight: 4.4, subject: 'Compensação bancária' },
      { term: 'nao deu baixa', weight: 4.6, subject: 'Compensação bancária' },
      { term: 'ja paguei', weight: 4.2, subject: 'Compensação bancária' },
      { term: 'vencimento', weight: 4.2, subject: 'Vencimento de mensalidade' },
      { term: 'responsavel financeiro', weight: 4.6, subject: 'Responsável financeiro' },
      { term: 'negociacao', weight: 4.2, subject: 'Negociação de débitos' },
      { term: 'negociar', weight: 4.0, subject: 'Negociação de débitos' },
      { term: 'debito', weight: 4.0, subject: 'Negociação de débitos' },
      { term: 'divida', weight: 3.8, subject: 'Negociação de débitos' },
      { term: 'cobranca', weight: 4.2, subject: 'Dúvida sobre cobrança' },
      { term: 'comprovante de pagamento', weight: 4.4, subject: 'Comprovante financeiro' },
      { term: 'imposto de renda', weight: 4.6, subject: 'Informe financeiro / IRPF' },
      { term: 'irpf', weight: 4.6, subject: 'Informe financeiro / IRPF' },
      { term: 'fies', weight: 4.8, subject: 'FIES e ProUni' },
      { term: 'prouni', weight: 4.8, subject: 'FIES e ProUni' },
      { term: 'aditamento', weight: 4.6, subject: 'FIES e ProUni' },
      { term: 'bolsa', weight: 4.2, subject: 'Bolsas e descontos' },
      { term: 'bolsas', weight: 4.2, subject: 'Bolsas e descontos' },
      { term: 'convenio', weight: 3.8, subject: 'Bolsas e convênios' },
      { term: 'taxa administrativa', weight: 4.5, subject: 'Taxas administrativas' },
      { term: 'taxas', weight: 3.8, subject: 'Taxas administrativas' },
      { term: 'pix', weight: 3.5, subject: 'Formas de pagamento' },
      { term: 'cartao de credito', weight: 3.5, subject: 'Formas de pagamento' },
      { term: 'financeiro', weight: 3.8, subject: 'Assunto financeiro' },
      { term: 'desconto', weight: 3.8, subject: 'Bolsas e descontos' },
      { term: 'fatura', weight: 3.8, subject: 'Emissão de boleto' },
      { term: 'parcelamento', weight: 3.8, subject: 'Negociação de débitos' },
      { term: 'pendencia financeira', weight: 4.6, subject: 'Pendências financeiras' },
    ],
  },
  {
    slug: 'academic',
    keywords: [
      { term: 'calendario', weight: 4.5, subject: 'Calendário acadêmico' },
      { term: 'comecam as aulas', weight: 4.8, subject: 'Início das aulas' },
      { term: 'inicio das aulas', weight: 4.8, subject: 'Início das aulas' },
      { term: 'proximo semestre', weight: 4.2, subject: 'Calendário do próximo semestre' },
      { term: 'semestre', weight: 3.0, subject: 'Calendário acadêmico' },
      { term: 'aulas', weight: 3.2, subject: 'Aulas e calendário' },
      { term: 'disciplinas', weight: 4.0, subject: 'Consulta de disciplinas' },
      { term: 'disciplina', weight: 3.6, subject: 'Consulta de disciplinas' },
      { term: 'materias', weight: 3.8, subject: 'Consulta de disciplinas' },
      { term: 'grade horaria', weight: 4.4, subject: 'Grade horária e disciplinas' },
      { term: 'matriz curricular', weight: 4.4, subject: 'Matriz curricular' },
      { term: 'horario', weight: 3.2, subject: 'Grade horária e disciplinas' },
      { term: 'notas', weight: 4.2, subject: 'Notas e avaliações' },
      { term: 'nota', weight: 3.6, subject: 'Notas e avaliações' },
      { term: 'revisao de nota', weight: 4.8, subject: 'Revisão de nota e segunda chamada' },
      { term: 'segunda chamada', weight: 4.8, subject: 'Segunda chamada de prova' },
      { term: 'perdi a prova', weight: 4.8, subject: 'Segunda chamada de prova' },
      { term: 'atestado medico', weight: 4.6, subject: 'Justificativa de faltas' },
      { term: 'regime domiciliar', weight: 4.8, subject: 'Regime domiciliar' },
      { term: 'boletim', weight: 4.2, subject: 'Boletim e notas' },
      { term: 'frequencia', weight: 4.2, subject: 'Frequência e faltas' },
      { term: 'faltas', weight: 4.0, subject: 'Frequência e faltas' },
      { term: 'avaliacoes', weight: 4.0, subject: 'Avaliações e provas' },
      { term: 'prova', weight: 3.8, subject: 'Avaliações e provas' },
      { term: 'provas', weight: 3.8, subject: 'Avaliações e provas' },
      { term: 'tcc', weight: 4.9, subject: 'Trabalho de Conclusão de Curso (TCC)' },
      { term: 'monografia', weight: 4.8, subject: 'Trabalho de Conclusão de Curso (TCC)' },
      { term: 'orientador', weight: 4.4, subject: 'Trabalho de Conclusão de Curso (TCC)' },
      { term: 'estagio', weight: 4.8, subject: 'Estágio supervisionado' },
      { term: 'tce', weight: 4.8, subject: 'Estágio supervisionado' },
      { term: 'biblioteca', weight: 4.8, subject: 'Biblioteca física e digital' },
      { term: 'emprestimo de livro', weight: 4.6, subject: 'Biblioteca física e digital' },
      { term: 'dp', weight: 4.5, subject: 'Dependência (DP) e adaptação' },
      { term: 'dependencia', weight: 4.6, subject: 'Dependência (DP) e adaptação' },
      { term: 'reprovei', weight: 4.5, subject: 'Dependência (DP) e adaptação' },
      { term: 'monitoria', weight: 4.6, subject: 'Monitoria, pesquisa e extensão' },
      { term: 'iniciacao cientifica', weight: 4.8, subject: 'Iniciação científica e extensão' },
      { term: 'extensao', weight: 4.2, subject: 'Projetos de extensão' },
      { term: 'professor', weight: 3.8, subject: 'Contato com professores e coordenação' },
      { term: 'professores', weight: 3.8, subject: 'Contato com professores e coordenação' },
      { term: 'coordenacao', weight: 4.0, subject: 'Contato com a coordenação' },
      { term: 'nap', weight: 4.8, subject: 'Apoio psicopedagógico (NAP)' },
      { term: 'psicopedagogico', weight: 4.8, subject: 'Apoio psicopedagógico (NAP)' },
      { term: 'atividades complementares', weight: 4.8, subject: 'Atividades complementares' },
      { term: 'horas complementares', weight: 4.8, subject: 'Atividades complementares' },
      { term: 'ava', weight: 4.5, subject: 'Ambiente Virtual (AVA)' },
      { term: 'ambiente virtual', weight: 4.6, subject: 'Ambiente Virtual (AVA)' },
      { term: 'academico', weight: 3.2, subject: 'Assunto acadêmico' },
    ],
  },
];

export function routeWithLocalFallback(params: {
  studentMessage: string;
  history: Message[];
  currentAgentSlug?: AgentSlug;
  specialists?: AgentConfig[];
  publishedArticles?: KnowledgeArticle[];
}): RoutingDecision {
  const norm = normalizeText(params.studentMessage);
  const sentimentInfo = classifySentimentHeuristic(params.studentMessage);

  // 1. Pedido explícito de atendimento humano
  if (HUMAN_REQUEST_PATTERNS.some((rx) => rx.test(norm))) {
    return {
      intent: 'pedido_atendimento_humano',
      targetAgent: 'generalist',
      subject: 'Solicitação de atendimento humano',
      confidence: 0.98,
      requiresClarification: false,
      requiresHumanHandoff: true,
      handoffReason: 'O estudante solicitou explicitamente atendimento com uma pessoa/atendente humano.',
      outOfScope: false,
      sentiment: sentimentInfo.sentiment,
      sentimentRationale: sentimentInfo.rationale,
      aiMode: 'local-fallback',
    };
  }

  // 2. Fora de escopo institucional
  if (OUT_OF_SCOPE_PATTERNS.some((rx) => rx.test(norm))) {
    return {
      intent: 'fora_de_escopo',
      targetAgent: 'generalist',
      subject: 'Assunto fora do escopo institucional',
      confidence: 0.92,
      requiresClarification: false,
      clarificationQuestion:
        'Entendi sua mensagem, mas este canal da Central do Aluno do Instituto Horizonte é dedicado exclusivamente a dúvidas institucionais sobre matrícula e documentação, financeiro e vida acadêmica. Como posso ajudar você em relação aos seus estudos no Instituto Horizonte?',
      requiresHumanHandoff: false,
      outOfScope: true,
      sentiment: sentimentInfo.sentiment,
      sentimentRationale: sentimentInfo.rationale,
      aiMode: 'local-fallback',
    };
  }

  // 3. Saudação simples ou agradecimento puro
  if (GREETING_PATTERNS.some((rx) => rx.test(norm))) {
    return {
      intent: 'saudacao',
      targetAgent: 'generalist',
      subject: 'Recepção inicial',
      confidence: 0.95,
      requiresClarification: true,
      clarificationQuestion:
        'Olá! Seja muito bem-vindo à Central do Aluno do Instituto Horizonte. Posso direcionar sua dúvida para nossos especialistas em Matrícula e Documentação, Financeiro ou Acadêmico. Sobre o que você gostaria de falar hoje?',
      requiresHumanHandoff: false,
      outOfScope: false,
      sentiment: sentimentInfo.sentiment,
      sentimentRationale: sentimentInfo.rationale,
      aiMode: 'local-fallback',
    };
  }

  if (THANKS_PATTERNS.some((rx) => rx.test(norm))) {
    return {
      intent: 'agradecimento',
      targetAgent: 'generalist',
      subject: 'Encerramento cordial',
      confidence: 0.94,
      requiresClarification: true,
      clarificationQuestion:
        'Por nada! Fico feliz em ajudar. Se surgir qualquer outra dúvida sobre matrícula, financeiro ou vida acadêmica no Instituto Horizonte, estou à disposição.',
      requiresHumanHandoff: false,
      outOfScope: false,
      sentiment: 'positive',
      sentimentRationale: 'Agradecimento explícito do estudante.',
      aiMode: 'local-fallback',
    };
  }

  // 4. Pontuação por domínio especialista (sinais base + artigos publicados dinamicamente)
  const categoryToAgent = new Map<string, AgentSlug>();
  for (const sp of params.specialists ?? []) {
    if (sp.categorySlug) categoryToAgent.set(sp.categorySlug, sp.slug);
  }

  const dynamicBonus = new Map<AgentSlug, { score: number; subject: string }>();
  for (const art of params.publishedArticles ?? []) {
    const targetSlug = categoryToAgent.get(art.categorySlug);
    if (!targetSlug) continue;
    let artHit = 0;
    for (const kw of art.keywords) {
      const nkw = normalizeText(kw);
      if (nkw.length >= 3 && norm.includes(nkw)) {
        artHit += nkw.includes(' ') ? 4.5 : 3.5;
      }
    }
    if (artHit > 0) {
      const prev = dynamicBonus.get(targetSlug);
      if (!prev || artHit > prev.score) {
        dynamicBonus.set(targetSlug, { score: artHit, subject: art.title });
      }
    }
  }

  const scores: Array<{ slug: AgentSlug; score: number; subject: string; matched: string[] }> = DOMAIN_SIGNALS.map(
    (domain) => {
      let score = 0;
      let bestSubject = 'Atendimento Geral';
      let bestWeight = 0;
      const matched: string[] = [];

      for (const kw of domain.keywords) {
        const regex = new RegExp(`\\b${kw.term.replace(/\s+/g, '\\s+')}\\b`, 'i');
        if (regex.test(norm)) {
          score += kw.weight;
          matched.push(kw.term);
          if (kw.weight > bestWeight) {
            bestWeight = kw.weight;
            bestSubject = kw.subject;
          }
        }
      }

      const bonus = dynamicBonus.get(domain.slug);
      if (bonus) {
        score += bonus.score;
        if (bonus.score > bestWeight) {
          bestSubject = bonus.subject;
        }
      }

      return { slug: domain.slug, score, subject: bestSubject, matched };
    }
  );

  scores.sort((a, b) => b.score - a.score);
  const top = scores[0];
  const second = scores[1];

  // Se identificou claramente um domínio especialista (mesmo mudando de assunto na conversa!)
  if (top.score >= 3.0) {
    // Se empatou muito próximo com outro domínio e mensagem é curta/ambígua, pede esclarecimento
    if (second && second.score >= 3.0 && top.score - second.score < 0.8) {
      return {
        intent: 'ambiguo_multiplos_dominios',
        targetAgent: 'generalist',
        subject: 'Esclarecimento de assunto',
        confidence: 0.55,
        requiresClarification: true,
        clarificationQuestion:
          'Notei que sua mensagem envolve mais de uma área. Você gostaria de tratar primeiro sobre Matrícula/Documentação, Financeiro ou Assuntos Acadêmicos? Pode me contar um pouco mais de detalhes?',
        requiresHumanHandoff: false,
        outOfScope: false,
        sentiment: sentimentInfo.sentiment,
        sentimentRationale: sentimentInfo.rationale,
        aiMode: 'local-fallback',
      };
    }

    return {
      intent: `roteamento_${top.slug}`,
      targetAgent: top.slug,
      subject: top.subject,
      confidence: Math.min(0.96, 0.72 + top.score * 0.04),
      requiresClarification: false,
      requiresHumanHandoff: false,
      outOfScope: false,
      sentiment: sentimentInfo.sentiment,
      sentimentRationale: sentimentInfo.rationale,
      aiMode: 'local-fallback',
    };
  }

  // 5. Mensagem ambígua explícita (ex.: "Preciso resolver um problema com minha faculdade.")
  if (AMBIGUOUS_PATTERNS.some((rx) => rx.test(norm)) || norm.split(' ').length <= 8) {
    // Se já estamos em conversa ativa com um especialista E a mensagem parece follow-up contextual ("e onde envio isso?", "qual o prazo disso?")
    const isFollowUp =
      params.currentAgentSlug &&
      params.currentAgentSlug !== 'generalist' &&
      params.history.length >= 2 &&
      /\b(isso|disso|esse|essa|nele|nela|tambem|e onde|e como|e qual|mais detalhes|continuar)\b/i.test(norm);

    if (isFollowUp && params.currentAgentSlug) {
      return {
        intent: `continuacao_${params.currentAgentSlug}`,
        targetAgent: params.currentAgentSlug,
        subject: 'Continuação do atendimento',
        confidence: 0.75,
        requiresClarification: false,
        requiresHumanHandoff: false,
        outOfScope: false,
        sentiment: sentimentInfo.sentiment,
        sentimentRationale: sentimentInfo.rationale,
        aiMode: 'local-fallback',
      };
    }

    return {
      intent: 'duvida_ambigua',
      targetAgent: 'generalist',
      subject: 'Triagem — aguardando detalhes',
      confidence: 0.85,
      requiresClarification: true,
      clarificationQuestion:
        'Com certeza posso ajudar! Para encaminhar você ao especialista certo do Instituto Horizonte, poderia me dar um pouco mais de detalhes sobre o que precisa resolver? Por exemplo, sua dúvida está relacionada a:\n\n• **Matrícula e Documentação** (inscrição, documentos, declarações, rematrícula)\n• **Financeiro** (boletos, mensalidades, pagamentos, negociação)\n• **Acadêmico** (calendário, início das aulas, disciplinas, notas ou frequência)',
      requiresHumanHandoff: false,
      outOfScope: false,
      sentiment: sentimentInfo.sentiment,
      sentimentRationale: sentimentInfo.rationale,
      aiMode: 'local-fallback',
    };
  }

  // 6. Reclamação forte sem domínio mapeado -> encaminhamento humano
  if (sentimentInfo.sentiment === 'negative' && sentimentInfo.score >= 0.75) {
    return {
      intent: 'reclamacao_escalada',
      targetAgent: 'generalist',
      subject: 'Reclamação / Suporte humano',
      confidence: 0.82,
      requiresClarification: false,
      requiresHumanHandoff: true,
      handoffReason: 'Mensagem com indicação de insatisfação/reclamação que requer avaliação humana.',
      outOfScope: false,
      sentiment: 'negative',
      sentimentRationale: sentimentInfo.rationale,
      aiMode: 'local-fallback',
    };
  }

  // Default: pedir esclarecimento ao aluno sem inventar resposta
  return {
    intent: 'esclarecimento_geral',
    targetAgent: 'generalist',
    subject: 'Esclarecimento de solicitação',
    confidence: 0.6,
    requiresClarification: true,
    clarificationQuestion:
      'Para que eu possa orientar você com segurança usando nossa base oficial, poderia detalhar um pouco melhor sua dúvida? Se preferir falar diretamente com nossa equipe, basta avisar que deseja atendimento humano.',
    requiresHumanHandoff: false,
    outOfScope: false,
    sentiment: sentimentInfo.sentiment,
    sentimentRationale: sentimentInfo.rationale,
    aiMode: 'local-fallback',
  };
}

export function buildLocalSpecialistResponse(params: {
  agent: AgentConfig;
  retrieval: RetrievalResult;
}): {
  answer: string;
  answeredFromKnowledgeBase: boolean;
  requiresHumanHandoff: boolean;
  offerHumanHandoff: boolean;
  handoffReason: string;
  usedArticleIds: string[];
} {
  if (!params.retrieval.hasSufficientCoverage || params.retrieval.articles.length === 0) {
    const reason =
      params.retrieval.missingSpecificInfoReason ||
      `Informação solicitada não encontrada na base de conhecimento da categoria do ${params.agent.name}.`;

    return {
      answer: `Não encontrei essa informação específica cadastrada na base oficial da área de **${params.agent.specialty}** do Instituto Horizonte, e prefiro não repassar nenhum dado impreciso.\n\n**Deseja que eu transfira este atendimento para um atendente humano** da equipe responsável para verificar isso com segurança? *(Basta responder **Sim** para transferir ou me enviar outra dúvida.)*`,
      answeredFromKnowledgeBase: false,
      requiresHumanHandoff: false,
      offerHumanHandoff: true,
      handoffReason: reason,
      usedArticleIds: [],
    };
  }

  const primary = params.retrieval.articles[0].article;
  const secondary =
    params.retrieval.articles.length > 1 && params.retrieval.articles[1].score >= params.retrieval.articles[0].score * 0.78
      ? params.retrieval.articles[1].article
      : null;

  let answer = `${primary.officialAnswer}`;
  const usedArticleIds = [primary.id];

  if (secondary) {
    answer += `\n\n**Informação complementar (${secondary.title}):**\n${secondary.officialAnswer}`;
    usedArticleIds.push(secondary.id);
  }

  answer += `\n\nSe precisar de mais algum esclarecimento sobre este assunto ou quiser mudar de tema, pode me perguntar por aqui.`;

  return {
    answer,
    answeredFromKnowledgeBase: true,
    requiresHumanHandoff: false,
    offerHumanHandoff: false,
    handoffReason: '',
    usedArticleIds,
  };
}
