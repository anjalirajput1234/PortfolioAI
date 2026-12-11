import type { PlanTier } from '../../src/types/index.ts';

export interface EmailSendResult {
  configured: boolean;
  sent: boolean;
  message: string;
}

export function isEmailNotificationConfigured(): boolean {
  return Boolean(
    process.env.RESEND_API_KEY &&
      process.env.RESEND_API_KEY.trim().length > 8 &&
      process.env.RESEND_FROM_EMAIL
  );
}

export async function sendContactNotificationEmail(params: {
  recipientEmail: string;
  portfolioTitle: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  messagePreview: string;
}): Promise<EmailSendResult> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || apiKey.trim().length <= 8 || !from) {
    return {
      configured: false,
      sent: false,
      message:
        'Transactional email alerts require RESEND_API_KEY and RESEND_FROM_EMAIL. Inquiry was saved in your in-app inbox.',
    };
  }

  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(12000),
      body: JSON.stringify({
        from,
        to: [params.recipientEmail],
        reply_to: params.senderEmail,
        subject: `[PortfolioAI] New inquiry: ${params.subject}`,
        text: `You received a new inquiry on "${params.portfolioTitle}".\n\nFrom: ${params.senderName} (${params.senderEmail})\nSubject: ${params.subject}\n\n${params.messagePreview.slice(0, 800)}`,
      }),
    });
    if (!resp.ok) {
      return {
        configured: true,
        sent: false,
        message: `Email provider returned status ${resp.status}.`,
      };
    }
    return {
      configured: true,
      sent: true,
      message: 'Email notification sent.',
    };
  } catch {
    return {
      configured: true,
      sent: false,
      message: 'Unable to reach email provider.',
    };
  }
}

export interface BillingStatus {
  billingConfigured: boolean;
  secretKeyConfigured: boolean;
  proPriceConfigured: boolean;
  careerProPriceConfigured: boolean;
  mode: 'unconfigured' | 'test' | 'live';
  provider: 'stripe';
  message: string;
}

export function getBillingStatus(): BillingStatus {
  const secret = process.env.STRIPE_SECRET_KEY?.trim() || '';
  const secretKeyConfigured = secret.length > 8;
  const proPriceConfigured = Boolean(process.env.STRIPE_PRO_PRICE_ID?.trim());
  const careerProPriceConfigured = Boolean(
    process.env.STRIPE_CAREER_PRO_PRICE_ID?.trim()
  );
  const allPricesConfigured = proPriceConfigured && careerProPriceConfigured;
  const billingConfigured = secretKeyConfigured && allPricesConfigured;

  const mode: BillingStatus['mode'] = !secretKeyConfigured
    ? 'unconfigured'
    : secret.startsWith('sk_test_')
    ? 'test'
    : 'live';

  let message: string;
  if (!secretKeyConfigured) {
    message =
      'Live payments are inactive. Configure STRIPE_SECRET_KEY (use sk_test_... for Stripe Test Mode), STRIPE_PRO_PRICE_ID, and STRIPE_CAREER_PRO_PRICE_ID in server secrets to enable Stripe Checkout.';
  } else if (!allPricesConfigured) {
    message =
      'STRIPE_SECRET_KEY is present, but STRIPE_PRO_PRICE_ID and/or STRIPE_CAREER_PRO_PRICE_ID are missing. Checkout remains inactive until Price IDs are configured.';
  } else if (mode === 'test') {
    message =
      'Stripe Test Mode is active (sk_test_ key detected). Test cards only—no real money is collected.';
  } else {
    message = 'Stripe Live Mode checkout integration is connected.';
  }

  return {
    billingConfigured,
    secretKeyConfigured,
    proPriceConfigured,
    careerProPriceConfigured,
    mode,
    provider: 'stripe',
    message,
  };
}

export async function createStripeCheckoutSession(params: {
  uid: string;
  email: string;
  plan: PlanTier;
  successUrl: string;
  cancelUrl: string;
}): Promise<{
  billingConfigured: boolean;
  mode: BillingStatus['mode'];
  checkoutUrl?: string;
  message: string;
}> {
  const status = getBillingStatus();
  const secret = process.env.STRIPE_SECRET_KEY?.trim() || '';
  if (!status.secretKeyConfigured) {
    return {
      billingConfigured: false,
      mode: status.mode,
      message: status.message,
    };
  }

  const priceId =
    params.plan === 'career_pro'
      ? process.env.STRIPE_CAREER_PRO_PRICE_ID?.trim()
      : process.env.STRIPE_PRO_PRICE_ID?.trim();

  if (!priceId) {
    return {
      billingConfigured: false,
      mode: status.mode,
      message: `Stripe Price ID for ${params.plan === 'career_pro' ? 'STRIPE_CAREER_PRO_PRICE_ID' : 'STRIPE_PRO_PRICE_ID'} is not configured. Live payments remain inactive.`,
    };
  }

  try {
    const form = new URLSearchParams({
      mode: 'subscription',
      success_url: params.successUrl,
      cancel_url: params.cancelUrl,
      customer_email: params.email,
      client_reference_id: params.uid,
      'line_items[0][price]': priceId,
      'line_items[0][quantity]': '1',
    });

    const resp = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      signal: AbortSignal.timeout(15000),
      body: form.toString(),
    });
    const data = (await resp.json()) as { url?: string; error?: { message?: string } };
    if (!resp.ok || !data.url) {
      return {
        billingConfigured: status.billingConfigured,
        mode: status.mode,
        message: data.error?.message || `Stripe responded with status ${resp.status}.`,
      };
    }
    return {
      billingConfigured: status.billingConfigured,
      mode: status.mode,
      checkoutUrl: data.url,
      message:
        status.mode === 'test'
          ? 'Stripe Test Mode checkout session created (no real money charged).'
          : 'Checkout session created.',
    };
  } catch {
    return {
      billingConfigured: status.billingConfigured,
      mode: status.mode,
      message: 'Unable to reach Stripe API from server.',
    };
  }
}
