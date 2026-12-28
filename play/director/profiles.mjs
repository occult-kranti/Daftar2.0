// Suggested variable names, never credential values. These describe a user's
// separate application, not additional permissions for the running office.
export const profiles = {
  'Game hosting': {
    'Game server': ['GAME_SERVER_URL', 'GAME_SERVER_TOKEN', 'MATCHMAKER_URL'],
    'R2 assets': [
      'R2_BUCKET',
      'R2_ENDPOINT',
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
    ],
    Monitoring: ['SENTRY_DSN', 'SENTRY_AUTH_TOKEN'],
  },
  'AI and voice': {
    'Model router': ['OPENROUTER_API_KEY', 'MODEL_ID'],
    Speech: ['ELEVENLABS_API_KEY', 'VOICE_ID'],
    Rendering: ['REPLICATE_API_TOKEN', 'MESHY_API_KEY'],
  },
  Commerce: {
    Stripe: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'],
    Messaging: ['RESEND_API_KEY', 'EMAIL_FROM'],
    Analytics: ['POSTHOG_API_KEY'],
  },
  Operations: {
    Delivery: ['LINEAR_API_KEY', 'SLACK_WEBHOOK_URL'],
    Storage: [
      'S3_BUCKET',
      'S3_REGION',
      'S3_ACCESS_KEY_ID',
      'S3_SECRET_ACCESS_KEY',
    ],
  },
};
export const baseNames = [
  'GITHUB_TOKEN',
  'GITHUB_REPOSITORY',
  'OPENAI_API_KEY',
  'ANTHROPIC_API_KEY',
  'CLOUDFLARE_ACCOUNT_ID',
  'CLOUDFLARE_API_TOKEN',
  'SUPABASE_URL',
  'SUPABASE_PUBLISHABLE_KEY',
];
export function manifest(profile) {
  const groups = profiles[profile];
  if (!Object.hasOwn(profiles, profile)) throw Error('Unknown profile.');
  return (
    [
      '# Optional service settings for a separate app. Keep real values server-side.',
      '# Account and hosting',
      ...baseNames,
      ...Object.entries(groups).flatMap(([k, items]) => ['# ' + k, ...items]),
    ]
      .map((line) => (line.startsWith('#') ? line : line + '=REPLACE_ME'))
      .join('\n') + '\n'
  );
}
