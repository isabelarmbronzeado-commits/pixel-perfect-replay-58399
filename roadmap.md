# Bronzeado Advocacia | Hub — Roadmap
Spec: user-provided brief (pt-BR, BRL, DD/MM/AAAA, America/Sao_Paulo).
- [x] 1. Estrutura visual e navegação (tela principal + módulos)
- [x] 2. Login, perfil da administradora e banco (convites de outros advogados: depois)
  - [x] Cadastro de membros pela administradora em Configurações (nome, OAB, telefone).
- [ ] 3. Clientes e processos
  - [x] Corrigir erro de confirmação do cadastro de clientes e verificar criação e edição de clientes/processos com dados fictícios.
- [ ] 4. Prazos e tarefas
- [ ] 5. Financeiro
- [ ] 6. Google Agenda (conector oficial)
  - [x] Definir exclusivamente a Agenda Jurídica como calendário do escritório, sem alterar eventos ou telas.
- [ ] 7. Testes dos fluxos completos
- [x] Configurar job nativo de lembretes a cada minuto com autenticação da plataforma (Lembretes-da-agenda).
- [ ] Confirmar execução bem-sucedida dos lembretes: primeira chamada em 11/11/2026 15:07 retornou HTTP 404; aguarda publicação do callback /api/public/cron/agenda-notificacoes, sem publicar nesta etapa.
- [x] Alertas pop-up (celular e notebook) ao ser incluída em processo/compromisso e 30 min antes de cada compromisso; lembretes também no sininho.
- [ ] Publicar para os alertas valerem no site (aguarda a usuária publicar). Depois, remover as rotinas antigas de lembrete por aparelho, que deixam de ser usadas.
- [x] Agenda: gravação/exclusão no Google falhava no site publicado; botões Excluir e Concluir exclusão; lembretes também para eventos criados direto no Google.
- [x] Excluir clientes e processos pela lixeirinha, com aviso de confirmação; bloqueia quando há itens vinculados.
- [x] Checklist pessoal de tarefas (urgente, editar nome, "ver mais" com anotação), individual por perfil.
- [ ] Publicar para as correções da agenda e dos alertas valerem no site (aguarda a usuária).
