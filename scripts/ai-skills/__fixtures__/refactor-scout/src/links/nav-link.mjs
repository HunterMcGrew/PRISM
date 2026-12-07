export function isExternalNavHref(href, siteHost) {
	const siteOrigin = `https://${siteHost}`;
	const target = new URL(href, siteOrigin);

	return target.origin !== siteOrigin;
}
