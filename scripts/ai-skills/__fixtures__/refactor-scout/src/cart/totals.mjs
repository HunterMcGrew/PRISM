const FREE_SHIPPING_MIN = 50;

export function qualifiesForFreeShipping(store) {
	const cart = store.get("cart");
	const subtotal = cart.items.reduce((sum, item) => sum + item.price * item.qty, 0);

	return subtotal >= FREE_SHIPPING_MIN;
}
