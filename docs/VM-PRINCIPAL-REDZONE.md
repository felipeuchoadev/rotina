# REDZONE — VM principal

## Produção oficial

- Domínio principal: `https://redzone.sytes.net/`
- Web: `https://redzone.sytes.net/`
- API: `https://redzone.sytes.net/api`
- APK OTA: `https://redzone.sytes.net/REDZONE.apk`
- Manifesto OTA: `https://redzone.sytes.net/app-version.json`

## Infraestrutura

- Host SSH: `redzone.sytes.net`
- Usuário: `ubuntu`
- Chave: `Chaves/oracle_vm`
- Serviço: `disciplina.service`
- Nginx: proxy público HTTPS
- API Node: `127.0.0.1:8090`
- PostgreSQL: cluster `16-main`

## Diretórios

- Aplicação web e APK: `/opt/disciplina/app`
- API: `/opt/disciplina/server`
- Uploads: `/opt/disciplina/server/uploads`
- Backups: `/opt/disciplina/backups`

## Deploy

Depois de publicar arquivos, reiniciar apenas quando houver alteração no servidor/API:

```bash
sudo systemctl restart disciplina.service
systemctl is-active disciplina.service
```

O APK consulta `app-version.json`, compara `versionCode`, baixa o APK por HTTPS e valida o SHA-256 antes de instalar.

## Versão e validação do release

- Código-fonte web: `app/disciplina-v3.html`; backend: `server/`; Android: `android-app/android/`.
- Instale apenas `app/REDZONE.apk` quando o hash dele corresponder ao SHA-256 em `app/app-version.json`.
- Releases antigos locais: `android-app/builds/historico/`.
- Verifique primeiro `https://redzone.sytes.net/` e `https://redzone.sytes.net/api/saude`; não publique pelo domínio legado `redsystems.ddns.net`, que redireciona para fora da aplicação.
- Faça backup de arquivos antes de copiar. Não execute reset, truncate ou migrações destrutivas no banco.

## Estado da migração

`redsystems.ddns.net` não é mais a VM principal. A referência oficial para novos deploys, links, API, notificações e atualizações é exclusivamente `redzone.sytes.net`.

