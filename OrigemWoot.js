// ==UserScript==
// @name         Borealise Helper
// @namespace    https://borealise.com
// @version      1.0.0
// @description  Auto-woot, AFK message, alert notifications, background change
// @author       RootSec
// @match        https://app.borealise.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  // ─── STATE ─────────────────────────────────────────────────────────────────
  const state = {
    autoWoot: false,
    afkEnabled: false,
    afkMessage: 'AFK, back soon 👋',
    afkDelay: 5, // minutes
    afkTimer: null,
    alertMentions: true,
    alertNewTrack: true,
    customBg: '',
    panel: null,
    visible: false,
    lastTrack: '',
  };

  // ─── UTILS ─────────────────────────────────────────────────────────────────
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function log(msg) {
    console.log(`[BHelper] ${msg}`);
  }

  function getWootBtn() {
    return document.querySelector('.stage-voting__btn--woot');
  }

  function getMehBtn() {
    return document.querySelector('.stage-voting__btn--meh');
  }

  function getChatInput() {
    return document.querySelector('.chat-input__field');
  }

  function getSendBtn() {
    return document.querySelector('.chat-input__send');
  }

  function getTrackTitle() {
    const el = document.querySelector('.app-header__track-title');
    return el ? el.textContent.trim() : '';
  }

  function getStageBackground() {
    return document.querySelector('.app-stage');
  }

  // ─── FEATURES ──────────────────────────────────────────────────────────────

  // Auto Woot - clicks thumbs up when song changes
  function tryAutoWoot() {
    if (!state.autoWoot) return;
    const btn = getWootBtn();
    if (btn && !btn.disabled) {
      btn.click();
      log('Auto-woot! 👍');
      showToast('Auto-woot! 👍', 'success');
    }
  }

  // Send message to chat
  async function sendChatMessage(text) {
    const input = getChatInput();
    if (!input) return;

    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype, 'value'
    ).set;
    nativeInputValueSetter.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));

    await sleep(200);

    const sendBtn = getSendBtn();
    if (sendBtn && !sendBtn.disabled) {
      sendBtn.click();
      log(`Message sent: "${text}"`);
    }
  }

  // AFK system
  function resetAfkTimer() {
    if (!state.afkEnabled) return;
    clearTimeout(state.afkTimer);
    state.afkTimer = setTimeout(() => {
      sendChatMessage(state.afkMessage);
      showToast('AFK message sent!', 'info');
    }, state.afkDelay * 60 * 1000);
  }

  function startAfkListener() {
    ['mousemove', 'keydown', 'click', 'scroll'].forEach(ev => {
      document.addEventListener(ev, resetAfkTimer, { passive: true });
    });
    resetAfkTimer();
    log('AFK listener active');
  }

  function stopAfkListener() {
    clearTimeout(state.afkTimer);
    log('AFK listener stopped');
  }

  // Change background
  function applyBackground(url) {
    const stage = getStageBackground();
    if (!stage) return;
    state.customBg = url;
    stage.style.backgroundImage = `url("${url}")`;
    stage.style.backgroundSize = 'cover';
    stage.style.backgroundPosition = 'center';
    log(`Background changed: ${url}`);
    showToast('Background changed! 🎨', 'success');
  }

  // ─── NOTIFICATIONS ─────────────────────────────────────────────────────────

  function showToast(message, type = 'info') {
    const colors = {
      success: '#22c55e',
      info: '#3b82f6',
      warning: '#f59e0b',
      error: '#ef4444',
    };

    const toast = document.createElement('div');
    toast.style.cssText = `
      position: fixed;
      bottom: 80px;
      right: 20px;
      background: #1a1a2e;
      border-left: 3px solid ${colors[type]};
      color: #e2e8f0;
      padding: 10px 16px;
      border-radius: 8px;
      font-family: 'Segoe UI', sans-serif;
      font-size: 13px;
      z-index: 999999;
      box-shadow: 0 4px 20px rgba(0,0,0,0.5);
      animation: bh-slide-in 0.3s ease;
      max-width: 280px;
      word-wrap: break-word;
    `;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.animation = 'bh-fade-out 0.3s ease forwards';
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  // Alert for chat mention
  function watchChatMentions() {
    const chatList = document.querySelector('.chat-message-list');
    if (!chatList) return;

    const observer = new MutationObserver(mutations => {
      for (const mutation of mutations) {
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== 1) continue;

          // Mention alert
          if (state.alertMentions) {
            const mentions = node.querySelectorAll?.('.chat-message-list__mention');
            if (mentions?.length) {
              const username = document.querySelector('.app-sidebar__user')?.title?.split('—')[0]?.trim();
              mentions.forEach(m => {
                if (username && m.textContent.replace('@', '').toLowerCase() === username.toLowerCase()) {
                  showToast(`📣 Someone mentioned you: ${m.textContent}`, 'warning');
                  if (Notification.permission === 'granted') {
                    new Notification('Borealise - Mention!', {
                      body: `${m.textContent} mentioned you in chat`,
                      icon: '/favicon.ico',
                    });
                  }
                }
              });
            }
          }
        }
      }
    });

    observer.observe(chatList, { childList: true, subtree: true });
    log('Chat mention watcher active');
  }

  // Watch for track change
  function watchTrackChange() {
    const titleEl = document.querySelector('.app-header__track-title');
    if (!titleEl) return;

    const observer = new MutationObserver(() => {
      const newTrack = getTrackTitle();
      if (newTrack && newTrack !== state.lastTrack) {
        state.lastTrack = newTrack;
        log(`New track: ${newTrack}`);

        if (state.alertNewTrack) {
          showToast(`🎵 ${newTrack}`, 'info');
        }

        // Delay woot so button appears
        setTimeout(tryAutoWoot, 1500);
      }
    });

    observer.observe(titleEl, { childList: true, subtree: true, characterData: true });
    log('Track change watcher active');
  }

  // ─── UI PANEL ──────────────────────────────────────────────────────────────

  function buildPanel() {
    const styles = document.createElement('style');
    styles.textContent = `
      @keyframes bh-slide-in {
        from { transform: translateX(40px); opacity: 0; }
        to   { transform: translateX(0);   opacity: 1; }
      }
      @keyframes bh-fade-out {
        to { opacity: 0; transform: translateX(40px); }
      }
      @keyframes bh-panel-in {
        from { opacity: 0; transform: translateY(10px) scale(0.97); }
        to   { opacity: 1; transform: translateY(0)   scale(1); }
      }

      #bh-toggle {
        position: fixed;
        bottom: 20px;
        right: 20px;
        width: 46px;
        height: 46px;
        background: linear-gradient(135deg, #9147ff, #7c3aed);
        border: none;
        border-radius: 50%;
        cursor: pointer;
        z-index: 999998;
        font-size: 20px;
        box-shadow: 0 4px 20px rgba(145, 71, 255, 0.4);
        transition: transform 0.2s, box-shadow 0.2s;
        display: flex;
        align-items: center;
        justify-content: center;
        color: white;
      }
      #bh-toggle:hover {
        transform: scale(1.1);
        box-shadow: 0 6px 28px rgba(145, 71, 255, 0.6);
      }

      #bh-panel {
        position: fixed;
        bottom: 76px;
        right: 20px;
        width: 300px;
        background: #0f0f1a;
        border: 1px solid #2a2a3e;
        border-radius: 14px;
        padding: 0;
        z-index: 999997;
        font-family: 'Segoe UI', sans-serif;
        color: #e2e8f0;
        box-shadow: 0 10px 40px rgba(0,0,0,0.7);
        animation: bh-panel-in 0.25s ease;
        overflow: hidden;
      }

      .bh-header {
        background: linear-gradient(135deg, #9147ff22, #7c3aed22);
        border-bottom: 1px solid #2a2a3e;
        padding: 14px 16px;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .bh-header-title {
        font-size: 14px;
        font-weight: 700;
        letter-spacing: 0.5px;
        background: linear-gradient(90deg, #9147ff, #7c3aed);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
      }
      .bh-header-sub {
        font-size: 10px;
        color: #64748b;
        margin-top: 1px;
      }

      .bh-section {
        padding: 12px 16px;
        border-bottom: 1px solid #1e1e2e;
      }
      .bh-section:last-child { border-bottom: none; }

      .bh-section-title {
        font-size: 10px;
        text-transform: uppercase;
        letter-spacing: 1px;
        color: #475569;
        margin-bottom: 10px;
        font-weight: 600;
      }

      .bh-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: 8px;
        gap: 8px;
      }
      .bh-row:last-child { margin-bottom: 0; }

      .bh-label {
        font-size: 12px;
        color: #94a3b8;
        flex: 1;
      }

      /* Toggle switch */
      .bh-switch {
        position: relative;
        width: 38px;
        height: 20px;
        flex-shrink: 0;
      }
      .bh-switch input { opacity: 0; width: 0; height: 0; }
      .bh-slider {
        position: absolute;
        inset: 0;
        background: #2a2a3e;
        border-radius: 20px;
        cursor: pointer;
        transition: 0.2s;
      }
      .bh-slider:before {
        content: '';
        position: absolute;
        width: 14px; height: 14px;
        left: 3px; top: 3px;
        background: #64748b;
        border-radius: 50%;
        transition: 0.2s;
      }
      .bh-switch input:checked + .bh-slider {
        background: linear-gradient(135deg, #9147ff, #7c3aed);
      }
      .bh-switch input:checked + .bh-slider:before {
        transform: translateX(18px);
        background: white;
      }

      /* Input */
      .bh-input {
        width: 100%;
        background: #1a1a2e;
        border: 1px solid #2a2a3e;
        border-radius: 8px;
        padding: 7px 10px;
        color: #e2e8f0;
        font-size: 12px;
        outline: none;
        transition: border-color 0.2s;
        box-sizing: border-box;
      }
      .bh-input:focus { border-color: #9147ff; }
      .bh-input::placeholder { color: #475569; }

      /* Button */
      .bh-btn {
        background: linear-gradient(135deg, #9147ff, #7c3aed);
        color: white;
        border: none;
        border-radius: 8px;
        padding: 7px 14px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition: opacity 0.2s, transform 0.1s;
        flex-shrink: 0;
      }
      .bh-btn:hover { opacity: 0.85; transform: scale(0.98); }

      .bh-status {
        font-size: 11px;
        padding: 5px 10px;
        border-radius: 6px;
        background: #1a1a2e;
        color: #64748b;
        text-align: center;
        margin-top: 8px;
      }
      .bh-status.on { color: #22c55e; background: #14532d22; }

      .bh-woot-now {
        width: 100%;
        margin-top: 6px;
      }
    `;
    document.head.appendChild(styles);

    // Toggle button
    const toggle = document.createElement('button');
    toggle.id = 'bh-toggle';
    toggle.innerHTML = '⚡';
    toggle.title = 'Borealise Helper';
    toggle.onclick = () => {
      state.visible = !state.visible;
      panel.style.display = state.visible ? 'block' : 'none';
      if (state.visible) panel.style.animation = 'bh-panel-in 0.25s ease';
    };
    document.body.appendChild(toggle);

    // Panel
    const panel = document.createElement('div');
    panel.id = 'bh-panel';
    panel.style.display = 'none';
    state.panel = panel;

    panel.innerHTML = `
      <div class="bh-header">
        <div>
          <div class="bh-header-title">⚡ OrigemWoot</div>
        </div>
      </div>

      <!-- AUTO WOOT -->
      <div class="bh-section">
        <div class="bh-section-title">🎵 Auto Woot</div>
        <div class="bh-row">
          <span class="bh-label">Auto woot on new song</span>
          <label class="bh-switch">
            <input type="checkbox" id="bh-auto-woot">
            <span class="bh-slider"></span>
          </label>
        </div>
        <button class="bh-btn bh-woot-now" id="bh-woot-now">👍 Woot now</button>
        <div class="bh-status" id="bh-woot-status">Auto-woot: OFF</div>
      </div>

      <!-- AFK -->
      <div class="bh-section">
        <div class="bh-section-title">💤 AFK Message</div>
        <div class="bh-row">
          <span class="bh-label">Enable AFK system</span>
          <label class="bh-switch">
            <input type="checkbox" id="bh-afk-toggle">
            <span class="bh-slider"></span>
          </label>
        </div>
        <div class="bh-row" style="margin-top:6px;">
          <span class="bh-label" style="min-width:60px;">Message:</span>
          <input class="bh-input" id="bh-afk-msg" placeholder="AFK, back soon 👋" value="AFK, back soon 👋">
        </div>
        <div class="bh-row" style="margin-top:6px;">
          <span class="bh-label">Delay (min):</span>
          <input class="bh-input" id="bh-afk-delay" type="number" min="1" max="60" value="5" style="max-width:70px;">
        </div>
        <div class="bh-status" id="bh-afk-status">AFK: OFF</div>
      </div>

      <!-- NOTIFICATIONS -->
      <div class="bh-section">
        <div class="bh-section-title">🔔 Notifications</div>
        <div class="bh-row">
          <span class="bh-label">Alert when mentioned (@mention)</span>
          <label class="bh-switch">
            <input type="checkbox" id="bh-alert-mention" checked>
            <span class="bh-slider"></span>
          </label>
        </div>
        <div class="bh-row">
          <span class="bh-label">Alert for new track</span>
          <label class="bh-switch">
            <input type="checkbox" id="bh-alert-track" checked>
            <span class="bh-slider"></span>
          </label>
        </div>
        <button class="bh-btn bh-woot-now" id="bh-notif-perm" style="margin-top:4px;">🔔 Allow system notifications</button>
      </div>

      <!-- BACKGROUND -->
      <div class="bh-section">
        <div class="bh-section-title">🎨 Stage Background</div>
        <div class="bh-row">
          <input class="bh-input" id="bh-bg-url" placeholder="https://... (image URL)">
        </div>
        <div class="bh-row" style="margin-top:6px; gap:6px;">
          <button class="bh-btn" style="flex:1;" id="bh-bg-apply">Apply</button>
          <button class="bh-btn" style="flex:1; background: #2a2a3e;" id="bh-bg-reset">Reset</button>
        </div>
        <div style="margin-top:8px;">
          <div class="bh-section-title" style="margin-bottom:6px;">Quick presets</div>
          <div style="display:flex; flex-wrap:wrap; gap:5px;" id="bh-presets">
            <button class="bh-preset-btn" data-url="https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=1920">🎪 Concert</button>
            <button class="bh-preset-btn" data-url="https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=1920">🎤 Stage</button>
            <button class="bh-preset-btn" data-url="https://images.unsplash.com/photo-1470225620780-dba8ba36b745?w=1920">🌌 Neon</button>
            <button class="bh-preset-btn" data-url="https://images.unsplash.com/photo-1510797215324-95aa89f43c33?w=1920">🌃 City</button>
          </div>
        </div>
      </div>
    `;

    // Preset button styles
    const presetStyle = document.createElement('style');
    presetStyle.textContent = `
      .bh-preset-btn {
        background: #1a1a2e;
        border: 1px solid #2a2a3e;
        color: #94a3b8;
        border-radius: 6px;
        padding: 5px 10px;
        font-size: 11px;
        cursor: pointer;
        transition: border-color 0.2s, color 0.2s;
      }
      .bh-preset-btn:hover {
        border-color: #9147ff;
        color: #9147ff;
      }
    `;
    document.head.appendChild(presetStyle);

    document.body.appendChild(panel);

    // ─── EVENT LISTENERS ───────────────────────────────────────────────────

    // Auto woot toggle
    panel.querySelector('#bh-auto-woot').addEventListener('change', e => {
      state.autoWoot = e.target.checked;
      const status = panel.querySelector('#bh-woot-status');
      status.textContent = `Auto-woot: ${state.autoWoot ? 'ON ✅' : 'OFF'}`;
      status.className = `bh-status${state.autoWoot ? ' on' : ''}`;
      log(`Auto-woot: ${state.autoWoot}`);
    });

    // Woot now
    panel.querySelector('#bh-woot-now').addEventListener('click', () => {
      const btn = getWootBtn();
      if (btn) { btn.click(); showToast('Wooted! 👍', 'success'); }
      else showToast('Woot button not available', 'error');
    });

    // AFK toggle
    panel.querySelector('#bh-afk-toggle').addEventListener('change', e => {
      state.afkEnabled = e.target.checked;
      state.afkMessage = panel.querySelector('#bh-afk-msg').value || state.afkMessage;
      state.afkDelay = parseInt(panel.querySelector('#bh-afk-delay').value) || 5;
      const status = panel.querySelector('#bh-afk-status');
      if (state.afkEnabled) {
        startAfkListener();
        status.textContent = `AFK: ON ✅ (${state.afkDelay} min)`;
        status.className = 'bh-status on';
      } else {
        stopAfkListener();
        status.textContent = 'AFK: OFF';
        status.className = 'bh-status';
      }
    });

    // Alert toggles
    panel.querySelector('#bh-alert-mention').addEventListener('change', e => {
      state.alertMentions = e.target.checked;
    });
    panel.querySelector('#bh-alert-track').addEventListener('change', e => {
      state.alertNewTrack = e.target.checked;
    });

    // Notification permission
    panel.querySelector('#bh-notif-perm').addEventListener('click', () => {
      Notification.requestPermission().then(p => {
        showToast(p === 'granted' ? '✅ Notifications allowed!' : '❌ Denied', p === 'granted' ? 'success' : 'error');
      });
    });

    // Background
    panel.querySelector('#bh-bg-apply').addEventListener('click', () => {
      const url = panel.querySelector('#bh-bg-url').value.trim();
      if (url) applyBackground(url);
      else showToast('Enter image URL!', 'warning');
    });

    panel.querySelector('#bh-bg-reset').addEventListener('click', () => {
      const stage = getStageBackground();
      if (stage) {
        stage.style.backgroundImage = '';
        state.customBg = '';
        showToast('Background reset', 'info');
      }
    });

    // Preset buttons
    panel.querySelectorAll('.bh-preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const url = btn.dataset.url;
        panel.querySelector('#bh-bg-url').value = url;
        applyBackground(url);
      });
    });

    log('Panel built');
  }

  // ─── INIT ──────────────────────────────────────────────────────────────────

  function init() {
    const check = setInterval(() => {
      if (document.querySelector('.app-stage') && document.querySelector('.chat-input__field')) {
        clearInterval(check);
        buildPanel();
        watchChatMentions();
        watchTrackChange();
        // Init lastTrack
        state.lastTrack = getTrackTitle();
        showToast('⚡ Loaded!', 'success');
        log('Initialized!');
      }
    }, 1000);
  }

  // If page is already loaded, or wait
  if (document.readyState === 'complete') {
    init();
  } else {
    window.addEventListener('load', init);
  }

})();
