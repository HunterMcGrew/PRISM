export function receiptLinePrice(cents) {
	return "$" + (cents / 100).toFixed(2);
}
