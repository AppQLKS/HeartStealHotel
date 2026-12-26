export async function streamReply(
  response: {
    status: number;
    ok: boolean;
    body: { getReader(): { read(): Promise<{ done: boolean; value?: Uint8Array }> } } | null;
  },
  update: (value: string) => void,
) {
  if (response.status === 429) throw new Error('busy');
  if (!response.ok || !response.body) throw new Error('unavailable');
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    text += decoder.decode(value, { stream: !done });
    if (text) update(text);
    if (done) break;
  }
  if (!text.trim()) throw new Error('empty');
}
