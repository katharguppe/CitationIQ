export const mockMailService = {
  sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
  sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
  sendInviteEmail: jest.fn().mockResolvedValue(undefined),
  sendTrialReminder: jest.fn().mockResolvedValue(undefined),
  sendTrialWarning: jest.fn().mockResolvedValue(undefined),
  sendTrialEnd: jest.fn().mockResolvedValue(undefined),
  sendNotificationEmail: jest.fn().mockResolvedValue(undefined),
  sendDigestEmail: jest.fn().mockResolvedValue(undefined),
};
