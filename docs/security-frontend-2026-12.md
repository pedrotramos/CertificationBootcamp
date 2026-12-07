# Mitigações de segurança do frontend — 2026-12

## Sessões

O token de aluno agora fica em `sessionStorage`: ele continua disponível após recarregar a aba, mas deixa de persistir entre sessões do navegador. Tokens ainda são acessíveis a JavaScript da mesma origem; por isso a medida reduz a duração do risco e complementa a sanitização com DOMPurify e a CSP. O token administrativo curto fica apenas em memória. Tokens antigos em `localStorage` são removidos quando a aplicação consulta a sessão.

## CSP no GitHub Pages

O GitHub Pages não permite configurar headers HTTP arbitrários. A aplicação envia CSP por `<meta http-equiv>` e restringe scripts a `'self'`; o build reduz `connect-src` à origem HTTPS de `VITE_API_URL` quando configurada. O build falha se essa origem não puder ser restringida.

Uma CSP por meta não pode aplicar `frame-ancestors` nem HSTS. Essas políticas exigem headers de um proxy/CDN ou hospedagem que permita configurá-los. `style-src 'unsafe-inline'` permanece habilitado porque o app e os gráficos usam estilos inline.

Antes da promoção, foi feita uma leitura somente leitura dos campos de imagem em 180 questões: o único host distinto encontrado foi `raw.githubusercontent.com`. Esse host foi adicionado à allowlist e ao `img-src`; nenhum URL completo foi registrado.

## Ordem de deploy

1. Publicar este frontend com `SafeHtml` para neutralizar questões já armazenadas.
2. Publicar a sanitização de gravação no backend.
3. Fazer dry-run, revisar e executar a migração das questões existentes com backup.
4. Ativar uma CSP restritiva em headers depois dos passos anteriores; no GitHub Pages, a política via meta já está ativa.
