import { marked } from 'marked'

marked.use({ breaks: true, gfm: true })

export function printReport(title, markdown) {
  const html = marked.parse(markdown)
  const win = window.open('', '_blank', 'width=900,height=700')
  if (!win) {
    alert('Popup bloqueado. Permita popups para este site e tente novamente.')
    return
  }
  win.document.write(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>${escHtml(title)}</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1a202c;background:#fff;max-width:820px;margin:0 auto;padding:48px 44px;line-height:1.75;font-size:14px}
    h1{font-size:26px;color:#0f172a;border-bottom:2px solid #e2e8f0;padding-bottom:12px;margin:32px 0 20px}
    h2{font-size:19px;color:#1e293b;border-bottom:1px solid #e2e8f0;padding-bottom:8px;margin:28px 0 14px}
    h3{font-size:16px;color:#334155;margin:20px 0 10px}
    h4{font-size:14px;color:#475569;margin:16px 0 8px;font-weight:600}
    p{margin-bottom:14px}
    a{color:#2563eb;text-decoration:none}
    a:hover{text-decoration:underline}
    code{background:#f1f5f9;border:1px solid #e2e8f0;border-radius:4px;padding:2px 6px;font-family:'Courier New',Consolas,monospace;font-size:12px;color:#dc2626}
    pre{background:#0f172a;color:#e2e8f0;border-radius:6px;padding:16px;margin:16px 0;overflow-x:auto;font-family:'Courier New',Consolas,monospace;font-size:12px;line-height:1.6}
    pre code{background:none;border:none;padding:0;color:inherit;font-size:inherit}
    blockquote{border-left:4px solid #3b82f6;margin:16px 0;padding:12px 16px;background:#eff6ff;border-radius:0 6px 6px 0;color:#1e40af}
    table{width:100%;border-collapse:collapse;margin:16px 0;font-size:13px}
    th{background:#1e293b;color:#f8fafc;padding:10px 14px;text-align:left;font-weight:600}
    td{border:1px solid #e2e8f0;padding:8px 14px;vertical-align:top}
    tr:nth-child(even) td{background:#f8fafc}
    hr{border:none;border-top:1px solid #e2e8f0;margin:24px 0}
    ul,ol{margin:12px 0 12px 24px}
    li{margin-bottom:6px}
    strong{color:#0f172a;font-weight:600}
    em{color:#374151}
    .print-bar{position:fixed;top:0;left:0;right:0;background:#1e293b;padding:10px 20px;display:flex;align-items:center;gap:12px;z-index:100;box-shadow:0 2px 8px rgba(0,0,0,.3)}
    .print-bar span{color:#94a3b8;font-size:13px;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .btn-print{padding:7px 18px;background:#2563eb;color:#fff;border:none;border-radius:6px;cursor:pointer;font-size:13px;font-weight:500}
    .btn-print:hover{background:#1d4ed8}
    .btn-close{padding:7px 18px;background:#374151;color:#d1d5db;border:none;border-radius:6px;cursor:pointer;font-size:13px}
    .btn-close:hover{background:#4b5563}
    .content{margin-top:52px}
    @media print{.print-bar{display:none}.content{margin-top:0}pre{break-inside:avoid}h2,h3{break-after:avoid}}
  </style>
</head>
<body>
  <div class="print-bar">
    <span>${escHtml(title)}</span>
    <button class="btn-close" onclick="window.close()">Fechar</button>
    <button class="btn-print" onclick="window.print()">Salvar como PDF</button>
  </div>
  <div class="content">${html}</div>
</body>
</html>`)
  win.document.close()
}

function escHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}
