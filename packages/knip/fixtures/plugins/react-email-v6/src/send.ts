import Reset from '../emails/reset.tsx';
import Welcome from '../dev-dir/welcome.tsx';

export const send = () => [Welcome(), Reset()];
