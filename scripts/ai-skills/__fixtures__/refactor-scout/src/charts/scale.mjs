export function clampToDomain(value, min, max) {
	return Math.min(Math.max(value, min), max);
}
