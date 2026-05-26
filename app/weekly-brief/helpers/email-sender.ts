import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';

@Injectable()
export class EmailSender {
  private readonly logger = new Logger(EmailSender.name);
  private readonly transporter: nodemailer.Transporter;
  private readonly fromEmail: string;

  constructor() {
    this.fromEmail = process.env['SMTP_FROM'] || process.env['SMTP_USER'] || 'noreply@citationiq.local';

    this.transporter = nodemailer.createTransport({
      host: process.env['SMTP_HOST'] || 'smtp.gmail.com',
      port: parseInt(process.env['SMTP_PORT'] || '587', 10),
      secure: false,
      auth: {
        user: process.env['SMTP_USER'] || '',
        pass: process.env['SMTP_PASS'] || '',
      },
    });

    this.logger.log(`Using sender email: ${this.fromEmail}`);
  }

  async sendBrief(clientEmail: string, clientName: string, htmlContent: string): Promise<{ id: string }> {
    try {
      const info = await this.transporter.sendMail({
        from: `"CitationIQ" <${this.fromEmail}>`,
        to: `"${clientName}" <${clientEmail}>`,
        subject: `Your AEO Weekly Brief - ${this.getCurrentWeekLabel()}`,
        html: htmlContent,
      });

      this.logger.log(`Email sent: ${info.messageId}`);
      return { id: info.messageId };
    } catch (err) {
      this.logger.error(`EmailSender failed: ${(err as Error).message}`);
      throw err;
    }
  }

  private getCurrentWeekLabel(): string {
    const now = new Date();
    const weekStart = this.getMonday(now);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);

    return `${weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${weekEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  }

  private getMonday(date: Date): Date {
    const d = new Date(date);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    return new Date(d.setDate(diff));
  }
}
