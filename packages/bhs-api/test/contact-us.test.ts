import { HttpRequest, InvocationContext } from '@azure/functions';
import { BlockBlobClient, type BlockBlobUploadResponse, RestError } from '@azure/storage-blob';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contactUs } from '../src/contact-us.js';

const valid = { name: 'Pat Visitor', emailAddress: 'pat@example.com', message: 'Hello there' };

const upload = vi.spyOn(BlockBlobClient.prototype, 'upload');
const fetch = vi.spyOn(globalThis, 'fetch');

let logs: string[];

beforeEach(() => {
  vi.stubEnv('SENDGRID_API_KEY', 'secret-key');
  vi.stubEnv('CONTACT_TO_ADDRESSES', 'first@example.com, second@example.com');
  vi.stubEnv('CONTACT_FROM_ADDRESS', 'website@example.com');
  vi.stubEnv('CONTACT_CONTAINER_SAS_URL', 'https://account.example.com/contact-submissions?sig=secret-signature');
  logs = [];
  upload.mockResolvedValue({} as BlockBlobUploadResponse);
  fetch.mockImplementation(async () => new Response(null, { status: 202 }));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

const toFormData = (fields: Record<string, string>) => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    form.set(name, value);
  }
  return form;
};

const submit = async (fields: Record<string, string> | URLSearchParams | FormData, headers?: Record<string, string>) => {
  const encoded = new Response(fields instanceof FormData ? fields : new URLSearchParams(fields));
  return await contactUs(
    new HttpRequest({
      method: 'POST',
      url: 'https://example.com/api/contact-us',
      headers: { 'content-type': String(encoded.headers.get('content-type')), ...headers },
      body: { string: await encoded.text() },
    }),
    new InvocationContext({ logHandler: (_level, ...args) => logs.push(args.join(' ')) }),
  );
};

const savedCopy = () => JSON.parse(String(upload.mock.calls[0]?.[0]));
const sentEmail = () => JSON.parse(String(fetch.mock.calls[0]?.[1]?.body));

const expectNothingDelivered = () => {
  expect(upload).not.toHaveBeenCalled();
  expect(fetch).not.toHaveBeenCalled();
};

describe('contactUs', () => {
  it('should save and email a valid submission once', async () => {
    const response = await submit(valid);

    expect(response).toEqual({ status: 303, headers: { Location: '/contact#sent' } });
    expect(upload).toHaveBeenCalledOnce();
    expect(savedCopy()).toMatchObject(valid);
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: 'Bearer secret-key' });
    expect(sentEmail()).toMatchObject({
      personalizations: [{ to: [{ email: 'first@example.com' }, { email: 'second@example.com' }] }],
      from: { email: 'website@example.com' },
      reply_to: { email: 'pat@example.com' },
      subject: 'Website Comment: Pat Visitor',
    });
  });

  it('should escape HTML in every field of the email', async () => {
    await submit({ name: '<b>name</b>', emailAddress: 'o\'brien@example.com', message: '<script>"&"</script>\r\nline 2<br>' });

    const html = sentEmail().content[1].value;
    expect(html).toMatch(/Name: &lt;b&gt;name&lt;\/b&gt;<br>/);
    expect(html).toMatch(/Email Address: o&apos;brien@example\.com<br>/);
    expect(html).toMatch(/Message:<br>&lt;script&gt;&quot;&amp;&quot;&lt;\/script&gt;<br>line 2&lt;br&gt;<br>/);
  });

  it('should show typed entities as typed', async () => {
    await submit({ ...valid, message: '&lt;b&gt;' });

    expect(sentEmail().content[1].value).toContain('Message:<br>&amp;lt;b&amp;gt;<br>');
  });

  it('should keep the subject on one line', async () => {
    await submit({ ...valid, name: 'Pat\r\nBcc: other@example.com' });

    expect(sentEmail().subject).toBe('Website Comment: Pat Bcc: other@example.com');
  });

  it('should accept the ways browsers encode the form', async () => {
    for (const body of [new URLSearchParams(valid), toFormData(valid)]) {
      expect((await submit(body)).status).toBe(303);
      expect(savedCopy()).toMatchObject(valid);
      upload.mockClear();
    }
  });

  it('should save submissions made at the same moment separately', async () => {
    vi.useFakeTimers({ now: new Date('2026-01-15T18:00:00Z'), toFake: ['Date'] });
    await submit(valid);
    await submit(valid);

    const [first, second] = upload.mock.contexts.map(client => (client as BlockBlobClient).name);
    expect(String(first)).toMatch(/^2026-01-15T18-00-00\.000Z-/);
    expect(first).not.toBe(second);
  });

  it('should limit how long saving and emailing take', async () => {
    const { signal } = new AbortController();
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(signal);
    await submit(valid);

    expect(timeout.mock.calls).toEqual([[10_000], [10_000]]);
    expect(upload.mock.calls[0]?.[2]?.abortSignal).toBe(signal);
    expect(fetch.mock.calls[0]?.[1]?.signal).toBe(signal);
  });

  it.each([
    '', 'pat', 'pat@example', '<i>"@example.com', 'pat..visitor@example.com', 'pat@example.com, other@example.com',
  ])('should reject the email address "%s"', async emailAddress => {
    expect((await submit({ ...valid, emailAddress })).status).toBe(400);
    expectNothingDelivered();
  });

  it.each([
    ['name', 'a'.repeat(101)],
    ['emailAddress', `${'a'.repeat(243)}@example.com`],
    ['message', 'a'.repeat(10_001)],
  ])('should reject an overlong %s', async (field, value) => {
    expect((await submit({ ...valid, [field]: value })).status).toBe(400);
    expectNothingDelivered();
  });

  it('should count a line break as one character, as the browser does', async () => {
    expect((await submit({ ...valid, message: `a${'\r\n'.repeat(9998)}b` })).status).toBe(303);
  });

  it('should pretend to accept a submission with the honeypot filled', async () => {
    expect(await submit({ ...valid, emailAddress: 'pat', body: 'spam' })).toEqual(await submit(valid));
    expect(upload).toHaveBeenCalledOnce();
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('should reject a post from another site', async () => {
    expect((await submit(valid, { 'sec-fetch-site': 'cross-site' })).status).toBe(403);
    expectNothingDelivered();
  });

  it('should reject a body that is not a form', async () => {
    expect((await submit(valid, { 'content-type': 'application/json' })).status).toBe(400);
    expectNothingDelivered();
  });

  it('should reject a file in place of text', async () => {
    const form = toFormData(valid);
    form.set('message', new File(['Hello there'], 'message.txt'));

    expect(await submit(form)).toEqual({ status: 400, body: 'The form could not be read.' });
    expectNothingDelivered();
  });

  it('should report failure without emailing when the copy cannot be saved', async () => {
    upload.mockRejectedValue(new RestError(`denied ${valid.message}`, { statusCode: 403 }));

    expect((await submit(valid)).status).toBe(500);
    expect(fetch).not.toHaveBeenCalled();
    expect(logs.join('\n')).toMatch(/failed: RestError 403\.$/);
  });

  it('should report failure when SendGrid refuses the email', async () => {
    fetch.mockImplementation(async () => new Response(valid.emailAddress, { status: 401 }));

    expect((await submit(valid)).status).toBe(500);
    expect(logs.join('\n')).toMatch(/failed: SendGrid answered 401\.$/);
  });

  it('should name a missing setting in the log', async () => {
    vi.stubEnv('CONTACT_CONTAINER_SAS_URL', undefined);

    expect((await submit(valid)).status).toBe(500);
    expect(logs.join('\n')).toMatch(/the CONTACT_CONTAINER_SAS_URL setting is missing/);
  });

  it('should name the cause of a network failure in the log', async () => {
    fetch.mockRejectedValue(new TypeError('fetch failed', { cause: { code: 'ECONNREFUSED' } }));

    expect((await submit(valid)).status).toBe(500);
    expect(logs.join('\n')).toMatch(/failed: TypeError ECONNREFUSED\.$/);
  });

  describe('confidentiality', () => {
    const confidential = JSON.stringify({ ...valid, key: 'secret-key', sas: '?sig=secret-signature' });
    const restError = new RestError(confidential, { statusCode: 403, code: 'AuthorizationFailure' });
    const networkError = new TypeError(confidential, { cause: { code: 'ECONNREFUSED', message: confidential } });

    it.each([
      ['delivery succeeds', () => {}],
      ['storage refuses the copy', () => upload.mockRejectedValue(restError)],
      ['storage is unreachable', () => upload.mockRejectedValue(networkError)],
      ['SendGrid refuses the email', () => fetch.mockImplementation(async () => new Response(confidential, { status: 400 }))],
      ['SendGrid is unreachable', () => fetch.mockRejectedValue(networkError)],
    ])('should not reveal submitted values or secrets when %s', async (_outcome, arrange) => {
      arrange();
      const response = await submit(valid);

      expect(logs).not.toHaveLength(0);
      expect(JSON.stringify([logs, response])).not.toMatch(/Pat|pat@|Hello|secret|sig=/);
    });

    it('should not reveal submitted values when they are invalid', async () => {
      const response = await submit({ name: 'Pat'.repeat(100), emailAddress: 'pat@', message: 'Hello'.repeat(10_000) });

      expect(response.status).toBe(400);
      expect(JSON.stringify([logs, response])).not.toMatch(/Pat|pat@|Hello/);
    });

    it('should not reveal submitted values when the honeypot is filled', async () => {
      const response = await submit({ ...valid, body: 'spam' });

      expect(logs).toHaveLength(1);
      expect(JSON.stringify([logs, response])).not.toMatch(/Pat|pat@|Hello|spam/);
    });
  });
});
