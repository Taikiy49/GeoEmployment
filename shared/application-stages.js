export const APPLICATION_STAGES = Object.freeze(['applied', 'hired', 'rejected']);

export const APPLICATION_STAGE_LABELS = Object.freeze({
  applied: 'Applied',
  hired: 'Hired',
  rejected: 'Rejected',
});

export const REJECTION_REASON_LIMIT = 2_000;

// Older intermediate stages remain in history but are grouped under Applied.
export const displayApplicationStage = (stage) => APPLICATION_STAGES.includes(stage) ? stage : 'applied';

export function buildApplicationStageUpdate(current, stage, rejectionReason, actor, changedAt = new Date().toISOString()) {
  if (current.stage === stage) return null;
  const stageHistory = Array.isArray(current.stageHistory) ? current.stageHistory : [];
  const auditTrail = Array.isArray(current.auditTrail) ? current.auditTrail : [];

  return {
    stage,
    stageHistory: [...stageHistory, {
      stage,
      changedAt,
      changedBy: actor,
      note: `Stage moved to ${APPLICATION_STAGE_LABELS[stage]}`,
      // Keep the reason separate from legacy notes or audit details used in exports.
      ...(stage === 'rejected' && rejectionReason ? { rejectionReason } : {}),
    }],
    auditTrail: [...auditTrail, {
      action: `Stage changed to ${stage}`,
      performedBy: actor,
      performedAt: changedAt,
      details: `From: ${current.stage || 'applied'} → To: ${stage}`,
    }],
  };
}
