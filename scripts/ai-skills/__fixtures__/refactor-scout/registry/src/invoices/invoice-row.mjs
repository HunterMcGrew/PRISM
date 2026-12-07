export function invoiceUnitPrice(unitCents) {
	const dollars = (unitCents / 100).toFixed(2);

	return "$" + dollars;
}
