// WCAG 2.2 contrast audit for the current page. Paste into the browser console (or run via a
// test tool). Reports every visible text element whose contrast with its real background is
// under 4.5:1 (normal text) or 3:1 (large text: 24px+, or 18.66px+ at weight 700).
(() => {
  const parse = (c) => {
    const m = c.match(/rgba?\(([^)]+)\)/)
    if (!m) return null
    const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number)
    return { r, g, b, a }
  }
  const lum = ({ r, g, b }) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
  }
  const blend = (top, under) => ({
    r: top.r * top.a + under.r * (1 - top.a),
    g: top.g * top.a + under.g * (1 - top.a),
    b: top.b * top.a + under.b * (1 - top.a),
    a: 1,
  })
  const bgOf = (el) => {
    const layers = []
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const c = parse(getComputedStyle(n).backgroundColor)
      if (c && c.a > 0) layers.push(c)
      if (c && c.a >= 1) break
    }
    let bg = { r: 0, g: 0, b: 0, a: 1 }
    for (const l of layers.reverse()) bg = blend(l, bg)
    return bg
  }
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
    return (x + 0.05) / (y + 0.05)
  }
  const out = []
  const seen = new Set()
  for (const el of document.querySelectorAll('body *')) {
    if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue
    const cs = getComputedStyle(el)
    const r = el.getBoundingClientRect()
    if (!r.width || !r.height || cs.visibility === 'hidden' || +cs.opacity === 0) continue
    let opacity = 1
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) opacity *= +getComputedStyle(n).opacity
    const fg0 = parse(cs.color)
    const bg = bgOf(el)
    const fg = blend({ ...fg0, a: fg0.a * opacity }, bg)
    const size = parseFloat(cs.fontSize)
    const large = size >= 24 || (size >= 18.66 && +cs.fontWeight >= 700)
    const need = large ? 3 : 4.5
    const cr = ratio(fg, bg)
    const disabled = el.closest('button:disabled, [aria-disabled="true"], input:disabled')
    if (cr < need && !disabled) {
      const key = `${cs.color}|${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)}|${el.className}`
      if (seen.has(key)) continue
      seen.add(key)
      out.push({ text: el.textContent.trim().slice(0, 28), cls: String(el.className).slice(0, 40), color: cs.color, bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`, ratio: +cr.toFixed(2), need })
    }
  }
  return out
})()
