# REDZONE

Aplicação de rotina, estudo, treino, alimentação, finanças e comunidade. Este arquivo é o mapa rápido do repositório e indica qual pasta é fonte de verdade para cada parte.

## Mapa do projeto

| Caminho | O que contém |
| --- | --- |
| [`app/`](app/README.md) | Site/PWA, service worker, imagens e APK atualmente publicado. Fonte web principal: `disciplina-v3.html`. |
| [`server/`](server/README.md) | API Node/Express, rotas, Prisma, esquema PostgreSQL e scripts de verificação. |
| [`android-app/android/`](android-app/README.md) | Projeto Android nativo: WebView, notificações locais, alarmes, widgets e testes. |
| [`android-app/builds/historico/`](android-app/README.md) | APKs/AAB antigos guardados por versão; não são instaladores atuais. |
| [`docs/`](docs/README.md) | Arquitetura, setup, deploy, decisões, roadmap e auditorias. |
| [`docs/arquivo-de-documentos-duplicados/`](docs/arquivo-de-documentos-duplicados/LEIA-PRIMEIRO.md) | Cópias de referência preservadas; use `docs/` como documentação principal. |
| `Chaves/` | Chaves locais de acesso/assinatura. Segredos ignorados pelo Git; não mover nem compartilhar. |
| `exports/` | Pacotes completos de exportação e snapshots históricos, ignorados pelo Git por tamanho. |
| `documentos-gerados/planos-alimentares/` | PDFs gerados para planejamento alimentar, fora do código do REDZONE. |
| `revisao-de-pdfs/imagens-e-scripts/` | Pré-visualizações e scripts usados na revisão desses PDFs. |
| `artefatos-local/auditoria-redzone/` | Capturas, hierarquia de interface e logs locais de execução da auditoria. |
| `.claude/` | Configuração local para servir o app em desenvolvimento. |
| `scripts/` | Ferramentas do repositório, como geração dos ícones Android. |

## Começar

- Leia [a documentação](docs/README.md) para desenvolvimento e publicação.
- Backend: em `server/`, copie `.env.example` para `.env`, configure banco e segredos, depois `npm ci`, `npx prisma generate` e `npm start`.
- Android: abra `android-app/android` no Android Studio. Testes: `gradlew testDebugUnitTest assembleDebug connectedDebugAndroidTest` com SDK e emulador configurados.
- O app publicado usa `/rotina/`; endpoints usam `/rotina/api/`. Não alterar nem apagar dados de produção ao publicar.

## Regras para manter a pasta clara

- Nomes de pastas e arquivos novos devem descrever conteúdo e versão; evite nomes pessoais, insultos, `final-final`, `temp` e nomes automáticos como `.codex-*`.
- APKs antigos ficam no arquivo local `android-app/builds/historico/`; apenas o release apontado por `app/app-version.json` é o instalador atual.
- Capturas, logs, PDFs e exports locais ficam em suas pastas de artefatos; não misture esses arquivos com o código-fonte.
- Nunca versione `.env`, chaves, keystores, tokens ou dados privados.

## Estado de notificações Android

O APK tem alarmes e notificações locais nativas. Push remoto para APK fechado ainda requer integração FCM ponta a ponta. Web Push do navegador é outro caminho e não comprova entrega no APK.
