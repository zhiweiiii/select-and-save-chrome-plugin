// 改进版 content script：在 sendMessage 抛出 "Extension context invalidated" 时安静回退到 chrome.storage
(() => {
  const DEBOUNCE_MS = 200;
  let lastSelection = '';
  let debounceTimer = null;

  function getSelectionText() {
    try {
      const sel = window.getSelection();
      if (!sel) return '';
      return sel.toString().trim();
    } catch (e) {
      return '';
    }
  }

  function normalizeText(s) { return (s || '').trim().replace(/\s+/g, ' '); }
  function findDuplicateIndex(arr, entry) {
    const norm = normalizeText(entry.text).toLowerCase();
    const url = entry.url || '';
    for (let i = 0; i < arr.length; i++) {
      const e = arr[i];
      if (normalizeText(e.text).toLowerCase() === norm && (e.url || '') === url) return i;
    }
    return -1;
  }

  function fallbackSaveToStorage(entry) {
    try {
      const STORAGE_KEY = 'selections';
      chrome.storage.local.get({ [STORAGE_KEY]: [] }, (res) => {
        const arr = res[STORAGE_KEY] || [];
        const idx = findDuplicateIndex(arr, entry);
        if (idx >= 0) {
          arr[idx].time = entry.time;
        } else {
          arr.push(entry);
        }
        const obj = {};
        obj[STORAGE_KEY] = arr;
        chrome.storage.local.set(obj, () => {
          // 只做简短日志，避免在异常情况下打印大量信息
          // console.log('[SelectionRecorder] fallback saved to storage');
        });
      });
    } catch (e) {
      // 极少发生：storage 也不可用时不再继续抛错
    }
  }

  function sendToBackground(payload) {
    // 检查 runtime 接口是否存在并且 extension id 存在（避免在扩展被卸载/重载时调用）
    const runtimeAvailable = (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.sendMessage === 'function' && chrome.runtime.id);
    if (!runtimeAvailable) {
      // 直接回退到 storage
      fallbackSaveToStorage({
        text: payload.text,
        url: payload.url,
        title: payload.title,
        time: payload.time
      });
      return;
    }

    try {
      chrome.runtime.sendMessage(payload, (resp) => {
        if (chrome.runtime.lastError) {
          // 后台可能没有响应或在重启，回退到 storage
          fallbackSaveToStorage({
            text: payload.text,
            url: payload.url,
            title: payload.title,
            time: payload.time
          });
          return;
        }
        // 可选：background 确认后不需要额外动作
      });
    } catch (err) {
      // sendMessage 在某些时刻会同步抛出 "Extension context invalidated."
      // 不把 err 对象直接打印以免控制台堆栈干扰，直接回退到 storage
      fallbackSaveToStorage({
        text: payload.text,
        url: payload.url,
        title: payload.title,
        time: payload.time
      });
      return;
    }
  }

  function notifySelection() {
    const text = getSelectionText();
    if (!text) return;
    if (text === lastSelection) return;
    lastSelection = text;

    const payload = {
      type: 'selection',
      text,
      url: location.href,
      title: document.title || '',
      time: new Date().toISOString()
    };

    // 先尝试优雅地发送给后台，若失败则 fallbackSaveToStorage
    sendToBackground(payload);
  }

  function scheduleNotify() {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      try {
        notifySelection();
      } catch (e) {
        // 容错：若 notifySelection 抛错，尽量不往控制台输出原始异常
      } finally {
        debounceTimer = null;
      }
    }, DEBOUNCE_MS);
  }

  document.addEventListener('mouseup', scheduleNotify, true);
  document.addEventListener('keyup', scheduleNotify, true);
  document.addEventListener('selectionchange', scheduleNotify, true);

  // 暴露手动触发，便于在 Console 测试
  try {
    window.__SelectionRecorder_triggerNow = () => {
      scheduleNotify();
    };
  } catch (e) {}

})();