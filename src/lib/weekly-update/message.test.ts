import { describe, expect, it } from 'vitest';
import { buildMessage } from './message';
import type { ReportSite, WeeklyReport } from './report';

const baseUrl = 'https://umami.example.com';

function site(name: string, values: Partial<ReportSite> = {}): ReportSite {
  return {
    id: `id-${name}`,
    name,
    visitors: 50,
    usual: 50,
    change: 0,
    trend: 'steady',
    values: [],
    ...values,
  };
}

function build(report: Partial<WeeklyReport> = {}, imageUrl?: string) {
  return buildMessage(
    {
      dates: ['2026-12-14', '2026-12-21'],
      visitors: 400,
      usual: 500,
      change: -20,
      sites: [],
      small: [],
      silent: [],
      ...report,
    },
    { baseUrl, imageUrl },
  );
}

const getText = (message: ReturnType<typeof buildMessage>) =>
  message.blocks.map(block => JSON.stringify(block)).join('\n');

describe('headline', () => {
  it.each([
    [{ visitors: 1400, change: -36 }, '📉 1,400 visitors, 36% below usual'],
    [{ visitors: 400, change: 40 }, '📈 400 visitors, 40% above usual'],
    [{ visitors: 400, change: -8 }, '📊 400 visitors, 8% below usual'],
    [{ visitors: 400, change: 0 }, '📊 400 visitors, same as usual'],
    [{ visitors: 1, change: null }, '📊 1 visitor'],
  ])('%o', (report, headline) => {
    const message = build(report);

    expect(message.text).toBe(headline);
    expect(message.blocks[0]).toMatchObject({ type: 'header', text: { text: headline } });
  });

  it.each([
    ['2026-12-21', 'Dec 21–27, all sites'],
    ['2026-12-28', 'Dec 28 – Jan 3, all sites'],
  ])('names the week of %s', (week, label) => {
    expect(getText(build({ dates: [week] }))).toContain(label);
  });
});

it('gives each site its own line, linked to its report', () => {
  const { blocks } = build({
    sites: [
      site('up.com', { trend: 'up', visitors: 16, usual: 7.5, change: 113 }),
      site('new.com', { trend: 'new', visitors: 24, usual: null, change: null }),
      site('down.com', { trend: 'down', visitors: 1167, usual: 2282, change: -49 }),
      site('steady.com', { visitors: 63, usual: 77, change: -18 }),
    ],
  });

  expect(blocks[2]).toEqual({
    type: 'section',
    text: {
      type: 'mrkdwn',
      text: [
        '• ▲ *<https://umami.example.com/websites/id-up.com|up.com>* 16, usually 8',
        '• *<https://umami.example.com/websites/id-new.com|new.com>* 24, new',
        '• ▼ *<https://umami.example.com/websites/id-down.com|down.com>* 1,167, usually 2,282',
        '• *<https://umami.example.com/websites/id-steady.com|steady.com>* 63, about as usual',
      ].join('\n'),
    },
  });
});

it('puts small and silent sites on one line each', () => {
  const text = getText(
    build({
      small: [
        site('a.com', { visitors: 8 }),
        site('b.com', { visitors: 4, usual: null, trend: 'new' }),
      ],
      silent: [
        site('c.com', { visitors: 0, usual: 8.5 }),
        site('d.com', { visitors: 0, usual: null, trend: 'new' }),
      ],
    }),
  );

  expect(text).toContain(
    '*Under 10 visitors:* <https://umami.example.com/websites/id-a.com|a.com> 8, <https://umami.example.com/websites/id-b.com|b.com> 4 (new)',
  );
  expect(text).toContain(
    '*No visitors:* <https://umami.example.com/websites/id-c.com|c.com> (usually 9), <https://umami.example.com/websites/id-d.com|d.com> (new)',
  );
});

it('leaves out lines that have no sites', () => {
  const message = build();

  expect(getText(message)).not.toMatch(/Under 10|No visitors|•/);
  expect(message.blocks.map(({ type }) => type)).toEqual(['header', 'context', 'section']);
});

it('links to all trends and stops Slack from adding link previews', () => {
  const message = build();

  expect(message.blocks.at(-1)).toMatchObject({
    text: { text: '*<https://umami.example.com/trends|See all trends>*' },
  });
  expect(message).toMatchObject({ unfurl_links: false, unfurl_media: false });
});

it('shows the image only when there is one', () => {
  const imageUrl = `${baseUrl}/image?week=2026-12-21&signature=abc`;

  expect(build({}, imageUrl).blocks).toContainEqual(
    expect.objectContaining({ type: 'image', image_url: imageUrl }),
  );
  expect(getText(build())).not.toContain('"type":"image"');
});

it('keeps site names from breaking the links', () => {
  const text = getText(build({ sites: [site('<!channel> Q&A | blog', { id: 'id' })] }));

  expect(text).toContain('/websites/id|&lt;!channel&gt; Q&amp;A ¦ blog>');
});
