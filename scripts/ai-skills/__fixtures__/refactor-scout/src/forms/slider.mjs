export function clampSliderValue(next, lowest, highest) {
	if (next < lowest) return lowest;
	if (next > highest) return highest;

	return next;
}
