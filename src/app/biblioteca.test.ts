import { describe, expect, it } from 'vitest';
import {
  Acervo, acervoExemplo, criarLivro, devolver, diasAtraso, diasFora,
  diferencaDias, emprestar, emprestimoAtivoDe, estaAtrasado, estatisticas,
  excluirLivro, exportarJSON, filtrarLivros, formatarData, hojeISO,
  importarJSON, isbn10Valido, isbn13Valido, isbnValido, normalizarTexto,
  renovar, somarDias, validarLivro,
} from './biblioteca';

const HOJE = '2026-12-18';

function acervoBase(): Acervo {
  return {
    versao: 1,
    livros: [
      criarLivro({ id: 'l1', titulo: 'Dom Casmurro', autor: 'Machado de Assis', ano: 1899, genero: 'Romance', paginas: 256, status: 'lido', nota: 5 }),
      criarLivro({ id: 'l2', titulo: 'Vidas Secas', autor: 'Graciliano Ramos', ano: 1938, genero: 'Romance', paginas: 176, status: 'quero-ler' }),
      criarLivro({ id: 'l3', titulo: 'Redes de Computadores', autor: 'Andrew Tanenbaum', ano: 2011, genero: 'Tecnologia', paginas: 600, status: 'lendo' }),
    ],
    emprestimos: [],
  };
}

describe('datas', () => {
  it('hojeISO formata com zeros', () => {
    expect(hojeISO(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
  it('somarDias cruza mês e ano', () => {
    expect(somarDias('2026-12-18', 14)).toBe('2027-01-01');
    expect(somarDias('2026-01-31', 1)).toBe('2026-02-01');
    expect(somarDias('2026-03-01', -1)).toBe('2026-02-28');
    expect(somarDias('2024-02-28', 1)).toBe('2024-02-29'); // bissexto
  });
  it('diferencaDias com sinal', () => {
    expect(diferencaDias('2026-12-01', '2026-12-18')).toBe(17);
    expect(diferencaDias('2026-12-18', '2026-12-01')).toBe(-17);
    expect(diferencaDias(HOJE, HOJE)).toBe(0);
  });
  it('formatarData', () => {
    expect(formatarData('2026-12-18')).toBe('18/12/2026');
    expect(formatarData(null)).toBe('—');
  });
});

describe('ISBN', () => {
  it('ISBN-13 válido com e sem hífen', () => {
    expect(isbn13Valido('978-85-359-0277-8')).toBe(true); // Dom Casmurro (Penguin)
    expect(isbn13Valido('9788535902778')).toBe(true);
    expect(isbn13Valido('978-0-13-468599-1')).toBe(true);
  });
  it('ISBN-13 com dígito errado falha', () => {
    expect(isbn13Valido('978-85-359-0277-9')).toBe(false);
    expect(isbn13Valido('978853590277')).toBe(false);
    expect(isbn13Valido('1234567890123')).toBe(false); // não começa 978/979
    expect(isbn13Valido('abcdefghijklm')).toBe(false);
  });
  it('ISBN-10 válido, inclusive com X', () => {
    expect(isbn10Valido('85-359-0277-5')).toBe(true);
    expect(isbn10Valido('0-8044-2957-X')).toBe(true);
    expect(isbn10Valido('85-359-0277-6')).toBe(false);
  });
  it('isbnValido aceita vazio (opcional) e rejeita lixo', () => {
    expect(isbnValido('')).toBe(true);
    expect(isbnValido('  ')).toBe(true);
    expect(isbnValido('978-85-359-0277-8')).toBe(true);
    expect(isbnValido('123')).toBe(false);
  });
});

describe('validarLivro', () => {
  it('livro bom passa', () => {
    expect(validarLivro({ titulo: 'X', autor: 'Y', ano: 2000, paginas: 100, status: 'lido', nota: 4 })).toEqual([]);
  });
  it('título e autor obrigatórios', () => {
    const erros = validarLivro({ titulo: ' ', autor: '' });
    expect(erros.map((e) => e.campo)).toEqual(expect.arrayContaining(['titulo', 'autor']));
  });
  it('ano, páginas e nota fora da faixa', () => {
    expect(validarLivro({ titulo: 'X', autor: 'Y', ano: 999 }).length).toBeGreaterThan(0);
    expect(validarLivro({ titulo: 'X', autor: 'Y', ano: 3000 }, 2026).length).toBeGreaterThan(0);
    expect(validarLivro({ titulo: 'X', autor: 'Y', paginas: 0 }).length).toBeGreaterThan(0);
    expect(validarLivro({ titulo: 'X', autor: 'Y', nota: 6 }).length).toBeGreaterThan(0);
    expect(validarLivro({ titulo: 'X', autor: 'Y', nota: -1 }).length).toBeGreaterThan(0);
  });
  it('ISBN inválido é apontado', () => {
    const erros = validarLivro({ titulo: 'X', autor: 'Y', isbn: '978-85-359-0277-9' });
    expect(erros[0].campo).toBe('isbn');
  });
});

describe('criarLivro', () => {
  it('preenche padrões e limpa espaços', () => {
    const l = criarLivro({ titulo: '  X ', autor: ' Y ' });
    expect(l.titulo).toBe('X');
    expect(l.genero).toBe('Outro');
    expect(l.status).toBe('quero-ler');
    expect(l.nota).toBeNull();
    expect(l.id).toBeTruthy();
  });
  it('nota só fica se status for lido', () => {
    expect(criarLivro({ titulo: 'X', autor: 'Y', status: 'lendo', nota: 5 }).nota).toBeNull();
    expect(criarLivro({ titulo: 'X', autor: 'Y', status: 'lido', nota: 5 }).nota).toBe(5);
  });
});

describe('empréstimos', () => {
  it('empresta e calcula a devolução prevista', () => {
    const r = emprestar(acervoBase(), 'l1', 'Caroline', 14, HOJE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const ativo = emprestimoAtivoDe(r.valor.emprestimos, 'l1');
    expect(ativo?.pessoa).toBe('Caroline');
    expect(ativo?.devolucaoPrevista).toBe('2027-01-01');
    expect(ativo?.devolvidoEm).toBeNull();
  });
  it('não empresta livro já emprestado', () => {
    const r1 = emprestar(acervoBase(), 'l1', 'Caroline', 14, HOJE);
    if (!r1.ok) throw new Error('setup');
    const r2 = emprestar(r1.valor, 'l1', 'Irmão', 14, HOJE);
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.erro).toContain('Caroline');
  });
  it('valida pessoa, prazo e livro', () => {
    expect(emprestar(acervoBase(), 'l1', '  ', 14, HOJE).ok).toBe(false);
    expect(emprestar(acervoBase(), 'l1', 'Ana', 0, HOJE).ok).toBe(false);
    expect(emprestar(acervoBase(), 'l1', 'Ana', 366, HOJE).ok).toBe(false);
    expect(emprestar(acervoBase(), 'l1', 'Ana', 1.5, HOJE).ok).toBe(false);
    expect(emprestar(acervoBase(), 'nao-existe', 'Ana', 14, HOJE).ok).toBe(false);
  });
  it('não altera o acervo original (imutável)', () => {
    const base = acervoBase();
    emprestar(base, 'l1', 'Ana', 14, HOJE);
    expect(base.emprestimos).toHaveLength(0);
  });
  it('devolve no prazo e com atraso', () => {
    const r = emprestar(acervoBase(), 'l1', 'Ana', 14, '2026-12-01');
    if (!r.ok) throw new Error('setup');
    const id = r.valor.emprestimos[0].id;
    const noPrazo = devolver(r.valor, id, '2026-12-15');
    expect(noPrazo.ok).toBe(true);
    if (noPrazo.ok) {
      const e = noPrazo.valor.emprestimos[0];
      expect(e.devolvidoEm).toBe('2026-12-15');
      expect(diasAtraso(e, HOJE)).toBe(0);
      expect(diasFora(e, HOJE)).toBe(14);
    }
    const atrasado = devolver(r.valor, id, HOJE);
    if (atrasado.ok) expect(diasAtraso(atrasado.valor.emprestimos[0], HOJE)).toBe(3);
  });
  it('devolver duas vezes ou inexistente falha', () => {
    const r = emprestar(acervoBase(), 'l1', 'Ana', 14, HOJE);
    if (!r.ok) throw new Error('setup');
    const id = r.valor.emprestimos[0].id;
    const d1 = devolver(r.valor, id, HOJE);
    if (!d1.ok) throw new Error('setup');
    expect(devolver(d1.valor, id, HOJE).ok).toBe(false);
    expect(devolver(d1.valor, 'nada', HOJE).ok).toBe(false);
  });
  it('depois de devolver, pode emprestar de novo', () => {
    const r = emprestar(acervoBase(), 'l1', 'Ana', 14, HOJE);
    if (!r.ok) throw new Error('setup');
    const d = devolver(r.valor, r.valor.emprestimos[0].id, HOJE);
    if (!d.ok) throw new Error('setup');
    expect(emprestar(d.valor, 'l1', 'Irmão', 7, HOJE).ok).toBe(true);
  });
  it('atraso só conta com livro fora', () => {
    const r = emprestar(acervoBase(), 'l1', 'Ana', 7, '2026-12-01');
    if (!r.ok) throw new Error('setup');
    const e = r.valor.emprestimos[0];
    expect(estaAtrasado(e, '2026-12-08')).toBe(false); // vence hoje
    expect(estaAtrasado(e, '2026-12-09')).toBe(true);
    expect(diasAtraso(e, HOJE)).toBe(10);
  });
  it('renova a partir do prazo (em dia) ou de hoje (atrasado)', () => {
    const r = emprestar(acervoBase(), 'l1', 'Ana', 14, '2026-12-01'); // vence 15/12
    if (!r.ok) throw new Error('setup');
    const id = r.valor.emprestimos[0].id;
    const emDia = renovar(r.valor, id, 14, '2026-12-10');
    if (emDia.ok) expect(emDia.valor.emprestimos[0].devolucaoPrevista).toBe('2026-12-29');
    const atrasado = renovar(r.valor, id, 14, HOJE); // já venceu dia 15
    if (atrasado.ok) expect(atrasado.valor.emprestimos[0].devolucaoPrevista).toBe('2027-01-01');
    expect(renovar(r.valor, id, 0, HOJE).ok).toBe(false);
    expect(renovar(r.valor, 'nada', 14, HOJE).ok).toBe(false);
  });
  it('excluir livro emprestado é barrado; devolvido exclui junto o histórico', () => {
    const r = emprestar(acervoBase(), 'l1', 'Ana', 14, HOJE);
    if (!r.ok) throw new Error('setup');
    expect(excluirLivro(r.valor, 'l1').ok).toBe(false);
    const d = devolver(r.valor, r.valor.emprestimos[0].id, HOJE);
    if (!d.ok) throw new Error('setup');
    const ex = excluirLivro(d.valor, 'l1');
    expect(ex.ok).toBe(true);
    if (ex.ok) {
      expect(ex.valor.livros).toHaveLength(2);
      expect(ex.valor.emprestimos).toHaveLength(0);
    }
  });
});

describe('busca e filtros', () => {
  const filtros = { busca: '', genero: '', status: '' as const, situacao: 'todos' as const, ordenacao: 'titulo' as const };
  it('busca ignora acento e caixa', () => {
    expect(normalizarTexto('  AÇÃO ')).toBe('acao');
    const r = filtrarLivros(acervoBase(), { ...filtros, busca: 'machado' }, HOJE);
    expect(r.map((l) => l.id)).toEqual(['l1']);
    const r2 = filtrarLivros(acervoBase(), { ...filtros, busca: 'GRACILIANO' }, HOJE);
    expect(r2.map((l) => l.id)).toEqual(['l2']);
  });
  it('filtra por gênero e status', () => {
    expect(filtrarLivros(acervoBase(), { ...filtros, genero: 'Tecnologia' }, HOJE)).toHaveLength(1);
    expect(filtrarLivros(acervoBase(), { ...filtros, status: 'lido' }, HOJE)).toHaveLength(1);
  });
  it('filtra por situação (emprestado/atrasado/estante)', () => {
    const r = emprestar(acervoBase(), 'l1', 'Ana', 7, '2026-12-01');
    if (!r.ok) throw new Error('setup');
    expect(filtrarLivros(r.valor, { ...filtros, situacao: 'emprestados' }, HOJE).map((l) => l.id)).toEqual(['l1']);
    expect(filtrarLivros(r.valor, { ...filtros, situacao: 'atrasados' }, HOJE).map((l) => l.id)).toEqual(['l1']);
    expect(filtrarLivros(r.valor, { ...filtros, situacao: 'na-estante' }, HOJE)).toHaveLength(2);
  });
  it('ordena por título, autor e ano', () => {
    const porTitulo = filtrarLivros(acervoBase(), filtros, HOJE).map((l) => l.titulo);
    expect(porTitulo).toEqual(['Dom Casmurro', 'Redes de Computadores', 'Vidas Secas']);
    const porAno = filtrarLivros(acervoBase(), { ...filtros, ordenacao: 'ano' }, HOJE).map((l) => l.ano);
    expect(porAno).toEqual([2011, 1938, 1899]);
    const porAutor = filtrarLivros(acervoBase(), { ...filtros, ordenacao: 'autor' }, HOJE).map((l) => l.autor);
    expect(porAutor[0]).toBe('Andrew Tanenbaum');
  });
});

describe('estatísticas', () => {
  it('conta tudo certo com empréstimo atrasado', () => {
    const r = emprestar(acervoBase(), 'l1', 'Ana', 7, '2026-12-01');
    if (!r.ok) throw new Error('setup');
    const s = estatisticas(r.valor, HOJE);
    expect(s.totalLivros).toBe(3);
    expect(s.lidos).toBe(1);
    expect(s.lendo).toBe(1);
    expect(s.queroLer).toBe(1);
    expect(s.paginasLidas).toBe(256);
    expect(s.emprestadosAgora).toBe(1);
    expect(s.atrasadosAgora).toBe(1);
    expect(s.notaMedia).toBe(5);
    expect(s.generoMaisLido).toBe('Romance');
    expect(s.pessoaComMaisLivros).toBe('Ana');
  });
  it('acervo vazio não quebra', () => {
    const s = estatisticas({ versao: 1, livros: [], emprestimos: [] }, HOJE);
    expect(s.totalLivros).toBe(0);
    expect(s.notaMedia).toBeNull();
    expect(s.generoMaisLido).toBeNull();
  });
});

describe('backup JSON', () => {
  it('exporta e importa de volta igual', () => {
    const original = acervoExemplo(HOJE);
    const r = importarJSON(exportarJSON(original));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.valor.livros).toHaveLength(original.livros.length);
      expect(r.valor.emprestimos).toHaveLength(original.emprestimos.length);
      expect(r.valor.livros[0].titulo).toBe(original.livros[0].titulo);
    }
  });
  it('rejeita JSON quebrado e formato errado', () => {
    expect(importarJSON('{quebrado').ok).toBe(false);
    expect(importarJSON('42').ok).toBe(false);
    expect(importarJSON('{"livros":[]}').ok).toBe(false);
    expect(importarJSON('{"livros":[{"titulo":"","autor":""}],"emprestimos":[]}').ok).toBe(false);
  });
  it('rejeita empréstimo apontando pra livro inexistente', () => {
    const texto = JSON.stringify({
      versao: 1, livros: [],
      emprestimos: [{ id: 'e1', livroId: 'fantasma', pessoa: 'Ana', emprestadoEm: HOJE, devolucaoPrevista: HOJE, devolvidoEm: null, observacao: '' }],
    });
    expect(importarJSON(texto).ok).toBe(false);
  });
});

describe('acervo de exemplo', () => {
  it('vem com livros, um empréstimo em dia, um atrasado e uma devolução', () => {
    const ex = acervoExemplo(HOJE);
    expect(ex.livros.length).toBeGreaterThanOrEqual(5);
    const s = estatisticas(ex, HOJE);
    expect(s.emprestadosAgora).toBe(2);
    expect(s.atrasadosAgora).toBe(1);
    expect(ex.emprestimos.filter((e) => e.devolvidoEm !== null)).toHaveLength(1);
  });
});

describe('regressões QA 18/12 (backup quebrado não crasha nem entra)', () => {
  const livroOk = { id: '1', titulo: 'X', autor: 'Y' };
  it('pessoa/título com tipo errado vira erro, não exceção', () => {
    expect(importarJSON(JSON.stringify({ livros: [livroOk], emprestimos: [
      { id: 'e1', livroId: '1', pessoa: 123, emprestadoEm: '2026-01-01', devolucaoPrevista: '2026-01-15', devolvidoEm: null },
    ] })).ok).toBe(false);
    expect(importarJSON(JSON.stringify({ livros: [{ id: '1', titulo: 123, autor: 'Y' }], emprestimos: [] })).ok).toBe(false);
  });
  it('ano/páginas texto e NaN são recusados', () => {
    expect(importarJSON(JSON.stringify({ livros: [{ ...livroOk, ano: 'abc' }], emprestimos: [] })).ok).toBe(false);
    expect(validarLivro({ titulo: 'X', autor: 'Y', ano: Number.NaN, paginas: Number.NaN, nota: Number.NaN }).length).toBe(3);
  });
  it('datas lixo, duplicados e livro emprestado 2x são recusados', () => {
    const emp = { id: 'e1', livroId: '1', pessoa: 'Ana', emprestadoEm: 'banana', devolucaoPrevista: 'ontem', devolvidoEm: null };
    expect(importarJSON(JSON.stringify({ livros: [livroOk], emprestimos: [emp] })).ok).toBe(false);
    expect(importarJSON(JSON.stringify({ livros: [livroOk, livroOk], emprestimos: [] })).ok).toBe(false);
    const ativo = { ...emp, emprestadoEm: '2026-01-01', devolucaoPrevista: '2026-01-15' };
    expect(importarJSON(JSON.stringify({ livros: [livroOk], emprestimos: [ativo, { ...ativo, id: 'e2', pessoa: 'Bia' }] })).ok).toBe(false);
    expect(importarJSON(JSON.stringify({ livros: [livroOk], emprestimos: [
      { ...ativo, devolucaoPrevista: '2025-12-31' },
    ] })).ok).toBe(false);
  });
  it('formatarData de lixo não inventa data', () => {
    expect(formatarData('banana')).toBe('—');
    expect(formatarData('2026-02-31')).toBe('—');
  });
});
