import { randomUUID } from 'node:crypto';
import { app, type HttpRequest, type HttpResponseInit, type InvocationContext } from '@azure/functions';
import { ContainerClient } from '@azure/storage-blob';
import { escapeUTF8 } from 'entities';
import { z } from 'zod';

type Submission = z.infer<typeof submissionSchema> & { dateCreated: string };
const submissionSchema = z.object({
  name: z.string().trim().overwrite(name => name.replace(/\s+/g, ' ')).max(100, 'Your name is too long.').default(''),
  emailAddress: z.string().trim().default('').pipe(
    z.email('A valid email address is required.').max(254, 'Your email address is too long.'),
  ),
  message: z.string().overwrite(message => message.replaceAll('\r\n', '\n')).trim().max(10_000, 'Your message is too long.').default(''),
});

const STEP_TIMEOUT_MS = 10_000;

const submittedAtFormat = new Intl.DateTimeFormat('en-US', {
  dateStyle: 'full',
  timeStyle: 'long',
  timeZone: 'America/Chicago',
});

class DeliveryError extends Error {}

const getSetting = (name: string) => {
  const value = process.env[name];
  if (!value) {
    throw new DeliveryError(`the ${name} setting is missing`);
  }
  return value;
};

const saveCopy = async (blobName: string, submission: Submission) => {
  const content = JSON.stringify(submission);
  await new ContainerClient(getSetting('CONTACT_CONTAINER_SAS_URL'))
    .getBlockBlobClient(blobName)
    .upload(content, Buffer.byteLength(content), {
      abortSignal: AbortSignal.timeout(STEP_TIMEOUT_MS),
      blobHTTPHeaders: { blobContentType: 'application/json' },
    });
};

const sendEmail = async ({ name, emailAddress, message, dateCreated }: Submission) => {
  const text = [
    'The following message has been submitted to the Belton Historical Society:',
    '',
    `Name: ${name}`,
    `Email Address: ${emailAddress}`,
    'Message:',
    message || '(no message was provided)',
    '',
    `Submitted on ${submittedAtFormat.format(new Date(dateCreated))}.`,
  ].join('\n');

  const response = await fetch('https://api.sendgrid.com/v3/mail/send', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${getSetting('SENDGRID_API_KEY')}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      personalizations: [{ to: getSetting('CONTACT_TO_ADDRESSES').split(',').map(address => ({ email: address.trim() })) }],
      from: { email: getSetting('CONTACT_FROM_ADDRESS'), name: 'Belton Historical Society' },
      reply_to: { email: emailAddress },
      subject: `Website Comment: ${name}`,
      content: [
        { type: 'text/plain', value: text },
        { type: 'text/html', value: `<p>${escapeUTF8(text).replaceAll('\n', '<br>')}</p>` },
      ],
    }),
    signal: AbortSignal.timeout(STEP_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new DeliveryError(`SendGrid answered ${response.status}`);
  }
  return response.status;
};

const describeWithoutSubmittedValues = (error: unknown) => {
  if (error instanceof DeliveryError) {
    return error.message;
  }
  type ErrorWithOptionalCode = Error & { code?: string; statusCode?: number; cause?: { code?: string } };
  const { name, code, statusCode, cause } = error as ErrorWithOptionalCode;
  return [name, code ?? cause?.code, statusCode].filter(x => !!x).join(' ');
};

const sent: HttpResponseInit = { status: 303, headers: { Location: '/contact#sent' } };

export const contactUs = async (request: HttpRequest, context: InvocationContext): Promise<HttpResponseInit> => {
  if ((request.headers.get('sec-fetch-site') ?? 'same-origin') !== 'same-origin') {
    return {
      status: 403,
      body: 'Please use the contact form on our site.',
    };
  }

  const form = await request.formData().catch(() => undefined);
  if (!form) {
    return {
      status: 400,
      body: 'The form could not be read.',
    };
  }
  if (form.get('body')) {
    context.log('Contact submission ignored: failed honeypot check.');
    return sent;
  }

  const parsed = submissionSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return {
      status: 400,
      body: 'The form could not be read.',
    };
  }

  const submission: Submission = { ...parsed.data, dateCreated: new Date().toISOString() };
  const blobName = `${submission.dateCreated.replaceAll(':', '-')}-${randomUUID()}.json`;
  try {
    await saveCopy(blobName, submission);
    context.log(`Contact submission ${blobName} saved.`);
    const status = await sendEmail(submission);
    context.log(`Contact submission ${blobName} emailed: SendGrid answered ${status}.`);
  } catch (error) {
    context.error(`Contact submission ${blobName} failed: ${describeWithoutSubmittedValues(error)}.`);
    return {
      status: 500,
      body: 'Your message could not be sent. Please try again, or call the museum at 816-322-3977.',
    };
  }
  return sent;
};

app.http('contact-us', { methods: ['POST'], authLevel: 'anonymous', handler: contactUs });
