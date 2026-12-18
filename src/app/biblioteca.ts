// Domínio da biblioteca: tipos, validações e regras puras (sem Angular,
// sem localStorage) — tudo testável isolado em biblioteca.test.ts.

export type StatusLeitura = 'quero-ler' | 'lendo' | 'lido';

export interface Livro {
  id: string;
  titulo: string;
  autor: string;
  ano: number | null;
  genero: string;
  isbn: string;
  paginas: number | null;
  status: StatusLeitura;
  nota: number | null; // 0–5, só faz sentido pra lido
  resenha: string;
  corLombada: string;
  criadoEm: string; // ISO
}

export interface Emprestimo {
  id: string;
  livroId: string;
  pessoa: string;
  emprestadoEm: string; // ISO (data)
  devolucaoPrevista: string; // ISO (data)
  devolvidoEm: string | null;
  observacao: string;
}

export interface Acervo {
  versao: 1;
  livros: Livro[];
  emprestimos: Emprestimo[];
}

export const GENEROS = [
  'Romance', 'Contos', 'Poesia', 'Ficção científica', 'Fantasia', 'Suspense',
  'Biografia', 'História', 'Tecnologia', 'Segurança da informação',
  'Negócios', 'Autoajuda', 'Quadrinhos', 'Outro',
] as const;

export const CORES_LOMBADA = [
  '#7a3b2e', '#2e4a5a', '#5a6b3a', '#8a6d2f', '#4a3a5e', '#6e2f3c', '#31544a', '#93582a',
] as const;

export function novoId(): string {
  const c = globalThis.crypto;
  if (c && 'randomUUID' in c) return c.randomUUID();
  return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

// --- Datas (trabalha com data local AAAA-MM-DD, sem fuso atrapalhando) ---

export function hojeISO(agora = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${agora.getFullYear()}-${pad(agora.getMonth() + 1)}-${pad(agora.getDate())}`;
}

export function somarDias(iso: string, dias: number): string {
  const [ano, mes, dia] = iso.split('-').map(Number);
  const d = new Date(ano, mes - 1, dia + dias);
  return hojeISO(d);
}

/** Dias de `de` até `ate` (positivo se `ate` é depois). */
export function diferencaDias(de: string, ate: string): number {
  const ms = (iso: string) => {
    const [ano, mes, dia] = iso.split('-').map(Number);
    return Date.UTC(ano, mes - 1, dia);
  };
  return Math.round((ms(ate) - ms(de)) / 86_400_000);
}

/** Data ISO de verdade (AAAA-MM-DD e dia que existe no calendário). */
export function dataISOValida(iso: unknown): iso is string {
  if (typeof iso !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return false;
  const [ano, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia;
}

export function formatarData(iso: string | null): string {
  if (!iso || !dataISOValida(iso.slice(0, 10))) return '—';
  const [ano, mes, dia] = iso.slice(0, 10).split('-');
  return `${dia}/${mes}/${ano}`;
}

// --- ISBN ---

/** Valida ISBN-13 (com ou sem hífens) pelo dígito verificador. */
export function isbn13Valido(bruto: string): boolean {
  const digitos = bruto.replace(/[-\s]/g, '');
  if (!/^97[89]\d{10}$/.test(digitos)) return false;
  let soma = 0;
  for (let i = 0; i < 12; i++) {
    soma += Number(digitos[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const verificador = (10 - (soma % 10)) % 10;
  return verificador === Number(digitos[12]);
}

/** Valida ISBN-10 (dígito pode ser X). */
export function isbn10Valido(bruto: string): boolean {
  const digitos = bruto.replace(/[-\s]/g, '').toUpperCase();
  if (!/^\d{9}[\dX]$/.test(digitos)) return false;
  let soma = 0;
  for (let i = 0; i < 10; i++) {
    const valor = digitos[i] === 'X' ? 10 : Number(digitos[i]);
    soma += valor * (10 - i);
  }
  return soma % 11 === 0;
}

export function isbnValido(bruto: string): boolean {
  const limpo = bruto.trim();
  if (limpo === '') return true; // ISBN é opcional
  return isbn13Valido(limpo) || isbn10Valido(limpo);
}

// --- Livros ---

export interface ErroValidacao {
  campo: string;
  mensagem: string;
}

export function validarLivro(l: Partial<Livro>, anoAtual = new Date().getFullYear()): ErroValidacao[] {
  const erros: ErroValidacao[] = [];
  if (!l.titulo?.trim()) erros.push({ campo: 'titulo', mensagem: 'Título é obrigatório.' });
  if ((l.titulo?.trim().length ?? 0) > 200) erros.push({ campo: 'titulo', mensagem: 'Título longo demais (máx. 200).' });
  if (!l.autor?.trim()) erros.push({ campo: 'autor', mensagem: 'Autor é obrigatório.' });
  if ((l.autor?.trim().length ?? 0) > 120) erros.push({ campo: 'autor', mensagem: 'Autor longo demais (máx. 120).' });
  if ((l.resenha?.length ?? 0) > 2000) erros.push({ campo: 'resenha', mensagem: 'Resenha longa demais (máx. 2000).' });
  // NaN/texto passava batido nas comparações (< e > com NaN é false).
  if (l.ano != null && (!Number.isInteger(l.ano) || l.ano < 1000 || l.ano > anoAtual + 1)) {
    erros.push({ campo: 'ano', mensagem: `Ano deve ficar entre 1000 e ${anoAtual + 1}.` });
  }
  if (l.paginas != null && (!Number.isInteger(l.paginas) || l.paginas < 1 || l.paginas > 50_000)) {
    erros.push({ campo: 'paginas', mensagem: 'Páginas deve ficar entre 1 e 50000.' });
  }
  if (l.nota != null && (!Number.isFinite(l.nota) || l.nota < 0 || l.nota > 5)) {
    erros.push({ campo: 'nota', mensagem: 'Nota deve ficar entre 0 e 5.' });
  }
  if (l.isbn && !isbnValido(l.isbn)) {
    erros.push({ campo: 'isbn', mensagem: 'ISBN inválido (confere o dígito verificador).' });
  }
  if (l.status && !['quero-ler', 'lendo', 'lido'].includes(l.status)) {
    erros.push({ campo: 'status', mensagem: 'Status de leitura inválido.' });
  }
  return erros;
}

export function criarLivro(dados: Partial<Livro>, indiceCor = 0): Livro {
  // Tipo errado vindo de backup (titulo: 123) não pode lançar exceção:
  // o que não é texto vira vazio e a validação aponta o erro.
  const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const indice = Number.isFinite(indiceCor)
    ? ((Math.floor(indiceCor) % CORES_LOMBADA.length) + CORES_LOMBADA.length) % CORES_LOMBADA.length
    : 0;
  return {
    id: typeof dados.id === 'string' && dados.id ? dados.id : novoId(),
    titulo: texto(dados.titulo),
    autor: texto(dados.autor),
    ano: typeof dados.ano === 'number' ? dados.ano : null,
    genero: texto(dados.genero) || 'Outro',
    isbn: texto(dados.isbn),
    paginas: typeof dados.paginas === 'number' ? dados.paginas : null,
    status: dados.status ?? 'quero-ler',
    nota: dados.status === 'lido' && typeof dados.nota === 'number' ? dados.nota : null,
    resenha: texto(dados.resenha),
    corLombada: typeof dados.corLombada === 'string' && /^#[0-9a-fA-F]{6}$/.test(dados.corLombada)
      ? dados.corLombada : CORES_LOMBADA[indice],
    criadoEm: typeof dados.criadoEm === 'string' && dados.criadoEm ? dados.criadoEm : new Date().toISOString(),
  };
}

// --- Empréstimos ---

export function emprestimoAtivoDe(emprestimos: Emprestimo[], livroId: string): Emprestimo | null {
  return emprestimos.find((e) => e.livroId === livroId && e.devolvidoEm === null) ?? null;
}

export function estaEmprestado(emprestimos: Emprestimo[], livroId: string): boolean {
  return emprestimoAtivoDe(emprestimos, livroId) !== null;
}

/** Dias de atraso (0 se em dia ou já devolvido no prazo). */
export function diasAtraso(e: Emprestimo, hoje = hojeISO()): number {
  const referencia = e.devolvidoEm ?? hoje;
  const dias = diferencaDias(e.devolucaoPrevista, referencia);
  return Number.isFinite(dias) ? Math.max(0, dias) : 0;
}

export function estaAtrasado(e: Emprestimo, hoje = hojeISO()): boolean {
  return e.devolvidoEm === null && diasAtraso(e, hoje) > 0;
}

/** Dias que o livro ficou (ou está) fora. */
export function diasFora(e: Emprestimo, hoje = hojeISO()): number {
  const dias = diferencaDias(e.emprestadoEm, e.devolvidoEm ?? hoje);
  return Number.isFinite(dias) ? Math.max(0, dias) : 0;
}

export type Resultado<T> = { ok: true; valor: T } | { ok: false; erro: string };

export function emprestar(
  acervo: Acervo,
  livroId: string,
  pessoa: string,
  prazoDias: number,
  hoje = hojeISO(),
  observacao = '',
): Resultado<Acervo> {
  const livro = acervo.livros.find((l) => l.id === livroId);
  if (!livro) return { ok: false, erro: 'Livro não encontrado.' };
  if (!pessoa.trim()) return { ok: false, erro: 'Pra quem você emprestou? Nome é obrigatório.' };
  if (!Number.isInteger(prazoDias) || prazoDias < 1 || prazoDias > 365) {
    return { ok: false, erro: 'Prazo deve ser de 1 a 365 dias.' };
  }
  const ativo = emprestimoAtivoDe(acervo.emprestimos, livroId);
  if (ativo) {
    return { ok: false, erro: `"${livro.titulo}" já está com ${ativo.pessoa} desde ${formatarData(ativo.emprestadoEm)}.` };
  }
  const emprestimo: Emprestimo = {
    id: novoId(),
    livroId,
    pessoa: pessoa.trim(),
    emprestadoEm: hoje,
    devolucaoPrevista: somarDias(hoje, prazoDias),
    devolvidoEm: null,
    observacao: observacao.trim(),
  };
  return { ok: true, valor: { ...acervo, emprestimos: [...acervo.emprestimos, emprestimo] } };
}

export function devolver(acervo: Acervo, emprestimoId: string, hoje = hojeISO()): Resultado<Acervo> {
  const alvo = acervo.emprestimos.find((e) => e.id === emprestimoId);
  if (!alvo) return { ok: false, erro: 'Empréstimo não encontrado.' };
  if (alvo.devolvidoEm !== null) return { ok: false, erro: 'Esse livro já foi devolvido.' };
  if (diferencaDias(alvo.emprestadoEm, hoje) < 0) {
    return { ok: false, erro: 'Devolução antes do empréstimo não existe.' };
  }
  return {
    ok: true,
    valor: {
      ...acervo,
      emprestimos: acervo.emprestimos.map((e) =>
        e.id === emprestimoId ? { ...e, devolvidoEm: hoje } : e,
      ),
    },
  };
}

export function renovar(acervo: Acervo, emprestimoId: string, diasExtras: number, hoje = hojeISO()): Resultado<Acervo> {
  const alvo = acervo.emprestimos.find((e) => e.id === emprestimoId);
  if (!alvo) return { ok: false, erro: 'Empréstimo não encontrado.' };
  if (alvo.devolvidoEm !== null) return { ok: false, erro: 'Livro já devolvido não renova.' };
  if (!Number.isInteger(diasExtras) || diasExtras < 1 || diasExtras > 180) {
    return { ok: false, erro: 'Renovação deve ser de 1 a 180 dias.' };
  }
  // Renova a partir do maior entre prazo atual e hoje (atrasado não ganha
  // prazo no passado).
  const base = diferencaDias(alvo.devolucaoPrevista, hoje) > 0 ? hoje : alvo.devolucaoPrevista;
  return {
    ok: true,
    valor: {
      ...acervo,
      emprestimos: acervo.emprestimos.map((e) =>
        e.id === emprestimoId ? { ...e, devolucaoPrevista: somarDias(base, diasExtras) } : e,
      ),
    },
  };
}

export function excluirLivro(acervo: Acervo, livroId: string): Resultado<Acervo> {
  if (estaEmprestado(acervo.emprestimos, livroId)) {
    return { ok: false, erro: 'Não dá pra excluir livro emprestado — registra a devolução primeiro.' };
  }
  return {
    ok: true,
    valor: {
      ...acervo,
      livros: acervo.livros.filter((l) => l.id !== livroId),
      emprestimos: acervo.emprestimos.filter((e) => e.livroId !== livroId),
    },
  };
}

// --- Busca, filtro, ordenação ---

export type FiltroSituacao = 'todos' | 'na-estante' | 'emprestados' | 'atrasados';
export type Ordenacao = 'titulo' | 'autor' | 'ano' | 'recentes';

export function normalizarTexto(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

export interface Filtros {
  busca: string;
  genero: string; // '' = todos
  status: StatusLeitura | '';
  situacao: FiltroSituacao;
  ordenacao: Ordenacao;
}

export function filtrarLivros(acervo: Acervo, filtros: Filtros, hoje = hojeISO()): Livro[] {
  const busca = normalizarTexto(filtros.busca);
  const resultado = acervo.livros.filter((l) => {
    if (busca && !normalizarTexto(`${l.titulo} ${l.autor} ${l.isbn}`).includes(busca)) return false;
    if (filtros.genero && l.genero !== filtros.genero) return false;
    if (filtros.status && l.status !== filtros.status) return false;
    const ativo = emprestimoAtivoDe(acervo.emprestimos, l.id);
    if (filtros.situacao === 'na-estante' && ativo) return false;
    if (filtros.situacao === 'emprestados' && !ativo) return false;
    if (filtros.situacao === 'atrasados' && !(ativo && estaAtrasado(ativo, hoje))) return false;
    return true;
  });
  const compararTexto = (a: string, b: string) => a.localeCompare(b, 'pt-BR');
  switch (filtros.ordenacao) {
    case 'autor':
      resultado.sort((a, b) => compararTexto(a.autor, b.autor) || compararTexto(a.titulo, b.titulo));
      break;
    case 'ano':
      resultado.sort((a, b) => (b.ano ?? -1) - (a.ano ?? -1) || compararTexto(a.titulo, b.titulo));
      break;
    case 'recentes':
      resultado.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
      break;
    default:
      resultado.sort((a, b) => compararTexto(a.titulo, b.titulo));
  }
  return resultado;
}

// --- Estatísticas ---

export interface Estatisticas {
  totalLivros: number;
  lidos: number;
  lendo: number;
  queroLer: number;
  paginasLidas: number;
  emprestadosAgora: number;
  atrasadosAgora: number;
  totalEmprestimos: number;
  notaMedia: number | null;
  generoMaisLido: string | null;
  pessoaComMaisLivros: string | null;
}

export function estatisticas(acervo: Acervo, hoje = hojeISO()): Estatisticas {
  const lidos = acervo.livros.filter((l) => l.status === 'lido');
  const ativos = acervo.emprestimos.filter((e) => e.devolvidoEm === null);
  const notas = lidos.map((l) => l.nota).filter((n): n is number => n != null);
  const porGenero = new Map<string, number>();
  for (const l of lidos) porGenero.set(l.genero, (porGenero.get(l.genero) ?? 0) + 1);
  const porPessoa = new Map<string, number>();
  for (const e of ativos) porPessoa.set(e.pessoa, (porPessoa.get(e.pessoa) ?? 0) + 1);
  const maior = (mapa: Map<string, number>): string | null => {
    let melhor: string | null = null;
    let qtd = 0;
    for (const [chave, valor] of mapa) {
      if (valor > qtd) { melhor = chave; qtd = valor; }
    }
    return melhor;
  };
  return {
    totalLivros: acervo.livros.length,
    lidos: lidos.length,
    lendo: acervo.livros.filter((l) => l.status === 'lendo').length,
    queroLer: acervo.livros.filter((l) => l.status === 'quero-ler').length,
    paginasLidas: lidos.reduce((soma, l) => soma + (l.paginas ?? 0), 0),
    emprestadosAgora: ativos.length,
    atrasadosAgora: ativos.filter((e) => estaAtrasado(e, hoje)).length,
    totalEmprestimos: acervo.emprestimos.length,
    notaMedia: notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null,
    generoMaisLido: maior(porGenero),
    pessoaComMaisLivros: maior(porPessoa),
  };
}

// --- Backup ---

export function exportarJSON(acervo: Acervo): string {
  return JSON.stringify(acervo, null, 2);
}

export function importarJSON(texto: string): Resultado<Acervo> {
  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch {
    return { ok: false, erro: 'Arquivo não é um JSON válido.' };
  }
  if (typeof dados !== 'object' || dados === null) {
    return { ok: false, erro: 'Backup em formato desconhecido.' };
  }
  const obj = dados as Partial<Acervo>;
  if (!Array.isArray(obj.livros) || !Array.isArray(obj.emprestimos)) {
    return { ok: false, erro: 'Backup sem listas de livros/empréstimos.' };
  }
  const livros: Livro[] = [];
  const idsLivros = new Set<string>();
  for (const bruto of obj.livros) {
    if (!bruto || typeof bruto !== 'object') {
      return { ok: false, erro: 'Livro inválido no backup (formato quebrado).' };
    }
    const brutoLivro = bruto as Partial<Livro>;
    if ((brutoLivro.ano !== undefined && brutoLivro.ano !== null && typeof brutoLivro.ano !== 'number') ||
        (brutoLivro.paginas !== undefined && brutoLivro.paginas !== null && typeof brutoLivro.paginas !== 'number') ||
        (brutoLivro.nota !== undefined && brutoLivro.nota !== null && typeof brutoLivro.nota !== 'number')) {
      return { ok: false, erro: 'Livro inválido no backup (ano/páginas/nota não são número).' };
    }
    const livro = criarLivro(brutoLivro);
    const erros = validarLivro(livro);
    if (erros.length) {
      return { ok: false, erro: `Livro inválido no backup (${livro.titulo || 'sem título'}): ${erros[0].mensagem}` };
    }
    if (idsLivros.has(livro.id)) {
      return { ok: false, erro: `Backup com livro duplicado (id ${livro.id}).` };
    }
    idsLivros.add(livro.id);
    livros.push(livro);
  }
  const emprestimos: Emprestimo[] = [];
  const idsEmprestimos = new Set<string>();
  const ativosPorLivro = new Set<string>();
  for (const bruto of obj.emprestimos as Emprestimo[]) {
    if (!bruto || typeof bruto !== 'object' || !idsLivros.has(bruto.livroId) ||
        typeof bruto.pessoa !== 'string' || !bruto.pessoa.trim()) {
      return { ok: false, erro: 'Empréstimo inválido no backup (livro ou pessoa faltando).' };
    }
    if (!dataISOValida(bruto.emprestadoEm) || !dataISOValida(bruto.devolucaoPrevista) ||
        (bruto.devolvidoEm !== null && bruto.devolvidoEm !== undefined && !dataISOValida(bruto.devolvidoEm))) {
      return { ok: false, erro: 'Empréstimo inválido no backup (data quebrada).' };
    }
    if (diferencaDias(bruto.emprestadoEm, bruto.devolucaoPrevista) < 0 ||
        (bruto.devolvidoEm && diferencaDias(bruto.emprestadoEm, bruto.devolvidoEm) < 0)) {
      return { ok: false, erro: 'Empréstimo inválido no backup (devolução antes do empréstimo).' };
    }
    const id = typeof bruto.id === 'string' && bruto.id ? bruto.id : novoId();
    if (idsEmprestimos.has(id)) {
      return { ok: false, erro: 'Backup com empréstimo duplicado.' };
    }
    idsEmprestimos.add(id);
    if (!bruto.devolvidoEm) {
      // Um livro não pode estar emprestado pra duas pessoas ao mesmo tempo.
      if (ativosPorLivro.has(bruto.livroId)) {
        return { ok: false, erro: 'Backup com o mesmo livro emprestado duas vezes.' };
      }
      ativosPorLivro.add(bruto.livroId);
    }
    emprestimos.push({
      id,
      livroId: bruto.livroId,
      pessoa: bruto.pessoa.trim(),
      emprestadoEm: bruto.emprestadoEm,
      devolucaoPrevista: bruto.devolucaoPrevista,
      devolvidoEm: bruto.devolvidoEm ?? null,
      observacao: typeof bruto.observacao === 'string' ? bruto.observacao : '',
    });
  }
  return { ok: true, valor: { versao: 1, livros, emprestimos } };
}

// --- Exemplos da primeira abertura (fictícios, dá pra apagar) ---

export function acervoExemplo(hoje = hojeISO()): Acervo {
  const livros = [
    criarLivro({ titulo: 'Dom Casmurro', autor: 'Machado de Assis', ano: 1899, genero: 'Romance', paginas: 256, status: 'lido', nota: 5, resenha: 'Traiu ou não traiu? Relendo pra decidir.' }, 0),
    criarLivro({ titulo: 'Grande Sertão: Veredas', autor: 'João Guimarães Rosa', ano: 1956, genero: 'Romance', paginas: 624, status: 'lendo' }, 1),
    criarLivro({ titulo: 'Capitães da Areia', autor: 'Jorge Amado', ano: 1937, genero: 'Romance', paginas: 280, status: 'lido', nota: 4 }, 2),
    criarLivro({ titulo: 'A Hora da Estrela', autor: 'Clarice Lispector', ano: 1977, genero: 'Romance', paginas: 88, status: 'quero-ler' }, 3),
    criarLivro({ titulo: 'Memórias Póstumas de Brás Cubas', autor: 'Machado de Assis', ano: 1881, genero: 'Romance', paginas: 368, status: 'lido', nota: 5 }, 4),
    criarLivro({ titulo: 'Vidas Secas', autor: 'Graciliano Ramos', ano: 1938, genero: 'Romance', paginas: 176, status: 'quero-ler' }, 5),
  ];
  const emprestimos: Emprestimo[] = [
    {
      id: novoId(), livroId: livros[2].id, pessoa: 'Caroline (exemplo)',
      emprestadoEm: somarDias(hoje, -10), devolucaoPrevista: somarDias(hoje, 4),
      devolvidoEm: null, observacao: 'Pediu pra ler nas férias',
    },
    {
      id: novoId(), livroId: livros[4].id, pessoa: 'Irmão (exemplo)',
      emprestadoEm: somarDias(hoje, -40), devolucaoPrevista: somarDias(hoje, -12),
      devolvidoEm: null, observacao: 'Já cobrei duas vezes',
    },
    {
      id: novoId(), livroId: livros[0].id, pessoa: 'Colega (exemplo)',
      emprestadoEm: somarDias(hoje, -60), devolucaoPrevista: somarDias(hoje, -46),
      devolvidoEm: somarDias(hoje, -50), observacao: '',
    },
  ];
  return { versao: 1, livros, emprestimos };
}
