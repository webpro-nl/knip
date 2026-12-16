export const open = async (page: { goto: (url: string) => Promise<unknown> }) => page.goto('/');
