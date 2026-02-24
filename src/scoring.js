const DEFAULT_RELEVANCE_DAYS = 30;

export function score(count, lastTsSec, nowSec, options = {}) {
	const recencyDays = Math.max(0, (nowSec - lastTsSec) / 86400);
	const recencyHalfLife = options.recencyHalfLifeDays ?? DEFAULT_RELEVANCE_DAYS;
	const recency = Math.max(0, 1.2 - recencyDays / recencyHalfLife);
	return Math.log2(1 + count) + recency;
}

export function shouldKeepByDays(tsSec, nowSec, days) {
	return nowSec - tsSec <= days * 86400;
}
