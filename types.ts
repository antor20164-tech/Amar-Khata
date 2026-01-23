
export type TransactionType = 'due' | 'payment';

export interface Transaction {
  id: string;
  customerId: string;
  type: TransactionType;
  amount: number;
  description: string;
  date: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  openingBalance: number;
  createdAt: string;
}

export interface CustomerSummary extends Customer {
  totalDue: number;
  totalPayment: number;
  balance: number;
}

export interface BusinessProfile {
  shopName: string;
  ownerName: string;
  phone: string;
  address: string;
}
