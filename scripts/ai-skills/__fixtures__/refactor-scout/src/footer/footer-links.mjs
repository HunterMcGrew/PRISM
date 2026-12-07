export function isOffsiteFooterLink(href, siteHost) {
	if (!href.startsWith("http://") && !href.startsWith("https://")) {
		return false;
	}

	return new URL(href).hostname !== siteHost;
}
