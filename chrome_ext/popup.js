const btnOpen = document.getElementById("btnOpen");
const statusEl = document.getElementById("status");

// =========================
// ④ 少数口コミのときの扱い
// =========================
// 目安：これ未満だと評価がブレやすいので「参考程度」と明示する
const MIN_REVIEWS_FOR_ANALYSIS = 8;

function setStatus(msg, state = "info") {
  if (!statusEl) return;
  statusEl.textContent = msg || "";
  statusEl.dataset.state = state;
}

// 初期表示（無反応に見せない）
setStatus("準備OK。Googleマップの店舗ページで『口コミ』タブを開いてから実行してください。", "info");

async function getActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab;
}

btnOpen?.addEventListener("click", async () => {
  if (btnOpen) btnOpen.disabled = true;
  setStatus("取得準備中…（口コミ欄をスクロール＆展開します）", "info");

  try {
    const tab = await getActiveTab();
    if (!tab?.id) throw new Error("アクティブタブが見つかりません");

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: async () => {
        const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

        const pickFeed = () => {
          let feed = document.querySelector('div[role="feed"]');
          if (feed) return feed;

          // 代替：スクロール可能で高さが大きいものを探す
          const candidates = Array.from(document.querySelectorAll("div"))
            .filter((d) => {
              const st = getComputedStyle(d);
              const scrollable = st.overflowY === "auto" || st.overflowY === "scroll";
              return scrollable && d.scrollHeight > d.clientHeight + 200;
            })
            .sort((a, b) => b.scrollHeight - a.scrollHeight);

          return candidates[0] || null;
        };

        const feed = pickFeed();
        if (!feed) return { count: 0, joinedText: "" };

        // 1) スクロールしてロード
        const SCROLL_STEPS = 14;
        for (let i = 0; i < SCROLL_STEPS; i++) {
          feed.scrollTop = feed.scrollHeight;
          await sleep(450);
        }

        // 2) 「もっと見る」展開
        const clickMoreButtons = () => {
          const btns = Array.from(feed.querySelectorAll("button, div[role='button']"));
          let clicked = 0;
          for (const b of btns) {
            const t = (b.textContent || "").trim();
            if (!t) continue;
            if (t === "もっと見る" || t.includes("もっと見る") || t.includes("全文") || t.includes("さらに表示")) {
              try {
                b.click();
                clicked++;
              } catch {}
            }
          }
          return clicked;
        };

        for (let k = 0; k < 3; k++) {
          const n = clickMoreButtons();
          await sleep(250);
          if (n === 0) break;
        }

        // 3) 口コミノード収集
        const reviewNodes =
          Array.from(feed.querySelectorAll("[data-review-id]")).length
            ? Array.from(feed.querySelectorAll("[data-review-id]"))
            : Array.from(feed.querySelectorAll("div[role='article']"));

        const extractStars = (node) => {
          const starEl =
            node.querySelector('[aria-label*="つ星"]') ||
            node.querySelector('[aria-label*="star"]') ||
            node.querySelector('[role="img"][aria-label]');

          const aria = (starEl?.getAttribute("aria-label") || "").trim();
          const m1 = aria.match(/([1-5])\s*つ星/);
          if (m1) return Number(m1[1]);
          const m2 = aria.match(/([1-5])\s*star/i);
          if (m2) return Number(m2[1]);

          const stars = (aria.match(/★/g) || []).length;
          if (stars >= 1 && stars <= 5) return stars;

          return null;
        };

        const extractText = (node) => {
          const candidates = [
            node.querySelector('span[jsname="fbQN7e"]'),
            node.querySelector('span[jsname="bN97Pc"]'),
            node.querySelector("span.wiI7pd"),
            node.querySelector("div.wiI7pd"),
            node.querySelector('div[lang]'),
          ].filter(Boolean);

          let txt = "";
          for (const el of candidates) {
            const t = (el.textContent || "").trim();
            if (t && t.length > txt.length) txt = t;
          }
          txt = txt.replace(/\s+/g, " ").trim();
          if (txt.length < 3) return "";
          return txt;
        };

        const out = [];
        const seen = new Set();

        for (const n of reviewNodes) {
          const stars = extractStars(n);
          const text = extractText(n);
          if (!text) continue;

          const line = `${stars ? `【${stars}つ星】` : "【星不明】"} ${text}`;
          const key = line.slice(0, 180);
          if (seen.has(key)) continue;
          seen.add(key);
          out.push(line);
        }

        return { count: out.length, joinedText: out.join("\n\n") };
      },
    });

    const { count, joinedText } = result || {};
    if (!count || !joinedText) {
      setStatus(
        "口コミが取れませんでした。\n\n・Googleマップの店舗ページで『口コミ』タブを開く\n・口コミが見えるまで少しスクロール\n\nを確認して再実行してください。",
        "error"
      );
      return;
    }

    // ④ 少数口コミの注意喚起（壊れたように見せない）
    if (count < MIN_REVIEWS_FOR_ANALYSIS) {
      setStatus(
        `取得：${count}件（少なめ）\n\n口コミが少ない店舗は、判定がブレやすいです。\n結果は「参考程度」として確認してください。\n\nこのまま解析を続行します…`,
        "warn"
      );
    } else {
      setStatus(`取得：${count}件。送信して解析を開始します…`, "info");
    }

    const resp = await fetch("http://localhost:3000/api/push", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: joinedText,
        meta: { reviewCount: count, collectedAt: new Date().toISOString() },
      }),
    });

    if (!resp.ok) throw new Error(`送信に失敗しました (${resp.status})`);
    const data = await resp.json();
    const t = data?.token;
    if (!t) throw new Error("tokenが取得できませんでした");

    const url = `http://localhost:3000/check?token=${encodeURIComponent(t)}&autorun=1`;
    await chrome.tabs.create({ url });

    setStatus(`サイトを開きました（取得：${count}件）`, count < MIN_REVIEWS_FOR_ANALYSIS ? "warn" : "info");
  } catch (e) {
    console.error(e);
    setStatus(`エラー: ${e?.message || e}`, "error");
  } finally {
    if (btnOpen) btnOpen.disabled = false;
  }
});
