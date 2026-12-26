export function requestUpdates(refresh: () => void) {
  const versions = new Map<number, number>();
  return ({ requestId, eventId }: { requestId: number; eventId: number }) => {
    if ((versions.get(requestId) ?? 0) >= eventId) return;
    versions.set(requestId, eventId);
    refresh();
  };
}

export async function syncDevice(granted: boolean, getToken: () => Promise<string>, register: (token: string | null) => Promise<void>) {
  await register(granted ? await getToken() : null);
}
