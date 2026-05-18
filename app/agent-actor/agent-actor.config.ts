export const AUTO_EXECUTABLE_TYPES: string[] = [
  'content_generation',
  'schema_update',
  'social_post_draft',
];

export const TYPE_TO_CATEGORY: Record<string, string> = {
  press_coverage:       'pr',
  talk_show:            'pr',
  directory_submission: 'aggregator',
  aggregator_profile:   'aggregator',
  social_media_post:    'social_media',
  content_gap:          'content',
};

export const TYPE_TO_PLATFORM: Record<string, string> = {
  social_media_post: 'linkedin',
  talk_show:         'linkedin',
};
