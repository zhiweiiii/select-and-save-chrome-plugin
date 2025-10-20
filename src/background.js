// background service worker：增加日志、消息调试、下载后查询路径
const STORAGE_KEY = 'selections';
// const SETTINGS_KEY = 'settings'; // 已移除自动导出功能，保留注释
import { formatTime, findDuplicateIndex } from './common.js'
console.log('[SelectionRecorder] background service worker started');

chrome.runtime.onInstalled.addListener((details) => {
  console.log('[SelectionRecorder] onInstalled', details);
});

// helper：读取 selections
function getStoredSelections(callback) {
  chrome.storage.local.get({ [STORAGE_KEY]: [] }, (res) => {
    callback(res[STORAGE_KEY] || []);
  });
}
function setStoredSelections(arr, callback) {
  const obj = {};
  obj[STORAGE_KEY] = arr;
  chrome.storage.local.set(obj, () => {
    if (callback) callback();
  });
}
function getSettings(callback) {
  // 自动导出设置已移除，不再读取
  callback({});
}
function buildContent(selections) {
  const arr = Array.isArray(selections) ? selections : [];
  const lines = [];
  lines.push('==== 选中记录导出 ====');
  arr.forEach((s, idx) => {
    lines.push(`#${idx + 1}`);
    lines.push(`时间: ${formatTime(s.time || '')}`);
    lines.push(`标题: ${s.title || ''}`);
    lines.push(`URL: ${s.url || ''}`);
    if (Array.isArray(s.tags) && s.tags.length > 0) {
      lines.push(`标签: ${s.tags.join(', ')}`);
    }
    lines.push('文本:');
    lines.push(s.text || '');
    lines.push('');
  });
  return lines.join('\n');
}
function exportSelections(selections, filename = 'selection_log.txt') {
  const content = buildContent(selections);
  const url = 'data:text/plain;charset=utf-8,' + encodeURIComponent(content);
  chrome.downloads.download({
    url,
    filename,
    conflictAction: 'overwrite',
    saveAs: false
  }, (downloadId) => {
    if (chrome.runtime.lastError) {
      console.error('[SelectionRecorder] download error:', chrome.runtime.lastError);
      return;
    }
    console.log('[SelectionRecorder] download started, id=', downloadId);
    // 查询下载项以获得实际保存路径（filename 字段通常是绝对路径）
    chrome.downloads.search({ id: downloadId }, (items) => {
      if (chrome.runtime.lastError) {
        console.warn('[SelectionRecorder] downloads.search error', chrome.runtime.lastError);
        return;
      }
      if (items && items.length) {
        const item = items[0];
        console.log('[SelectionRecorder] download item:', item);
        // item.filename 通常是绝对路径：可以存到 storage 或发送给 popup
        chrome.storage.local.set({ lastDownloadedPath: item.filename }, () => {
          console.log('[SelectionRecorder] saved lastDownloadedPath');
        });
      }
    });
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  try {
    console.log('[SelectionRecorder] onMessage received:', message && message.type, sender && sender.url);
    if (!message || !message.type) return;

    if (message.type === 'selection') {
      // append to storage
      getStoredSelections((arr) => {
        const entry = {
          text: message.text,
          url: message.url,
          title: message.title,
          time: message.time || new Date().toISOString()
        };
        const idx = findDuplicateIndex(arr, entry);
        if (idx >= 0) {
          arr[idx].time = entry.time;
        } else {
          arr.push(entry);
        }
        setStoredSelections(arr, () => {
          console.log('[SelectionRecorder] saved selection:', entry.text.slice(0, 80));
          // 自动导出功能已移除，这里不再触发导出
          sendResponse({ _ok: true });
        });
      });
      return true;
    } else if (message.type === 'export') {
      getStoredSelections((arr) => {
        exportSelections(arr, message.filename || 'selection_log.txt');
        sendResponse({ _ok: true });
      });
      return true;
    } else if (message.type === 'clear') {
      setStoredSelections([], () => {
        sendResponse({ ok: true });
      });
      return true;
    } else if (message.type === 'getSelections') {
      getStoredSelections((arr) => {
        sendResponse({ selections: arr });
      });
      return true;
    } else if (message.type === 'getSettings') {
      // 已移除设置功能
      sendResponse({ settings: {} });
      return true;
    } else if (message.type === 'setSettings') {
      // 已移除设置功能
      sendResponse({ ok: true });
      return true;
    }
  } catch (e) {
    console.error('[SelectionRecorder] onMessage handler error', e);
  }
});