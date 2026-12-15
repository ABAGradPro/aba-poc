// =============================================================================
// clean-html.ts - fixes up the HTML after every generation.
// Click-to-edit needs every element to have its own id (data-aba-id), and the
// user's visual edits live in aba-overrides.css, which must load last. This
// runs the same way every time, without the AI.
// =============================================================================
import * as cheerio from 'cheerio';

/** The CSS file that holds the user's visual edits. */
export const OVERRIDES = 'aba-overrides.css';

/**
 * The deterministic clean-up after every generation (guide, Step 8):
 * - every element inside <body> gets a unique data-aba-id (existing ones are kept);
 * - aba-overrides.css is linked, and linked last, so its rules win.
 */
export function cleanHtml(html: string): { html: string; addedIds: number } {
  const $ = cheerio.load(html);

  // ----- 1. Collect the ids that already exist -----
  const used = new Set<string>();
  $('[data-aba-id]').each((_, el) => {
    used.add($(el).attr('data-aba-id')!);
  });

  // ----- 2. Give every element without an id a new one, e.g. "h1-1", "p-3" -----
  let addedIds = 0;
  const counters = new Map<string, number>();
  $('body *').each((_, el) => {
    const node = $(el);
    const current = node.attr('data-aba-id');
    if (current) return;
    const tag = (el as { tagName?: string }).tagName?.toLowerCase() ?? 'el';
    let n = counters.get(tag) ?? 0;
    // Count up until the id is not taken.
    let id: string;
    do {
      n += 1;
      id = `${tag}-${n}`;
    } while (used.has(id));
    counters.set(tag, n);
    used.add(id);
    node.attr('data-aba-id', id);
    addedIds += 1;
  });

  // ----- 3. Link aba-overrides.css as the last stylesheet -----
  $(`link[rel="stylesheet"][href$="${OVERRIDES}"]`).remove();
  if ($('head').length === 0) $('html').prepend('<head></head>');
  $('head').append(`<link rel="stylesheet" href="${OVERRIDES}">`);

  return { html: $.html(), addedIds };
}
