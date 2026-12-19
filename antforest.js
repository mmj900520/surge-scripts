// 蚂蚁森林收能量（Surge 版）
// 原理：MITM 时抓取支付宝 H5 网关请求的 Cookie/UA（只存本机 $persistentStore），
// cron 时用同一 Cookie 调用蚂蚁森林 H5 RPC：
//   alipay.antmember.forest.h5.pageQueryDynamics  查能量球
//   alipay.antmember.forest.h5.collectEnergy       收能量
//   alipay.antmember.forest.h5.queryEnergyRanking  好友排行（仅开启好友开关时）
// 注意：支付宝网关带签名/风控，Cookie 重放可能被拒；失败时看 Surge 脚本日志。
// 定时：早上 7:00、晚上 22:00（模块 cron 控制）。
// 收自己 + 好友可收能量，好友收取默认开启（模块 argument 里 collectFriends=0 可关闭，风险自负）。

const STORE_KEY = "antforest_credential_v1";
const GATEWAY = "https://mobilegw.alipay.com/mgw.htm";
const COLLECT_FRIENDS = !/(?:^|&)collectFriends=0(?:&|$)/.test(
  typeof $argument === "string" ? $argument : ""
);
const FRIEND_LIMIT = 20; // 开启好友时单次最多处理的好友数，避免高频请求

function notify(title, subtitle, body) {
  $notification.post(title, subtitle || "", body || "");
}

function loadCredential() {
  try {
    const raw = $persistentStore.read(STORE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function saveCredential(cred) {
  $persistentStore.write(JSON.stringify(cred), STORE_KEY);
}

// ---------- 抓取模式：http-request 触发 ----------
function capture() {
  const headers = $request.headers || {};
  const cookie = headers.Cookie || headers.cookie;
  if (!cookie) return $done({});

  const cred = loadCredential() || {};
  const changed = cred.cookie !== cookie;
  cred.cookie = cookie;
  cred.ua = headers["User-Agent"] || headers["user-agent"] || cred.ua || "";
  cred.updatedAt = Date.now();

  // 尝试从请求体里学自己的 userId（打开蚂蚁森林主页时通常会带）
  try {
    const body = $request.body || "";
    const m = body.match(/userId["']?\s*[:=]\s*["']?(\d{10,})/);
    if (m) cred.userId = m[1];
  } catch (e) {}

  saveCredential(cred);
  if (changed) {
    notify("🌳 蚂蚁森林", "Cookie 已保存", "定时收能量已就绪，可在 Surge 脚本页手动运行测试");
  }
  $done({});
}

// ---------- RPC 调用 ----------
function rpc(cred, operationType, params) {
  return new Promise((resolve, reject) => {
    const form =
      "operationType=" + encodeURIComponent(operationType) +
      "&requestData=" + encodeURIComponent(JSON.stringify([params || {}]));
    $httpClient.post(
      {
        url: GATEWAY,
        headers: {
          Cookie: cred.cookie,
          "User-Agent": cred.ua || "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
          Referer: "https://render.alipay.com/",
        },
        body: form,
        timeout: 15,
      },
      (error, response, data) => {
        if (error) return reject(new Error(String(error)));
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          reject(new Error("响应非 JSON（可能被风控拦截）HTTP " + (response && response.status)));
        }
      }
    );
  });
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// 从 pageQueryDynamics 响应里挑可收的能量球
function pickBubbles(resp) {
  const bubbles =
    (resp && resp.bubbles) ||
    (resp && resp.result && resp.result.bubbles) ||
    (resp && resp.data && resp.data.bubbles) ||
    [];
  return bubbles.filter(
    (b) =>
      b &&
      b.id &&
      (b.collectStatus === "AVAILABLE" || b.collectStatus === "CAN_COLLECT" || b.canCollect === true)
  );
}

async function collectForUser(cred, userId) {
  const dyn = await rpc(cred, "alipay.antmember.forest.h5.pageQueryDynamics", {
    userId: userId,
    pageSize: 50,
    startIndex: 0,
  });
  const bubbles = pickBubbles(dyn);
  if (!bubbles.length) return 0;

  const ids = bubbles.map((b) => b.id);
  const res = await rpc(cred, "alipay.antmember.forest.h5.collectEnergy", {
    userId: userId,
    bubbleIds: ids,
  });

  // 优先用接口返回的实际收取克数，没有则按球面值估算
  const got =
    (res && (res.collectedEnergy || res.totalEnergy || res.energy)) ||
    (res && res.result && (res.result.collectedEnergy || res.result.totalEnergy)) ||
    bubbles.reduce((s, b) => s + (Number(b.fullEnergy) || 0), 0);
  return Number(got) || 0;
}

async function collectFriends(cred) {
  let total = 0;
  const rank = await rpc(cred, "alipay.antmember.forest.h5.queryEnergyRanking", {
    pageSize: 50,
    startPoint: "1",
  });
  const list =
    (rank && rank.friendRanking) ||
    (rank && rank.result && rank.result.friendRanking) ||
    [];
  const targets = list
    .filter((f) => f && f.userId && (f.canCollectEnergy || f.canCollectLaterTime === 0))
    .slice(0, FRIEND_LIMIT);
  for (const f of targets) {
    try {
      total += await collectForUser(cred, f.userId);
    } catch (e) {
      console.log("好友 " + f.userId + " 收取失败: " + e.message);
    }
    await sleep(1200 + Math.random() * 800); // 随机间隔，降低风控概率
  }
  return total;
}

// ---------- 定时模式：cron 触发 ----------
async function run() {
  const cred = loadCredential();
  if (!cred || !cred.cookie) {
    notify("🌳 蚂蚁森林", "尚未抓到 Cookie", "请开启 MITM 后打开一次蚂蚁森林");
    return $done();
  }
  try {
    let total = 0;
    if (cred.userId) {
      total += await collectForUser(cred, cred.userId);
    } else {
      console.log("未学到自己的 userId，跳过收自己（打开一次蚂蚁森林主页再试）");
    }
    if (COLLECT_FRIENDS) {
      total += await collectFriends(cred);
    }
    notify(
      "🌳 蚂蚁森林",
      total > 0 ? "已收取 " + total + "g 能量" : "本次没有可收的能量",
      COLLECT_FRIENDS ? "含好友能量" : "仅自己的能量"
    );
  } catch (e) {
    console.log("收能量失败: " + e.message);
    notify("🌳 蚂蚁森林", "收取失败", e.message + "（Cookie 可能过期，打开蚂蚁森林刷新）");
  }
  $done();
}

if (typeof $request !== "undefined" && $request && $request.headers) {
  capture();
} else {
  run();
}
