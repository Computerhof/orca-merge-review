// Hands work to agents: review notes to the agent of a source workspace, conflicts to a new agent.
import type { OrcaWorkerApi } from 'orca/worker'
import type { AgentDelivery } from '../types.ts'
import { isWorkState, LAUNCH_DEADLINE_MS } from '../core/launchPrompt.ts'
import { UserError } from '../core/repo.ts'
import { typeable } from '../core/typeable.ts'
import { m } from './messages.ts'

type AgentKind = string


/**
 * Types into agent terminals, and only there. Proof that an agent runs in a terminal is a status
 * Orca reported for exactly that terminal: an `agent.status.changed` event (`onStatus`), or, for an
 * agent the plugin did not start, its row in `agents.list`. Without that proof nothing is typed:
 * the terminal may still (or again) be a shell, and the panel asks the person instead. What is
 * typed goes through `typeable()` as well, so a shell would only see words.
 */
export class PendingSends {
  private readonly waiting = new Map<string, { text: string; originId: string; timer: ReturnType<typeof setTimeout> }>()
  /** Terminals Orca reported an agent status for since the worker started. */
  private readonly reported = new Set<string>()
  private readonly orca: OrcaWorkerApi

  constructor(orca: OrcaWorkerApi) {
    this.orca = orca
  }

  /**
   * Types `text` into a resumed agent once it reports it can take input. Without any report by
   * `fallbackMs`, nothing is typed: the panel of `originId` offers to type it instead.
   */
  add(terminalId: string, text: string, originId: string, fallbackMs = 45_000): void {
    const timer = setTimeout(() => void this.flushOrAsk(terminalId), fallbackMs)
    this.waiting.set(terminalId, { text, originId, timer })
  }

  /** True when Orca reported an agent status for this terminal. */
  hasAgent(terminalId: string): boolean {
    return this.reported.has(terminalId)
  }

  /** Drops what is still waiting (the worker stops). */
  dispose(): void {
    for (const { timer } of this.waiting.values()) clearTimeout(timer)
    this.waiting.clear()
    for (const { timer } of this.launches.values()) clearTimeout(timer)
    this.launches.clear()
    this.stalled.clear()
  }

  /** Launched agents whose prompt is not confirmed yet (no `working` seen). */
  private readonly launches = new Map<string, { timer: ReturnType<typeof setTimeout> }>()
  /** Per workspace whose panel launched it: an agent that never started on its prompt. */
  private readonly stalled = new Map<string, { terminalId: string; prompt: string }>()

  /**
   * Watches that a launched agent starts working on its prompt (`agent.status.changed`). If it
   * has not by the deadline, the panel of `originId` says so and offers to type the prompt; the
   * person's click happens in the workspace on screen, where Orca lets a plugin type.
   */
  watchLaunch(originId: string, terminalId: string, prompt: string, deadlineMs = LAUNCH_DEADLINE_MS): void {
    const atDeadline = () => {
      if (!this.launches.delete(terminalId)) return // it started working meanwhile
      this.orca.log(`launch prompt for ${terminalId}: the agent did not start working; asking the person`)
      this.ask(originId, terminalId, prompt)
    }
    this.launches.set(terminalId, { timer: setTimeout(atDeadline, deadlineMs) })
  }

  /** The agent of this workspace's panel that did not get its prompt, if any. */
  stalledOf(originId: string): { terminalId: string } | null {
    const s = this.stalled.get(originId)
    return s ? { terminalId: s.terminalId } : null
  }

  /**
   * Types the stalled agent's prompt into its terminal (the person asked for it), but only once
   * Orca reported an agent there; until then it refuses and the panel keeps offering it.
   */
  async retry(originId: string): Promise<void> {
    const s = this.stalled.get(originId)
    if (!s) return
    if (!this.hasAgent(s.terminalId)) {
      this.orca.log(`retry for ${s.terminalId}: no agent status reported for this terminal; not typing`)
      throw new UserError(m.noAgentReported)
    }
    await this.orca.host.call('terminal.sendText', { terminalId: s.terminalId, text: typeable(s.prompt), enter: true })
    this.stalled.delete(originId)
  }

  dismissStalled(originId: string): void {
    this.stalled.delete(originId)
  }

  /** Called from agent.status.changed: a waiting or done agent can take input; a working one got its prompt. */
  onStatus(terminalId: string | undefined, state: string): void {
    if (!terminalId) return
    this.reported.add(terminalId)
    const launch = this.launches.get(terminalId)
    if (launch && isWorkState(state)) {
      clearTimeout(launch.timer)
      this.launches.delete(terminalId)
    }
    if (isWorkState(state)) {
      for (const [origin, st] of this.stalled) if (st.terminalId === terminalId) this.stalled.delete(origin)
    }
    if (this.waiting.has(terminalId) && (state === 'waiting' || state === 'done')) {
      void this.flushOrAsk(terminalId)
    }
  }

  private ask(originId: string, terminalId: string, prompt: string): void {
    this.stalled.set(originId, { terminalId, prompt })
    this.orca.panels.post('repo.changed', { workspaceId: originId, reason: 'agent' })
  }

  private async flushOrAsk(terminalId: string): Promise<void> {
    const entry = this.waiting.get(terminalId)
    if (!entry) return
    this.waiting.delete(terminalId)
    clearTimeout(entry.timer)
    if (!this.hasAgent(terminalId)) {
      this.orca.log(`pending send to ${terminalId}: no agent status reported for this terminal; asking the person`)
      this.ask(entry.originId, terminalId, entry.text)
      return
    }
    try {
      await this.orca.host.call('terminal.sendText', { terminalId, text: typeable(entry.text), enter: true })
    } catch (error) {
      this.orca.log(`pending send to ${terminalId}: ${(error as Error).message}`)
    }
  }
}

/**
 * Delivers `prompt` to the agent of `workspaceId`: types it into a running agent, else resumes
 * that workspace's newest agent session and types once it is ready, else launches `agent` with it.
 */
export async function deliverToAgent(
  orca: OrcaWorkerApi,
  pending: PendingSends,
  workspaceId: string,
  prompt: string,
  agent: AgentKind,
  originId = workspaceId
): Promise<AgentDelivery> {
  // Orca lists a terminal here only with the agent status it reported for it: the proof to type.
  const { agents } = await orca.host.call('agents.list', { workspaceId })
  const live = agents.find((a) => a.terminalId && a.state !== 'working') ?? agents.find((a) => a.terminalId)
  if (live?.terminalId) {
    await orca.host.call('terminal.sendText', { terminalId: live.terminalId, text: typeable(prompt), enter: true })
    return { how: 'sent', terminalId: live.terminalId }
  }

  if (orca.host.has('agent.listSessions') && orca.host.has('agent.resume')) {
    try {
      const { sessions } = await orca.host.call('agent.listSessions', { workspaceId, limit: 5 })
      const last = sessions.find((s) => !s.running)
      if (last) {
        const resumed = await orca.host.call('agent.resume', {
          workspaceId,
          agent: last.agent as never,
          sessionId: last.sessionId
        })
        pending.add(resumed.terminalId, prompt, originId)
        return { how: 'resumed', terminalId: resumed.terminalId }
      }
    } catch (error) {
      orca.log(`resume failed, launching instead: ${(error as Error).message}`)
    }
  }

  return { how: 'launched', terminalId: await launchAgent(orca, pending, workspaceId, agent, prompt, originId) }
}

/**
 * Starts `agent` with `prompt` in a new terminal of `workspaceId` and watches that it starts
 * working; `originId` is the workspace whose panel asked (it shows a stalled start).
 */
export async function launchAgent(
  orca: OrcaWorkerApi,
  pending: PendingSends,
  workspaceId: string,
  agent: AgentKind,
  prompt: string,
  originId = workspaceId
): Promise<string> {
  const { terminalId } = await orca.host.call('agent.launch', { workspaceId, agent, prompt })
  pending.watchLaunch(originId, terminalId, prompt)
  return terminalId
}
