// The only reference to an export in this file is a member of a private interface that a private helper returns
export interface Receipt {
  total: number;
}
export interface UnusedReceiptOptions {
  stale: boolean;
}
interface Order {
  receipt: Receipt;
}
const readReceipt = (order: Order) => order.receipt;
export const getReceipt = () => readReceipt({ receipt: { total: 0 } });
