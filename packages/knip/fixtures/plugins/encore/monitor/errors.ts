import { APIError } from 'encore.dev/api';

export const siteNotFound = () => APIError.notFound('site not found');
