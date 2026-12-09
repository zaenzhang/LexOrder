import { createContext, useContext, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from "react"
import { useWorkbenchLanguage } from "./language"
import { Button } from "@/components/ui/button"
import { Dialog, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { UnderstudyDialogContent } from "@/lexorder/tauri-workbench/understudy"
import { combineLeaveStates, LeaveGate, type LeaveState } from "./leave-gate"

export const WorkbenchLeaveContext = createContext<LeaveGate | null>(null)
const LeaveScopeContext = createContext<Set<() => LeaveState> | null>(null)
export const WorkbenchLeaveScope = LeaveScopeContext.Provider

export function useLeaveGuard(read: () => LeaveState) {
  const gate = useContext(WorkbenchLeaveContext)
  const parentScope = useContext(LeaveScopeContext)
  const scope = useMemo(() => new Set<() => LeaveState>(), [])
  const current = useRef(read)
  current.current = read
  const readCurrent = useMemo(() => () => current.current(), [])
  const readScope = useMemo(() => () => combineLeaveStates([readCurrent(), ...[...scope].map(read => read())]), [readCurrent, scope])
  useLayoutEffect(() => gate?.register(readCurrent), [gate, readCurrent])
  useLayoutEffect(() => () => { gate?.releaseOwner(readScope) }, [gate, readScope])
  useLayoutEffect(() => {
    parentScope?.add(readScope)
    return () => { parentScope?.delete(readScope) }
  }, [parentScope, readScope])
  useLayoutEffect(() => { gate?.changed() })
  return useMemo(() => gate ? {
    get waiting() { return gate.waiting },
    get readback() { return gate.readback },
    get scopeReadback() { return Boolean(readScope().retryRead) },
    scope,
    request: (run: () => void) => gate.request(run, false, readCurrent),
    requestScope: (run: () => void) => gate.request(run, false, readScope),
  } : null, [gate, readCurrent, readScope, scope])
}

export function WorkbenchLeaveDialog({ gate, active = true }: { gate: LeaveGate; active?: boolean }) {
  const { t } = useWorkbenchLanguage()
  useSyncExternalStore(gate.subscribe, gate.snapshot)
  const state = gate.state
  return <Dialog open={active && gate.waiting} onOpenChange={open => { if (active && !open) gate.cancel() }}>
    <UnderstudyDialogContent keepMounted finalFocus={active ? undefined : false} showCloseButton={false} data-fact-navigation>
      <DialogTitle>{gate.held ? t("Changing workspace…", "正在更换工作区…") : state.readback ? t("Saved; reading is incomplete", "已保存，回读尚未完成") : t("Leave this task?", "离开当前任务？")}</DialogTitle>
      <DialogDescription>{state.busy || gate.reading
        ? t("Wait for the current operation to finish, or continue editing here.", "请等待当前操作结束，或继续留在此处编辑。")
        : state.readback ? t("Read the saved result before leaving. This does not repeat the write.", "离开前须读回已保存的结果。重试读取不会重复写入。")
        : state.dirty ? t("This task has an unfinished draft. Save it using its own controls, or explicitly discard it.", "当前任务有未完成的草稿。可返回原界面保存，或明确放弃草稿。")
        : t("The operation has finished. You can now leave.", "当前操作已完成，可以离开。")}</DialogDescription>
      {gate.error && <p role="alert" className="text-sm text-destructive">{gate.error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" disabled={gate.reading || gate.held} onClick={() => gate.cancel()}>{t("Continue editing", "继续编辑")}</Button>
        {state.readback ? <Button disabled={state.busy || gate.reading || gate.held} onClick={() => void gate.retryRead()}>{t("Retry reading", "重试读取")}</Button>
          : <Button disabled={state.busy || gate.reading || gate.held} onClick={() => gate.leave(Boolean(state.dirty))}>
              {state.dirty ? t("Discard draft and leave", "明确放弃草稿并离开") : t("Leave", "离开")}</Button>}
      </div>
    </UnderstudyDialogContent>
  </Dialog>
}
