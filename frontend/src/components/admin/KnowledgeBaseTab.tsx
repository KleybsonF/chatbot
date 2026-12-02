import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import type { Category, KnowledgeArticle } from '../../types';
import { formatDateTime } from '../../utils/formatters';

function getCategoryStyle(slug: string): string {
  switch (slug) {
    case 'matricula-documentacao':
      return 'border-blue-500/30 bg-blue-500/12 text-blue-300';
    case 'financeiro':
      return 'border-cyan-500/30 bg-cyan-500/12 text-cyan-300';
    case 'academico':
      return 'border-violet-500/30 bg-violet-500/12 text-violet-300';
    default:
      return 'border-slate-700 bg-slate-800 text-slate-300';
  }
}

function renderFormattedArticle(text: string) {
  return text.split('\n').map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return <div key={idx} className="h-2" />;
    const parts = line.split(/(\*\*[^*]+\*\*)/g).map((part, pIdx) =>
      part.startsWith('**') && part.endsWith('**') ? (
        <strong key={pIdx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      ) : (
        <span key={pIdx}>{part}</span>
      )
    );
    if (trimmed.startsWith('- ')) {
      return (
        <div key={idx} className="flex items-start gap-2 pl-2">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400" />
          <p className="leading-relaxed">{parts}</p>
        </div>
      );
    }
    return (
      <p key={idx} className="leading-relaxed">
        {parts}
      </p>
    );
  });
}

export function KnowledgeBaseTab() {
  const [allArticles, setAllArticles] = useState<KnowledgeArticle[]>([]);
  const [articles, setArticles] = useState<KnowledgeArticle[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [publishedFilter, setPublishedFilter] = useState('');
  const [search, setSearch] = useState('');

  // Preview modal
  const [previewArticle, setPreviewArticle] = useState<KnowledgeArticle | null>(null);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<KnowledgeArticle | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [title, setTitle] = useState('');
  const [categorySlug, setCategorySlug] = useState('matricula-documentacao');
  const [questionOrTopic, setQuestionOrTopic] = useState('');
  const [officialAnswer, setOfficialAnswer] = useState('');
  const [keywordsText, setKeywordsText] = useState('');
  const [published, setPublished] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [filteredRes, allRes, catRes] = await Promise.all([
        api.listKnowledge({
          categorySlug: categoryFilter || undefined,
          published: publishedFilter || undefined,
          search: search || undefined,
        }),
        api.listKnowledge(),
        api.listCategories(),
      ]);
      setArticles(filteredRes.articles);
      setAllArticles(allRes.articles);
      setCategories(catRes.categories);
    } finally {
      setLoading(false);
    }
  }, [categoryFilter, publishedFilter, search]);

  useEffect(() => {
    const t = setTimeout(() => void loadData(), 150);
    return () => clearTimeout(t);
  }, [loadData]);

  const counts = useMemo(() => {
    const byCat = new Map<string, number>();
    let publishedTotal = 0;
    for (const a of allArticles) {
      byCat.set(a.categorySlug, (byCat.get(a.categorySlug) ?? 0) + 1);
      if (a.published) publishedTotal++;
    }
    return {
      total: allArticles.length,
      published: publishedTotal,
      enrollment: byCat.get('matricula-documentacao') ?? 0,
      financial: byCat.get('financeiro') ?? 0,
      academic: byCat.get('academico') ?? 0,
    };
  }, [allArticles]);

  const openCreateModal = () => {
    setEditing(null);
    setTitle('');
    setCategorySlug(categoryFilter || categories[0]?.slug || 'matricula-documentacao');
    setQuestionOrTopic('');
    setOfficialAnswer('');
    setKeywordsText('');
    setPublished(true);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (art: KnowledgeArticle) => {
    setPreviewArticle(null);
    setEditing(art);
    setTitle(art.title);
    setCategorySlug(art.categorySlug);
    setQuestionOrTopic(art.questionOrTopic);
    setOfficialAnswer(art.officialAnswer);
    setKeywordsText(art.keywords.join(', '));
    setPublished(art.published);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    const keywords = keywordsText
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);

    try {
      if (editing) {
        await api.updateKnowledge(editing.id, {
          title,
          categorySlug,
          questionOrTopic,
          officialAnswer,
          keywords,
          published,
        });
      } else {
        await api.createKnowledge({
          title,
          categorySlug,
          questionOrTopic,
          officialAnswer,
          keywords,
          published,
          isDemoData: false,
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar artigo.');
    } finally {
      setSaving(false);
    }
  };

  const togglePublish = async (art: KnowledgeArticle) => {
    await api.updateKnowledge(art.id, { published: !art.published });
    await loadData();
  };

  const handleDelete = async (art: KnowledgeArticle) => {
    if (!window.confirm(`Deseja excluir permanentemente "${art.title}" da base de conhecimento?`)) {
      return;
    }
    await api.deleteKnowledge(art.id);
    if (previewArticle?.id === art.id) setPreviewArticle(null);
    await loadData();
  };

  return (
    <div className="space-y-4 animate-fade-up">
      {/* Category Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <button
          type="button"
          onClick={() => setCategoryFilter('')}
          className={`rounded-2xl border p-3.5 text-left transition ${
            categoryFilter === ''
              ? 'border-blue-500/45 bg-blue-500/10'
              : 'border-slate-800/90 bg-[#0B1120] hover:border-slate-700'
          }`}
        >
          <p className="text-[11px] font-medium text-slate-400">Total na base</p>
          <p className="mt-1 text-xl font-bold text-white">{counts.total}</p>
        </button>

        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/8 p-3.5">
          <p className="text-[11px] font-medium text-emerald-300">Publicados ativos</p>
          <p className="mt-1 text-xl font-bold text-emerald-200">{counts.published}</p>
        </div>

        <button
          type="button"
          onClick={() => setCategoryFilter(categoryFilter === 'matricula-documentacao' ? '' : 'matricula-documentacao')}
          className={`rounded-2xl border p-3.5 text-left transition ${
            categoryFilter === 'matricula-documentacao'
              ? 'border-blue-500/50 bg-blue-500/15'
              : 'border-slate-800/90 bg-[#0B1120] hover:border-blue-500/30'
          }`}
        >
          <p className="text-[11px] font-medium text-blue-300">Matrícula e Doc.</p>
          <p className="mt-1 text-xl font-bold text-white">{counts.enrollment}</p>
        </button>

        <button
          type="button"
          onClick={() => setCategoryFilter(categoryFilter === 'financeiro' ? '' : 'financeiro')}
          className={`rounded-2xl border p-3.5 text-left transition ${
            categoryFilter === 'financeiro'
              ? 'border-cyan-500/50 bg-cyan-500/15'
              : 'border-slate-800/90 bg-[#0B1120] hover:border-cyan-500/30'
          }`}
        >
          <p className="text-[11px] font-medium text-cyan-300">Financeiro</p>
          <p className="mt-1 text-xl font-bold text-white">{counts.financial}</p>
        </button>

        <button
          type="button"
          onClick={() => setCategoryFilter(categoryFilter === 'academico' ? '' : 'academico')}
          className={`col-span-2 rounded-2xl border p-3.5 text-left transition sm:col-span-1 ${
            categoryFilter === 'academico'
              ? 'border-violet-500/50 bg-violet-500/15'
              : 'border-slate-800/90 bg-[#0B1120] hover:border-violet-500/30'
          }`}
        >
          <p className="text-[11px] font-medium text-violet-300">Acadêmico</p>
          <p className="mt-1 text-xl font-bold text-white">{counts.academic}</p>
        </button>
      </div>

      {/* Notice & Action */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-500/25 bg-blue-500/8 px-4 py-3 text-xs text-blue-200">
        <p>
          <strong>Base de conhecimento independente:</strong> os agentes especialistas consultam exclusivamente os
          artigos <strong>Publicados</strong> da sua categoria. Alterações feitas aqui entram em vigor imediatamente.
        </p>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-3.5 py-2 text-xs font-semibold text-white shadow-md shadow-blue-950/40 hover:from-blue-500 hover:to-cyan-400"
        >
          <Plus className="h-4 w-4" />
          Novo artigo
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-800/90 bg-[#0B1120] p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Pesquisar título, pergunta, resposta ou palavras-chave..."
            className="w-full rounded-xl border border-slate-800 bg-[#070B16] py-2 pl-9 pr-3 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-blue-500/60"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-slate-800 bg-[#070B16] px-3 py-2 text-xs text-slate-200 outline-none focus:border-blue-500/60"
        >
          <option value="">Todas as categorias</option>
          {categories.map((cat) => (
            <option key={cat.slug} value={cat.slug}>
              {cat.name}
            </option>
          ))}
        </select>

        <select
          value={publishedFilter}
          onChange={(e) => setPublishedFilter(e.target.value)}
          className="rounded-xl border border-slate-800 bg-[#070B16] px-3 py-2 text-xs text-slate-200 outline-none focus:border-blue-500/60"
        >
          <option value="">Todos os status</option>
          <option value="true">Publicados</option>
          <option value="false">Desativados (rascunho)</option>
        </select>

        <span className="text-xs text-slate-400">
          Exibindo <strong className="text-slate-200">{articles.length}</strong> de {counts.total}
        </span>
      </div>

      {/* Cards Grid */}
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-blue-400" />
        </div>
      ) : articles.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-800 bg-[#0B1120] p-10 text-center text-sm text-slate-500">
          Nenhum artigo encontrado na base de conhecimento com os filtros atuais.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {articles.map((art) => (
            <div
              key={art.id}
              className={`flex flex-col justify-between rounded-2xl border bg-[#0B1120] p-5 transition ${
                art.published ? 'border-slate-800/90 hover:border-slate-700' : 'border-slate-800/50 opacity-70'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${getCategoryStyle(
                        art.categorySlug
                      )}`}
                    >
                      {art.categoryName || art.categorySlug}
                    </span>
                    {art.published ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        Publicado
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[10px] font-medium text-slate-400">
                        <EyeOff className="h-3 w-3" />
                        Desativado
                      </span>
                    )}
                    {art.isDemoData && (
                      <span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2 py-0.5 text-[10px] font-medium text-violet-300">
                        Demo editável
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                    <Clock className="h-3 w-3" />
                    {formatDateTime(art.updatedAt)}
                  </span>
                </div>

                <div>
                  <h4 className="text-sm font-bold text-white">{art.title}</h4>
                  <p className="mt-0.5 text-xs font-medium text-cyan-300/90">{art.questionOrTopic}</p>
                </div>

                <p className="line-clamp-4 whitespace-pre-wrap text-xs leading-relaxed text-slate-400">
                  {art.officialAnswer}
                </p>

                {art.keywords.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {art.keywords.slice(0, 7).map((kw) => (
                      <span
                        key={kw}
                        className="rounded-md border border-slate-800 bg-[#070B16] px-2 py-0.5 font-mono text-[10px] text-slate-400"
                      >
                        {kw}
                      </span>
                    ))}
                    {art.keywords.length > 7 && (
                      <span className="rounded-md border border-slate-800 bg-[#070B16] px-2 py-0.5 font-mono text-[10px] text-slate-500">
                        +{art.keywords.length - 7}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3">
                <button
                  type="button"
                  onClick={() => setPreviewArticle(art)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-[#070B16] px-2.5 py-1.5 text-[11px] font-medium text-cyan-300 hover:border-cyan-500/40"
                >
                  <Eye className="h-3 w-3" />
                  Ler completo
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void togglePublish(art)}
                    className="rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-cyan-500/40 hover:text-cyan-200"
                  >
                    {art.published ? 'Desativar' : 'Publicar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(art)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:border-blue-500/40 hover:text-blue-200"
                  >
                    <Edit3 className="h-3 w-3" />
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(art)}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-1.5 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3 w-3" />
                    Excluir
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Full Article Preview Modal */}
      {previewArticle && (
        <div className="fixed inset-0 z-50 flex h-screen w-screen items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border border-slate-800 bg-[#0B1120] shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 px-5 py-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${getCategoryStyle(
                      previewArticle.categorySlug
                    )}`}
                  >
                    {previewArticle.categoryName || previewArticle.categorySlug}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Atualizado em {formatDateTime(previewArticle.updatedAt)}
                  </span>
                </div>
                <h3 className="flex items-center gap-2 text-base font-bold text-white">
                  <BookOpen className="h-4 w-4 text-cyan-400" />
                  {previewArticle.title}
                </h3>
                <p className="text-xs text-cyan-300/90">{previewArticle.questionOrTopic}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewArticle(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 text-xs text-slate-300 space-y-1">
              {renderFormattedArticle(previewArticle.officialAnswer)}

              {previewArticle.keywords.length > 0 && (
                <div className="mt-5 border-t border-slate-800 pt-3">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Palavras-chave indexadas ({previewArticle.keywords.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {previewArticle.keywords.map((kw) => (
                      <span
                        key={kw}
                        className="rounded-md border border-slate-800 bg-[#070B16] px-2 py-0.5 font-mono text-[11px] text-slate-300"
                      >
                        {kw}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-800 px-5 py-3.5">
              <button
                type="button"
                onClick={() => openEditModal(previewArticle)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Editar artigo
              </button>
              <button
                type="button"
                onClick={() => setPreviewArticle(null)}
                className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex h-screen w-screen items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-800 bg-[#0B1120] shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <h3 className="text-base font-bold text-white">
                {editing ? 'Editar artigo da Base de Conhecimento' : 'Cadastrar novo artigo oficial'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">Título</label>
                  <input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ex.: Solicitação de carteirinha digital"
                    className="w-full rounded-xl border border-slate-800 bg-[#070B16] px-3 py-2 text-xs text-slate-100 outline-none focus:border-blue-500/60"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">Categoria (Especialista)</label>
                  <select
                    value={categorySlug}
                    onChange={(e) => setCategorySlug(e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-[#070B16] px-3 py-2 text-xs text-slate-100 outline-none focus:border-blue-500/60"
                  >
                    {categories.map((cat) => (
                      <option key={cat.slug} value={cat.slug}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Pergunta ou assunto</label>
                <input
                  required
                  value={questionOrTopic}
                  onChange={(e) => setQuestionOrTopic(e.target.value)}
                  placeholder="Ex.: Como solicito a carteirinha estudantil?"
                  className="w-full rounded-xl border border-slate-800 bg-[#070B16] px-3 py-2 text-xs text-slate-100 outline-none focus:border-blue-500/60"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Resposta oficial</label>
                <textarea
                  required
                  rows={8}
                  value={officialAnswer}
                  onChange={(e) => setOfficialAnswer(e.target.value)}
                  placeholder="Escreva a orientação oficial que o agente especialista deverá utilizar..."
                  className="w-full rounded-xl border border-slate-800 bg-[#070B16] px-3 py-2 text-xs leading-relaxed text-slate-100 outline-none focus:border-blue-500/60"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    Palavras-chave (separadas por vírgula)
                  </label>
                  <input
                    value={keywordsText}
                    onChange={(e) => setKeywordsText(e.target.value)}
                    placeholder="carteirinha, identidade estudantil, crachá"
                    className="w-full rounded-xl border border-slate-800 bg-[#070B16] px-3 py-2 text-xs text-slate-100 outline-none focus:border-blue-500/60"
                  />
                </div>
                <div className="flex items-end pb-1">
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
                    <input
                      type="checkbox"
                      checked={published}
                      onChange={(e) => setPublished(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-700 bg-slate-900 text-blue-500"
                    />
                    Publicar imediatamente
                  </label>
                </div>
              </div>

              {formError && (
                <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                  {formError}
                </div>
              )}

              <div className="flex justify-end gap-2 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Salvar artigo
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
