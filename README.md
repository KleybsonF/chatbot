# Central do Aluno — Instituto Horizonte

Aplicação web Full Stack de autoatendimento universitário baseada em **arquitetura multiagente**, com **Base de Conhecimento independente**, **encaminhamento estruturado para atendimento humano**, **análise de sentimento**, **persistência relacional (Supabase PostgreSQL / SQLite local)** e **Painel Administrativo completo**.

---

## 1. Arquitetura Técnica

### Visão Geral do Fluxo Multiagente

1. **Recepção na Área do Aluno (`/`)**: o estudante digita sua dúvida livremente (sem precisar escolher categoria) e mantém contexto contínuo entre mensagens.
2. **Agente 1 — Generalista (`generalist`)**:
   - Recepciona o estudante e analisa a mensagem + histórico recente da conversa.
   - Classifica intenção, assunto, sentimento (`Positivo` / `Neutro` / `Negativo`) e confiança em formato JSON estruturado.
   - Detecta perguntas ambíguas (pede esclarecimento antes de encaminhar), assuntos fora do escopo institucional e pedidos explícitos de atendimento humano.
   - Detecta mudanças de assunto no meio da conversa e roteia dinamicamente para o especialista correto.
3. **Especialistas Modulares (com Base de Conhecimento isolada por categoria)**:
   - **Agente 2 — Especialista em Matrícula e Documentação (`enrollment`)** → categoria `matricula-documentacao`
   - **Agente 3 — Especialista Financeiro (`financial`)** → categoria `financeiro`
   - **Agente 4 — Especialista Acadêmico (`academic`)** → categoria `academico`
4. **Confiabilidade e Anti-alucinação**:
   - Cada especialista consulta **exclusivamente** artigos publicados da sua categoria na tabela `knowledge_base`.
   - Informações sensíveis ausentes na base (como valores exatos de multa/juros por atraso, preços ou dados individuais do aluno) **nunca são inventadas**: o sistema registra um encaminhamento em `handoffs`, altera a conversa para `Aguardando atendimento humano` e exibe a pendência no Painel Administrativo (sem prometer prazos não configurados).
5. **Prompt Engineering Aplicado**:
   - Role Prompting, Contexto Institucional, Restrições Obrigatórias (10 regras de comportamento), Few-Shot e Saída JSON Estruturada (`backend/src/agents/promptBuilder.ts`).
   - Todas as instruções de sistema dos 4 agentes são armazenadas no banco e editáveis em tempo real pelo Painel Administrativo sem alterar o código-fonte.

---

## 2. Stack Tecnológica e Decisões Documentadas

| Camada | Tecnologia | Observação |
| --- | --- | --- |
| **Frontend** | React 19 + TypeScript + Vite + Tailwind CSS v4 + Recharts + Lucide | Interface dark SaaS responsiva (Área do Aluno + Painel Administrativo). |
| **Backend** | Node.js 24 + Express 5 + TypeScript + Zod + Helmet + CORS | API modular em camadas; chaves de IA e banco nunca são expostas no frontend. |
| **IA** | Google Gemini API (`@google/genai`, padrão `gemini-2.5-flash`) | Quando `GEMINI_API_KEY` está configurada, utiliza Gemini API com saída JSON estruturada. Sem chave configurada, opera de forma transparente em **modo de fallback local fundamentado na Base de Conhecimento** (indicado no `/api/health` e no painel) para permitir validação imediata sem depender de credenciais externas. |
| **Banco de Dados** | Supabase (PostgreSQL com RLS) + SQLite local (`node:sqlite`) | Driver dual (`DATABASE_DRIVER=auto \| supabase \| sqlite`). Ao configurar `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY`, persiste diretamente no Supabase PostgreSQL; sem credenciais externas, persiste em disco local via SQLite (`backend/data/central_do_aluno.sqlite`) usando exatamente o mesmo modelo relacional de 8 tabelas. |
| **Integrações Futuras** | N8N & WhatsApp via WAHA | Endpoint `POST /api/integrations/waha/webhook` pronto para receber mensagens do WAHA/N8N e disparo opcional de webhook (`N8N_WEBHOOK_URL`) na criação de encaminhamentos humanos. |
| **Containerização** | Docker + Docker Compose | `backend/Dockerfile`, `frontend/Dockerfile` (Nginx + proxy `/api`) e `docker-compose.yml` prontos para deploy containerizado. *(Observação: no ambiente de desenvolvimento onde o projeto foi construído o CLI do Docker não estava instalado, portanto os arquivos foram preparados seguindo boas práticas e a validação ao vivo foi feita nativamente via Node.js 24).* |

---

## 3. Estrutura do Projeto

```text
central-do-aluno/
├── package.json                     # Scripts raiz (dev, build, test)
├── docker-compose.yml               # Orquestração containerizada (backend + frontend)
├── backend/
│   ├── .env.example                 # Template de variáveis de ambiente
│   ├── Dockerfile
│   └── src/
│       ├── agents/                  # Generalista, Especialistas, Orquestrador, PromptBuilder, Gemini Client, Fallback
│       ├── knowledge-base/          # Motor de busca/ranqueamento da Base de Conhecimento por categoria
│       ├── database/                # schema.sql (Supabase + RLS), seedData.ts, SqliteRepository, SupabaseRepository
│       ├── services/                # ChatService, AuthService, IntegrationService, DiagnosticsService
│       ├── routes/                  # chatRoutes, adminRoutes, authRoutes, healthRoutes, integrationRoutes
│       ├── middleware/              # requireAdmin (JWT HS256), rateLimiter, errorHandler
│       ├── types/                   # Tipos de domínio
│       ├── utils/                   # logger (redação de dados sensíveis), security (scrypt/JWT), textUtils
│       └── tests/                   # Suíte automatizada (7 cenários + persistência + CRUD + auth)
└── frontend/
    ├── .env.example
    ├── Dockerfile
    ├── nginx.conf
    └── src/
        ├── components/
        │   ├── chat/                # ChatSidebar, MessageBubble, WelcomeSuggestions
        │   ├── admin/               # OverviewTab, ConversationsTab, KnowledgeBaseTab, AgentsTab, DiagnosticsTab
        │   └── ui/                  # Badges reutilizáveis
        ├── hooks/                   # useChat, useAdminAuth
        ├── pages/                   # StudentChatPage, AdminLoginPage, AdminDashboardPage
        ├── services/                # Cliente HTTP tipado (api.ts)
        ├── types/                   # Interfaces TypeScript
        └── utils/                   # Formatadores pt-BR e temas por agente
```

---

## 4. Instalação e Execução Local

### Pré-requisitos
- **Node.js 22+** (recomendado Node.js 24 LTS, pois inclui `node:sqlite` nativo).
- **npm 10+**.

### Passo 1 — Instalar dependências
Na pasta `central-do-aluno`:

```bash
npm run install:all
```

*(No Windows com PowerShell restrito para scripts `.ps1`, utilize `npm.cmd run install:all`.)*

### Passo 2 — Configurar variáveis de ambiente
Copie o arquivo de exemplo do backend:

```bash
cp backend/.env.example backend/.env
```

Edite `backend/.env` conforme desejado:
- **Para ativar a Gemini API**: preencha `GEMINI_API_KEY` (obtida em https://aistudio.google.com/apikey) e opcionalmente `GEMINI_MODEL=gemini-2.5-flash`.
- **Para conectar ao Supabase (PostgreSQL)**:
  1. Crie um projeto no Supabase.
  2. Abra o **SQL Editor** do Supabase e execute integralmente o script `backend/src/database/schema.sql` (cria as 8 tabelas, índices, relacionamentos e políticas de Row Level Security).
  3. Preencha `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` em `backend/.env` (com `DATABASE_DRIVER=auto` ou `supabase`).
  4. Na primeira inicialização do backend, as categorias, os 4 agentes e a base inicial de demonstração são populados automaticamente.
- **Para rodar imediatamente sem chaves externas**: mantenha `GEMINI_API_KEY`, `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` em branco — o sistema inicia em modo SQLite persistente + fallback local fundamentado na base de conhecimento.

### Passo 3 — Executar a aplicação

```bash
npm run dev
```

Ou em terminais separados:

```bash
# Terminal 1 — Backend (http://localhost:3001)
npm --prefix backend run dev

# Terminal 2 — Frontend (http://localhost:5173)
npm --prefix frontend run dev
```

- **Área do Aluno (Chatbot):** `http://localhost:5173`
- **Painel Administrativo:** `http://localhost:5173/admin`
- **Health Check da API:** `http://localhost:3001/api/health`

### Credenciais padrão do Painel Administrativo
- **E-mail:** `admin@institutohorizonte.edu.br`
- **Senha:** `Horizonte@2026`

*(Altere em produção por meio das variáveis `ADMIN_EMAIL`, `ADMIN_PASSWORD` e `AUTH_SECRET` no `backend/.env`.)*

---

## 5. Execução com Docker

Após preencher `backend/.env`:

```bash
docker compose up --build -d
```

- Frontend (Nginx + proxy `/api`): `http://localhost:8080`
- Backend API direta: `http://localhost:3001`

---

## 6. Testes Automatizados (7 Cenários Obrigatórios)

### Via linha de comando
```bash
npm test
```

A suíte (`backend/src/tests/scenarios.test.ts`) valida automaticamente:
1. **Teste 1 — Matrícula:** `"Quais documentos preciso para fazer minha matrícula?"` → Especialista em Matrícula e Documentação + base consultada.
2. **Teste 2 — Financeiro:** `"Como faço para conseguir uma segunda via do boleto?"` → Especialista Financeiro + base consultada.
3. **Teste 3 — Acadêmico:** `"Quando começa o próximo semestre?"` → Especialista Acadêmico + calendário consultado.
4. **Teste 4 — Pergunta ambígua:** `"Preciso resolver um problema com minha faculdade."` → Agente Generalista solicita detalhes antes de encaminhar.
5. **Teste 5 — Informação inexistente:** `"Qual é o valor exato da multa por atraso?"` → Não inventa valor/percentual e aciona encaminhamento humano.
6. **Teste 6 — Mudança de assunto:** Matrícula → Mensalidade/formas de pagamento → troca automática para Especialista Financeiro preservando o histórico.
7. **Teste 7 — Pedido de atendimento humano:** `"Quero falar com uma pessoa."` → Cria registro em `handoffs` e altera status para `Aguardando atendimento humano`.
8. **Testes extras:** Persistência completa em banco, CRUD da Base de Conhecimento (com roteamento imediato de novos artigos), edição de agentes, autenticação JWT e métricas do dashboard.

### Via interface gráfica
No Painel Administrativo (`/admin`), acesse a aba **Testes (7 Cenários)** e clique em **Executar os 7 cenários agora** para demonstrar a bateria ao vivo.

---

## 7. Integrações Futuras (N8N e WhatsApp via WAHA)

- **Recepção de mensagens do WhatsApp (WAHA → API):**
  - Endpoint: `POST /api/integrations/waha/webhook`
  - Header opcional de segurança (se `WAHA_WEBHOOK_SECRET` estiver definido): `X-Webhook-Secret: <seu-token>`
  - Corpo JSON:
    ```json
    {
      "conversationId": "opcional-para-continuar-conversa",
      "senderName": "Nome do Aluno",
      "body": "Como consigo a segunda via do boleto?"
    }
    ```
- **Notificação de encaminhamento humano (API → N8N):**
  - Ao configurar `N8N_WEBHOOK_URL` no `backend/.env`, todo encaminhamento para atendimento humano dispara um `POST` JSON assíncrono contendo `event: "handoff.created"`, `handoffId`, `conversationId`, `studentName`, `subject`, `reason` e `createdAt`.

---

## 8. Base de Conhecimento Inicial (Dados de Demonstração)

Os 36 artigos iniciais cadastrados (12 por especialista: Matrícula e Documentação, Financeiro e Acadêmico) são sinalizados na tabela pelo campo `is_demo_data = true` e pela tag **Demo editável** no Painel Administrativo. Eles cobrem o ciclo completo da vida universitária para demonstração acadêmica do Instituto Horizonte e podem ser editados, desativados ou excluídos diretamente no Painel Administrativo sem tocar no código-fonte.
