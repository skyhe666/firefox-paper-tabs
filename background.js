const liuyeBrowser = globalThis.browser ?? globalThis.chrome;
const readerURL = liuyeBrowser.runtime.getURL("reader.html");
const allowedHosts = new Set(["chatgpt.com", "chat.openai.com"]);
let pendingExtractChange = Promise.resolve();

liuyeBrowser.action.onClicked.addListener(async tab => {
  try {
    const shown = await liuyeBrowser.tabs.sendMessage(tab.id, { type: "show-library" });
    if (shown) return;
  } catch {
    // The toolbar still opens the library on pages outside ChatGPT.
  }
  await liuyeBrowser.tabs.create({ url: readerURL });
});

liuyeBrowser.runtime.onMessage.addListener((message, sender, respond) => {
  const result = handleMessage(message, sender);
  if (!result) return undefined;
  result.then(respond, () => respond({ ok: false, error: "无法处理请求，请重试。" }));
  return true;
});

function handleMessage(message, sender) {
  if (message?.type === "save-extract") return saveExtract(message.extract, sender);
  if (sender.url?.split("?")[0] !== readerURL) return undefined;
  if (message?.type === "locate-source" && sender.tab?.id != null) {
    return liuyeBrowser.tabs.sendMessage(sender.tab.id, {
      type: "locate-source-in-chat",
      source: message.source
    }).catch(() => false);
  }
  if (["edit-extract", "rename-extract", "remove-extract"].includes(message?.type)) {
    const result = pendingExtractChange.then(() => changeExtract(message));
    pendingExtractChange = result.catch(() => {});
    return result;
  }
  return undefined;
}

async function changeExtract(message) {
  try {
    if (typeof message.id !== "string" || !/^[a-f0-9-]{36}$/.test(message.id)) {
      throw new Error("找不到这条摘录。");
    }
    const key = `extract:${message.id}`;
    const current = (await liuyeBrowser.storage.local.get(key))[key];
    if (!current) throw new Error("这条摘录可能已在别处删除。");

    if (message.type === "remove-extract") {
      await liuyeBrowser.storage.local.remove(key);
      return { ok: true };
    }

    let update;
    if (message.type === "rename-extract") {
      const title = typeof message.title === "string" ? message.title.trim().slice(0, 120) : "";
      if (!title) throw new Error("请输入摘录标题。");
      update = { title };
    } else {
      const revision = current.editRevision || 0;
      if (message.expectedRevision !== revision) {
        throw new Error("这条摘录已在另一处更新。请先复制当前修改，再重新打开摘录。");
      }
      if ((message.content !== null && !Array.isArray(message.content))
          || (message.text !== null && typeof message.text !== "string")
          || typeof message.note !== "string") {
        throw new Error("无法保存这次修改。");
      }
      update = {
        editedContent: message.content,
        editedText: message.text,
        note: message.note,
        editRevision: revision + 1
      };
    }
    const record = { ...current, ...update };
    await liuyeBrowser.storage.local.set({ [key]: record });
    return { ok: true, record };
  } catch (error) {
    return { ok: false, error: error.message || "保存失败，请重试。" };
  }
}

async function saveExtract(extract, sender) {
  try {
    const source = new URL(sender.url);
    if (source.protocol !== "https:" || !allowedHosts.has(source.hostname)) {
      throw new Error("请在 ChatGPT 对话中提取回答。");
    }
    if (
      typeof extract?.title !== "string" ||
      !Array.isArray(extract?.content) ||
      !extract.content.length
    ) {
      throw new Error("这段回答还没有可保存的内容。");
    }

    const id = crypto.randomUUID();
    const messageId = typeof extract.messageId === "string"
      && /^[A-Za-z0-9_-]{1,128}$/.test(extract.messageId) ? extract.messageId : "";
    source.hash = messageId ? `liuye=${messageId}` : "";
    const record = {
      id,
      title: extract.title.trim().slice(0, 120) || "ChatGPT 回答",
      content: extract.content,
      text: typeof extract.text === "string" ? extract.text : "",
      conversation: typeof extract.conversation === "string"
        ? extract.conversation.trim().slice(0, 160) : "",
      source: source.href,
      kind: extract.kind === "selection" ? "selection" : "answer",
      createdAt: Date.now()
    };

    await liuyeBrowser.storage.local.set({ [`extract:${id}`]: record });
    return { ok: true, id };
  } catch (error) {
    return { ok: false, error: error.message || "保存失败，请重试。" };
  }
}
