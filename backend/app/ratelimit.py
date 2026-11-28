"""Простий обмежувач частоти запитів (ковзне вікно, пам'ять процесу)."""
import math
import threading
import time
from collections import deque


class SlidingWindowLimiter:
    """Дозволяє не більше max_hits запитів за window_seconds з одного ключа."""

    MAX_KEYS = 10_000  # захист від розростання пам'яті

    def __init__(self, max_hits: int, window_seconds: int, time_fn=time.monotonic):
        self.max_hits = max_hits
        self.window = window_seconds
        self._now = time_fn
        self._hits: dict[str, deque] = {}
        self._lock = threading.Lock()

    def hit(self, key: str) -> int:
        """0 — запит дозволено (і зафіксовано); інакше — скільки секунд чекати."""
        with self._lock:
            now = self._now()
            if len(self._hits) >= self.MAX_KEYS:
                self._hits = {
                    k: q for k, q in self._hits.items() if q and now - q[-1] < self.window
                }
            q = self._hits.setdefault(key, deque())
            while q and now - q[0] >= self.window:
                q.popleft()
            if len(q) >= self.max_hits:
                return max(1, math.ceil(self.window - (now - q[0])))
            q.append(now)
            return 0

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()
