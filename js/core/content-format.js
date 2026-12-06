/**
 * Content formatting, XSS escaping, and inline marker serialization/parsing.
 * Supports: [img:<dataURI>], [pdf:<name>::<dataURI>], [code:<text>], [hl:<text>]
 * Also supports legacy <mark>...</mark> tags gracefully.
 */

const IMG_REGEX = /\[img:(.*?)\]/g;
const PDF_REGEX = /\[pdf:(.*?)::(.*?)\]/g;
const CODE_REGEX = /\[code:([\s\S]*?)\](?=\s*(?:\n|$|\[(?:img|pdf|code|hl):))/g;
const CODE_FALLBACK_REGEX = /\[code:([\s\S]*?)\]/g;

/** Escape HTML special characters to prevent XSS injection. */
export function escapeHtml(text) {
    if (!text) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/** Parse a note's raw content into clean body text and structured attachments. */
export function parseNoteContent(rawContent = '') {
    let working = String(rawContent || '');
    const images = [];
    const pdfs = [];
    const codes = [];

    working = working.replace(IMG_REGEX, (_, src) => {
        if (src) images.push(src.trim());
        return '';
    });

    working = working.replace(PDF_REGEX, (_, name, dataUrl) => {
        if (dataUrl) pdfs.push({ name: name || 'document.pdf', dataUrl: dataUrl.trim() });
        return '';
    });

    const codePattern = working.match(CODE_REGEX) ? CODE_REGEX : CODE_FALLBACK_REGEX;
    working = working.replace(codePattern, (_, codeText) => {
        if (codeText !== undefined) codes.push(decodeCodeMarker(codeText));
        return '';
    });

    // Normalize legacy <mark>...</mark> to [hl:...] for clean editing
    working = working.replace(/<mark>([\s\S]*?)<\/mark>/gi, '[hl:$1]');

    const bodyText = working.replace(/\n{3,}/g, '\n\n').trim();
    return { bodyText, images, pdfs, codes };
}

/** Encode a code snippet safely for storage inside [code:...]. */
function encodeCodeMarker(codeText) {
    return String(codeText || '').replace(/\]/g, '&#93;');
}

/** Decode a code snippet from [code:...]. */
function decodeCodeMarker(markerBody) {
    return String(markerBody || '').replace(/&#93;/g, ']');
}

/** Re-serialize body text and structured attachments back into raw content string. */
export function serializeNoteContent({ bodyText = '', images = [], pdfs = [], codes = [] }) {
    const parts = [];
    const trimmedBody = String(bodyText || '').trim();
    if (trimmedBody) parts.push(trimmedBody);

    images.forEach(src => {
        if (src) parts.push(`[img:${src}]`);
    });
    pdfs.forEach(pdf => {
        if (pdf && pdf.dataUrl) {
            const safeName = String(pdf.name || 'document.pdf').replace(/::|\]/g, '_');
            parts.push(`[pdf:${safeName}::${pdf.dataUrl}]`);
        }
    });
    codes.forEach(code => {
        if (code !== undefined && code !== null && String(code).length > 0) {
            parts.push(`[code:${encodeCodeMarker(code)}]`);
        }
    });

    return parts.join('\n');
}

/** Return counts of embedded media attachments in raw content. */
export function getContentMediaCounts(rawContent = '') {
    const { images, pdfs, codes } = parseNoteContent(rawContent);
    return {
        imgCount: images.length,
        pdfCount: pdfs.length,
        codeCount: codes.length
    };
}

/** Extract plain searchable text from raw content (excluding base64 URIs). */
export function extractSearchableText(rawContent = '') {
    const { bodyText, pdfs, codes } = parseNoteContent(rawContent);
    const pdfNames = pdfs.map(p => p.name).join(' ');
    const codeTexts = codes.join(' ');
    return `${bodyText.replace(/\[hl:([\s\S]*?)\]/g, '$1')} ${pdfNames} ${codeTexts}`.trim();
}

/** Render a card body snippet as safe HTML with <mark> highlights preserved. */
export function renderCardSnippetHtml(rawContent = '') {
    const { bodyText, codes } = parseNoteContent(rawContent);
    let text = bodyText;
    if (!text && codes.length > 0) {
        text = codes[0];
    }
    if (!text) return '';

    // Tokenize [hl:...] so everything gets HTML-escaped safely first
    const hlRegex = /\[hl:([\s\S]*?)\]/g;
    let html = '';
    let lastIndex = 0;
    let match;

    while ((match = hlRegex.exec(text)) !== null) {
        html += escapeHtml(text.slice(lastIndex, match.index));
        html += `<mark>${escapeHtml(match[1])}</mark>`;
        lastIndex = match.index + match[0].length;
    }
    html += escapeHtml(text.slice(lastIndex));
    return html;
}
