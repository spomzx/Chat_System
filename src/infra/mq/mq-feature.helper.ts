export function isMqFeatureEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return ['1', 'true', 'yes', 'on'].includes(
    String(env.FEATURE_MQ || 'false').trim().toLowerCase(),
  );
}
