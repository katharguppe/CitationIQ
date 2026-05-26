import { Test, TestingModule } from '@nestjs/testing';
import { EmailSender } from '../helpers/email-sender';
import * as nodemailer from 'nodemailer';

jest.mock('nodemailer');

describe('EmailSender', () => {
  let emailSender: EmailSender;
  let sendMailMock: jest.Mock;

  beforeEach(async () => {
    process.env['SMTP_HOST'] = 'smtp.gmail.com';
    process.env['SMTP_PORT'] = '587';
    process.env['SMTP_USER'] = 'briefs@aeo-suite.local';
    process.env['SMTP_PASS'] = 'test-pass';
    process.env['SMTP_FROM'] = 'briefs@aeo-suite.local';

    sendMailMock = jest.fn().mockResolvedValue({ messageId: 'test-msg-id' });
    (nodemailer.createTransport as jest.Mock).mockReturnValue({ sendMail: sendMailMock });

    const module: TestingModule = await Test.createTestingModule({
      providers: [EmailSender],
    }).compile();

    emailSender = module.get<EmailSender>(EmailSender);
  });

  it('should send brief email via SMTP', async () => {
    const clientEmail = 'demo@aeo-suite.local';
    const clientName = 'Test Motors';
    const html = '<h1>Test Brief</h1>';

    const result = await emailSender.sendBrief(clientEmail, clientName, html);

    expect(result).toEqual({ id: 'test-msg-id' });
    expect(sendMailMock).toHaveBeenCalledWith(
      expect.objectContaining({
        to: expect.stringContaining(clientEmail),
        html,
      }),
    );
  });

  it('should format email with subject and from address', async () => {
    const clientEmail = 'demo@aeo-suite.local';
    const clientName = 'Test Motors';
    const html = '<h1>Test</h1>';

    await emailSender.sendBrief(clientEmail, clientName, html);

    const call = sendMailMock.mock.calls[0][0];
    expect(call.subject).toContain('Weekly Brief');
    expect(call.from).toContain('briefs@aeo-suite.local');
    expect(call.from).toContain('CitationIQ');
  });
});
