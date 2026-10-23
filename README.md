# REDZONE

REDZONE é um app de rotina, estudos, alimentação, treino e comunidade. O frontend web/PWA está em `app/`; a API Node.js/Express, Prisma e PostgreSQL fica em `server/`; o wrapper Android com WebView, alarmes, notificações locais e widgets está em `android-app/android/`.

## Desenvolvimento

- API: `cd server`, copie `.env.example` para `.env`, configure banco e segredos, rode `npm ci`, `npx prisma generate` e `npm start`.
- Scripts de verificação do backend: `node scripts/test-*.js`; inclui testes determinísticos sem banco. O teste de fila offline é `npm run test:flush-queue`.
- Android: abra `android-app/android` no Android Studio ou use `gradlew testDebugUnitTest assembleDebug connectedDebugAndroidTest` com SDK e emulador configurados.
- O app servido em produção usa `/rotina/`; endpoints HTTP usam `/api/`. Configure HTTPS, `JWT_SECRET`, `CORS_ORIGINS`, banco de dados e VAPID no servidor. Nunca versione `.env`, chaves, tokens, keystores ou dados de usuário.

## Limites conhecidos da entrega Android

O APK usa WebView e fornece alarmes, lembretes e notificações locais pelo Android. O backend envia Web Push para inscrições de navegadores compatíveis. O APK não tem cliente Firebase/FCM nem serviço de mensagens nativo; portanto, Web Push do navegador não deve ser apresentado como push remoto garantido pelo APK com o processo fechado. Essa integração ainda precisa ser implementada e validada em aparelho real.

Veja `docs/auditoria-completa-redzone.md` para o escopo, os resultados e as pendências verificadas na auditoria mais recente.
