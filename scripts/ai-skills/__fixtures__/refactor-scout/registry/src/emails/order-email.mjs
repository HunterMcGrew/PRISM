export function emailTotalPrice(totalCents) {
	return `$${(totalCents / 100).toFixed(2)}`;
}
