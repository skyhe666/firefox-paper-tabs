const LiUyeSnapshot = (() => {
  const mathNamespace = "http://www.w3.org/1998/Math/MathML";
  const htmlTags = new Set(
    "a b blockquote br caption code dd del details div dl dt em h1 h2 h3 h4 h5 h6 hr i kbd li mark ol p pre s samp small span strong sub summary sup table tbody td th thead tfoot tr u ul".split(" ")
  );
  const mathTags = new Set(
    "math maction menclose merror mfenced mfrac mi mmultiscripts mn mo mover mpadded mphantom mroot mrow ms mspace msqrt mstyle msub msubsup msup mtable mtd mtext mtr munder munderover semantics".split(" ")
  );
  const mathAttributes = new Set(
    "accent accentunder columnalign columnlines columnspacing columnspan display displaystyle fence form linethickness lspace mathvariant maxsize minsize movablelimits notation rowalign rowlines rowspacing rowspan rspace scriptlevel separator stretchy symmetric width height depth".split(" ")
  );
  const discard = "script, style, iframe, object, embed, button, form, input, textarea, select, svg, canvas, audio, video, template, .katex-html, .liuye-capture, .sr-only, [hidden], [data-copy-button]";

  function safeAttributes(tag, isMath, attributes, baseURL) {
    if (isMath) return attributes.filter(([name]) => mathAttributes.has(name));

    const saved = [];
    for (const [name, value] of attributes) {
      if (name === "href" && tag === "a") {
        try {
          const url = new URL(value, baseURL);
          if (["http:", "https:", "mailto:"].includes(url.protocol)) saved.push(["href", url.href]);
        } catch {
          // Preserve the link text if its destination cannot be resolved.
        }
      }
      if (name === "class" && value.split(/\s+/).some(part => part === "katex-display" || part === "math-display")) {
        saved.push(["class", "math-display"]);
      }
      if (name === "open" && tag === "details") saved.push(["open", ""]);
      if (["colspan", "rowspan", "start", "value"].includes(name) && /^-?\d{1,5}$/.test(value)) {
        saved.push([name, value]);
      }
    }
    return saved;
  }

  function capture(source, baseURL) {
    function collect(node, items) {
      if (node.nodeType === Node.TEXT_NODE) {
        items.push(node.nodeValue);
        return;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) {
        for (const child of node.childNodes) collect(child, items);
        return;
      }

      const tag = node.localName;
      const isMath = node.namespaceURI === mathNamespace;
      if (node.matches('[role="checkbox"], input[type="checkbox"]')) {
        const checked = node.getAttribute("aria-checked") === "true" || node.checked === true;
        items.push(checked ? "☑ " : "☐ ");
        return;
      }
      if (node.matches(discard) || (isMath && !mathTags.has(tag))) return;
      if (tag === "img") {
        const alt = node.getAttribute("alt")?.trim();
        if (alt) items.push(alt);
        return;
      }

      let children = items;
      if (isMath || htmlTags.has(tag)) {
        const attributes = [...node.attributes].map(({ name, value }) => [name, value]);
        children = [];
        items.push({ tag, isMath, attributes: safeAttributes(tag, isMath, attributes, baseURL), children });
      }
      for (const child of node.childNodes) collect(child, children);
    }

    const items = [];
    for (const node of source.childNodes) collect(node, items);
    return items;
  }

  function render(items, baseURL) {
    const container = document.createElement("div");

    function append(item, target) {
      if (typeof item === "string") {
        target.append(document.createTextNode(item));
        return;
      }

      const { tag, isMath, attributes, children } = item;
      if (!(isMath ? mathTags : htmlTags).has(tag)) return;
      const element = isMath
        ? document.createElementNS(mathNamespace, tag)
        : document.createElement(tag);
      for (const [name, value] of safeAttributes(tag, isMath, attributes, baseURL)) {
        element.setAttribute(name, value);
      }
      if (tag === "a" && element.hasAttribute("href")) {
        element.target = "_blank";
        element.rel = "noopener noreferrer";
      }
      for (const child of children) append(child, element);
      target.append(element);
    }

    for (const item of items) append(item, container);
    return container;
  }

  function readableText(node) {
    const content = node.cloneNode(true);
    for (const br of content.querySelectorAll("br")) br.replaceWith("\n");
    for (const block of content.querySelectorAll("div, p, h1, h2, h3, h4, h5, h6, li, pre, tr, blockquote, hr")) {
      block.after("\n");
    }
    for (const cell of content.querySelectorAll("td, th")) cell.after("\t");
    return content.textContent.replace(/\n{3,}/g, "\n\n").trim();
  }

  return { capture, render, readableText };
})();
