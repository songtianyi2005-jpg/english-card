/* =========================================================
 *  全自动单词收集器 v2
 *  流程：划词 → 「🔍 解释这个单词」按钮 → AI 释义面板
 *        → 点击「➕ 加入学习库」→ 写入 Supabase
 * ========================================================= */
(function () {
  "use strict";

  console.log("全自动单词收集器已启动！");

  /* ================================================================
   * ①  配置区（只改这里）
   * ================================================================ */
  const CONFIG = {
    // ---- Supabase（原样保留，无需改动）----
    SUPABASE_URL: "https://vosqmnkkytkijfgeagsu.supabase.co",
    SUPABASE_KEY: "sb_publishable_Iq0Co3ui8Hvfys_nRHlMmg_qt8wbGL9",
    TABLE_NAME: "words",

    // 👇👇👇 【只需要填这一行】DeepSeek API Key，以 sk- 开头
    DEEPSEEK_KEY: "",
    // 👆👆👆 【只需要填这一行】

    DEEPSEEK_MODEL: "deepseek-chat",
    DEEPSEEK_API: "https://api.deepseek.com/chat/completions",

    // 划词长度上限（字符），超过则不弹按钮，避免误选整段
    MAX_WORD_LEN: 60
  };
  /* ================================================================ */

  const HOST_ID = "word-collector-root";
  if (document.getElementById(HOST_ID)) return; // 防止重复注入

  /* ---------------- 创建 Shadow DOM 容器，隔离页面样式 ---------------- */
  const host = document.createElement("div");
  host.id = HOST_ID;
  host.style.cssText =
    "all:initial;position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;";
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });

  shadow.innerHTML = `
  <style>
    *, *::before, *::after { box-sizing: border-box; }

    #trigger {
      position: fixed; display: none; z-index: 2147483647;
      align-items: center; gap: 6px;
      padding: 8px 14px; border: none; border-radius: 999px;
      background: linear-gradient(135deg, #10b981 0%, #059669 100%);
      color: #fff; line-height: 1; white-space: nowrap;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 13px; font-weight: 600; cursor: pointer;
      box-shadow: 0 6px 18px rgba(5,150,105,.35);
      transition: transform .12s ease, box-shadow .12s ease;
    }
    #trigger:hover { transform: translateY(-1px); box-shadow: 0 8px 22px rgba(5,150,105,.45); }
    #trigger:active { transform: translateY(0); }

    #panel {
      position: fixed; display: none; z-index: 2147483647;
      width: 340px; max-width: calc(100vw - 16px);
      background: #fff; color: #1f2937;
      border: 1px solid #e5e7eb; border-radius: 14px;
      box-shadow: 0 16px 48px rgba(15,23,42,.22);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      font-size: 14px; line-height: 1.6;
      overflow: hidden;
      animation: wc-pop .16s cubic-bezier(.22,1,.36,1);
    }
    @keyframes wc-pop {
      from { opacity: 0; transform: translateY(-6px) scale(.97); }
      to   { opacity: 1; transform: none; }
    }

    .panel-head {
      display: flex; align-items: center; justify-content: space-between; gap: 8px;
      padding: 12px 14px;
      background: linear-gradient(135deg, #ecfdf5 0%, #f0fdfa 100%);
      border-bottom: 1px solid #d1fae5;
    }
    .panel-word {
      font-size: 16px; font-weight: 700; color: #065f46;
      word-break: break-word;
    }
    #panel-close {
      flex: none; width: 24px; height: 24px;
      display: inline-flex; align-items: center; justify-content: center;
      border: none; border-radius: 6px; background: transparent;
      color: #9ca3af; font-size: 14px; line-height: 1; cursor: pointer;
      transition: background .12s ease, color .12s ease;
    }
    #panel-close:hover { background: #d1fae5; color: #065f46; }

    .panel-body { padding: 14px; }

    .meaning { font-size: 15px; font-weight: 600; color: #111827; word-break: break-word; white-space: pre-wrap; }
    .meaning.loading {
      display: flex; align-items: center; gap: 8px;
      font-size: 13px; font-weight: 500; color: #6b7280;
    }
    .meaning.error { color: #dc2626; font-size: 13px; font-weight: 500; }

    .spinner {
      flex: none; width: 13px; height: 13px;
      border: 2px solid #d1d5db; border-top-color: #10b981; border-radius: 50%;
      animation: wc-spin .8s linear infinite;
    }
    @keyframes wc-spin { to { transform: rotate(360deg); } }

    .ctx-label {
      margin: 14px 0 5px;
      font-size: 11px; font-weight: 700; letter-spacing: .06em;
      color: #9ca3af; text-transform: uppercase;
    }
    #panel-context {
      font-size: 12.5px; color: #6b7280; line-height: 1.65;
      background: #f9fafb; border-left: 3px solid #d1d5db;
      padding: 8px 10px; border-radius: 0 6px 6px 0;
      max-height: 100px; overflow-y: auto;
      white-space: pre-wrap; word-break: break-word;
    }

    .panel-foot {
      display: flex; align-items: center; gap: 10px;
      padding: 10px 14px;
      background: #f9fafb; border-top: 1px solid #f3f4f6;
    }
    #add-btn {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 7px 14px; border: none; border-radius: 8px;
      background: #2563eb; color: #fff; white-space: nowrap;
      font-family: inherit; font-size: 13px; font-weight: 600;
      cursor: pointer;
      transition: background .12s ease, opacity .12s ease;
    }
    #add-btn:hover:not(:disabled) { background: #1d4ed8; }
    #add-btn:disabled { opacity: .65; cursor: default; }
    #panel-status { font-size: 12px; color: #6b7280; word-break: break-word; }
    #panel-status.err { color: #dc2626; }

    #toasts {
      position: fixed; top: 16px; right: 16px; z-index: 2147483647;
      display: flex; flex-direction: column; gap: 8px; align-items: flex-end;
      pointer-events: none;
    }
    .toast {
      max-width: 320px; padding: 9px 16px; border-radius: 10px;
      color: #fff; font-size: 13px; font-weight: 600; line-height: 1.4;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif;
      box-shadow: 0 8px 24px rgba(0,0,0,.2);
      transition: opacity .3s ease, transform .3s ease;
    }
  </style>

  <button id="trigger" type="button">🔍 解释这个单词</button>

  <div id="panel" role="dialog">
    <div class="panel-head">
      <div class="panel-word" id="panel-word"></div>
      <button id="panel-close" type="button" title="关闭">✕</button>
    </div>
    <div class="panel-body">
      <div class="meaning loading" id="panel-meaning"></div>
      <div class="ctx-label">原文语境</div>
      <div id="panel-context"></div>
    </div>
    <div class="panel-foot">
      <button id="add-btn" type="button">➕ 加入学习库</button>
      <span id="panel-status"></span>
    </div>
  </div>

  <div id="toasts"></div>
  `;

  /* ---------------- 元素引用 ---------------- */
  const $ = (id) => shadow.querySelector("#" + id);
  const trigger = $("trigger");
  const panel = $("panel");
  const wordEl = $("panel-word");
  const meaningEl = $("panel-meaning");
  const contextEl = $("panel-context");
  const addBtn = $("add-btn");
  const statusEl = $("panel-status");
  const closeBtn = $("panel-close");
  const toastWrap = $("toasts");

  /* ---------------- 运行时状态 ---------------- */
  const state = {
    word: "",
    sentence: "",
    meaning: "",
    status: "idle", // idle | loading | ready | saving | saved | error
    rect: null,
    controller: null
  };
  let requestSeq = 0;

  const TOAST_COLORS = { green: "#10b981", blue: "#3b82f6", red: "#ef4444", orange: "#f59e0b" };

  /* ================================================================
   * 工具函数
   * ================================================================ */
  function isFromOurUI(e) {
    try {
      const path = typeof e.composedPath === "function" ? e.composedPath() : [];
      return path.includes(host);
    } catch (_) {
      return false;
    }
  }

  function getText(el) {
    if (!el) return "";
    return (el.innerText || el.textContent || "").trim();
  }

  function toast(msg, color) {
    const el = document.createElement("div");
    el.className = "toast";
    el.style.background = TOAST_COLORS[color] || color || "#10b981";
    el.textContent = msg;
    toastWrap.appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transform = "translateX(16px)";
      setTimeout(() => el.remove(), 320);
    }, 2600);
  }

  /* 抓取选中词所在的语境句 */
  function extractContext(selection, word) {
    let node = selection.anchorNode;
    if (!node) return "";

    let el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    if (!el) return "";

    let text = getText(el);

    // 如果选中的词被包在 <b>/<a> 等小标签里，向上找 1~3 层拿上下文
    let tries = 0;
    while (text.length < word.length + 20 && el.parentElement && tries < 3) {
      el = el.parentElement;
      text = getText(el);
      tries++;
    }

    if (!text) return "";

    const sentences = text.split(/(?<=[.!?])\s+|\n+/);
    for (const s of sentences) {
      if (s.toLowerCase().includes(word)) return s.trim();
    }
    return text.length > 200 ? text.slice(0, 200) + "…" : text;
  }

  /* ================================================================
   * 悬浮按钮 / 面板的显示与隐藏
   * ================================================================ */
  function showTrigger(rect) {
    hidePanel();

    trigger.style.display = "inline-flex";
    const w = trigger.offsetWidth;
    const h = trigger.offsetHeight;

    let left = rect.left;
    let top = rect.bottom + 8;
    if (top + h > window.innerHeight - 8) top = rect.top - h - 8;
    if (top < 8) top = rect.bottom + 8;
    left = Math.max(8, Math.min(left, window.innerWidth - w - 8));

    trigger.style.left = left + "px";
    trigger.style.top = top + "px";
  }

  function hideTrigger() {
    trigger.style.display = "none";
  }

  function hidePanel() {
    panel.style.display = "none";
    if (state.controller) {
      state.controller.abort();
      state.controller = null;
    }
    state.status = "idle";
    requestSeq++; // 让在途请求的回调失效
  }

  /* 根据选区矩形重新摆放面板 */
  function relayout() {
    if (panel.style.display === "none" || !state.rect) return;

    const r = state.rect;
    const pw = panel.offsetWidth;
    const ph = panel.offsetHeight;

    let left = r.left;
    let top = r.bottom + 8;
    if (top + ph > window.innerHeight - 8) top = r.top - ph - 8;
    if (top < 8) top = 8;
    left = Math.max(8, Math.min(left, window.innerWidth - pw - 8));

    panel.style.left = left + "px";
    panel.style.top = top + "px";
  }

  /* ================================================================
   * 划词监听
   * ================================================================ */
  document.addEventListener("mouseup", (e) => {
    if (isFromOurUI(e)) return;

    // 延迟一点点，等浏览器选区稳定（尤其双击选词时）
    setTimeout(() => {
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) {
        hideTrigger();
        return;
      }

      const text = sel.toString().trim();
      if (!text || !/[A-Za-z]/.test(text) || text.length > CONFIG.MAX_WORD_LEN) {
        hideTrigger();
        return;
      }

      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      if (!rect || (rect.width === 0 && rect.height === 0)) {
        hideTrigger();
        return;
      }

      const word = text.toLowerCase().replace(/\s+/g, " ");
      state.word = word;
      state.sentence = extractContext(sel, word);
      state.rect = rect;

      showTrigger(rect);
    }, 10);
  });

  /* 点击页面其他地方 → 隐藏按钮与面板（用捕获阶段，防止被页面 stopPropagation 拦掉） */
  document.addEventListener(
    "mousedown",
    (e) => {
      if (isFromOurUI(e)) return;
      hideTrigger();
      hidePanel();
    },
    true
  );

  /* 页面滚动 / 窗口尺寸变化 → 收起（fixed 定位会跟着旧坐标跑偏） */
  window.addEventListener(
    "scroll",
    (e) => {
      if (isFromOurUI(e)) return;
      hideTrigger();
      hidePanel();
    },
    true
  );
  window.addEventListener("resize", () => {
    hideTrigger();
    hidePanel();
  });

  /* ================================================================
   * 按钮交互
   * ================================================================ */
  trigger.addEventListener("click", (e) => {
    e.stopPropagation();
    hideTrigger();
    openPanel();
  });

  closeBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    hidePanel();
  });

  addBtn.addEventListener("click", async (e) => {
    e.stopPropagation();

    // 出错/未开始 → 点击是「重试 AI 请求」
    if (state.status === "error" || state.status === "idle") {
      openPanel();
      return;
    }
    if (state.status === "saving" || state.status === "saved") return;

    state.status = "saving";
    addBtn.disabled = true;
    addBtn.textContent = "⏳ 正在保存…";
    statusEl.textContent = "";
    statusEl.className = "";

    try {
      const result = await saveWord();

      if (result === "ok") {
        state.status = "saved";
        addBtn.textContent = "✅ 已加入学习库";
        toast(`✅ 已收录：${state.word}`, "green");
      } else {
        state.status = "saved";
        addBtn.textContent = "⚠️ 单词已存在";
        toast(`⚠️ 单词已存在：${state.word}`, "orange");
      }
    } catch (err) {
      state.status = "ready";
      addBtn.disabled = false;
      addBtn.textContent = "➕ 加入学习库";
      statusEl.textContent = "保存失败：" + (err.message || "未知错误");
      statusEl.className = "err";
      toast("❌ 入库失败，请检查 Supabase 配置", "red");
    }

    relayout();
  });

  /* ================================================================
   * 打开面板并请求 AI 释义
   * ================================================================ */
  async function openPanel() {
    const seq = ++requestSeq;

    if (state.controller) state.controller.abort();
    state.controller = new AbortController();

    state.status = "loading";
    state.meaning = "";

    wordEl.textContent = state.word;
    contextEl.textContent = state.sentence || "（未抓取到语境）";

    meaningEl.className = "meaning loading";
    meaningEl.innerHTML =
      '<span class="spinner"></span><span>AI 正在结合语境生成释义…</span>';

    addBtn.style.display = "none";
    addBtn.disabled = false;
    addBtn.textContent = "➕ 加入学习库";
    statusEl.textContent = "";
    statusEl.className = "";

    panel.style.display = "block";
    relayout();

    try {
      const meaning = await fetchMeaning(
        state.word,
        state.sentence,
        state.controller.signal
      );
      if (seq !== requestSeq) return; // 已被新的操作取代

      state.meaning = meaning;
      state.status = "ready";

      meaningEl.className = "meaning ready";
      meaningEl.textContent = meaning;

      addBtn.style.display = "inline-flex";
      addBtn.disabled = false;
      addBtn.textContent = "➕ 加入学习库";

      relayout();
    } catch (err) {
      if (seq !== requestSeq) return;
      if (err && err.name === "AbortError") return;

      state.status = "error";

      meaningEl.className = "meaning error";
      meaningEl.textContent = "⚠️ " + (err.message || "请求失败");

      addBtn.style.display = "inline-flex";
      addBtn.disabled = false;
      addBtn.textContent = "🔄 重试";

      if (!CONFIG.DEEPSEEK_KEY) {
        statusEl.textContent = "请先在 content.js 的 CONFIG.DEEPSEEK_KEY 填入密钥";
        statusEl.className = "err";
      }

      relayout();
    }
  }

  /* ================================================================
   * DeepSeek：结合语境生成释义
   * ================================================================ */
  async function fetchMeaning(word, sentence, signal) {
    if (!CONFIG.DEEPSEEK_KEY) {
      throw new Error("未配置 DeepSeek API Key");
    }

    const prompt = [
      "你是一个英语词典助手。请根据下面这段英文语境，给出该单词/词组在此语境中的精准中文释义。",
      "",
      `单词/词组：${word}`,
      `英文语境："${sentence}"`,
      "",
      "要求：",
      "1. 释义必须贴合该语境，不要罗列无关义项；",
      "2. 格式为「词性. 释义」，如「n. 苹果」「v. 放弃；丢弃」；",
      "3. 中文释义控制在 30 字以内；",
      '4. 只输出 JSON：{"meaning": "..."}，不要输出任何其他内容。'
    ].join("\n");

    const res = await fetch(CONFIG.DEEPSEEK_API, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + CONFIG.DEEPSEEK_KEY
      },
      body: JSON.stringify({
        model: CONFIG.DEEPSEEK_MODEL,
        messages: [
          { role: "system", content: "你是一个只输出 JSON 的英语词典助手。" },
          { role: "user", content: prompt }
        ],
        response_format: { type: "json_object" },
        temperature: 0.3,
        stream: false
      }),
      signal
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`AI 接口 ${res.status} ${txt.slice(0, 80)}`);
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content || "";

    let obj = null;
    try {
      obj = JSON.parse(content);
    } catch (_) {
      const m = content.match(/\{[\s\S]*\}/);
      if (m) {
        try {
          obj = JSON.parse(m[0]);
        } catch (_) {}
      }
    }

    const meaning = obj && obj.meaning ? String(obj.meaning).trim() : "";
    if (!meaning) throw new Error("AI 未返回有效释义");

    return meaning;
  }

  /* ================================================================
   * Supabase：写入学习库（字段与原项目完全一致）
   * ================================================================ */
  async function saveWord() {
  const today = new Date().toISOString().split("T")[0];

  const res = await fetch(
    `${CONFIG.SUPABASE_URL}/rest/v1/${CONFIG.TABLE_NAME}`,
    {
      method: "POST",
      headers: {
        apikey: CONFIG.SUPABASE_KEY,
        "Content-Type": "application/json",
        Prefer: "return=minimal"
      },
      body: JSON.stringify({
        word: state.word,
        time: new Date().toLocaleString(),
        meaning: state.meaning,
        example: state.sentence,
        next_review: today,
        interval: 1
      })
    }
  );

  if (res.ok) return "ok";
  if (res.status === 409) return "exists";

  const body = await res.text().catch(() => "");
  throw new Error(`HTTP ${res.status} ${body.slice(0, 200)}`);
}
})();
