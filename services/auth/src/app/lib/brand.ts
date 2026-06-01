export const BRAND = {
  name: 'Vystral',
  tagline: 'Signal Intelligence',
  version: 'v4.2 · live now',
  headline: 'Turn product signals into decisions before they go stale.',
  blurb:
    'Vystral connects your usage, support, and revenue data into a single live stream of evidence — so your team stops debating what happened and starts deciding what to do.',
  socialProof: {
    avatars: [
      { initials: 'MJ', color: '#7C3AED' },
      { initials: 'RK', color: '#0EA5E9' },
      { initials: 'AL', color: '#10B981' },
      { initials: 'SO', color: '#F59E0B' },
    ],
    label: 'Trusted by',
    count: '2,400+ product teams',
  },
  stats: [
    { value: '1.2M', label: 'signals/day' },
    { value: '<40ms', label: 'p99 query' },
    { value: 'SOC 2', label: 'Type II' },
  ],
  legal: {
    copyright: '© 2026 Vystral, Inc.',
    links: [
      { label: 'Privacy', href: '#' },
      { label: 'Terms', href: '#' },
      { label: 'Status', href: '#' },
    ],
  },
} as const;
