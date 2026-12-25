// These functions run inside a forum page (Invision Community), so each must be whole by itself.

export function pageKind() {
  if (/just a moment|зачекайте|один момент/i.test(document.title) || document.querySelector("#challenge-form, #challenge-running, [name=cf-turnstile-response]")) return "wait";
  if (document.querySelector("a[href*='/topic/'], [data-role=commentContent]")) return "ready";
  return document.readyState === "complete" && document.querySelector("#elError, .ipsMessage_error, [data-pageapp]") ? "error" : "wait";
}

export function readList() {
  const topics = new Map();
  // Pinned topics, announcements and the side column repeat links; the list itself is what counts.
  const root = document.querySelector("[data-role=tableRows], .cTopicList, .ipsData--topic-list, #ipsLayout_mainArea, main") ?? document.body;
  for (const a of root.querySelectorAll("a[href*='/topic/']")) {
    const id = /\/topic\/(\d+)-/.exec(decodeURIComponent(a.href))?.[1];
    const title = a.textContent.replace(/\s+/g, " ").trim();
    // Links to a page, a date or the last answer carry something after the topic's own address.
    if (!id || !title || /[?&](do|page|tab|comment)=|\/page\/|#/.test(decodeURIComponent(a.href)) || topics.has(id)) continue;
    topics.set(id, { id, title, url: a.href });
  }
  return { topics: [...topics.values()], next: document.querySelector("link[rel=next], a[rel=next]")?.href ?? null };
}

/** On the front page: the sections about rules, by their own name or the name of the category they stand in. Where people only ask or complain is not a rule. */
export function readRuleForums() {
  const RULES = /правил/i, TALK = /питан|скарг|пропоз|обговор|звернен|заяв/i, found = new Map();
  const name = (e) => e.textContent.replace(/\s+/g, " ").trim();
  const add = (a) => {
    const id = /\/forum\/(\d+)-/.exec(decodeURIComponent(a.href))?.[1];
    if (id && name(a) && !TALK.test(name(a)) && !/[?&](do|page)=/.test(decodeURIComponent(a.href)) && !found.has(id)) found.set(id, a.href);
  };
  const links = (root) => [...root.querySelectorAll("a[href*='/forum/']")];
  for (const title of document.querySelectorAll("h1, h2, h3")) {
    const box = RULES.test(name(title)) && title.closest("li, section, article, .ipsBox");
    if (box) links(box).filter((a) => !title.contains(a)).forEach(add);
  }
  for (const a of links(document)) if (RULES.test(name(a)) && !a.closest("h1, h2")) add(a);
  return [...found.values()];
}
/** On a page of a topic: the section it stands in, when that is about rules. */
export function readHome() {
  const a = [...document.querySelectorAll("[data-role=breadcrumbList] a[href*='/forum/'], .ipsBreadcrumb a[href*='/forum/'], [aria-label*=readcrumb] a[href*='/forum/']")].filter((x) => x.textContent.trim()).at(-1);
  return a && /правил/i.test(a.textContent) ? a.href : null;
}

/** The first answers in a row by the same author: long laws take more than one. */
export function readTopic(known) {
  const BLOCK = /^(P|DIV|LI|H[1-6]|TR|BLOCKQUOTE|SECTION|ARTICLE|UL|OL|TABLE|TBODY|PRE|HR|DETAILS|SUMMARY)$/;
  const SKIP = /^(SCRIPT|STYLE|BUTTON|TEMPLATE|NOSCRIPT|SVG|IFRAME)$/i;
  const lines = (root) => {
    const out = [];
    let line = "";
    const end = () => { const s = line.replace(/[\s\u00a0\u200b]+/g, " ").trim(); if (s) out.push(s); line = ""; };
    const walk = (node) => {
      if (node.nodeType === 3) { line += node.data; return; }
      if (node.nodeType !== 1 || SKIP.test(node.tagName) || node.matches(".ipsQuote_citation, .ipsComment_meta, .ipsEdited, [data-role=reactCount]")) return;
      if (node.tagName === "BR") return end();
      const block = BLOCK.test(node.tagName);
      if (block) end();
      for (const child of node.childNodes) walk(child);
      if (node.tagName === "TD" || node.tagName === "TH") line += " ";
      if (block) end();
    };
    walk(root); end();
    return out;
  };
  const text = [];
  let author = known, more = true, first = !known;
  for (const body of document.querySelectorAll("[data-role=commentContent]")) {
    const post = body.closest("article, [data-commentid], .ipsComment, .ipsEntry");
    const link = post?.querySelector("a[href*='/profile/']")?.href ?? "";
    const who = /\/profile\/(\d+)/.exec(decodeURIComponent(link))?.[1] ?? "";
    if (first) { author = who; first = false; }
    else if (!who || who !== author) { more = false; break; }
    text.push(...lines(body));
  }
  return { author, text, more, next: document.querySelector("link[rel=next], a[rel=next]")?.href ?? null };
}

export const sameTopic = (url, id) => Boolean(url) && decodeURIComponent(url).includes(`/topic/${id}-`);
