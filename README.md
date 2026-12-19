# Biblioteca Pessoal e Controle de Empréstimos — O Fichário

Catálogo da sua biblioteca com **ficha de empréstimo de verdade**: quem pegou,
quando sai, quando volta e quem tá atrasado (carimbo vermelho na ficha e aviso no
topo). Fiz em **Angular 20 + TypeScript** (standalone, signals, zoneless), com
conta e dados no servidor (banco em Blob privado, sincronizando entre aparelhos)
e backup JSON exportável.

A identidade visual é de **ficha de biblioteca antiga**: papel creme pautado,
tinta azul-marinho, placa de madeira, lombadas coloridas e carimbos gastos de
EMPRÉSTADO / DEVOLVIDO / ATRASADO.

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

Na primeira abertura vêm 6 clássicos brasileiros de exemplo, com um empréstimo em
dia, um atrasado e uma devolução registrada. Pode apagar sem dó (botão "Apagar
tudo" no rodapé, ou exclui ficha por ficha).

## O que dá pra fazer

- **Catalogar**: título, autor, gênero, ano, páginas, ISBN (validado pelo dígito
  verificador ISBN-13/ISBN-10), status de leitura (quero ler / lendo / lido),
  nota 0–5 e resenha curta.
- **Emprestar**: pessoa + prazo em dias + observação. Livro já emprestado **não**
  pode ser emprestado de novo, e livro emprestado não pode ser excluído sem
  registrar a devolução.
- **Devolver e renovar**: a devolução carimba a data e diz se voltou no prazo ou
  quantos dias tarde. A renovação soma 14 dias (se já atrasou, conta de hoje —
  prazo no passado não vale).
- **Achar rápido**: busca sem acento/caixa, filtro por gênero, leitura e situação
  (estante/emprestado/atrasado), ordenação por título/autor/ano.
- **Resumo no topo**: total, lidos, páginas lidas, emprestados, atrasados e nota
  média.
- **Backup**: exportar/importar JSON com validação (backup quebrado ou empréstimo
  apontando pra livro inexistente é recusado).

## Arquitetura

A regra de negócio mora em `src/app/biblioteca.ts`: funções puras e imutáveis
(`emprestar`, `devolver`, `renovar`, `filtrarLivros`, `estatisticas`, validação
de ISBN…), sem Angular e sem `localStorage`. O componente (`app.component.ts`) só
segura os signals, persiste na conta via `effect` (API do banco, com debounce) e
renderiza. Assim dá pra testar a lógica sem subir o framework.

## Como testar

```bash
npm test           # 34 testes (Vitest)
npm run build      # build de produção tem que fechar limpo
```

Cobertura: datas (virada de mês/ano, bissexto), ISBN-13/10 válido e inválido,
validação de livro, empréstimo (prazo, duplicado, validações, imutabilidade),
devolução no prazo/atrasada/duplicada, renovação em dia e atrasada, exclusão
barrada com livro fora, busca sem acento, filtros, ordenações, estatísticas,
backup ida-e-volta e rejeição de backup inválido, acervo de exemplo.

## Limites honestos

- Sem capa automática nem consulta de ISBN online. O backup JSON continua valendo
  como cópia extra.
- Um exemplar por ficha: dois exemplares do mesmo livro = duas fichas.

## Conta e isolamento por leitor

- **Criar conta / entrar** (nome, e-mail, senha) na "ficha de leitor", na mesma
  identidade de papel pautado e carimbo. Sem login, a estante não abre.
- Senha **nunca em texto puro**: hash scrypt com salt por conta no servidor;
  sessão em cookie HttpOnly, 7 dias; erro de login genérico.
- **Cada conta vê só a própria biblioteca**: livros e empréstimos ficam no banco,
  isolados por conta e sincronizados entre aparelhos. Conta nova começa com os
  clássicos de exemplo, e os dados legados deste aparelho migram na primeira
  entrada com o mesmo e-mail.
- Testes em `src/app/auth.test.ts` e `src/app/banco.test.ts`.

## Banco de dados (gratuito) e sincronização

Conta, sessão e dados por conta moram no servidor, num documento JSON em **Vercel
Blob privado** (mesmo padrão do mini-SIEM/encurtador/uptime): senha só como hash
scrypt com salt, sessão em cookie HttpOnly (no banco fica só o hash do token, 7
dias), escrita condicional por ETag com retry em conflito. É isso que sincroniza
entre celular e PC. O `localStorage` só guarda preferência/rascunho e, na
primeira entrada com o mesmo e-mail, os dados legados deste aparelho migram pro
banco (as chaves antigas são apagadas). Sem `BLOB_READ_WRITE_TOKEN` (dev local),
o banco cai pra arquivo em `/tmp` e o `GET /api/saude` avisa
(`armazenamento`/`persistente`). Limite honesto: Blob não é Postgres — é um
documento por projeto, ótimo pra escala de portfólio. Sem recuperação de senha
por e-mail.
