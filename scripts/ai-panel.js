// Surge 面板：出口 IP / 纯净度 / AI 可用性 / 延迟
const UA = {'User-Agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15'};
function get(url, policy) {
  return new Promise(resolve => {
    const t0 = Date.now();
    const opts = {url, timeout: 10, headers: UA};
    if (policy) opts.policy = policy;
    $httpClient.get(opts, (e, r, d) => resolve({status: e ? 0 : r.status, ms: Date.now() - t0, body: d || ''}));
  });
}
(async () => {
  const [ip, risk, gpt, claude, gemini, meta, ping] = await Promise.all([
    get('https://ipinfo.io/json'),
    get('http://ip-api.com/json/?fields=status,proxy,hosting,mobile'),
    get('https://chatgpt.com/'),
    get('https://claude.ai/'),
    get('https://gemini.google.com/'),
    get('https://muse.ai/'),
    get('http://cp.cloudflare.com/generate_204'),
  ]);
  let ipInfo = {}, riskInfo = {};
  try { ipInfo = JSON.parse(ip.body); } catch (e) {}
  try { riskInfo = JSON.parse(risk.body); } catch (e) {}
  const mark = s => s === 200 ? '✅' : (s === 403 ? '🚫' : '❌');
  const purity = riskInfo.hosting ? '机房IP' : (riskInfo.proxy ? '代理/VPN' : (riskInfo.mobile ? '移动网络' : '住宅/ISP'));
  const lines = [
    `IP: ${ipInfo.ip || '未知'}  ${ipInfo.city || ''} ${ipInfo.country || ''}`,
    `运营商: ${(ipInfo.org || '').replace(/^AS\d+\s*/, '')}`,
    `纯净度: ${purity}`,
    `延迟: ${ping.ms}ms`,
    `ChatGPT ${mark(gpt.status)}  Claude ${mark(claude.status)}`,
    `Gemini ${mark(gemini.status)}  Muse ${mark(meta.status)}`,
  ];
  $done({title: 'AI 节点检测', content: lines.join('\n'), icon: 'antenna.radiowaves.left.and.right', 'icon-color': '#5E5CE6'});
})();
