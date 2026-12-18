import { Component, computed, effect, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  Acervo, CORES_LOMBADA, Emprestimo, FiltroSituacao, GENEROS, Livro,
  Ordenacao, StatusLeitura, acervoExemplo, criarLivro, devolver, diasAtraso,
  diasFora, emprestar, emprestimoAtivoDe, estaAtrasado, estatisticas,
  excluirLivro, exportarJSON, filtrarLivros, formatarData, hojeISO,
  importarJSON, renovar, validarLivro,
} from './biblioteca';
import {
  UsuarioPublico, agendarSalvarDados, buscarDados, cadastrarConta,
  coletarDadosLegados, entrarNaConta, flushSalvarDados, sairDaConta,
  usuarioDaSessao,
} from './auth';

// Chaves legadas (pré-banco) só pra migrar os dados deste aparelho
// pro banco na primeira entrada; depois, estante/empréstimos moram
// no servidor, isolados por conta e sincronizados entre aparelhos.
const CHAVE_BASE_LEGADA = 'fichario-biblioteca-v1';
const CHAVE_USUARIOS_LEGADA = 'fichario-biblioteca:usuarios:v1';
const CHAVE_SESSAO_LEGADA = 'fichario-biblioteca:sessao:v1';

interface FormLivro {
  titulo: string; autor: string; ano: number | null; genero: string;
  isbn: string; paginas: number | null; status: StatusLeitura;
  nota: number | null; resenha: string;
}

const formVazio = (): FormLivro => ({
  titulo: '', autor: '', ano: null, genero: 'Romance', isbn: '',
  paginas: null, status: 'quero-ler', nota: null, resenha: '',
});

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent {
  readonly generos = GENEROS;
  // Signal + relógio: app aberto virando a meia-noite não congela no ontem.
  readonly hoje = signal(hojeISO());
  readonly formatarData = formatarData;
  readonly diasAtraso = diasAtraso;
  readonly diasFora = diasFora;

  // Conta no servidor: sem login, só a ficha de acesso aparece.
  usuario = signal<UsuarioPublico | null>(null);
  verificandoSessao = signal(true);
  // De quem é o acervo na tela — impede salvar a estante de uma conta
  // por cima da chave da outra na troca de login.
  private carregadoPara = signal<string | null>(null);
  modoAuth = signal<'entrar' | 'criar'>('entrar');
  authNome = signal('');
  authEmail = signal('');
  authSenha = signal('');
  authConfirmacao = signal('');
  authErros = signal<string[]>([]);
  authOcupado = signal(false);

  acervo = signal<Acervo>(acervoExemplo());
  aba = signal<'estante' | 'emprestimos' | 'novo'>('estante');
  mensagem = signal<{ texto: string; erro: boolean } | null>(null);

  busca = signal('');
  filtroGenero = signal('');
  filtroStatus = signal<StatusLeitura | ''>('');
  filtroSituacao = signal<FiltroSituacao>('todos');
  ordenacao = signal<Ordenacao>('titulo');

  form = signal<FormLivro>(formVazio());
  editandoId = signal<string | null>(null);

  emprestandoLivroId = signal<string | null>(null);
  pessoaEmprestimo = signal('');
  prazoEmprestimo = signal(14);
  observacaoEmprestimo = signal('');

  stats = computed(() => estatisticas(this.acervo(), this.hoje()));
  livrosVisiveis = computed(() =>
    filtrarLivros(this.acervo(), {
      busca: this.busca(),
      genero: this.filtroGenero(),
      status: this.filtroStatus(),
      situacao: this.filtroSituacao(),
      ordenacao: this.ordenacao(),
    }, this.hoje()),
  );
  emprestimosAtivos = computed(() =>
    this.acervo().emprestimos
      .filter((e) => e.devolvidoEm === null)
      .sort((a, b) => a.devolucaoPrevista.localeCompare(b.devolucaoPrevista)),
  );
  emprestimosEncerrados = computed(() =>
    this.acervo().emprestimos
      .filter((e) => e.devolvidoEm !== null)
      .sort((a, b) => (b.devolvidoEm ?? '').localeCompare(a.devolvidoEm ?? '')),
  );
  atrasados = computed(() =>
    this.emprestimosAtivos().filter((e) => estaAtrasado(e, this.hoje())),
  );

  constructor() {
    setInterval(() => this.hoje.set(hojeISO()), 60_000);
    // Sessão ainda válida? Abre direto a estante daquela conta.
    void usuarioDaSessao()
      .then(async (atual) => {
        if (atual) {
          await this.abrirEstante(atual);
          this.usuario.set(atual);
        }
      })
      .finally(() => this.verificandoSessao.set(false));
    // Toda mudança salva no banco (debounce) — sincroniza entre aparelhos.
    effect(() => {
      const dono = this.usuario();
      if (!dono || this.carregadoPara() !== dono.id) return;
      agendarSalvarDados(JSON.parse(exportarJSON(this.acervo())) as unknown);
    });
  }

  /** Carrega a estante da conta do banco (legado deste aparelho migra). */
  private async abrirEstante(usuario: UsuarioPublico): Promise<void> {
    const legado = coletarDadosLegados(
      localStorage, CHAVE_USUARIOS_LEGADA, CHAVE_SESSAO_LEGADA,
      CHAVE_BASE_LEGADA, usuario.email,
    );
    let acervo: Acervo | null = null;
    try {
      const remoto = await buscarDados<unknown>();
      if (remoto) {
        const resultado = importarJSON(JSON.stringify(remoto));
        if (resultado.ok) acervo = resultado.valor;
      }
      if (!acervo && legado) {
        const resultado = importarJSON(legado);
        if (resultado.ok) acervo = resultado.valor;
      }
    } catch {
      if (legado) {
        const resultado = importarJSON(legado);
        if (resultado.ok) acervo = resultado.valor;
      }
    }
    this.acervo.set(acervo ?? acervoExemplo());
    this.carregadoPara.set(usuario.id);
  }

  // --- Conta: criar / entrar / sair ---

  trocarModoAuth(modo: 'entrar' | 'criar'): void {
    this.modoAuth.set(modo);
    this.authErros.set([]);
  }

  async enviarAuth(): Promise<void> {
    this.authOcupado.set(true);
    this.authErros.set([]);
    try {
      const resultado = this.modoAuth() === 'criar'
        ? await cadastrarConta({
            nome: this.authNome(),
            email: this.authEmail(),
            senha: this.authSenha(),
            confirmacao: this.authConfirmacao(),
          })
        : await entrarNaConta(this.authEmail(), this.authSenha());
      if (!resultado.ok) {
        this.authErros.set(resultado.erros);
        return;
      }
      this.authSenha.set('');
      this.authConfirmacao.set('');
      // Abre SÓ a estante desta conta (conta nova: exemplos).
      await this.abrirEstante(resultado.usuario);
      this.usuario.set(resultado.usuario);
      this.aba.set('estante');
      this.avisar(`Bem-vindo(a) ao teu fichário, ${resultado.usuario.nome}!`);
    } catch {
      this.authErros.set(['Deu ruim ao processar. Tenta de novo.']);
    } finally {
      this.authOcupado.set(false);
    }
  }

  async sair(): Promise<void> {
    try { await flushSalvarDados(); } catch { /* sai mesmo assim */ }
    await sairDaConta();
    this.usuario.set(null);
    this.carregadoPara.set(null);
    this.modoAuth.set('entrar');
    this.mensagem.set(null);
  }

  livroPorId(id: string): Livro | undefined {
    return this.acervo().livros.find((l) => l.id === id);
  }

  emprestimoAtivo(livroId: string): Emprestimo | null {
    return emprestimoAtivoDe(this.acervo().emprestimos, livroId);
  }

  estaAtrasado(e: Emprestimo): boolean {
    return estaAtrasado(e, this.hoje());
  }

  rotuloStatus(status: StatusLeitura): string {
    return { 'quero-ler': 'Quero ler', lendo: 'Lendo', lido: 'Lido' }[status];
  }

  estrelas(nota: number | null): string {
    if (nota == null || !Number.isFinite(nota)) return '';
    const cheias = Math.min(5, Math.max(0, Math.round(nota)));
    return '★'.repeat(cheias) + '☆'.repeat(5 - cheias);
  }

  atualizarForm<K extends keyof FormLivro>(campo: K, valor: FormLivro[K]): void {
    this.form.update((atual) => ({ ...atual, [campo]: valor }));
  }

  private avisar(texto: string, erro = false): void {
    this.mensagem.set({ texto, erro });
  }

  // --- Livro: criar/editar/excluir ---

  salvarLivro(): void {
    const dados = this.form();
    const erros = validarLivro(dados);
    if (erros.length) {
      this.avisar(erros.map((e) => e.mensagem).join(' '), true);
      return;
    }
    const acervo = this.acervo();
    const isbnRepetido = dados.isbn.trim() !== '' &&
      acervo.livros.some((l) => l.id !== this.editandoId() &&
        l.isbn.replace(/[-\s]/g, '') === dados.isbn.replace(/[-\s]/g, ''));
    if (isbnRepetido) {
      this.avisar('Já existe um livro com esse ISBN na estante.', true);
      return;
    }
    if (this.editandoId()) {
      const id = this.editandoId()!;
      const atual = this.livroPorId(id);
      if (!atual) return;
      const atualizado = criarLivro({ ...atual, ...dados, id, criadoEm: atual.criadoEm, corLombada: atual.corLombada });
      this.acervo.set({
        ...acervo,
        livros: acervo.livros.map((l) => (l.id === id ? atualizado : l)),
      });
      this.avisar(`Ficha de "${atualizado.titulo}" atualizada.`);
    } else {
      const novo = criarLivro(dados, acervo.livros.length);
      this.acervo.set({ ...acervo, livros: [...acervo.livros, novo] });
      this.avisar(`"${novo.titulo}" entrou pra estante.`);
    }
    this.form.set(formVazio());
    this.editandoId.set(null);
    this.aba.set('estante');
  }

  editarLivro(livro: Livro): void {
    this.editandoId.set(livro.id);
    this.form.set({
      titulo: livro.titulo, autor: livro.autor, ano: livro.ano,
      genero: livro.genero, isbn: livro.isbn, paginas: livro.paginas,
      status: livro.status, nota: livro.nota, resenha: livro.resenha,
    });
    this.aba.set('novo');
  }

  cancelarEdicao(): void {
    this.editandoId.set(null);
    this.form.set(formVazio());
    this.aba.set('estante');
  }

  excluir(livro: Livro): void {
    if (!confirm(`Tirar "${livro.titulo}" da estante de vez?`)) return;
    const resultado = excluirLivro(this.acervo(), livro.id);
    if (!resultado.ok) {
      this.avisar(resultado.erro, true);
      return;
    }
    this.acervo.set(resultado.valor);
    this.avisar(`"${livro.titulo}" saiu do fichário.`);
  }

  trocarStatus(livro: Livro, status: StatusLeitura): void {
    const acervo = this.acervo();
    this.acervo.set({
      ...acervo,
      livros: acervo.livros.map((l) =>
        l.id === livro.id
          ? { ...l, status, nota: status === 'lido' ? l.nota : null }
          : l,
      ),
    });
  }

  // --- Empréstimos ---

  abrirEmprestimo(livro: Livro): void {
    this.emprestandoLivroId.set(livro.id);
    this.pessoaEmprestimo.set('');
    this.prazoEmprestimo.set(14);
    this.observacaoEmprestimo.set('');
  }

  confirmarEmprestimo(): void {
    const livroId = this.emprestandoLivroId();
    if (!livroId) return;
    const resultado = emprestar(
      this.acervo(), livroId, this.pessoaEmprestimo(),
      Number(this.prazoEmprestimo()), this.hoje(), this.observacaoEmprestimo(),
    );
    if (!resultado.ok) {
      this.avisar(resultado.erro, true);
      return;
    }
    this.acervo.set(resultado.valor);
    this.emprestandoLivroId.set(null);
    const livro = this.livroPorId(livroId);
    this.avisar(`"${livro?.titulo}" emprestado pra ${this.pessoaEmprestimo().trim()}. Carimbo na ficha!`);
  }

  registrarDevolucao(emprestimo: Emprestimo): void {
    const resultado = devolver(this.acervo(), emprestimo.id, this.hoje());
    if (!resultado.ok) {
      this.avisar(resultado.erro, true);
      return;
    }
    this.acervo.set(resultado.valor);
    const livro = this.livroPorId(emprestimo.livroId);
    const atraso = diasAtraso(emprestimo, this.hoje());
    this.avisar(
      atraso > 0
        ? `"${livro?.titulo}" voltou com ${atraso} dia(s) de atraso. Antes tarde…`
        : `"${livro?.titulo}" devolvido no prazo. Carimbo verde!`,
    );
  }

  renovarPrazo(emprestimo: Emprestimo): void {
    const resultado = renovar(this.acervo(), emprestimo.id, 14, this.hoje());
    if (!resultado.ok) {
      this.avisar(resultado.erro, true);
      return;
    }
    this.acervo.set(resultado.valor);
    this.avisar('Prazo renovado por mais 14 dias.');
  }

  // --- Backup ---

  exportar(): void {
    const blob = new Blob([exportarJSON(this.acervo())], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fichario-backup-${this.hoje()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    this.avisar('Backup baixado. Guarda esse arquivo com carinho.');
  }

  importar(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    const arquivo = input.files?.[0];
    if (!arquivo) return;
    if (arquivo.size > 5 * 1024 * 1024) {
      this.avisar('Backup grande demais (máx. 5 MB).', true);
      input.value = '';
      return;
    }
    arquivo.text().then((texto) => {
      const resultado = importarJSON(texto);
      if (!resultado.ok) {
        this.avisar(resultado.erro, true);
        return;
      }
      if (!confirm('Importar substitui o acervo atual pelo do backup. Continuar?')) return;
      this.acervo.set(resultado.valor);
      this.avisar(`Backup importado: ${resultado.valor.livros.length} livro(s).`);
    }).catch(() => this.avisar('Não consegui ler esse arquivo.', true));
    input.value = '';
  }

  apagarTudo(): void {
    if (!confirm('Apagar TODOS os livros e empréstimos? Faz backup antes se tiver dúvida.')) return;
    this.acervo.set({ versao: 1, livros: [], emprestimos: [] });
    this.avisar('Fichário zerado. Estante vazia, começo novo.');
  }

  readonly cores = CORES_LOMBADA;
}
