# Aplicativo Android

- `android/` — fontes Android/Kotlin, recursos, configuração Gradle e testes unitários/instrumentados.
- `builds/` — área local, ignorada pelo Git, para APK/AAB gerados durante builds.
- `builds/historico/` — releases antigos arquivados com a versão confirmada no próprio pacote.
- `www/` — pasta reservada a assets locais do wrapper; atualmente vazia. O APK abre a aplicação hospedada em `https://redzone.sytes.net/`.
- `REDZONE.apk` na pasta `app/` é o release atualmente anunciado pelo `app/app-version.json`; releases anteriores não devem ser confundidos com ele.

O APK fornece alarmes, widgets e notificações locais. Ainda não tem cliente FCM para push remoto quando o processo está fechado.
