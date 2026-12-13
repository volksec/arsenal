# PentestArsenal

Ferramentas locais no navegador para organizar atividades de pentest autorizado e bug bounty. O projeto ? uma aplica??o est?tica em React + Vite: n?o inclui servidor, API, login ou sincroniza??o em nuvem.

## Usar localmente

Requer Node.js 20 ou superior.

```bash
npm install
npm run dev
```

Para gerar a vers?o est?tica: `npm run build`. Os arquivos ficam em `dist/`.

## Publica??o

O GitHub Actions gera e publica `dist/` no GitHub Pages a cada atualiza??o da branch `main`. A aplica??o ? configurada para o caminho `/arsenal/`.

## Dados

Projetos, alvos, findings, notas, checklists e configura??es ficam no `localStorage` do navegador em que voc? abriu o app. Eles n?o s?o enviados para um servidor. Use **Exportar backup** para salvar uma c?pia JSON e **Importar backup** para restaur?-la. Apagar os dados do navegador sem backup remove esses dados.

A??es de pesquisa externas, como abrir resultados em servi?os p?blicos, exigem conex?o e seguem as pol?ticas desses servi?os. A busca de CVEs usa o servi?o p?blico NVD; o restante dos m?dulos principais funciona localmente.

## Recursos

- Dashboard, projetos, alvos e findings
- Checklists, biblioteca de payloads e wordlists locais
- Ferramentas de CVSS, codifica??o, JWT, hashes, headers e valida??o de escopo
- Relat?rios Markdown e impress?o/salvamento em PDF pelo navegador
- Notas, vault criptografado no navegador e grafo OSINT local
- Exporta??o e restaura??o de backup JSON

Use as ferramentas apenas em sistemas e programas para os quais voc? tem autoriza??o.
