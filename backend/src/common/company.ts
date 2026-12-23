import type { ConfigService } from '@nestjs/config';

/** The company's own details, as printed on invoices, job cards, estimates and receipts. */
export function companyInfo(config: ConfigService) {
  return {
    name: config.get<string>('COMPANY_NAME', ''),
    gstin: config.get<string>('COMPANY_GSTIN', ''),
    address: config.get<string>('COMPANY_ADDRESS', ''),
    phone: config.get<string>('COMPANY_PHONE', ''),
    email: config.get<string>('COMPANY_EMAIL', ''),
    stateCode: config.get<string>('COMPANY_STATE_CODE', ''),
    bank: {
      name: config.get<string>('COMPANY_BANK_NAME', ''),
      account: config.get<string>('COMPANY_BANK_ACCOUNT', ''),
      ifsc: config.get<string>('COMPANY_BANK_IFSC', ''),
      holder: config.get<string>('COMPANY_BANK_HOLDER', ''),
    },
    upiId: config.get<string>('COMPANY_UPI_ID', ''),
    terms: config.get<string>('COMPANY_TERMS', ''),
    // What the printed heading says. Invoices raised from a service request are job cards.
    titles: {
      invoice: config.get<string>('INVOICE_TITLE', 'Tax Invoice'),
      jobCard: config.get<string>('JOB_CARD_TITLE', 'Job Card'),
    },
  };
}
