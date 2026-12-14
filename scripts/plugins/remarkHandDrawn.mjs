/**
 * @file scripts/plugins/remarkHandDrawn.mjs
 * @description Remark plugin that converts :hd{}, :hd-mark[], and :hd-under[]
 *   directives into inline placeholders. The client plugin
 *   (plugins/hand-drawn.client.ts) swaps in the actual hand-drawn mark at
 *   runtime — no Vue mount needed, it's decoration.
 *   Invalid names are skipped with a warning; bad sizes are dropped silently.
 * @usage .use(remarkDirective).use(remarkHandDrawn)
 *
 * Markdown syntax (inline text directives):
 *   :hd{name="arrow-right-long"}
 *   :hd[look here]{name="arrow-bend-down-right" size="2rem"}
 *   :hd-mark[one node process]     -> circled phrase in prose
 *   :hd-under[boring]              -> scribbled underline in prose
 *
 * Output HTML:
 *   <span class="hd-inline" data-hd="arrow-right-long"></span>
 *   <span class="hd-prose-mark hd-prose-mark--around" data-hd-mark="around"><span class="hd-prose-mark__text">one node process</span></span>
 */
import { visit } from 'unist-util-visit'

const escapeAttr = (str) =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')

const escapeHtml = (str) =>
  String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const isValidName = (str) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(str)
const isValidSize = (str) => /^[0-9.]+(?:px|rem|em|%)?$/.test(str)

// pull the bracket label text out of a directive node's children
const labelText = (node) =>
  (node.children || [])
    .map((c) => {
      if (c.type === 'text') return c.value
      return ''
    })
    .join('')
    .trim()

export function remarkHandDrawn() {
  return (tree, file) => {
    visit(tree, ['textDirective', 'leafDirective'], (node) => {
      if (node.name === 'hd-mark' || node.name === 'hd-under') {
        const text = labelText(node)
        if (!text) return
        let placement = 'around'
        if (node.name === 'hd-under') {
          placement = 'under'
        }
        node.type = 'html'
        node.value =
          `<span class="hd-prose-mark hd-prose-mark--${placement}" data-hd-mark="${placement}">` +
          `<span class="hd-prose-mark__text">${escapeHtml(text)}</span>` +
          `</span>`
        delete node.children
        return
      }

      if (node.name !== 'hd') return

      const name = node.attributes?.name?.trim()
      if (!name || !isValidName(name)) {
        const fileLabel = file?.path || 'unknown'
        console.warn(
          `[remarkHandDrawn] :hd directive missing/invalid name "${name ?? ''}"` +
            ` (in ${fileLabel}) — skipping`
        )
        return
      }

      const size = node.attributes?.size?.trim()
      const title = labelText(node)

      let attrs = `class="hd-inline" data-hd="${escapeAttr(name)}"`
      if (size && isValidSize(size)) attrs += ` data-size="${escapeAttr(size)}"`
      if (title) attrs += ` data-hd-title="${escapeAttr(title)}"`

      node.type = 'html'
      node.value = `<span ${attrs}></span>`
      delete node.children
    })
  }
}
