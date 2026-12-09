export type LeaveState = {
  dirty?: boolean
  busy?: boolean
  retryRead?: () => Promise<void>
  discard?: () => void
}

export function combineLeaveStates(editors: LeaveState[]): LeaveState {
  const retries = editors.flatMap(editor => editor.retryRead ? [editor.retryRead] : [])
  return {
    dirty: editors.some(editor => editor.dirty),
    busy: editors.some(editor => editor.busy),
    retryRead: retries.length ? async () => { for (const retry of retries) await retry() } : undefined,
    discard: () => { for (const editor of editors) editor.discard?.() },
  }
}

// Editors own their transactions and readback. The shell only owns the destination.
export class LeaveGate {
  private editors = new Set<() => LeaveState>()
  private listeners = new Set<() => void>()
  private version = 0
  private writes = 0
  private pending?: { run(): void; resolve(allowed: boolean): void; hold: boolean; approved: boolean; discard: boolean; only?: () => LeaveState }
  error = ""
  reading = false

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener) } }
  snapshot = () => this.version
  changed = () => { this.version++; for (const listener of this.listeners) listener() }
  register(editor: () => LeaveState) {
    this.editors.add(editor)
    this.changed()
    return () => { this.editors.delete(editor); this.releaseOwner(editor); this.changed() }
  }
  releaseOwner(editor: () => LeaveState) {
    const pending = this.pending
    if (pending?.only !== editor) return
    this.pending = undefined
    pending.resolve(false)
    this.error = ""
    this.changed()
  }
  get waiting() { return Boolean(this.pending) }
  get readback() { return [...this.editors].some(read => Boolean(read().retryRead)) }
  get held() { return Boolean(this.pending?.approved) }
  get state() {
    const readers = this.pending?.only ? [this.pending.only] : [...this.editors]
    const editors = readers.map(read => read())
    return { dirty: editors.some(editor => editor.dirty), busy: this.writes > 0 || editors.some(editor => editor.busy),
      readback: editors.some(editor => editor.retryRead), editors }
  }
  async write<T>(run: () => Promise<T>) {
    if (this.held || this.reading || (this.waiting && !this.state.busy)) throw new Error("Finish or cancel the pending navigation before writing. / 请先处理离开确认。")
    this.writes++; this.changed()
    try { return await run() }
    finally { this.writes--; this.changed() }
  }
  request(run: () => void, hold = false, only?: () => LeaveState): Promise<boolean> {
    if (this.pending) return Promise.resolve(false)
    this.error = ""
    return new Promise(resolve => {
      this.pending = { run, resolve, hold, approved: false, discard: false, only }
      const state = this.state
      if (!state.dirty && !state.busy && !state.readback) this.leave(false)
      else this.changed()
    })
  }
  cancel() {
    if (this.reading || this.held) return
    const pending = this.pending
    this.pending = undefined
    this.error = ""
    pending?.resolve(false)
    this.changed()
  }
  leave(discard: boolean) {
    const pending = this.pending
    const state = this.state
    if (!pending || pending.approved || this.reading || state.busy || state.readback || (state.dirty && !discard)) return
    pending.discard = discard
    if (pending.hold) {
      pending.approved = true
      pending.resolve(true)
      this.changed()
      return
    }
    this.pending = undefined
    if (discard) for (const editor of state.editors) editor.discard?.()
    pending.run()
    pending.resolve(true)
    this.changed()
  }
  finishExternal(committed: boolean) {
    const pending = this.pending
    if (!pending?.hold) return
    this.pending = undefined
    if (committed && pending.approved && pending.discard) for (const read of this.editors) read().discard?.()
    pending.resolve(false)
    this.error = ""
    this.changed()
  }
  async retryRead() {
    if (this.reading || this.state.busy || this.held) return
    const retries = this.state.editors.flatMap(editor => editor.retryRead ? [editor.retryRead] : [])
    this.reading = true; this.error = ""; this.changed()
    try { for (const retry of retries) await retry() }
    catch (reason) { this.error = reason instanceof Error ? reason.message : String(reason) }
    finally { this.reading = false; this.changed() }
  }
}
