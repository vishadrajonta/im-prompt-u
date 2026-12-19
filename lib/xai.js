// The only code that calls the xAI API.
// Tests replace xai.chat with a fake, so handlers always call it through this object.
export const xai = {
  // lenient (Rage Prompt only): also returns the raw reply text, and does not throw
  // when the reply is not valid JSON, so the caller can recover it.
  async chat({ model, system, user, schema, maxTokens, timeoutMs, lenient }) {
    const res = await fetch('https://api.x.ai/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.XAI_API_KEY}`,
      },
      body: JSON.stringify({
        model,
        input: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        // structured output: the reply must match this JSON schema
        text: { format: { type: 'json_schema', name: 'result', schema, strict: true } },
        max_output_tokens: maxTokens,
        store: false,
      }),
      // stops the request after timeoutMs; the handler then returns 504
      signal: timeoutMs ? AbortSignal.timeout(timeoutMs) : undefined,
    });
    if (!res.ok) throw new Error(`xAI error ${res.status}`);

    const body = await res.json();
    const message = body.output.find((item) => item.type === 'message');
    const tokens = body.usage?.total_tokens ?? 0;
    if (lenient) {
      // a reply with no message or no text counts as empty output, not an error
      const text = message?.content?.find((part) => part.type === 'output_text')?.text ?? '';
      let data = null;
      try { data = JSON.parse(text); } catch { data = null; }
      return { data, text, tokens };
    }
    const text = message.content.find((part) => part.type === 'output_text').text;
    return { data: JSON.parse(text), tokens };
  },

  // Plain text, no system message: used by the side-by-side test.
  async text({ model, user, maxTokens }) {
    const res = await fetch('https://api.x.ai/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.XAI_API_KEY}`,
      },
      body: JSON.stringify({ model, input: [{ role: 'user', content: user }], max_output_tokens: maxTokens, store: false }),
    });
    if (!res.ok) throw new Error(`xAI error ${res.status}`);

    const body = await res.json();
    const message = body.output.find((item) => item.type === 'message');
    const text = message ? message.content.filter((part) => part.type === 'output_text').map((part) => part.text).join('') : '';
    return { text, tokens: body.usage?.total_tokens ?? 0 };
  },
};
