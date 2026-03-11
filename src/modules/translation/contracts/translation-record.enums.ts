export enum TranslationPurpose {
  INBOUND_TO_ZH = 'inbound_to_zh',
  OUTBOUND_TO_USER = 'outbound_to_user',
  REVIEW = 'review',
  RETRY = 'retry',
}

export enum TranslationRecordStatus {
  SUCCESS = 'success',
  FAILED = 'failed',
  REVIEWED = 'reviewed',
}

export enum TranslationReviewStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  CORRECTED = 'corrected',
}
