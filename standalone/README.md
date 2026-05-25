# PentestArsenal — versão standalone

Esta pasta contém uma versão pré-compilada que **não precisa de `npm install`**. React e lucide-react são carregados via CDN (esm.sh) no momento que o navegador abre a página.

## Como rodar (Windows)

1. **Dê dois cliques em `start.bat`**
2. O navegador abre automaticamente em `http://127.0.0.1:8765`
3. Para parar, feche a janela do terminal

Se faltar Python/Node, o script avisa onde baixar.

## Como rodar (Linux / macOS)

```bash
./start.sh
```

## Por que precisa de um servidor (não pode abrir o HTML direto)?

Navegadores modernos não carregam ES modules de `file://` por restrição de CORS. Qualquer servidor estático local (Python, Node, nginx, IIS) resolve.

## Conteúdo

| Arquivo       | O que é                                          |
|---------------|--------------------------------------------------|
| `index.html`  | Página principal (Tailwind + importmap + fontes) |
| `bundle.js`   | App React inteiro pré-compilado (98 KB)          |
| `bundle.css`  | CSS gerado pelo Tailwind (pequeno)               |
| `start.bat`   | Inicia servidor local no Windows                 |
| `start.sh`    | Inicia servidor local no Linux/macOS             |

## Sem internet?

A primeira carga precisa de internet (CDN do Tailwind + esm.sh). Para usar 100% offline, rode a versão Vite original (`npm install && npm run build`) na raiz do projeto — o `dist/` resultante é totalmente self-contained.

## Atualizando o bundle

Se você editar o código-fonte (em `../src/`), basta rebundlear:

```bash
npx esbuild ../src/main.jsx \
  --bundle --format=esm --target=es2020 \
  --loader:.jsx=jsx --loader:.js=jsx \
  --external:react --external:react-dom --external:react-dom/client --external:lucide-react \
  --define:process.env.NODE_ENV='"production"' \
  --outfile=bundle.js --minify
```
