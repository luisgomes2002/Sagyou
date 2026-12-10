// What a running agent session has loaded and used, for the inspector (spec
// docs/specs/2026-12-09-terminal-fleet.md). The source is the transcript the CLI
// itself writes; only names and paths leave this module, never a message, a file
// body or a tool argument. Nothing is stored or logged.
import { closeSync, openSync, readSync, statSync } from 'fs'
import { homedir } from 'os'
import { isAbsolute, relative, resolve } from 'path'
import { claudeTranscript } from './harness-model'
import type { HarnessId } from './harness-adapter'

export interface HarnessContext {
  /** Instruction files (.md) the CLI loaded. */
  instructions: string[]
  mdRead: string[]
  skillsAvailable: number | null
  skillsUsed: string[]
  mcpServers: { name: string; calls: number }[]
}

export type HarnessContextResult =
  /** `context` is null before the first record, or when the format is not known. */
  | { support: 'full'; context: HarnessContext | null; unreadable?: boolean }
  /** Codex: only the model, which harness-model already reads. */
  | { support: 'model-only' }
  | { support: 'none' }

export interface HarnessContextRun {
  id: string
  harness: HarnessId
  /** Where the CLI runs: its transcript is filed under this folder. */
  cwd: string
  startedAt: number
}

const MAX_CHUNK = 4 * 1024 * 1024
const MAX_ITEMS = 200
const MAX_TEXT = 300

interface State {
  file: string
  /** Bytes already read, always up to the end of a line. */
  offset: number
  recognized: boolean
  instructions: Set<string>
  mdRead: Set<string>
  skills: Set<string>
  skillsUsed: Set<string>
  mcp: Map<string, number>
  calls: Set<string>
}

const emptyState = (file: string): State => ({
  file,
  offset: 0,
  recognized: false,
  instructions: new Set(),
  mdRead: new Set(),
  skills: new Set(),
  skillsUsed: new Set(),
  mcp: new Map(),
  calls: new Set()
})

type Json = Record<string, unknown>
const object = (value: unknown): Json => (value && typeof value === 'object' ? (value as Json) : {})
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])

function add(set: Set<string>, value: unknown): void {
  if (typeof value === 'string' && value && set.size < MAX_ITEMS) set.add(value.slice(0, MAX_TEXT))
}

/** MCP tool names use the server name with everything unusual turned into `_`. */
const serverName = (name: string): string => name.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80)

function addServer(state: State, name: string, calls: number): void {
  if (!name || (!state.mcp.has(name) && state.mcp.size >= MAX_ITEMS)) return
  state.mcp.set(name, (state.mcp.get(name) ?? 0) + calls)
}

function readAttachment(state: State, attachment: Json): void {
  const names = list(attachment.addedNames).filter((name) => typeof name === 'string') as string[]
  switch (attachment.type) {
    case 'instructions':
      for (const file of list(attachment.files)) add(state.instructions, object(file).path)
      break
    case 'skill_listing':
      for (const name of list(attachment.names)) add(state.skills, name)
      break
    case 'mcp_instructions_delta':
      for (const name of names) addServer(state, serverName(name), 0)
      break
    case 'deferred_tools_delta':
      for (const name of names)
        if (name.startsWith('mcp__')) addServer(state, name.split('__')[1], 0)
      break
  }
}

function readToolUse(state: State, block: Json): void {
  if (block.type !== 'tool_use' || typeof block.name !== 'string') return
  const id = typeof block.id === 'string' ? block.id : ''
  if (id && state.calls.has(id)) return
  if (id) state.calls.add(id)
  const input = object(block.input)
  if (block.name === 'Read') {
    if (typeof input.file_path === 'string' && /\.md$/i.test(input.file_path))
      add(state.mdRead, input.file_path)
  } else if (block.name === 'Skill') add(state.skillsUsed, input.skill)
  else if (block.name.startsWith('mcp__')) addServer(state, block.name.split('__')[1], 1)
}

function readRecord(state: State, line: string): void {
  let record: Json
  try {
    record = object(JSON.parse(line))
  } catch {
    return
  }
  if (record.type === 'attachment') {
    state.recognized = true
    readAttachment(state, object(record.attachment))
  } else if (record.type === 'assistant' || record.type === 'user') {
    state.recognized = true
    if (record.type === 'assistant')
      for (const block of list(object(record.message).content)) readToolUse(state, object(block))
  }
}

/** Reads what was appended since the last pass, one bounded chunk, whole lines only. */
function readNew(state: State): void {
  const size = statSync(state.file).size
  if (size < state.offset) state.offset = 0
  const length = Math.min(size - state.offset, MAX_CHUNK)
  if (length <= 0) return
  const buffer = Buffer.alloc(length)
  const fd = openSync(state.file, 'r')
  try {
    readSync(fd, buffer, 0, length, state.offset)
  } finally {
    closeSync(fd)
  }
  const end = buffer.lastIndexOf(10)
  if (end < 0) {
    // A single line bigger than the chunk is skipped; a shorter one is still being written.
    if (length === MAX_CHUNK) state.offset += length
    return
  }
  state.offset += end + 1
  for (const line of buffer.subarray(0, end).toString('utf8').split('\n'))
    if (line.trim()) readRecord(state, line)
}

export function createHarnessContextReader(home: string = homedir()): {
  read(run: HarnessContextRun): HarnessContextResult
  /** Drops the state of runs that are gone. */
  keep(runIds: string[]): void
} {
  const states = new Map<string, State>()

  /** Relative inside the session's folder, `~/…` inside the home, forward slashes. */
  const shorten = (path: string, cwd: string): string => {
    const within = (base: string): string | null => {
      const rest = relative(resolve(base), resolve(path))
      return rest && !rest.startsWith('..') && !isAbsolute(rest) ? rest : null
    }
    const inCwd = within(cwd)
    const inHome = inCwd === null ? within(home) : null
    return (inCwd ?? (inHome === null ? path : `~/${inHome}`)).replace(/\\/g, '/')
  }

  return {
    read(run) {
      if (run.harness === 'codex') return { support: 'model-only' }
      if (run.harness !== 'claude-code') return { support: 'none' }
      let state = states.get(run.id)
      try {
        const file = claudeTranscript(run.cwd, run.startedAt, home)
        if (file) {
          // A new file (after /clear) is read from its start; what was seen stays.
          if (!state) state = emptyState(file)
          else if (state.file !== file) Object.assign(state, { file, offset: 0 })
          states.set(run.id, state)
          readNew(state)
        }
      } catch {
        // The format and the file are the CLI's: failing to read is "not informed".
        return { support: 'full', context: null, unreadable: true }
      }
      if (!state) return { support: 'full', context: null }
      if (!state.recognized)
        return state.offset
          ? { support: 'full', context: null, unreadable: true }
          : { support: 'full', context: null }
      const paths = (set: Set<string>): string[] => [...set].map((path) => shorten(path, run.cwd))
      return {
        support: 'full',
        context: {
          instructions: paths(state.instructions),
          mdRead: paths(state.mdRead),
          skillsAvailable: state.skills.size || null,
          skillsUsed: [...state.skillsUsed],
          mcpServers: [...state.mcp]
            .map(([name, calls]) => ({ name, calls }))
            .sort((a, b) => a.name.localeCompare(b.name))
        }
      }
    },
    keep(runIds) {
      for (const id of states.keys()) if (!runIds.includes(id)) states.delete(id)
    }
  }
}
