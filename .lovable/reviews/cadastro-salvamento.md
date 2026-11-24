# Verificação de cadastro e edição

Regra: um membro ativo deve conseguir salvar seus clientes e processos, receber a confirmação e ver os dados salvos, sem ganhar acesso a registros de outras pessoas.

## Causa confirmada
- Clientes: `INSERT ... RETURNING id` retornava 403/42501. A regra SELECT usava apenas `hub_pode_cliente(id)`, cuja consulta STABLE não enxergava o registro recém-inserido no mesmo comando. Sem RETURNING, o cadastro funcionava; com RETURNING, a operação inteira era desfeita.
- Correção: conferir diretamente `proprietario_id = auth.uid()` na linha, mantendo membro ativo e a verificação existente de compartilhamento. Nenhum registro existente foi alterado.

## Lugares conferidos por leitura do código
- Clientes (`src/routes/_authenticated/clientes.tsx`): criação, edição e confirmação usam a tabela clientes. A correção cobre criação e edição; ambas também foram testadas na tela.
- Cópia anterior (`src/lib/clientes.tsx`): usa a mesma operação com RETURNING; não é importada pela navegação atual. A mesma política também a cobre.
- Processos (`ProcessoEditor.tsx`): cadastro e edição via `salvar_processo_compartilhado`; usa transação única com clientes e participantes. Testados na tela.
- Painel inicial (`_authenticated/index.tsx`): as duas entradas de Novo processo reutilizam o mesmo editor; Clientes / novo cadastro leva à tela de clientes. Conferido por código, não executado separadamente.
- Processos e Arquivados: ambos reutilizam `ProcessosWorkspace`. Edição usa o mesmo editor; reabertura usa UPDATE RETURNING. A política SELECT de processos já verifica diretamente a dona. Reabertura conferida por código, não executada nesta revisão.
- Listas e seleção de clientes (`use-processos.ts`): leitura da mesma tabela e seleção de vínculos; cadastro novo e vínculo foram confirmados na tela.
- Banco: `salvar_processo_hub`, `salvar_processo_compartilhado`, `hub_definir_participantes_cliente`, `hub_guard_proprietario`, `hub_pode_cliente`, `hub_pode_processo`, `processos_before_write` e políticas de clientes/processos/vínculos foram lidos. Mantêm os controles existentes; processos já possuem caminho de leitura direta da dona.
- Rotinas automáticas e funções do servidor: pesquisa em `src/routes/api`, `*.server.ts` e `*.functions.ts` não encontrou outro cadastro/edição de clientes ou processos. Agenda e lembretes não criam esses registros.

## Testes executados
- Reprodução na tela com a sessão da administradora: erro 403/42501 ao salvar cliente fictício.
- Isolamento: cliente sem RETURNING, leitura seguinte e processo vinculado funcionaram; dados fictícios removidos.
- Após correção: cliente sem CPF criado, nome/telefone editados e lidos após recarregar; processo criado e editado com vínculo ao cliente, confirmado novamente pela tela.
- Teste persistente: `tests/cadastros_e2e.py`; remove somente os cadastros únicos desta execução e confirma que não restaram.
- Nove testes existentes de editor de processo, regras de processo e exclusão passaram.
- Não houve teste com outra conta, publicação ou alteração de dados reais.