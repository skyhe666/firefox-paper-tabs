const liuyeBrowser = globalThis.browser ?? globalThis.chrome;
const LiUyeFloat = (() => {
  document.querySelector("body > .liuye-float[popover]")?.remove();
  let panel;
  let frame;
  let toggle;
  let position;
  let drag;

  function button(label, title, action) {
    const control = document.createElement("button");
    control.type = "button";
    control.textContent = label;
    control.title = title;
    control.setAttribute("aria-label", title);
    control.addEventListener("click", action);
    return control;
  }

  function setMinimized(minimized) {
    if (!panel) return;
    panel.classList.toggle("liuye-minimized", minimized);
    toggle.textContent = minimized ? "＋" : "−";
    const label = minimized ? "展开浮窗" : "收起浮窗";
    toggle.title = label;
    toggle.setAttribute("aria-label", label);
    toggle.setAttribute("aria-expanded", String(!minimized));
    fitPosition();
  }

  function fitPosition() {
    if (!position || !panel?.matches(":popover-open")) return;
    const box = panel.getBoundingClientRect();
    const width = Math.max(0, window.innerWidth - box.width - 10);
    const height = Math.max(0, window.innerHeight - box.height - 10);
    panel.style.left = `${Math.min(Math.max(10, position.left), width)}px`;
    panel.style.top = `${Math.min(Math.max(10, position.top), height)}px`;
    panel.style.right = "auto";
    panel.style.bottom = "auto";
  }

  function addDragHandle(handle) {
    handle.addEventListener("pointerdown", event => {
      if (event.button !== 0) return;
      const box = panel.getBoundingClientRect();
      drag = { offsetX: event.clientX - box.left, offsetY: event.clientY - box.top };
      handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener("pointermove", event => {
      if (!drag) return;
      position = { left: event.clientX - drag.offsetX, top: event.clientY - drag.offsetY };
      fitPosition();
    });
    handle.addEventListener("lostpointercapture", () => {
      drag = undefined;
    });
    window.addEventListener("resize", fitPosition);
  }

  function buildPanel() {
    panel = document.createElement("section");
    panel.className = "liuye-float";
    panel.popover = "manual";
    panel.setAttribute("aria-label", "留页浮窗");

    const toolbar = document.createElement("div");
    toolbar.className = "liuye-float-toolbar";
    const handle = document.createElement("div");
    handle.className = "liuye-float-handle";
    handle.textContent = "留页";
    addDragHandle(handle);
    const library = button("摘录库", "打开摘录库", () => show());
    library.className = "liuye-float-library";
    toggle = button("−", "收起浮窗", () => setMinimized(!panel.classList.contains("liuye-minimized")));
    toggle.setAttribute("aria-expanded", "true");
    const close = button("×", "关闭浮窗", () => panel.hidePopover());
    toolbar.append(handle, library, toggle, close);

    frame = document.createElement("iframe");
    frame.title = "留页摘录阅读区";
    frame.referrerPolicy = "no-referrer";
    frame.allow = "clipboard-write";
    panel.append(toolbar, frame);
    document.body.append(panel);
  }

  function show(id) {
    if (!panel?.isConnected) buildPanel();
    const url = new URL(liuyeBrowser.runtime.getURL("reader.html"));
    if (id) url.searchParams.set("id", id);
    frame.src = url.href;
    if (!panel.matches(":popover-open")) panel.showPopover();
    setMinimized(false);
  }

  return { show, minimize: () => setMinimized(true) };
})();
