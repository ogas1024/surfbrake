import katex from 'katex'

const MATH_PATTERN = /\$\$([\s\S]+?)\$\$|\$([^$]+?)\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

// MathML 输出由 Firefox 原生渲染，免去在 closed Shadow DOM 里加载 KaTeX 字体和 CSS
function renderMath(tex: string, displayMode: boolean): string {
  return katex.renderToString(tex, { displayMode, output: 'mathml', throwOnError: false, strict: false })
}

export function renderLatex(text: string): string {
  let html = ''
  let last = 0
  for (const m of text.matchAll(MATH_PATTERN)) {
    html += escapeHtml(text.slice(last, m.index))
    const [, block, inline, bracket, paren] = m
    const display = block ?? bracket
    html += display ? renderMath(display.trim(), true) : renderMath(inline ?? paren, false)
    last = m.index + m[0].length
  }
  return html + escapeHtml(text.slice(last))
}
