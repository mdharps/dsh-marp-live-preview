import fs from 'node:fs/promises'
import path from 'node:path'

/** Normalize path separators to forward slashes for matching and display. */
export function slash(value) {
  return String(value).replaceAll('\\', '/')
}

/**
 * Compile a small, well-understood glob subset: `**` spans directories, `*`
 * stays within a segment, `?` matches one character inside a segment, and
 * braces `{a,b}` expand alternatives.
 * @param {string} pattern
 * @returns {RegExp}
 */
export function globToRegExp(pattern) {
  let raw = slash(pattern)
  // Expand simple brace alternatives.
  const brace = /\{([^{}]+)\}/.exec(raw)
  if (brace) {
    const alternatives = brace[1].split(',').map((part) => raw.slice(0, brace.index) + part + raw.slice(brace.index + brace[0].length))
    return new RegExp(`^(?:${alternatives.map((part) => globToRegExp(part).source.replace(/^\^|\$$/g, '')).join('|')})$`)
  }
  let out = '^'
  for (let index = 0; index < raw.length; index += 1) {
    const char = raw[index]
    if (char === '*') {
      if (raw[index + 1] === '*') {
        if (raw[index + 2] === '/') {
          out += '(?:.*/)?'
          index += 2
        } else {
          out += '.*'
          index += 1
        }
      } else {
        out += '[^/]*'
      }
    } else if (char === '?') {
      out += '[^/]'
    } else if ('\\^$+.()|[]{}'.includes(char)) {
      out += `\\${char}`
    } else {
      out += char
    }
  }
  return new RegExp(out + '$')
}

/** @param {string} value @param {string|string[]} patterns */
export function matchesAny(value, patterns) {
  const list = Array.isArray(patterns) ? patterns : patterns === undefined ? [] : [patterns]
  const candidate = slash(value).replace(/^\.\//, '')
  return list.some((pattern) => globToRegExp(pattern).test(candidate))
}

/**
 * Expand a manifest path or glob relative to a workspace root. Returns sorted
 * absolute paths. Skips `.git`, `node_modules`, and any ignore glob supplied.
 * @param {string} root
 * @param {string} pattern
 * @param {string[]} ignorePatterns
 * @returns {Promise<string[]>}
 */
export async function expandWorkspaceGlob(root, pattern, ignorePatterns = []) {
  const normalizedRoot = path.resolve(root)
  const clean = slash(pattern).replace(/^\.\//, '')
  const firstWildcard = clean.search(/[*?[{]/)
  const staticPrefix = firstWildcard < 0 ? clean : clean.slice(0, clean.lastIndexOf('/', firstWildcard) + 1)
  const base = path.resolve(normalizedRoot, staticPrefix || '.')
  const regex = globToRegExp(clean)
  const out = []
  const stack = [base]
  const skipDirs = new Set(['.git', 'node_modules', '.kilo'])
  while (stack.length > 0) {
    const dir = stack.pop()
    let entries
    try {
      entries = await fs.readdir(dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name)
      const rel = slash(path.relative(normalizedRoot, full))
      if (entry.isDirectory()) {
        if (skipDirs.has(entry.name) || matchesAny(`${rel}/`, ignorePatterns)) continue
        stack.push(full)
      } else if (entry.isFile()) {
        if (matchesAny(rel, ignorePatterns)) continue
        if (regex.test(rel)) out.push(full)
      }
    }
  }
  return out.sort()
}
