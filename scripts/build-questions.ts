import { readFileSync, writeFileSync, readdirSync, statSync } from 'fs'
import { join, relative, basename } from 'path'

interface Question {
  id: string
  stem: string
  options: string[]
  answer: number
  tags: string[]
}

const QUESTION_ROOT = join(import.meta.dirname, '..', 'questions', 'content', '99-题库')
const OUTPUT = join(import.meta.dirname, '..', 'public', 'questions.json')

function walk(dir: string): string[] {
  const results: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) {
      results.push(...walk(full))
    } else if (entry.endsWith('.md')) {
      results.push(full)
    }
  }
  return results
}

function parseFrontmatter(content: string): { meta: Record<string, any>; body: string } | null {
  const match = content.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/)
  if (!match) return null

  const meta: Record<string, any> = {}
  for (const line of match[1].split('\n')) {
    const kv = line.match(/^(\w+):\s*(.+)$/)
    if (!kv) continue
    const [, key, val] = kv
    if (val.startsWith('[')) {
      meta[key] = val.slice(1, -1).split(',').map((s) => s.trim())
    } else {
      meta[key] = val.trim()
    }
  }

  return { meta, body: match[2] }
}

function parseQuestion(filePath: string): Question | null {
  const content = readFileSync(filePath, 'utf-8')
  const parsed = parseFrontmatter(content)
  if (!parsed) return null

  const { meta, body } = parsed
  const tags: string[] = meta.tags ?? []

  if (!tags.some((t: string) => t.includes('选择'))) return null
  if (!meta.answer) return null

  const stemMatch = body.match(/## 题干\n+([\s\S]*?)(?=\n>|\n## |$)/)
  if (!stemMatch) return null
  const stemBlock = stemMatch[1].trim()

  const optionRegex = /^([A-D])[.．]\s*(.+)/gm
  const options: string[] = []
  let match: RegExpExecArray | null
  while ((match = optionRegex.exec(stemBlock)) !== null) {
    options.push(match[2].trim())
  }

  if (options.length < 2) return null

  const stemText = stemBlock.replace(/^[A-D][.．]\s*.+$/gm, '').trim()
  if (!stemText || stemText.length < 5) return null

  const answerStr = String(meta.answer).trim().toUpperCase()
  const answerIndex = 'ABCD'.indexOf(answerStr)
  if (answerIndex < 0 || answerIndex >= options.length) return null

  const id = basename(filePath, '.md')

  return {
    id,
    stem: cleanStem(stemText),
    options,
    answer: answerIndex,
    tags: tags.filter((t: string) => !t.includes('题目')),
  }
}

function cleanStem(text: string): string {
  return text
    .replace(/!\[\[.*?\]\]/g, '')
    .replace(/\$\$[\s\S]*?\$\$/g, '[公式]')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/^\d+\.\s*/, '')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

const files = walk(QUESTION_ROOT)
console.log(`Found ${files.length} markdown files`)

const questions: Question[] = []
for (const file of files) {
  const q = parseQuestion(file)
  if (q) questions.push(q)
}

console.log(`Parsed ${questions.length} multiple-choice questions`)

writeFileSync(OUTPUT, JSON.stringify(questions))
const sizeKB = (Buffer.byteLength(JSON.stringify(questions)) / 1024).toFixed(1)
console.log(`Written to ${relative(process.cwd(), OUTPUT)} (${sizeKB} KB)`)
