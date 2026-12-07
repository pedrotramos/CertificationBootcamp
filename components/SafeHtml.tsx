import React, { useMemo } from 'react';
import DOMPurify from 'dompurify';
import { safeImageUrl } from '../services/safeImageUrl';

const HTML_TAGS = [
  'p', 'pre', 'code', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'strong',
  'em', 'ul', 'ol', 'li', 'br', 'blockquote', 'h3', 'h4', 'a', 'span',
  'img',
];

DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.nodeName === 'A') {
    const href = node.getAttribute('href')?.trim() ?? '';
    const protocol = href.match(/^([a-z][a-z\d+.-]*):/i)?.[1].toLowerCase();
    if (protocol && ['http', 'https', 'mailto'].includes(protocol)) {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer');
      return;
    }
    node.removeAttribute('target');
    node.removeAttribute('rel');
    return;
  }

  if (node.nodeName === 'IMG') {
    const src = node.getAttribute('src');
    const candidateSrc = src?.trim() ?? '';
    // Data URIs são aceitos somente nos campos de imagem da questão, nunca em HTML inline.
    const safeSrc = candidateSrc.startsWith('data:') ? null : safeImageUrl(candidateSrc);
    node.removeAttribute('srcset');
    if (!safeSrc) {
      node.removeAttribute('src');
      node.removeAttribute('referrerpolicy');
      return;
    }
    node.setAttribute('src', safeSrc);
    node.setAttribute('referrerpolicy', 'no-referrer');
  }
});

DOMPurify.addHook('uponSanitizeAttribute', (node, data) => {
  if (node.nodeName !== 'IMG' || !['width', 'height'].includes(data.attrName)) return;
  if (/^\d{1,4}$/.test(data.attrValue)) data.forceKeepAttr = true;
});

export function sanitizeHtml(value: string): string {
  return DOMPurify.sanitize(value, {
    ALLOWED_TAGS: HTML_TAGS,
    ALLOWED_ATTR: ['href', 'src', 'alt', 'width', 'height', 'referrerpolicy'],
    ALLOW_DATA_ATTR: false,
    FORBID_ATTR: ['style'],
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):|\/(?!\/)|#|\?|\.\.?\/)/i,
  });
}

interface SafeHtmlProps {
  html: string;
  as?: 'div' | 'h2' | 'p';
  className?: string;
  style?: React.CSSProperties;
}

export default function SafeHtml({ html, as: Element = 'div', className, style }: SafeHtmlProps) {
  const sanitizedHtml = useMemo(() => sanitizeHtml(html), [html]);
  return <Element className={className} style={style} dangerouslySetInnerHTML={{ __html: sanitizedHtml }} />;
}
