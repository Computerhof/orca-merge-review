// Text the plugin types into a terminal (`terminal.sendText`) is meant for an agent's input box.
// The worker only types where Orca reported an agent (see worker/agents.ts); as a second line of
// defence, the typed line itself is made inert for a shell, so that even a terminal that is a shell
// again only sees words. Branch names, commit subjects and paths come from Git and may hold any
// character Git allows.
//
// Each character a common shell (sh, bash, zsh, PowerShell, cmd) treats as syntax becomes its
// full-width look-alike, which every shell treats as an ordinary letter and an agent still reads
// as the same character. Control characters (escape sequences included) become spaces, and the
// text becomes one line, because the agent's input box submits on Enter.

const LOOK_ALIKE: Record<string, string> = {
  '`': '｀', // ｀
  $: '＄', // ＄
  ';': '；', // ；
  '|': '｜', // ｜
  '&': '＆', // ＆
  '<': '＜', // ＜
  '>': '＞', // ＞
  '(': '（', // （
  ')': '）', // ）
  '{': '｛', // ｛
  '}': '｝', // ｝
  '!': '！', // ！
  '%': '％', // ％
  '^': '＾', // ＾
  '\\': '＼', // ＼
  '"': '＂', // ＂
  // Not U+2019: PowerShell reads the typographic quotes as quotes too.
  "'": 'ʼ' // ʼ
}

const SYNTAX = /[`$;|&<>(){}!%^\\"']/g
// C0 and C1 control characters, DEL included; tab and line breaks are handled by the line join.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g

/** One line, without shell syntax or control characters: safe to type into any terminal. */
export function typeable(text: string): string {
  return text
    .split(/\r\n|\r|\n/)
    .map((line) => line.replace(CONTROL, ' ').replace(/\t/g, ' ').trim())
    .filter(Boolean)
    .join(' · ')
    .replace(SYNTAX, (c) => LOOK_ALIKE[c])
}

/** True when `text` holds nothing a shell would read as syntax (what `typeable` guarantees). */
export function isTypeable(text: string): boolean {
  // `search` ignores the global flag and lastIndex, unlike `test`.
  return text.search(SYNTAX) < 0 && text.search(CONTROL) < 0 && !/[\r\n\t]/.test(text)
}
