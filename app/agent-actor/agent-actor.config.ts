// app/agent-actor/agent-actor.config.ts

// Types the processor can auto-execute
export const AUTO_EXECUTABLE_TYPES: string[] = [
  'content_generation',
  'schema_update',
  'schema_markup',      // Groq alias for schema_update
  'social_post_draft',
  'pr_outreach',
  'review_request',
];

export const TYPE_TO_CATEGORY: Record<string, string> = {
  press_coverage:       'pr',
  talk_show:            'pr',
  pr_outreach:          'pr',
  directory_submission: 'aggregator',
  aggregator_profile:   'aggregator',
  social_media_post:    'social_media',
  social_post_draft:    'social_media',
  content_gap:          'content',
  content_generation:   'content',
  entity_creation:      'entity',
  review_request:       'review',
  awards:               'pr',
  reddit_reply:         'social_media',
};

export const TYPE_TO_PLATFORM: Record<string, string> = {
  social_media_post:    'linkedin',
  social_post_draft:    'linkedin',
  talk_show:            'linkedin',
  reddit_reply:         'reddit',
};
