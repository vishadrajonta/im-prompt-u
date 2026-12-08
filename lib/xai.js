// The only code that calls the xAI API.
// Tests replace xai.chat with a fake, so handlers always call it through this object.
export const xai = {
  async chat({ model, system, user, schema, maxTokens }) {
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
    });
    if (!res.ok) throw new Error(`xAI error ${res.status}`);

    const body = await res.json();
    const message = body.output.find((item) => item.type === 'message');
    const text = message.content.find((part) => part.type === 'output_text').text;
    return { data: JSON.parse(text), tokens: body.usage?.total_tokens ?? 0 };
  },
};
