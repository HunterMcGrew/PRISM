const ABSOLUTE_URL = /^https?:\/\/([^/?#]+)/i;

export function cardLinkIsExternal(href, siteHost) {
	const match = ABSOLUTE_URL.exec(href);
	if (!match) return false;

	return match[1].toLowerCase() !== siteHost;
}
