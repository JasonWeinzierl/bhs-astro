import { ApplicationInsights } from '@microsoft/applicationinsights-web';
import { APPLICATIONINSIGHTS_CONNECTION_STRING, APPLICATIONINSIGHTS_PROXY_URL } from 'astro:env/client';

export const insights = APPLICATIONINSIGHTS_CONNECTION_STRING
  ? new ApplicationInsights({
    config: {
      connectionString: APPLICATIONINSIGHTS_CONNECTION_STRING,
      ...(APPLICATIONINSIGHTS_PROXY_URL ? { userOverrideEndpointUrl: APPLICATIONINSIGHTS_PROXY_URL } : {}),
      extensionConfig: {
        AppInsightsCfgSyncPlugin: {
          cfgUrl: '', // Disable fetching remote config.
        },
      },
    },
  })
  : undefined;
