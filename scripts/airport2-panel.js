// Surge 面板：机场二节点状况（节点数/指向实时读 Surge，出口/纯净度/延迟小请求检测）
const UA = {'User-Agent':'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15'};
function get(url, policy) {
  return new Promise(resolve => {
    const t0 = Date.now();
    const opt = {url, timeout: 10, headers: UA};
    if (policy) opt.policy = policy;
    $httpClient.get(opt, (e, r, d) =>
      resolve({status: e ? 0 : r.status, ms: Date.now() - t0, body: d || ''}));
  });
}
function groups() {
  return new Promise(resolve => {
    try {
      $httpAPI('GET', '/v1/policy_groups', null, r => resolve(r || {}));
    } catch (e) { resolve({}); }
  });
}
(async () => {
  const [g, ip, risk, trace, ping] = await Promise.all([
    groups(),
    get('https://ipinfo.io/json', '兜底策略'),
    get('http://ip-api.com/json/?fields=status,proxy,hosting,mobile,isp', '兜底策略'),
    get('https://www.cloudflare.com/cdn-cgi/trace', '兜底策略'),
    get('http://cp.cloudflare.com/generate_204', '兜底策略'),
  ]);
  const cnt = n => Array.isArray(g[n]) ? g[n].length : '-';
  let dec = {};
  try { dec = $surge.selectGroupDetails().decisions || {}; } catch (e) {}
  const short = n => (dec[n] || '未选').replace(/节点$/, '');
  let ipInfo = {}, riskInfo = {};
  try { ipInfo = JSON.parse(ip.body); } catch (e) {}
  try { riskInfo = JSON.parse(risk.body); } catch (e) {}
  const colo = (trace.body.match(/colo=(\w+)/) || [])[1] || '';
  const loc = (trace.body.match(/loc=(\w+)/) || [])[1] || ipInfo.country || '';
  const purity = riskInfo.hosting ? '机房IP' : (riskInfo.proxy ? '代理/VPN' : (riskInfo.mobile ? '移动网络' : '住宅/ISP'));
  let score = null, pcType = '';
  if (ipInfo.ip) {
    const pc = await get(`https://proxycheck.io/v2/${ipInfo.ip}?vpn=1&risk=1`, '兜底策略');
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
  const trafficEntry = (Array.isArray(g['机场二']) ? g['机场二'] : [])
    .map(o => typeof o === 'string' ? o : (o && o.name) || '')
    .find(n => /流量/.test(n));
  const trafficText = trafficEntry ? trafficEntry.replace(/^机场二-/, '') : '';
  const lines = [
    ...(trafficText ? [`📊 剩余${trafficText}`] : []),
    `🇭🇰香港 ${cnt('香港节点')}  🇯🇵日本 ${cnt('日本节点')}  🇺🇸美国 ${cnt('美国节点')}`,
    `🇸🇬新加坡 ${cnt('新加坡节点')}  🇹🇼台湾 ${cnt('台湾节点')}  🇩🇪德国 ${cnt('德国节点')}`,
    `🇬🇧英国 ${cnt('英国节点')}  🇸🇪瑞典 ${cnt('瑞典节点')}  🇲🇴澳门 ${cnt('澳门节点')}  🇹🇭泰国 ${cnt('泰国节点')}`,
    `🎯 兜底→${short('兜底策略')}  电报→${short('电报信息')}`,
    `🤖 智能助理→${short('智能助理')}  Muse→${short('Muse')}`,
    `🌐 出口: ${ipInfo.ip || '未知'} [${loc}${colo ? '·' + colo : ''}] ${ipInfo.city || ''}`,
    `🧼 纯净度: ${scoreText} (${purity}${pcType ? '/' + pcType : ''})`,
    `⚡ 兜底延迟: ${ping.status ? ping.ms + 'ms' : '超时'}`,
  ];
  $done({
    title: `✈️ 机场二 · ${cnt('机场二')} 节点`,
    content: lines.join('\n'),
    style: ping.status ? 'good' : 'alert',
    icon: 'airplane.circle.fill',
    'icon-color': '#0A84FF',
  });
})();
