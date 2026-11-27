// The inspector's side panel: small builders for rows of controls. No styling here: public/css/inspector.css.

export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids);
  return e;
}

const hex = (c) => `#${c.toString(16).padStart(6, '0')}`;

export class Panel {
  constructor(root) {
    this.root = root;
    this.at = root;
  }

  clear() {
    this.root.replaceChildren();
    this.at = this.root;
  }

  section(title) {
    const s = el('section', {}, el('h2', { text: title }));
    this.root.append(s);
    this.at = s;
    return s;
  }

  row(label, ...controls) {
    const r = el('label', { class: 'row' }, el('span', { text: label }), ...controls);
    this.at.append(r);
    return r;
  }

  // options: [[value, text]]
  select(label, options, value, onChange) {
    const s = el('select', { onchange: () => onChange(s.value) });
    for (const [v, text] of options) s.append(el('option', { value: v, text, selected: String(v) === String(value) }));
    this.row(label, s);
    return s;
  }

  range(label, { min, max, step = 0.01, value, digits = 2 }, onChange) {
    const out = el('output', { text: Number(value).toFixed(digits) });
    const input = el('input', { type: 'range', min, max, step, value });
    input.addEventListener('input', () => {
      out.textContent = Number(input.value).toFixed(digits);
      onChange(Number(input.value));
    });
    this.row(label, input, out);
    // set it from outside without firing
    return {
      input,
      set(v) { input.value = v; out.textContent = Number(v).toFixed(digits); },
    };
  }

  number(label, value, onChange, extra = []) {
    const input = el('input', { type: 'number', value, step: 1 });
    input.addEventListener('change', () => onChange(Number(input.value)));
    this.row(label, input, ...extra);
    return input;
  }

  // items: [[key, text, value]]
  checks(items, onChange) {
    const box = el('div', { class: 'checks' });
    for (const [key, text, value] of items) {
      const c = el('input', { type: 'checkbox', checked: !!value, onchange: () => onChange(key, c.checked) });
      box.append(el('label', {}, c, text));
    }
    this.at.append(box);
    return box;
  }

  // items: [[key, text]]; with `selected`, a group where one is on
  buttons(items, onClick, selected) {
    const box = el('div', { class: 'buttons' });
    const all = items.map(([key, text, title]) => {
      const b = el('button', { text, title, class: String(key) === String(selected) ? 'on' : null });
      b.addEventListener('click', () => {
        if (selected !== undefined) for (const o of all) o.classList.toggle('on', o === b);
        onClick(key);
      });
      box.append(b);
      return b;
    });
    this.at.append(box);
    return { box, buttons: all, select(key) { all.forEach((b, i) => b.classList.toggle('on', String(items[i][0]) === String(key))); } };
  }

  swatches(colors, value, onClick) {
    const box = el('div', { class: 'swatches' });
    const all = colors.map((c, i) => {
      const b = el('button', { title: `${i}: ${hex(c)}`, class: i === value ? 'on' : null });
      b.style.background = hex(c);
      b.addEventListener('click', () => {
        for (const o of all) o.classList.toggle('on', o === b);
        onClick(i);
      });
      box.append(b);
      return b;
    });
    this.at.append(box);
    return box;
  }

  readout() {
    const pre = el('pre', { class: 'readout' });
    this.at.append(pre);
    return pre;
  }

  note(text) {
    const p = el('p', { class: 'note', text });
    this.at.append(p);
    return p;
  }

  // a scrolling list of choices: items [[key, text]]
  list(items, selected, onClick) {
    const box = el('div', { class: 'list' });
    const all = items.map(([key, text]) => {
      const b = el('button', { text, class: key === selected ? 'on' : null });
      b.addEventListener('click', () => {
        for (const o of all) o.classList.toggle('on', o === b);
        onClick(key);
      });
      box.append(b);
      return b;
    });
    this.at.append(box);
    return box;
  }

  legend(entries) {
    const box = el('div', { class: 'legend' });
    for (const [color, text] of entries) {
      const i = el('i');
      i.style.background = color;
      box.append(el('span', {}, i, text));
    }
    this.at.append(box);
  }
}

export { hex };
