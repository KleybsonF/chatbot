import 'dotenv/config';
import { initDatabase } from './index.js';
import type { AgentSlug, ConversationStatus, SentimentLabel } from '../types/domain.js';
import { WELCOME_MESSAGE } from '../services/chatService.js';

interface SimulatedChatSpec {
  studentName: string | null;
  subject: string;
  agentSlug: AgentSlug;
  agentName: string;
  status: ConversationStatus;
  sentiment: SentimentLabel;
  sentimentScore: number;
  sentimentRationale: string;
  studentQuestion: string;
  agentReply: string;
  followUpStudent?: string;
  followUpAgent?: string;
  handoffReason?: string;
  kbTitle?: string;
}

const SIMULATED_CHATS: SimulatedChatSpec[] = [
  // ===================== MATRÍCULA E DOCUMENTAÇÃO (12) =====================
  {
    studentName: 'Ana Clara Mendes',
    subject: 'Documentos para matrícula',
    agentSlug: 'enrollment',
    agentName: 'Especialista em Matrícula e Documentação',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.91,
    sentimentRationale: 'Tom positivo e agradecimento após receber a lista de documentos.',
    studentQuestion: 'Quais documentos preciso enviar para confirmar minha matrícula inicial?',
    agentReply:
      'Para a matrícula inicial, envie digitalizados em Portal do Aluno > Secretaria Digital > Envio de Documentos: RG ou CNH, CPF, Certidão de Nascimento/Casamento, Comprovante de Residência, Título de Eleitor com quitação (maiores de 18), Reservista (masculino > 18) e Certificado + Histórico Escolar do Ensino Médio.',
    followUpStudent: 'Perfeito, muito obrigada pela agilidade!',
    followUpAgent: 'Por nada! Qualquer outra dúvida sobre sua matrícula no Instituto Horizonte, estou à disposição.',
    kbTitle: 'Documentos obrigatórios para matrícula e regras de validação',
  },
  {
    studentName: 'Bruno Henrique Costa',
    subject: 'Rematrícula e ajuste de grade',
    agentSlug: 'enrollment',
    agentName: 'Especialista em Matrícula e Documentação',
    status: 'resolved',
    sentiment: 'neutral',
    sentimentScore: 0.55,
    sentimentRationale: 'Consulta objetiva sobre o processo de rematrícula.',
    studentQuestion: 'Como faço minha rematrícula e consigo incluir uma matéria pendente na grade?',
    agentReply:
      'Acesse Portal do Aluno > Matrícula > Rematrícula Online dentro da janela do calendário acadêmico. Na etapa de ajuste de grade, você pode incluir disciplinas pendentes respeitando pré-requisitos e horários, e depois confirmar o termo de renovação.',
    kbTitle: 'Processo de rematrícula semestral e ajuste de grade',
  },
  {
    studentName: 'Camila Ferreira Lima',
    subject: 'Solicitação de declaração',
    agentSlug: 'enrollment',
    agentName: 'Especialista em Matrícula e Documentação',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.88,
    sentimentRationale: 'Estudante satisfeita com a orientação da declaração digital.',
    studentQuestion: 'Preciso de uma declaração de vínculo para apresentar no meu estágio. Como solicito?',
    agentReply:
      'Acesse Portal do Aluno > Secretaria Digital > Requerimentos e Declarações e selecione "Declaração de Matrícula / Vínculo Ativo". O documento sai com código verificador e QR Code para validação pela empresa.',
    followUpStudent: 'Excelente, já encontrei aqui no portal!',
    followUpAgent: 'Ótimo! Precisando de mais alguma orientação, pode contar comigo.',
    kbTitle: 'Solicitação de declarações acadêmicas e validação digital',
  },
  {
    studentName: 'Diego Alves Rocha',
    subject: 'Transferência externa e aproveitamento',
    agentSlug: 'enrollment',
    agentName: 'Especialista em Matrícula e Documentação',
    status: 'active',
    sentiment: 'neutral',
    sentimentScore: 0.52,
    sentimentRationale: 'Dúvida informativa sobre equivalência de disciplinas.',
    studentQuestion: 'Vim de outra faculdade, como peço aproveitamento das disciplinas que já cursei?',
    agentReply:
      'Abra um requerimento em Secretaria Digital > Transferência / Aproveitamento de Estudos anexando seu Histórico Escolar oficial (com notas, situação Aprovado e carga horária) e as ementas das disciplinas. A Coordenação fará a análise de equivalência.',
    kbTitle: 'Transferência externa e aproveitamento de disciplinas',
  },
  {
    studentName: 'Eduarda Santos Ribeiro',
    subject: 'Transferência interna de turno',
    agentSlug: 'enrollment',
    agentName: 'Especialista em Matrícula e Documentação',
    status: 'active',
    sentiment: 'neutral',
    sentimentScore: 0.58,
    sentimentRationale: 'Solicitação informativa para mudança do turno matutino para noturno.',
    studentQuestion: 'Comecei a trabalhar de manhã e quero mudar meu curso do matutino para o noturno.',
    agentReply:
      'Você pode solicitar transferência interna em Portal do Aluno > Secretaria Digital > Transferência Interna dentro do prazo do calendário acadêmico, indicando o turno noturno e a justificativa. Após deferimento pela Coordenação, será necessário aceitar a nova grade.',
    kbTitle: 'Transferência interna (mudança de curso, turno ou modalidade)',
  },
  {
    studentName: 'Felipe Martins Nogueira',
    subject: 'Trancamento de matrícula',
    agentSlug: 'enrollment',
    agentName: 'Especialista em Matrícula e Documentação',
    status: 'awaiting_human',
    sentiment: 'negative',
    sentimentScore: 0.78,
    sentimentRationale: 'Preocupação e pedido de suporte humano para trancamento por motivos pessoais.',
    studentQuestion: 'Preciso trancar minha matrícula este semestre, mas o sistema não mostra a opção aberta. Quero falar com um atendente.',
    agentReply:
      'Entendi a sua situação. Estou transferindo seu atendimento agora mesmo para um atendente humano da Secretaria Acadêmica. Sua conversa foi marcada como Aguardando atendimento humano e os agentes digitais foram pausados neste atendimento.',
    handoffReason: 'Solicitação de trancamento com opção indisponível no portal — estudante pediu atendimento humano.',
  },
  {
    studentName: 'Gabriela Oliveira Souza',
    subject: 'Colação de grau e diploma digital',
    agentSlug: 'enrollment',
    agentName: 'Especialista em Matrícula e Documentação',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.94,
    sentimentRationale: 'Entusiasmo e satisfação com as orientações de formatura.',
    studentQuestion: 'Estou no último semestre! Como funciona a colação de grau e o diploma digital?',
    agentReply:
      'Após integralizar todas as disciplinas, estágio, TCC, atividades complementares e regularidade no ENADE (quando aplicável), a Secretaria valida sua documentação final. Depois da colação de grau, você pode solicitar o Certificado de Conclusão enquanto o Diploma Digital (padrão MEC com XML + RVDD) é registrado no Portal do Aluno.',
    followUpStudent: 'Que maravilha, muito obrigada!',
    followUpAgent: 'Parabéns pela conquista! Desejamos muito sucesso na sua formatura.',
    kbTitle: 'Colação de grau, certificado de conclusão e diploma digital',
  },
  {
    studentName: 'Henrique Barbosa Teixeira',
    subject: 'Carteirinha estudantil e nome social',
    agentSlug: 'enrollment',
    agentName: 'Especialista em Matrícula e Documentação',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.86,
    sentimentRationale: 'Agradecimento pela orientação clara sobre carteira digital.',
    studentQuestion: 'Onde encontro minha carteirinha estudantil digital e como atualizo meu endereço?',
    agentReply:
      'A carteira estudantil digital fica em Portal do Aluno > Meu Perfil > Carteira Digital. Para atualizar telefone, e-mail ou endereço, acesse Meu Perfil > Dados Cadastrais. Para alteração civil ou inclusão de Nome Social, abra protocolo em Secretaria Digital > Atualização Cadastral.',
    kbTitle: 'Carteirinha estudantil digital e atualização cadastral (inclusive nome social)',
  },
  {
    studentName: 'Isabela Duarte Cardoso',
    subject: 'Histórico escolar oficial e ementas',
    agentSlug: 'enrollment',
    agentName: 'Especialista em Matrícula e Documentação',
    status: 'resolved',
    sentiment: 'neutral',
    sentimentScore: 0.54,
    sentimentRationale: 'Pedido direto e informativo de histórico oficial.',
    studentQuestion: 'Como emito o Histórico Escolar oficial assinado digitalmente?',
    agentReply:
      'Para visualização simples, acesse Acadêmico > Histórico Escolar. Para o documento oficial assinado digitalmente, abra o pedido em Secretaria Digital > Requerimentos > Histórico Escolar Oficial.',
    kbTitle: 'Histórico escolar oficial e solicitação de ementas',
  },
  {
    studentName: 'João Pedro Silveira',
    subject: 'Ingresso com nota do ENEM',
    agentSlug: 'enrollment',
    agentName: 'Especialista em Matrícula e Documentação',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.84,
    sentimentRationale: 'Interesse positivo nas modalidades de ingresso.',
    studentQuestion: 'Posso usar minha nota do ENEM para ingressar sem fazer vestibular?',
    agentReply:
      'Sim! O Instituto Horizonte aceita ingresso com a nota do ENEM mediante envio do boletim oficial de desempenho conforme os critérios do edital vigente na área de Processos Seletivos.',
    kbTitle: 'Formas de ingresso: ENEM, Vestibular, 2ª Graduação e Reingresso',
  },
  {
    studentName: 'Karina Batista Gomes',
    subject: 'Acompanhamento de protocolo',
    agentSlug: 'enrollment',
    agentName: 'Especialista em Matrícula e Documentação',
    status: 'active',
    sentiment: 'neutral',
    sentimentScore: 0.5,
    sentimentRationale: 'Consulta sobre significado de status de protocolo.',
    studentQuestion: 'Abri um protocolo na secretaria e está como "Aguardando aluno". O que isso significa?',
    agentReply:
      'O status "Aguardando aluno" em Secretaria Digital > Meus Protocolos indica que falta algum anexo ou informação complementar. Abra o protocolo para ler a mensagem da Secretaria e enviar o complemento.',
    kbTitle: 'Acompanhamento de protocolos e requerimentos na Secretaria Digital',
  },
  {
    studentName: null,
    subject: 'Processo de matrícula inicial',
    agentSlug: 'enrollment',
    agentName: 'Especialista em Matrícula e Documentação',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.8,
    sentimentRationale: 'Aluno satisfeito com o passo a passo da matrícula.',
    studentQuestion: 'Fui aprovado no vestibular, como faço minha matrícula?',
    agentReply:
      'Parabéns pela aprovação! Acesse o Portal do Candidato com CPF e código de inscrição, confira seus dados, aceite o contrato educacional, envie os documentos obrigatórios digitalizados e aguarde a validação da Secretaria para confirmação financeira.',
    kbTitle: 'Como realizar a matrícula inicial',
  },

  // ===================== FINANCEIRO (11) =====================
  {
    studentName: 'Larissa Moura Cavalcanti',
    subject: 'Segunda via de boleto',
    agentSlug: 'financial',
    agentName: 'Especialista Financeiro',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.89,
    sentimentRationale: 'Agradecimento rápido após orientação de emissão do boleto.',
    studentQuestion: 'Como faço para pegar a segunda via do boleto deste mês?',
    agentReply:
      'Acesse o Portal do Aluno > Financeiro > Meus Boletos / Parcelas, localize a competência desejada e clique em "Baixar PDF" ou copie a linha digitável / QR Code Pix.',
    followUpStudent: 'Achei super rápido, obrigada!',
    followUpAgent: 'Fico feliz em ajudar! Qualquer outra dúvida financeira, estou por aqui.',
    kbTitle: 'Emissão de boleto e segunda via',
  },
  {
    studentName: 'Matheus Correia Pinto',
    subject: 'Formas de pagamento aceitas',
    agentSlug: 'financial',
    agentName: 'Especialista Financeiro',
    status: 'resolved',
    sentiment: 'neutral',
    sentimentScore: 0.53,
    sentimentRationale: 'Dúvida direta sobre pagamento via Pix e cartão.',
    studentQuestion: 'Consigo pagar minha mensalidade por Pix ou cartão de crédito recorrente?',
    agentReply:
      'Sim! O Portal do Aluno aceita boleto bancário, Pix (QR Code ou Copia e Cola gerado na parcela) e cartão de crédito avulso ou recorrente pela área Financeira.',
    kbTitle: 'Formas de pagamento aceitas',
  },
  {
    studentName: 'Natália Azevedo Monteiro',
    subject: 'Informe financeiro / IRPF',
    agentSlug: 'financial',
    agentName: 'Especialista Financeiro',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.87,
    sentimentRationale: 'Satisfação ao localizar o informe de imposto de renda.',
    studentQuestion: 'Onde baixo o informe de pagamentos para declarar no Imposto de Renda?',
    agentReply:
      'Acesse Portal do Aluno > Financeiro > Informe de Rendimentos / IRPF, selecione o ano-calendário desejado e faça o download do documento consolidado em PDF.',
    kbTitle: 'Emissão de comprovantes, extrato financeiro e informe de IRPF',
  },
  {
    studentName: 'Otávio Ramos Vieira',
    subject: 'Multa e juros por atraso',
    agentSlug: 'financial',
    agentName: 'Especialista Financeiro',
    status: 'awaiting_human',
    sentiment: 'negative',
    sentimentScore: 0.74,
    sentimentRationale: 'Preocupação com atraso e pedido de confirmação de transferência humana.',
    studentQuestion: 'Qual é o valor exato da multa por atraso da mensalidade deste mês?',
    agentReply:
      'Não encontrei o percentual ou valor exato de multa cadastrado na base oficial da área Financeira e prefiro não repassar dados imprecisos. Deseja que eu transfira este atendimento para um atendente humano?',
    followUpStudent: 'Sim, pode transferir por favor.',
    followUpAgent:
      'Perfeito! Estou transferindo seu atendimento agora mesmo para o setor financeiro humano. Os assistentes digitais foram pausados nesta conversa.',
    handoffReason: 'Consulta sobre valor/percentual exato de multa por atraso não cadastrado na base oficial.',
  },
  {
    studentName: 'Patrícia Lopes Araújo',
    subject: 'FIES e ProUni',
    agentSlug: 'financial',
    agentName: 'Especialista Financeiro',
    status: 'active',
    sentiment: 'neutral',
    sentimentScore: 0.51,
    sentimentRationale: 'Dúvida informativa sobre aditamento do FIES.',
    studentQuestion: 'Como funciona o aditamento semestral do FIES aqui na faculdade?',
    agentReply:
      'O FIES exige aditamento semestral (simplificado ou não simplificado) nos sistemas oficiais dentro do calendário do agente operador. Acompanhe os avisos do núcleo FIES/ProUni no portal e, para dúvidas específicas de coparticipação ou suspensão, procure atendimento humano do núcleo.',
    kbTitle: 'Programas governamentais: FIES e ProUni',
  },
  {
    studentName: 'Rafael Guimarães Castro',
    subject: 'Contestação de cobrança e duplicidade',
    agentSlug: 'financial',
    agentName: 'Especialista Financeiro',
    status: 'awaiting_human',
    sentiment: 'negative',
    sentimentScore: 0.88,
    sentimentRationale: 'Frustração elevada por pagamento duplicado e confirmação de atendimento humano.',
    studentQuestion: 'Paguei minha mensalidade duas vezes sem querer e preciso do estorno urgente!',
    agentReply:
      'Reúna os dois comprovantes bancários completos e abra protocolo em Financeiro > Revisão de Cobrança / Estorno. Como este caso exige análise individual da sua ficha financeira, deseja que eu transfira você agora para um atendente humano?',
    followUpStudent: 'Sim, transfere agora por favor.',
    followUpAgent:
      'Transferido! Sua conversa foi marcada como Aguardando atendimento humano e os assistentes digitais foram pausados.',
    handoffReason: 'Pagamento em duplicidade com solicitação de estorno individual.',
    kbTitle: 'Contestação de cobrança, pagamento em duplicidade e estorno',
  },
  {
    studentName: 'Sabrina Nogueira Peixoto',
    subject: 'Compensação bancária',
    agentSlug: 'financial',
    agentName: 'Especialista Financeiro',
    status: 'resolved',
    sentiment: 'neutral',
    sentimentScore: 0.56,
    sentimentRationale: 'Dúvida sobre prazo de baixa após pagamento de boleto.',
    studentQuestion: 'Paguei meu boleto ontem à noite e ainda aparece em aberto no portal. É normal?',
    agentReply:
      'Sim, boletos bancários passam pelo ciclo de compensação interbancária e podem levar dias úteis até constar como Liquidado. Confira também se não ficou apenas agendado no banco; se já tiver passado o prazo normal, abra Conferência de Pagamento anexando o comprovante definitivo.',
    kbTitle: 'Compensação bancária e baixa de pagamento no portal',
  },
  {
    studentName: 'Thiago Vasconcelos Dias',
    subject: 'Alteração de data de vencimento',
    agentSlug: 'financial',
    agentName: 'Especialista Financeiro',
    status: 'active',
    sentiment: 'neutral',
    sentimentScore: 0.5,
    sentimentRationale: 'Consulta sobre troca de data de vencimento.',
    studentQuestion: 'Posso mudar o vencimento do meu boleto do dia 5 para o dia 15?',
    agentReply:
      'A alteração de vencimento depende das datas disponíveis no seu contrato educacional e pode ser solicitada em Portal do Aluno > Financeiro > Solicitações Financeiras > Alteração de Vencimento, passando a valer para parcelas futuras.',
    kbTitle: 'Alteração de data de vencimento e dados do responsável financeiro',
  },
  {
    studentName: 'Ursula Freitas Barros',
    subject: 'Bolsas e convênios empresariais',
    agentSlug: 'financial',
    agentName: 'Especialista Financeiro',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.82,
    sentimentRationale: 'Estudante animada com a possibilidade de convênio empresa.',
    studentQuestion: 'A empresa onde trabalho tem convênio com o Instituto Horizonte. Como solicito o desconto?',
    agentReply:
      'Abra um protocolo em Portal do Aluno > Financeiro > Bolsas e Convênios anexando o comprovante atualizado de vínculo empregatício. Os critérios e condições variam conforme o termo do convênio vigente.',
    kbTitle: 'Bolsas de estudo, descontos institucionais e convênios',
  },
  {
    studentName: 'Vinícius Santana Prado',
    subject: 'Pendências financeiras e provas',
    agentSlug: 'financial',
    agentName: 'Especialista Financeiro',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.85,
    sentimentRationale: 'Alívio ao confirmar que pode realizar as provas do semestre.',
    studentQuestion: 'Estou com uma mensalidade atrasada. Isso me impede de fazer as provas desta semana?',
    agentReply:
      'Não! Durante o semestre em curso, pendências financeiras não impedem a realização de provas nem a frequência às aulas. A regularização ou acordo será necessária apenas para a rematrícula do próximo semestre.',
    followUpStudent: 'Que alívio, obrigado pela informação!',
    followUpAgent: 'Desejamos ótimas provas! Quando quiser consultar opções de regularização, estaremos à disposição.',
    kbTitle: 'Pendências financeiras, direitos acadêmicos e rematrícula',
  },
  {
    studentName: null,
    subject: 'Negociação de débitos',
    agentSlug: 'financial',
    agentName: 'Especialista Financeiro',
    status: 'active',
    sentiment: 'negative',
    sentimentScore: 0.68,
    sentimentRationale: 'Preocupação com parcelas em aberto.',
    studentQuestion: 'Tenho duas parcelas em aberto e quero negociar para conseguir fazer a rematrícula.',
    agentReply:
      'Acesse Portal do Aluno > Financeiro > Negociação de Débitos para consultar propostas padronizadas disponíveis. Se precisar de análise individualizada de parcelamento, podemos transferir para o setor financeiro humano.',
    kbTitle: 'Orientação geral para negociação de débitos',
  },

  // ===================== ACADÊMICO (11) =====================
  {
    studentName: 'Wanessa Borges Cunha',
    subject: 'Calendário acadêmico / Início das aulas',
    agentSlug: 'academic',
    agentName: 'Especialista Acadêmico',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.9,
    sentimentRationale: 'Agradecimento cordial após saber a previsão de início das aulas.',
    studentQuestion: 'Quando começam as aulas do próximo semestre?',
    agentReply:
      'Conforme o calendário cadastrado para o Instituto Horizonte, a previsão de início do 1º semestre é na primeira segunda-feira de fevereiro e a do 2º semestre na primeira segunda-feira de agosto. Consulte sempre a versão atualizada em Portal do Aluno > Acadêmico > Calendário Acadêmico.',
    followUpStudent: 'Obrigada!',
    followUpAgent: 'Por nada! Bons estudos!',
    kbTitle: 'Calendário acadêmico, início e término das aulas',
  },
  {
    studentName: 'Xavier Moreira Rezende',
    subject: 'Consulta de disciplinas e grade horária',
    agentSlug: 'academic',
    agentName: 'Especialista Acadêmico',
    status: 'resolved',
    sentiment: 'neutral',
    sentimentScore: 0.52,
    sentimentRationale: 'Pergunta objetiva sobre grade horária e salas.',
    studentQuestion: 'Onde vejo minhas disciplinas, professores e salas de aula deste semestre?',
    agentReply:
      'Acesse Portal do Aluno > Acadêmico > Minhas Disciplinas e selecione o semestre vigente para visualizar disciplinas, professores, horários e salas/links. A matriz completa do curso fica em Acadêmico > Matriz Curricular.',
    kbTitle: 'Consulta de disciplinas, grade horária e matriz curricular',
  },
  {
    studentName: 'Yasmin Pacheco Farias',
    subject: 'Notas, avaliações e frequência',
    agentSlug: 'academic',
    agentName: 'Especialista Acadêmico',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.83,
    sentimentRationale: 'Satisfação com a resposta clara sobre boletim.',
    studentQuestion: 'Como consulto minhas notas parciais e quantas faltas já tenho registradas?',
    agentReply:
      'Entre em Portal do Aluno > Acadêmico > Boletim e Frequência e escolha o período letivo para acompanhar notas parciais, trabalhos do AVA e registros de presença/faltas lançados pelos docentes.',
    kbTitle: 'Consulta de notas, avaliações e frequência',
  },
  {
    studentName: 'Zeca Tavares Machado',
    subject: 'Segunda chamada de prova e atestado',
    agentSlug: 'academic',
    agentName: 'Especialista Acadêmico',
    status: 'active',
    sentiment: 'negative',
    sentimentScore: 0.66,
    sentimentRationale: 'Preocupação por ter perdido prova por motivo médico.',
    studentQuestion: 'Fiquei internado ontem e perdi minha prova. Como peço segunda chamada?',
    agentReply:
      'Solicite a segunda chamada em Portal do Aluno > Acadêmico > Solicitação de Segunda Chamada anexando seu atestado médico dentro do prazo do calendário acadêmico. Para afastamentos prolongados, verifique também o Regime de Exercícios Domiciliares na Secretaria Digital.',
    kbTitle: 'Segunda chamada de prova, revisão de nota e justificativa de faltas',
  },
  {
    studentName: 'Aline Siqueira Campos',
    subject: 'Atividades complementares',
    agentSlug: 'academic',
    agentName: 'Especialista Acadêmico',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.88,
    sentimentRationale: 'Agradecimento após esclarecimento sobre envio de certificados.',
    studentQuestion: 'Fiz um curso online de 20 horas e participei de uma palestra. Como envio para contar horas complementares?',
    agentReply:
      'Acesse Portal do Aluno > Acadêmico > Atividades Complementares, preencha os dados da atividade e anexe os certificados em PDF com seu nome e carga horária para validação pela Coordenação do Curso.',
    kbTitle: 'Atividades complementares (horas obrigatórias)',
  },
  {
    studentName: 'Bernardo Lemos Queiroz',
    subject: 'Estágio supervisionado e TCE',
    agentSlug: 'academic',
    agentName: 'Especialista Acadêmico',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.92,
    sentimentRationale: 'Estudante animado com aprovação em vaga de estágio.',
    studentQuestion: 'Consegui um estágio remunerado! Como faço para a faculdade assinar o Termo de Compromisso (TCE)?',
    agentReply:
      'Parabéns pela vaga! Antes de iniciar na empresa, cadastre o estágio em Portal do Aluno > Acadêmico > Estágios > Novo Termo de Compromisso (TCE), anexando o TCE e o Plano de Atividades com seguro contra acidentes para assinatura digital da Coordenação de Estágios.',
    kbTitle: 'Estágio supervisionado (obrigatório e não obrigatório)',
  },
  {
    studentName: 'Clarice Medeiros Braga',
    subject: 'Trabalho de Conclusão de Curso (TCC)',
    agentSlug: 'academic',
    agentName: 'Especialista Acadêmico',
    status: 'active',
    sentiment: 'neutral',
    sentimentScore: 0.54,
    sentimentRationale: 'Dúvida organizada sobre orientador e banca de TCC.',
    studentQuestion: 'Como escolho meu orientador de TCC e onde pego o modelo ABNT da faculdade?',
    agentReply:
      'O Manual de Normas (ABNT/template institucional) e o cronograma ficam disponíveis na disciplina de TCC no AVA. A vinculação com o docente orientador é feita conforme as linhas de pesquisa divulgadas pela Coordenação do Curso.',
    kbTitle: 'Trabalho de Conclusão de Curso (TCC)',
  },
  {
    studentName: 'Daniela Rezende Amaral',
    subject: 'Ambiente Virtual (AVA) e acesso',
    agentSlug: 'academic',
    agentName: 'Especialista Acadêmico',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.81,
    sentimentRationale: 'Problema resolvido com redefinição de senha no AVA.',
    studentQuestion: 'Esqueci minha senha do AVA e preciso entregar um trabalho hoje!',
    agentReply:
      'Na tela de login do AVA, clique em "Recuperar senha" para receber o link de redefinição no seu e-mail cadastrado. Você também pode acessar pelo atalho "Acessar AVA" dentro do Portal do Aluno.',
    followUpStudent: 'Consegui recuperar e enviar o trabalho, muito obrigada!',
    followUpAgent: 'Que ótima notícia! Sempre salve o comprovante de envio do AVA.',
    kbTitle: 'Ambiente Virtual de Aprendizagem (AVA) e suporte de acesso',
  },
  {
    studentName: 'Eduardo Pimentel Moraes',
    subject: 'Dependência (DP) e adaptação',
    agentSlug: 'academic',
    agentName: 'Especialista Acadêmico',
    status: 'active',
    sentiment: 'negative',
    sentimentScore: 0.64,
    sentimentRationale: 'Preocupação por reprovação em disciplina de matriz antiga.',
    studentQuestion: 'Reprovei em uma matéria e preciso fazer DP, mas não aparece turma aberta no meu turno.',
    agentReply:
      'Na janela de rematrícula ou ajuste de grade, verifique se há oferta em contraturno ou formato digital autorizado. Caso não haja turma aberta (por matriz antiga ou condição de concluinte), solicite avaliação de Regime Especial / Equivalência à Coordenação pela Secretaria Digital.',
    kbTitle: 'Dependência (DP), adaptação curricular e disciplina em regime especial',
  },
  {
    studentName: 'Fernanda Carvalho Teles',
    subject: 'Biblioteca física e digital',
    agentSlug: 'academic',
    agentName: 'Especialista Acadêmico',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.86,
    sentimentRationale: 'Satisfação com acesso 24h à biblioteca digital.',
    studentQuestion: 'Como acesso os e-books da biblioteca digital pelo computador de casa?',
    agentReply:
      'Entre em Portal do Aluno > Acadêmico > Biblioteca Virtual utilizando seu login institucional para acessar e-books, periódicos e bases científicas 24h.',
    kbTitle: 'Biblioteca física e biblioteca digital',
  },
  {
    studentName: 'Gustavo Neres Alencar',
    subject: 'Monitoria, pesquisa e extensão',
    agentSlug: 'academic',
    agentName: 'Especialista Acadêmico',
    status: 'resolved',
    sentiment: 'positive',
    sentimentScore: 0.9,
    sentimentRationale: 'Interesse positivo em participar de iniciação científica.',
    studentQuestion: 'Quero me inscrever para monitoria ou iniciação científica no próximo semestre. Onde vejo os editais?',
    agentReply:
      'Os editais de Monitoria Acadêmica, Iniciação Científica (IC) e Projetos de Extensão são publicados semestralmente em Portal do Aluno > Acadêmico > Pesquisa, Monitoria e Extensão.',
    kbTitle: 'Monitoria acadêmica, iniciação científica e projetos de extensão',
  },

  // ===================== GENERALISTA / TRIAGEM / HUMANO (3) =====================
  {
    studentName: 'Helena Sales Dantas',
    subject: 'Triagem — aguardando detalhes',
    agentSlug: 'generalist',
    agentName: 'Agente Generalista',
    status: 'active',
    sentiment: 'neutral',
    sentimentScore: 0.5,
    sentimentRationale: 'Mensagem inicial genérica aguardando detalhamento.',
    studentQuestion: 'Olá, preciso resolver um problema com minha faculdade.',
    agentReply:
      'Com certeza posso ajudar! Para encaminhar você ao especialista certo do Instituto Horizonte, poderia me dar um pouco mais de detalhes? Sua dúvida está relacionada a Matrícula e Documentação, Financeiro ou Acadêmico?',
  },
  {
    studentName: 'Igor Fonseca Bezerra',
    subject: 'Solicitação de atendimento humano',
    agentSlug: 'generalist',
    agentName: 'Agente Generalista',
    status: 'awaiting_human',
    sentiment: 'neutral',
    sentimentScore: 0.55,
    sentimentRationale: 'Pedido direto e educado por atendimento humano.',
    studentQuestion: 'Bom dia, quero falar diretamente com uma pessoa da secretaria.',
    agentReply:
      'Perfeito! Estou transferindo seu atendimento agora mesmo para um atendente humano da equipe do Instituto Horizonte. Os assistentes digitais foram pausados nesta conversa.',
    handoffReason: 'O estudante solicitou explicitamente transferência para um atendente humano.',
  },
  {
    studentName: 'Juliana Xavier Sampaio',
    subject: 'Reclamação formal / Ouvidoria',
    agentSlug: 'generalist',
    agentName: 'Agente Generalista',
    status: 'awaiting_human',
    sentiment: 'negative',
    sentimentScore: 0.92,
    sentimentRationale: 'Frustração elevada e menção à ouvidoria com confirmação de transferência.',
    studentQuestion: 'Estou muito insatisfeita com a demora no meu requerimento, vou abrir reclamação na ouvidoria!',
    agentReply:
      'Entendo a importância da sua situação. Como este caso exige análise direta da nossa equipe, você gostaria que eu transferisse este atendimento para um atendente humano?',
    followUpStudent: 'Sim, quero falar com alguém agora.',
    followUpAgent:
      'Transferência concluída! Sua conversa está marcada como Aguardando atendimento humano e os assistentes digitais foram pausados.',
    handoffReason: 'Reclamação formal / ouvidoria confirmada para atendimento humano prioritário.',
  },
];

async function run() {
  const db = await initDatabase();
  console.log(`Conectado ao banco (${db.driverName}). Inserindo ${SIMULATED_CHATS.length} conversas simuladas...`);

  for (let i = 0; i < SIMULATED_CHATS.length; i++) {
    const spec = SIMULATED_CHATS[i];

    const conv = await db.createConversation({
      studentName: spec.studentName,
      channel: 'web',
      subject: spec.subject,
    });

    await db.addMessage({
      conversationId: conv.id,
      senderType: 'agent',
      agentSlug: 'generalist',
      agentName: 'Agente Generalista',
      content: WELCOME_MESSAGE,
      metadata: { intent: 'boas_vindas', confidence: 1 },
    });

    const studentMsg = await db.addMessage({
      conversationId: conv.id,
      senderType: 'student',
      content: spec.studentQuestion,
    });

    await db.createSentimentAnalysis({
      conversationId: conv.id,
      messageId: studentMsg.id,
      sentiment: spec.sentiment,
      score: spec.sentimentScore,
      method: 'heuristic',
      rationale: spec.sentimentRationale,
    });

    const hasFollowUp = Boolean(spec.followUpStudent && spec.followUpAgent);
    const handoffOnFirstReply = spec.status === 'awaiting_human' && !hasFollowUp;

    let handoffId: string | undefined;
    if (handoffOnFirstReply) {
      const h = await db.createHandoff({
        conversationId: conv.id,
        triggerMessageId: studentMsg.id,
        subject: spec.subject,
        reason: spec.handoffReason || 'Encaminhamento para atendimento humano.',
      });
      handoffId = h.id;
    }

    await db.addMessage({
      conversationId: conv.id,
      senderType: 'agent',
      agentSlug: spec.agentSlug,
      agentName: spec.agentName,
      content: spec.agentReply,
      metadata: {
        routedBy: 'generalist',
        kbArticleTitles: spec.kbTitle ? [spec.kbTitle] : [],
        handoffTriggered: handoffOnFirstReply,
        handoffOffered: spec.status === 'awaiting_human' && hasFollowUp,
        handoffId,
        handoffReason: handoffOnFirstReply ? spec.handoffReason : undefined,
      },
    });

    if (spec.followUpStudent && spec.followUpAgent) {
      const followStudentMsg = await db.addMessage({
        conversationId: conv.id,
        senderType: 'student',
        content: spec.followUpStudent,
      });

      let secondHandoffId: string | undefined;
      if (spec.status === 'awaiting_human') {
        const h = await db.createHandoff({
          conversationId: conv.id,
          triggerMessageId: followStudentMsg.id,
          subject: spec.subject,
          reason: spec.handoffReason || 'Estudante confirmou transferência para atendimento humano.',
        });
        secondHandoffId = h.id;
      }

      await db.addMessage({
        conversationId: conv.id,
        senderType: 'agent',
        agentSlug: spec.status === 'awaiting_human' ? 'generalist' : spec.agentSlug,
        agentName: spec.status === 'awaiting_human' ? 'Agente Generalista' : spec.agentName,
        content: spec.followUpAgent,
        metadata: {
          routedBy: 'generalist',
          handoffTriggered: spec.status === 'awaiting_human',
          handoffId: secondHandoffId,
          handoffReason: spec.status === 'awaiting_human' ? spec.handoffReason : undefined,
        },
      });
    }

    await db.updateConversation(conv.id, {
      subject: spec.subject,
      currentAgentSlug: spec.agentSlug,
      status: spec.status,
      sentiment: spec.sentiment,
      closedAt: spec.status === 'resolved' ? new Date().toISOString() : null,
    });
  }

  const metrics = await db.getDashboardMetrics();
  console.log(`\nConcluído! Total de conversas no banco agora: ${metrics.totalConversations}`);
  console.log(
    `Status -> Em andamento: ${metrics.activeConversations} | Finalizadas: ${metrics.resolvedConversations} | Aguardando humano: ${metrics.awaitingHumanConversations}`
  );
  console.log(`Total de mensagens: ${metrics.totalMessages}`);
}

run().catch((err) => {
  console.error('Erro ao popular conversas:', err);
  process.exit(1);
});
