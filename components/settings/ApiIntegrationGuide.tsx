import React from 'react';
import { Icon } from '../Icon';

const CodeBlock = ({ language, children }: { language: string, children?: React.ReactNode }) => (
    <div className="bg-slate-800 rounded-lg my-4 not-prose">
        <div className="flex justify-between items-center px-4 py-2 border-b border-slate-700">
            <span className="text-xs font-semibold text-slate-300">{language}</span>
            <button 
                onClick={() => navigator.clipboard.writeText(children as string)}
                className="text-xs text-slate-400 hover:text-white flex items-center gap-1"
            >
                <Icon name="copy" className="h-3 w-3" /> Copy
            </button>
        </div>
        <pre className="p-4 text-sm text-white overflow-x-auto">
            <code>
                {children}
            </code>
        </pre>
    </div>
);

const ApiIntegrationGuide: React.FC = () => {
    return (
        <div className="bg-white dark:bg-brand-secondary p-6 rounded-lg shadow-md border border-slate-200 dark:border-slate-700/50">
            <div className="prose prose-slate dark:prose-invert max-w-none">
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white not-prose">API Integration Guide: Accessing Contact Quality & AI Priority Scores</h3>
                
                <p>Pull key performance indicators like Contact Quality Scores (CQS) and AI Priority Scores from your campaigns into any external BI tool or CRM system via these REST API endpoints.</p>

                <h4>Authentication</h4>
                <p>All API requests must be authenticated using a Bearer Token. Include it in the <code>Authorization</code> header of every request.</p>
                {/* FIX: The CodeBlock component requires content to be passed as children. */}
                <CodeBlock language="Header">
                    {'Authorization: Bearer <YOUR_API_TOKEN>'}
                </CodeBlock>
                <p>Generate and rotate API tokens from <strong>Integrations → Webhooks → Inbound API Key</strong>.</p>

                <h4>1. Fetching Campaign-Level Averages</h4>
                <p>Get the average AI Priority Score and Contact Quality Score for an entire campaign — useful for high-level dashboarding.</p>
                <p><strong>Endpoint:</strong></p>
                {/* FIX: The CodeBlock component requires content to be passed as children. */}
                <CodeBlock language="Endpoint">
                    {'GET /api/portfolios/{portfolioId}/stats'}
                </CodeBlock>
                <p><strong>Example Response:</strong></p>
                {/* FIX: The CodeBlock component requires content to be passed as children. */}
                <CodeBlock language="JSON">
{`{
  "totalAccounts": 1000,
  "totalBalance": 5000000,
  "averageBalance": 5000,
  "averageContactQualityScore": 58.4,
  "averageEconomicStrengthIndex": 62.1,
  "averageRecoveryPriorityScore": 71.3,
  "...other campaign statistics"
}`}
                </CodeBlock>
                <p>The <strong>Average AI Priority Score</strong> is the value in the <code>averageRecoveryPriorityScore</code> field.</p>
                <p>The <strong>Average Contact Quality Score</strong> is the value in the <code>averageContactQualityScore</code> field.</p>

                <h4>2. Fetching Account-Level Contact Quality Scores</h4>
                <p>To get the specific quality score for each individual contact, use the accounts endpoint. This endpoint is paginated, allowing you to retrieve contact data in manageable chunks.</p>
                <p><strong>Endpoint:</strong></p>
                {/* FIX: The CodeBlock component requires content to be passed as children. */}
                <CodeBlock language="Endpoint">
                    {'GET /api/portfolios/{portfolioId}/accounts?page=1&limit=100'}
                </CodeBlock>
                <p><strong>Query Parameters:</strong></p>
                <ul>
                    <li><code>page</code> (optional, default: 1): The page number to retrieve.</li>
                    <li><code>limit</code> (optional, default: 100): The number of accounts per page.</li>
                    <li><code>sortField</code> (optional, default: collectibilityScore): The field to sort by.</li>
                    <li><code>sortDirection</code> (optional, default: desc): The sort direction (asc or desc).</li>
                </ul>
                <p><strong>Example Response:</strong></p>
                {/* FIX: The CodeBlock component requires content to be passed as children. */}
                <CodeBlock language="JSON">
{`{
  "accounts": [
    {
      "id": "60d...a1",
      "accountId": "ACC-12345",
      "balance": 7500.00,
      "collectibilityScore": 75.0,
      "aiRecoveryBlueprint": {
        "recoveryPriorityScore": 82.0,
        "...other blueprint details"
      },
      "...other account details"
    },
    {
      "id": "60d...a2",
      "accountId": "ACC-67890",
      "balance": 2500.00,
      "collectibilityScore": 42.0,
      "aiRecoveryBlueprint": {
        "recoveryPriorityScore": 55.0,
        "...other blueprint details"
      },
      "...other account details"
    }
  ],
  "totalPages": 10,
  "currentPage": 1,
  "totalCount": 1000
}`}
                </CodeBlock>
                <p>The <strong>Contact Quality Score</strong> for each contact is in the <code>collectibilityScore</code> field.</p>
                <p>The <strong>AI Priority Score</strong> for each account is in <code>aiRecoveryBlueprint.recoveryPriorityScore</code>.</p>
                
                <h4>Finding Your {'{portfolioId}'}</h4>
                <p>You can retrieve a list of all your portfolios and their corresponding IDs by making a request to the main portfolios endpoint:</p>
                {/* FIX: The CodeBlock component requires content to be passed as children. */}
                <CodeBlock language="Endpoint">
                    {'GET /api/portfolios'}
                </CodeBlock>
                <p>This will return an array of portfolio objects, each containing an <code>_id</code> field which you can use as the <code>{'{portfolioId}'}</code> in the requests above.</p>

                <p className="mt-6">This guide covers the core API surfaces for integrating with the Agent Platform. For the full OpenAPI spec, contact your account owner or visit the Integrations Hub. 🚀</p>
            </div>
        </div>
    );
};

export default ApiIntegrationGuide;