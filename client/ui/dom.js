export const $ = (id) => document.getElementById(id);

export function element(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  node.append(...children);
  return node;
}

export const cssColor = (hex) => `#${hex.toString(16).padStart(6, '0')}`;

// writes only on change, so a HUD updated every frame costs no layout
export function setText(node, text) {
  const value = String(text);
  if (node.textContent !== value) node.textContent = value;
}

export function setHidden(node, hidden) {
  // the attribute, since SVG elements have no `hidden` property
  if (node.hasAttribute('hidden') !== !!hidden) node.toggleAttribute('hidden', !!hidden);
}
