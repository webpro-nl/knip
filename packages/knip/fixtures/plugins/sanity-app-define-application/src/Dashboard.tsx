import { SanityApp } from '@sanity/sdk-react';

export default function Dashboard() {
  return (
    <SanityApp config={[]} fallback={null}>
      <main />
    </SanityApp>
  );
}
