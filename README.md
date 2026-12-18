# Biblioteca Pessoal e Controle de Empréstimos — O Fichário

Catálogo da sua biblioteca com **ficha de empréstimo de verdade**: quem
pegou, quando sai, quando volta, quem tá atrasado (carimbo vermelho na
ficha e aviso no topo). Feito em **Angular 20 + TypeScript** (standalone,
signals, zoneless), sem backend — os dados ficam no `localStorage` do
navegador, com exportação/importação de backup JSON.

A identidade visual é de **ficha de biblioteca antiga**: papel creme
pautado, tinta azul-marinho, placa de madeira, lombadas coloridas e
carimbos gastos de EMPRÉSTADO / DEVOLVIDO / ATRASADO.

## Como rodar

Pré-requisito: Node.js 20+.

```bash
npm install
npm start          # http://localhost:4200
```

Build de produção:

```bash
npm run build      # gera dist/biblioteca-pessoal-emprestimos/browser
```

Na primeira abertura vêm 6 clássicos brasileiros de exemplo, com um
empréstimo em dia, um atrasado e uma devolução registrada — apaga sem dó
(botão "Apagar tudo" no rodapé, ou exclui ficha por ficha).

## O que dá pra fazer

- **Catalogar**: título, autor, gênero, ano, páginas, ISBN (validado pelo
  dígito verificador ISBN-13/ISBN-10), status de leitura (quero ler /
  lendo / lido), nota 0–5 e resenha curta
- **Emprestar**: pessoa + prazo em dias + observação. Livro já emprestado
  **não** pode ser emprestado de novo; livro emprestado não pode ser
  excluído sem registrar a devolução
- **Devolver e renovar**: devolução carimba a data e diz se voltou no
  prazo ou quantos dias tarde; renovação soma 14 dias (se já atrasou,
  conta de hoje — prazo no passado não vale)
- **Achar rápido**: busca sem acento/caixa, filtro por gênero, leitura e
  situação (estante/emprestado/atrasado), ordenação por título/autor/ano
- **Resumo no topo**: total, lidos, páginas lidas, emprestados, atrasados
  e nota média
- **Backup**: exportar/importar JSON com validação (backup quebrado ou
  empréstimo apontando pra livro inexistente é recusado)

## Arquitetura

A regra de negócio mora em `src/app/biblioteca.ts`: funções puras e
imutáveis (`emprestar`, `devolver`, `renovar`, `filtrarLivros`,
`estatisticas`, validação de ISBN…), sem Angular e sem `localStorage`.
O componente (`app.component.ts`) só segura signals, persiste no
`localStorage` via `effect` e renderiza. Isso deixa a lógica testável
sem subir o framework.

## Como testar

```bash
npm test           # 34 testes (Vitest)
npm run build      # build de produção tem que fechar limpo
```

Cobertura: datas (virada de mês/ano, bissexto), ISBN-13/10 válido e
inválido, validação de livro, empréstimo (prazo, duplicado, validações,
imutabilidade), devolução no prazo/atrasada/duplicada, renovação em dia e
atrasada, exclusão barrada com livro fora, busca sem acento, filtros,
ordenações, estatísticas, backup ida-e-volta e rejeição de backup
inválido, acervo de exemplo.

## Limites honestos

- Dados **só neste navegador**: limpar dados do site apaga tudo — usa o
  backup JSON
- Sem conta, sem sincronização entre aparelhos, sem capa automática nem
  consulta de ISBN online
- Um exemplar por ficha: dois exemplares do mesmo livro = duas fichas

## Conta e isolamento por leitor

- **Criar conta / entrar** (nome, e-mail, senha) na "ficha de leitor",
  na mesma identidade de papel pautado e carimbo. Sem login, a estante
  não abre.
- Senha **nunca em texto puro**: PBKDF2-HMAC-SHA256 via WebCrypto, salt
  aleatório por conta, 120 mil iterações; sessão com token aleatório e
  expiração de 7 dias; erro de login genérico.
- **Cada conta vê só a própria biblioteca**: livros e empréstimos ficam
  numa chave de `localStorage` por usuário (`...:u:<id>`). Conta nova
  começa com os clássicos de exemplo; exportar/importar backup continua
  valendo só pra conta logada.
- Testes de auth/isolamento em `src/app/auth.test.ts` (cadastro,
  duplicado, senha errada, expiração, hash sem texto puro, isolamento).

### Limites honestos da conta local

É conta **local, sem servidor**: isola contas neste navegador, não é
autenticação de produção. Quem tem acesso ao aparelho/DevTools lê o
`localStorage` (os dados não são criptografados; o hash protege a senha,
não os dados), não há recuperação de senha nem sincronização entre
aparelhos, e dados salvos antes das contas (chave antiga, sem dono) não
são migrados. Produção de verdade pediria backend com sessões no servidor.
