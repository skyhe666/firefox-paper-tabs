/* global LiUyeSnapshot */
const liuyeBrowser = globalThis.browser ?? globalThis.chrome;
const byId = id => document.getElementById(id);
const extractID = new URL(location.href).searchParams.get("id");
const isFloating = window.top !== window;
const dateFormat = new Intl.DateTimeFormat("zh-CN", { dateStyle: "medium" });
const storagePrefix = "extract:";
let records = [];
let record;
let draft;

function dateText(timestamp) {
  return dateFormat.format(new Date(timestamp));
}

function getRecordURL(id) {
  return `reader.html?id=${encodeURIComponent(id)}`;
}

function cardFor(extract) {
  const card = document.createElement("a");
  card.className = "card";
  card.href = getRecordURL(extract.id);
  card.target = isFloating ? "_self" : "_blank";
  card.rel = "noopener";

  const meta = document.createElement("div");
  meta.className = "card-meta";
  const kind = document.createElement("span");
  kind.className = "kind";
  kind.textContent = extract.kind === "selection" ? "段落" : "完整回答";
  const time = document.createElement("time");
  time.dateTime = new Date(extract.createdAt).toISOString();
  time.textContent = dateText(extract.createdAt);
  meta.append(kind, time);

  const title = document.createElement("h2");
  title.textContent = extract.title;
  const preview = document.createElement("p");
  preview.textContent = (extract.note || extract.editedText || extract.text).replace(/\s+/g, " ").slice(0, 160);
  const footer = document.createElement("div");
  footer.className = "card-footer";
  const origin = document.createElement("span");
  origin.textContent = extract.conversation || "ChatGPT";
  const arrow = document.createElement("span");
  arrow.setAttribute("aria-hidden", "true");
  arrow.textContent = isFloating ? "›" : "↗";
  footer.append(origin, arrow);
  card.append(meta, title, preview, footer);
  return card;
}

function renderLibrary() {
  const query = byId("search").value.trim().toLocaleLowerCase();
  const matches = records.filter(extract =>
    [extract.title, extract.editedText ?? extract.text, extract.note, extract.conversation]
      .join("\n").toLocaleLowerCase().includes(query)
  );
  byId("count").textContent = query ? `${matches.length} 条匹配` : `${records.length} 条摘录`;
  byId("cards").replaceChildren(...matches.map(cardFor));
  const empty = byId("library-empty");
  empty.hidden = matches.length > 0;
  empty.textContent = query
    ? "没有找到匹配的摘录。"
    : "在 ChatGPT 的回答下点击「提取到浮窗」，这里就会留下你的第一条摘录。";
}

async function loadLibrary() {
  const stored = await liuyeBrowser.storage.local.get(null);
  records = Object.entries(stored)
    .filter(([key, value]) => key.startsWith(storagePrefix) && value?.id)
    .map(([, value]) => value)
    .sort((first, second) => second.createdAt - first.createdAt);
  renderLibrary();
}

function showError(message) {
  byId("error").textContent = message;
  byId("error").hidden = false;
}

function setTitle(title) {
  byId("title").textContent = title;
  document.title = `${title} · 留页`;
}

function report(message) {
  byId("status").textContent = message;
}

async function changeRecord(type, fields = {}) {
  const response = await liuyeBrowser.runtime.sendMessage({ type, id: record.id, ...fields });
  if (!response?.ok) throw new Error(response?.error || "操作失败，请重试。");
  return response.record;
}

function showBody(items, editing = false) {
  const content = LiUyeSnapshot.render(items, record.source);
  const first = content.querySelector("h1, h2, h3");
  if (!editing && first && first.textContent.trim() === record.title
      && first.parentElement.firstElementChild === first) {
    first.remove();
  }
  byId("body").replaceChildren(...content.childNodes);
}

function showNotes(note, editing = false) {
  byId("notes").hidden = !editing && !note;
  byId("note-text").hidden = editing;
  byId("note-text").textContent = note;
  byId("note-input").hidden = !editing;
}

function renderReader(extract) {
  setTitle(extract.title);
  byId("kind").textContent = extract.kind === "selection" ? "段落摘录" : "完整回答";
  byId("saved").dateTime = new Date(extract.createdAt).toISOString();
  byId("saved").textContent = dateText(extract.createdAt);
  byId("conversation").textContent = extract.conversation && extract.conversation !== "ChatGPT"
    ? `ChatGPT / ${extract.conversation}` : "ChatGPT";
  byId("source").href = extract.source;

  showNotes(extract.note || "");
  showBody(extract.editedContent ?? extract.content);
  byId("reader").hidden = false;
}

function warnUnsaved(event) {
  event.preventDefault();
  event.returnValue = "";
}

function markDraftChanged(bodyChanged = false) {
  if (bodyChanged) draft.bodyChanged = true;
  window.addEventListener("beforeunload", warnUnsaved);
}

function startEditing() {
  draft = { revision: record.editRevision || 0, bodyChanged: false };
  byId("reader-actions").hidden = true;
  byId("edit-actions").hidden = false;
  byId("restore-original").hidden = record.editedContent == null;
  byId("edit-status").textContent = "";
  byId("body-label").hidden = false;
  showBody(record.editedContent ?? record.content, true);
  const body = byId("body");
  body.contentEditable = "true";
  body.setAttribute("role", "textbox");
  body.setAttribute("aria-multiline", "true");
  showNotes(record.note || "", true);
  byId("note-input").value = record.note || "";
  byId("note-input").focus();
}

function finishEditing(message) {
  draft = undefined;
  window.removeEventListener("beforeunload", warnUnsaved);
  const body = byId("body");
  body.removeAttribute("contenteditable");
  body.removeAttribute("role");
  body.removeAttribute("aria-multiline");
  byId("body-label").hidden = true;
  byId("edit-actions").hidden = true;
  byId("reader-actions").hidden = false;
  renderReader(record);
  report(message);
  byId("edit").focus({ preventScroll: true });
}

function insertPlainText(event) {
  event.preventDefault();
  const text = event.clipboardData?.getData("text/plain");
  const selection = window.getSelection();
  if (!text || !selection?.rangeCount) return;
  const range = selection.getRangeAt(0);
  if (!byId("body").contains(range.commonAncestorContainer)) return;

  const fragment = document.createDocumentFragment();
  const lines = text.split(/\r\n|\n|\r/);
  for (const [index, line] of lines.entries()) {
    if (index) fragment.append(document.createElement("br"));
    fragment.append(document.createTextNode(line));
  }
  const last = fragment.lastChild;
  range.deleteContents();
  range.insertNode(fragment);
  range.setStartAfter(last);
  range.collapse(true);
  markDraftChanged(true);
}

async function saveEditing() {
  const save = byId("save-edit");
  if (save.disabled) return;
  const body = byId("body");
  let content = record.editedContent ?? null;
  let text = record.editedText ?? null;
  if (draft.bodyChanged) {
    content = LiUyeSnapshot.capture(body, record.source);
    text = LiUyeSnapshot.readableText(body);
    if (JSON.stringify(content) === JSON.stringify(record.content)) {
      content = null;
      text = null;
    }
  }
  const note = byId("note-input").value.trim();
  if (!(text ?? record.text).trim() && !note) {
    byId("edit-status").textContent = "请保留一点正文或笔记。";
    return;
  }
  const controls = [save, byId("cancel-edit"), byId("restore-original"), byId("note-input")];
  for (const control of controls) control.disabled = true;
  body.contentEditable = "false";
  try {
    record = await changeRecord("edit-extract", { content, text, note, expectedRevision: draft.revision });
    finishEditing("已保存修改");
  } catch (error) {
    byId("edit-status").textContent = error.message;
    body.contentEditable = "true";
  } finally {
    for (const control of controls) control.disabled = false;
  }
}

function bindEditor(key) {
  byId("edit").addEventListener("click", startEditing);
  byId("body").addEventListener("input", () => markDraftChanged(true));
  byId("body").addEventListener("paste", insertPlainText);
  byId("body").addEventListener("drop", event => {
    if (draft) event.preventDefault();
  });
  byId("note-input").addEventListener("input", () => markDraftChanged());
  byId("restore-original").addEventListener("click", () => {
    showBody(record.content, true);
    markDraftChanged(true);
    byId("edit-status").textContent = "已恢复原文，保存后生效。";
  });
  byId("save-edit").addEventListener("click", saveEditing);
  byId("cancel-edit").addEventListener("click", () => {
    finishEditing("已取消修改");
    liuyeBrowser.storage.local.get(key).then(stored => {
      if (!draft && stored[key]) {
        record = stored[key];
        renderReader(record);
      }
    }).catch(() => {});
  });
  liuyeBrowser.storage.onChanged.addListener((changes, area) => {
    if (draft || area !== "local" || !changes[key]) return;
    if (changes[key].newValue) {
      record = changes[key].newValue;
      renderReader(record);
    } else {
      byId("reader").hidden = true;
      showError("这条摘录已删除。");
    }
  });
}

async function init() {
  document.documentElement.classList.toggle("floating-reader", isFloating);
  try {
    if (extractID === null) {
      await loadLibrary();
      byId("library").hidden = false;
      byId("search").addEventListener("input", renderLibrary);
      liuyeBrowser.storage.onChanged.addListener((changes, area) => {
        if (area === "local" && Object.keys(changes).some(key => key.startsWith(storagePrefix))) {
          loadLibrary().catch(() => showError("暂时无法更新摘录。"));
        }
      });
      return;
    }

    byId("back-to-library").hidden = false;
    const key = `${storagePrefix}${extractID}`;
    record = (await liuyeBrowser.storage.local.get(key))[key];
    if (!record) {
      showError("这条摘录已删除或无法找到。");
      return;
    }
    renderReader(record);
    bindEditor(key);

    byId("copy").addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(record.editedText ?? record.text);
        report("已复制");
      } catch {
        report("复制失败，可以选中正文后复制。");
      }
    });

    if (isFloating) {
      byId("open-tab").href = getRecordURL(record.id);
      byId("open-tab").hidden = false;
      byId("rename").closest("details").hidden = true;
      byId("source").textContent = "查看原回答";
      byId("source").addEventListener("click", async event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        try {
          const located = await liuyeBrowser.runtime.sendMessage({ type: "locate-source", source: record.source });
          if (!located) await liuyeBrowser.tabs.create({ url: record.source });
        } catch {
          report("暂时无法打开原回答，请重试。");
        }
      });
      return;
    }

    const renameDialog = byId("rename-dialog");
    const nameInput = byId("name-input");
    byId("rename").addEventListener("click", () => {
      byId("rename").closest("details").open = false;
      nameInput.value = record.title;
      renameDialog.returnValue = "cancel";
      renameDialog.showModal();
      nameInput.select();
    });
    renameDialog.addEventListener("close", async () => {
      const title = nameInput.value.trim();
      if (renameDialog.returnValue !== "save" || !title || title === record.title) return;
      try {
        record = await changeRecord("rename-extract", { title });
        setTitle(title);
        report("已重命名");
      } catch {
        report("重命名失败，请重试。");
      }
    });

    const removeDialog = byId("remove-dialog");
    byId("remove").addEventListener("click", () => {
      byId("remove").closest("details").open = false;
      removeDialog.returnValue = "cancel";
      removeDialog.showModal();
    });
    removeDialog.addEventListener("close", async () => {
      if (removeDialog.returnValue !== "remove") return;
      try {
        await changeRecord("remove-extract");
        location.replace("reader.html");
      } catch {
        report("删除失败，请重试。");
      }
    });
  } catch {
    showError("暂时无法打开摘录，请刷新后重试。");
  }
}
init();
