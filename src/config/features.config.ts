export interface FeatureFlags {
  agent: boolean;
  order: boolean;
  dashboard: boolean;
  analytics: boolean;
  logs: boolean;
  dataExport: boolean;
  mq: boolean;
}

export const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  agent: false,
  order: false,
  dashboard: false,
  analytics: false,
  logs: false,
  dataExport: false,
  mq: false,
};

function parseBoolean(value: unknown, fallback = false): boolean {
  if (typeof value !== 'string') {
    return fallback;
  }

  return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
}

export function resolveFeatureFlags(
  source: NodeJS.ProcessEnv = process.env,
): FeatureFlags {
  return {
    agent: parseBoolean(source.FEATURE_AGENT, DEFAULT_FEATURE_FLAGS.agent),
    order: parseBoolean(source.FEATURE_ORDER, DEFAULT_FEATURE_FLAGS.order),
    dashboard: parseBoolean(
      source.FEATURE_DASHBOARD,
      DEFAULT_FEATURE_FLAGS.dashboard,
    ),
    analytics: parseBoolean(
      source.FEATURE_ANALYTICS,
      DEFAULT_FEATURE_FLAGS.analytics,
    ),
    logs: parseBoolean(source.FEATURE_LOGS, DEFAULT_FEATURE_FLAGS.logs),
    dataExport: parseBoolean(
      source.FEATURE_DATA_EXPORT,
      DEFAULT_FEATURE_FLAGS.dataExport,
    ),
    mq: parseBoolean(source.FEATURE_MQ, DEFAULT_FEATURE_FLAGS.mq),
  };
}

export function isFeatureEnabled(feature: keyof FeatureFlags): boolean {
  return resolveFeatureFlags()[feature];
}
