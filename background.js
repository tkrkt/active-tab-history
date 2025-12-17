// バックグラウンドスクリプト

// 拡張機能のインストール時
chrome.runtime.onInstalled.addListener(() => {
  console.log("Extension installed");
  // 初期化
  chrome.storage.local.get(["tabHistory", "maxHistorySize"], (result) => {
    if (!result.tabHistory) {
      chrome.storage.local.set({ tabHistory: [] });
    }
    if (!result.maxHistorySize) {
      chrome.storage.local.set({ maxHistorySize: 100 });
    }
  });
});

// サイドパネルの動作設定
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => console.error(error));

// サイドパネルからのメッセージを処理
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "settingsUpdated" && message.maxHistorySize) {
    // 設定変更時に既存の履歴をトリミング
    chrome.storage.local.get(["tabHistory"], (result) => {
      let history = result.tabHistory || [];
      if (history.length > message.maxHistorySize) {
        history = history.slice(0, message.maxHistorySize);
        chrome.storage.local.set({ tabHistory: history }, () => {
          // サイドパネルに更新を通知
          chrome.runtime
            .sendMessage({ type: "historyUpdated" })
            .catch(() => {});
        });
      }
    });
  }
});

// 履歴に追加する共通関数
function addToHistory(tab) {
  // タブ情報が取得できない場合はスキップ
  if (!tab.url) {
    return;
  }

  const historyItem = {
    id: Date.now(), // ユニークID
    tabId: tab.id,
    url: tab.url,
    title: tab.title || tab.url,
    favIconUrl: tab.favIconUrl || "",
    timestamp: Date.now(),
  };

  // 履歴を取得して新しいアイテムを追加
  chrome.storage.local.get(["tabHistory", "maxHistorySize"], (result) => {
    let history = result.tabHistory || [];
    const maxSize = result.maxHistorySize || 100;

    // 新しいアイテムを先頭に追加
    history.unshift(historyItem);

    // 最大サイズを超えたら古いものを削除
    if (history.length > maxSize) {
      history = history.slice(0, maxSize);
    }

    // 保存
    chrome.storage.local.set({ tabHistory: history });

    // サイドパネルに更新を通知
    chrome.runtime.sendMessage({ type: "historyUpdated" }).catch(() => {
      // サイドパネルが開いていない場合はエラーになるが無視
    });
  });
}

// タブがアクティブになったときの処理
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  try {
    const tab = await chrome.tabs.get(activeInfo.tabId);
    addToHistory(tab);
  } catch (error) {
    console.error("Error handling tab activation:", error);
  }
});

// 履歴の最新アイテムのfaviconを更新する関数
function updateLatestFavicon(tabId, url, favIconUrl) {
  if (!favIconUrl) return;

  chrome.storage.local.get(["tabHistory"], (result) => {
    let history = result.tabHistory || [];

    // 同じtabIdとURLの最新のアイテムを探して更新
    const index = history.findIndex(
      (item) => item.tabId === tabId && item.url === url
    );

    if (index !== -1 && !history[index].favIconUrl) {
      history[index].favIconUrl = favIconUrl;
      chrome.storage.local.set({ tabHistory: history });

      // サイドパネルに更新を通知
      chrome.runtime.sendMessage({ type: "historyUpdated" }).catch(() => {});
    }
  });
}

// タブが更新されたとき（ページ遷移など）の処理
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  // 読み込みが完了したときに処理
  if (changeInfo.status === "complete") {
    try {
      addToHistory(tab);
    } catch (error) {
      console.error("Error handling tab update:", error);
    }
  }

  // faviconが更新されたときに既存の履歴を更新
  if (changeInfo.favIconUrl) {
    try {
      updateLatestFavicon(tabId, tab.url, changeInfo.favIconUrl);
    } catch (error) {
      console.error("Error updating favicon:", error);
    }
  }
});
