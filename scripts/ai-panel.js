// Surge 面板：出口信息 / 纯净度 / AI 可用性 / 延迟 / 下载测速
const UA = {'User-Agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15'};
function get(url, timeout) {
  return new Promise(resolve => {
    const t0 = Date.now();
    $httpClient.get({url, timeout: timeout || 10, headers: UA}, (e, r, d) =>
      resolve({status: e ? 0 : r.status, ms: Date.now() - t0, body: d || '', headers: r ? r.headers : {}}));
  });
}
(async () => {
  const [ip, risk, trace, gpt, claude, gemini, meta, ping, speed] = await Promise.all([
    get('https://ipinfo.io/json'),
    get('http://ip-api.com/json/?fields=status,proxy,hosting,mobile,isp'),
    get('https://www.cloudflare.com/cdn-cgi/trace'),
    get('https://chatgpt.com/'),
    get('https://claude.ai/'),
    get('https://gemini.google.com/'),
    get('https://muse.ai/'),
    get('http://cp.cloudflare.com/generate_204'),
    get('https://speed.cloudflare.com/__down?bytes=2000000', 15),
  ]);
  let ipInfo = {}, riskInfo = {};
  try { ipInfo = JSON.parse(ip.body); } catch (e) {}
  try { riskInfo = JSON.parse(risk.body); } catch (e) {}
  const colo = (trace.body.match(/colo=(\w+)/) || [])[1] || '';
  const loc = (trace.body.match(/loc=(\w+)/) || [])[1] || ipInfo.country || '';
  const mark = s => s === 200 ? '✅' : (s === 403 ? '🚫地区/WAF' : '❌不通');
  const purity = riskInfo.hosting ? '机房IP' : (riskInfo.proxy ? '代理/VPN' : (riskInfo.mobile ? '移动网络' : '住宅/ISP'));
  let score = null, pcType = '';
  if (ipInfo.ip) {
    const pc = await get(`https://proxycheck.io/v2/${ipInfo.ip}?vpn=1&risk=1`);
    try {
      const v = JSON.parse(pc.body)[ipInfo.ip] || {};
      pcType = v.type || '';
      score = pcType === 'Residential' ? 95 : pcType === 'Mobile' ? 92 : pcType === 'Business' ? 72 : pcType === 'Hosting' ? 52 : 65;
      if (v.proxy === 'yes') score -= 30;
      if (typeof v.risk === 'number') score -= Math.round(v.risk / 2);
      if (riskInfo.hosting && score > 60) score = 60;
      score = Math.max(0, Math.min(100, score));
    } catch (e) {}
  }
  const scoreText = score === null ? '未知' : `${score}/100 ${score >= 85 ? '🟢干净' : score >= 65 ? '🟡一般' : score >= 40 ? '🟠风险' : '🔴高风险'}`;
  const mbps = speed.body.length > 100000 ? (speed.body.length * 8 / (speed.ms / 1000) / 1e6).toFixed(1) : '测速失败';
  const ai = (name, r) => `${name} ${mark(r.status)} ${r.status ? r.ms + 'ms' : ''}`;
  const lines = [
    `🌐 出口: ${ipInfo.ip || '未知'} [${loc}${colo ? '·' + colo : ''}] ${ipInfo.city || ''}`,
    `🏢 运营商: ${(ipInfo.org || '').replace(/^AS\d+\s*/, '')}`,
    `🧼 纯净度: ${scoreText} (${purity}${pcType ? '/' + pcType : ''})`,
    `⚡ 延迟: ${ping.ms}ms   ⬇️ 下载: ${mbps} Mbps`,
    `🤖 ${ai('ChatGPT', gpt)}`,
    `🤖 ${ai('Claude', claude)}`,
    `🤖 ${ai('Gemini', gemini)}`,
    `🤖 ${ai('Muse', meta)}`,
  ];
  const okCount = [gpt, claude, gemini, meta].filter(r => r.status === 200).length;
  $done({
    title: `AI 节点检测 (${okCount}/4 可用)`,
    content: lines.join('\n'),
    style: okCount >= 3 ? 'good' : (okCount >= 2 ? 'info' : 'alert'),
    icon: 'antenna.radiowaves.left.and.right',
    'icon-color': '#5E5CE6',
  });
})();
