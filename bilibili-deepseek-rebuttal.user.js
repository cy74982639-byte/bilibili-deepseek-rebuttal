// ==UserScript==
// @name         B站评论 DeepSeek 反驳助手
// @namespace    https://github.com/cy74982639-byte/bilibili-deepseek-rebuttal
// @version      1.0.0
// @description  在哔哩哔哩网页端选中评论文字，或点击评论下方的「🤖反驳」按钮，调用 DeepSeek 生成反驳回复
// @author       cy74982639-byte
// @homepageURL  https://github.com/cy74982639-byte/bilibili-deepseek-rebuttal
// @license      MIT
// @match        *://*.bilibili.com/*
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_registerMenuCommand
// @grant        GM_setClipboard
// @connect      api.deepseek.com
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  /* ========================= 配置 ========================= */
  const DEFAULT_CFG = {
    apiKey: '',
    model: 'deepseek-chat',       // deepseek-chat / deepseek-reasoner
    style: 'rational',
    maxLen: 150,
    extra: '',
  };
  const STYLES = {
    rational: { name: '理性客观', desc: '理性客观，摆事实讲逻辑，指出对方论证中的漏洞' },
    humor:    { name: '幽默调侃', desc: '幽默风趣、略带调侃，但一针见血' },
    sharp:    { name: '犀利尖锐', desc: '犀利尖锐、言简意赅、直击要害' },
    academic: { name: '严谨学术', desc: '严谨学术，善用常识、数据和逻辑学概念（如稻草人、滑坡谬误等）' },
    gentle:   { name: '温和劝说', desc: '语气温和友善，以理服人，让对方容易接受' },
  };

  const getCfg = () => Object.assign({}, DEFAULT_CFG, GM_getValue('cfg', {}));
  const setCfg = (cfg) => GM_setValue('cfg', cfg);

  /* ========================= UI 容器（独立 Shadow DOM，避免样式冲突） ========================= */
  const host = document.createElement('div');
  host.id = 'ds-rebuttal-host';
  host.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;';
  document.documentElement.appendChild(host);
  const ui = host.attachShadow({ mode: 'open' });

  ui.innerHTML = `
  <style>
    * { box-sizing: border-box; font-family: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
    .float-btn {
      position: fixed; display: none; padding: 5px 10px; border-radius: 6px; cursor: pointer;
      background: #4d6bfe; color: #fff; font-size: 13px; border: none; box-shadow: 0 2px 8px rgba(0,0,0,.25);
    }
    .float-btn:hover { background: #3a56e0; }
    .panel {
      position: fixed; right: 20px; bottom: 20px; width: 400px; max-height: 75vh; display: none;
      flex-direction: column; background: #fff; color: #18191c; border-radius: 10px;
      box-shadow: 0 6px 30px rgba(0,0,0,.25); overflow: hidden; font-size: 14px;
    }
    .panel.show { display: flex; }
    .hd { display: flex; align-items: center; padding: 10px 12px; background: #4d6bfe; color: #fff; cursor: move; user-select: none; }
    .hd .title { flex: 1; font-weight: 600; }
    .hd button { background: transparent; border: none; color: #fff; font-size: 16px; cursor: pointer; margin-left: 6px; }
    .bd { padding: 12px; overflow: auto; flex: 1; }
    .quote { background: #f4f5f7; border-left: 3px solid #4d6bfe; padding: 8px; color: #61666d; font-size: 13px;
             max-height: 110px; overflow: auto; white-space: pre-wrap; word-break: break-all; margin-bottom: 10px; }
    .out { white-space: pre-wrap; word-break: break-all; line-height: 1.7; min-height: 60px; }
    .out.err { color: #e5484d; }
    .status { color: #9499a0; font-size: 12px; margin-top: 6px; }
    .ft { display: flex; gap: 8px; padding: 10px 12px; border-top: 1px solid #e3e5e7; align-items: center; }
    .ft select { flex: 1; padding: 5px; border-radius: 6px; border: 1px solid #c9ccd0; }
    .btn { padding: 6px 12px; border-radius: 6px; border: 1px solid #4d6bfe; background: #fff; color: #4d6bfe; cursor: pointer; font-size: 13px; }
    .btn.primary { background: #4d6bfe; color: #fff; }
    .btn:disabled { opacity: .5; cursor: not-allowed; }
    .mask { position: fixed; inset: 0; background: rgba(0,0,0,.4); display: none; align-items: center; justify-content: center; }
    .mask.show { display: flex; }
    .dialog { width: 420px; background: #fff; border-radius: 10px; padding: 18px; color: #18191c; }
    .dialog h3 { margin: 0 0 12px; font-size: 16px; }
    .dialog label { display: block; font-size: 13px; margin: 10px 0 4px; color: #61666d; }
    .dialog input, .dialog select, .dialog textarea { width: 100%; padding: 7px; border: 1px solid #c9ccd0; border-radius: 6px; font-size: 13px; }
    .dialog textarea { height: 70px; resize: vertical; }
    .dialog .row { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
    .dialog .tip { font-size: 12px; color: #9499a0; margin-top: 4px; }
    .dialog a { color: #4d6bfe; }
  </style>

  <button class="float-btn" id="floatBtn">🤖 AI 反驳</button>

  <div class="panel" id="panel">
    <div class="hd" id="hd">
      <span class="title">🤖 DeepSeek 反驳助手</span>
      <button id="btnSetting" title="设置">⚙</button>
      <button id="btnClose" title="关闭">✕</button>
    </div>
    <div class="bd">
      <div class="quote" id="quote"></div>
      <div class="out" id="out"></div>
      <div class="status" id="status"></div>
    </div>
    <div class="ft">
      <select id="styleSel"></select>
      <button class="btn" id="btnStop">停止</button>
      <button class="btn" id="btnRegen">重新生成</button>
      <button class="btn primary" id="btnCopy">复制</button>
    </div>
  </div>

  <div class="mask" id="mask">
    <div class="dialog">
      <h3>⚙ DeepSeek 反驳助手设置</h3>
      <label>DeepSeek API Key</label>
      <input id="cfgKey" type="password" placeholder="sk-xxxxxxxxxxxxxxxx" autocomplete="off">
      <div class="tip">在 <a href="https://platform.deepseek.com/api_keys" target="_blank">platform.deepseek.com</a> 获取，仅保存在本地脚本管理器中。</div>
      <label>模型</label>
      <select id="cfgModel">
        <option value="deepseek-chat">deepseek-chat（快速）</option>
        <option value="deepseek-reasoner">deepseek-reasoner（深度思考，较慢）</option>
      </select>
      <label>默认反驳风格</label>
      <select id="cfgStyle"></select>
      <label>回复最大字数</label>
      <input id="cfgLen" type="number" min="20" max="1000">
      <label>额外要求（可选）</label>
      <textarea id="cfgExtra" placeholder="例如：多用反问句；结尾加一个表情"></textarea>
      <div class="row">
        <button class="btn" id="cfgCancel">取消</button>
        <button class="btn primary" id="cfgSave">保存</button>
      </div>
    </div>
  </div>`;

  const $ = (id) => ui.getElementById(id);
  const floatBtn = $('floatBtn'), panel = $('panel'), quoteEl = $('quote'), outEl = $('out'), statusEl = $('status');
  const styleSel = $('styleSel'), cfgStyle = $('cfgStyle');

  for (const [k, v] of Object.entries(STYLES)) {
    styleSel.add(new Option(v.name, k));
    cfgStyle.add(new Option(v.name, k));
  }

  /* ========================= 设置面板 ========================= */
  function openSettings() {
    const c = getCfg();
    $('cfgKey').value = c.apiKey;
    $('cfgModel').value = c.model;
    cfgStyle.value = c.style;
    $('cfgLen').value = c.maxLen;
    $('cfgExtra').value = c.extra;
    $('mask').classList.add('show');
  }
  $('cfgCancel').onclick = () => $('mask').classList.remove('show');
  $('cfgSave').onclick = () => {
    setCfg({
      apiKey: $('cfgKey').value.trim(),
      model: $('cfgModel').value,
      style: cfgStyle.value,
      maxLen: Math.max(20, parseInt($('cfgLen').value, 10) || 150),
      extra: $('cfgExtra').value.trim(),
    });
    styleSel.value = cfgStyle.value;
    $('mask').classList.remove('show');
  };
  $('btnSetting').onclick = openSettings;
  GM_registerMenuCommand('⚙ 设置 DeepSeek API', openSettings);

  /* ========================= DeepSeek 调用（流式） ========================= */
  let currentReq = null;

  function buildMessages(ctx, styleKey) {
    const c = getCfg();
    const style = (STYLES[styleKey] || STYLES.rational).desc;
    const system =
      `你是一名擅长辩论的哔哩哔哩用户。用户会给你一条B站评论，请你针对其观点写一条反驳回复。要求：\n` +
      `1. 风格：${style}。\n` +
      `2. 直接输出回复正文，不要加“回复：”之类的前缀，不要使用 Markdown 格式。\n` +
      `3. 字数控制在 ${c.maxLen} 字以内，口语化，符合B站评论区语境。\n` +
      `4. 不进行人身攻击，不使用侮辱、歧视性词汇，遵守社区规范。\n` +
      `5. 如果评论没有明确观点或本身基本合理，就指出其不严谨之处或提供不同视角。` +
      (c.extra ? `\n6. 额外要求：${c.extra}` : '');
    const user =
      `页面标题：${ctx.title || '未知'}\n` +
      (ctx.user ? `评论作者：${ctx.user}\n` : '') +
      `评论内容：${ctx.text}`;
    return [{ role: 'system', content: system }, { role: 'user', content: user }];
  }

  function callDeepSeek(ctx, styleKey, { onDelta, onThinking, onDone, onError }) {
    const c = getCfg();
    let lastIndex = 0, buffer = '', full = '', thinking = false;

    const handle = (text) => {
      if (!text) return;
      buffer += text.slice(lastIndex);
      lastIndex = text.length;
      const lines = buffer.split('\n');
      buffer = lines.pop();
      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith('data:')) continue;
        const data = line.slice(5).trim();
        if (data === '[DONE]') continue;
        try {
          const delta = JSON.parse(data).choices?.[0]?.delta || {};
          if (delta.reasoning_content && !thinking) { thinking = true; onThinking(); }
          if (delta.content) { full += delta.content; onDelta(full); }
        } catch (_) { /* 忽略不完整的行 */ }
      }
    };

    currentReq = GM_xmlhttpRequest({
      method: 'POST',
      url: 'https://api.deepseek.com/chat/completions',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${c.apiKey}` },
      data: JSON.stringify({
        model: c.model,
        messages: buildMessages(ctx, styleKey),
        stream: true,
        temperature: 1.0,
        max_tokens: 2048,
      }),
      timeout: 180000,
      onprogress: (r) => { if (r.status === 200) handle(r.responseText); },
      onload: (r) => {
        currentReq = null;
        if (r.status !== 200) {
          let msg = `HTTP ${r.status}`;
          try { msg += '：' + (JSON.parse(r.responseText).error?.message || r.responseText); } catch (_) { msg += '：' + (r.responseText || ''); }
          if (r.status === 401) msg += '\n（API Key 无效，请在设置中检查）';
          if (r.status === 402) msg += '\n（账户余额不足）';
          return onError(msg);
        }
        handle((r.responseText || '') + '\n');
        full ? onDone(full) : onError('模型未返回内容');
      },
      onerror: () => { currentReq = null; onError('网络请求失败，请检查网络或脚本管理器的跨域权限'); },
      ontimeout: () => { currentReq = null; onError('请求超时'); },
    });
  }

  /* ========================= 结果面板逻辑 ========================= */
  let lastCtx = null;

  function rebut(ctx) {
    if (!ctx || !ctx.text || !ctx.text.trim()) return;
    const c = getCfg();
    lastCtx = ctx;
    panel.classList.add('show');
    quoteEl.textContent = (ctx.user ? `@${ctx.user}：` : '') + ctx.text.trim();
    outEl.classList.remove('err');

    if (!c.apiKey) {
      outEl.textContent = '尚未设置 DeepSeek API Key，请点击右上角 ⚙ 进行设置。';
      outEl.classList.add('err');
      statusEl.textContent = '';
      openSettings();
      return;
    }
    if (currentReq) { try { currentReq.abort(); } catch (_) {} currentReq = null; }

    outEl.textContent = '';
    statusEl.textContent = `⏳ 正在请求 ${c.model} ...`;
    setBusy(true);
    callDeepSeek(ctx, styleSel.value, {
      onThinking: () => { statusEl.textContent = '🧠 模型深度思考中...'; },
      onDelta: (t) => { outEl.textContent = t; statusEl.textContent = '✍ 生成中...'; },
      onDone: (t) => { outEl.textContent = t.trim(); statusEl.textContent = `✅ 完成（${t.trim().length} 字）`; setBusy(false); },
      onError: (e) => { outEl.textContent = '❌ ' + e; outEl.classList.add('err'); statusEl.textContent = ''; setBusy(false); },
    });
  }

  function setBusy(b) {
    $('btnRegen').disabled = b;
    $('btnStop').disabled = !b;
  }
  setBusy(false);
  styleSel.value = getCfg().style;

  $('btnClose').onclick = () => {
    if (currentReq) { try { currentReq.abort(); } catch (_) {} currentReq = null; }
    panel.classList.remove('show');
  };
  $('btnStop').onclick = () => {
    if (currentReq) { try { currentReq.abort(); } catch (_) {} currentReq = null; }
    statusEl.textContent = '⏹ 已停止';
    setBusy(false);
  };
  $('btnRegen').onclick = () => rebut(lastCtx);
  styleSel.onchange = () => lastCtx && rebut(lastCtx);
  $('btnCopy').onclick = () => {
    const t = outEl.textContent.trim();
    if (!t || outEl.classList.contains('err')) return;
    GM_setClipboard(t, 'text');
    statusEl.textContent = '📋 已复制，可粘贴到回复框';
  };

  // 面板拖动
  (() => {
    const hd = $('hd');
    let sx, sy, sl, st, dragging = false;
    hd.addEventListener('mousedown', (e) => {
      if (e.target.tagName === 'BUTTON') return;
      const r = panel.getBoundingClientRect();
      dragging = true; sx = e.clientX; sy = e.clientY; sl = r.left; st = r.top;
      e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      panel.style.left = Math.max(0, sl + e.clientX - sx) + 'px';
      panel.style.top = Math.max(0, st + e.clientY - sy) + 'px';
      panel.style.right = 'auto'; panel.style.bottom = 'auto';
    });
    window.addEventListener('mouseup', () => { dragging = false; });
  })();

  /* ========================= 工具：页面信息 ========================= */
  const getTitle = () =>
    (document.querySelector('h1.video-title, .video-title, .opus-module-title, .media-title')?.textContent || document.title)
      .replace(/_哔哩哔哩_bilibili$/, '').trim();

  /* ========================= 方式一：选中文字 → 浮动按钮 ========================= */
  let selectedText = '';

  function getSelectedText() {
    let t = (window.getSelection()?.toString() || '').trim();
    if (!t) {
      // 兜底：部分浏览器的选区只存在于 shadowRoot 内
      const walk = (root) => {
        for (const el of root.querySelectorAll('*')) {
          if (el.shadowRoot) {
            const s = el.shadowRoot.getSelection?.()?.toString().trim();
            if (s) return s;
            const r = walk(el.shadowRoot);
            if (r) return r;
          }
        }
        return '';
      };
      const c = document.querySelector('bili-comments');
      if (c) t = walk(c.shadowRoot || c);
    }
    return t;
  }

  document.addEventListener('mouseup', (e) => {
    if (e.composedPath().includes(host)) return;
    setTimeout(() => {
      const t = getSelectedText();
      if (t.length >= 2) {
        selectedText = t;
        floatBtn.style.left = Math.min(e.clientX + 8, window.innerWidth - 110) + 'px';
        floatBtn.style.top = Math.max(e.clientY - 40, 5) + 'px';
        floatBtn.style.display = 'block';
      } else {
        floatBtn.style.display = 'none';
      }
    }, 10);
  });
  document.addEventListener('mousedown', (e) => {
    if (!e.composedPath().includes(host)) floatBtn.style.display = 'none';
  });
  floatBtn.addEventListener('mousedown', (e) => e.preventDefault()); // 保持选区
  floatBtn.addEventListener('click', () => {
    floatBtn.style.display = 'none';
    rebut({ text: selectedText, title: getTitle() });
  });

  // 快捷键 Alt+D：反驳选中文字
  document.addEventListener('keydown', (e) => {
    if (e.altKey && (e.key === 'd' || e.key === 'D')) {
      const t = getSelectedText();
      if (t) { e.preventDefault(); rebut({ text: t, title: getTitle() }); }
    }
  });
  GM_registerMenuCommand('🤖 反驳选中的文字 (Alt+D)', () => {
    const t = getSelectedText() || selectedText;
    t ? rebut({ text: t, title: getTitle() }) : alert('请先选中一段评论文字');
  });

  /* ========================= 方式二：每条评论下注入「🤖反驳」按钮 ========================= */
  const BTN_CSS = 'margin-left:14px;cursor:pointer;color:#9499a0;font-size:13px;background:none;border:none;padding:0;line-height:inherit;';

  function makeBtn(getCtx) {
    const b = document.createElement('button');
    b.textContent = '🤖反驳';
    b.title = '使用 DeepSeek 生成反驳';
    b.style.cssText = BTN_CSS;
    b.onmouseenter = () => (b.style.color = '#4d6bfe');
    b.onmouseleave = () => (b.style.color = '#9499a0');
    b.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); rebut(getCtx()); });
    return b;
  }

  // 递归查找 shadow DOM 中的元素
  function deepQueryAll(root, selector, out = []) {
    root.querySelectorAll(selector).forEach((el) => out.push(el));
    root.querySelectorAll('*').forEach((el) => { if (el.shadowRoot) deepQueryAll(el.shadowRoot, selector, out); });
    return out;
  }

  // 新版评论区（Web Components + Shadow DOM）
  function injectNew() {
    document.querySelectorAll('bili-comments').forEach((bc) => {
      if (!bc.shadowRoot) return;
      deepQueryAll(bc.shadowRoot, 'bili-comment-renderer, bili-comment-reply-renderer').forEach((el) => {
        if (el.dataset.dsInjected) return;
        const sr = el.shadowRoot;
        if (!sr) return;
        const actions = sr.querySelector('bili-comment-action-buttons-renderer');
        if (!actions || !actions.shadowRoot) return;
        const getCtx = () => {
          const rich = sr.querySelector('bili-rich-text');
          const text = rich?.shadowRoot?.querySelector('#contents')?.textContent || rich?.textContent || '';
          const user = sr.querySelector('bili-comment-user-info')?.shadowRoot?.querySelector('#user-name')?.textContent || '';
          return { text: text.trim(), user: user.trim(), title: getTitle() };
        };
        actions.shadowRoot.appendChild(makeBtn(getCtx));
        el.dataset.dsInjected = '1';
      });
    });
  }

  // 旧版评论区（普通 DOM）
  function injectOld() {
    document.querySelectorAll('.reply-item .root-reply .reply-info, .sub-reply-item .sub-reply-info').forEach((info) => {
      if (info.dataset.dsInjected) return;
      const item = info.closest('.sub-reply-item') || info.closest('.reply-item');
      if (!item) return;
      const getCtx = () => {
        const scope = info.closest('.sub-reply-item') || item.querySelector('.root-reply-container') || item;
        const text = scope.querySelector('.reply-content')?.textContent || '';
        const user = scope.querySelector('.user-name, .sub-user-name')?.textContent || '';
        return { text: text.trim(), user: user.trim(), title: getTitle() };
      };
      info.appendChild(makeBtn(getCtx));
      info.dataset.dsInjected = '1';
    });
  }

  setInterval(() => {
    try { injectNew(); } catch (e) { /* 静默 */ }
    try { injectOld(); } catch (e) { /* 静默 */ }
  }, 1500);
})();
