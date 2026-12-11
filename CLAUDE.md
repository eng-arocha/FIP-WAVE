@AGENTS.md

# Regras Permanentes do Projeto FIP-WAVE

## REGRA 1 — Migrations SQL
Sempre que criar um arquivo `.sql` de migration:
1. Executar `git add → commit → push` imediatamente
2. Colar o conteúdo SQL completo no chat em bloco de código para o usuário copiar e colar no Supabase SQL Editor — SEMPRE, SEM EXCEÇÃO

Formato obrigatório ao entregar uma migration:

```
✅ Migration criada e enviada para o GitHub.
Cole no Supabase SQL Editor:

```sql
-- conteúdo completo aqui
```
```

## REGRA 2 — Qualquer arquivo novo
Sempre que criar qualquer arquivo novo (`.ts`, `.tsx`, `.sql`, `.json`, etc.):
- Executar `git add → commit → push` imediatamente após criar/editar
- Não esperar o usuário pedir

## REGRA 3 — Nunca misturar projetos
Este projeto é APP-GESTAO-CONTRATO (FIP-WAVE).
NUNCA misturar com APP-GESTAO-OBRAS ou qualquer outro projeto.

## REGRA 4 — Deploy automático (default)
**Por padrão**, sempre que completar um conjunto coeso de alterações em estado estável, executar automaticamente:
1. `git checkout main`
2. `git pull origin main`
3. `git merge <branch-dev> --no-ff -m "<mensagem descrevendo o escopo>"`
4. `git push -u origin main`
5. Voltar para a branch de desenvolvimento
6. Informar o usuário do que foi deployado e onde (commit hash + resumo)

**NÃO fazer deploy automático quando:**
- Há código incompleto (WIP) que ainda precisa ser validado pelo usuário
- O build está quebrado ou há erros conhecidos
- O usuário pediu explicitamente para esperar
- A alteração é puramente experimental / prova de conceito
- Há migration pendente que o usuário ainda não rodou no Supabase e o código dependente não é resiliente

**Considerar "estado estável" quando:**
- Todos os commits locais da dev branch foram pushados
- O build do Next.js passaria (sem erros TS óbvios, sem imports quebrados)
- A feature ou fix está completo e testável em isolamento
- Migration nova, se houver, é idempotente e o código é resiliente à sua ausência

Branch de desenvolvimento: a branch designada da tarefa em curso (varia por task).
Deploy vai para: `main` → Vercel `fip-wave.vercel.app`

## REGRA 5 — Deploy SEMPRE direto em produção (main)
O usuário **sempre avalia em produção (main)** — nunca no preview do Vercel.

- **Nunca** parar na branch de desenvolvimento esperando validação em preview
- **Nunca** aguardar aprovação de PR pra subir: o merge em `main` é o caminho padrão
- Ao concluir qualquer alteração em estado estável, executar a REGRA 4 na mesma
  resposta — commitar, pushar a dev branch E mergear em `main`
- Informar o commit hash e o resumo pro usuário validar direto em `fip-wave.vercel.app`
- Se um PR existir, ele é registro/histórico — não porta de entrada. O que vale é `main`

Só não subir em `main` nos casos listados na REGRA 4 (WIP, build quebrado, pedido
explícito de espera, migration pendente com código não resiliente).

## REGRA 6 — SQL no Supabase sem autorização pontual
O usuário autorizou (2026-12-11) executar SQL no Supabase do FIP-WAVE
(projeto `ktfoozriunzoeeoqfpns`) sem pedir aprovação a cada consulta.
A permissão está em `.claude/settings.json` (`execute_sql` e `list_tables`,
nos dois nomes do conector: `Supabase` na nuvem e o UUID `1bc71ad2-…` no PC).
- Consultas (SELECT): executar livremente.
- Alterações de dados (INSERT/UPDATE/DELETE): podem ser executadas, mas antes
  conferir os valores afetados com um SELECT e, depois, informar ao usuário o
  que mudou (antes × depois).
- Mudança de estrutura continua sendo migration versionada (REGRA 1).

## REGRA 7 — Informakon é imutável
Lançamento feito no Informakon **não se corrige nem se move** (o usuário não tem
acesso para isso). Nota lançada na família errada fica lá para sempre.
- Nunca recomendar "remanejar", "estornar" ou "mudar de família" no Informakon.
- O conserto é **compensar nos próximos lançamentos**: a parte da nota nova que
  pertence a uma família esgotada por erro é lançada, no Informakon, numa família
  que ficou com crédito pelo mesmo tipo de erro (Informakon abaixo do site).
- Só o site (FIP-WAVE) é editável; ele continua registrando a família real.
