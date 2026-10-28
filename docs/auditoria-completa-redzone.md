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
   O alarme nativo agora continua tocando até a pessoa desligar, conforme o texto e a configuração do app; removido o corte automático inconsistente de 10 minutos.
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
- Release 1.7 publicado em `redzone.sytes.net`: frontend `redzone-v187`, service worker, APK versionCode 17 e manifesto OTA. SHA-256 do APK servido confere com o manifesto. Backup dos arquivos web/APK e do backend guardado em `/opt/disciplina/backups/` na VM.
- API atualizada e reiniciada: saúde HTTP 200 após a inicialização; endpoints que exigem sessão responderam 401 sem token. Nenhuma migração de banco ou alteração de uploads foi feita.
- Revalidação após publicar: 10 scripts de servidor aprovados, `npm audit --omit=dev` com zero vulnerabilidades, `testDebugUnitTest` e `assembleRelease` concluídos com sucesso.
- Android visual: o APK Release 1.7 (versionCode 17) foi instalado e a tela inicial renderizou após a inicialização da WebView. O cadastro abriu ao toque; tentar avançar com e-mail vazio exibiu validação local e não enviou dados. As primeiras capturas pretas foram feitas antes de a tela terminar de carregar; a tela preta não persistiu.

## Pendências e limites encontrados

## Reincidência de HTTP 503 — 28/10/2026

O print de produção mostrou `HTTP 503` na tela da rotina. A causa confirmada no journal do serviço foi um filtro Prisma inválido: `updateMany` recebia o seletor composto `usuarioId_chave`, que só serve para operações por chave única. O Prisma rejeitava a gravação de cada check-in; como handlers assíncronos do Express 4 não encaminhavam rejeições, o processo Node encerrava e o systemd o reiniciava repetidamente. Isso explica marcações que falhavam durante as janelas de reinício.

Correções aplicadas no patch web/API `redzone-v188`:

- `updateMany` agora usa `usuarioId`, `chave` e a versão lida como controle de concorrência.
- Todos os handlers assíncronos dos routers encaminham rejeições ao middleware Express. O erro gera resposta controlada e não encerra o processo; o log não grava corpo, token nem mensagem Prisma com dados de usuário.
- Falha secundária na atualização de XP não desfaz nem reporta como falho um check-in que já foi salvo.
- A conclusão do treino aguarda persistência do log, semana e recordação; o botão de conclusão evita envio duplicado e volta a habilitar se o upload falhar.
- “Postar no feed” abre o compositor mesmo sem mídia; a falha de publicação preserva a legenda/mídia no formulário e permite nova tentativa.
- Service worker atualizado para `redzone-v188` para carregar o frontend novo.
- Atualizações compatíveis de dependências corrigem os avisos transitivos de `body-parser`/`qs`; Zod foi atualizado para a versão corrigida após conferir as APIs usadas nos schemas e executar toda a suíte.

Regressão: `test-async-router.js` verifica a rejeição usando um servidor Express real e valida que o filtro de concorrência permanece com colunas válidas. Os 11 scripts determinísticos do servidor passaram; `npm audit --omit=dev` encontrou zero vulnerabilidades. A produção respondeu HTTP 200 na saúde e no site depois do deploy, a rota protegida retornou 401 sem sessão e o serviço permaneceu ativo. Não foi feito check-in ou post com uma conta real; portanto a validação de persistência ponta a ponta autenticada segue limitada pela ausência de sessão de usuário.

## Sessões de estudo sem restrição prévia — 28/10/2026

- A sessão agora inicia pelo cronômetro sem exigir escolha de matéria, pasta ou assunto; o plano semanal segue disponível como referência.
- Ao finalizar, a pessoa pode marcar nenhuma, uma ou várias matérias e assuntos de matérias diferentes, inclusive assuntos já concluídos para registrar revisão. Só assuntos ainda não concluídos geram XP de conclusão novamente. O tempo ativo é distribuído entre os assuntos marcados sem perder milissegundos pelo arredondamento.
- O registro guarda todas as matérias e referências de assunto, e os indicadores do dia, minutos por matéria, previsão, extrato de XP e resumo diário reconhecem o novo formato e continuam lendo sessões antigas.
- O teste de matérias cobre sessão livre, seleção de assuntos em duas matérias, preservação de compatibilidade e divisão exata do tempo.

### Alta — push remoto dentro do APK

O APK não inclui SDK Firebase Messaging, serviço `FirebaseMessagingService`, fluxo de token FCM nem envio FCM no servidor. O servidor atualmente entrega Web Push a inscrições de navegadores, enquanto o APK dispara notificações locais quando a WebView está ativa e mantém alarmes/lembretes por AlarmManager. A tela agora evita apresentar o teste de Web Push como teste de entrega do APK. Para notificações sociais com o APK fechado é necessária integração FCM ponta a ponta, configuração de projeto Firebase e validação em aparelhos físicos, inclusive com restrições de bateria dos fabricantes.

### Média — lembretes locais limitados ao horizonte agendado

O cliente Android agenda lembretes locais e o receiver de boot recupera o que já estava agendado. O horizonte gerado pelo frontend é finito; se o app ficar fechado além desse período, não há processo nativo periódico que gere novos lembretes. Requer desenho de recorrência/WorkManager e validação em Android de fabricantes.

### Média — gravações em estado agregado

A maior parte dos dados ainda é guardada em blobs por usuário. A rotina ganhou uma operação dedicada, mas água, estudo, treino, perfil, feed e finanças ainda precisam de revisão de concorrência e persistência específica de cada domínio. Offline não pode ser garantido como merge perfeito de todos os tipos de edição simultânea enquanto esses blobs existirem.

### Média — perguntas de segurança

O fluxo de recuperação baseado em pergunta/resposta pessoal continua sendo um mecanismo fraco contra adivinhação ou informação pública. Recomenda-se substituí-lo por recuperação por e-mail com token de uso único e limitação dedicada por conta/IP; não foi possível validar o fluxo de recuperação de uma conta real nesta auditoria.

### Operação/deploy

O release web/APK 1.7 e a API revisada foram implantados na VM principal. A atualização do serviço não executou migração de banco. Não havia credenciais de usuário para validar login, upload autenticado, troca real de foto, check-in de conta real ou persistência entre aparelhos. O endpoint de saúde confirma disponibilidade HTTP, não a integridade completa do banco ou o sucesso de entrega de notificações a um dispositivo.

O emulador Android desta sessão registrou avisos de limite de memória de tiles do Chromium. A interface apareceu após a inicialização terminar e os fluxos visuais básicos de login/cadastro responderam. Não havia credenciais de uma conta de teste para avançar por telas autenticadas, e ainda é necessária confirmação em aparelho físico para cobrir diferenças de fabricantes e restrições de bateria.

## Organização dos arquivos

O mapa das pastas está em `README.md`. `docs/arquivo-de-documentos-duplicados/` conserva cópias de referência locais dos documentos principais; `android-app/builds/historico/` contém pacotes Android antigos; capturas e logs de auditoria ficam em `artefatos-local/auditoria-redzone/`. Nenhuma chave, `.env`, token ou dado de usuário foi incluído no relatório. Saídas de PDF e evidências locais ficam fora do Git.
