// Payment seam. Today balance top-ups are approved manually in the admin panel.
// When the card auto-payment provider is chosen, implement PaymentProvider and register it here:
// createInvoice() returns a pay URL; the provider's webhook calls svc.decideTopup(id, true).
export interface PaymentProvider {
  name: string;
  createInvoice(topupId: number, amount: number, userId: number): Promise<{ payUrl: string }>;
}

export const providers: Record<string, PaymentProvider> = {};
