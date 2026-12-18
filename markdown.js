/* Turns an AI reply (Markdown + LaTeX maths) into page elements.
   Nothing from the reply is ever inserted as HTML, so a reply cannot add scripts or styles.
   Maths is drawn by KaTeX, which is kept in lib/katex so it works without internet. */
(() => {
  const el = (tag, props) => Object.assign(document.createElement(tag), props);
  const OPEN = '\uE000';
  const CLOSE = '\uE001';

  /* ---------- Maths (KaTeX) ---------- */
  let katexLoading;

  function loadKatex() {
    if (window.katex) return Promise.resolve(true);
    katexLoading = katexLoading || new Promise(resolve => {
      document.head.append(el('link', { rel: 'stylesheet', href: '/lib/katex/katex.min.css' }));
      document.head.append(el('script', {
        src: '/lib/katex/katex.min.js',
        onload: () => resolve(!!window.katex),
        onerror: () => resolve(false)
      }));
    });
    return katexLoading;
  }

  function drawMath(span) {
    try {
      window.katex.render(span.dataset.tex, span, {
        displayMode: span.dataset.display === '1',
        throwOnError: false,
        strict: 'ignore'
      });
      span.classList.remove('math-raw');
    } catch (error) {}
  }

  /* Until KaTeX is ready the formula shows as plain TeX, then it is swapped */
  function mathNode(entry) {
    if (!entry) return document.createTextNode('');
    if (entry.literal) return document.createTextNode(entry.literal);

    const span = el('span', {
      className: 'math math-raw' + (entry.display ? ' math-display' : ''),
      textContent: entry.tex
    });
    span.dataset.tex = entry.tex;
    span.dataset.display = entry.display ? '1' : '';
    if (window.katex) drawMath(span);
    return span;
  }

  /* Pulls $...$, $$...$$, \(...\) and \[...\] out of the text and leaves a marker behind.
     Code is skipped, and "$5 and $10" is not mistaken for a formula. */
  const MATH = new RegExp([
    '```[\\s\\S]*?```',
    '`[^`\\n]+`',
    '\\\\\\$',
    '\\$\\$([\\s\\S]+?)\\$\\$',
    '\\\\\\[([\\s\\S]+?)\\\\\\]',
    '\\\\\\(([\\s\\S]+?)\\\\\\)',
    '\\$(?!\\s)([^$\\n]+?)(?<!\\s)\\$(?!\\d)'
  ].join('|'), 'g');

  function pullMath(text, maths) {
    return text.replace(MATH, (all, d1, d2, i1, i2) => {
      if (all === '\\$') maths.push({ literal: '$' });
      else if (d1 === undefined && d2 === undefined && i1 === undefined && i2 === undefined) return all;
      else maths.push({ tex: (d1 ?? d2 ?? i1 ?? i2).trim(), display: d1 !== undefined || d2 !== undefined });
      return OPEN + (maths.length - 1) + CLOSE;
    });
  }

  /* ---------- Inline: bold, italic, code, links ---------- */
  const INLINE = new RegExp([
    OPEN + '(\\d+)' + CLOSE,                          // 1 maths
    '`([^`]+)`',                                      // 2 code
    '\\*\\*(?=\\S)(.+?)(?<=\\S)\\*\\*',               // 3 bold
    '(?<!\\w)__(?=\\S)(.+?)(?<=\\S)__(?!\\w)',        // 4 bold
    '~~(?=\\S)(.+?)(?<=\\S)~~',                       // 5 strike
    '\\*(?=[^\\s*])(.+?)(?<=[^\\s*])\\*',             // 6 italic
    '(?<!\\w)_(?=[^\\s_])(.+?)(?<=[^\\s_])_(?!\\w)',  // 7 italic
    '\\[([^\\]]+)\\]\\((https?:\\/\\/[^\\s)]+)\\)',   // 8, 9 link
    '(https?:\\/\\/[^\\s<>"\']+[^\\s<>"\'.,;:!?)])'   // 10 bare web address
  ].join('|'), 'g');

  function plain(text, parent) {
    text.split('\n').forEach((line, i) => {
      if (i) parent.append(el('br'));
      if (line) parent.append(document.createTextNode(line));
    });
  }

  function wrap(tag, text, parent, maths, props) {
    const node = el(tag, props);
    inline(text, node, maths);
    parent.append(node);
  }

  function link(url, text, parent, maths) {
    wrap('a', text, parent, maths, { href: url, target: '_blank', rel: 'noopener noreferrer' });
  }

  function inline(text, parent, maths) {
    let last = 0;

    for (const m of text.matchAll(INLINE)) {
      if (m.index > last) plain(text.slice(last, m.index), parent);
      last = m.index + m[0].length;

      if (m[1] !== undefined) parent.append(mathNode(maths[Number(m[1])]));
      else if (m[2] !== undefined) parent.append(el('code', { textContent: m[2] }));
      else if (m[3] !== undefined || m[4] !== undefined) wrap('strong', m[3] ?? m[4], parent, maths);
      else if (m[5] !== undefined) wrap('del', m[5], parent, maths);
      else if (m[6] !== undefined || m[7] !== undefined) wrap('em', m[6] ?? m[7], parent, maths);
      else if (m[8] !== undefined) link(m[9], m[8], parent, maths);
      else link(m[10], m[10], parent, maths);
    }
    if (last < text.length) plain(text.slice(last), parent);
  }

  /* ---------- Blocks: paragraphs, lists, headings, tables, quotes, code ---------- */
  const FENCE = /^\s*```\s*([\w+#.-]*)\s*$/;
  const HEADING = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/;
  const RULE = /^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/;
  const QUOTE = /^\s{0,3}>\s?(.*)$/;
  const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
  const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

  const indentOf = line => line.match(/^\s*/)[0].length;
  const startsBlock = line => FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line) || ITEM.test(line);

  function splitRow(line) {
    let s = line.trim();
    if (s.startsWith('|')) s = s.slice(1);
    if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
    return s.split(/(?<!\\)\|/).map(cell => cell.trim().replace(/\\\|/g, '|'));
  }

  function table(lines, i, parent, maths) {
    const head = splitRow(lines[i]);
    const align = splitRow(lines[i + 1]).map(c =>
      c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : c.startsWith(':') ? 'left' : '');
    const box = el('table');
    const thead = el('thead');
    const tbody = el('tbody');
    const headRow = el('tr');

    head.forEach((cell, n) => {
      const th = el('th');
      if (align[n]) th.style.textAlign = align[n];
      inline(cell, th, maths);
      headRow.append(th);
    });
    thead.append(headRow);

    i += 2;
    while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
      const cells = splitRow(lines[i]);
      const row = el('tr');
      head.forEach((_, n) => {
        const td = el('td');
        if (align[n]) td.style.textAlign = align[n];
        inline(cells[n] || '', td, maths);
        row.append(td);
      });
      tbody.append(row);
      i++;
    }

    box.append(thead, tbody);
    const scroller = el('div', { className: 'md-table' });
    scroller.append(box);
    parent.append(scroller);
    return i;
  }

  function list(lines, i, parent, maths) {
    const first = ITEM.exec(lines[i]);
    const base = first[1].length;
    const ordered = /\d/.test(first[2]);
    const box = el(ordered ? 'ol' : 'ul');
    if (ordered && parseInt(first[2], 10) !== 1) box.start = parseInt(first[2], 10);

    while (i < lines.length) {
      /* a blank line between items doesn't end the list */
      if (!lines[i].trim()) {
        let j = i;
        while (j < lines.length && !lines[j].trim()) j++;
        const next = j < lines.length && ITEM.exec(lines[j]);
        if (next && next[1].length === base && /\d/.test(next[2]) === ordered) { i = j; continue; }
        break;
      }

      const m = ITEM.exec(lines[i]);
      if (!m || m[1].length !== base || /\d/.test(m[2]) !== ordered) break;

      const li = el('li');
      const nested = [];
      inline(m[3], li, maths);
      i++;

      /* lines indented deeper belong to this item (sub-lists, extra paragraphs) */
      while (i < lines.length) {
        if (!lines[i].trim()) {
          let j = i;
          while (j < lines.length && !lines[j].trim()) j++;
          if (j < lines.length && indentOf(lines[j]) > base) { nested.push(''); i++; continue; }
          break;
        }
        if (indentOf(lines[i]) <= base) break;
        nested.push(lines[i]);
        i++;
      }

      if (nested.length) blocks(nested, li, maths);
      box.append(li);
    }

    parent.append(box);
    return i;
  }

  function blocks(lines, parent, maths) {
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      let m;

      if (!line.trim()) { i++; continue; }

      if (FENCE.test(line)) {
        const body = [];
        i++;
        while (i < lines.length && !FENCE.test(lines[i])) body.push(lines[i++]);
        i++;
        const pre = el('pre');
        pre.append(el('code', { textContent: body.join('\n') }));
        parent.append(pre);
        continue;
      }

      if ((m = HEADING.exec(line))) {
        wrap('h' + Math.min(m[1].length + 2, 6), m[2], parent, maths, { className: 'md-h' });
        i++;
        continue;
      }

      if (RULE.test(line)) { parent.append(el('hr')); i++; continue; }

      if (QUOTE.test(line)) {
        const inner = [];
        while (i < lines.length && QUOTE.test(lines[i])) inner.push(QUOTE.exec(lines[i++])[1]);
        const quote = el('blockquote');
        blocks(inner, quote, maths);
        parent.append(quote);
        continue;
      }

      if (ITEM.test(line)) { i = list(lines, i, parent, maths); continue; }

      if (line.includes('|') && i + 1 < lines.length && lines[i + 1].includes('-') && TABLE_SEP.test(lines[i + 1])) {
        i = table(lines, i, parent, maths);
        continue;
      }

      const para = [];
      while (i < lines.length && lines[i].trim() && !(para.length && startsBlock(lines[i]))) para.push(lines[i++]);
      wrap('p', para.join('\n'), parent, maths);
    }
  }

  /* ---------- Public: fill an element with a formatted reply ---------- */
  window.renderMarkdown = function renderMarkdown(target, text) {
    const maths = [];
    const clean = String(text ?? '').replace(/[\uE000\uE001]/g, '').replace(/\r\n?/g, '\n');

    target.replaceChildren();
    blocks(pullMath(clean, maths).split('\n'), target, maths);

    if (!window.katex && target.querySelector('.math-raw')) {
      loadKatex().then(ok => {
        if (ok) target.querySelectorAll('.math-raw').forEach(drawMath);
      });
    }
  };
})();
