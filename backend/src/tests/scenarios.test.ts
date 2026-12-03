import assert from 'node:assert/strict';
import { initDatabase, resetDatabaseInstance } from '../database/index.js';
import { ChatService } from '../services/chatService.js';
import { AuthService } from '../services/authService.js';
import { runAllSevenScenarios } from '../services/diagnosticsService.js';
import { MultiAgentOrchestrator } from '../agents/orchestrator.js';

async function runTests() {
  console.log('\n================================================================');
  console.log('  CENTRAL DO ALUNO — INSTITUTO HORIZONTE | SUÍTE DE TESTES');
  console.log('================================================================\n');

  resetDatabaseInstance();
  const db = await initDatabase(':memory:');
  const chatService = new ChatService(db);
  const authService = new AuthService(db);
  const orchestrator = new MultiAgentOrchestrator(db);

  // 0. Validar completude da base de conhecimento (36 artigos = 12 por especialista)
  const allKb = await db.listKnowledge();
  assert.equal(allKb.length, 36, `Esperado 36 artigos na base; encontrado ${allKb.length}`);
  console.log(`[PASS] Base de conhecimento completa carregada (${allKb.length} artigos — 12 por categoria).`);

  // 1. Validar os 7 cenários obrigatórios no motor multiagente
  const diagnostics = await runAllSevenScenarios(db);
  for (const r of diagnostics.results) {
    const icon = r.passed ? 'PASS' : 'FAIL';
    console.log(`[${icon}] ${r.name}`);
    console.log(
      `       Agente: ${r.actualAgentName} (${r.actualAgentSlug}) | Handoff: ${r.handoffTriggered} | KB: ${r.kbArticlesUsed.join(', ') || 'nenhum'}`
    );
    assert.equal(r.passed, true, `Falha em ${r.name}: ${r.assertionNotes}`);
  }

  // 2. Validar cobertura complexa da nova Base de Conhecimento (12 testes extras across 3 especialistas)
  console.log('\n--- Validando cobertura complexa dos novos artigos da Base de Conhecimento ---');
  const extendedCases: Array<{ prompt: string; expectedAgent: string; expectedTitleSubstr: string }> = [
    {
      prompt: 'Como faço para trancar minha matrícula ou reabrir depois?',
      expectedAgent: 'enrollment',
      expectedTitleSubstr: 'Trancamento',
    },
    {
      prompt: 'Quero saber como funciona a colação de grau e o diploma digital.',
      expectedAgent: 'enrollment',
      expectedTitleSubstr: 'Colação de grau',
    },
    {
      prompt: 'Posso fazer transferência interna para mudar de turno?',
      expectedAgent: 'enrollment',
      expectedTitleSubstr: 'Transferência interna',
    },
    {
      prompt: 'Como solicito a inclusão de nome social e a carteirinha estudantil?',
      expectedAgent: 'enrollment',
      expectedTitleSubstr: 'Carteirinha estudantil',
    },
    {
      prompt: 'Como funciona o aditamento semestral do FIES e a bolsa do ProUni?',
      expectedAgent: 'financial',
      expectedTitleSubstr: 'FIES e ProUni',
    },
    {
      prompt: 'Paguei o boleto em duplicidade, como peço revisão de cobrança e estorno?',
      expectedAgent: 'financial',
      expectedTitleSubstr: 'Contestação de cobrança',
    },
    {
      prompt: 'Já paguei meu boleto mas ainda não deu baixa no portal, quanto tempo demora a compensação?',
      expectedAgent: 'financial',
      expectedTitleSubstr: 'Compensação bancária',
    },
    {
      prompt: 'Onde baixo o informe financeiro para o imposto de renda IRPF?',
      expectedAgent: 'financial',
      expectedTitleSubstr: 'IRPF',
    },
    {
      prompt: 'Como funciona o TCC, a escolha de orientador e a banca?',
      expectedAgent: 'academic',
      expectedTitleSubstr: 'TCC',
    },
    {
      prompt: 'Preciso assinar o TCE do estágio supervisionado obrigatório, como faço?',
      expectedAgent: 'academic',
      expectedTitleSubstr: 'Estágio supervisionado',
    },
    {
      prompt: 'Perdi a prova por atestado médico, como peço segunda chamada ou revisão de nota?',
      expectedAgent: 'academic',
      expectedTitleSubstr: 'Segunda chamada',
    },
    {
      prompt: 'Como acesso a biblioteca digital e faço empréstimo de livros?',
      expectedAgent: 'academic',
      expectedTitleSubstr: 'Biblioteca',
    },
  ];

  for (const tc of extendedCases) {
    const out = await orchestrator.processMessage({ studentMessage: tc.prompt, history: [] });
    const titles = out.usedArticles.map((a) => a.title);
    const matchedTitle = titles.some((t) => t.toLowerCase().includes(tc.expectedTitleSubstr.toLowerCase()));
    assert.equal(
      out.respondingAgent.slug,
      tc.expectedAgent,
      `Prompt "${tc.prompt}" esperava agente ${tc.expectedAgent}, obteve ${out.respondingAgent.slug}`
    );
    assert.equal(
      matchedTitle,
      true,
      `Prompt "${tc.prompt}" esperava artigo contendo "${tc.expectedTitleSubstr}", obteve [${titles.join(', ')}]`
    );
    assert.equal(out.requiresHumanHandoff, false, `Prompt "${tc.prompt}" não deveria acionar handoff`);
    console.log(`[PASS] ${tc.expectedAgent} -> ${titles[0]}`);
  }

  console.log('\n--- Validando persistência ponta a ponta (Conversas, Mudança de Assunto e Handoff) ---');
  const started = await chatService.startConversation({ studentName: 'Aluno Demonstração' });
  assert.ok(started.conversation.id);
  assert.equal(started.messages.length, 1);

  const turn1 = await chatService.sendMessage({
    conversationId: started.conversation.id,
    content: 'Quais documentos preciso para fazer minha matrícula?',
  });
  assert.equal(turn1.agentMessage?.agentSlug, 'enrollment');
  assert.equal(turn1.botSilenced, false);

  const turn2 = await chatService.sendMessage({
    conversationId: started.conversation.id,
    content: 'Obrigado! Agora preciso saber como consigo a segunda via do boleto.',
  });
  assert.equal(turn2.agentMessage?.agentSlug, 'financial');
  assert.equal(turn2.conversation.sentiment, 'positive');

  const turn3 = await chatService.sendMessage({
    conversationId: started.conversation.id,
    content: 'Quero falar com uma pessoa.',
  });
  assert.equal(turn3.conversation.status, 'awaiting_human');
  assert.ok(turn3.handoff);
  assert.equal(turn3.botSilenced, false);

  // REGRA CRÍTICA: Após transferência para humano, agentes digitais NÃO podem mais responder!
  const turn4AfterHandoff = await chatService.sendMessage({
    conversationId: started.conversation.id,
    content: 'Alô? Queria também informar meu número de matrícula 2026001.',
  });
  assert.equal(turn4AfterHandoff.botSilenced, true, 'Agentes digitais devem ficar silenciados após handoff');
  assert.equal(turn4AfterHandoff.agentMessage, null, 'Nenhuma mensagem de agente digital pode ser enviada');
  assert.equal(turn4AfterHandoff.conversation.status, 'awaiting_human');

  const turn5AfterHandoff = await chatService.sendMessage({
    conversationId: started.conversation.id,
    content: 'Como consigo meu boleto?',
  });
  assert.equal(turn5AfterHandoff.botSilenced, true, 'Mesmo pergunta de boleto não deve acionar agente após handoff');
  assert.equal(turn5AfterHandoff.agentMessage, null);

  const detail = await db.getConversationDetail(started.conversation.id);
  assert.ok(detail);
  assert.equal(detail.messages.length, 9); // 1 boas-vindas + 3 turnos com bot (6) + 2 msgs aluno sem bot (2)
  assert.equal(detail.handoffs.length, 1);
  assert.equal(detail.sentiments.length, 5);
  console.log('[PASS] Silenciamento total dos agentes digitais após transferência para humano + sentimento contínuo.');

  // Validar fluxo em 2 etapas: oferecer transferência antes de transferir de cara + confirmar com "Sim"
  const convFrustration = await chatService.startConversation({ studentName: 'Teste Frustração' });
  const frustOffer = await chatService.sendMessage({
    conversationId: convFrustration.conversation.id,
    content: 'Isso é um ABSURDO!! Ninguém resolve meu problema e estou sem paciência!',
  });
  assert.equal(frustOffer.conversation.sentiment, 'negative');
  assert.equal(frustOffer.conversation.status, 'active', 'Deve perguntar antes de transferir de cara');
  assert.equal(frustOffer.agentMessage?.metadata.handoffOffered, true);
  assert.equal(frustOffer.handoff, null);

  const frustConfirm = await chatService.sendMessage({
    conversationId: convFrustration.conversation.id,
    content: 'Sim, pode transferir',
  });
  assert.equal(frustConfirm.conversation.status, 'awaiting_human');
  assert.ok(frustConfirm.handoff);

  // Após confirmar transferência, agentes digitais ficam silenciados
  const frustSilenced = await chatService.sendMessage({
    conversationId: convFrustration.conversation.id,
    content: 'Ainda estou aguardando',
  });
  assert.equal(frustSilenced.botSilenced, true);
  assert.equal(frustSilenced.agentMessage, null);

  // Validar recusa da oferta de transferência ("Não") mantém atendimento digital ativo
  const convDecline = await chatService.startConversation({ studentName: 'Teste Recusa' });
  const declineOffer = await chatService.sendMessage({
    conversationId: convDecline.conversation.id,
    content: 'Qual é o valor exato da multa por atraso?',
  });
  assert.equal(declineOffer.conversation.status, 'active');
  assert.equal(declineOffer.agentMessage?.metadata.handoffOffered, true);

  const declineReply = await chatService.sendMessage({
    conversationId: convDecline.conversation.id,
    content: 'Não, prefiro continuar aqui',
  });
  assert.equal(declineReply.conversation.status, 'active');
  assert.equal(declineReply.handoff, null);
  assert.ok(declineReply.agentMessage);

  // Validar insatisfação pós-resposta e ouvidoria oferecem transferência antes de transferir
  const convRepeatFail = await chatService.startConversation({ studentName: 'Teste Insatisfação' });
  await chatService.sendMessage({
    conversationId: convRepeatFail.conversation.id,
    content: 'Como consigo meu boleto?',
  });
  const repeatReply = await chatService.sendMessage({
    conversationId: convRepeatFail.conversation.id,
    content: 'Já tentei isso e não funcionou, isso não ajudou em nada!',
  });
  assert.equal(repeatReply.conversation.sentiment, 'negative');
  assert.equal(repeatReply.conversation.status, 'active');
  assert.equal(repeatReply.agentMessage?.metadata.handoffOffered, true);

  const convLegal = await chatService.startConversation({ studentName: 'Teste Ouvidoria' });
  const legalReply = await chatService.sendMessage({
    conversationId: convLegal.conversation.id,
    content: 'Vou registrar uma reclamação formal na ouvidoria e no Procon.',
  });
  assert.equal(legalReply.conversation.status, 'active');
  assert.equal(legalReply.agentMessage?.metadata.handoffOffered, true);
  console.log('[PASS] Detecção de sentimento e fluxo de confirmação em 2 etapas antes de transferir para humano.');

  // CRUD da Base de Conhecimento + artigo customizado roteado dinamicamente
  const createdKb = await db.createKnowledge({
    title: 'Programa de Intercâmbio Internacional',
    categorySlug: 'academico',
    questionOrTopic: 'Como participar do intercâmbio acadêmico internacional?',
    officialAnswer: '[Teste] As vagas de intercâmbio são divulgadas pelo Núcleo de Relações Internacionais no portal.',
    keywords: ['intercambio', 'estudar fora', 'mobilidade internacional'],
    published: true,
    isDemoData: false,
  });
  const convKb = await chatService.startConversation({ studentName: 'Teste KB' });
  const kbReply = await chatService.sendMessage({
    conversationId: convKb.conversation.id,
    content: 'Como funciona o intercâmbio internacional?',
  });
  assert.equal(kbReply.agentMessage?.agentSlug, 'academic');
  assert.ok(kbReply.agentMessage?.content.includes('intercâmbio'));

  const updatedKb = await db.updateKnowledge(createdKb.id, { published: false });
  assert.equal(updatedKb?.published, false);
  const deletedKb = await db.deleteKnowledge(createdKb.id);
  assert.equal(deletedKb, true);
  console.log('[PASS] CRUD da Base de Conhecimento e roteamento dinâmico de novos artigos.');

  // Gestão de agentes + autenticação JWT + indicadores
  const updatedAgent = await db.updateAgent('academic', {
    description: 'Especialista acadêmico atualizado em teste.',
  });
  assert.equal(updatedAgent?.description, 'Especialista acadêmico atualizado em teste.');

  const loginOk = await authService.login('admin@institutohorizonte.edu.br', 'Horizonte@2026');
  assert.ok(loginOk?.token);
  const loginFail = await authService.login('admin@institutohorizonte.edu.br', 'senha-errada');
  assert.equal(loginFail, null);

  const metrics = await db.getDashboardMetrics();
  assert.ok(metrics.totalConversations >= 2);
  assert.ok(metrics.awaitingHumanConversations >= 1);
  console.log('[PASS] Autenticação administrativa, gestão de agentes e indicadores.');

  console.log('\n================================================================');
  console.log(
    `  TODOS OS TESTES PASSARAM (36 artigos | 7/7 obrigatórios | 12/12 cenários avançados | CRUD/auth)`
  );
  console.log('================================================================\n');
}

runTests().catch((err) => {
  console.error('\n[ERRO NOS TESTES]:', err);
  process.exit(1);
});
