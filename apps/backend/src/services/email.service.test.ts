import { describe, expect, it } from 'vitest';
import { renderEmail, resolveEmailProviderKind, isDeliverableAddress } from './email.service';

/**
 * Provider precedence is what makes local → VPS a configuration change:
 * SMTP (Mailpit / any relay) wins, SES is the cloud-native fallback.
 */
describe('resolveEmailProviderKind', () => {
  it('prefers SMTP when SMTP_HOST is set', () => {
    expect(
      resolveEmailProviderKind({
        SMTP_HOST: 'localhost',
        SES_REGION: 'eu-west-3',
        SES_FROM_EMAIL: 'no-reply@ubercole.test',
        AWS_ACCESS_KEY_ID: 'key',
        AWS_SECRET_ACCESS_KEY: 'secret',
      } as NodeJS.ProcessEnv),
    ).toBe('smtp');
  });

  it('falls back to SES when only SES is fully configured', () => {
    expect(
      resolveEmailProviderKind({
        SES_REGION: 'eu-west-3',
        SES_FROM_EMAIL: 'no-reply@ubercole.test',
        AWS_ACCESS_KEY_ID: 'key',
        AWS_SECRET_ACCESS_KEY: 'secret',
      } as NodeJS.ProcessEnv),
    ).toBe('ses');
  });

  it('does not treat a partial SES config as a provider', () => {
    expect(
      resolveEmailProviderKind({ SES_REGION: 'eu-west-3' } as NodeJS.ProcessEnv),
    ).toBeNull();
  });

  it('returns null when nothing is configured', () => {
    expect(resolveEmailProviderKind({} as NodeJS.ProcessEnv)).toBeNull();
  });
});

describe('renderEmail', () => {
  it('renders the OTP template with the code in subject, text and HTML', () => {
    const mail = renderEmail('otp', { code: '123456', expiresMinutes: 10 });
    expect(mail.subject).toContain('123456');
    expect(mail.text).toContain('123456');
    expect(mail.text).toContain('10 minutes');
    expect(mail.html).toContain('123456');
  });

  it('escapes HTML in notification content', () => {
    const mail = renderEmail('notification', {
      title: 'Trip <update>',
      body: 'Driver said "hi" & left',
    });
    expect(mail.subject).toBe('Trip <update>');
    expect(mail.html).toContain('Trip &lt;update&gt;');
    expect(mail.html).toContain('&quot;hi&quot; &amp; left');
    expect(mail.html).not.toContain('<update>');
  });

  it('includes a call to action when a URL is given', () => {
    const mail = renderEmail('notification', {
      title: 'Order ready',
      body: 'Pick up your order',
      ctaLabel: 'Open order',
      ctaUrl: 'https://ubercole.test/orders/1',
    });
    expect(mail.html).toContain('https://ubercole.test/orders/1');
    expect(mail.html).toContain('Open order');
    expect(mail.text).toContain('Open order: https://ubercole.test/orders/1');
  });
});

describe('isDeliverableAddress', () => {
  it('skips reserved demo and test domains', () => {
    for (const to of ['driver@ubercole.test', 'x@local', 'a@example.com', 'b@foo.invalid', 'c@svc.local']) {
      expect(isDeliverableAddress(to), to).toBe(false);
    }
  });

  it('accepts real addresses', () => {
    for (const to of ['user@gmail.com', 'ops@ubercole.dz', 'x@subdomain.example.org']) {
      expect(isDeliverableAddress(to), to).toBe(true);
    }
  });
});
