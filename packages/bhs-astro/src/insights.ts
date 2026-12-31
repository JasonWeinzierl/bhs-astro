import { ApplicationInsights } from '@microsoft/applicationinsights-web';
import { APPLICATIONINSIGHTS_CONNECTION_STRING } from 'astro:env/client';

export const insights = APPLICATIONINSIGHTS_CONNECTION_STRING
  ? new ApplicationInsights({
    config: {
      connectionString: APPLICATIONINSIGHTS_CONNECTION_STRING,
      extensionConfig: {
        AppInsightsCfgSyncPlugin: {
          cfgUrl: '', // Disable fetching remote config.
        },
      },
    },
  })
  : undefined;
