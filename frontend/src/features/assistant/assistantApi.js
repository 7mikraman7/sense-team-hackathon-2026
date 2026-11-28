/**
 * HTTP-клієнт AI-асистента. Контракт: docs/api.md → POST /api/ai/chat.
 *
 * Використовує спільний request() зі services/api.js, тому мережеві збої
 * перетворюються на ApiError(code: 'network_error'), а помилки API — на
 * ApiError зі status і code (too_many_requests / ai_upstream_error / ai_unavailable).
 */
import { request, unwrap } from '../../services/api.js'

export const AI_CHAT_PATH = '/api/ai/chat'

/** Максимальна довжина повідомлення — як у бекенді (ChatRequest.message). */
export const AI_MAX_MESSAGE_LENGTH = 4000

/** Коди помилок, які показуємо користувачу по-різному. */
export const AI_ERROR_CODES = Object.freeze({
  RATE_LIMIT: 'too_many_requests',
  UPSTREAM: 'ai_upstream_error',
  UNAVAILABLE: 'ai_unavailable',
  NETWORK: 'network_error',
})

/**
 * Надсилає повідомлення асистенту.
 *
 * @param {string} message текст користувача
 * @param {{history?: Array<{role: 'user'|'assistant', content: string}>, signal?: AbortSignal}} [options]
 * @returns {Promise<string>} текст відповіді асистента
 */
export async function sendChatMessage(message, { history = [], signal } = {}) {
  const text = typeof message === 'string' ? message.trim() : ''
  if (!text) throw new TypeError('A message is required.')

  const payload = await request(AI_CHAT_PATH, {
    method: 'POST',
    body: { message: text, history },
    signal,
  })

  const data = unwrap(payload)
  const reply = typeof data?.reply === 'string' ? data.reply.trim() : ''
  if (!reply) {
    const error = new Error('The assistant returned an empty answer.')
    error.name = 'ApiError'
    error.status = 0
    error.code = 'invalid_response'
    throw error
  }
  return reply
}

/**
 * Готове до показу повідомлення для помилки. Ніколи не розкриває деталі провайдера.
 * @param {unknown} error
 * @returns {{title: string, message: string, canRetry: boolean}}
 */
export function describeAiError(error) {
  const status = error?.status
  const code = error?.code

  if (code === AI_ERROR_CODES.RATE_LIMIT || status === 429) {
    return {
      title: 'Too many questions in a row',
      message: 'The assistant allows 10 questions per minute. Please wait a moment and try again.',
      canRetry: true,
    }
  }

  if (code === AI_ERROR_CODES.UPSTREAM || status === 502) {
    return {
      title: 'The assistant could not answer',
      message: 'The AI service had a problem with this question. Please try again.',
      canRetry: true,
    }
  }

  if (code === AI_ERROR_CODES.UNAVAILABLE || status === 503) {
    return {
      title: 'The assistant is offline',
      message: 'The AI assistant is temporarily unavailable. Please try again later.',
      canRetry: true,
    }
  }

  if (code === AI_ERROR_CODES.NETWORK) {
    return {
      title: 'Cannot reach the assistant',
      message: 'Check that the backend is running and try again.',
      canRetry: true,
    }
  }

  return {
    title: 'Something went wrong',
    message: 'The assistant could not process your question. Please try again.',
    canRetry: true,
  }
}
