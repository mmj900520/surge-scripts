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
  ["✨ AI · 模型", [["小浣熊", "https://www.xiaohuanxiong.com/"], ["DeepSeek", "https://chat.deepseek.com/"], ["智谱", "https://chatglm.cn/"], ["ChatGPT", "https://chatgpt.com/"], ["Claude", "https://claude.ai/"], ["Gemini", "https://gemini.google.com/"]]],
  ["▶ 影音 · 社交", [["YouTube", "https://www.youtube.com/"], ["小红书", "https://www.xiaohongshu.com/"], ["X", "https://x.com/"], ["Telegram", "https://telegram.org/"], ["Spotify", "https://open.spotify.com/"], ["TikTok", "https://www.tiktok.com/"]]],
  ["🔧 常用工具", [["GitHub", "https://github.com/"], ["京东", "https://www.jd.com/"], ["微博", "https://weibo.com/"], ["Notion", "https://www.notion.so/"], ["Cloudflare", "https://www.cloudflare.com/"], ["Muse", "https://muse.ai/"]]],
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
w.backgroundColor = new Color("#f2f5fb");
w.setPadding(10, 10, 10, 10);
const C = {text: new Color("#16203a"), sub: new Color("#8a94a6"), card: new Color("#ffffff"), ok: new Color("#0a8a4a"), warn: new Color("#d97706"), accent: new Color("#4f46e5")};
function txt(stack, s, size, color, bold) {
  const t = stack.addText(s);
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = color || C.text; t.lineLimit = 1;
  return t;
}
function card(parent) {
  const s = parent.addStack();
  s.backgroundColor = C.card; s.cornerRadius = 16; s.setPadding(7, 9, 7, 9);
  s.layoutVertically();
  return s;
}
const head = w.addStack(); head.centerAlignContent();
txt(head, "〰 Surge 网络诊断雷达", 14, C.text, true);
head.addSpacer(6); txt(head, hhmm, 10, C.accent, true);
head.addSpacer(); txt(head, "Surge ›", 10, C.accent);
w.addSpacer(6);
const bar = card(w);
const barRow = bar.addStack();
for (const [label, val] of [["⬇ 累计下载", fmtBytes(down)], ["⬆ 累计上传", fmtBytes(up)], ["🌐 请求总数", String(seen.size)], ["🔗 活跃请求", String(active)], ["⏱ 运行", status.uptime ? Math.floor(status.uptime/3600) + "h" + Math.floor(status.uptime%3600/60) + "m" : "-"]]) {
  const col = barRow.addStack(); col.layoutVertically();
  txt(col, label, 8, C.sub); txt(col, val, 12, C.text, true);
  barRow.addSpacer();
}
w.addSpacer(6);
const mid = w.addStack();
const left = card(mid);
txt(left, "出口 · IPQuery", 10, C.accent, true);
const lr = left.addStack();
const lc = lr.addStack(); lc.layoutVertically();
txt(lc, `${ip.country || "--"} ${ip.city || ""}`, 14, C.text, true);
txt(lc, purity, 9, C.sub);
lr.addSpacer();
const rc = lr.addStack(); rc.layoutVertically();
txt(rc, String(score), 22, score >= 65 ? C.ok : C.warn, true);
txt(rc, "IP 纯净度", 8, C.sub);
mid.addSpacer(6);
const right = card(mid);
left.size = new Size(162, 62); right.size = new Size(162, 62);
txt(right, "出口节点", 10, C.sub, true);
txt(right, `⚡ ${ping.ms} ms`, 16, C.text, true);
txt(right, `上次 ${hhmm}`, 8, C.sub);
w.addSpacer(6);
// 三列服务
const cols = w.addStack();
services.forEach(([group, items], gi) => {
  const okCount = items.filter(([n]) => results[n].status >= 200 && results[n].status < 400).length;
  const box = card(cols);
  const gh = box.addStack();
  txt(gh, group, 10, C.text, true); gh.addSpacer();
  txt(gh, `${okCount}/${items.length}`, 9, C.accent, true);
  box.addSpacer(4);
  for (const [name] of items) {
    const r = results[name];
    const ok = r.status >= 200 && r.status < 400;
    const row = box.addStack();
    txt(row, "●", 8, ok ? C.ok : C.warn);
    row.addSpacer(4);
    txt(row, name, 10, C.text);
    row.addSpacer();
    txt(row, ok ? "OK" : String(r.status || "✕"), 11, ok ? C.ok : C.warn, true);
    box.addSpacer(5);
  }
  if (gi < services.length - 1) cols.addSpacer(8);
});
w.addSpacer(6);
const foot = card(w);
const fr = foot.addStack();
for (const [label, val, color] of [["ASN", (ip.org || "").split(" ")[0] || "-", C.accent], ["IP 属性", purity, C.text], ["纯净评分", `${score} 分`, score >= 65 ? C.ok : C.warn], ["估算风险", score >= 85 ? "低风险" : score >= 65 ? "中风险" : "高风险", score >= 65 ? C.ok : C.warn], ["IP 检测", hhmm, C.accent]]) {
  const col = fr.addStack(); col.layoutVertically();
  txt(col, label, 8, C.sub); txt(col, val, 11, color, true);
  fr.addSpacer();
}
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
if (config.runsInWidget) Script.setWidget(w); else await w.presentLarge();
Script.complete();
