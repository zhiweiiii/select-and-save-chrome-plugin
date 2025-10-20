import { formatTime, findDuplicateIndex, sortByTimeDesc } from '../src/common.js'
// popup logic：显示最近 10 条并支持“更多/收起”，并增加超时回退与调试日志
console.log('[SelectionRecorder][popup] script load');

document.addEventListener('DOMContentLoaded', () => {
  const listEl = document.getElementById('list');
  const exportBtn = document.getElementById('exportBtn');
  const clearBtn = document.getElementById('clearBtn');
  // 已移除自动导出功能，不再需要 autoDownload 复选框
  const statusEl = document.getElementById('status');
  const lastPathEl = document.getElementById('lastDownloadedPath');
  const countInfoEl = document.getElementById('countInfo');
  const moreBtn = document.getElementById('moreBtn');
  const searchInput = document.getElementById('searchInput');
  let currentQuery = '';

  if (!listEl) {
    console.error('[SelectionRecorder][popup] Missing #list element - popup HTML mismatch?');
    return;
  }

  let showingAll = false;
  let latestSelections = []; // raw array from storage

  function setStatus(text, isError = false) {
    statusEl.textContent = text || '';
    statusEl.style.color = isError ? 'red' : '';
  }

  function matchesQuery(s, q) {
    const query = (q || '').trim().toLowerCase();
    if (!query) return true;
    const tokens = query.split(/\s+/).filter(Boolean);
    const tags = Array.isArray(s.tags) ? s.tags.map(t => t.toLowerCase()) : [];
    const fields = [
      (s.text || '').toLowerCase(),
      (s.title || '').toLowerCase(),
      (s.url || '').toLowerCase(),
      tags.join(' ')
    ];
    return tokens.every(tok => {
      if (tok.startsWith('#')) {
        const t = tok.slice(1);
        return tags.some(tag => tag.includes(t));
      }
      return fields.some(f => f.includes(tok));
    });
  }

  function renderList(allSelections) {
    const sorted = sortByTimeDesc(allSelections || []);
    latestSelections = sorted;
    const total = sorted.length;
    const filtered = currentQuery ? sorted.filter(s => matchesQuery(s, currentQuery)) : sorted;
    const matchedTotal = filtered.length;
    countInfoEl.textContent = `（共 ${total} 条${currentQuery ? `，匹配 ${matchedTotal} 条` : ''}）`;

    let toShow = filtered;
    if (!showingAll) toShow = filtered.slice(0, 10);

    listEl.innerHTML = '';
    if (!toShow || toShow.length === 0) {
      listEl.innerHTML = '<div>（无记录）</div>';
    } else {
      toShow.forEach((s) => {
        const div = document.createElement('div');
        div.className = 'entry';
        const meta = document.createElement('div');
        meta.className = 'meta';
        meta.textContent = `${formatTime(s.time) || ''} · ${s.title || ''} · ${s.url || ''}`;
        const text = document.createElement('div');
        text.className = 'text';
        text.textContent = s.text || '';
        const tags = document.createElement('div');
        tags.className = 'tags';
        const currentTags = Array.isArray(s.tags) ? s.tags : [];
        tags.textContent = `标签：${currentTags.join(', ')}`;

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'tag-input';
        input.placeholder = '输入标签，逗号分隔';
        input.value = currentTags.join(', ');

        const saveBtn = document.createElement('button');
        saveBtn.className = 'tag-save';
        saveBtn.textContent = '保存标签';
        saveBtn.addEventListener('click', () => {
          const raw = input.value || '';
          const arr = raw.split(',').map(t => t.trim()).filter(t => t.length > 0);
          const unique = Array.from(new Set(arr));
          chrome.storage.local.get({ selections: [] }, (res) => {
            if (chrome.runtime.lastError) {
              console.error('[SelectionRecorder][popup] storage.get error', chrome.runtime.lastError);
              setStatus('保存标签失败：' + chrome.runtime.lastError.message, true);
              return;
            }
            const list = res.selections || [];
            const idx = findDuplicateIndex(list, s);
            if (idx >= 0) {
              list[idx].tags = unique;
              chrome.storage.local.set({ selections: list }, () => {
                if (chrome.runtime.lastError) {
                  console.error('[SelectionRecorder][popup] storage.set error', chrome.runtime.lastError);
                  setStatus('保存标签失败：' + chrome.runtime.lastError.message, true);
                  return;
                }
                setStatus('标签已保存');
                setTimeout(() => setStatus(''), 1000);
              });
            } else {
              setStatus('未找到对应记录，无法保存标签', true);
            }
          });
        });

        const delBtn = document.createElement('button');
        delBtn.className = 'delete-btn';
        delBtn.textContent = '删除';
        delBtn.addEventListener('click', () => {
          if (!confirm('确定删除该条记录吗？')) return;
          chrome.storage.local.get({ selections: [] }, (res) => {
            if (chrome.runtime.lastError) {
              console.error('[SelectionRecorder][popup] storage.get error', chrome.runtime.lastError);
              setStatus('删除失败：' + chrome.runtime.lastError.message, true);
              return;
            }
            const list = res.selections || [];
            const idx = findDuplicateIndex(list, s);
            if (idx >= 0) {
              list.splice(idx, 1);
              chrome.storage.local.set({ selections: list }, () => {
                if (chrome.runtime.lastError) {
                  console.error('[SelectionRecorder][popup] storage.set error', chrome.runtime.lastError);
                  setStatus('删除失败：' + chrome.runtime.lastError.message, true);
                  return;
                }
                setStatus('已删除');
                setTimeout(() => setStatus(''), 1000);
              });
            } else {
              setStatus('未找到该记录，可能已被删除', true);
            }
          });
        });

        div.appendChild(meta);
        div.appendChild(text);
        div.appendChild(tags);
        div.appendChild(input);
        div.appendChild(saveBtn);
        div.appendChild(delBtn);
        listEl.appendChild(div);
      });
    }

    if (matchedTotal > 10) {
      moreBtn.style.display = 'inline-block';
      moreBtn.textContent = showingAll ? '收起' : `更多（显示全部 ${matchedTotal} 条）`;
    } else {
      moreBtn.style.display = 'none';
    }
  }

  // 直接从 storage 读取，避免依赖后台消息和超时回退
  function loadSelections() {
    chrome.storage.local.get({ selections: [] }, (res) => {
      if (chrome.runtime.lastError) {
        console.error('[SelectionRecorder][popup] storage.get error', chrome.runtime.lastError);
        setStatus('获取记录失败：' + chrome.runtime.lastError.message, true);
        renderList([]);
        return;
      }
      const arr = res.selections || [];
      console.log('[SelectionRecorder][popup] loadSelections from storage', arr.length);
      renderList(arr);
      setStatus('');
    });
  }

  // 已移除自动导出设置逻辑

  function loadLastDownloadedPath() {
    chrome.storage.local.get(['lastDownloadedPath'], (res) => {
      if (chrome.runtime.lastError) {
        console.warn('[SelectionRecorder][popup] storage.get lastDownloadedPath error', chrome.runtime.lastError);
        return;
      }
      lastPathEl.textContent = res && res.lastDownloadedPath ? ('上次保存：' + res.lastDownloadedPath) : '';
    });
  }

  exportBtn.addEventListener('click', () => {
    setStatus('开始导出...');
    exportBtn.disabled = true;
    chrome.runtime.sendMessage({ type: 'export' }, (resp) => {
      if (chrome.runtime.lastError) {
        console.warn('[SelectionRecorder][popup] export sendMessage error', chrome.runtime.lastError);
        setStatus('导出请求失败：' + chrome.runtime.lastError.message, true);
        exportBtn.disabled = false;
        return;
      }
      setStatus('导出已触发，等待下载完成...');
    });
  });

  clearBtn.addEventListener('click', () => {
    if (!confirm('确定要清空所有已记录的选中文本吗？')) return;
    chrome.runtime.sendMessage({ type: 'clear' }, (resp) => {
      if (chrome.runtime.lastError) {
        console.warn('[SelectionRecorder][popup] clear error', chrome.runtime.lastError);
        setStatus('清空失败：' + chrome.runtime.lastError.message, true);
        return;
      }
      if (resp && resp.ok) {
        loadSelections();
        setStatus('已清空记录');
      } else {
        setStatus('清空失败', true);
      }
    });
  });

  // 已移除自动导出设置事件绑定

  moreBtn.addEventListener('click', () => {
    showingAll = !showingAll;
    renderList(latestSelections);
  });
  
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      currentQuery = (searchInput.value || '').trim().toLowerCase();
      showingAll = false;
      renderList(latestSelections);
    });
  }
  

  chrome.runtime.onMessage.addListener((message) => {
    if (!message || !message.type) return;
    if (message.type === 'downloadComplete') {
      setStatus('导出完成');
      lastPathEl.textContent = message.path ? ('上次保存：' + message.path) : '';
      exportBtn.disabled = false;
      loadSelections();
    } else if (message.type === 'downloadError') {
      setStatus('导出失败：' + (message.error || ''), true);
      if (message.path) lastPathEl.textContent = '路径：' + message.path;
      exportBtn.disabled = false;
    }
  });

  // 监听 storage 变化，确保列表与设置实时刷新
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes.selections) {
      const arr = changes.selections.newValue || [];
      renderList(arr);
    }
    if (changes.lastDownloadedPath) {
      const path = changes.lastDownloadedPath.newValue || '';
      lastPathEl.textContent = path ? ('上次保存：' + path) : '';
    }
    // 已移除自动导出设置，忽略 settings 的变化
  });

  // 初次加载
  loadSelections();
  loadLastDownloadedPath();
});

// 删除文件末尾的顶层事件绑定，避免引用未定义的 searchInput
// （该逻辑已在 DOMContentLoaded 内注册）