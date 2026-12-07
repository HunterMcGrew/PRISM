const FREE_SHIPPING_THRESHOLD_USD = 50;

export function shippingIsFree(store) {
	const { items } = store.get("cart");
	let total = 0;
	for (const line of items) {
		total += line.qty * line.price;
	}

	return total >= FREE_SHIPPING_THRESHOLD_USD;
}
