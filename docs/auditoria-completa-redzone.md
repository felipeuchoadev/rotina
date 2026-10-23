# Auditoria do REDZONE — 23/10/2026

## Resumo executivo

Foi feita uma revisão do frontend web/PWA, API, sincronização, notificações, autenticação, upload, configuração e wrapper Android. Foram corrigidos defeitos reproduzíveis de persistência/sincronização da rotina, fila offline, feedback de falha no perfil/foto, feedback de permissão local, parada do alarme, tratamento de erros de navegação do APK e controles de segurança do backend.

As verificações locais passaram, exceto por limitações de integração descritas abaixo. A API de produção respondeu às sondagens read-only. A auditoria não equivale a provar que todas as telas e funcionalidades funcionam em todos os usuários, aparelhos e estados de conta; não havia credenciais de usuário, acesso ao PostgreSQL de produção nem um aparelho físico disponível.

## Escopo revisado

- HTML/JavaScript/CSS do app: rotina e marcações, estudo, gráficos de água, contadores de tempo, perfil/foto, cadastro, sincronização e fila offline, notificações e service worker.
- API Express/Prisma: autenticação/JWT, CORS, estado, execução de rotina, Web Push, uploads, segurança e dependências.
- Android: permissões de notificação, emissão local, alarmes/serviço, WebView, tratamento de falha de carregamento, backup de dados e testes no emulador Android 17.
- Serviço publicado: checks HTTP sem autenticação nem alteração de dados.

## Correções incluídas

1. **Marcações da rotina:** check-in por atividade passou a ser uma operação atômica própria no backend com controle de versão, impedindo que duas gravações concorrentes revertam uma marcação recente. O estado histórico dos outros dias fica protegido contra sobrescrita acidental.
2. **Fila offline:** uma resposta HTTP 200 com `ignorada:true` já não descarta uma mutação local. O cliente reenvia acima da versão vencedora e mantém a mutação na fila se o conflito persistir.
3. **Estado de gravação:** a cadeia de gravações do frontend é removida após concluir, sem deixar entrada antiga bloqueando atualizações recebidas de outros dispositivos.
4. **Android / alarmes:** o botão de parar na notificação agora encerra serviço e saída de áudio/vibração; o carregamento de áudio customizado respeita o pedido de parada. Teste de permissão local não revoga permissão do sistema.
5. **Android / falha de conexão:** erros de navegação principal, HTTP e certificado agora apresentam mensagem e ação para tentar de novo, em lugar de deixar WebView preto sem contexto.
6. **Privacidade Android:** desabilitado backup automático do armazenamento privado local do app.
7. **Notificações:** a configuração local só é habilitada após permissão do Android. A Central diferencia notificação local do Web Push no navegador e consulta a inscrição no servidor; no APK explica que não existe integração de push remoto FCM neste momento.
8. **Perfil e cadastro:** falhas ao salvar perfil ou foto deixam de ser silenciosas.
9. **Frontend:** gráfico de água e contadores de datas receberam ajustes móveis; rotinas de estudo continuam editáveis em outros dias planejados; foram incluídos contadores de tempo transcorrido; respostas de feed/stories são normalizadas antes de renderizar.
10. **Backend:** production exige `JWT_SECRET`, CORS sem lista configurada deixa de refletir qualquer Origin com credenciais, e dependências de produção foram atualizadas.
11. **Documentação:** README foi substituído porque ainda descrevia a arquitetura antiga baseada só em localStorage e contradizia backend e app publicados.

## Resultados de verificação

- 9 scripts determinísticos do servidor passaram: notificações admin, agenda (12 cenários), matérias, feed/upload, finanças, planejamento da rotina, check-in, semanas de treino e ledger de XP.
- Teste adicional da fila offline passou, cobrindo retry de versão ignorada.
- `npm audit --omit=dev`: 0 vulnerabilidades.
- `node --check` nos scripts e blocos JavaScript inline do HTML local e do HTML servido: passou.
- `git diff --check`: passou.
- Android: `testDebugUnitTest`, `assembleDebug` e `connectedDebugAndroidTest` passaram no AVD POCO_X7_Pro (Android 17), 6 testes instrumentados, nenhum skip/falha.
- API publicada: `/api/saude`, `/app-version.json`, service worker e chave pública VAPID responderam. Endpoints autenticados de estado e status de push responderam 401 sem token, como esperado. Preflight cross-origin hostil não recebeu `Access-Control-Allow-Origin`.

## Pendências e limites encontrados

### Alta — push remoto dentro do APK

O APK não inclui SDK Firebase Messaging, serviço `FirebaseMessagingService`, fluxo de token FCM nem envio FCM no servidor. O servidor atualmente entrega Web Push a inscrições de navegadores, enquanto o APK dispara notificações locais quando a WebView está ativa e mantém alarmes/lembretes por AlarmManager. A tela agora evita apresentar o teste de Web Push como teste de entrega do APK. Para notificações sociais com o APK fechado é necessária integração FCM ponta a ponta, configuração de projeto Firebase e validação em aparelhos físicos, inclusive com restrições de bateria dos fabricantes.

### Média — lembretes locais limitados ao horizonte agendado

O cliente Android agenda lembretes locais e o receiver de boot recupera o que já estava agendado. O horizonte gerado pelo frontend é finito; se o app ficar fechado além desse período, não há processo nativo periódico que gere novos lembretes. Requer desenho de recorrência/WorkManager e validação em Android de fabricantes.

### Média — gravações em estado agregado

A maior parte dos dados ainda é guardada em blobs por usuário. A rotina ganhou uma operação dedicada, mas água, estudo, treino, perfil, feed e finanças ainda precisam de revisão de concorrência e persistência específica de cada domínio. Offline não pode ser garantido como merge perfeito de todos os tipos de edição simultânea enquanto esses blobs existirem.

### Média — perguntas de segurança

O fluxo de recuperação baseado em pergunta/resposta pessoal continua sendo um mecanismo fraco contra adivinhação ou informação pública. Recomenda-se substituí-lo por recuperação por e-mail com token de uso único e limitação dedicada por conta/IP; não foi possível validar o fluxo de recuperação de uma conta real nesta auditoria.

### Operação/deploy

Há mudanças locais não implantadas. Não existia `server/.env` neste checkout nem acesso de escrita ao host/DB, então migração, reinício de produção, entrega real de Web Push, login, upload autenticado, alteração real de foto e persistência entre aparelhos não puderam ser executados. O endpoint de saúde confirma apenas disponibilidade HTTP, não a integridade do banco ou o sucesso de entrega a um dispositivo.

## Itens de dados no diretório Git

Antes da auditoria já havia documentos versionados removidos de `docs/` e cópias de mesmo conteúdo não versionadas em `docs/BESTEIRADA SEM NECESSIDADE/`, além de APKs antigos, capturas, logs e diretórios de saída. Não foram misturados ao commit do código. Nenhum segredo, `.env`, keystore, token, APK, captura ou dado de usuário faz parte deste relatório/commit. Verifique a movimentação dos documentos separadamente.
