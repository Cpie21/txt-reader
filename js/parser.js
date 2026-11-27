/* TXT → book. Encoding sniffing (BOM · strict UTF-8 · GB18030), a front-matter block
   (书籍信息 / 书名： / 作者： / 【简介】 …), chapter headings (第N章 · 序章 · 番外 · Chapter N …),
   volume lines folded into the chapter after them, and paragraphs with their indent stripped. */
(function () {
  "use strict";

  function decode(buf) {
    const b = new Uint8Array(buf);
    if (b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf) return new TextDecoder("utf-8").decode(b.subarray(3));
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b.subarray(2));
    if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b.subarray(2));
    try {
      return new TextDecoder("utf-8", { fatal: true }).decode(b);
    } catch (e) {
      try {
        return new TextDecoder("gb18030").decode(b);
      } catch (e2) {
        return new TextDecoder("utf-8").decode(b);
      }
    }
  }

  const NUM = "0-9０-９零〇一二两三四五六七八九十百千万壹贰叁肆伍陆柒捌玖拾佰仟";
  // 第N章 — a separator after the heading word, or (章 only) a short line that isn't a sentence
  const RE_CH_SEP = new RegExp(`^第[${NUM}]+[章节回卷集部篇幕话]([\\s　:：、.·\\-—]|$)`);
  const RE_CH_TIGHT = new RegExp(`^第[${NUM}]+章\\S`);
  const RE_VOL = new RegExp(`^(第[${NUM}]+[卷部集篇]|卷[${NUM}]+)([\\s　:：、.·]|$)`);
  const RE_SPECIAL = /^(序章|序言|序幕|序|楔子|引子|引言|前言|尾声|后记|终章|完本感言|完结感言|番外|外传|特别篇)([\s　:：、.·\-—0-9一二三四五六七八九十]|$)/;
  const RE_EN = /^(chapter|ch\.?|part|prologue|epilogue)\s*[0-9ivxlc]*\b/i;
  const RE_SENTENCE_END = /[。！？!?…”"」，,；;]$/;
  const RE_RULE = /^[\s\-—_=*~～―─━]{3,}$/;
  const RE_DOTS = /^[\s.。…·•]{3,}$/;

  function isHeading(line) {
    if (line.length > 60) return false;
    if (RE_CH_SEP.test(line)) return true;
    if (RE_CH_TIGHT.test(line) && line.length <= 30 && !RE_SENTENCE_END.test(line)) return true;
    if (RE_SPECIAL.test(line) && line.length <= 30 && !RE_SENTENCE_END.test(line)) return true;
    if (RE_EN.test(line) && line.length <= 50 && !/[.!?]$/.test(line)) return true;
    return false;
  }

  const META_KEYS = {
    书名: "title", 作者: "author", 原名: "original", 连载状态: "status", 状态: "status",
    字数: "words", 章节数: "chapterCount", 最后更新时间: "updated", 更新时间: "updated",
    阅读量: "reads", 分类: "category", 类型: "category", 标签: "tags", 来源: "source",
  };

  function titleFromName(name) {
    const base = (name || "").replace(/\.(txt|text)$/i, "").trim();
    const m = base.match(/^《?(.+?)》?\s*[-－—_]\s*([^-－—_]+)$/);
    if (m) return { title: m[1].trim(), author: m[2].trim() };
    const m2 = base.match(/^《(.+?)》(?:作者[:：]?\s*(.+))?$/);
    if (m2) return { title: m2[1].trim(), author: (m2[2] || "").trim() };
    return { title: base, author: "" };
  }

  function parse(text, filename) {
    text = text.replace(/\r\n?/g, "\n").replace(/ /g, " ").replace(/﻿/g, "");
    const lines = text.split("\n");
    const meta = {};
    const intro = [];
    const front = [];
    const chapters = [];
    let cur = null;
    let inIntro = false;
    let seenChapter = false;

    for (const raw of lines) {
      const line = raw.replace(/^[\s　]+|[\s　]+$/g, "");
      if (!line) continue;
      if (!seenChapter) {
        if (RE_RULE.test(line)) { inIntro = false; continue; }
        if (RE_DOTS.test(line)) continue;
        // front matter: "键：值"
        const kv = line.match(/^([一-龥A-Za-z ]{2,10}?)\s*[:：]\s*(.*)$/);
        if (kv && !inIntro) {
          const key = META_KEYS[kv[1].trim()];
          if (key) { meta[key] = kv[2].trim(); continue; }
          // an unknown key inside the info block (书籍 ID：…)
          if (Object.keys(meta).length && kv[2].length < 40) continue;
        }
        if (/^(书籍信息|作品信息|小说信息|图书信息)$/.test(line)) continue;
        const introHead = line.match(/^[【\[〖]?\s*(简介|内容简介|作品简介|内容介绍|文案)\s*[】\]〗]?\s*[:：]?\s*(.*)$/);
        if (introHead && line.length < 40 + (introHead[2] || "").length) {
          inIntro = true;
          if (introHead[2]) intro.push(introHead[2]);
          continue;
        }
      }
      if (isHeading(line)) {
        seenChapter = true;
        inIntro = false;
        // a volume line straight before this heading becomes the heading's volume
        const vol = cur && cur.volOnly && cur.paras.length === 0 ? cur.title : null;
        if (vol) chapters.pop();
        if (RE_VOL.test(line) && !/[章节回]/.test(line.slice(0, 8))) {
          cur = { title: line, paras: [], volOnly: true };
        } else {
          cur = { title: line, paras: [] };
          if (vol) cur.vol = vol;
        }
        chapters.push(cur);
        continue;
      }
      if (RE_RULE.test(line)) continue;
      if (!seenChapter) {
        (inIntro ? intro : front).push(line);
        continue;
      }
      cur.paras.push(line);
      if (cur.volOnly) delete cur.volOnly;
    }
    // empty headings (a list of chapters at the top, a stray volume) carry no text
    let list = chapters.filter((c) => c.paras.length > 0);

    // nothing that looks like a chapter: cut the text into even parts at paragraph breaks
    if (list.length === 0) {
      const all = front.concat(intro.splice(0));
      list = [];
      let part = null, size = 0;
      for (const p of all) {
        if (!part || size > 6000) {
          part = { title: String(list.length + 1), paras: [] };
          list.push(part);
          size = 0;
        }
        part.paras.push(p);
        size += p.length;
      }
      front.length = 0;
    } else if (front.length && front.join("").length > 80) {
      // text before the first heading that isn't front matter: keep it as a prologue
      if (!intro.length && !meta.title) list.unshift({ title: "序", paras: front.splice(0) });
      else if (!intro.length) intro.push(...front.splice(0));
    }

    const fromName = titleFromName(filename);
    const title = meta.title || fromName.title || "未命名";
    const author = meta.author || fromName.author || "";
    let chars = 0;
    for (const c of list) for (const p of c.paras) chars += p.length;
    return {
      title,
      author,
      meta,
      intro,
      chapters: list.map((c) => {
        const o = { title: c.title, paras: c.paras };
        if (c.vol) o.vol = c.vol;
        return o;
      }),
      chars,
    };
  }

  const RE_SPLIT_ZH = new RegExp(`^第([${NUM}]+)[章节回卷集部篇幕话][\\s　:：、.·\\-—]*(.*)$`);
  const RE_SPLIT_EN = /^(?:chapter|ch\.?)\s*([0-9ivxlc]+)[\s:.\-—]*(.*)$/i;
  const RE_SPLIT_NUM = /^\d+$/;

  /** "第12章 标题" → { no: "12", name: "标题" } */
  function splitTitle(t) {
    const m = t.match(RE_SPLIT_ZH);
    if (m) return { no: m[1], name: m[2] || "" };
    const e = t.match(RE_SPLIT_EN);
    if (e) return { no: e[1], name: e[2] || "" };
    if (RE_SPLIT_NUM.test(t)) return { no: t, name: "" };
    return { no: "", name: t };
  }

  function hash(str) {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i += Math.max(1, Math.floor(str.length / 4096))) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    return (h >>> 0).toString(36);
  }

  window.TXT = { decode, parse, splitTitle, hash };
})();
