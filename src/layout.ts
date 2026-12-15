import { html, raw } from 'hono/html';
import type { HtmlEscapedString } from 'hono/utils/html';
import type { Role, User } from './types';

type Body = HtmlEscapedString | Promise<HtmlEscapedString> | string;

const STYLES = `
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#f4f6f8;color:#1b2430;line-height:1.5}
a{color:#13755f;text-decoration:none}
.app{display:flex;min-height:100vh}
.side{width:230px;background:#0f5c4c;color:#eaf4f0;flex-shrink:0;display:flex;flex-direction:column;position:sticky;top:0;height:100vh}
.brand{padding:18px;border-bottom:1px solid rgba(255,255,255,.14)}
.brand b{display:block;font-size:15px}
.brand span{font-size:11.5px;opacity:.8}
.nav{padding:10px 8px;flex:1}
.nav a,.nav .soon{display:block;padding:10px 12px;border-radius:8px;color:#d7e8e2;font-size:13.5px;margin-bottom:2px}
.nav a:hover{background:rgba(255,255,255,.08)}
.nav a.on{background:rgba(255,255,255,.16);color:#fff;font-weight:600}
.nav .soon{color:rgba(255,255,255,.45);font-size:12.5px}
.nav .soon:after{content:" · soon";font-size:10px}
.side .foot{padding:14px 18px;font-size:12px;border-top:1px solid rgba(255,255,255,.14)}
.side .foot a{color:#bfe0d6}
.main{flex:1;min-width:0}
.top{background:#fff;border-bottom:1px solid #e3e8ee;padding:14px 22px;display:flex;align-items:center;gap:12px;position:sticky;top:0}
.top h1{font-size:16px;margin:0;flex:1}
.role{font-size:12.5px;color:#5b6b7b}
.wrap{padding:22px;max-width:1000px}
.lead{color:#5b6b7b;font-size:13.5px;margin:0 0 18px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
.tile{background:#fff;border:1px solid #e3e8ee;border-radius:12px;padding:16px}
.tile .n{font-size:26px;font-weight:700}
.tile .l{font-size:12px;color:#5b6b7b}
.card{background:#fff;border:1px solid #e3e8ee;border-radius:12px;padding:6px 4px;margin-top:14px;overflow:auto}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:left;padding:10px 12px;border-bottom:1px solid #eef1f4}
th{font-size:11px;text-transform:uppercase;letter-spacing:.4px;color:#5b6b7b}
tr:last-child td{border-bottom:0}
.pill{font-size:11px;padding:2px 9px;border-radius:20px;font-weight:600}
.p-ok{background:#e3f3ea;color:#1e7a4e}.p-na{background:#eef1f4;color:#5b6b7b}
.btn{background:#0f5c4c;color:#fff;border:0;padding:9px 15px;border-radius:8px;font-size:13px;font-weight:600;cursor:pointer;display:inline-block}
.note{background:#eef4f2;border:1px solid #e3e8ee;border-left:3px solid #b8862c;border-radius:8px;padding:11px 13px;font-size:12.5px;color:#5b6b7b;margin-top:16px}
.sub{color:#5b6b7b;font-size:12.5px}
body.auth{display:flex;align-items:center;justify-content:center;min-height:100vh;padding:20px}
.authbox{background:#fff;border:1px solid #e3e8ee;border-radius:14px;padding:26px;width:100%;max-width:380px}
.authbox h1{font-size:20px;margin:0 0 4px;color:#0f5c4c}
.authbox .sub{margin:0 0 16px}
.authbox label,.card label{display:block;font-size:12.5px;font-weight:600;margin:0 0 10px}
.authbox input,.card input,.card select,.card textarea{width:100%;padding:9px 11px;border:1px solid #d9e0e6;border-radius:8px;font-size:13px;margin-top:5px;font-family:inherit}
.card textarea{resize:vertical;line-height:1.45}
.card form{padding:12px}
.row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.err{background:#f8e0dc;color:#a6382a;padding:9px 12px;border-radius:8px;font-size:12.5px;margin-bottom:12px}
.ok{background:#e3f3ea;color:#1e7a4e;padding:9px 12px;border-radius:8px;font-size:12.5px;margin-bottom:12px}
.checks{display:grid;grid-template-columns:1fr 1fr;gap:4px 14px;margin:6px 0 12px}
.chk{display:flex;align-items:center;gap:7px;font-weight:400;font-size:12.5px;margin:0}
.chk input{width:auto;margin:0}
.tags{display:flex;flex-wrap:wrap;gap:4px}
.tag{background:#eef4f2;color:#13755f;font-size:10.5px;padding:2px 7px;border-radius:5px;white-space:nowrap}
.filebox{border:2px dashed #d9e0e6;border-radius:10px;padding:18px;text-align:center;background:#fafbfc;margin:4px 0 12px}
.cols{font-size:12px;color:#5b6b7b;background:#f4f6f8;border-radius:8px;padding:10px 12px;margin:4px 0 12px;font-family:ui-monospace,Menlo,monospace}
`;

function roleLabel(r: Role): string {
  return r === 'national' ? 'National (NCAJ)' : r === 'county' ? 'County coordinator' : 'Station';
}

export function layout(opts: { title: string; user: User | null; active?: string }, body: Body) {
  const { title, user, active } = opts;
  const nav = user
    ? html`<aside class="side">
        <div class="brand"><b>CUC Connect</b><span>NCAJ · Court Users' Committees</span></div>
        <nav class="nav">
          <a href="/" class="${active === 'dash' ? 'on' : ''}">Dashboard</a>
          <a href="/cucs" class="${active === 'cucs' ? 'on' : ''}">CUC Registry</a>
          <a href="/reports" class="${active === 'reports' ? 'on' : ''}">Minutes &amp; Reports</a>
          <span class="soon">Training Partners</span>
          <span class="soon">Needs Assessment</span>
        </nav>
        <div class="foot">${user.name}<br /><span>${roleLabel(user.role)}</span><br /><a href="/logout">Sign out</a></div>
      </aside>`
    : '';
  return html`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${title} · CUC Connect</title>
<style>${raw(STYLES)}</style>
</head>
<body class="${user ? 'app' : 'auth'}">
${nav}
${user ? html`<main class="main">${body}</main>` : body}
</body>
</html>`;
}
