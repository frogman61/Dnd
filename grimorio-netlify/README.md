# Grimório Digital D&D 5.5

Aplicação React + Vite preparada para deploy no Netlify.

## Rodar localmente
1. Instale Node.js 20 ou superior.
2. Na pasta do projeto, execute `npm install`.
3. Execute `npm run dev`.

## Publicar no Netlify
- Envie este projeto para um repositório Git e importe-o no Netlify; ou
- Faça upload da pasta `dist` depois de executar `npm run build`.

Configuração de build já definida em `netlify.toml`:
- Build command: `npm run build`
- Publish directory: `dist`

## Observações
- Os dados da ficha continuam salvos localmente no navegador via localStorage.
- Use Exportar JSON para manter backups antes de limpar os dados do navegador.
- A importação agora valida a estrutura básica do backup antes de substituir a ficha.
