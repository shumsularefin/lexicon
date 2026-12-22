importScripts('extract.js');

const MENU_ID = 'save-to-lexicon';

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU_ID, title: 'Save "%s" to Lexicon', contexts: ['selection'] });
  });
});

// Reads the selection in the page. Resolves to null where Chrome does not allow
// scripts (browser pages, the web store, the PDF viewer, some embedded frames).
async function readPage(target) {
  try {
    const results = await chrome.scripting.executeScript({ target, func: extractSelection });
    const hit = results.find(r => r.result && r.result.word);
    return hit ? hit.result : null;
  } catch (e) {
    return null;
  }
}

function openLexicon(url, tab) {
  const options = { url };
  if (tab && tab.index >= 0) options.index = tab.index + 1;
  if (tab && tab.windowId >= 0) options.windowId = tab.windowId;
  return chrome.tabs.create(options).catch(() => chrome.tabs.create({ url }));
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_ID) return;
  const page = tab && tab.id >= 0 ? await readPage({ tabId: tab.id, frameIds: [info.frameId || 0] }) : null;
  await openLexicon(buildUrl(info.selectionText, page && page.sentence), tab);
});

chrome.action.onClicked.addListener(async tab => {
  const page = await readPage({ tabId: tab.id, allFrames: true });
  await openLexicon(buildUrl(page && page.word, page && page.sentence), tab);
});
