/* global LiUyeSnapshot, LiUyeFloat, liuyeBrowser */
(() => {
  const assistantSelector = '[data-chatgpt-assistant-response], [data-message-author-role="assistant"]';
  const contentSelector = "[data-response-body], .markdown, [data-message-content]";
  const extractLabel = "提取到浮窗";
  const controls = new WeakMap();
  let selected = null;
  let scanFrame = 0;
  let focusedMessage = "";
  let sourceTimer;

  function getSelectionInAnswer() {
    const selection = window.getSelection();
    if (!selection?.rangeCount || selection.isCollapsed || !selection.toString().trim()) return null;
    const range = selection.getRangeAt(0);
    const closestAnswer = node => (node instanceof Element ? node : node.parentElement)?.closest(assistantSelector);
    const start = closestAnswer(range.startContainer);
    const end = closestAnswer(range.endContainer);
    if (!start || start !== end || start.querySelector(".liuye-capture")?.contains(range.endContainer)) {
      return null;
    }
    return { answer: start, range: range.cloneRange() };
  }

  function updateSelection() {
    const previous = selected?.answer;
    selected = getSelectionInAnswer();
    if (previous && previous !== selected?.answer) {
      const button = controls.get(previous);
      if (button && !button.disabled) button.textContent = extractLabel;
    }
    const button = controls.get(selected?.answer);
    if (button && !button.disabled) button.textContent = "提取选中段落";
  }

  function snapshot(answer, range) {
    if (range) return range.cloneContents();
    const section = document.createDocumentFragment();
    const parts = [...answer.querySelectorAll(contentSelector)].filter(
      part => !answer.contains(part.parentElement.closest(contentSelector))
    );
    for (const part of parts.length ? parts : [answer]) section.append(part.cloneNode(true));
    return section;
  }

  function sourceKey(answer) {
    return answer.closest("[data-message-id]")?.dataset.messageId
      || answer.closest("[data-turn-key]")?.dataset.turnKey
      || answer.getAttribute("data-chatgpt-search-message-ids")?.trim().split(/\s+/)[0]
      || "";
  }

  async function capture(answer, button) {
    if (button.disabled) return;
    const range = selected?.answer === answer ? selected.range : null;
    const items = LiUyeSnapshot.capture(snapshot(answer, range), location.href);
    const content = LiUyeSnapshot.render(items, location.href);
    const text = LiUyeSnapshot.readableText(content);
    if (!text) return;
    const heading = content.querySelector("h1, h2, h3");
    const first = content.querySelector("p, li");
    const title = ((heading || first)?.textContent || text).replace(/\s+/g, " ").trim();
    button.disabled = true;
    button.textContent = "正在保存…";

    try {
      const response = await liuyeBrowser.runtime.sendMessage({
        type: "save-extract",
        extract: {
          title: title.length > 66 ? `${title.slice(0, 65)}…` : title,
          text,
          content: items,
          conversation: document.title.replace(/\s*[-–|]\s*ChatGPT$/, ""),
          messageId: sourceKey(answer),
          kind: range ? "selection" : "answer"
        }
      });
      if (!response?.ok) throw new Error(response?.error || "保存失败，请重试。");
      LiUyeFloat.show(response.id);
      button.textContent = "已提取";
    } catch (error) {
      button.textContent = "保存失败，点击重试";
      button.title = error.message;
    } finally {
      setTimeout(() => {
        button.disabled = false;
        button.textContent = selected?.answer === answer ? "提取选中段落" : extractLabel;
      }, 1000);
    }
  }

  function scanAnswers() {
    scanFrame = 0;
    for (const answer of document.querySelectorAll(assistantSelector)) {
      if (controls.get(answer)?.isConnected || !answer.textContent.trim()
          || answer.parentElement.closest(assistantSelector)) continue;
      answer.querySelector(":scope > .liuye-capture")?.remove();
      const wrapper = document.createElement("div");
      wrapper.className = "liuye-capture";
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = extractLabel;
      button.addEventListener("mousedown", event => event.preventDefault());
      button.addEventListener("click", () => capture(answer, button));
      wrapper.append(button);
      answer.append(wrapper);
      controls.set(answer, button);
    }
    findSource();
  }

  function highlightSource(id) {
    const escaped = CSS.escape(id);
    const node = document.querySelector(
      `[data-message-id="${escaped}"], [data-turn-key="${escaped}"], [data-chatgpt-search-message-ids~="${escaped}"]`
    );
    if (!node) return false;
    node.scrollIntoView({ block: "start", behavior: "instant" });
    node.classList.add("liuye-origin");
    clearTimeout(sourceTimer);
    sourceTimer = setTimeout(() => node.classList.remove("liuye-origin"), 2200);
    return true;
  }

  function findSource() {
    const id = location.hash.match(/^#liuye=([A-Za-z0-9_-]{1,128})$/)?.[1];
    if (id && id !== focusedMessage && highlightSource(id)) focusedMessage = id;
  }

  liuyeBrowser.runtime.onMessage.addListener((message, sender, respond) => {
    if (message?.type === "show-library") {
      LiUyeFloat.show();
      respond(true);
      return;
    }
    if (message?.type !== "locate-source-in-chat") return undefined;
    try {
      const source = new URL(message.source);
      const id = source.hash.match(/^#liuye=([A-Za-z0-9_-]{1,128})$/)?.[1];
      const samePage = source.origin === location.origin && source.pathname === location.pathname
        && source.search === location.search;
      const located = Boolean(id && samePage && highlightSource(id));
      if (located) LiUyeFloat.minimize();
      respond(located);
    } catch {
      respond(false);
    }
  });

  const observer = new MutationObserver(records => {
    const relevant = records.some(record => !record.target.parentElement?.closest(".liuye-capture")
      && !(record.target instanceof Element && record.target.closest(".liuye-capture")));
    if (relevant && !scanFrame) scanFrame = requestAnimationFrame(scanAnswers);
  });
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  document.addEventListener("selectionchange", updateSelection);
  window.addEventListener("hashchange", () => {
    focusedMessage = "";
    findSource();
  });
  scanAnswers();
})();
