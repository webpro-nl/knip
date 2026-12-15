import { formatInvoice } from '#server/utils/invoice';

export default defineEventHandler(() => formatInvoice());
