import 'dotenv/config';
import { initDatabase } from './index.js';
import type { AgentSlug, ConversationStatus, SentimentLabel } from '../types/domain.js';
import { WELCOME_MESSAGE } from '../services/chatService.js';

interface Turn {
  sender: 'student' | 'agent' | 'system';
  agentSlug?: AgentSlug;
  agentName?: string;
  content: string;
  kbTitle?: string;
  routedBy?: string;
  handoffOffered?: boolean;
  handoffTriggered?: boolean;
  handoffReason?: string;
  delaySeconds?: number;
}

interface SimulatedChat {
  studentName: string | null;
  subject: string;
  finalAgentSlug: AgentSlug;
  status: ConversationStatus;
  sentiment: SentimentLabel;
  sentimentScore: number;
  sentimentRationale: string;
  hoursAgo: number;
  handoffReason?: string;
  turns: Turn[];
}

const A_GEN = { agentSlug: 'generalist' as AgentSlug, agentName: 'Agente Generalista' };
const A_ENR = {
  agentSlug: 'enrollment' as AgentSlug,
  agentName: 'Especialista em Matrícula e Documentação',
  routedBy: 'generalist',
};
const A_FIN = {
  agentSlug: 'financial' as AgentSlug,
  agentName: 'Especialista Financeiro',
  routedBy: 'generalist',
};
const A_ACA = {
  agentSlug: 'academic' as AgentSlug,
  agentName: 'Especialista Acadêmico',
  routedBy: 'generalist',
};

const SIMULATED_CHATS: SimulatedChat[] = [
  // =========================================================================
  // 1–20: FINALIZADAS (resolved) — diálogos completos com resolução confirmada
  // =========================================================================
  {
    studentName: 'Ana Clara Mendes',
    subject: 'Documentos para matrícula',
    finalAgentSlug: 'enrollment',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.92,
    sentimentRationale: 'Estudante agradeceu após resolver dúvida sobre certificado do ensino médio.',
    hoursAgo: 138,
    turns: [
      {
        sender: 'student',
        content: 'Oi! Fui aprovada em Administração e queria ver quais documentos preciso enviar pra matrícula.',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Documentos obrigatórios para matrícula e regras de validação',
        content:
          'Parabéns pela aprovação, Ana Clara! Para efetivar a matrícula inicial, envie digitalizados em **Portal do Aluno > Secretaria Digital > Envio de Documentos**:\n- RG ou CNH (frente e verso) e CPF\n- Certidão de nascimento ou casamento\n- Comprovante de residência atualizado\n- Título de eleitor e quitação eleitoral (maiores de 18)\n- Certificado de Conclusão e Histórico Escolar do Ensino Médio',
      },
      {
        sender: 'student',
        content: 'Minha escola ainda não entregou o certificado definitivo, só me deram uma declaração de conclusão. Serve por enquanto?',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Documentos obrigatórios para matrícula e regras de validação',
        content:
          'Serve sim! Você pode enviar a **Declaração de Conclusão do Ensino Médio** emitida pela escola temporariamente. O item ficará registrado como pendência documental no portal até você conseguir enviar o certificado e histórico definitivos.',
      },
      {
        sender: 'student',
        content: 'Ah perfeito, que alívio! Vou digitalizar tudo agora e enviar pelo portal. Muito obrigada!',
      },
      {
        sender: 'agent',
        ...A_GEN,
        content: 'Por nada, Ana Clara! Seja muito bem-vinda ao Instituto Horizonte. Qualquer outra dúvida, é só chamar por aqui.',
      },
    ],
  },
  {
    studentName: 'Bruno Henrique Costa',
    subject: 'Rematrícula e segunda via de boleto',
    finalAgentSlug: 'financial',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.87,
    sentimentRationale: 'Mudança de assunto atendida com sucesso (Matrícula -> Financeiro) e confirmação final.',
    hoursAgo: 131,
    turns: [
      {
        sender: 'student',
        content: 'Boa tarde! Como faço pra fazer minha rematrícula e colocar uma disciplina de DP junto na grade?',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Processo de rematrícula semestral e ajuste de grade',
        content:
          'Boa tarde, Bruno! Acesse **Portal do Aluno > Matrícula > Rematrícula Online** dentro do prazo do calendário. Na etapa de ajuste de grade, você consegue incluir a disciplina pendente (respeitando pré-requisitos e choques de horário) antes de confirmar o termo de renovação.',
      },
      {
        sender: 'student',
        content: 'Show, entendi. Aproveitando, já consigo baixar o boleto deste mês também? Perdi o e-mail com a fatura.',
      },
      {
        sender: 'agent',
        ...A_FIN,
        kbTitle: 'Emissão de boleto e segunda via',
        content:
          'Consegue sim! Basta acessar **Portal do Aluno > Financeiro > Meus Boletos / Parcelas**, localizar a parcela do mês e clicar em **Baixar PDF** ou copiar a **Linha Digitável / QR Code Pix**.',
      },
      {
        sender: 'student',
        content: 'Achei os dois aqui no portal, tudo certinho! Valeu demais pela ajuda.',
      },
      {
        sender: 'agent',
        ...A_FIN,
        content: 'Por nada, Bruno! Bom semestre letivo para você.',
      },
    ],
  },
  {
    studentName: 'Camila Ferreira Lima',
    subject: 'Declaração de vínculo para estágio',
    finalAgentSlug: 'enrollment',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.9,
    sentimentRationale: 'Estudante conseguiu emitir a declaração com QR Code na hora.',
    hoursAgo: 124,
    turns: [
      {
        sender: 'student',
        content: 'O RH da empresa onde vou estagiar pediu uma declaração de matrícula com assinatura ou validação. Como eu peço?',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Solicitação de declarações acadêmicas e validação digital',
        content:
          'Entre em **Portal do Aluno > Secretaria Digital > Requerimentos e Declarações** e selecione **Declaração de Matrícula / Vínculo Ativo**. O arquivo é gerado com código verificador e **QR Code** para conferência de autenticidade direto pelo RH.',
      },
      {
        sender: 'student',
        content: 'Ela já sai na hora ou precisa ir buscar na secretaria?',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Solicitação de declarações acadêmicas e validação digital',
        content:
          'Não precisa ir presencialmente — as declarações padronizadas ficam disponíveis para download direto na aba *Meus Requerimentos* assim que processadas pelo sistema.',
      },
      {
        sender: 'student',
        content: 'Acabei de solicitar e já baixei o PDF com o QR Code! Muito obrigada.',
      },
      {
        sender: 'agent',
        ...A_ENR,
        content: 'Excelente, Camila! Boa sorte no seu estágio!',
      },
    ],
  },
  {
    studentName: 'Gabriela Oliveira Souza',
    subject: 'Colação de grau e diploma digital',
    finalAgentSlug: 'enrollment',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.94,
    sentimentRationale: 'Formanda muito satisfeita com explicação detalhada sobre diploma digital MEC.',
    hoursAgo: 118,
    turns: [
      {
        sender: 'student',
        content: 'Oi! Estou encerrando o último período agora. O diploma ainda é em papel ou já é digital?',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Colação de grau, certificado de conclusão e diploma digital',
        content:
          'O diploma emitido pelo Instituto Horizonte segue o padrão MEC de **Diploma Digital** (arquivo XML assinado digitalmente + Representação Visual RVDD com validação eletrônica), disponibilizado diretamente no Portal do Aluno após a colação de grau e assinatura da ata.',
      },
      {
        sender: 'student',
        content: 'E se eu precisar comprovar que me formei antes do diploma ficar pronto pra dar entrada no meu conselho profissional?',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Colação de grau, certificado de conclusão e diploma digital',
        content:
          'Logo após a colação de grau e assinatura da ata, você pode solicitar a **Declaração / Certificado de Conclusão** na Secretaria Digital, que serve justamente para apresentar ao conselho profissional ou empregador enquanto o registro do Diploma Digital é concluído.',
      },
      {
        sender: 'student',
        content: 'Era exatamente isso que eu precisava saber! Obrigada de verdade.',
      },
      {
        sender: 'agent',
        ...A_ENR,
        content: 'Por nada, Gabriela! Parabéns pela formatura e muito sucesso nessa nova fase.',
      },
    ],
  },
  {
    studentName: 'Larissa Moura Cavalcanti',
    subject: 'Formas de pagamento e compensação Pix',
    finalAgentSlug: 'financial',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.89,
    sentimentRationale: 'Pagamento via Pix confirmado rapidamente pela aluna.',
    hoursAgo: 112,
    turns: [
      {
        sender: 'student',
        content: 'Oi, se eu pagar minha mensalidade pelo Pix do portal, demora dias úteis igual boleto pra dar baixa?',
      },
      {
        sender: 'agent',
        ...A_FIN,
        kbTitle: 'Compensação bancária e baixa de pagamento no portal',
        content:
          'Não! O **Pix (QR Code ou Copia e Cola)** gerado diretamente na parcela em **Financeiro > Meus Boletos** costuma ser identificado em poucos minutos após a confirmação bancária, diferente do boleto tradicional que segue o ciclo de compensação interbancária.',
      },
      {
        sender: 'student',
        content: 'Nossa, bem mais prático! Vou pagar pelo Pix então. E o recibo fica no portal também?',
      },
      {
        sender: 'agent',
        ...A_FIN,
        kbTitle: 'Emissão de comprovantes, extrato financeiro e informe de IRPF',
        content:
          'Sim! Assim que a parcela mudar para *Liquidada*, o comprovante fica disponível em **Financeiro > Extrato e Comprovantes**.',
      },
      {
        sender: 'student',
        content: 'Paguei aqui pelo Pix e já apareceu como liquidada! Obrigada!',
      },
      {
        sender: 'agent',
        ...A_FIN,
        content: 'Perfeito, Larissa! Qualquer outra dúvida, estamos à disposição.',
      },
    ],
  },
  {
    studentName: 'Natália Azevedo Monteiro',
    subject: 'Informe financeiro para IRPF',
    finalAgentSlug: 'financial',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.86,
    sentimentRationale: 'Aluna encontrou e baixou o informe de IRPF sem dificuldade.',
    hoursAgo: 105,
    turns: [
      {
        sender: 'student',
        content: 'Boa noite, meu contador pediu o informe anual de pagamentos da faculdade pro Imposto de Renda. Onde pego?',
      },
      {
        sender: 'agent',
        ...A_FIN,
        kbTitle: 'Emissão de comprovantes, extrato financeiro e informe de IRPF',
        content:
          'Boa noite, Natália! Acesse **Portal do Aluno > Financeiro > Informe de Rendimentos / IRPF**, selecione o ano-calendário desejado e clique para gerar o PDF consolidado.',
      },
      {
        sender: 'student',
        content: 'Vi aqui que tem também Declaração de Quitação Anual. Posso baixar os dois?',
      },
      {
        sender: 'agent',
        ...A_FIN,
        kbTitle: 'Emissão de comprovantes, extrato financeiro e informe de IRPF',
        content:
          'Pode sim! A Declaração de Quitação Anual fica disponível na mesma seção para exercícios encerrados sem pendências.',
      },
      {
        sender: 'student',
        content: 'Baixei os dois certinho aqui. Muito obrigada!',
      },
      {
        sender: 'agent',
        ...A_FIN,
        content: 'Por nada, Natália! Tenha uma ótima noite.',
      },
    ],
  },
  {
    studentName: 'Vinícius Santana Prado',
    subject: 'Pendência financeira e realização de provas',
    finalAgentSlug: 'financial',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.88,
    sentimentRationale: 'Alívio claro ao confirmar direito de fazer provas normalmente.',
    hoursAgo: 99,
    turns: [
      {
        sender: 'student',
        content: 'Cara, atrasei a mensalidade desse mês porque meu salário atrasou. Vão me bloquear de fazer a prova amanhã?',
      },
      {
        sender: 'agent',
        ...A_FIN,
        kbTitle: 'Pendências financeiras, direitos acadêmicos e rematrícula',
        content:
          'Fique tranquilo, Vinícius! De acordo com a legislação educacional e as diretrizes do Instituto Horizonte, pendências financeiras **não** impedem você de realizar provas nem frequentar aulas durante o semestre em curso.',
      },
      {
        sender: 'student',
        content: 'Ufa, que susto! Então isso só afeta na hora de renovar pro próximo semestre, né?',
      },
      {
        sender: 'agent',
        ...A_FIN,
        kbTitle: 'Pendências financeiras, direitos acadêmicos e rematrícula',
        content:
          'Exatamente. Para a **rematrícula** do semestre seguinte, será necessário estar regularizado ou com acordo formalizado em **Financeiro > Negociação de Débitos**.',
      },
      {
        sender: 'student',
        content: 'Beleza, semana que vem já acerto tudo. Valeu mesmo por tranquilizar!',
      },
      {
        sender: 'agent',
        ...A_FIN,
        content: 'Por nada! Desejamos uma excelente prova amanhã.',
      },
    ],
  },
  {
    studentName: 'Bernardo Lemos Queiroz',
    subject: 'Estágio supervisionado e assinatura de TCE',
    finalAgentSlug: 'academic',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.93,
    sentimentRationale: 'Estudante empolgado com estágio e satisfeito com o passo a passo do TCE.',
    hoursAgo: 93,
    turns: [
      {
        sender: 'student',
        content: 'Fui aprovado num estágio na minha área! A empresa mandou o TCE pra faculdade assinar, onde eu envio?',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Estágio supervisionado (obrigatório e não obrigatório)',
        content:
          'Parabéns pela conquista, Bernardo! Antes de iniciar as atividades na empresa, cadastre a vaga em **Portal do Aluno > Acadêmico > Estágios > Novo Termo de Compromisso (TCE)** e anexe o TCE junto com o Plano de Atividades contendo os dados da concedente, supervisor e seguro contra acidentes pessoais.',
      },
      {
        sender: 'student',
        content: 'Posso começar a trabalhar segunda-feira antes de sair a assinatura ou preciso esperar?',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Estágio supervisionado (obrigatório e não obrigatório)',
        content:
          'É importante aguardar a assinatura digital da Coordenação de Estágios antes de iniciar, pois estágios começados sem TCE assinado previamente podem não ser validados como horas obrigatórias.',
      },
      {
        sender: 'student',
        content: 'Boa, ainda bem que perguntei! Já vou subir o documento hoje mesmo. Obrigado!',
      },
      {
        sender: 'agent',
        ...A_ACA,
        content: 'Por nada, Bernardo! Muito sucesso no estágio!',
      },
    ],
  },
  {
    studentName: 'Daniela Rezende Amaral',
    subject: 'Recuperação de acesso ao AVA',
    finalAgentSlug: 'academic',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.85,
    sentimentRationale: 'Aluna recuperou acesso ao AVA e enviou trabalho a tempo.',
    hoursAgo: 88,
    turns: [
      {
        sender: 'student',
        content: 'Socorro, não consigo entrar no AVA! Diz que minha senha está incorreta e tenho trabalho pra entregar até 23h59.',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Ambiente Virtual de Aprendizagem (AVA) e suporte de acesso',
        content:
          'Calma que dá para resolver rápido! Tente primeiro clicar em **Recuperar senha** na tela de login do AVA para receber o link de redefinição no seu e-mail cadastrado. Você também pode tentar acessar pelo atalho **Acessar AVA** dentro do Portal do Aluno.',
      },
      {
        sender: 'student',
        content: 'Testei pelo atalho do Portal do Aluno e abriu direto! E também já redefini a senha pelo e-mail.',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Ambiente Virtual de Aprendizagem (AVA) e suporte de acesso',
        content:
          'Ótima notícia, Daniela! Assim que anexar o trabalho no AVA, lembre-se de salvar o protocolo/comprovante de envio gerado pela plataforma.',
      },
      {
        sender: 'student',
        content: 'Enviado e comprovante salvo! Muito obrigada mesmo!',
      },
      {
        sender: 'agent',
        ...A_ACA,
        content: 'Por nada! Bons estudos!',
      },
    ],
  },
  {
    studentName: 'Wanessa Borges Cunha',
    subject: 'Calendário acadêmico e início das aulas',
    finalAgentSlug: 'academic',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.9,
    sentimentRationale: 'Aluna satisfeita com informações do calendário acadêmico.',
    hoursAgo: 82,
    turns: [
      {
        sender: 'student',
        content: 'Oi! Quando começam as aulas do próximo semestre? Quero programar minha viagem de férias.',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Calendário acadêmico, início e término das aulas',
        content:
          'De acordo com o calendário cadastrado para o Instituto Horizonte, a previsão de início do **1º semestre** é na primeira segunda-feira de fevereiro e a do **2º semestre** na primeira segunda-feira de agosto.',
      },
      {
        sender: 'student',
        content: 'Onde vejo as datas de provas e feriados certinho?',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Calendário acadêmico, início e término das aulas',
        content:
          'A versão completa com feriados, janelas de rematrícula, semanas de provas, segunda chamada e exame final está publicada em **Portal do Aluno > Acadêmico > Calendário Acadêmico**.',
      },
      {
        sender: 'student',
        content: 'Perfeito, já baixei o calendário aqui. Obrigada!',
      },
      {
        sender: 'agent',
        ...A_ACA,
        content: 'Por nada, Wanessa! Ótimas férias!',
      },
    ],
  },
  {
    studentName: 'Henrique Barbosa Teixeira',
    subject: 'Carteirinha digital e inclusão de nome social',
    finalAgentSlug: 'enrollment',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.91,
    sentimentRationale: 'Agradecimento claro após orientação acolhedora sobre nome social.',
    hoursAgo: 77,
    turns: [
      {
        sender: 'student',
        content: 'Boa tarde! Como faço pra emitir a carteirinha digital da faculdade e também solicitar a inclusão do meu nome social?',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Carteirinha estudantil digital e atualização cadastral (inclusive nome social)',
        content:
          'Boa tarde! A carteirinha institucional fica disponível em **Portal do Aluno > Meu Perfil > Carteira Digital**. Já a **inclusão de Nome Social** (para uso em chamadas, AVA, crachá e documentos internos) pode ser solicitada em **Secretaria Digital > Atualização Cadastral**.',
      },
      {
        sender: 'student',
        content: 'E pra meia-entrada de cinema/show essa carteirinha do portal serve?',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Carteirinha estudantil digital e atualização cadastral (inclusive nome social)',
        content:
          'A carteira digital do portal é voltada para acesso e serviços internos do campus. Para a meia-entrada nacional (DNE), emita a **Declaração de Matrícula** na Secretaria Digital e apresente à entidade estudantil emissora credenciada.',
      },
      {
        sender: 'student',
        content: 'Tudo super claro, já abri o protocolo aqui. Muito obrigado!',
      },
      {
        sender: 'agent',
        ...A_ENR,
        content: 'Disponha! Qualquer dúvida, estamos por aqui.',
      },
    ],
  },
  {
    studentName: 'Aline Siqueira Campos',
    subject: 'Atividades complementares e certificados',
    finalAgentSlug: 'academic',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.86,
    sentimentRationale: 'Aluna conseguiu enviar certificados de horas complementares.',
    hoursAgo: 72,
    turns: [
      {
        sender: 'student',
        content: 'Participei de uma semana acadêmica e fiz dois cursos online da minha área. Como faço pra contabilizar como horas complementares?',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Atividades complementares (horas obrigatórias)',
        content:
          'Acesse **Portal do Aluno > Acadêmico > Atividades Complementares**, preencha o título, instituição promotora, data e carga horária, e anexe cada certificado em PDF contendo seu nome completo, carga horária e validação.',
      },
      {
        sender: 'student',
        content: 'As horas entram na hora ou alguém aprova primeiro?',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Atividades complementares (horas obrigatórias)',
        content:
          'A Coordenação do Curso analisa cada certificado enviado conforme o regulamento do seu curso e, após aprovação, credita as horas no seu painel de integralização.',
      },
      {
        sender: 'student',
        content: 'Entendi, acabei de subir os três PDFs lá! Obrigada.',
      },
      {
        sender: 'agent',
        ...A_ACA,
        content: 'Perfeito, Aline! Você pode acompanhar o status da validação direto nessa mesma tela.',
      },
    ],
  },
  {
    studentName: 'Sabrina Nogueira Peixoto',
    subject: 'Compensação bancária de boleto',
    finalAgentSlug: 'financial',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.8,
    sentimentRationale: 'Aluna descobriu que o boleto estava apenas agendado no banco.',
    hoursAgo: 66,
    turns: [
      {
        sender: 'student',
        content: 'Oi, paguei meu boleto no sábado pelo app do banco e hoje segunda de manhã ainda está em aberto no portal. Deu algum erro?',
      },
      {
        sender: 'agent',
        ...A_FIN,
        kbTitle: 'Compensação bancária e baixa de pagamento no portal',
        content:
          'Não necessariamente! Boletos pagos em finais de semana ou feriados só começam a ser processados no próximo dia útil, e depois passam pela compensação interbancária. Vale também checar no app do banco se o pagamento não ficou apenas como **agendamento**.',
      },
      {
        sender: 'student',
        content: 'Fui olhar o extrato do banco e realmente tinha ficado agendado pro fim do dia de hoje! Kkk obrigado por avisar.',
      },
      {
        sender: 'agent',
        ...A_FIN,
        content: 'Acontece bastante! Depois que debitar, basta aguardar o prazo normal de compensação bancária que o portal atualiza automaticamente.',
      },
    ],
  },
  {
    studentName: 'Fernanda Carvalho Teles',
    subject: 'Acesso à biblioteca digital',
    finalAgentSlug: 'academic',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.88,
    sentimentRationale: 'Estudante conseguiu acessar a biblioteca virtual com sucesso.',
    hoursAgo: 61,
    turns: [
      {
        sender: 'student',
        content: 'Preciso de um livro da bibliografia da disciplina mas não consigo ir ao campus hoje. Tem versão online?',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Biblioteca física e biblioteca digital',
        content:
          'Tem sim! Acesse **Portal do Aluno > Acadêmico > Biblioteca Virtual** com seu login institucional. O acervo digital fica disponível 24h com e-books, periódicos e bases científicas.',
      },
      {
        sender: 'student',
        content: 'E se eu pegar livro físico semana que vem, consigo renovar pelo site?',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Biblioteca física e biblioteca digital',
        content:
          'Sim! A renovação e a reserva podem ser feitas online pelo catálogo da biblioteca antes da data de devolução, desde que não haja reserva pendente por outro estudante.',
      },
      {
        sender: 'student',
        content: 'Achei o e-book aqui na Biblioteca Virtual! Valeu demais.',
      },
      {
        sender: 'agent',
        ...A_ACA,
        content: 'Ótima leitura e bons estudos, Fernanda!',
      },
    ],
  },
  {
    studentName: 'Gustavo Neres Alencar',
    subject: 'Monitoria e iniciação científica',
    finalAgentSlug: 'academic',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.9,
    sentimentRationale: 'Estudante satisfeito com orientações sobre editais de monitoria e IC.',
    hoursAgo: 55,
    turns: [
      {
        sender: 'student',
        content: 'Fui super bem em Algoritmos no semestre passado e queria ser monitor ou entrar em iniciação científica. Como funciona?',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Monitoria acadêmica, iniciação científica e projetos de extensão',
        content:
          'Que iniciativa legal, Gustavo! A **Monitoria Acadêmica** é aberta a estudantes já aprovados na disciplina, e a **Iniciação Científica (IC)** permite desenvolver pesquisas orientadas por docentes. Os editais semestrais ficam em **Portal do Aluno > Acadêmico > Pesquisa, Monitoria e Extensão**.',
      },
      {
        sender: 'student',
        content: 'Isso também conta pras horas complementares?',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Atividades complementares (horas obrigatórias)',
        content:
          'Sim! Monitoria, iniciação científica e projetos de extensão certificados costumam ser aceitos como Atividades Complementares conforme o regulamento do curso.',
      },
      {
        sender: 'student',
        content: 'Massa demais! Vou ficar de olho no edital lá no portal. Obrigado!',
      },
      {
        sender: 'agent',
        ...A_ACA,
        content: 'Sucesso na seleção, Gustavo!',
      },
    ],
  },
  {
    studentName: 'Matheus Correia Pinto',
    subject: 'Pagamento recorrente no cartão',
    finalAgentSlug: 'financial',
    status: 'resolved',
    sentiment: 'neutral',
    sentimentScore: 0.58,
    sentimentRationale: 'Dúvida esclarecida de forma direta sobre cartão recorrente.',
    hoursAgo: 50,
    turns: [
      {
        sender: 'student',
        content: 'Quero colocar minha mensalidade no cartão de crédito automático pra não esquecer de pagar. Tem essa opção?',
      },
      {
        sender: 'agent',
        ...A_FIN,
        kbTitle: 'Formas de pagamento aceitas',
        content:
          'Tem sim, Matheus! No **Portal do Aluno > Financeiro**, você pode habilitar o **cartão de crédito recorrente** (ou pagar avulso), além de boleto bancário e Pix.',
      },
      {
        sender: 'student',
        content: 'Entendi, vou configurar lá no menu Financeiro. Valeu.',
      },
      {
        sender: 'agent',
        ...A_FIN,
        content: 'Por nada! Qualquer dúvida, estamos à disposição.',
      },
    ],
  },
  {
    studentName: 'Isabela Duarte Cardoso',
    subject: 'Histórico escolar oficial e ementas',
    finalAgentSlug: 'enrollment',
    status: 'resolved',
    sentiment: 'neutral',
    sentimentScore: 0.56,
    sentimentRationale: 'Atendimento objetivo finalizado após orientação correta.',
    hoursAgo: 46,
    turns: [
      {
        sender: 'student',
        content: 'Vou prestar um processo seletivo de pós-graduação e pediram histórico oficial assinado + ementas das matérias. Peço onde?',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Histórico escolar oficial e solicitação de ementas',
        content:
          'Você faz os dois pedidos em **Portal do Aluno > Secretaria Digital > Requerimentos**: um para **Histórico Escolar Oficial** (assinado digitalmente) e outro em **Planos de Ensino / Ementas**, indicando quais disciplinas precisa.',
      },
      {
        sender: 'student',
        content: 'Ah, então não é aquele histórico simples da aba Acadêmico, né?',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Histórico escolar oficial e solicitação de ementas',
        content:
          'Isso mesmo! O da aba Acadêmico é apenas para visualização simples e não tem validade documental oficial. Para processos seletivos, solicite sempre o oficial pela Secretaria Digital.',
      },
      {
        sender: 'student',
        content: 'Perfeito, já abri os dois requerimentos. Obrigada.',
      },
      {
        sender: 'agent',
        ...A_ENR,
        content: 'Por nada, Isabela! Boa sorte no processo seletivo.',
      },
    ],
  },
  {
    studentName: 'João Pedro Silveira',
    subject: 'Ingresso via ENEM e segunda graduação',
    finalAgentSlug: 'enrollment',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.85,
    sentimentRationale: 'Candidato satisfeito com esclarecimento sobre portador de diploma.',
    hoursAgo: 42,
    turns: [
      {
        sender: 'student',
        content: 'Já sou formado em outra faculdade e quero fazer uma segunda graduação no Instituto Horizonte. Preciso fazer vestibular ou ENEM?',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Formas de ingresso: ENEM, Vestibular, 2ª Graduação e Reingresso',
        content:
          'Não precisa fazer vestibular! Quem já concluiu curso superior reconhecido pelo MEC pode ingressar na modalidade **Portador de Diploma (Segunda Graduação)** na área de Processos Seletivos do portal institucional.',
      },
      {
        sender: 'student',
        content: 'E consigo eliminar matérias parecidas que eu já fiz na primeira faculdade?',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Transferência externa e aproveitamento de disciplinas',
        content:
          'Sim! Após ingressar, basta abrir requerimento em **Secretaria Digital > Transferência / Aproveitamento de Estudos** anexando o histórico escolar e as ementas das disciplinas cursadas para análise da Coordenação.',
      },
      {
        sender: 'student',
        content: 'Show de bola, vou me inscrever ainda hoje. Muito obrigado!',
      },
      {
        sender: 'agent',
        ...A_ENR,
        content: 'Será um prazer receber você no Instituto Horizonte!',
      },
    ],
  },
  {
    studentName: 'Ursula Freitas Barros',
    subject: 'Desconto por convênio empresa',
    finalAgentSlug: 'financial',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.83,
    sentimentRationale: 'Estudante orientada sobre documentação de convênio empresarial.',
    hoursAgo: 38,
    turns: [
      {
        sender: 'student',
        content: 'Descobri que a empresa onde trabalho tem convênio com vocês. Como faço pra ativar o benefício?',
      },
      {
        sender: 'agent',
        ...A_FIN,
        kbTitle: 'Bolsas de estudo, descontos institucionais e convênios',
        content:
          'Acesse **Portal do Aluno > Financeiro > Bolsas e Convênios** e abra um protocolo anexando um comprovante atualizado de vínculo empregatício (holerite recente, carteira de trabalho digital ou declaração do RH).',
      },
      {
        sender: 'student',
        content: 'Precisa renovar todo semestre ou vale pro curso todo?',
      },
      {
        sender: 'agent',
        ...A_FIN,
        kbTitle: 'Bolsas de estudo, descontos institucionais e convênios',
        content:
          'Benefícios vinculados a convênios passam por conferência periódica de requisitos acadêmicos e financeiros conforme o termo assinado. Confira as regras específicas do seu convênio no retorno do protocolo.',
      },
      {
        sender: 'student',
        content: 'Entendi certinho, vou anexar meu holerite lá agora. Obrigada!',
      },
      {
        sender: 'agent',
        ...A_FIN,
        content: 'Por nada, Ursula! Qualquer dúvida, conte com a gente.',
      },
    ],
  },
  {
    studentName: 'Yasmin Pacheco Farias',
    subject: 'Consulta de notas, faltas e matriz curricular',
    finalAgentSlug: 'academic',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.84,
    sentimentRationale: 'Estudante esclareceu onde ver notas, frequência e integralização.',
    hoursAgo: 34,
    turns: [
      {
        sender: 'student',
        content: 'Oi, sou caloura ainda e me perdi no portal. Onde vejo minhas notas e quantas faltas eu tenho?',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Consulta de notas, avaliações e frequência',
        content:
          'Bem-vinda, Yasmin! Para ver notas e frequência, acesse **Portal do Aluno > Acadêmico > Boletim e Frequência** e selecione o semestre atual.',
      },
      {
        sender: 'student',
        content: 'E pra ver todas as matérias que ainda vou ter até me formar?',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Consulta de disciplinas, grade horária e matriz curricular',
        content:
          'Essa visão completa do curso fica em **Acadêmico > Matriz Curricular / Integralização**, mostrando as disciplinas já cursadas, em andamento e futuras.',
      },
      {
        sender: 'student',
        content: 'Achei tudo aqui! Super fácil depois que a gente aprende. Obrigada!',
      },
      {
        sender: 'agent',
        ...A_ACA,
        content: 'Por nada! Qualquer outra dúvida sobre o portal, pode perguntar sempre.',
      },
    ],
  },

  // =========================================================================
  // 21–31: EM ANDAMENTO (active) — conversas genuinamente abertas / no meio
  // =========================================================================
  {
    studentName: 'Diego Alves Rocha',
    subject: 'Aproveitamento de disciplinas (transferência)',
    finalAgentSlug: 'enrollment',
    status: 'active',
    sentiment: 'neutral',
    sentimentScore: 0.54,
    sentimentRationale: 'Estudante ainda verificando documentos da instituição anterior.',
    hoursAgo: 29,
    turns: [
      {
        sender: 'student',
        content: 'Oi, estou transferindo de outra faculdade e já peguei o histórico lá. Precisa mesmo das ementas de todas as matérias?',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Transferência externa e aproveitamento de disciplinas',
        content:
          'Sim, Diego! Para a Coordenação avaliar a equivalência de conteúdo programático e carga horária, é necessário anexar tanto o **Histórico Escolar oficial** quanto as **ementas/planos de ensino** das disciplinas em que você foi aprovado.',
      },
      {
        sender: 'student',
        content: 'Entendi, vou baixar os PDFs das ementas no portal antigo agora e já volto aqui pra confirmar o caminho do requerimento.',
      },
    ],
  },
  {
    studentName: 'Eduarda Santos Ribeiro',
    subject: 'Transferência interna de turno',
    finalAgentSlug: 'enrollment',
    status: 'active',
    sentiment: 'neutral',
    sentimentScore: 0.56,
    sentimentRationale: 'Aluna avaliando impacto da mudança de turno antes de protocolar.',
    hoursAgo: 25,
    turns: [
      {
        sender: 'student',
        content: 'Comecei a trabalhar de manhã e quero mudar do turno matutino pro noturno. Se eu trocar de turno, perco minha bolsa?',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Transferência interna (mudança de curso, turno ou modalidade)',
        content:
          'A mudança de turno é solicitada em **Portal do Aluno > Secretaria Digital > Transferência Interna** dentro do prazo do calendário. Como alterações de turno podem impactar regras específicas de bolsas ou convênios, recomendo confirmar as condições da sua bolsa antes de aceitar o termo aditivo.',
      },
      {
        sender: 'student',
        content: 'Certo, vou olhar no meu termo de bolsa qual é o nome exato do programa e já te mando aqui.',
      },
    ],
  },
  {
    studentName: 'Karina Batista Gomes',
    subject: 'Protocolo "Aguardando aluno"',
    finalAgentSlug: 'enrollment',
    status: 'active',
    sentiment: 'neutral',
    sentimentScore: 0.52,
    sentimentRationale: 'Aluna abrindo o protocolo para conferir qual anexo faltou.',
    hoursAgo: 21,
    turns: [
      {
        sender: 'student',
        content: 'Meu requerimento de histórico apareceu como "Aguardando aluno" mas eu já tinha enviado tudo.',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Acompanhamento de protocolos e requerimentos na Secretaria Digital',
        content:
          'Quando o status muda para **Aguardando aluno** em **Secretaria Digital > Meus Protocolos**, a equipe costuma deixar uma observação dentro do próprio chamado explicando qual arquivo ficou ilegível ou faltando. Você consegue abrir o detalhe do protocolo para ver a mensagem?',
      },
      {
        sender: 'student',
        content: 'Estou abrindo o portal no celular agora, só um segundo que já te falo o que está escrito lá.',
      },
    ],
  },
  {
    studentName: 'Patrícia Lopes Araújo',
    subject: 'Aditamento semestral do FIES',
    finalAgentSlug: 'financial',
    status: 'active',
    sentiment: 'neutral',
    sentimentScore: 0.53,
    sentimentRationale: 'Estudante tirando dúvidas sobre etapas do aditamento FIES.',
    hoursAgo: 18,
    turns: [
      {
        sender: 'student',
        content: 'Boa tarde! É meu primeiro semestre com FIES e ainda não entendi se o aditamento eu faço no site do governo ou no portal da faculdade.',
      },
      {
        sender: 'agent',
        ...A_FIN,
        kbTitle: 'Programas governamentais: FIES e ProUni',
        content:
          'O **aditamento semestral** do FIES (simplificado ou não simplificado) é validado nos sistemas oficiais do agente operador dentro do calendário divulgado, acompanhando também os avisos do núcleo FIES/ProUni no Portal do Aluno.',
      },
      {
        sender: 'student',
        content: 'E se for não simplificado, preciso ir até o banco ou consigo resolver tudo online? Vou conferir qual é o meu tipo.',
      },
    ],
  },
  {
    studentName: 'Thiago Vasconcelos Dias',
    subject: 'Alteração de data de vencimento',
    finalAgentSlug: 'financial',
    status: 'active',
    sentiment: 'neutral',
    sentimentScore: 0.51,
    sentimentRationale: 'Aluno avaliando se vale a pena mudar vencimento considerando desconto.',
    hoursAgo: 15,
    turns: [
      {
        sender: 'student',
        content: 'Quero trocar o vencimento do meu boleto do dia 5 pro dia 15. Já vale pra parcela desse mês?',
      },
      {
        sender: 'agent',
        ...A_FIN,
        kbTitle: 'Alteração de data de vencimento e dados do responsável financeiro',
        content:
          'A solicitação é feita em **Portal do Aluno > Financeiro > Solicitações Financeiras > Alteração de Vencimento** (conforme datas disponíveis no seu contrato) e, quando aprovada, passa a valer para **parcelas futuras ainda não vencidas**. Vale lembrar que alguns descontos de pontualidade podem depender da data original.',
      },
      {
        sender: 'student',
        content: 'Hmm, bom saber disso do desconto! Deixa eu checar no meu boleto se eu tenho desconto de pontualidade antes de pedir.',
      },
    ],
  },
  {
    studentName: null,
    subject: 'Negociação de débitos',
    finalAgentSlug: 'financial',
    status: 'active',
    sentiment: 'negative',
    sentimentScore: 0.67,
    sentimentRationale: 'Estudante preocupado com parcelas em aberto, avaliando oferta de transferência.',
    hoursAgo: 12,
    turns: [
      {
        sender: 'student',
        content: 'Estou com duas parcelas atrasadas e quando entrei em Negociação de Débitos no portal não apareceu nenhuma proposta.',
      },
      {
        sender: 'agent',
        ...A_FIN,
        kbTitle: 'Orientação geral para negociação de débitos',
        content:
          'Quando não aparece proposta padronizada online em **Financeiro > Negociação de Débitos**, a análise de parcelamento precisa ser feita individualmente pela equipe financeira.\n\n**Deseja que eu transfira este atendimento para um atendente humano do setor financeiro?** *(Responda **Sim** para transferir.)*',
        handoffOffered: true,
        handoffReason: 'Sem proposta online de negociação — requer análise individual financeira.',
      },
    ],
  },
  {
    studentName: 'Zeca Tavares Machado',
    subject: 'Segunda chamada de prova e atestado médico',
    finalAgentSlug: 'academic',
    status: 'active',
    sentiment: 'negative',
    sentimentScore: 0.65,
    sentimentRationale: 'Preocupação por ter perdido avaliação por internação médica.',
    hoursAgo: 10,
    turns: [
      {
        sender: 'student',
        content: 'Fiquei internado ontem à noite e perdi a prova de Cálculo hoje cedo. Ainda dá tempo de pedir segunda chamada?',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Segunda chamada de prova, revisão de nota e justificativa de faltas',
        content:
          'Melhoras para você, Zeca! Sim, você deve abrir o pedido em **Portal do Aluno > Acadêmico > Solicitação de Segunda Chamada** anexando o atestado/laudo médico dentro do prazo previsto no calendário acadêmico. Se o médico indicou afastamento prolongado, também existe o **Regime de Exercícios Domiciliares** pela Secretaria Digital.',
      },
      {
        sender: 'student',
        content: 'O médico me deu 12 dias de repouso. Vou pegar a foto do laudo aqui pra ver se peço só segunda chamada ou regime domiciliar.',
      },
    ],
  },
  {
    studentName: 'Clarice Medeiros Braga',
    subject: 'Orientador e normas do TCC',
    finalAgentSlug: 'academic',
    status: 'active',
    sentiment: 'neutral',
    sentimentScore: 0.55,
    sentimentRationale: 'Estudante organizando início do TCC no AVA.',
    hoursAgo: 8,
    turns: [
      {
        sender: 'student',
        content: 'Oi! Começo o TCC esse semestre e queria saber onde pego o template ABNT da faculdade e como escolho o orientador.',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Trabalho de Conclusão de Curso (TCC)',
        content:
          'O Manual de Normas (ABNT/template) e o cronograma de entregas ficam dentro da própria disciplina de **TCC no AVA**. A vinculação ao docente orientador segue as linhas de pesquisa divulgadas pela Coordenação do seu curso.',
      },
      {
        sender: 'student',
        content: 'Vou entrar na sala do TCC no AVA agora pra ver a lista de professores orientadores, se não achar te aviso aqui.',
      },
    ],
  },
  {
    studentName: 'Eduardo Pimentel Moraes',
    subject: 'Dependência (DP) em matriz antiga',
    finalAgentSlug: 'academic',
    status: 'active',
    sentiment: 'negative',
    sentimentScore: 0.62,
    sentimentRationale: 'Preocupação por não encontrar turma aberta para disciplina pendente.',
    hoursAgo: 6,
    turns: [
      {
        sender: 'student',
        content: 'Preciso fazer uma DP de Estatística Aplicada mas essa matéria não existe mais na grade nova. Como faço pra não atrasar minha formatura?',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Dependência (DP), adaptação curricular e disciplina em regime especial',
        content:
          'Quando uma disciplina de matriz antiga não possui turma aberta no semestre — especialmente para alunos concluintes — você deve solicitar avaliação de **Regime Especial / Equivalência** junto à Coordenação do Curso pela Secretaria Digital.',
      },
      {
        sender: 'student',
        content: 'Boa, vou verificar o código exato da disciplina no meu histórico pra abrir o protocolo certinho.',
      },
    ],
  },
  {
    studentName: 'Xavier Moreira Rezende',
    subject: 'Disciplina ausente no AVA',
    finalAgentSlug: 'academic',
    status: 'active',
    sentiment: 'neutral',
    sentimentScore: 0.52,
    sentimentRationale: 'Aluno verificando sincronização após ajuste de grade.',
    hoursAgo: 4,
    turns: [
      {
        sender: 'student',
        content: 'Incluí uma matéria optativa no ajuste de grade agora há pouco, mas ela ainda não apareceu no meu AVA.',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Ambiente Virtual de Aprendizagem (AVA) e suporte de acesso',
        content:
          'Após o ajuste de grade, a sincronização das salas virtuais no AVA ocorre automaticamente depois do processamento do sistema. Se a disciplina continuar sem aparecer após a atualização, vale abrir protocolo de suporte técnico — ou me avisar aqui para encaminharmos.',
      },
      {
        sender: 'student',
        content: 'Ah beleza, acabei de incluir faz uns 15 minutos. Vou aguardar um pouco e atualizar a página.',
      },
    ],
  },
  {
    studentName: 'Helena Sales Dantas',
    subject: 'Triagem — aguardando detalhes',
    finalAgentSlug: 'generalist',
    status: 'active',
    sentiment: 'neutral',
    sentimentScore: 0.5,
    sentimentRationale: 'Agente Generalista solicitou esclarecimento sobre qual área precisa de ajuda.',
    hoursAgo: 2,
    turns: [
      {
        sender: 'student',
        content: 'Olá, boa noite! Preciso resolver um problema com a minha faculdade.',
      },
      {
        sender: 'agent',
        ...A_GEN,
        content:
          'Boa noite, Helena! Com certeza posso ajudar. Para encaminhar você ao especialista certo do Instituto Horizonte, poderia me contar um pouco mais de detalhes? Sua dúvida é sobre:\n\n• **Matrícula e Documentação** (documentos, rematrícula, declarações, trancamento)\n• **Financeiro** (boletos, mensalidades, pagamentos, bolsas)\n• **Acadêmico** (calendário, disciplinas, notas, AVA, estágio ou TCC)',
      },
    ],
  },

  // =========================================================================
  // 32–37: AGUARDANDO ATENDIMENTO HUMANO (awaiting_human) — transferência real
  //        com confirmação em 2 etapas ou pedido explícito + agentes pausados!
  // =========================================================================
  {
    studentName: 'Otávio Ramos Vieira',
    subject: 'Multa e juros por atraso',
    finalAgentSlug: 'financial',
    status: 'awaiting_human',
    sentiment: 'negative',
    sentimentScore: 0.76,
    sentimentRationale: 'Informação ausente na base + confirmação de transferência para humano.',
    hoursAgo: 19,
    handoffReason: 'Consulta sobre valor ou percentual exato de multa/juros por atraso não cadastrado na base oficial.',
    turns: [
      {
        sender: 'student',
        content: 'Oi, meu boleto venceu há 4 dias. Qual é o valor exato da multa e dos juros por dia que vou pagar?',
      },
      {
        sender: 'agent',
        ...A_FIN,
        handoffOffered: true,
        handoffReason: 'Consulta sobre valor ou percentual exato de multa/juros por atraso não cadastrado na base oficial.',
        content:
          'Não encontrei o percentual exato de multa ou juros cadastrado na base oficial da área Financeira do Instituto Horizonte, e prefiro não repassar nenhum valor impreciso.\n\n**Deseja que eu transfira este atendimento para um atendente humano** do setor financeiro para verificar sua parcela com segurança? *(Responda **Sim** para transferir.)*',
      },
      {
        sender: 'student',
        content: 'Sim, pode transferir por favor. Quero o valor certinho atualizado.',
      },
      {
        sender: 'agent',
        ...A_GEN,
        handoffTriggered: true,
        handoffReason: 'Consulta sobre valor ou percentual exato de multa/juros por atraso não cadastrado na base oficial.',
        content:
          'Perfeito! Estou transferindo seu atendimento agora mesmo para um atendente humano do setor financeiro. Sua conversa foi marcada como **Aguardando atendimento humano** e os assistentes digitais foram pausados neste atendimento.',
      },
      {
        sender: 'student',
        content: 'Obrigado, meu RA é 202610482, parcela com vencimento dia 10.',
      },
    ],
  },
  {
    studentName: 'Rafael Guimarães Castro',
    subject: 'Pagamento em duplicidade e estorno',
    finalAgentSlug: 'financial',
    status: 'awaiting_human',
    sentiment: 'negative',
    sentimentScore: 0.89,
    sentimentRationale: 'Frustração por cobrança duplicada e confirmação explícita de atendimento humano.',
    hoursAgo: 14,
    handoffReason: 'Pagamento em duplicidade — requer análise individual da ficha financeira para estorno.',
    turns: [
      {
        sender: 'student',
        content: 'Paguei o boleto pelo Pix e o débito automático do cartão cobrou a mesma mensalidade de novo! Preciso do estorno urgente.',
      },
      {
        sender: 'agent',
        ...A_FIN,
        kbTitle: 'Contestação de cobrança, pagamento em duplicidade e estorno',
        handoffOffered: true,
        handoffReason: 'Pagamento em duplicidade — requer análise individual da ficha financeira para estorno.',
        content:
          'Sinto muito pelo transtorno, Rafael. Para casos de duplicidade, o procedimento é reunir os dois comprovantes completos e abrir protocolo em **Financeiro > Revisão de Cobrança / Estorno**.\n\nComo se trata de uma análise individual da sua ficha financeira, **deseja que eu transfira esta conversa agora para um atendente humano** acompanhar o caso?',
      },
      {
        sender: 'student',
        content: 'Sim, transfere agora por favor, já estou com os dois comprovantes aqui.',
      },
      {
        sender: 'agent',
        ...A_GEN,
        handoffTriggered: true,
        handoffReason: 'Pagamento em duplicidade — requer análise individual da ficha financeira para estorno.',
        content:
          'Transferência concluída! Sua conversa foi registrada como **Aguardando atendimento humano** e os agentes digitais não enviarão mais mensagens automáticas aqui.',
      },
      {
        sender: 'student',
        content: 'Fico no aguardo, protocolo aberto sob número #FIN-9034.',
      },
    ],
  },
  {
    studentName: 'Felipe Martins Nogueira',
    subject: 'Trancamento de matrícula com bloqueio no portal',
    finalAgentSlug: 'enrollment',
    status: 'awaiting_human',
    sentiment: 'negative',
    sentimentScore: 0.82,
    sentimentRationale: 'Estudante relatou erro no portal ao tentar trancar e pediu atendimento humano.',
    hoursAgo: 9,
    handoffReason: 'Estudante informou erro/opção indisponível ao solicitar trancamento e pediu atendimento humano.',
    turns: [
      {
        sender: 'student',
        content: 'Preciso trancar minha matrícula este semestre por motivos de saúde na família, como faço?',
      },
      {
        sender: 'agent',
        ...A_ENR,
        kbTitle: 'Trancamento de matrícula, destrancamento e cancelamento de vínculo',
        content:
          'O trancamento de matrícula é solicitado em **Portal do Aluno > Secretaria Digital > Solicitação de Trancamento**, respeitando a janela do calendário acadêmico. Lembre-se de que apenas deixar de assistir às aulas não efetiva o trancamento.',
      },
      {
        sender: 'student',
        content: 'Já entrei exatamente nesse menu e o botão aparece desabilitado pra mim. Quero falar com uma pessoa da secretaria.',
      },
      {
        sender: 'agent',
        ...A_GEN,
        handoffTriggered: true,
        handoffReason: 'Estudante informou erro/opção indisponível ao solicitar trancamento e pediu atendimento humano.',
        content:
          'Compreendo perfeitamente, Felipe. Estou transferindo seu atendimento agora mesmo para um atendente humano da Secretaria Acadêmica. Os assistentes digitais foram pausados nesta conversa.',
      },
    ],
  },
  {
    studentName: 'Juliana Xavier Sampaio',
    subject: 'Reclamação formal / Ouvidoria',
    finalAgentSlug: 'generalist',
    status: 'awaiting_human',
    sentiment: 'negative',
    sentimentScore: 0.94,
    sentimentRationale: 'Frustração intensa com demora em protocolo e menção explícita à Ouvidoria.',
    hoursAgo: 5,
    handoffReason: 'Reclamação formal sobre demora de protocolo com menção à Ouvidoria — confirmada para humano.',
    turns: [
      {
        sender: 'student',
        content: 'ISSO É UM ABSURDO!! Faz semanas que abri um protocolo de aproveitamento e ninguém responde nada, vou registrar reclamação na ouvidoria!',
      },
      {
        sender: 'agent',
        ...A_GEN,
        handoffOffered: true,
        handoffReason: 'Reclamação formal sobre demora de protocolo com menção à Ouvidoria.',
        content:
          'Entendo perfeitamente sua insatisfação, Juliana, e quero garantir que seu protocolo seja verificado com prioridade. **Você gostaria que eu transferisse este atendimento agora para um atendente humano?** *(Responda **Sim** para transferir.)*',
      },
      {
        sender: 'student',
        content: 'Sim! Quero falar com alguém que resolva isso logo.',
      },
      {
        sender: 'agent',
        ...A_GEN,
        handoffTriggered: true,
        handoffReason: 'Reclamação formal sobre demora de protocolo com menção à Ouvidoria — confirmada para humano.',
        content:
          'Pronto! Transferimos sua conversa com prioridade para nossa equipe humana. O status foi alterado para **Aguardando atendimento humano** e os agentes digitais foram pausados.',
      },
      {
        sender: 'student',
        content: 'Número do protocolo parado: SEC-2026-4419.',
      },
    ],
  },
  {
    studentName: 'Igor Fonseca Bezerra',
    subject: 'Solicitação de atendimento humano',
    finalAgentSlug: 'generalist',
    status: 'awaiting_human',
    sentiment: 'neutral',
    sentimentScore: 0.55,
    sentimentRationale: 'Pedido educado e direto por atendimento humano.',
    hoursAgo: 3,
    handoffReason: 'O estudante solicitou explicitamente transferência para um atendente humano.',
    turns: [
      {
        sender: 'student',
        content: 'Bom dia! Tenho uma situação bem específica sobre equivalência de diploma estrangeiro, prefiro falar direto com um atendente humano.',
      },
      {
        sender: 'agent',
        ...A_GEN,
        handoffTriggered: true,
        handoffReason: 'O estudante solicitou explicitamente transferência para um atendente humano.',
        content:
          'Perfeito, Igor! Estou transferindo seu atendimento agora mesmo para um atendente humano da equipe do Instituto Horizonte. Sua conversa está marcada como **Aguardando atendimento humano** e os assistentes digitais foram pausados.',
      },
    ],
  },
  {
    studentName: 'Lucas Andrade Bastos',
    subject: 'Revisão de nota divergente',
    finalAgentSlug: 'academic',
    status: 'awaiting_human',
    sentiment: 'negative',
    sentimentScore: 0.79,
    sentimentRationale: 'Estudante relatou divergência de nota após já ter falado com professor e confirmou transferência.',
    hoursAgo: 1,
    handoffReason: 'Divergência no lançamento de nota já tratada com o docente — requer análise da Coordenação.',
    turns: [
      {
        sender: 'student',
        content: 'Tirei 8,5 na P2 de Direito Civil mas lançaram 5,8 invertido no boletim! Como eu corrijo isso?',
      },
      {
        sender: 'agent',
        ...A_ACA,
        kbTitle: 'Segunda chamada de prova, revisão de nota e justificativa de faltas',
        content:
          'O primeiro passo é falar diretamente com o professor da disciplina pelo AVA para correção do lançamento. Caso a divergência persista, você deve abrir protocolo em **Secretaria Digital > Pedido de Revisão de Avaliação** dentro do prazo após a publicação da nota.',
      },
      {
        sender: 'student',
        content: 'Já falei com o professor semana passada, ele disse que o sistema travou o lançamento dele e mandou eu falar com a coordenação. Não adiantou tentar pelo portal.',
      },
      {
        sender: 'agent',
        ...A_GEN,
        handoffOffered: true,
        handoffReason: 'Divergência no lançamento de nota já tratada com o docente — requer análise da Coordenação.',
        content:
          'Entendi, Lucas! Como o professor já confirmou o bloqueio no sistema, a equipe humana da Coordenação Acadêmica precisa intervir diretamente.\n\n**Deseja que eu transfira este atendimento agora para um atendente humano?** *(Responda **Sim** para transferir.)*',
      },
      {
        sender: 'student',
        content: 'Sim, por favor!',
      },
      {
        sender: 'agent',
        ...A_GEN,
        handoffTriggered: true,
        handoffReason: 'Divergência no lançamento de nota já tratada com o docente — requer análise da Coordenação.',
        content:
          'Transferido! Sua conversa foi marcada como **Aguardando atendimento humano** e os assistentes digitais foram pausados para que a equipe humana assuma diretamente.',
      },
    ],
  },
];

async function run() {
  const db = await initDatabase();
  const removed = await db.clearAllConversations();
  console.log(`Conectado ao banco (${db.driverName}). Limpou ${removed} conversas anteriores.`);
  console.log(`Inserindo ${SIMULATED_CHATS.length} conversas realistas multi-turno...`);

  const nowMs = Date.now();

  for (const spec of SIMULATED_CHATS) {
    let cursorMs = nowMs - spec.hoursAgo * 3600 * 1000;
    const convCreatedIso = new Date(cursorMs).toISOString();

    const conv = await db.createConversation({
      studentName: spec.studentName,
      channel: 'web',
      subject: spec.subject,
      createdAt: convCreatedIso,
    });

    await db.addMessage({
      conversationId: conv.id,
      senderType: 'agent',
      agentSlug: 'generalist',
      agentName: 'Agente Generalista',
      content: WELCOME_MESSAGE,
      metadata: { intent: 'boas_vindas', confidence: 1 },
      createdAt: convCreatedIso,
    });

    let lastStudentMsgId: string | null = null;
    let sentimentRecorded = false;

    for (const turn of spec.turns) {
      cursorMs += (turn.delaySeconds ?? 42) * 1000;
      const msgIso = new Date(cursorMs).toISOString();

      if (turn.sender === 'student') {
        const msg = await db.addMessage({
          conversationId: conv.id,
          senderType: 'student',
          content: turn.content,
          createdAt: msgIso,
        });
        lastStudentMsgId = msg.id;

        if (!sentimentRecorded) {
          await db.createSentimentAnalysis({
            conversationId: conv.id,
            messageId: msg.id,
            sentiment: spec.sentiment,
            score: spec.sentimentScore,
            method: 'heuristic',
            rationale: spec.sentimentRationale,
          });
          sentimentRecorded = true;
        }
      } else {
        let handoffId: string | undefined;
        if (turn.handoffTriggered) {
          const h = await db.createHandoff({
            conversationId: conv.id,
            triggerMessageId: lastStudentMsgId,
            subject: spec.subject,
            reason: turn.handoffReason || spec.handoffReason || 'Encaminhamento para atendimento humano.',
          });
          handoffId = h.id;
        }

        await db.addMessage({
          conversationId: conv.id,
          senderType: turn.sender,
          agentSlug: turn.agentSlug ?? null,
          agentName: turn.agentName ?? null,
          content: turn.content,
          metadata: {
            routedBy: turn.routedBy,
            kbArticleTitles: turn.kbTitle ? [turn.kbTitle] : [],
            handoffOffered: Boolean(turn.handoffOffered),
            offeredHandoffSubject: turn.handoffOffered ? spec.subject : undefined,
            offeredHandoffReason: turn.handoffOffered ? turn.handoffReason : undefined,
            handoffTriggered: Boolean(turn.handoffTriggered),
            handoffId,
            handoffReason: turn.handoffTriggered ? turn.handoffReason : undefined,
          },
          createdAt: msgIso,
        });
      }
    }

    await db.updateConversation(conv.id, {
      subject: spec.subject,
      currentAgentSlug: spec.finalAgentSlug,
      status: spec.status,
      sentiment: spec.sentiment,
      closedAt: spec.status === 'resolved' ? new Date(cursorMs + 15_000).toISOString() : null,
      updatedAt: new Date(cursorMs + 15_000).toISOString(),
    });
  }

  const metrics = await db.getDashboardMetrics();
  console.log(`\nConcluído! Total de conversas: ${metrics.totalConversations}`);
  console.log(
    `Status -> Finalizadas: ${metrics.resolvedConversations} | Em andamento: ${metrics.activeConversations} | Aguardando humano: ${metrics.awaitingHumanConversations}`
  );
  console.log(`Total de mensagens: ${metrics.totalMessages}`);
  process.exit(0);
}

run().catch((err) => {
  console.error('Erro ao popular conversas:', err);
  process.exit(1);
});
