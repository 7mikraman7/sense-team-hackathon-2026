import { usePublicCopy } from '../../i18n/language.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUp, RefreshCw, RotateCcw, Sparkles, TriangleAlert, X } from 'lucide-react'
import { AI_MAX_MESSAGE_LENGTH, describeAiError } from './assistantApi.js'
import { useAssistantChat } from './useAssistantChat.js'
import styles from './assistant.module.css'

/** Питання-підказки чотирма мовами — по одному на кожну мову інтерфейсу. */
const SUGGESTIONS = [
  'What sessions are available today?',
  'Что сейчас происходит в Congress Hall?',
  'Які сесії доступні на конференції?',
  'Kto prednáša v Main Stage?',
]

const AUTOSCROLL_GAP = 80

function Bubble({ role, children }) {
  const copy = usePublicCopy()
  const isUser = role === 'user'
  return (
    <div className={`${styles.row} ${isUser ? styles.rowUser : styles.rowAssistant}`}>
      <span className={styles.author}>{isUser ? copy("You") : copy("Assistant")}</span>
      <div className={`${styles.bubble} ${isUser ? styles.bubbleUser : styles.bubbleAssistant}`}>
        {children}
      </div>
    </div>
  )
}

function ErrorNote({ error, onRetry }) {
  const copy = usePublicCopy()
  const { title, message, canRetry } = describeAiError(error)
  return (
    <div className={styles.error} role="alert">
      <p className={styles.errorTitle}>
        <TriangleAlert size={15} aria-hidden="true" /> {copy(title)}
      </p>
      <p className={styles.errorText}>{copy(message)}</p>
      {canRetry && (
        <button type="button" className={styles.errorAction} onClick={onRetry}>
          <RefreshCw size={13} aria-hidden="true" /> {copy("Try again")}
        </button>
      )}
    </div>
  )
}

export function AssistantWidget() {
  const copy = usePublicCopy()
  const [isOpen, setIsOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const { messages, isSending, error, send, retry, reset } = useAssistantChat()

  const logRef = useRef(null)
  const inputRef = useRef(null)
  const launcherRef = useRef(null)
  const panelRef = useRef(null)

  // Автоскрол лише коли користувач і так унизу — не вириваємо читання історії.
  useEffect(() => {
    const node = logRef.current
    if (!node) return
    const distance = node.scrollHeight - node.scrollTop - node.clientHeight
    if (distance < AUTOSCROLL_GAP) node.scrollTop = node.scrollHeight
  }, [messages, isSending, error])

  useEffect(() => {
    if (!isOpen) return
    inputRef.current?.focus()

    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
        launcherRef.current?.focus()
      }
    }
    const onPointerDown = (event) => {
      if (panelRef.current && !panelRef.current.contains(event.target) &&
          !launcherRef.current?.contains(event.target)) {
        setIsOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onPointerDown)
    }
  }, [isOpen])

  const submit = useCallback(
    (event) => {
      event?.preventDefault()
      const text = draft.trim()
      if (!text || isSending) return
      setDraft('')
      send(text)
    },
    [draft, isSending, send],
  )

  const pickSuggestion = useCallback(
    (text) => {
      if (isSending) return
      send(text)
    },
    [isSending, send],
  )

  const onKeyDownInput = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) submit(event)
  }

  const close = () => {
    setIsOpen(false)
    launcherRef.current?.focus()
  }

  if (!isOpen) {
    return (
      <div className={styles.wrapper}>
        <button
          ref={launcherRef}
          type="button"
          className={styles.launcher}
          onClick={() => setIsOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={false}
        >
          <span className={styles.launcherIcon} aria-hidden="true">
            <Sparkles size={13} />
          </span>
          {copy("Ask the AI assistant")}
        </button>
      </div>
    )
  }

  const showIntro = messages.length === 0

  return (
    <div className={styles.wrapper}>
      <section
        ref={panelRef}
        className={styles.panel}
        role="dialog"
        aria-modal="false"
        aria-labelledby="ai-assistant-title"
      >
        <header className={styles.panelHeader}>
          <div className={styles.headerCopy}>
            <h2 className={styles.headerTitle} id="ai-assistant-title">
              <span className={styles.headerMark} aria-hidden="true">
                <Sparkles size={13} />
              </span>
              TECH FORWARD Assistant
            </h2>
            <p className={styles.headerSubtitle}>{copy("Live answers from the conference programme")}</p>
          </div>
          <div className={styles.headerActions}>
            <button
              type="button"
              className={styles.iconButton}
              onClick={reset}
              aria-label={copy("Start a new conversation")}
              title={copy("New conversation")}
              disabled={messages.length === 0 && !error}
            >
              <RotateCcw size={15} aria-hidden="true" />
            </button>
            <button
              type="button"
              className={styles.iconButton}
              onClick={close}
              aria-label={copy("Close the assistant")}
            >
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div ref={logRef} className={styles.log} aria-live="polite" aria-busy={isSending}>
          {showIntro && (
            <div className={styles.intro}>
              <p className={styles.introTitle}>{copy("Ask about the TECH FORWARD programme")}</p>
              <p className={styles.introText}>
                Sessions, rooms, speakers and materials come straight from the conference
                database. Ask in English, Slovak, Ukrainian or Russian.
              </p>
              <div className={styles.suggestions}>
                {SUGGESTIONS.map((text) => (
                  <button
                    key={text}
                    type="button"
                    className={styles.suggestion}
                    onClick={() => pickSuggestion(text)}
                    disabled={isSending}
                  >
                    {text}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((message) => (
            <Bubble key={message.id} role={message.role}>
              {message.content}
            </Bubble>
          ))}

          {isSending && (
            <div className={`${styles.row} ${styles.rowAssistant}`}>
              <span className={styles.author}>{copy("Assistant")}</span>
              <div className={`${styles.bubble} ${styles.bubbleAssistant} ${styles.typing}`}>
                <span className={styles.srOnly}>{copy("The assistant is typing")}</span>
                <span className={styles.typingDot} aria-hidden="true" />
                <span className={styles.typingDot} aria-hidden="true" />
                <span className={styles.typingDot} aria-hidden="true" />
              </div>
            </div>
          )}

          {error && <ErrorNote error={error} onRetry={retry} />}
        </div>

        <form className={styles.composer} onSubmit={submit}>
          <div className={styles.composerRow}>
            <label className={styles.srOnly} htmlFor="ai-assistant-input">
              Your question for the TECH FORWARD assistant
            </label>
            <textarea
              ref={inputRef}
              id="ai-assistant-input"
              className={styles.input}
              rows={1}
              value={draft}
              maxLength={AI_MAX_MESSAGE_LENGTH}
              placeholder={copy("Ask about sessions, rooms or speakers…")}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onKeyDownInput}
            />
            <button
              type="submit"
              className={styles.submit}
              disabled={isSending || !draft.trim()}
              aria-label={copy("Send question")}
            >
              <ArrowUp size={18} aria-hidden="true" />
            </button>
          </div>
          <p className={styles.footnote}>
            {copy("Answers use the conference database only · 10 questions per minute")}
            <span className={styles.footnoteCount}>
              {draft.length > 0 ? `${draft.length}/${AI_MAX_MESSAGE_LENGTH}` : ''}
            </span>
          </p>
        </form>
      </section>
    </div>
  )
}

export default AssistantWidget
