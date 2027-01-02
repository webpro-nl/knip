import { useRouter } from 'next/router';
import '../lib/register.ts';

export default () => useRouter().asPath;
