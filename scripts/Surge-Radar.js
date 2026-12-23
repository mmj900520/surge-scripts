// Surge Radar - Scriptable 大号小组件
// 使用前：把下面 KEY 改成你的 Surge MCP key（和模块里的一样）
const KEY = "REPLACE_WITH_YOUR_API_KEY";
const MCP = "http://127.0.0.1:6171/v1/mcp";

async function mcp(name, args) {
  const req = new Request(MCP);
  req.method = "POST";
  req.headers = {"Content-Type": "application/json", "X-Key": KEY};
  req.body = JSON.stringify({jsonrpc: "2.0", id: 1, method: "tools/call", params: {name, arguments: args || {}}});
  const res = await req.loadJSON();
  const text = res.result.content[0].text;
  try { return JSON.parse(text); } catch (e) { return text; }
}
async function http(url) {
  const t0 = Date.now();
  try {
    const req = new Request(url);
    req.headers = {"User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)"};
    req.timeoutInterval = 8;
    await req.load();
    return {status: req.response.statusCode, ms: Date.now() - t0};
  } catch (e) { return {status: 0, ms: Date.now() - t0}; }
}
async function json(url) {
  try { return await new Request(url).loadJSON(); } catch (e) { return {}; }
}
function fmtBytes(n) {
  if (!n) return "0 B";
  const u = ["B", "KB", "MB", "GB", "TB"];
  let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; }
  return n.toFixed(n >= 100 ? 0 : 1) + " " + u[i];
}

const [status, reqs, ip, risk] = await Promise.all([
  mcp("get_status").catch(() => ({})),
  mcp("list_requests", {limit: 200}).catch(() => ({})),
  json("https://ipinfo.io/json"),
  json("http://ip-api.com/json/?fields=status,proxy,hosting,mobile,isp,as"),
]);
let pc = {};
if (ip.ip) pc = (await json(`https://proxycheck.io/v2/${ip.ip}?vpn=1&risk=1`))[ip.ip] || {};
let score = pc.type === "Residential" ? 95 : pc.type === "Mobile" ? 92 : pc.type === "Business" ? 72 : pc.type === "Hosting" ? 52 : 65;
if (pc.proxy === "yes") score -= 30;
if (typeof pc.risk === "number") score -= Math.round(pc.risk / 2);
if (risk.hosting && score > 60) score = 60;
score = Math.max(0, Math.min(100, score));
const purity = risk.hosting ? "商业机房" : risk.proxy ? "代理/VPN" : risk.mobile ? "移动网络" : "住宅/ISP";

const services = [
  ["AI 服务", [["ChatGPT", "https://chatgpt.com/"], ["Claude", "https://claude.ai/"], ["Gemini", "https://gemini.google.com/"], ["Muse", "https://muse.ai/"], ["DeepSeek", "https://chat.deepseek.com/"], ["Grok", "https://grok.com/"]]],
  ["影音社交", [["YouTube", "https://www.youtube.com/"], ["Netflix", "https://www.netflix.com/"], ["Spotify", "https://open.spotify.com/"], ["TikTok", "https://www.tiktok.com/"], ["Telegram", "https://telegram.org/"], ["X", "https://x.com/"]]],
  ["常用工具", [["GitHub", "https://github.com/"], ["Google", "https://www.google.com/"], ["Notion", "https://www.notion.so/"], ["Cloudflare", "https://www.cloudflare.com/"], ["京东", "https://www.jd.com/"], ["微博", "https://weibo.com/"]]],
];
const results = {};
await Promise.all(services.flatMap(([, items]) => items.map(async ([name, url]) => { results[name] = await http(url); })));

let down = 0, up = 0, active = 0;
const seen = new Set();
for (const r of (reqs.requests || [])) {
  if (seen.has(r.id)) continue; seen.add(r.id);
  down += r.inBytes || 0; up += r.outBytes || 0;
  if (r.state === "active") active++;
}
const ping = await http("http://cp.cloudflare.com/generate_204");
const now = new Date();
const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;

const w = new ListWidget();
w.backgroundColor = new Color("#f4f6fb");
w.setPadding(14, 14, 14, 14);
const C = {text: new Color("#1a2333"), sub: new Color("#7a8699"), card: new Color("#ffffff"), ok: new Color("#0a8a4a"), warn: new Color("#c46a00"), bad: new Color("#d92d20"), accent: new Color("#5e5ce6")};
function txt(stack, s, size, color, bold) {
  const t = stack.addText(s);
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = color || C.text;
  return t;
}
function card(parent) {
  const s = parent.addStack();
  s.backgroundColor = C.card; s.cornerRadius = 14; s.setPadding(10, 12, 10, 12);
  s.layoutVertically();
  return s;
}

// 标题
const head = w.addStack(); head.centerAlignContent();
txt(head, "📡 Surge Radar", 17, C.text, true);
head.addSpacer();
txt(head, `更新 ${hhmm}`, 12, C.sub);
w.addSpacer(10);

// 流量条
const bar = card(w);
const barRow = bar.addStack();
for (const [label, val] of [["累计下载", fmtBytes(down)], ["累计上传", fmtBytes(up)], ["活跃请求", String(active)], ["模式", status.mode === "rule" ? "规则" : (status.mode || "-")]]) {
  const col = barRow.addStack(); col.layoutVertically();
  txt(col, label, 11, C.sub); txt(col, val, 16, C.text, true);
  barRow.addSpacer();
}
w.addSpacer(10);

// 出口 + 延迟
const mid = w.addStack();
const left = card(mid);
txt(left, "出口 IP", 11, C.sub);
txt(left, `${ip.country || "--"} ${ip.city || ""}`, 18, C.text, true);
txt(left, `${ip.ip || "未知"} · ${purity}`, 11, C.sub);
txt(left, `纯净度 ${score}/100 ${score >= 85 ? "🟢" : score >= 65 ? "🟡" : "🟠"}`, 13, score >= 65 ? C.ok : C.warn, true);
mid.addSpacer(10);
const right = card(mid);
txt(right, "当前延迟", 11, C.sub);
txt(right, `⚡ ${ping.ms} ms`, 18, C.text, true);
txt(right, `ASN ${(ip.org || "").split(" ")[0] || "-"}`, 11, C.sub);
txt(right, (ip.org || "").replace(/^AS\d+\s*/, ""), 11, C.sub);
w.addSpacer(10);

// 服务检测
for (const [group, items] of services) {
  const okCount = items.filter(([n]) => results[n].status >= 200 && results[n].status < 400).length;
  const box = card(w);
  const gh = box.addStack();
  txt(gh, group, 13, C.text, true); gh.addSpacer();
  txt(gh, `${okCount}/${items.length}`, 12, C.accent, true);
  box.addSpacer(6);
  for (let i = 0; i < items.length; i += 3) {
    const row = box.addStack();
    for (const [name] of items.slice(i, i + 3)) {
      const r = results[name];
      const ok = r.status >= 200 && r.status < 400;
      const cell = row.addStack(); cell.layoutVertically();
      txt(cell, name, 12, C.text, true);
      txt(cell, ok ? `OK ${r.ms}ms` : (r.status ? String(r.status) : "不通"), 11, ok ? C.ok : C.warn);
      row.addSpacer();
    }
    if (i + 3 < items.length) box.addSpacer(6);
  }
  w.addSpacer(10);
}

w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
if (config.runsInWidget) Script.setWidget(w); else await w.presentLarge();
Script.complete();
