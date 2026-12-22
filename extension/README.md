# Save to Lexicon

A small extension for Chrome and Edge. Select a word on any page, right-click it and choose
**Save "word" to Lexicon**. Lexicon opens in a new tab with the word and the sentence you found it in.
The toolbar button does the same for the current selection, or just opens Lexicon if nothing is selected.

## Install

1. Download `lexicon-extension.zip` and unzip it somewhere you will keep it. The browser loads the extension from that folder.
2. Open `chrome://extensions` (Chrome) or `edge://extensions` (Edge).
3. Turn on **Developer mode**.
4. Choose **Load unpacked** and pick the unzipped `lexicon-extension` folder.
5. Optional: pin **Save to Lexicon** from the puzzle-piece menu.

To update, replace the files in the folder and press the reload button on the extension's card.

## Permissions and privacy

- `contextMenus` adds the right-click item.
- `activeTab` and `scripting` let it read the selection and the sentence around it, only on the tab where you use it, only when you click.

It has no analytics and loads no remote code. The word (up to 60 characters) and sentence (up to 300) are passed to
lexicon-prc.web.app in the address of the tab it opens, so they also appear in your browser history.

On pages where browsers do not allow extensions to run (settings pages, the web store, PDFs, some embedded frames),
right-clicking saves the word without its sentence, and the toolbar button just opens Lexicon.
