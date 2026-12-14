/** Markdown 标题锚点：近似 GitHub slug 规则，用于校验 task.specRefs 的 #锚点。 */

export function slugify(heading) {
  return String(heading)
    .replace(/<[^>]*>/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
}

export function extractAnchors(markdown) {
  const anchors = new Set()
  for (const line of String(markdown).split(/\r?\n/)) {
    const match = /^#{1,6}\s+(.+?)\s*$/.exec(line)
    if (match) anchors.add(slugify(match[1]))
  }
  return anchors
}

export function hasAnchor(markdown, anchor) {
  let target = String(anchor || '')
  if (target.startsWith('#')) target = target.slice(1)
  try {
    target = decodeURIComponent(target)
  } catch {
    // 保留原样，交给精确匹配
  }
  if (!target) return true
  return extractAnchors(markdown).has(target) || extractAnchors(markdown).has(slugify(target))
}