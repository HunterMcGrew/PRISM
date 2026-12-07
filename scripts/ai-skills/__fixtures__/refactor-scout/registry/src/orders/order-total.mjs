import { formatPrice } from "../money/format-price.mjs";

export function orderTotalLabel(lines) {
	const cents = lines.reduce((sum, line) => sum + line.cents * line.qty, 0);

	return formatPrice(cents);
}
