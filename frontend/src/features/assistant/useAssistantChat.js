import { useCallback, useRef, useState } from 'react'
import { sendChatMessage } from './assistantApi.js'

/** Скільки останніх реплік тримаємо в історії для контексту діалогу. */
export const HISTORY_LIMIT = 10

let nextId = 1
const newMessage = (role, content) => ({ id: nextId++, role, content })

/**
 * Стан діалогу з AI-асистентом: повідомлення, індикатор очікування, помилка.
 *
 * `send()` не кидає винятків — помилка зберігається в стані, щоб компонент
 * показав її у своєму оформленні. `retry()` повторює останнє запитання.
 */
export function useAssistantChat() {
  const [messages, setMessages] = useState([])
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState(null)
  const controllerRef = useRef(null)
  const lastPromptRef = useRef('')

  const send = useCallback(async (rawMessage) => {
    const text = typeof rawMessage === 'string' ? rawMessage.trim() : ''
    if (!text || controllerRef.current) return

    const history = messages
      .filter((message) => message.role === 'user' || message.role === 'assistant')
      .slice(-HISTORY_LIMIT)
      .map(({ role, content }) => ({ role, content }))

    lastPromptRef.current = text
    setError(null)
    setIsSending(true)
    setMessages((current) => [...current, newMessage('user', text)])

    const controller = new AbortController()
    controllerRef.current = controller

    try {
      const reply = await sendChatMessage(text, { history, signal: controller.signal })
      if (!controller.signal.aborted) {
        setMessages((current) => [...current, newMessage('assistant', reply)])
      }
    } catch (err) {
      if (err?.name === 'AbortError' || controller.signal.aborted) return
      setError(err)
      // Прибираємо повідомлення користувача, яке не отримало відповіді,
      // щоб retry() не дублював його в історії.
      setMessages((current) => current.slice(0, -1))
    } finally {
      controllerRef.current = null
      setIsSending(false)
    }
  }, [messages])

  const retry = useCallback(() => {
    if (lastPromptRef.current) send(lastPromptRef.current)
  }, [send])

  const reset = useCallback(() => {
    controllerRef.current?.abort()
    controllerRef.current = null
    lastPromptRef.current = ''
    setMessages([])
    setError(null)
    setIsSending(false)
  }, [])

  return { messages, isSending, error, send, retry, reset }
}

export default useAssistantChat
