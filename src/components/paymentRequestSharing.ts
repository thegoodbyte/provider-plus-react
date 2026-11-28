export const PAYMENT_SHARE_KEY = 'payment_request_share';
export const SHARE_LANGUAGES = ['en', 'pl', 'cz'] as const;
export type ShareLanguage = typeof SHARE_LANGUAGES[number];
export const shareLanguage = (value: unknown): ShareLanguage => {
    const lang = String(value || '').toLowerCase().split(/[-_]/)[0];
    return lang === 'pl' ? 'pl' : lang === 'cz' || lang === 'cs' ? 'cz' : 'en';
};
export const defaultShareMessages: Record<ShareLanguage, string> = {
    en: 'Hello {{firstName}},\n\nYou can view your payment request {{invoiceNumber}} here:\n{{paymentUrl}}\n\nThank you,\nIboga Spirit',
    pl: 'Dzień dobry {{firstName}},\n\nTutaj znajdziesz swoją prośbę o płatność {{invoiceNumber}}:\n{{paymentUrl}}\n\nDziękujemy,\nIboga Spirit',
    cz: 'Dobrý den {{firstName}},\n\nZde si můžete prohlédnout svou žádost o platbu {{invoiceNumber}}:\n{{paymentUrl}}\n\nDěkujeme,\nIboga Spirit',
};
export const sharePlaceholders = ['firstName', 'invoiceNumber', 'requestedAmount', 'currency', 'paymentUrl'];
export function shareTemplateError(body: string) {
    if (!body.trim())
        return 'Enter a message.';
    if (body.length > 10000)
        return 'Keep the message within 10,000 characters.';
    if (!body.includes('{{paymentUrl}}'))
        return 'Include {{paymentUrl}} so the message contains the private link.';
    if ((body.match(/{{\s*([^{}]+)\s*}}/g) || []).some(token => !sharePlaceholders.includes(token.slice(2, -2).trim())))
        return 'Use only the supported placeholders shown below.';
    if (body.replace(/{{\s*([^{}]+)\s*}}/g, '').includes('{{') || body.replace(/{{\s*([^{}]+)\s*}}/g, '').includes('}}'))
        return 'Close each placeholder with matching double braces.';
    return '';
}
export const canSharePaymentRequest = (r: any) => Boolean(r?.publicHash && r?.status !== 'cancelled' && !r?.publicLinkRevokedAt);
export function localizedShareUrl(request: any, language: ShareLanguage) {
    if (!canSharePaymentRequest(request))
        return '';
    const hash = encodeURIComponent(request.publicHash);
    if (request.context === 'standalone_service')
        return `https://ibogaspirit.cz/clients/payment/services/${hash}?lang=${language}`;
    if (language === 'en')
        return `https://www.ibogaready.com/payment/${hash}`;
    return `https://ibogaspirit.${language === 'pl' ? 'pl' : 'cz'}/clients/payment/request/${hash}?lang=${language}`;
}
export function selectShareTemplate(templates: any[], language: ShareLanguage, key = PAYMENT_SHARE_KEY) {
    const matches = templates.filter(t => t.templateKey === key && (String(t.language || 'en').toLowerCase().split(/[-_]/)[0] === language || language === 'cz' && String(t.language).toLowerCase().split(/[-_]/)[0] === 'cs'));
    const active = matches.filter(t => t.active !== false).sort((a, b) => Number(b.display_id || 0) - Number(a.display_id || 0) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')) || String(b._id).localeCompare(String(a._id)));
    return { template: active[0], inactive: matches.length > 0 && active.length === 0 };
}
export function renderShareMessage(body: string, request: any, language: ShareLanguage) {
    const client = typeof request.clientId === 'object' ? request.clientId : {};
    const rawAmount = Number(request.requestedAmount ?? request.amountPaid ?? 0);
    const values: Record<string, string> = {
        firstName: client?.firstName || request.serviceDocument?.client?.name || '',
        invoiceNumber: String(request.invoiceNumber || request.display_id || ''),
        requestedAmount: Number.isFinite(rawAmount) ? rawAmount.toLocaleString(language === 'cz' ? 'cs-CZ' : language) : '',
        currency: request.currency || 'EUR', paymentUrl: localizedShareUrl(request, language),
    };
    return body.replace(/{{\s*([^{}]+)\s*}}/g, (_, key) => values[key.trim()] ?? '');
}

export const DEPOSIT_SHARE_KEY = 'payment_request_deposit';
export const defaultDepositShareMessages: Record<ShareLanguage, string> = {
  "pl": "Dziękujemy za zainteresowanie naszym retreatem Iboga.\n\nAby zarezerwować miejsce, prosimy o wpłatę zaliczki poprzez poniższy link:\n\n{{paymentUrl}}\n\nProszę pamiętać, że rezerwacje przyjmujemy według kolejności wpłat (kto pierwszy, ten lepszy).\n\nJeśli płatność będzie opóźniona, wybrany termin może być już niedostępny.\n\nDlatego prosimy o możliwie szybką wpłatę. Dziękujemy za zrozumienie 🙏\n\nW razie jakichkolwiek pytań proszę śmiało dać znać 🙂",
  "en": "Thank you for your interest in our Iboga retreat.\n\nTo reserve your place, please pay the deposit using the link below:\n\n{{paymentUrl}}\n\nReservations are accepted in order of payment. If payment is delayed, your preferred dates may no longer be available. Please pay as soon as possible. Thank you for your understanding.\n\nIf you have any questions, please let us know.",
  "cz": "Děkujeme za váš zájem o náš pobyt Iboga.\n\nPro rezervaci místa prosím uhraďte zálohu prostřednictvím tohoto odkazu:\n\n{{paymentUrl}}\n\nRezervace přijímáme v pořadí přijatých plateb. Při pozdější úhradě již vybraný termín nemusí být dostupný. Prosíme proto o co nejrychlejší platbu. Děkujeme za pochopení.\n\nMáte-li jakékoli dotazy, dejte nám prosím vědět."
};
