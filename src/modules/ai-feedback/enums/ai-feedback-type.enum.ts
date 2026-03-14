export enum AiFeedbackType {
  ADOPTED = 'adopted',
  EDITED = 'edited',
  REJECTED = 'rejected',
  THUMBS_UP = 'thumbs_up',
  THUMBS_DOWN = 'thumbs_down',
  HUMAN_TAKEOVER = 'human_takeover',
  CORRECTED = 'corrected',
}

export const AI_FEEDBACK_OUTCOME_TYPES = [
  AiFeedbackType.ADOPTED,
  AiFeedbackType.EDITED,
  AiFeedbackType.REJECTED,
] as const;

export const AI_FEEDBACK_AUTO_REPLY_TYPES = [
  AiFeedbackType.HUMAN_TAKEOVER,
  AiFeedbackType.CORRECTED,
] as const;