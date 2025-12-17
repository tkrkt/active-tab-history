// サイドパネルのJavaScript

let updateInterval = null;

document.addEventListener("DOMContentLoaded", () => {
  console.log("Side panel loaded");

  // i18nテキストを設定
  document.querySelectorAll('[data-i18n]').forEach(element => {
    const key = element.getAttribute('data-i18n');
    element.textContent = chrome.i18n.getMessage(key);
  });

  loadHistory();
  loadSettings();

  // 履歴更新のメッセージをリッスン
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type === "historyUpdated") {
      loadHistory();
    }
  });

  // 1分ごとに時間表示を更新
  updateInterval = setInterval(() => {
    updateTimeDisplays();
  }, 60000); // 60秒

  // 設定変更イベント
  const maxHistorySizeInput = document.getElementById("max-history-size");
  maxHistorySizeInput.addEventListener("change", () => {
    const value = parseInt(maxHistorySizeInput.value);
    if (value >= 1 && value <= 1000) {
      chrome.storage.local.set({ maxHistorySize: value });
      // バックグラウンドに設定変更を通知
      chrome.runtime.sendMessage({
        type: "settingsUpdated",
        maxHistorySize: value,
      });
    }
  });

  // すべて削除ボタン
  const clearAllButton = document.getElementById("clear-all");
  clearAllButton.addEventListener("click", () => {
    if (confirm(chrome.i18n.getMessage('confirmClearAll'))) {
      chrome.storage.local.set({ tabHistory: [] }, () => {
        loadHistory();
      });
    }
  });
});

// ページを離れるときにタイマーをクリア
window.addEventListener("beforeunload", () => {
  if (updateInterval) {
    clearInterval(updateInterval);
  }
});

// 設定を読み込む
function loadSettings() {
  chrome.storage.local.get(["maxHistorySize"], (result) => {
    const maxSize = result.maxHistorySize || 100;
    document.getElementById("max-history-size").value = maxSize;
  });
}

// 履歴を読み込んで表示
function loadHistory() {
  chrome.storage.local.get(["tabHistory", "maxHistorySize"], (result) => {
    const history = result.tabHistory || [];
    const maxSize = result.maxHistorySize || 100;
    displayHistory(history, maxSize);
  });
}

// 履歴を表示
function displayHistory(history, maxSize) {
  const historyList = document.getElementById("history-list");

  if (history.length === 0) {
    historyList.innerHTML = `<div class="empty-message">${chrome.i18n.getMessage('emptyHistory')}</div>`;
    return;
  }

  const isMaxReached = history.length >= maxSize;

  historyList.innerHTML = history
    .map((item, index) => {
      const date = new Date(item.timestamp);
      const timeString = formatTime(date);
      const fullTimestamp = formatFullTimestamp(date);
      const favIcon =
        item.favIconUrl ||
        'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 16 16%22%3E%3Ctext y=%2214%22 font-size=%2214%22%3E📄%3C/text%3E%3C/svg%3E';

      // 最後のアイテムで最大件数に到達している場合、特別なクラスを追加
      const lastItemClass = (index === history.length - 1 && isMaxReached) ? ' last-item-max' : '';

      return `
      <div class="history-item${lastItemClass}" data-id="${item.id}" data-tab-id="${
        item.tabId
      }" data-url="${escapeHtml(item.url)}" data-timestamp="${item.timestamp}">
        <img class="favicon" src="${escapeHtml(favIcon)}" alt="">
        <div class="item-content">
          <div class="item-title" title="${escapeHtml(
            item.title
          )}">${escapeHtml(item.title)}</div>
          <div class="item-time" title="${fullTimestamp}">${timeString}</div>
        </div>
        <button class="delete-item" data-id="${item.id}" title="${chrome.i18n.getMessage('deleteItem')}">×</button>
      </div>
    `;
    })
    .join("");

  // クリックイベントを追加
  document.querySelectorAll(".history-item").forEach((item) => {
    item.addEventListener("click", (e) => {
      // バツボタンのクリックは除外
      if (!e.target.classList.contains('delete-item')) {
        handleItemClick(item);
      }
    });
  });

  // 削除ボタンのクリックイベント
  document.querySelectorAll(".delete-item").forEach((button) => {
    button.addEventListener("click", (e) => {
      e.stopPropagation(); // 親要素のクリックイベントを防ぐ
      const itemId = parseInt(button.dataset.id);
      deleteHistoryItem(itemId);
    });
  });
}

// 履歴アイテムがクリックされたときの処理
async function handleItemClick(itemElement) {
  const tabId = parseInt(itemElement.dataset.tabId);
  const url = itemElement.dataset.url;

  try {
    // タブIDでタブを取得してみる
    const tab = await chrome.tabs.get(tabId);

    // タブが存在し、かつURLが一致する場合のみアクティブにする
    if (tab && tab.url === url) {
      await chrome.tabs.update(tabId, { active: true });
      await chrome.windows.update(tab.windowId, { focused: true });
      return;
    } else if (tab) {
      // タブは存在するがURLが異なる場合は新しいタブを作成
      console.log("Tab exists but URL has changed, creating new tab");
    }
  } catch (error) {
    // タブが存在しない場合は新しいタブを作成
    console.log("Tab not found, creating new tab");
  }

  // タブが見つからない、またはURLが異なる場合は新規作成
  await chrome.tabs.create({ url: url });
}

// 履歴アイテムを削除
function deleteHistoryItem(itemId) {
  chrome.storage.local.get(["tabHistory"], (result) => {
    let history = result.tabHistory || [];
    // 指定されたIDのアイテムを削除
    history = history.filter(item => item.id !== itemId);
    chrome.storage.local.set({ tabHistory: history }, () => {
      loadHistory();
    });
  });
}

// 時間表示だけを更新する（履歴リスト全体を再読み込みせずに）
function updateTimeDisplays() {
  document.querySelectorAll(".history-item").forEach((item) => {
    const timestamp = parseInt(item.dataset.timestamp);
    const date = new Date(timestamp);
    const timeString = formatTime(date);
    const timeElement = item.querySelector(".item-time");
    if (timeElement) {
      timeElement.textContent = timeString;
      // ツールチップは更新不要（フルタイムスタンプは変わらない）
    }
  });
}

// 完全なタイムスタンプのフォーマット
function formatFullTimestamp(date) {
  return date.toLocaleString("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

// 時刻のフォーマット
function formatTime(date) {
  const now = new Date();
  const diff = now - date;

  // 1分未満
  if (diff < 60000) {
    return chrome.i18n.getMessage('justNow');
  }

  // 1時間未満
  if (diff < 3600000) {
    const minutes = Math.floor(diff / 60000);
    return chrome.i18n.getMessage('minutesAgo', [minutes.toString()]);
  }

  // 今日
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString("ja-JP", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  // 昨日以前
  return date.toLocaleString("ja-JP", {
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// HTMLエスケープ
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}
