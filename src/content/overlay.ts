import type { BudgetStats } from '../shared/types'
import overlayCSS from './overlay.css?raw'

let shadowRoot: ShadowRoot | null = null
let hostElement: HTMLDivElement | null = null
let observer: MutationObserver | null = null
let currentMode: 'soft' | 'hard' | null = null
let activeTimers: ReturnType<typeof setInterval>[] = []

function ensureHost(): ShadowRoot {
  if (hostElement && document.contains(hostElement) && shadowRoot) {
    return shadowRoot
  }

  hostElement = document.createElement('div')
  hostElement.id = 'surfbrake-root'
  hostElement.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483647;pointer-events:auto;'
  shadowRoot = hostElement.attachShadow({ mode: 'closed' })

  try {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(overlayCSS)
    shadowRoot.adoptedStyleSheets = [sheet]
  } catch {
    const style = document.createElement('style')
    style.textContent = overlayCSS
    shadowRoot.appendChild(style)
  }

  document.documentElement.appendChild(hostElement)
  setupGuard()

  return shadowRoot
}

function setupGuard() {
  observer?.disconnect()
  observer = new MutationObserver(() => {
    if (hostElement && !document.contains(hostElement)) {
      document.documentElement.appendChild(hostElement)
    }
  })
  observer.observe(document.documentElement, { childList: true })
}

function lockPage() {
  document.documentElement.style.setProperty('overflow', 'hidden', 'important')
  document.documentElement.style.setProperty('pointer-events', 'none', 'important')
  if (hostElement) {
    hostElement.style.pointerEvents = 'auto'
  }
  document.querySelectorAll('video, audio').forEach((el) => {
    (el as HTMLMediaElement).pause()
  })
}

function unlockPage() {
  document.documentElement.style.removeProperty('overflow')
  document.documentElement.style.removeProperty('pointer-events')
}

function clearAllTimers() {
  for (const t of activeTimers) clearInterval(t)
  activeTimers = []
}

function trackTimer(timer: ReturnType<typeof setInterval>) {
  activeTimers.push(timer)
  return timer
}

function clearOverlay() {
  if (!shadowRoot) return
  const existing = shadowRoot.querySelector('.overlay')
  if (existing) existing.remove()
}

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}

export function showSoftFriction(stats: BudgetStats) {
  const root = ensureHost()
  clearOverlay()
  currentMode = 'soft'
  lockPage()

  const overlay = document.createElement('div')
  overlay.className = 'overlay'

  const breathingDuration = 12
  let secondsLeft = breathingDuration
  let buttonEnabled = false

  overlay.innerHTML = `
    <div class="breathing-circle">
      <span class="phase-text">深呼吸</span>
    </div>
    <div class="stats">
      <div class="host">${stats.host}</div>
      <div class="time">今日已用 ${formatTime(stats.todaySeconds)}</div>
      <div class="budget">
        ${stats.siteRemainingSeconds != null ? `<span>站点剩余 <span class="${stats.siteRemainingSeconds <= 0 ? 'exhausted' : 'remaining'}">${formatTime(stats.siteRemainingSeconds)}</span></span>` : ''}
        ${stats.groupName && stats.groupRemainingSeconds != null ? `<span style="margin-left:12px">${stats.groupName} 剩余 <span class="${stats.groupRemainingSeconds <= 0 ? 'exhausted' : 'remaining'}">${formatTime(stats.groupRemainingSeconds)}</span></span>` : ''}
      </div>
    </div>
    <div class="message">花一点时间想想，你现在真的需要访问这个网站吗？</div>
    <div class="actions">
      <button class="btn btn-secondary" id="sb-leave">离开</button>
      <button class="btn btn-primary" id="sb-continue" disabled>继续访问</button>
    </div>
    <div class="countdown" id="sb-countdown">${secondsLeft}s</div>
  `

  root.appendChild(overlay)

  const continueBtn = root.getElementById('sb-continue') as HTMLButtonElement
  const leaveBtn = root.getElementById('sb-leave') as HTMLButtonElement
  const countdown = root.getElementById('sb-countdown') as HTMLDivElement

  const phases = ['吸气', '屏息', '呼气']
  const phaseText = root.querySelector('.phase-text') as HTMLSpanElement

  const timer = trackTimer(setInterval(() => {
    secondsLeft--
    if (secondsLeft <= 0) {
      clearInterval(timer)
      buttonEnabled = true
      continueBtn.disabled = false
      countdown.textContent = ''
      phaseText.textContent = '完成'
    } else {
      countdown.textContent = `${secondsLeft}s`
      const phase = Math.floor(((breathingDuration - secondsLeft) % 12) / 4)
      phaseText.textContent = phases[phase]
    }
  }, 1000))

  continueBtn.addEventListener('click', () => {
    if (!buttonEnabled) return
    dismiss()
    browser.runtime.sendMessage({ type: 'SOFT_CONTINUE', host: stats.host })
  })

  leaveBtn.addEventListener('click', () => {
    dismiss()
    browser.runtime.sendMessage({ type: 'SOFT_LEAVE', host: stats.host })
    browser.runtime.sendMessage({ type: 'LEAVE_PAGE' })
  })
}

export function showHardGate(stats: BudgetStats, passCount: number, slogans: [string, string, string]) {
  const root = ensureHost()
  clearOverlay()
  currentMode = 'hard'
  lockPage()

  let step = 0

  function renderStep() {
    clearOverlay()
    const overlay = document.createElement('div')
    overlay.className = 'overlay'

    if (step < 3) {
      const breathingDuration = 12
      let secondsLeft = breathingDuration

      overlay.innerHTML = `
        <div class="step-indicator">
          ${[0, 1, 2].map((i) => `<div class="step-dot ${i < step ? 'done' : i === step ? 'active' : ''}"></div>`).join('')}
        </div>
        <div class="breathing-circle">
          <span class="phase-text">深呼吸</span>
        </div>
        <div class="slogan">${slogans[step]}</div>
        <div class="actions">
          <button class="btn btn-secondary" id="sb-leave">离开</button>
          <button class="btn btn-primary" id="sb-confirm" disabled>
            ${['我已阅读，继续', '我理解，继续', '我确定要继续'][step]}
          </button>
        </div>
        <div class="countdown" id="sb-countdown">${secondsLeft}s</div>
      `

      root.appendChild(overlay)

      const confirmBtn = root.getElementById('sb-confirm') as HTMLButtonElement
      const leaveBtn = root.getElementById('sb-leave') as HTMLButtonElement
      const countdown = root.getElementById('sb-countdown') as HTMLDivElement
      const phases = ['吸气', '屏息', '呼气']
      const phaseText = root.querySelector('.phase-text') as HTMLSpanElement

      const timer = trackTimer(setInterval(() => {
        secondsLeft--
        if (secondsLeft <= 0) {
          clearInterval(timer)
          confirmBtn.disabled = false
          countdown.textContent = ''
          phaseText.textContent = '完成'
        } else {
          countdown.textContent = `${secondsLeft}s`
          const phase = Math.floor(((breathingDuration - secondsLeft) % 12) / 4)
          phaseText.textContent = phases[phase]
        }
      }, 1000))

      confirmBtn.addEventListener('click', () => {
        clearInterval(timer)
        step++
        renderStep()
      })

      leaveBtn.addEventListener('click', () => {
        dismiss()
        browser.runtime.sendMessage({ type: 'LEAVE_PAGE' })
      })
    } else {
      renderChallenge(overlay, stats, passCount)
    }
  }

  renderStep()
}

function renderChallenge(overlay: HTMLDivElement, stats: BudgetStats, passCount: number) {
  const root = shadowRoot!
  clearOverlay()
  overlay.className = 'overlay'

  overlay.innerHTML = `
    <div class="step-indicator">
      <div class="step-dot done"></div>
      <div class="step-dot done"></div>
      <div class="step-dot done"></div>
    </div>
    <div class="challenge">
      <div class="stem" id="sb-stem">加载题目中...</div>
      <div class="options" id="sb-options"></div>
      <div id="sb-result"></div>
    </div>
    <div class="actions">
      <button class="btn btn-secondary" id="sb-leave">离开</button>
    </div>
  `

  root.appendChild(overlay)

  const leaveBtn = root.getElementById('sb-leave') as HTMLButtonElement
  leaveBtn.addEventListener('click', () => {
    dismiss()
    window.history.length > 1 ? window.history.back() : window.close()
  })

  browser.runtime.sendMessage({ type: 'GET_CHALLENGE' }).then((question: any) => {
    if (!question) {
      const stem = root.getElementById('sb-stem')!
      stem.textContent = '题库未加载，请在设置中配置题库。'
      return
    }

    const stem = root.getElementById('sb-stem')!
    const optionsContainer = root.getElementById('sb-options')!
    const result = root.getElementById('sb-result')!

    stem.innerHTML = question.stemHtml

    const labels = ['A', 'B', 'C', 'D']
    question.options.forEach((_: string, i: number) => {
      const btn = document.createElement('button')
      btn.className = 'option-btn'
      btn.innerHTML = `${labels[i]}. ${question.optionsHtml[i]}`
      btn.addEventListener('click', () => {
        const allBtns = optionsContainer.querySelectorAll('.option-btn')
        allBtns.forEach((b) => ((b as HTMLButtonElement).disabled = true))

        browser.runtime.sendMessage({
          type: 'HARD_CHALLENGE_ANSWER',
          host: stats.host,
          answer: labels[i],
          questionId: question.id,
        }).then((response: any) => {
          if (response.correct) {
            result.className = 'result correct'
            result.textContent = `正确！已放行 ${response.passMinutes} 分钟。`
            const info = document.createElement('div')
            info.className = 'pass-info'
            info.textContent = `今日第 ${response.passCount} 次放行`
            result.after(info)
            setTimeout(() => dismiss(), 1500)
          } else {
            result.className = 'result wrong'
            let remaining = response.cooldownSeconds
            result.textContent = `答错了，${remaining} 秒后重新出题...`
            const cdTimer = trackTimer(setInterval(() => {
              remaining--
              if (remaining <= 0) {
                clearInterval(cdTimer)
                result.textContent = ''
                result.className = ''
                renderChallenge(overlay, stats, passCount)
              } else {
                result.textContent = `答错了，${remaining} 秒后重新出题...`
              }
            }, 1000))
          }
        })
      })
      optionsContainer.appendChild(btn)
    })
  })
}

export function dismiss() {
  clearAllTimers()
  clearOverlay()
  unlockPage()
  currentMode = null
  if (hostElement && document.contains(hostElement)) {
    hostElement.remove()
  }
  observer?.disconnect()
  browser.runtime.sendMessage({ type: 'IDLE_STATE', idle: false }).catch(() => {})
}

export function getCurrentMode(): 'soft' | 'hard' | null {
  return currentMode
}
