# Aplicação web e PWA

- `disciplina-v3.html` — frontend atual do REDZONE.
- `service-worker.js` — cache do PWA e recepção de Web Push no navegador.
- `manifest.json` e `icon-*` — identidade e instalação do PWA.
- `app-version.json` — versão e hash do APK que o atualizador Android oferece.
- `REDZONE.apk` — APK de release servido pelo site; mantenha-o sincronizado com `app-version.json`.
- `landing.html` — página de apresentação pública.
- `disciplina-v2-current.html` e `disciplina-v3-backup-pre-modeloC.html` — referências antigas; não são a fonte atual.
- `avatar-*`, `redzone-*`, `logo-esa.png`, `bizonho-badge.png`, `siren.mp3` e favicons — mídia usada pela aplicação.

Ao mudar arquivos da interface ou service worker, aumente o cache build no HTML e no service worker juntos para invalidar o cache antigo.
