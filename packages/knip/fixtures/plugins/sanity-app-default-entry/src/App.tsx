import { SanityApp } from '@sanity/sdk-react';

export default function App() {
  return (
    <SanityApp config={[]} fallback={null}>
      <main />
    </SanityApp>
  );
}
