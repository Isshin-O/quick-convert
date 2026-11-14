// 节点检测：可选的独立模块。在页首右上角加「订阅转换 | 节点检测」两个工作区，检测有自己的订阅框和流程，
// 不编号、不接配线架、不碰转换流程的任何状态；删掉本文件或页面里那行 <script src="probe.js"> 就整体移除。
// 网页只能查到节点的「入口」IP（浏览器说不了 vless / hy2 这些代理协议）；勾「检测真实出口」时经 nodeprobe:
// 协议拉起本机 node_probe.py（mihomo 经每个节点实连），口令由这里生成、随协议交给引擎登记。
// 用到页面主脚本的 $ lines parse buildUrl fetchSub fields busy INFO selectTab（两个 classic script 共享顶层声明）
(() => {
  document.head.append(Object.assign(document.createElement('style'), { textContent: `
    /* 工作区切换是页面级导航：放页首右上角、和标题同一行，不和卡片里的方案 A / B 切换混在一列；说明文字排到下一行 */
    header { display: flex; flex-wrap: wrap; align-items: center; column-gap: 16px; }
    header p { order: 1; flex-basis: 100%; }
    .ws-tabs { margin: 0 0 6px auto; }
    .pb-h { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 10px; margin: 0 0 4px; font-size: 17px; font-weight: 600; }
    .pb-h small { font-size: 13px; font-weight: 400; }
    .pb-wrap { overflow-x: auto; margin-top: 8px; border: 1px solid var(--line); border-radius: 4px; background: #fff; }
    .pb-wrap table { border-collapse: collapse; font: 12.5px/1.5 var(--mono); white-space: nowrap; }
    .pb-wrap th, .pb-wrap td { padding: 5px 10px; border-bottom: 1px solid var(--soft); text-align: left; vertical-align: top; }
    .pb-wrap th { background: var(--plate); font-weight: 600; }
    .pb-wrap tr:last-child td { border-bottom: 0; }` }));

  // 两个工作区：现有的 <main> 是「订阅转换」，新建一个 <main> 放检测；切换用页面自带的标签机制（role=tab + aria-controls）
  const conv = document.querySelector('main');
  conv.id = 'convWs';
  const ws = Object.assign(document.createElement('main'), { id: 'probeWs' });
  ws.innerHTML = `<section class="card">
    <h2 class="pb-h">节点检测 <small>独立运行，和订阅转换互不影响</small></h2>
    <label for="pbSubs">订阅链接 <small class="hint">多个每行一个；切过来时为空就带上「订阅转换」里填的。机场允许网页直接读取就直接解析，否则经「订阅转换 → 方案 B」选中的后端转换一遍再测</small></label>
    <textarea id="pbSubs" rows="4" placeholder="https://…"></textarea>
    <label class="inline"><input type="checkbox" id="pbExit"> 检测真实出口 <small>网页只能查到节点的入口 IP，中转 / CDN 节点要靠本机引擎经节点实连才知道出口。开始时会自动拉起引擎，浏览器问「要打开 node-probe 吗」点「打开」</small></label>
    <small id="pbEng" class="hit" role="status"></small>
    <div class="row"><button id="pbRun" class="primary">开始检测</button><button id="pbStop" hidden>停止</button><span id="pbMsg" role="status"></span></div>
    <div id="pbOut"></div>
  </section>`;
  conv.after(ws);
  const bar = Object.assign(document.createElement('div'), { className: 'seg ws-tabs' });
  bar.setAttribute('role', 'tablist');
  bar.setAttribute('aria-label', '工作区');
  bar.innerHTML = '<button role="tab" aria-controls="convWs">订阅转换</button><button role="tab" aria-controls="probeWs" id="pbTab">节点检测</button>';
  document.querySelector('header').append(bar);
  selectTab(bar.firstElementChild);
  $('pbTab').addEventListener('click', () => { if (!$('pbSubs').value.trim()) $('pbSubs').value = $('subs').value; });

  // 本机引擎：地址固定；口令是这个浏览器专用的随机串，首次生成后存着，随 nodeprobe: 协议交给引擎（引擎只认它配这个页面来源）
  const ENGINE = 'http://127.0.0.1:8766';
  let key = localStorage.getItem('probeKey') || '';
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(key)) {
    key = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    localStorage.setItem('probeKey', key);
  }
  const auth = { Authorization: 'Bearer ' + key };
  const engMsg = t => $('pbEng').textContent = t;
  const ping = () => fetch(ENGINE + '/ping', { headers: auth, signal: AbortSignal.timeout(2000) }).then(r => r.ok, () => false);
  const showEngine = () => $('pbExit').checked ? ping().then(ok => engMsg(ok ? '本机引擎已就绪' : '本机引擎没在运行，开始检测时会自动拉起')) : engMsg('');
  $('pbExit').checked = localStorage.getItem('probeExit') === '1';
  $('pbExit').onchange = () => { localStorage.setItem('probeExit', $('pbExit').checked ? '1' : '0'); showEngine(); };
  showEngine();

  // 没在跑（或还没登记这个页面）就经协议拉起：必须在点击后马上做，浏览器只在用户手势里允许打开外部程序
  async function startEngine(stop) {
    if (await ping()) return engMsg('本机引擎已就绪');
    location.href = 'nodeprobe:start?token=' + key + '&origin=' + encodeURIComponent(location.origin);
    engMsg('⏳ 正在拉起本机引擎：浏览器若问「要打开 node-probe 吗」，点「打开」');
    for (let t = 0; t < 40; t++) {
      await new Promise(r => setTimeout(r, 500));
      stop.throwIfAborted();
      if (await ping()) return engMsg('本机引擎已就绪');
    }
    engMsg('');
    throw new Error('没拉起本机引擎：浏览器提示里没点「打开」，或这台电脑还没登记引擎（项目目录里运行一次 python node_probe.py --install）');
  }

  // 把已经拿到的订阅内容（不是地址）交给引擎；返回 { nodes:[{name,type,delay,exit}], scam:{ip:{score,risk,hits}} }
  async function engine(texts, stop) {
    let res;
    try {
      res = await fetch(ENGINE + '/probe', { method: 'POST', body: JSON.stringify({ subs: texts }),
        headers: { 'Content-Type': 'application/json', ...auth }, signal: AbortSignal.any([stop, AbortSignal.timeout(600000)]) });
    } catch { stop.throwIfAborted(); throw new Error('本机引擎连不上了（可能空闲超时退出了），再点一次开始'); }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error({ 409: '引擎正在跑上一次检测，等它结束再试' }[res.status] || j.error || 'HTTP ' + res.status);
    return j;
  }

  const msg = t => $('pbMsg').textContent = t;
  const getJson = async (url, stop, ms = 15000) => {
    const res = await fetch(url, { signal: AbortSignal.any([stop, AbortSignal.timeout(ms)]) });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  };
  // 并发上限 n 地对每一项跑 fn，结果按原顺序返回
  async function pool(items, n, fn) {
    const out = [];
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
    }));
    return out;
  }

  // 每条订阅：先直接拉（机场允许网页读取时），不行再经方案 B 选中的后端转成 Clash；texts 原样留给出口引擎
  async function getNodes(stop) {
    const subs = lines($('pbSubs').value), f = fields(), nodes = [], texts = [], how = [];
    if (!subs.length) throw new Error('请先填订阅链接');
    for (const [i, s] of subs.entries()) {
      const tag = subs.length > 1 ? `第 ${i + 1} 条` : '订阅';
      let why;
      try {
        const { res, text } = await fetchSub(s, stop);
        const p = res.ok ? parse(text) : null;
        if (p?.nodes.length) { nodes.push(...p.nodes); texts.push(text); how.push(tag + '直接拉取'); continue; }
        why = res.ok ? '内容无法识别' : 'HTTP ' + res.status;
      } catch { stop.throwIfAborted(); why = '网页无法直接读取'; }
      let res, text;
      try { ({ res, text } = await fetchSub(buildUrl({ ...f, subs: s, target: 'clash' }), stop)); }
      catch { stop.throwIfAborted(); throw new Error(`${tag}：直接拉取失败（${why}），经 ${f.backend} 转换也连不上`); }
      const p = res.ok ? parse(text) : null;
      if (!p?.nodes.length) throw new Error(`${tag}：直接拉取失败（${why}），经 ${f.backend} 转换也没拿到节点（HTTP ${res.status}）`);
      nodes.push(...p.nodes); texts.push(text); how.push(`${tag}经 ${f.backend.replace(/^https?:\/\//, '')} 转换`);
    }
    return { nodes: nodes.filter(n => !INFO.test(n.name)), texts, how };
  }

  // 节点域名 → IPv4，用阿里 DoH（客户端模板 proxy-server-nameserver 也是它），不通再用 Google
  // ponytail: 只查 A 记录，纯 IPv6 节点显示解析失败；要支持再加 type=28
  const isIp = h => /^\d{1,3}(\.\d{1,3}){3}$/.test(h) || h.includes(':');
  async function resolve(host, stop) {
    if (!host) return null;
    if (isIp(host)) return host.replace(/^\[|\]$/g, '');
    for (const doh of ['https://dns.alidns.com/resolve?type=1&name=', 'https://dns.google/resolve?type=1&name=']) {
      try {
        const j = await getJson(doh + encodeURIComponent(host), stop, 8000);
        const a = (j.Answer || []).find(x => x.type === 1);
        if (a || j.Status === 3) return a?.data || null; // 3 = 域名不存在
      } catch { stop.throwIfAborted(); }
    }
    return null;
  }

  const REGION = new Intl.DisplayNames(['zh-Hans'], { type: 'region', style: 'short' });
  const region = cc => { try { return REGION.of(cc); } catch { return cc; } };
  const KIND = { is_mobile: '移动', is_datacenter: '机房', is_vpn: 'VPN', is_proxy: '代理', is_tor: 'Tor' };
  // RIR 注册国：APNIC / RIPE 等直接有 country；ARIN 没有，取注册人 vCard 地址的最后一行（国家名）
  // ponytail: ARIN 只认美国、加拿大（它的辖区主体），其余显示 -
  function regCountry(rd) {
    if (rd.country) return rd.country.toUpperCase();
    for (const e of rd.entities || []) {
      if (!e.roles?.includes('registrant')) continue;
      const adr = (e.vcardArray?.[1] || []).find(x => x[0] === 'adr');
      const last = (adr?.[1]?.label || '').trim().split('\n').pop().trim();
      const cc = { 'United States': 'US', Canada: 'CA' }[last];
      if (cc) return cc;
    }
    return '';
  }
  // 一个 IP 的情报：地区 / ASN（ipinfo）、类型与风险分（ipquery）、注册地（RDAP）；某个来源失败只让对应格子显示未知
  async function intel(ip, stop) {
    const [info, q, rd] = (await Promise.allSettled([
      getJson(`https://ipinfo.io/${ip}/json`, stop),
      getJson(`https://api.ipquery.io/${ip}?format=json`, stop),
      getJson(`https://rdap.org/ip/${ip}`, stop),
    ])).map(r => r.value);
    stop.throwIfAborted();
    const cc = (info?.country || q?.location?.country_code || '').toUpperCase(), k = q?.risk, reg = rd ? regCountry(rd) : '';
    const kinds = k ? Object.keys(KIND).filter(f => k[f]).map(f => KIND[f]) : [];
    return {
      cc,
      place: cc ? `${region(cc)} ${info?.city || q?.location?.city || ''}`.trim() : '未知',
      asn: info?.org || [q?.isp?.asn, q?.isp?.org || q?.isp?.isp].filter(Boolean).join(' ') || '未知',
      kind: !k ? '未知' : kinds.join(' / ') || '疑似住宅',
      native: !reg || !cc ? '-' : reg === cc ? '原生' : `广播（注册 ${reg}）`,
      score: k ? k.risk_score : '-',
      cdn: !!info?.anycast || /cloudflare/i.test(info?.org || ''),
    };
  }

  const SCAM = { Server: '机房', 'Anonymizing VPN': '匿名 VPN', 'Tor Exit Node': 'Tor 出口', 'Public Proxy': '公共代理', 'Web Proxy': '网页代理', 'Search Engine Robot': '爬虫' };
  const RISK = { low: '低', medium: '中', high: '高', 'very high': '很高' };
  const COLS = ['节点', '协议', '延迟', 'IP', '地区', 'ASN / 运营商', '类型', '原生', '风险分', '备注'];

  // eng：没勾出口是 null，还在跑是 { pending }，失败是 { error }，成功是引擎结果；I：IP → 情报
  function render(nodes, how, I, eng) {
    const ex = eng?.nodes ? new Map(eng.nodes.map(x => [x.name, x])) : null, exits = new Set();
    let ok = 0;
    const rows = nodes.map(n => {
      const e = ex?.get(n.name), exit = e?.exit, ip = exit || n.ip, d = ip && I.get(ip), s = exit && eng.scam?.[exit];
      if (e?.delay != null) ok++;
      if (exit) exits.add(exit);
      const notes = [];
      if (e && e.delay == null) notes.push('节点不通');
      if (exit && n.ip && exit !== n.ip) notes.push(`中转，入口 ${n.ip}`);
      if (!exit && d?.cdn) notes.push('CDN / Anycast 入口，出口未知');
      else if (!exit && d?.cc === 'CN') notes.push('国内中转入口，出口未知');
      if (s?.hits.length) notes.push('Scamalytics 标记：' + s.hits.map(h => SCAM[h] || h).join('、'));
      return [n.name, n.type, e ? (e.delay != null ? e.delay + ' ms' : '不通') : '—',
        ip ? `${ip}（${exit ? '出口' : '入口'}）` : n.server ? `${n.server} 解析失败` : '无地址',
        d?.place || '—', d?.asn || '—', d?.kind || '—', d?.native || '—',
        [d && d.score !== '-' && `ipquery ${d.score}`, s && `Scamalytics ${s.score}（${RISK[s.risk] || s.risk}）`].filter(Boolean).join(' · ') || '—',
        notes.join('；')];
    });

    const box = $('pbOut'), say = (t, tag = 'p') => box.appendChild(Object.assign(document.createElement(tag), { textContent: t }));
    box.replaceChildren();
    const ips = new Set(nodes.map(n => n.ip).filter(Boolean));
    say(`${ips.size ? '✅' : '⚠️'} ${nodes.length} 个节点（${how.join('；')}），入口 IP ${ips.size} 个` + (!eng ? '；没勾检测真实出口，下表是入口信息'
      : eng.pending ? '；真实出口检测中，下表先显示入口信息' : eng.error ? `；真实出口 ❌ ${eng.error.message}，下表是入口信息`
      : `；真实出口：通 ${ok} / ${nodes.length}，出口 IP ${exits.size} 个`));
    const wrap = box.appendChild(Object.assign(document.createElement('div'), { className: 'pb-wrap' }));
    const table = wrap.appendChild(document.createElement('table'));
    const tr = table.createTHead().insertRow();
    COLS.forEach(c => tr.appendChild(Object.assign(document.createElement('th'), { textContent: c })));
    const body = table.createTBody();
    rows.forEach(r => { const row = body.insertRow(); r.forEach(v => row.insertCell().textContent = v); });
    say('来源：入口 IP 用阿里 DoH 解析；地区、ASN：ipinfo.io；类型、风险分（0–100，越低越干净）：ipquery.io；注册地（对比地区判断原生 / 广播）：RDAP，即各大洲 IP 注册机构的官方记录；欺诈分、标记与黑名单：Scamalytics（只有本机引擎能查）。检测会把节点 IP 发给这些网站。纯净度没有统一权威，OpenAI、Netflix 等平台各用各的风控库，结果只作挑节点的参考。', 'small');
  }

  let ctl;
  $('pbStop').onclick = () => ctl?.abort();
  $('pbRun').onclick = busy(async () => {
    const stop = (ctl = new AbortController()).signal;
    $('pbStop').hidden = false;
    $('pbOut').replaceChildren();
    // 拉起引擎放在最前面（还在点击手势里），之后和取节点、查入口同时进行；失败先收成 { error }，免得变成没人接的 rejection
    const up = $('pbExit').checked ? startEngine(stop).catch(error => ({ error })) : null;
    try {
      msg('⏳ 正在获取节点…');
      const { nodes, texts, how } = await getNodes(stop);
      if (!nodes.length) throw new Error('订阅里只有流量 / 到期信息条目，没有节点');
      const LINKING = '⏳ 本机引擎正在经每个节点实连（节点多时要几分钟）…';
      let linking = false;
      const eng = up && up.then(r => r?.error ? r : (linking = true, msg(LINKING), engine(texts, stop))).catch(error => ({ error }));
      msg(`⏳ ${nodes.length} 个节点，正在解析入口地址…`);
      const hosts = [...new Set(nodes.map(n => n.server).filter(Boolean))];
      const ipOf = new Map(hosts.map((h, i) => [h, i]));
      const hostIps = await pool(hosts, 6, h => resolve(h, stop));
      nodes.forEach(n => n.ip = n.server ? hostIps[ipOf.get(n.server)] : null);
      const I = new Map(), look = async ips => {
        const todo = [...new Set(ips)].filter(ip => ip && !I.has(ip));
        (await pool(todo, 6, ip => intel(ip, stop))).forEach((d, i) => I.set(todo[i], d));
      };
      msg('⏳ 正在查入口 IP 情报…');
      await look(nodes.map(n => n.ip));
      render(nodes, how, I, eng && { pending: true });
      msg('');
      if (!eng) return;
      msg(linking ? LINKING : '⏳ 等本机引擎就绪…');
      const res = await eng;
      stop.throwIfAborted();
      if (res.nodes) await look(res.nodes.map(x => x.exit));
      render(nodes, how, I, res);
      msg('');
    } catch (e) {
      msg(stop.aborted ? '已停止（引擎那边会把这一轮跑完）' : '❌ ' + e.message);
    } finally { $('pbStop').hidden = true; }
  });
})();
