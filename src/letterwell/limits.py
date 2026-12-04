"""Bounded, per-process sliding windows. Run exactly one application worker."""

import math
import time
from collections import OrderedDict, deque
from collections.abc import Callable


class SlidingWindowLimiter:
    def __init__(
        self,
        requests: int,
        window: int,
        max_clients: int,
        clock: Callable[[], float] = time.monotonic,
    ):
        self.requests = requests
        self.window = window
        self.max_clients = max_clients
        self.clock = clock
        self.buckets: OrderedDict[str, deque[float]] = OrderedDict()

    def check(self, key: str) -> int:
        """Record an attempt; return zero if allowed, otherwise seconds to retry."""
        now = self.clock()
        cutoff = now - self.window
        # Ordered by latest admitted request: clean expired clients without a timer.
        while self.buckets:
            first = next(iter(self.buckets))
            if self.buckets[first][-1] > cutoff:
                break
            self.buckets.popitem(last=False)
        bucket = self.buckets.get(key)
        if bucket is None:
            if len(self.buckets) >= self.max_clients:
                oldest = next(iter(self.buckets.values()))
                return max(1, math.ceil(oldest[-1] + self.window - now))
            bucket = self.buckets[key] = deque()
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if len(bucket) >= self.requests:
            return max(1, math.ceil(bucket[0] + self.window - now))
        bucket.append(now)
        self.buckets.move_to_end(key)
        return 0
